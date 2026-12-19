import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Circle,
  MapContainer,
  Marker,
  Polygon,
  Polyline,
  Popup,
  TileLayer,
  Tooltip,
  useMap,
} from 'react-leaflet';
import {
  ALL_UNDERWATER_HAZARDS,
  ALTERNATIVE_SAFE_ROUTE,
  CORAL_REEFS,
  DATA_DISCLAIMER,
  DEFAULT_ZOOM,
  MAP_CENTER,
  MAX_ZOOM,
  MIN_ZOOM,
  RESTRICTED_ZONE,
  RISK_THRESHOLDS,
  SCENARIO_META,
  SCENARIO_ROUTES,
  SIMULATED_SPEEDS,
  SIMULATED_VESSEL,
  UNDERWATER_ROCKS,
} from '../data/mapData.js';
import {
  calculateBearing,
  calculateDistance,
  evaluateRisk,
  evaluateUnderwaterHazards,
  normalizeScenario,
} from '../utils/riskEngine.js';

const ANIMATION_INTERVAL_MS = 400;

const LOOP_DURATION_MS = {
  NORMAL: 36000,
  RESTRICTED_ZONE: 28000,
  HIGH_WAVE: 52000,
  SOS: 0,
};

/**
 * Formats a latitude or longitude value with hemisphere indicator.
 */
function formatCoord(value, isLat) {
  if (!Number.isFinite(value)) return '--';
  const dir = isLat ? (value >= 0 ? 'N' : 'S') : value >= 0 ? 'E' : 'W';
  return `${Math.abs(value).toFixed(4)}° ${dir}`;
}

/**
 * Converts a compass bearing (0-360) into a 16-point cardinal label.
 */
function formatCompass(bearing) {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const normalized = ((bearing % 360) + 360) % 360;
  const idx = Math.round(normalized / 45) % 8;
  return `${String(Math.round(normalized)).padStart(3, '0')}° ${dirs[idx]}`;
}

/**
 * Builds cumulative segment lengths for smooth distance-proportional interpolation.
 */
function buildRouteMetrics(points) {
  if (!Array.isArray(points) || points.length === 0) {
    return { points: [MAP_CENTER], cumulative: [0], totalKm: 0 };
  }
  if (points.length === 1) {
    return { points, cumulative: [0], totalKm: 0 };
  }

  const cumulative = [0];
  let totalKm = 0;

  for (let i = 0; i < points.length - 1; i++) {
    totalKm += calculateDistance(points[i], points[i + 1], 'km');
    cumulative.push(totalKm);
  }

  return { points, cumulative, totalKm };
}

/**
 * Samples interpolated position, heading, and traversed path at progress in [0, 1].
 */
function sampleRoute(metrics, progress) {
  const { points, cumulative, totalKm } = metrics;

  if (points.length <= 1 || totalKm === 0) {
    return {
      position: points[0],
      heading: 0,
      traversed: [points[0]],
    };
  }

  const clamped = Math.max(0, Math.min(1, progress));
  const targetKm = clamped * totalKm;

  let segIndex = 0;
  for (let i = 0; i < cumulative.length - 1; i++) {
    if (targetKm >= cumulative[i] && targetKm <= cumulative[i + 1]) {
      segIndex = i;
      break;
    }
  }

  const start = points[segIndex];
  const end = points[segIndex + 1];
  const segStartKm = cumulative[segIndex];
  const segLenKm = cumulative[segIndex + 1] - segStartKm;
  const localT = segLenKm > 0 ? (targetKm - segStartKm) / segLenKm : 0;

  const lat = start[0] + localT * (end[0] - start[0]);
  const lng = start[1] + localT * (end[1] - start[1]);
  const position = [lat, lng];
  const heading = calculateBearing(start, end);
  const traversed = [...points.slice(0, segIndex + 1), position];

  return { position, heading, traversed };
}

/**
 * Computes a smooth simulated speed in knots for the given scenario and progress.
 */
function computeSimulatedSpeed(scenario, progress) {
  const profile = SIMULATED_SPEEDS[scenario] ?? SIMULATED_SPEEDS.NORMAL;
  if (scenario === 'SOS' || profile.max <= 0) {
    return 0;
  }
  const halfRange = (profile.max - profile.min) / 2;
  const mid = (profile.max + profile.min) / 2;
  const wave = Math.sin(progress * Math.PI * 6);
  const speed = mid + wave * halfRange;
  return Number(Math.max(profile.min, Math.min(profile.max, speed)).toFixed(1));
}

/**
 * Builds the telemetry payload sent to the parent via onPositionUpdate.
 */
function buildUpdatePayload({
  position,
  heading,
  speedKnots,
  scenario,
  risk,
  hazardEvaluation,
  distanceTravelledKm,
  routeProgress,
  isPaused,
}) {
  const lat = Number(position[0].toFixed(6));
  const lng = Number(position[1].toFixed(6));
  return {
    latitude: lat,
    longitude: lng,
    position: [lat, lng],
    speedKnots: Number(speedKnots.toFixed(1)),
    heading: Math.round(heading),
    scenario,
    risk,
    riskStatus: risk.status,
    riskCode: risk.code,
    riskMessage: risk.message,
    isInsideRestrictedZone: risk.isInsideZone,
    distanceToRestrictedZoneKm: Number.isFinite(risk.distanceToZoneKm)
      ? Number(risk.distanceToZoneKm.toFixed(2))
      : null,
    distanceToRestrictedZoneNm: Number.isFinite(risk.distanceToZoneNm)
      ? Number(risk.distanceToZoneNm.toFixed(2))
      : null,
    nearestHazard: hazardEvaluation?.nearestHazard || null,
    hazardWarnings: hazardEvaluation?.warnings || [],
    distanceTravelledKm: Number((distanceTravelledKm || 0).toFixed(2)),
    routeProgress: Number((routeProgress || 0).toFixed(3)),
    isMoving: !isPaused && scenario !== 'SOS',
    isPaused: Boolean(isPaused),
    timestamp: new Date().toISOString(),
    isIllustrative: true,
  };
}

/**
 * Creates a crisp pin icon for origin/destination voyage markers.
 */
function createEndpointIcon(kind) {
  const isOrigin = kind === 'origin';
  const bg = isOrigin ? '#0284c7' : '#0f766e';
  const label = isOrigin ? 'A' : 'B';

  return L.divIcon({
    className: 'vm-custom-icon',
    html: `
      <div style="
        width: 26px;
        height: 26px;
        border-radius: 50%;
        background: ${bg};
        color: #ffffff;
        border: 2.5px solid #ffffff;
        font-size: 12px;
        font-weight: 800;
        display: flex;
        align-items: center;
        justify-content: center;
        box-shadow: 0 3px 8px rgba(15,23,42,0.35);
      ">${label}</div>
    `,
    iconSize: [26, 26],
    iconAnchor: [13, 13],
    popupAnchor: [0, -13],
  });
}

/**
 * Creates a crisp SVG divIcon for underwater rock hazards (orange).
 */
function createRockIcon() {
  return L.divIcon({
    className: 'vm-custom-icon',
    html: `
      <div class="vm-hazard-marker vm-rock-marker" title="Underwater Rock (Simulated)">
        <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
          <path d="M12 3L21 19H3L12 3Z" fill="#ffffff" fill-opacity="0.95" />
          <path d="M12 8.2L16.5 16.4H7.5L12 8.2Z" fill="#ea580c" />
        </svg>
      </div>
    `,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    popupAnchor: [0, -14],
  });
}

/**
 * Creates a crisp SVG divIcon for coral reef markers (purple).
 */
function createReefIcon() {
  return L.divIcon({
    className: 'vm-custom-icon',
    html: `
      <div class="vm-hazard-marker vm-reef-marker" title="Coral Reef (Simulated)">
        <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
          <path d="M12 20V11M12 14L8 10M12 12L16 8M8 10V6M16 8V5M12 11V4.5" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" fill="none" />
        </svg>
      </div>
    `,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    popupAnchor: [0, -14],
  });
}

/**
 * Creates a custom rotated SVG fishing vessel icon with dynamic status halo.
 */
function createVesselIcon(heading, accentColor, isPulsing, isSos) {
  const safeHeading = Number.isFinite(heading) ? Math.round(heading) : 0;
  const pulseClass = isPulsing ? 'vm-vessel-pulse-active' : '';
  const sosTag = isSos ? '<span class="vm-sos-chip">SOS</span>' : '';

  return L.divIcon({
    className: 'vm-custom-icon',
    html: `
      <div class="vm-vessel-wrapper">
        ${sosTag}
        <span class="vm-vessel-ring ${pulseClass}" style="border-color: ${accentColor}; background-color: ${accentColor}30;"></span>
        <div class="vm-vessel-badge" style="background-color: ${accentColor};">
          <svg viewBox="0 0 24 24" width="22" height="22" style="transform: rotate(${safeHeading}deg);" aria-hidden="true">
            <path d="M12 2L17.5 17.5L12 14.5L6.5 17.5L12 2Z" fill="#ffffff" stroke="#0f172a" stroke-width="1.2" stroke-linejoin="round" />
            <circle cx="12" cy="11" r="1.7" fill="#0f172a" />
          </svg>
        </div>
      </div>
    `,
    iconSize: [44, 44],
    iconAnchor: [22, 22],
    popupAnchor: [0, -20],
  });
}

/**
 * Handles gentle map recentering on scenario changes or manual center clicks
 * without interfering with user panning/zooming during animation ticks.
 */
function MapViewController({ scenario, recenterTarget }) {
  const map = useMap();
  const prevScenarioRef = useRef(scenario);

  // Ensure Leaflet calculates container size accurately inside responsive grids.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      map.invalidateSize();
    }, 120);
    const handleResize = () => map.invalidateSize();
    window.addEventListener('resize', handleResize);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('resize', handleResize);
    };
  }, [map]);

  useEffect(() => {
    if (prevScenarioRef.current === scenario) return;
    prevScenarioRef.current = scenario;
    map.flyTo(MAP_CENTER, DEFAULT_ZOOM, {
      duration: 0.75,
      easeLinearity: 0.25,
    });
  }, [map, scenario]);

  useEffect(() => {
    if (!recenterTarget?.position) return;
    map.flyTo(recenterTarget.position, recenterTarget.zoom ?? DEFAULT_ZOOM, {
      duration: 0.65,
      easeLinearity: 0.25,
    });
  }, [map, recenterTarget]);

  return null;
}

/**
 * Scoped stylesheet injected inside the component to keep all styling
 * self-contained without touching global stylesheets (App.css / index.css).
 */
const COMPONENT_STYLES = `
  .vm-root {
    --vm-surface: #ffffff;
    --vm-surface-subtle: #f8fafc;
    --vm-border: #cbd5e1;
    --vm-border-soft: #e2e8f0;
    --vm-text: #0f172a;
    --vm-text-muted: #475569;
    --vm-green: #16a34a;
    --vm-red: #dc2626;
    --vm-blue: #2563eb;
    --vm-orange: #ea580c;
    --vm-purple: #9333ea;
    font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
    background: var(--vm-surface);
    color: var(--vm-text);
    border: 1px solid var(--vm-border);
    border-radius: 14px;
    overflow: hidden;
    box-shadow: 0 12px 30px rgba(15, 23, 42, 0.08);
    text-align: left;
    box-sizing: border-box;
    width: 100%;
  }

  .vm-root *, .vm-root *::before, .vm-root *::after {
    box-sizing: border-box;
  }

  .vm-header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 14px 18px;
    background: linear-gradient(135deg, #0c2340 0%, #163a5f 100%);
    color: #f8fafc;
  }

  .vm-title-block {
    display: flex;
    flex-direction: column;
    gap: 3px;
  }

  .vm-title-row {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
  }

  .vm-title {
    margin: 0;
    font-size: 1.05rem;
    font-weight: 700;
    letter-spacing: 0.01em;
    color: #ffffff;
  }

  .vm-subtitle {
    margin: 0;
    font-size: 0.78rem;
    color: #cbd5e1;
  }

  .vm-header-badges {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }

  .vm-sim-badge {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 4px 9px;
    border-radius: 999px;
    font-size: 0.7rem;
    font-weight: 600;
    letter-spacing: 0.03em;
    text-transform: uppercase;
    background: rgba(255, 255, 255, 0.14);
    color: #e2e8f0;
    border: 1px solid rgba(255, 255, 255, 0.22);
  }

  .vm-scenario-pill {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    padding: 5px 12px;
    border-radius: 999px;
    font-size: 0.75rem;
    font-weight: 700;
    letter-spacing: 0.04em;
    color: #ffffff;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.25);
  }

  .vm-pill-dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: #ffffff;
    flex-shrink: 0;
  }

  .vm-pill-dot.vm-dot-pulse {
    animation: vmDotBlink 1s infinite;
  }

  .vm-banner {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 11px 18px;
    font-size: 0.86rem;
    border-bottom: 1px solid var(--vm-border-soft);
    transition: background-color 0.25s ease, color 0.25s ease;
  }

  .vm-banner-left {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    flex: 1 1 260px;
  }

  .vm-banner-icon {
    width: 22px;
    height: 22px;
    border-radius: 50%;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 0.78rem;
    font-weight: 800;
    flex-shrink: 0;
    margin-top: 1px;
    color: #ffffff;
  }

  .vm-banner-text {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .vm-banner-label {
    font-weight: 700;
    font-size: 0.82rem;
    letter-spacing: 0.03em;
    text-transform: uppercase;
  }

  .vm-banner-msg {
    font-size: 0.83rem;
    line-height: 1.38;
  }

  .vm-banner-meta {
    font-size: 0.76rem;
    font-weight: 600;
    padding: 4px 10px;
    border-radius: 8px;
    white-space: nowrap;
  }

  .vm-banner-normal {
    background: #f0fdf4;
    color: #14532d;
  }

  .vm-banner-normal .vm-banner-icon {
    background: #16a34a;
  }

  .vm-banner-normal .vm-banner-meta {
    background: #dcfce7;
    color: #166534;
  }

  .vm-banner-red {
    background: #fef2f2;
    color: #7f1d1d;
  }

  .vm-banner-red .vm-banner-icon {
    background: #dc2626;
  }

  .vm-banner-red .vm-banner-meta {
    background: #fee2e2;
    color: #991b1b;
  }

  .vm-banner-blue {
    background: #eff6ff;
    color: #1e3a8a;
  }

  .vm-banner-blue .vm-banner-icon {
    background: #2563eb;
  }

  .vm-banner-blue .vm-banner-meta {
    background: #dbeafe;
    color: #1d4ed8;
  }

  .vm-banner-amber {
    background: #fffbeb;
    color: #78350f;
  }

  .vm-banner-amber .vm-banner-icon {
    background: #d97706;
  }

  .vm-banner-amber .vm-banner-meta {
    background: #fef3c7;
    color: #92400e;
  }

  .vm-banner-sos {
    background: #b91c1c;
    color: #ffffff;
    animation: vmSosFlash 1.6s ease-in-out infinite;
  }

  .vm-banner-sos .vm-banner-icon {
    background: #ffffff;
    color: #b91c1c;
  }

  .vm-banner-sos .vm-banner-meta {
    background: rgba(255, 255, 255, 0.2);
    color: #ffffff;
  }

  .vm-telemetry {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(145px, 1fr));
    gap: 1px;
    background: var(--vm-border-soft);
    border-bottom: 1px solid var(--vm-border-soft);
  }

  .vm-metric {
    background: var(--vm-surface-subtle);
    padding: 10px 14px;
    display: flex;
    flex-direction: column;
    gap: 3px;
  }

  .vm-metric-label {
    font-size: 0.69rem;
    font-weight: 700;
    letter-spacing: 0.05em;
    text-transform: uppercase;
    color: var(--vm-text-muted);
  }

  .vm-metric-value {
    font-size: 0.98rem;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    color: var(--vm-text);
  }

  .vm-metric-sub {
    font-size: 0.72rem;
    color: var(--vm-text-muted);
    font-variant-numeric: tabular-nums;
  }

  .vm-map-stage {
    position: relative;
    width: 100%;
    height: clamp(380px, 56vh, 560px);
    background: #dbeafe;
  }

  .vm-leaflet-container {
    width: 100%;
    height: 100%;
    z-index: 1;
  }

  .vm-map-controls {
    position: absolute;
    top: 12px;
    right: 12px;
    z-index: 500;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .vm-ctrl-btn {
    appearance: none;
    border: 1px solid rgba(15, 23, 42, 0.18);
    background: rgba(255, 255, 255, 0.95);
    color: #0f172a;
    border-radius: 8px;
    padding: 7px 11px;
    font-size: 0.76rem;
    font-weight: 600;
    cursor: pointer;
    box-shadow: 0 2px 8px rgba(15, 23, 42, 0.14);
    transition: background-color 0.15s ease, transform 0.15s ease;
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  .vm-ctrl-btn:hover {
    background: #ffffff;
    transform: translateY(-1px);
  }

  .vm-legend {
    position: absolute;
    left: 12px;
    bottom: 26px;
    z-index: 500;
    background: rgba(255, 255, 255, 0.94);
    backdrop-filter: blur(6px);
    border: 1px solid rgba(15, 23, 42, 0.15);
    border-radius: 10px;
    padding: 10px 12px;
    min-width: 196px;
    max-width: 240px;
    box-shadow: 0 6px 18px rgba(15, 23, 42, 0.14);
    color: #0f172a;
  }

  .vm-legend-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 8px;
  }

  .vm-legend-title {
    font-size: 0.72rem;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: #1e293b;
  }

  .vm-legend-toggle {
    appearance: none;
    border: none;
    background: transparent;
    color: #334155;
    font-size: 0.7rem;
    font-weight: 600;
    cursor: pointer;
    padding: 0 2px;
  }

  .vm-legend-list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .vm-legend-item {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 0.74rem;
    color: #334155;
    line-height: 1.25;
  }

  .vm-swatch {
    flex-shrink: 0;
    width: 18px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }

  .vm-swatch-vessel {
    width: 12px;
    height: 12px;
    border-radius: 50%;
    border: 2px solid #0f172a;
  }

  .vm-swatch-zone {
    width: 16px;
    height: 11px;
    border-radius: 2px;
    background: rgba(220, 38, 38, 0.25);
    border: 2px solid #dc2626;
  }

  .vm-swatch-safe {
    width: 18px;
    height: 0;
    border-top: 3px dashed #16a34a;
  }

  .vm-swatch-route {
    width: 18px;
    height: 0;
    border-top: 3px solid #64748b;
  }

  .vm-swatch-rock {
    width: 12px;
    height: 12px;
    border-radius: 3px;
    background: #ea580c;
    border: 1.5px solid #ffffff;
    box-shadow: 0 0 0 1px rgba(15, 23, 42, 0.2);
  }

  .vm-swatch-reef {
    width: 12px;
    height: 12px;
    border-radius: 50%;
    background: #9333ea;
    border: 1.5px solid #ffffff;
    box-shadow: 0 0 0 1px rgba(15, 23, 42, 0.2);
  }

  .vm-swatch-wave {
    width: 12px;
    height: 12px;
    border-radius: 50%;
    background: #2563eb;
  }

  .vm-legend-collapsed {
    min-width: auto;
    padding: 7px 11px;
  }

  .vm-legend-collapsed .vm-legend-header {
    margin-bottom: 0;
  }

  .vm-footer {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 9px 18px;
    background: #f1f5f9;
    border-top: 1px solid var(--vm-border-soft);
    font-size: 0.72rem;
    color: #475569;
  }

  /* Custom Leaflet DivIcon styles */
  .vm-custom-icon {
    background: transparent !important;
    border: none !important;
  }

  .vm-hazard-marker {
    width: 28px;
    height: 28px;
    display: flex;
    align-items: center;
    justify-content: center;
    border: 2px solid #ffffff;
    box-shadow: 0 3px 8px rgba(15, 23, 42, 0.32);
  }

  .vm-rock-marker {
    background: #ea580c;
    border-radius: 7px;
  }

  .vm-reef-marker {
    background: #9333ea;
    border-radius: 50%;
  }

  .vm-vessel-wrapper {
    position: relative;
    width: 44px;
    height: 44px;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .vm-vessel-ring {
    position: absolute;
    inset: 2px;
    border-radius: 50%;
    border: 2.5px solid #16a34a;
    pointer-events: none;
  }

  .vm-vessel-pulse-active {
    animation: vmVesselPulse 1.35s ease-out infinite;
  }

  .vm-vessel-badge {
    position: relative;
    z-index: 2;
    width: 30px;
    height: 30px;
    border-radius: 50%;
    border: 2px solid #ffffff;
    display: flex;
    align-items: center;
    justify-content: center;
    box-shadow: 0 3px 10px rgba(15, 23, 42, 0.38);
  }

  .vm-sos-chip {
    position: absolute;
    top: -15px;
    left: 50%;
    transform: translateX(-50%);
    z-index: 3;
    background: #dc2626;
    color: #ffffff;
    font-size: 9px;
    font-weight: 800;
    letter-spacing: 0.06em;
    padding: 1px 5px;
    border-radius: 4px;
    border: 1px solid #ffffff;
    box-shadow: 0 2px 6px rgba(0, 0, 0, 0.35);
    animation: vmDotBlink 0.9s infinite;
  }

  .vm-popup {
    font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
    font-size: 12px;
    line-height: 1.4;
    color: #0f172a;
    min-width: 170px;
  }

  .vm-popup strong {
    display: block;
    font-size: 12.5px;
    margin-bottom: 4px;
  }

  .vm-popup-note {
    margin-top: 5px;
    font-size: 10.5px;
    color: #64748b;
    font-style: italic;
  }

  @keyframes vmVesselPulse {
    0% {
      transform: scale(0.82);
      opacity: 0.95;
    }
    70% {
      transform: scale(1.42);
      opacity: 0.2;
    }
    100% {
      transform: scale(1.55);
      opacity: 0;
    }
  }

  @keyframes vmDotBlink {
    0%, 100% {
      opacity: 1;
    }
    50% {
      opacity: 0.35;
    }
  }

  @keyframes vmSosFlash {
    0%, 100% {
      background-color: #b91c1c;
    }
    50% {
      background-color: #dc2626;
    }
  }

  @media (max-width: 640px) {
    .vm-header {
      padding: 12px 14px;
    }
    .vm-banner {
      padding: 10px 14px;
    }
    .vm-telemetry {
      grid-template-columns: repeat(2, 1fr);
    }
    .vm-map-stage {
      height: 360px;
    }
    .vm-legend {
      left: 8px;
      bottom: 24px;
      padding: 8px 10px;
      min-width: 168px;
      max-width: 196px;
    }
    .vm-map-controls {
      top: 8px;
      right: 8px;
    }
  }
`;

/**
 * Interactive Maritime Voyage Map Component (Member 2 Module).
 *
 * @param {object} props
 * @param {'NORMAL'|'RESTRICTED_ZONE'|'HIGH_WAVE'|'SOS'} [props.scenario='NORMAL']
 * @param {(data: object) => void} [props.onPositionUpdate]
 */
export function VoyageMap({
  scenario = 'NORMAL',
  onPositionUpdate,
  activeVoyage = null,
  routeOverride = null,
  suggestedAlternative = null,
  isPaused = false,
  highlightRestrictedZone = false,
  externalTelemetry = null,
}) {
  const isControlled = Boolean(externalTelemetry && Array.isArray(externalTelemetry.position));
  const activeScenario = normalizeScenario(scenario);
  const scenarioMeta = SCENARIO_META[activeScenario];
  const fallbackRoute = SCENARIO_ROUTES[activeScenario] ?? SCENARIO_ROUTES.NORMAL;
  const activeRoute =
    Array.isArray(routeOverride) && routeOverride.length >= 1
      ? routeOverride
      : fallbackRoute;
  const displayVesselName = activeVoyage?.vesselName || SIMULATED_VESSEL.name;
  const voyageKey = activeVoyage?.id || 'demo';

  const routeMetrics = useMemo(
    () => buildRouteMetrics(activeRoute),
    [activeRoute],
  );

  // Store callback in a ref so inline arrow callbacks do not reset timers.
  const onPositionUpdateRef = useRef(onPositionUpdate);
  useEffect(() => {
    onPositionUpdateRef.current = onPositionUpdate;
  }, [onPositionUpdate]);

  const progressRef = useRef(0);
  const distanceRef = useRef(0);
  const lastPosRef = useRef(null);
  const routeKeyRef = useRef(`${voyageKey}|${activeScenario}|${JSON.stringify(activeRoute)}`);
  const isPausedRef = useRef(isPaused);

  useEffect(() => {
    isPausedRef.current = isPaused;
  }, [isPaused]);

  const [animationState, setAnimationState] = useState(() => {
    const initial = sampleRoute(routeMetrics, 0);
    return {
      scenario: activeScenario,
      routeKey: `${voyageKey}|${activeScenario}|${JSON.stringify(activeRoute)}`,
      progress: 0,
      position: initial.position,
      heading: initial.heading,
      traversed: initial.traversed,
      speedKnots: isPaused ? 0 : computeSimulatedSpeed(activeScenario, 0),
    };
  });

  const [recenterTarget, setRecenterTarget] = useState(null);
  const [legendOpen, setLegendOpen] = useState(true);

  const currentRouteKey = `${voyageKey}|${activeScenario}|${JSON.stringify(activeRoute)}`;

  // Animate vessel movement locally ONLY when not driven by parent externalTelemetry.
  useEffect(() => {
    if (isControlled) {
      return undefined;
    }

    const isSos = activeScenario === 'SOS';
    const durationMs = LOOP_DURATION_MS[activeScenario] ?? LOOP_DURATION_MS.NORMAL;
    const step =
      !isSos && durationMs > 0 ? ANIMATION_INTERVAL_MS / durationMs : 0;

    if (routeKeyRef.current !== currentRouteKey) {
      routeKeyRef.current = currentRouteKey;
      progressRef.current = 0;
      lastPosRef.current = null;
      if (activeRoute === fallbackRoute && !activeVoyage) {
        distanceRef.current = 0;
      }
    }

    const emitFrame = (prog, pausedNow) => {
      const sample = sampleRoute(routeMetrics, prog);
      const speedKnots =
        pausedNow || isSos ? 0 : computeSimulatedSpeed(activeScenario, prog);
      const risk = evaluateRisk(
        sample.position,
        activeScenario,
        RESTRICTED_ZONE.coordinates,
        RISK_THRESHOLDS,
      );
      const hazardEvaluation = evaluateUnderwaterHazards(
        sample.position,
        ALL_UNDERWATER_HAZARDS,
        RISK_THRESHOLDS.hazardWarningKm,
      );

      if (lastPosRef.current && !pausedNow) {
        const delta = calculateDistance(lastPosRef.current, sample.position, 'km');
        if (Number.isFinite(delta) && delta < 5) {
          distanceRef.current += delta;
        }
      }
      lastPosRef.current = sample.position;

      setAnimationState({
        scenario: activeScenario,
        routeKey: currentRouteKey,
        progress: prog,
        position: sample.position,
        heading: sample.heading,
        traversed: sample.traversed,
        speedKnots,
      });

      if (typeof onPositionUpdateRef.current === 'function') {
        onPositionUpdateRef.current(
          buildUpdatePayload({
            position: sample.position,
            heading: sample.heading,
            speedKnots,
            scenario: activeScenario,
            risk,
            hazardEvaluation,
            distanceTravelledKm: distanceRef.current,
            routeProgress: prog,
            isPaused: pausedNow,
          }),
        );
      }
    };

    const initTimer = window.setTimeout(() => {
      emitFrame(progressRef.current, isPausedRef.current);
    }, 0);

    // SOS halts simulated vessel movement; pause stops progression cleanly without resetting.
    if (isSos || step <= 0 || isPaused) {
      return () => {
        window.clearTimeout(initTimer);
      };
    }

    const intervalId = window.setInterval(() => {
      if (isPausedRef.current) return;
      progressRef.current = (progressRef.current + step) % 1;
      emitFrame(progressRef.current, false);
    }, ANIMATION_INTERVAL_MS);

    return () => {
      window.clearTimeout(initTimer);
      window.clearInterval(intervalId);
    };
  }, [isControlled, activeScenario, routeMetrics, currentRouteKey, isPaused, activeVoyage, activeRoute, fallbackRoute]);

  // Reset distance counter when a brand-new voyage starts.
  useEffect(() => {
    distanceRef.current = 0;
  }, [voyageKey]);

  // Ensure displayed position immediately matches external telemetry (controlled) or active route.
  const currentSnapshot = useMemo(() => {
    if (isControlled) {
      return {
        scenario: activeScenario,
        routeKey: currentRouteKey,
        progress: externalTelemetry.routeProgress ?? 0,
        position: externalTelemetry.position,
        heading: externalTelemetry.heading ?? 0,
        traversed: Array.isArray(externalTelemetry.traversed)
          ? externalTelemetry.traversed
          : [externalTelemetry.position],
        speedKnots: externalTelemetry.speedKnots ?? 0,
      };
    }
    if (animationState.routeKey === currentRouteKey) {
      return animationState;
    }
    const sample = sampleRoute(routeMetrics, 0);
    return {
      scenario: activeScenario,
      routeKey: currentRouteKey,
      progress: 0,
      position: sample.position,
      heading: sample.heading,
      traversed: sample.traversed,
      speedKnots: isPaused ? 0 : computeSimulatedSpeed(activeScenario, 0),
    };
  }, [isControlled, externalTelemetry, animationState, activeScenario, currentRouteKey, routeMetrics, isPaused]);

  const risk = useMemo(
    () =>
      evaluateRisk(
        currentSnapshot.position,
        activeScenario,
        RESTRICTED_ZONE.coordinates,
        RISK_THRESHOLDS,
      ),
    [currentSnapshot.position, activeScenario],
  );

  const hazardEvaluation = useMemo(
    () =>
      evaluateUnderwaterHazards(
        currentSnapshot.position,
        ALL_UNDERWATER_HAZARDS,
        RISK_THRESHOLDS.hazardWarningKm,
      ),
    [currentSnapshot.position],
  );

  // Memoized marker icons.
  const rockIcon = useMemo(() => createRockIcon(), []);
  const reefIcon = useMemo(() => createReefIcon(), []);
  const originIcon = useMemo(() => createEndpointIcon('origin'), []);
  const destinationIcon = useMemo(() => createEndpointIcon('destination'), []);

  const originPoint = activeVoyage?.originCoordinates || (activeRoute.length > 0 ? activeRoute[0] : null);
  const destinationPoint =
    activeVoyage?.destinationCoordinates ||
    (activeRoute.length > 1 ? activeRoute[activeRoute.length - 1] : null);
  const zoneHighlighted = highlightRestrictedZone || risk.isInsideZone || risk.isNearZone;

  // Quantize heading to 5-degree steps to minimize vessel divIcon churn.
  const vesselIconHeading = Math.round(currentSnapshot.heading / 5) * 5;
  const isVesselPulsing =
    activeScenario === 'SOS' ||
    risk.isInsideZone ||
    risk.code === 'ZONE_APPROACH' ||
    activeScenario === 'HIGH_WAVE';

  const vesselIcon = useMemo(
    () =>
      createVesselIcon(
        vesselIconHeading,
        risk.severityColor,
        isVesselPulsing,
        activeScenario === 'SOS',
      ),
    [vesselIconHeading, risk.severityColor, isVesselPulsing, activeScenario],
  );

  // Determine banner visual theme based on risk evaluation and scenario.
  const bannerClass = useMemo(() => {
    if (activeScenario === 'SOS') return 'vm-banner vm-banner-sos';
    if (risk.isInsideZone || risk.code === 'ZONE_APPROACH') {
      return 'vm-banner vm-banner-red';
    }
    if (activeScenario === 'HIGH_WAVE') return 'vm-banner vm-banner-blue';
    if (risk.status === 'CAUTION') return 'vm-banner vm-banner-amber';
    return 'vm-banner vm-banner-normal';
  }, [activeScenario, risk.isInsideZone, risk.code, risk.status]);

  const bannerGlyph = useMemo(() => {
    if (activeScenario === 'SOS') return '!';
    if (risk.isInsideZone || risk.code === 'ZONE_APPROACH') return '!';
    if (activeScenario === 'HIGH_WAVE') return '≈';
    if (risk.status === 'CAUTION') return '▲';
    return '✓';
  }, [activeScenario, risk.isInsideZone, risk.code, risk.status]);

  const distanceDisplayKm = risk.isInsideZone
    ? '0.00 km'
    : Number.isFinite(risk.distanceToZoneKm)
      ? `${risk.distanceToZoneKm.toFixed(2)} km`
      : 'N/A';

  const distanceDisplayNm = risk.isInsideZone
    ? 'INSIDE ZONE'
    : Number.isFinite(risk.distanceToZoneNm)
      ? `${risk.distanceToZoneNm.toFixed(2)} NM`
      : '--';

  const showBoundaryLine =
    !risk.isInsideZone &&
    risk.closestBoundaryPoint &&
    (activeScenario === 'RESTRICTED_ZONE' ||
      risk.isNearZone ||
      risk.status === 'CAUTION');

  return (
    <section
      className="vm-root"
      aria-label="Interactive Maritime Voyage Map Module"
    >
      <style>{COMPONENT_STYLES}</style>

      {/* Header */}
      <header className="vm-header">
        <div className="vm-title-block">
          <div className="vm-title-row">
            <h2 className="vm-title">Live Voyage Map</h2>
          </div>
          <p className="vm-subtitle">
            {displayVesselName}
            {activeVoyage?.fisherName ? ` · Operator: ${activeVoyage.fisherName}` : ` · Call Sign ${SIMULATED_VESSEL.callSign}`}
            {' · '}OpenStreetMap / React Leaflet (Simulated)
          </p>
        </div>

        <div className="vm-header-badges">
          <span className="vm-sim-badge" title={DATA_DISCLAIMER}>
            Illustrative Data Only
          </span>
          <span
            className="vm-scenario-pill"
            style={{ backgroundColor: risk.severityColor }}
          >
            <span
              className={`vm-pill-dot ${
                activeScenario === 'SOS' || risk.isInsideZone
                  ? 'vm-dot-pulse'
                  : ''
              }`}
            />
            {scenarioMeta.shortLabel}
          </span>
        </div>
      </header>

      {/* Scenario / Risk Alert Banner */}
      <div className={bannerClass} role="status" aria-live="polite">
        <div className="vm-banner-left">
          <span className="vm-banner-icon" aria-hidden="true">
            {bannerGlyph}
          </span>
          <div className="vm-banner-text">
            <span className="vm-banner-label">{risk.label}</span>
            <span className="vm-banner-msg">{risk.message}</span>
          </div>
        </div>

        <div className="vm-banner-meta">
          {activeScenario === 'SOS'
            ? 'MOVEMENT HALTED · 0.0 kn'
            : activeScenario === 'HIGH_WAVE'
              ? `Est. Wave ${scenarioMeta.waveHeightMeters.toFixed(1)} m · Wind ${scenarioMeta.windKnots} kn`
              : risk.isInsideZone
                ? 'ZONE BREACH ACTIVE'
                : `Zone Dist: ${distanceDisplayKm}`}
        </div>
      </div>

      {/* Live Simulated Telemetry Strip */}
      <div className="vm-telemetry">
        <div className="vm-metric">
          <span className="vm-metric-label">GPS Latitude</span>
          <span className="vm-metric-value">
            {formatCoord(currentSnapshot.position[0], true)}
          </span>
          <span className="vm-metric-sub">
            {currentSnapshot.position[0].toFixed(5)}°
          </span>
        </div>

        <div className="vm-metric">
          <span className="vm-metric-label">GPS Longitude</span>
          <span className="vm-metric-value">
            {formatCoord(currentSnapshot.position[1], false)}
          </span>
          <span className="vm-metric-sub">
            {currentSnapshot.position[1].toFixed(5)}°
          </span>
        </div>

        <div className="vm-metric">
          <span className="vm-metric-label">Vessel Speed</span>
          <span
            className="vm-metric-value"
            style={{
              color:
                activeScenario === 'SOS'
                  ? '#dc2626'
                  : activeScenario === 'HIGH_WAVE'
                    ? '#2563eb'
                    : '#0f172a',
            }}
          >
            {currentSnapshot.speedKnots.toFixed(1)} kn
          </span>
          <span className="vm-metric-sub">
            {activeScenario === 'SOS'
              ? 'Stationary (SOS)'
              : activeScenario === 'HIGH_WAVE'
                ? 'Reduced (High Waves)'
                : 'Simulated knots'}
          </span>
        </div>

        <div className="vm-metric">
          <span className="vm-metric-label">Restricted Zone Dist.</span>
          <span
            className="vm-metric-value"
            style={{
              color:
                risk.isInsideZone || risk.code === 'ZONE_APPROACH'
                  ? '#dc2626'
                  : risk.status === 'CAUTION'
                    ? '#d97706'
                    : '#16a34a',
            }}
          >
            {distanceDisplayKm}
          </span>
          <span className="vm-metric-sub">{distanceDisplayNm}</span>
        </div>

        <div className="vm-metric">
          <span className="vm-metric-label">Heading / Risk</span>
          <span className="vm-metric-value">
            {activeScenario === 'SOS'
              ? 'HOLD'
              : formatCompass(currentSnapshot.heading)}
          </span>
          <span
            className="vm-metric-sub"
            style={{ color: risk.severityColor, fontWeight: 700 }}
          >
            Status: {risk.status}
          </span>
        </div>
      </div>

      {/* Interactive Leaflet Map Stage */}
      <div className="vm-map-stage">
        <MapContainer
          center={MAP_CENTER}
          zoom={DEFAULT_ZOOM}
          minZoom={MIN_ZOOM}
          maxZoom={MAX_ZOOM}
          scrollWheelZoom
          className="vm-leaflet-container"
        >
          <MapViewController
            scenario={activeScenario}
            recenterTarget={recenterTarget}
          />

          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />

          {/* Illustrative Restricted Maritime Zone Polygon (Red) */}
          <Polygon
            positions={RESTRICTED_ZONE.coordinates}
            pathOptions={{
              color: zoneHighlighted ? '#991b1b' : '#dc2626',
              weight: zoneHighlighted ? 3.5 : 2.5,
              dashArray: zoneHighlighted ? undefined : '6, 5',
              fillColor: '#ef4444',
              fillOpacity: risk.isInsideZone ? 0.38 : zoneHighlighted ? 0.28 : 0.18,
            }}
          >
            <Tooltip sticky direction="top">
              <strong>{RESTRICTED_ZONE.name}</strong>
              <br />
              Simulated exclusion polygon
            </Tooltip>
            <Popup>
              <div className="vm-popup">
                <strong>{RESTRICTED_ZONE.name}</strong>
                <span>{RESTRICTED_ZONE.reason}</span>
                <div className="vm-popup-note">{DATA_DISCLAIMER}</div>
              </div>
            </Popup>
          </Polygon>

          {/* Alternative Illustrative Safe Route (Green Dashed Line) */}
          <Polyline
            positions={ALTERNATIVE_SAFE_ROUTE.coordinates}
            pathOptions={{
              color: '#16a34a',
              weight: 3.5,
              opacity: 0.78,
              dashArray: '10, 8',
            }}
          >
            <Tooltip sticky direction="top">
              {ALTERNATIVE_SAFE_ROUTE.name}
            </Tooltip>
            <Popup>
              <div className="vm-popup">
                <strong>{ALTERNATIVE_SAFE_ROUTE.name}</strong>
                <span>{ALTERNATIVE_SAFE_ROUTE.description}</span>
                <div className="vm-popup-note">{DATA_DISCLAIMER}</div>
              </div>
            </Popup>
          </Polyline>

          {/* Recommended Alternative Detour Highlight (when conflict detected) */}
          {Array.isArray(suggestedAlternative) && suggestedAlternative.length > 1 && (
            <Polyline
              positions={suggestedAlternative}
              pathOptions={{
                color: '#059669',
                weight: 5.5,
                opacity: 0.96,
                dashArray: '12, 7',
              }}
            >
              <Tooltip sticky direction="top">
                Suggested Alternative Route (Awaiting Confirmation)
              </Tooltip>
              <Popup>
                <div className="vm-popup">
                  <strong>Suggested Alternative Detour</strong>
                  <span>Accept in the recommendation banner to switch route.</span>
                  <div className="vm-popup-note">{DATA_DISCLAIMER}</div>
                </div>
              </Popup>
            </Polyline>
          )}

          {/* Origin Marker */}
          {originPoint && (
            <Marker position={originPoint} icon={originIcon}>
              <Tooltip direction="top" offset={[0, -12]}>
                Origin: {activeVoyage?.originName || 'Planned Start (Simulated)'}
              </Tooltip>
              <Popup>
                <div className="vm-popup">
                  <strong>Starting Location</strong>
                  <div>{activeVoyage?.originName || 'Simulated Route Origin'}</div>
                  <div>
                    {formatCoord(originPoint[0], true)}, {formatCoord(originPoint[1], false)}
                  </div>
                </div>
              </Popup>
            </Marker>
          )}

          {/* Destination Marker */}
          {destinationPoint && activeScenario !== 'SOS' && (
            <Marker position={destinationPoint} icon={destinationIcon}>
              <Tooltip direction="top" offset={[0, -12]}>
                Destination: {activeVoyage?.destinationName || 'Planned End (Simulated)'}
              </Tooltip>
              <Popup>
                <div className="vm-popup">
                  <strong>Destination</strong>
                  <div>{activeVoyage?.destinationName || 'Simulated Route Destination'}</div>
                  <div>
                    {formatCoord(destinationPoint[0], true)}, {formatCoord(destinationPoint[1], false)}
                  </div>
                </div>
              </Popup>
            </Marker>
          )}

          {/* Active Underwater Hazard Warning Ring */}
          {hazardEvaluation.warnings.map((haz) => (
            <Circle
              key={`warn-${haz.id}`}
              center={haz.coordinates}
              radius={RISK_THRESHOLDS.hazardWarningKm * 1000}
              pathOptions={{
                color: haz.kind === 'REEF' ? '#9333ea' : '#ea580c',
                weight: 1.8,
                dashArray: '5, 5',
                fillColor: haz.kind === 'REEF' ? '#a855f7' : '#f97316',
                fillOpacity: 0.14,
              }}
            />
          ))}

          {/* Planned Scenario Route Guide */}
          {activeRoute.length > 1 && (
            <Polyline
              positions={activeRoute}
              pathOptions={{
                color: '#475569',
                weight: 2.5,
                opacity: 0.45,
                dashArray: '4, 6',
              }}
            />
          )}

          {/* Traversed Path Breadcrumb */}
          {currentSnapshot.traversed.length > 1 && (
            <Polyline
              positions={currentSnapshot.traversed}
              pathOptions={{
                color: risk.severityColor,
                weight: 3.5,
                opacity: 0.85,
              }}
            />
          )}

          {/* Closest Boundary Distance Line when approaching / in restricted scenario */}
          {showBoundaryLine && (
            <Polyline
              positions={[currentSnapshot.position, risk.closestBoundaryPoint]}
              pathOptions={{
                color: '#dc2626',
                weight: 2,
                opacity: 0.85,
                dashArray: '5, 5',
              }}
            >
              <Tooltip sticky direction="center">
                {distanceDisplayKm} to boundary ({distanceDisplayNm})
              </Tooltip>
            </Polyline>
          )}

          {/* High-Wave advisory visual halo around vessel */}
          {activeScenario === 'HIGH_WAVE' && (
            <Circle
              center={currentSnapshot.position}
              radius={1100}
              pathOptions={{
                color: '#2563eb',
                weight: 1.8,
                dashArray: '6, 6',
                fillColor: '#3b82f6',
                fillOpacity: 0.14,
              }}
            />
          )}

          {/* SOS distress radius halo */}
          {activeScenario === 'SOS' && (
            <Circle
              center={currentSnapshot.position}
              radius={1400}
              pathOptions={{
                color: '#dc2626',
                weight: 2,
                dashArray: '6, 6',
                fillColor: '#ef4444',
                fillOpacity: 0.14,
              }}
            />
          )}

          {/* Underwater Rock Markers (Orange) */}
          {UNDERWATER_ROCKS.map((rock) => (
            <Marker key={rock.id} position={rock.coordinates} icon={rockIcon}>
              <Tooltip direction="top" offset={[0, -12]}>
                {rock.name}
              </Tooltip>
              <Popup>
                <div className="vm-popup">
                  <strong>{rock.name}</strong>
                  <div>
                    Position: {formatCoord(rock.coordinates[0], true)},{' '}
                    {formatCoord(rock.coordinates[1], false)}
                  </div>
                  <div>Simulated Depth: {rock.depthMeters.toFixed(1)} m</div>
                  <div>{rock.note}</div>
                  <div className="vm-popup-note">{DATA_DISCLAIMER}</div>
                </div>
              </Popup>
            </Marker>
          ))}

          {/* Coral Reef Markers (Purple) */}
          {CORAL_REEFS.map((reef) => (
            <Marker key={reef.id} position={reef.coordinates} icon={reefIcon}>
              <Tooltip direction="top" offset={[0, -12]}>
                {reef.name}
              </Tooltip>
              <Popup>
                <div className="vm-popup">
                  <strong>{reef.name}</strong>
                  <div>
                    Position: {formatCoord(reef.coordinates[0], true)},{' '}
                    {formatCoord(reef.coordinates[1], false)}
                  </div>
                  <div>{reef.status}</div>
                  <div>{reef.note}</div>
                  <div className="vm-popup-note">{DATA_DISCLAIMER}</div>
                </div>
              </Popup>
            </Marker>
          ))}

          {/* Simulated Fishing Vessel Marker */}
          <Marker
            position={currentSnapshot.position}
            icon={vesselIcon}
            zIndexOffset={1000}
          >
            <Tooltip direction="top" offset={[0, -22]}>
              {displayVesselName} · {currentSnapshot.speedKnots.toFixed(1)}{' '}
              kn{isPaused ? ' (PAUSED)' : ''}
            </Tooltip>
            <Popup>
              <div className="vm-popup">
                <strong>{displayVesselName}</strong>
                <div>Scenario: {scenarioMeta.label}</div>
                <div>
                  GPS: {formatCoord(currentSnapshot.position[0], true)},{' '}
                  {formatCoord(currentSnapshot.position[1], false)}
                </div>
                <div>Speed: {currentSnapshot.speedKnots.toFixed(1)} kn</div>
                <div>Risk Status: {risk.status}</div>
                <div>
                  Zone Distance: {distanceDisplayKm} ({distanceDisplayNm})
                </div>
                <div className="vm-popup-note">{DATA_DISCLAIMER}</div>
              </div>
            </Popup>
          </Marker>
        </MapContainer>

        {/* Map Action Controls */}
        <div className="vm-map-controls">
          <button
            type="button"
            className="vm-ctrl-btn"
            onClick={() =>
              setRecenterTarget({
                position: currentSnapshot.position,
                zoom: DEFAULT_ZOOM,
                token: Date.now(),
              })
            }
            title="Re-center map on simulated fishing vessel"
          >
            <span aria-hidden="true">⌖</span> Center Vessel
          </button>
        </div>

        {/* Collapsible Map Legend */}
        <aside
          className={`vm-legend ${legendOpen ? '' : 'vm-legend-collapsed'}`}
          aria-label="Map Legend"
        >
          <div className="vm-legend-header">
            <span className="vm-legend-title">Map Legend</span>
            <button
              type="button"
              className="vm-legend-toggle"
              onClick={() => setLegendOpen((open) => !open)}
              aria-expanded={legendOpen}
            >
              {legendOpen ? 'Hide' : 'Show'}
            </button>
          </div>

          {legendOpen && (
            <ul className="vm-legend-list">
              <li className="vm-legend-item">
                <span className="vm-swatch">
                  <span
                    className="vm-swatch-vessel"
                    style={{ backgroundColor: risk.severityColor }}
                  />
                </span>
                <span>Fishing Vessel ({risk.status})</span>
              </li>
              <li className="vm-legend-item">
                <span className="vm-swatch">
                  <span className="vm-swatch-zone" />
                </span>
                <span>Restricted Zone (Red Polygon)</span>
              </li>
              <li className="vm-legend-item">
                <span className="vm-swatch">
                  <span className="vm-swatch-safe" />
                </span>
                <span>Alternative Safe Route</span>
              </li>
              <li className="vm-legend-item">
                <span className="vm-swatch">
                  <span className="vm-swatch-route" />
                </span>
                <span>Active Simulated Route</span>
              </li>
              <li className="vm-legend-item">
                <span className="vm-swatch">
                  <span className="vm-swatch-rock" />
                </span>
                <span>Underwater Rocks</span>
              </li>
              <li className="vm-legend-item">
                <span className="vm-swatch">
                  <span className="vm-swatch-reef" />
                </span>
                <span>Coral Reefs</span>
              </li>
              <li className="vm-legend-item">
                <span className="vm-swatch">
                  <span className="vm-swatch-wave" />
                </span>
                <span>High-Wave Advisory Zone</span>
              </li>
              <li className="vm-legend-item">
                <span className="vm-swatch">
                  <span style={{ width: 12, height: 12, borderRadius: '50%', background: '#0284c7', border: '1.5px solid #fff', display: 'inline-block' }} />
                </span>
                <span>Origin (A) / Dest (B)</span>
              </li>
            </ul>
          )}
        </aside>
      </div>

      {/* Footer Disclaimer */}
      <footer className="vm-footer">
        <span>{DATA_DISCLAIMER}</span>
        <span>
          Map tiles: OpenStreetMap · Distance model: Haversine to polygon edges
        </span>
      </footer>
    </section>
  );
}

export default VoyageMap;
