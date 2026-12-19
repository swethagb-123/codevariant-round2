/**
 * MARITIME SAFETY & VOYAGE MONITORING - RISK ENGINE
 *
 * Combined module preserving:
 * - Member 2 (Map & Geofencing): reusable Haversine distance/bearing,
 *   polygon ray-casting geofencing, closest boundary calculations, and
 *   evaluateRisk() supporting [lat, lng] arrays or { lat, lng } objects.
 * - Member 3 (Alerts, Weather, SOS & Event History): risk level/scenario/event
 *   constants, circular restricted-zone proximity checks, simulated weather risk
 *   evaluation, overall risk + alert generation, SOS scenario handling, and
 *   LocalStorage event/position persistence helpers.
 *
 * DISCLAIMER: All thresholds, zones, and calculations in this file are
 * SIMULATED PROTOTYPE LOGIC for hackathon demonstration purposes only.
 * They are NOT certified for real-world maritime navigation, official
 * safety limits, or safety-of-life-at-sea (SOLAS) operations.
 */

/* -------------------------------------------------------------------------- */
/* Shared Constants & Configuration                                           */
/* -------------------------------------------------------------------------- */

const EARTH_RADIUS_KM = 6371.0088;
const EARTH_RADIUS_METERS = 6371000;
const KM_PER_NAUTICAL_MILE = 1.852;
const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;
const EPSILON = 1e-12;

export const DEFAULT_PROXIMITY_WARNING_KM = 1.5;
export const DEFAULT_PROXIMITY_CAUTION_KM = 2.5;

export const RISK_LEVELS = {
  NORMAL: 'NORMAL',
  WARNING: 'WARNING',
  DANGER: 'DANGER',
};

/**
 * Four-level unified risk scale used across Automatic Monitoring Mode.
 */
export const RISK_LEVELS_4 = {
  NORMAL: 'NORMAL',
  CAUTION: 'CAUTION',
  WARNING: 'WARNING',
  CRITICAL: 'CRITICAL',
};

const FOUR_LEVEL_PRIORITY = {
  NORMAL: 0,
  CAUTION: 1,
  WARNING: 2,
  DANGER: 3,
  CRITICAL: 3,
};

export const DEFAULT_WEATHER_RISK_THRESHOLDS = {
  waveCautionMeters: 1.5,
  waveWarningMeters: 2.2,
  waveCriticalMeters: 3.5,
  windCautionKmh: 22,
  windWarningKmh: 35,
  windCriticalKmh: 55,
};

export const SCENARIOS = {
  NORMAL: 'NORMAL',
  RESTRICTED_ZONE: 'RESTRICTED_ZONE',
  HIGH_WAVE: 'HIGH_WAVE',
  SOS: 'SOS',
};

export const EVENT_TYPES = {
  VOYAGE_STARTED: 'VOYAGE_STARTED',
  VOYAGE_COMPLETED: 'VOYAGE_COMPLETED',
  PROXIMITY_WARNING: 'PROXIMITY_WARNING',
  RESTRICTED_ZONE_ENTERED: 'RESTRICTED_ZONE_ENTERED',
  RESTRICTED_ZONE_WARNING: 'RESTRICTED_ZONE_WARNING',
  RESTRICTED_ZONE_DANGER: 'RESTRICTED_ZONE_DANGER',
  ALTERNATIVE_ROUTE_SUGGESTED: 'ALTERNATIVE_ROUTE_SUGGESTED',
  ALTERNATIVE_ROUTE_ACCEPTED: 'ALTERNATIVE_ROUTE_ACCEPTED',
  WEATHER_WARNING: 'WEATHER_WARNING',
  WEATHER_IMPROVED: 'WEATHER_IMPROVED',
  UNDERWATER_HAZARD_WARNING: 'UNDERWATER_HAZARD_WARNING',
  HIGH_WAVE: 'HIGH_WAVE',
  STRONG_WIND: 'STRONG_WIND',
  SOS_ACTIVATED: 'SOS_ACTIVATED',
  SOS_CANCELLED: 'SOS_CANCELLED',
  CONNECTIVITY_LOST: 'CONNECTIVITY_LOST',
  CONNECTIVITY_RESTORED: 'CONNECTIVITY_RESTORED',
  CONNECTION_LOST: 'CONNECTION_LOST',
  CONNECTION_RESTORED: 'CONNECTION_RESTORED',
};

/**
 * Shared LocalStorage keys used across Member 3 components so there is a
 * single consistent persistence schema with no conflicting copies.
 */
export const STORAGE_KEYS = {
  EVENT_HISTORY: 'maritime_safety_event_history_v1',
  LAST_KNOWN_POSITION: 'maritime_safety_last_known_position_v1',
  LAST_WEATHER: 'maritime_safety_last_weather_v1',
  LAST_SNAPSHOT: 'maritime_safety_last_snapshot_v1',
  ACTIVE_VOYAGE: 'maritime_safety_active_voyage_v1',
  COMPLETED_VOYAGES: 'maritime_safety_completed_voyages_v1',
  SOS_STATE: 'maritime_safety_sos_state_v1',
};

/**
 * Configurable risk thresholds.
 * SIMULATED PROTOTYPE LOGIC — not official maritime safety limits.
 */
export const DEFAULT_THRESHOLDS = {
  /** Extra buffer outside a zone radius that triggers an approaching WARNING. */
  zoneWarningBufferMeters: 1500,
  /** Simulated wave height thresholds in meters. */
  waveWarningMeters: 2.0,
  waveDangerMeters: 3.5,
  /** Simulated wind speed thresholds in km/h. */
  windWarningKmh: 35,
  windDangerKmh: 55,
};

/**
 * Fallback restricted zone matching the agreed Member 2 data contract.
 * Used ONLY when the parent dashboard does not pass `restrictedZones`.
 * Replace or override with Member 2's authoritative map data in integration.
 */
export const FALLBACK_RESTRICTED_ZONES = [
  {
    id: 'zone-1',
    name: 'Restricted Fishing Zone',
    center: { lat: 11.5, lng: 79.8 },
    radiusMeters: 1000,
  },
];

const RISK_PRIORITY = {
  [RISK_LEVELS.NORMAL]: 0,
  [RISK_LEVELS.WARNING]: 1,
  [RISK_LEVELS.DANGER]: 2,
};

/* -------------------------------------------------------------------------- */
/* Internal Helpers                                                           */
/* -------------------------------------------------------------------------- */

function toRadians(degrees) {
  return degrees * DEG_TO_RAD;
}

/**
 * Shared Haversine central angle (in radians) between two numeric WGS-84 pairs.
 */
function haversineCentralAngle(lat1Deg, lng1Deg, lat2Deg, lng2Deg) {
  const dLat = toRadians(lat2Deg - lat1Deg);
  const dLng = toRadians(lng2Deg - lng1Deg);
  const lat1 = toRadians(lat1Deg);
  const lat2 = toRadians(lat2Deg);

  const sinHalfLat = Math.sin(dLat / 2);
  const sinHalfLng = Math.sin(dLng / 2);

  const h =
    sinHalfLat * sinHalfLat +
    Math.cos(lat1) * Math.cos(lat2) * sinHalfLng * sinHalfLng;

  // Clamp to [0, 1] to guard against floating-point overshoot on antipodal points.
  const clampedH = Math.min(1, Math.max(0, h));
  return 2 * Math.atan2(Math.sqrt(clampedH), Math.sqrt(1 - clampedH));
}

/**
 * Normalizes a polygon array and strips a duplicated closing vertex if present.
 */
function normalizePolygon(polygon) {
  if (!Array.isArray(polygon) || polygon.length < 3) {
    return [];
  }

  const pts = polygon.map(normalizePoint);
  const first = pts[0];
  const last = pts[pts.length - 1];

  if (
    Math.abs(first.lat - last.lat) < EPSILON &&
    Math.abs(first.lng - last.lng) < EPSILON
  ) {
    return pts.slice(0, -1);
  }

  return pts;
}

/**
 * Converts kilometers to the requested distance unit ('km' | 'nm' | 'm').
 */
function convertFromKm(km, unit = 'km') {
  switch (unit) {
    case 'nm':
      return kmToNauticalMiles(km);
    case 'm':
      return km * 1000;
    case 'km':
    default:
      return km;
  }
}

/**
 * Checks whether a point lies directly on the line segment [segA, segB]
 * within a small tolerance (in local tangent-plane degrees).
 */
function isPointOnSegment(point, segA, segB) {
  const cosLat = Math.cos(toRadians(point.lat));
  const ax = (segA.lng - point.lng) * cosLat;
  const ay = segA.lat - point.lat;
  const bx = (segB.lng - point.lng) * cosLat;
  const by = segB.lat - point.lat;

  const cross = ax * by - ay * bx;
  if (Math.abs(cross) > 1e-10) {
    return false;
  }

  const dot = ax * bx + ay * by;
  return dot <= 1e-12;
}

/**
 * Finds the closest geographic point on a polygon edge segment [segA, segB]
 * to a reference point using a local equirectangular tangent-plane projection
 * clamped to t in [0, 1], then measures distance with the Haversine formula.
 */
function closestPointOnSegment(point, segA, segB) {
  const refLatRad = toRadians((point.lat + segA.lat + segB.lat) / 3);
  const cosLat = Math.cos(refLatRad);

  const px = (point.lng - segA.lng) * cosLat;
  const py = point.lat - segA.lat;
  const bx = (segB.lng - segA.lng) * cosLat;
  const by = segB.lat - segA.lat;

  const segLenSq = bx * bx + by * by;
  let t = 0;

  if (segLenSq > EPSILON) {
    t = (px * bx + py * by) / segLenSq;
    t = Math.max(0, Math.min(1, t));
  }

  const closest = {
    lat: segA.lat + t * (segB.lat - segA.lat),
    lng: segA.lng + t * (segB.lng - segA.lng),
  };

  return {
    point: closest,
    distanceKm: calculateDistance(point, closest, 'km'),
  };
}

function mergeThresholds(customThresholds) {
  return {
    ...DEFAULT_THRESHOLDS,
    ...(customThresholds && typeof customThresholds === 'object'
      ? customThresholds
      : {}),
  };
}

function createAlertObject({
  id,
  type,
  severity,
  title,
  description,
  timestamp,
  vesselPosition,
  zone,
  isSimulated = true,
}) {
  return {
    id,
    type,
    severity,
    title,
    description,
    timestamp: timestamp || new Date().toISOString(),
    vesselPosition: isValidPosition(vesselPosition) ? vesselPosition : null,
    zone: zone || null,
    isSimulated,
  };
}

function getSafeLocalStorage() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

/* -------------------------------------------------------------------------- */
/* Coordinate, Scenario, Risk Level & Formatting Helpers                      */
/* -------------------------------------------------------------------------- */

/**
 * Pick the higher severity between two risk levels.
 */
export function maxRiskLevel(a, b) {
  const rankA = RISK_PRIORITY[a] ?? 0;
  const rankB = RISK_PRIORITY[b] ?? 0;
  if (rankB > rankA) return b;
  return RISK_PRIORITY[a] !== undefined ? a : RISK_LEVELS.NORMAL;
}

/**
 * Normalize legacy 3-level or 4-level risk labels to the 4-level scale:
 * NORMAL | CAUTION | WARNING | CRITICAL
 */
export function normalizeFourLevelRisk(level) {
  if (typeof level !== 'string') return RISK_LEVELS_4.NORMAL;
  const upper = level.trim().toUpperCase();
  if (upper === 'DANGER' || upper === 'CRITICAL') return RISK_LEVELS_4.CRITICAL;
  if (upper === 'WARNING') return RISK_LEVELS_4.WARNING;
  if (upper === 'CAUTION') return RISK_LEVELS_4.CAUTION;
  return RISK_LEVELS_4.NORMAL;
}

/**
 * Pick the highest severity across any number of 4-level risk inputs.
 */
export function maxFourLevelRisk(...levels) {
  let highest = RISK_LEVELS_4.NORMAL;
  let highestRank = 0;

  for (const raw of levels) {
    const normalized = normalizeFourLevelRisk(raw);
    const rank = FOUR_LEVEL_PRIORITY[normalized] ?? 0;
    if (rank > highestRank) {
      highestRank = rank;
      highest = normalized;
    }
  }

  return highest;
}

/**
 * Dedicated 4-level weather risk classifier: NORMAL | CAUTION | WARNING | CRITICAL.
 * Uses configurable thresholds (simulated prototype logic only).
 */
export function classifyWeatherRisk(weather, customThresholds) {
  const thresholds = {
    ...DEFAULT_WEATHER_RISK_THRESHOLDS,
    ...(customThresholds && typeof customThresholds === 'object'
      ? customThresholds
      : {}),
  };

  if (!weather || typeof weather !== 'object') {
    return {
      riskLevel: RISK_LEVELS_4.NORMAL,
      waveRisk: RISK_LEVELS_4.NORMAL,
      windRisk: RISK_LEVELS_4.NORMAL,
      waveHeightMeters: null,
      windSpeedKmh: null,
      condition: 'Unavailable',
      seaState: 'Unknown',
      message: 'Weather data unavailable — fallback NORMAL status shown.',
      alerts: [],
      isSimulated: true,
    };
  }

  const waveHeight =
    typeof weather.waveHeightMeters === 'number' &&
    Number.isFinite(weather.waveHeightMeters) &&
    weather.waveHeightMeters >= 0
      ? weather.waveHeightMeters
      : null;

  const windSpeed =
    typeof weather.windSpeedKmh === 'number' &&
    Number.isFinite(weather.windSpeedKmh) &&
    weather.windSpeedKmh >= 0
      ? weather.windSpeedKmh
      : null;

  const timestamp = weather.timestamp || null;
  const isSimulated = weather.isSimulated !== false;
  const alerts = [];
  let waveRisk = RISK_LEVELS_4.NORMAL;
  let windRisk = RISK_LEVELS_4.NORMAL;

  if (waveHeight !== null) {
    if (waveHeight >= thresholds.waveCriticalMeters) {
      waveRisk = RISK_LEVELS_4.CRITICAL;
      alerts.push({
        id: 'wx-wave-critical',
        type: EVENT_TYPES.HIGH_WAVE,
        severity: RISK_LEVELS.DANGER,
        displaySeverity: RISK_LEVELS_4.CRITICAL,
        title: 'Critical High Waves',
        description: `Simulated wave height reached ${waveHeight.toFixed(1)} m (critical threshold: ${thresholds.waveCriticalMeters.toFixed(1)} m).`,
        timestamp,
        isSimulated,
      });
    } else if (waveHeight >= thresholds.waveWarningMeters) {
      waveRisk = RISK_LEVELS_4.WARNING;
      alerts.push({
        id: 'wx-wave-warning',
        type: EVENT_TYPES.HIGH_WAVE,
        severity: RISK_LEVELS.WARNING,
        displaySeverity: RISK_LEVELS_4.WARNING,
        title: 'High Wave Warning',
        description: `Simulated wave height is ${waveHeight.toFixed(1)} m (warning threshold: ${thresholds.waveWarningMeters.toFixed(1)} m).`,
        timestamp,
        isSimulated,
      });
    } else if (waveHeight >= thresholds.waveCautionMeters) {
      waveRisk = RISK_LEVELS_4.CAUTION;
      alerts.push({
        id: 'wx-wave-caution',
        type: EVENT_TYPES.WEATHER_WARNING,
        severity: RISK_LEVELS.WARNING,
        displaySeverity: RISK_LEVELS_4.CAUTION,
        title: 'Moderate Wave Caution',
        description: `Simulated wave height rose to ${waveHeight.toFixed(1)} m (caution threshold: ${thresholds.waveCautionMeters.toFixed(1)} m).`,
        timestamp,
        isSimulated,
      });
    }
  }

  if (windSpeed !== null) {
    if (windSpeed >= thresholds.windCriticalKmh) {
      windRisk = RISK_LEVELS_4.CRITICAL;
      alerts.push({
        id: 'wx-wind-critical',
        type: EVENT_TYPES.STRONG_WIND,
        severity: RISK_LEVELS.DANGER,
        displaySeverity: RISK_LEVELS_4.CRITICAL,
        title: 'Critical Gale / Storm Winds',
        description: `Simulated wind speed reached ${windSpeed.toFixed(0)} km/h (critical threshold: ${thresholds.windCriticalKmh} km/h).`,
        timestamp,
        isSimulated,
      });
    } else if (windSpeed >= thresholds.windWarningKmh) {
      windRisk = RISK_LEVELS_4.WARNING;
      alerts.push({
        id: 'wx-wind-warning',
        type: EVENT_TYPES.STRONG_WIND,
        severity: RISK_LEVELS.WARNING,
        displaySeverity: RISK_LEVELS_4.WARNING,
        title: 'Strong Wind Warning',
        description: `Simulated wind speed is ${windSpeed.toFixed(0)} km/h (warning threshold: ${thresholds.windWarningKmh} km/h).`,
        timestamp,
        isSimulated,
      });
    } else if (windSpeed >= thresholds.windCautionKmh) {
      windRisk = RISK_LEVELS_4.CAUTION;
      alerts.push({
        id: 'wx-wind-caution',
        type: EVENT_TYPES.WEATHER_WARNING,
        severity: RISK_LEVELS.WARNING,
        displaySeverity: RISK_LEVELS_4.CAUTION,
        title: 'Increasing Wind Caution',
        description: `Simulated wind speed rose to ${windSpeed.toFixed(0)} km/h (caution threshold: ${thresholds.windCautionKmh} km/h).`,
        timestamp,
        isSimulated,
      });
    }
  }

  const riskLevel = maxFourLevelRisk(waveRisk, windRisk);

  let message = 'Calm simulated marine weather within normal thresholds.';
  if (riskLevel === RISK_LEVELS_4.CRITICAL) {
    message = 'CRITICAL: Severe simulated storm/sea-state thresholds exceeded.';
  } else if (riskLevel === RISK_LEVELS_4.WARNING) {
    message = 'WARNING: High waves or strong winds detected (simulated).';
  } else if (riskLevel === RISK_LEVELS_4.CAUTION) {
    message = 'CAUTION: Moderate waves or increasing wind speed (simulated).';
  }

  return {
    riskLevel,
    waveRisk,
    windRisk,
    waveHeightMeters: waveHeight,
    windSpeedKmh: windSpeed,
    condition: weather.condition || 'Unspecified simulated conditions',
    seaState: weather.seaState || 'Moderate',
    message,
    alerts,
    isSimulated,
    thresholds,
  };
}

/**
 * Combines GPS restricted-zone risk, underwater hazard risk, weather risk,
 * and manual SOS state into one authoritative 4-level overall vessel risk.
 * Normal weather NEVER masks a critical GPS risk (and vice versa).
 */
export function combineOverallRisk({
  gpsRiskLevel = RISK_LEVELS_4.NORMAL,
  hazardRiskLevel = RISK_LEVELS_4.NORMAL,
  weatherRiskLevel = RISK_LEVELS_4.NORMAL,
  sosActive = false,
} = {}) {
  const gpsRisk = normalizeFourLevelRisk(gpsRiskLevel);
  const hazardRisk = normalizeFourLevelRisk(hazardRiskLevel);
  const weatherRisk = normalizeFourLevelRisk(weatherRiskLevel);
  const combinedGpsAndHazard = maxFourLevelRisk(gpsRisk, hazardRisk);
  const overallRisk = sosActive
    ? RISK_LEVELS_4.CRITICAL
    : maxFourLevelRisk(combinedGpsAndHazard, weatherRisk);

  return {
    overallRisk,
    gpsRisk: combinedGpsAndHazard,
    restrictedZoneRisk: gpsRisk,
    hazardRisk,
    weatherRisk,
    sosActive: Boolean(sosActive),
  };
}

/**
 * Check whether a position matches `{ lat: number, lng: number }` and lies
 * within valid WGS-84 coordinate bounds.
 */
export function isValidPosition(position) {
  if (!position || typeof position !== 'object') return false;
  const { lat, lng } = position;
  if (typeof lat !== 'number' || typeof lng !== 'number') return false;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  return lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
}

/**
 * Normalizes a coordinate input ([lat, lng] or { lat, lng }) to { lat, lng }.
 */
export function normalizePoint(point) {
  if (Array.isArray(point) && point.length >= 2) {
    const lat = Number(point[0]);
    const lng = Number(point[1]);
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      return { lat, lng };
    }
  } else if (
    point &&
    typeof point === 'object' &&
    Number.isFinite(Number(point.lat)) &&
    Number.isFinite(Number(point.lng))
  ) {
    return { lat: Number(point.lat), lng: Number(point.lng) };
  }

  throw new TypeError(
    'Invalid GPS coordinate. Expected [lat, lng] array or { lat, lng } object.',
  );
}

/**
 * Format coordinates safely for display.
 */
export function formatCoordinates(position) {
  if (!isValidPosition(position)) return 'Coordinates unavailable';
  const latDir = position.lat >= 0 ? 'N' : 'S';
  const lngDir = position.lng >= 0 ? 'E' : 'W';
  return `${Math.abs(position.lat).toFixed(5)}° ${latDir}, ${Math.abs(position.lng).toFixed(5)}° ${lngDir}`;
}

/**
 * Format a timestamp string safely into a human-readable local time string.
 */
export function formatTimestamp(timestamp) {
  if (!timestamp) return 'Time unavailable';
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return String(timestamp);
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

/**
 * Converts kilometers to nautical miles.
 */
export function kmToNauticalMiles(km) {
  return km / KM_PER_NAUTICAL_MILE;
}

/**
 * Normalizes a scenario string into one of the four supported values.
 */
export function normalizeScenario(scenario) {
  if (typeof scenario !== 'string') {
    return SCENARIOS.NORMAL;
  }
  const upper = scenario.trim().toUpperCase();
  if (
    upper === SCENARIOS.NORMAL ||
    upper === SCENARIOS.RESTRICTED_ZONE ||
    upper === SCENARIOS.HIGH_WAVE ||
    upper === SCENARIOS.SOS
  ) {
    return upper;
  }
  return SCENARIOS.NORMAL;
}

/* -------------------------------------------------------------------------- */
/* GPS Distance & Bearing Calculations                                        */
/* -------------------------------------------------------------------------- */

/**
 * Calculates great-circle distance between two GPS coordinates using the
 * Haversine formula.
 *
 * @param {[number, number]|{lat: number, lng: number}} pointA
 * @param {[number, number]|{lat: number, lng: number}} pointB
 * @param {'km'|'nm'|'m'} [unit='km']
 * @returns {number} Distance in the requested unit.
 */
export function calculateDistance(pointA, pointB, unit = 'km') {
  const a = normalizePoint(pointA);
  const b = normalizePoint(pointB);
  const centralAngle = haversineCentralAngle(a.lat, a.lng, b.lat, b.lng);
  const distanceKm = EARTH_RADIUS_KM * centralAngle;

  return convertFromKm(distanceKm, unit);
}

/**
 * Calculate great-circle distance in meters between two `{ lat, lng }` points
 * using the Haversine formula. Returns `null` if either coordinate is invalid.
 */
export function calculateDistanceMeters(pointA, pointB) {
  if (!isValidPosition(pointA) || !isValidPosition(pointB)) {
    return null;
  }

  const centralAngle = haversineCentralAngle(
    pointA.lat,
    pointA.lng,
    pointB.lat,
    pointB.lng,
  );
  return EARTH_RADIUS_METERS * centralAngle;
}

/**
 * Calculates the initial compass bearing (0-360 degrees) from pointA to pointB.
 */
export function calculateBearing(pointA, pointB) {
  const a = normalizePoint(pointA);
  const b = normalizePoint(pointB);

  const lat1 = toRadians(a.lat);
  const lat2 = toRadians(b.lat);
  const dLng = toRadians(b.lng - a.lng);

  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);

  const theta = Math.atan2(y, x) * RAD_TO_DEG;
  return (theta + 360) % 360;
}

/* -------------------------------------------------------------------------- */
/* Restricted-Zone Polygon Detection & Geofencing (Member 2)                  */
/* -------------------------------------------------------------------------- */

/**
 * Determines whether a vessel GPS coordinate lies inside a restricted zone
 * polygon using the ray-casting (even-odd) algorithm with boundary inclusion.
 *
 * @param {[number, number]|{lat: number, lng: number}} point
 * @param {Array<[number, number]|{lat: number, lng: number}>} polygon
 * @returns {boolean}
 */
export function isInsideRestrictedZone(point, polygon) {
  const p = normalizePoint(point);
  const ring = normalizePolygon(polygon);

  if (ring.length < 3) {
    return false;
  }

  let inside = false;

  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i];
    const b = ring[j];

    if (isPointOnSegment(p, a, b)) {
      return true;
    }

    const intersectsY = (a.lat > p.lat) !== (b.lat > p.lat);
    if (intersectsY) {
      const intersectLng =
        ((b.lng - a.lng) * (p.lat - a.lat)) / (b.lat - a.lat) + a.lng;
      if (p.lng < intersectLng) {
        inside = !inside;
      }
    }
  }

  return inside;
}

/**
 * Finds the closest point on the restricted zone polygon boundary and the
 * Haversine distance to it.
 *
 * @param {[number, number]|{lat: number, lng: number}} point
 * @param {Array<[number, number]|{lat: number, lng: number}>} polygon
 * @returns {{ point: [number, number] | null, distanceKm: number, boundaryDistanceKm?: number, isInside: boolean }}
 */
export function getClosestBoundaryPoint(point, polygon) {
  const p = normalizePoint(point);
  const ring = normalizePolygon(polygon);

  if (ring.length < 3) {
    return { point: null, distanceKm: Infinity, isInside: false };
  }

  const isInside = isInsideRestrictedZone(p, ring);

  let minDistanceKm = Infinity;
  let closest = null;

  for (let i = 0; i < ring.length; i++) {
    const segA = ring[i];
    const segB = ring[(i + 1) % ring.length];
    const result = closestPointOnSegment(p, segA, segB);

    if (result.distanceKm < minDistanceKm) {
      minDistanceKm = result.distanceKm;
      closest = result.point;
    }
  }

  return {
    point: closest ? [closest.lat, closest.lng] : null,
    distanceKm: isInside ? 0 : minDistanceKm,
    boundaryDistanceKm: minDistanceKm,
    isInside,
  };
}

/**
 * Calculates the approximate shortest geographic distance from a vessel position
 * to the restricted zone polygon *boundary* (edge segments, not merely vertices).
 * Returns 0 if the vessel is inside the restricted zone.
 *
 * @param {[number, number]|{lat: number, lng: number}} point
 * @param {Array<[number, number]|{lat: number, lng: number}>} polygon
 * @param {'km'|'nm'|'m'} [unit='km']
 * @returns {number} Distance to the boundary in the requested unit (0 if inside).
 */
export function getRestrictedZoneDistance(point, polygon, unit = 'km') {
  const { distanceKm } = getClosestBoundaryPoint(point, polygon);
  if (!Number.isFinite(distanceKm)) {
    return Infinity;
  }
  return convertFromKm(distanceKm, unit);
}

/**
 * Evaluates maritime risk status and warning messaging from the vessel's
 * current GPS position, active scenario, and restricted zone polygon.
 *
 * @param {[number, number]|{lat: number, lng: number}} position
 * @param {string} [scenario='NORMAL']
 * @param {Array<[number, number]|{lat: number, lng: number}>} [restrictedZone=[]]
 * @param {{ proximityWarningKm?: number, proximityCautionKm?: number }} [options={}]
 * @returns {object} Risk evaluation summary
 */
export function evaluateRisk(
  position,
  scenario = SCENARIOS.NORMAL,
  restrictedZone = [],
  options = {},
) {
  const activeScenario = normalizeScenario(scenario);
  const proximityWarningKm =
    options.proximityWarningKm ?? DEFAULT_PROXIMITY_WARNING_KM;
  const proximityCautionKm =
    options.proximityCautionKm ?? DEFAULT_PROXIMITY_CAUTION_KM;

  const boundary = getClosestBoundaryPoint(position, restrictedZone);
  const distanceKm = boundary.distanceKm;
  const distanceNm = Number.isFinite(distanceKm)
    ? kmToNauticalMiles(distanceKm)
    : Infinity;
  const isInsideZone = boundary.isInside;
  const hasZone = Number.isFinite(distanceKm);
  const isNearZone =
    !isInsideZone && hasZone && distanceKm <= proximityWarningKm;
  const isApproachingCaution =
    !isInsideZone &&
    !isNearZone &&
    hasZone &&
    distanceKm <= proximityCautionKm;

  const distLabel = hasZone
    ? `${distanceKm.toFixed(2)} km (${distanceNm.toFixed(2)} NM)`
    : 'N/A';

  if (activeScenario === SCENARIOS.SOS) {
    const zoneNote = isInsideZone
      ? ' Vessel is also inside the simulated restricted zone.'
      : isNearZone
        ? ` Vessel is ${distLabel} from the restricted zone boundary.`
        : '';

    return {
      status: 'CRITICAL',
      code: 'SOS',
      label: 'SOS Emergency Active',
      message: `EMERGENCY: Simulated SOS distress signal transmitted. Vessel movement stopped.${zoneNote}`,
      severityColor: '#dc2626',
      isInsideZone,
      isNearZone,
      isEmergency: true,
      distanceToZoneKm: distanceKm,
      distanceToZoneNm: distanceNm,
      closestBoundaryPoint: boundary.point,
      scenario: activeScenario,
    };
  }

  if (isInsideZone) {
    return {
      status: 'CRITICAL',
      code: 'ZONE_BREACH',
      label: 'Inside Restricted Zone',
      message:
        'CRITICAL ALERT: Vessel has entered the simulated restricted maritime zone. Alter course toward the green dashed safe route immediately.',
      severityColor: '#dc2626',
      isInsideZone: true,
      isNearZone: true,
      isEmergency: false,
      distanceToZoneKm: 0,
      distanceToZoneNm: 0,
      closestBoundaryPoint: boundary.point,
      scenario: activeScenario,
    };
  }

  if (isNearZone) {
    return {
      status: 'WARNING',
      code: 'ZONE_APPROACH',
      label: 'Restricted Zone Proximity',
      message: `WARNING: Approaching restricted maritime zone — ${distLabel} from boundary. Consider switching to the illustrative green dashed safe route.`,
      severityColor: '#dc2626',
      isInsideZone: false,
      isNearZone: true,
      isEmergency: false,
      distanceToZoneKm: distanceKm,
      distanceToZoneNm: distanceNm,
      closestBoundaryPoint: boundary.point,
      scenario: activeScenario,
    };
  }

  if (activeScenario === SCENARIOS.HIGH_WAVE) {
    const cautionNote = isApproachingCaution
      ? ` Note: ${distLabel} from restricted zone boundary.`
      : '';

    return {
      status: 'WARNING',
      code: 'HIGH_WAVE',
      label: 'High-Wave Advisory',
      message: `HIGH WAVE ALERT: Elevated simulated sea conditions detected. Vessel speed reduced for safety.${cautionNote}`,
      severityColor: '#2563eb',
      isInsideZone: false,
      isNearZone: false,
      isEmergency: false,
      distanceToZoneKm: distanceKm,
      distanceToZoneNm: distanceNm,
      closestBoundaryPoint: boundary.point,
      scenario: activeScenario,
    };
  }

  if (activeScenario === SCENARIOS.RESTRICTED_ZONE) {
    return {
      status: 'WARNING',
      code: 'ZONE_APPROACH',
      label: 'Restricted Zone Course',
      message: `WARNING: Simulated course heading toward restricted maritime zone — currently ${distLabel} from boundary.`,
      severityColor: '#dc2626',
      isInsideZone: false,
      isNearZone: isApproachingCaution,
      isEmergency: false,
      distanceToZoneKm: distanceKm,
      distanceToZoneNm: distanceNm,
      closestBoundaryPoint: boundary.point,
      scenario: activeScenario,
    };
  }

  if (isApproachingCaution) {
    return {
      status: 'CAUTION',
      code: 'ZONE_CAUTION',
      label: 'Monitor Restricted Zone',
      message: `CAUTION: Vessel is ${distLabel} from the simulated restricted zone boundary. Maintain safe clearance.`,
      severityColor: '#d97706',
      isInsideZone: false,
      isNearZone: false,
      isEmergency: false,
      distanceToZoneKm: distanceKm,
      distanceToZoneNm: distanceNm,
      closestBoundaryPoint: boundary.point,
      scenario: activeScenario,
    };
  }

  return {
    status: 'NORMAL',
    code: 'NORMAL',
    label: 'Normal Navigation',
    message: `Vessel operating normally along simulated route. Clearance to restricted zone: ${distLabel}.`,
    severityColor: '#16a34a',
    isInsideZone: false,
    isNearZone: false,
    isEmergency: false,
    distanceToZoneKm: distanceKm,
    distanceToZoneNm: distanceNm,
    closestBoundaryPoint: boundary.point,
    scenario: activeScenario,
  };
}

/* -------------------------------------------------------------------------- */
/* Alert Generation, Weather Risk & Overall Risk Assessment (Member 3)        */
/* -------------------------------------------------------------------------- */

/**
 * Assess vessel proximity to one or more restricted maritime zones.
 *
 * Expected zone shape (Member 2/3 contract):
 *   { id, name, center: { lat, lng }, radiusMeters }
 */
export function assessRestrictedZoneProximity(
  vesselPosition,
  restrictedZones = [],
  customThresholds,
) {
  const thresholds = mergeThresholds(customThresholds);
  const nowIso = new Date().toISOString();

  if (!isValidPosition(vesselPosition)) {
    return {
      riskLevel: RISK_LEVELS.NORMAL,
      validPosition: false,
      isInsideAny: false,
      isApproachingAny: false,
      message:
        'Vessel coordinates are missing or invalid. Restricted-zone proximity cannot be calculated.',
      zones: [],
      alerts: [],
    };
  }

  const zones = Array.isArray(restrictedZones) ? restrictedZones : [];
  if (zones.length === 0) {
    return {
      riskLevel: RISK_LEVELS.NORMAL,
      validPosition: true,
      isInsideAny: false,
      isApproachingAny: false,
      message: 'No restricted maritime zones configured for monitoring.',
      zones: [],
      alerts: [],
    };
  }

  let overallRisk = RISK_LEVELS.NORMAL;
  let isInsideAny = false;
  let isApproachingAny = false;
  const zoneResults = [];
  const alerts = [];

  for (const zone of zones) {
    const zoneName = zone?.name || zone?.id || 'Restricted Zone';
    const radiusMeters =
      typeof zone?.radiusMeters === 'number' &&
      Number.isFinite(zone.radiusMeters) &&
      zone.radiusMeters >= 0
        ? zone.radiusMeters
        : null;

    const distanceMeters = calculateDistanceMeters(vesselPosition, zone?.center);

    if (distanceMeters === null || radiusMeters === null) {
      zoneResults.push({
        id: zone?.id || zoneName,
        name: zoneName,
        center: zone?.center || null,
        radiusMeters,
        distanceMeters: null,
        distanceToBoundaryMeters: null,
        status: 'INVALID_ZONE',
        riskLevel: RISK_LEVELS.NORMAL,
        message: `Zone "${zoneName}" has invalid coordinates or radius.`,
      });
      continue;
    }

    const roundedDistance = Math.round(distanceMeters);
    const distanceToBoundary = Math.max(0, Math.round(distanceMeters - radiusMeters));
    const warningRadius = radiusMeters + thresholds.zoneWarningBufferMeters;

    let status = 'CLEAR';
    let riskLevel = RISK_LEVELS.NORMAL;
    let message = `Vessel is ${distanceToBoundary} m outside "${zoneName}" boundary (${roundedDistance} m from center).`;

    if (distanceMeters <= radiusMeters) {
      status = 'INSIDE';
      riskLevel = RISK_LEVELS.DANGER;
      isInsideAny = true;
      message = `Vessel is INSIDE "${zoneName}" (${roundedDistance} m from center; zone radius ${radiusMeters} m). Exit the zone immediately (simulated alert).`;
      alerts.push(
        createAlertObject({
          id: `zone-inside-${zone?.id || zoneName}`,
          type: EVENT_TYPES.RESTRICTED_ZONE_DANGER,
          severity: RISK_LEVELS.DANGER,
          title: `Inside ${zoneName}`,
          description: message,
          timestamp: nowIso,
          vesselPosition,
          zone: {
            id: zone?.id || zoneName,
            name: zoneName,
            center: zone.center,
            radiusMeters,
            distanceMeters: roundedDistance,
            distanceToBoundaryMeters: 0,
            status,
          },
          isSimulated: true,
        }),
      );
    } else if (distanceMeters <= warningRadius) {
      status = 'APPROACHING';
      riskLevel = RISK_LEVELS.WARNING;
      isApproachingAny = true;
      message = `Vessel is approaching "${zoneName}": ${distanceToBoundary} m from boundary (simulated warning buffer: ${thresholds.zoneWarningBufferMeters} m).`;
      alerts.push(
        createAlertObject({
          id: `zone-approach-${zone?.id || zoneName}`,
          type: EVENT_TYPES.RESTRICTED_ZONE_WARNING,
          severity: RISK_LEVELS.WARNING,
          title: `Approaching ${zoneName}`,
          description: message,
          timestamp: nowIso,
          vesselPosition,
          zone: {
            id: zone?.id || zoneName,
            name: zoneName,
            center: zone.center,
            radiusMeters,
            distanceMeters: roundedDistance,
            distanceToBoundaryMeters: distanceToBoundary,
            status,
          },
          isSimulated: true,
        }),
      );
    }

    overallRisk = maxRiskLevel(overallRisk, riskLevel);
    zoneResults.push({
      id: zone?.id || zoneName,
      name: zoneName,
      center: zone.center,
      radiusMeters,
      distanceMeters: roundedDistance,
      distanceToBoundaryMeters: distanceToBoundary,
      status,
      riskLevel,
      message,
    });
  }

  let summaryMessage = 'Vessel is clear of all monitored restricted zones.';
  if (isInsideAny) {
    summaryMessage = 'CRITICAL: Vessel is inside a restricted maritime zone (simulated prototype logic).';
  } else if (isApproachingAny) {
    summaryMessage = 'CAUTION: Vessel is approaching a restricted maritime zone (simulated prototype logic).';
  }

  return {
    riskLevel: overallRisk,
    validPosition: true,
    isInsideAny,
    isApproachingAny,
    message: summaryMessage,
    zones: zoneResults,
    alerts,
  };
}

/**
 * Evaluate simulated weather risk from wave height (meters) and wind speed (km/h).
 * SIMULATED PROTOTYPE LOGIC — not official marine weather advisories.
 */
export function evaluateWeatherRisk(weather, customThresholds) {
  const thresholds = mergeThresholds(customThresholds);
  const timestamp = weather?.timestamp || new Date().toISOString();
  const isSimulated = weather?.isSimulated !== false;

  if (!weather || typeof weather !== 'object') {
    return {
      riskLevel: RISK_LEVELS.NORMAL,
      waveRisk: RISK_LEVELS.NORMAL,
      windRisk: RISK_LEVELS.NORMAL,
      waveHeightMeters: null,
      windSpeedKmh: null,
      message: 'Weather data unavailable. Displaying fallback normal status.',
      alerts: [],
      isSimulated: true,
    };
  }

  const waveHeight =
    typeof weather.waveHeightMeters === 'number' &&
    Number.isFinite(weather.waveHeightMeters) &&
    weather.waveHeightMeters >= 0
      ? weather.waveHeightMeters
      : null;

  const windSpeed =
    typeof weather.windSpeedKmh === 'number' &&
    Number.isFinite(weather.windSpeedKmh) &&
    weather.windSpeedKmh >= 0
      ? weather.windSpeedKmh
      : null;

  const alerts = [];
  let waveRisk = RISK_LEVELS.NORMAL;
  let windRisk = RISK_LEVELS.NORMAL;

  if (waveHeight !== null) {
    if (waveHeight >= thresholds.waveDangerMeters) {
      waveRisk = RISK_LEVELS.DANGER;
      alerts.push(
        createAlertObject({
          id: 'weather-high-wave-danger',
          type: EVENT_TYPES.HIGH_WAVE,
          severity: RISK_LEVELS.DANGER,
          title: 'Dangerous High Waves',
          description: `Simulated wave height is ${waveHeight.toFixed(1)} m (danger threshold: ${thresholds.waveDangerMeters.toFixed(1)} m). Avoid open water and consider returning to harbor.`,
          timestamp,
          isSimulated,
        }),
      );
    } else if (waveHeight >= thresholds.waveWarningMeters) {
      waveRisk = RISK_LEVELS.WARNING;
      alerts.push(
        createAlertObject({
          id: 'weather-high-wave-warning',
          type: EVENT_TYPES.HIGH_WAVE,
          severity: RISK_LEVELS.WARNING,
          title: 'High Wave Warning',
          description: `Simulated wave height is ${waveHeight.toFixed(1)} m (warning threshold: ${thresholds.waveWarningMeters.toFixed(1)} m). Exercise extra caution on small vessels.`,
          timestamp,
          isSimulated,
        }),
      );
    }
  }

  if (windSpeed !== null) {
    if (windSpeed >= thresholds.windDangerKmh) {
      windRisk = RISK_LEVELS.DANGER;
      alerts.push(
        createAlertObject({
          id: 'weather-strong-wind-danger',
          type: EVENT_TYPES.STRONG_WIND,
          severity: RISK_LEVELS.DANGER,
          title: 'Dangerous Strong Winds',
          description: `Simulated wind speed is ${windSpeed.toFixed(0)} km/h (danger threshold: ${thresholds.windDangerKmh} km/h). Unsafe simulated conditions for small fishing boats.`,
          timestamp,
          isSimulated,
        }),
      );
    } else if (windSpeed >= thresholds.windWarningKmh) {
      windRisk = RISK_LEVELS.WARNING;
      alerts.push(
        createAlertObject({
          id: 'weather-strong-wind-warning',
          type: EVENT_TYPES.STRONG_WIND,
          severity: RISK_LEVELS.WARNING,
          title: 'Strong Wind Warning',
          description: `Simulated wind speed is ${windSpeed.toFixed(0)} km/h (warning threshold: ${thresholds.windWarningKmh} km/h). Monitor heading and stability closely.`,
          timestamp,
          isSimulated,
        }),
      );
    }
  }

  const overallRisk = maxRiskLevel(waveRisk, windRisk);

  let message = 'Simulated marine weather conditions are within normal prototype limits.';
  if (waveHeight === null && windSpeed === null) {
    message = 'Weather measurements are missing or invalid.';
  } else if (overallRisk === RISK_LEVELS.DANGER) {
    message = 'DANGER: Simulated wave or wind conditions exceed prototype danger thresholds.';
  } else if (overallRisk === RISK_LEVELS.WARNING) {
    message = 'WARNING: Simulated wave or wind conditions require increased caution.';
  }

  return {
    riskLevel: overallRisk,
    waveRisk,
    windRisk,
    waveHeightMeters: waveHeight,
    windSpeedKmh: windSpeed,
    condition: weather.condition || 'Unspecified simulated conditions',
    message,
    alerts,
    isSimulated,
  };
}

/**
 * Compute overall voyage risk by combining restricted-zone proximity,
 * weather risk, and the active dashboard scenario.
 */
export function assessOverallRisk({
  vesselPosition,
  weather,
  restrictedZones = [],
  scenario = SCENARIOS.NORMAL,
  thresholds,
} = {}) {
  const nowIso = new Date().toISOString();
  const zoneAssessment = assessRestrictedZoneProximity(
    vesselPosition,
    restrictedZones,
    thresholds,
  );
  const weatherAssessment = evaluateWeatherRisk(weather, thresholds);

  const alerts = [...zoneAssessment.alerts, ...weatherAssessment.alerts];
  let riskLevel = maxRiskLevel(zoneAssessment.riskLevel, weatherAssessment.riskLevel);

  // Surface a critical alert banner when the team switches to the SOS scenario.
  if (scenario === SCENARIOS.SOS) {
    riskLevel = RISK_LEVELS.DANGER;
    alerts.unshift(
      createAlertObject({
        id: 'scenario-sos-danger',
        type: EVENT_TYPES.SOS_ACTIVATED,
        severity: RISK_LEVELS.DANGER,
        title: 'SOS Emergency Scenario Active',
        description:
          'Simulated emergency scenario selected. Use the SOS Panel confirmation workflow to activate or cancel a demo distress alert.',
        timestamp: nowIso,
        vesselPosition,
        isSimulated: true,
      }),
    );
  }

  // If the RESTRICTED_ZONE demo scenario is selected while coordinates are still
  // outside every zone (e.g., before map integration), surface a clearly labeled
  // simulated demo warning without falsifying the Haversine calculation.
  if (
    scenario === SCENARIOS.RESTRICTED_ZONE &&
    !zoneAssessment.isInsideAny &&
    !zoneAssessment.isApproachingAny
  ) {
    const firstZone = zoneAssessment.zones[0] || FALLBACK_RESTRICTED_ZONES[0];
    riskLevel = maxRiskLevel(riskLevel, RISK_LEVELS.WARNING);
    alerts.unshift(
      createAlertObject({
        id: `scenario-restricted-zone-demo-${firstZone?.id || 'zone-1'}`,
        type: EVENT_TYPES.RESTRICTED_ZONE_WARNING,
        severity: RISK_LEVELS.WARNING,
        title: 'Simulated Restricted-Zone Alert',
        description: `RESTRICTED_ZONE demo scenario is active. Haversine check is monitoring "${firstZone?.name || 'Restricted Fishing Zone'}" (current coordinates are outside the warning buffer).`,
        timestamp: nowIso,
        vesselPosition,
        zone: firstZone
          ? {
              id: firstZone.id,
              name: firstZone.name,
              center: firstZone.center,
              radiusMeters: firstZone.radiusMeters,
              distanceMeters: firstZone.distanceMeters ?? null,
              distanceToBoundaryMeters: firstZone.distanceToBoundaryMeters ?? null,
              status: firstZone.status || 'DEMO_SCENARIO',
            }
          : null,
        isSimulated: true,
      }),
    );
  }

  // Order alerts by severity (DANGER first, then WARNING, then NORMAL).
  alerts.sort(
    (a, b) => (RISK_PRIORITY[b.severity] ?? 0) - (RISK_PRIORITY[a.severity] ?? 0),
  );

  let summaryMessage = 'All monitored simulated conditions are NORMAL.';
  if (riskLevel === RISK_LEVELS.DANGER) {
    summaryMessage =
      'DANGER: Immediate attention recommended (simulated prototype risk assessment).';
  } else if (riskLevel === RISK_LEVELS.WARNING) {
    summaryMessage =
      'WARNING: One or more simulated safety conditions require caution.';
  }

  return {
    riskLevel,
    message: summaryMessage,
    alerts,
    zoneAssessment,
    weatherAssessment,
    thresholds: mergeThresholds(thresholds),
    isSimulated: true,
    disclaimer:
      'Simulated prototype logic only — not official maritime safety limits.',
  };
}

/* -------------------------------------------------------------------------- */
/* Voyage Event Logging & LocalStorage Persistence (Member 3)                 */
/* -------------------------------------------------------------------------- */

/**
 * Evaluates distance from a vessel position to marked underwater hazards
 * (rocks and coral reefs). Returns nearest hazard and active warnings.
 * NOTE: Marked hazards are illustrative only and do not cover all real obstacles.
 */
export function evaluateUnderwaterHazards(
  position,
  hazards = [],
  warningKm = 1.0,
) {
  if (!Array.isArray(hazards) || hazards.length === 0) {
    return { nearestHazard: null, distanceKm: Infinity, warnings: [] };
  }

  let vessel;
  try {
    vessel = normalizePoint(position);
  } catch {
    return { nearestHazard: null, distanceKm: Infinity, warnings: [] };
  }

  let nearestHazard = null;
  let minDistanceKm = Infinity;
  const warnings = [];

  for (const hazard of hazards) {
    if (!hazard?.coordinates) continue;
    const distKm = calculateDistance(vessel, hazard.coordinates, 'km');
    if (distKm < minDistanceKm) {
      minDistanceKm = distKm;
      nearestHazard = { ...hazard, distanceKm: distKm };
    }
    if (distKm <= warningKm) {
      warnings.push({
        id: hazard.id || hazard.name,
        name: hazard.name,
        kind: hazard.kind || 'HAZARD',
        coordinates: hazard.coordinates,
        distanceKm: Number(distKm.toFixed(2)),
        message: `Vessel is ${distKm.toFixed(2)} km from marked hazard "${hazard.name}" (illustrative obstacle data).`,
      });
    }
  }

  warnings.sort((a, b) => a.distanceKm - b.distanceKm);

  return {
    nearestHazard,
    distanceKm: minDistanceKm,
    warnings,
  };
}

/**
 * Checks whether a candidate route avoids the restricted polygon and stays
 * clear of marked underwater hazards. Samples intermediate points along each
 * route segment so polygon crossings between waypoints are detected.
 */
export function checkRouteSafety(
  route,
  restrictedPolygon = [],
  hazards = [],
  hazardClearanceKm = 0.5,
) {
  if (!Array.isArray(route) || route.length < 2) {
    return {
      isSafe: false,
      entersRestrictedZone: false,
      minZoneDistanceKm: Infinity,
      hazardConflicts: [],
      reason: 'Route does not contain enough waypoints to verify.',
    };
  }

  const samplesPerSegment = 12;
  let entersRestrictedZone = false;
  let minZoneDistanceKm = Infinity;
  const conflictMap = new Map();

  for (let i = 0; i < route.length - 1; i++) {
    const start = normalizePoint(route[i]);
    const end = normalizePoint(route[i + 1]);

    for (let s = 0; s <= samplesPerSegment; s++) {
      const t = s / samplesPerSegment;
      const sample = [
        start.lat + (end.lat - start.lat) * t,
        start.lng + (end.lng - start.lng) * t,
      ];

      if (restrictedPolygon.length >= 3) {
        if (isInsideRestrictedZone(sample, restrictedPolygon)) {
          entersRestrictedZone = true;
          minZoneDistanceKm = 0;
        } else {
          const dZone = getRestrictedZoneDistance(sample, restrictedPolygon, 'km');
          if (dZone < minZoneDistanceKm) {
            minZoneDistanceKm = dZone;
          }
        }
      }

      for (const hazard of hazards) {
        if (!hazard?.coordinates) continue;
        const dHaz = calculateDistance(sample, hazard.coordinates, 'km');
        if (dHaz <= hazardClearanceKm) {
          const existing = conflictMap.get(hazard.id || hazard.name);
          if (!existing || dHaz < existing.distanceKm) {
            conflictMap.set(hazard.id || hazard.name, {
              id: hazard.id || hazard.name,
              name: hazard.name,
              kind: hazard.kind || 'HAZARD',
              distanceKm: Number(dHaz.toFixed(2)),
            });
          }
        }
      }
    }
  }

  const hazardConflicts = Array.from(conflictMap.values());
  const isSafe = !entersRestrictedZone && hazardConflicts.length === 0;

  let reason = 'Route avoids the simulated restricted zone and marked hazards (illustrative check only).';
  if (entersRestrictedZone) {
    reason = 'Candidate route intersects the simulated restricted maritime zone.';
  } else if (hazardConflicts.length > 0) {
    reason = `Candidate route passes close to marked hazard: ${hazardConflicts[0].name}.`;
  }

  return {
    isSafe,
    entersRestrictedZone,
    minZoneDistanceKm,
    hazardConflicts,
    reason,
  };
}

/**
 * Converts a polygon restricted zone into an approximate circular descriptor
 * so circular-zone summary helpers can reference the same coordinates.
 */
export function polygonToZoneSummary(polygonZone) {
  const coords = polygonZone?.coordinates;
  if (!Array.isArray(coords) || coords.length < 3) {
    return FALLBACK_RESTRICTED_ZONES[0];
  }

  const pts = coords.map(normalizePoint);
  const centerLat = pts.reduce((sum, p) => sum + p.lat, 0) / pts.length;
  const centerLng = pts.reduce((sum, p) => sum + p.lng, 0) / pts.length;
  const center = { lat: centerLat, lng: centerLng };

  let maxRadiusMeters = 0;
  for (const pt of pts) {
    const d = calculateDistanceMeters(center, pt);
    if (d !== null && d > maxRadiusMeters) {
      maxRadiusMeters = d;
    }
  }

  return {
    id: polygonZone.id || 'restricted-zone-poly',
    name: polygonZone.name || 'Restricted Maritime Zone',
    center,
    radiusMeters: Math.round(maxRadiusMeters),
  };
}

/**
 * Create a standardized voyage event matching the project contract:
 *   { id, type, message, timestamp, severity, vesselName?, coordinates?, scenario? }
 */
export function createVoyageEvent({
  id,
  type = EVENT_TYPES.VOYAGE_STARTED,
  message = 'Voyage event recorded',
  timestamp,
  severity = RISK_LEVELS.NORMAL,
  vesselName,
  coordinates,
  scenario,
} = {}) {
  const safeSeverity = RISK_LEVELS[severity] ? severity : RISK_LEVELS.NORMAL;
  const isoTimestamp = timestamp || new Date().toISOString();
  const uniqueId =
    id ||
    `${type}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  const event = {
    id: String(uniqueId),
    type: String(type),
    message: String(message),
    timestamp: isoTimestamp,
    severity: safeSeverity,
  };

  if (vesselName) event.vesselName = String(vesselName);
  if (coordinates) event.coordinates = coordinates;
  if (scenario) event.scenario = String(scenario);

  return event;
}

/**
 * Sort events newest first using ISO timestamps safely.
 */
export function sortEventsNewestFirst(events = []) {
  if (!Array.isArray(events)) return [];
  return [...events].sort((a, b) => {
    const timeA = Date.parse(a?.timestamp || '') || 0;
    const timeB = Date.parse(b?.timestamp || '') || 0;
    return timeB - timeA;
  });
}

/**
 * Remove duplicate events by exact id and keep entries sorted newest first.
 */
export function deduplicateEvents(events = []) {
  if (!Array.isArray(events)) return [];
  const seenIds = new Set();
  const unique = [];

  for (const event of sortEventsNewestFirst(events)) {
    if (!event || typeof event !== 'object') continue;
    const eventId = event.id ? String(event.id) : null;
    if (eventId && seenIds.has(eventId)) continue;
    if (eventId) seenIds.add(eventId);
    unique.push(event);
  }

  return unique;
}

/**
 * Append a new event only if it is not a duplicate id or an identical
 * type/message/severity entry recorded within `dedupeWindowMs`.
 */
export function mergeUniqueEvent(events = [], newEvent, dedupeWindowMs = 60000) {
  if (!newEvent || typeof newEvent !== 'object') {
    return deduplicateEvents(events);
  }

  const normalized = createVoyageEvent(newEvent);
  const existingList = deduplicateEvents(events);
  const newTime = Date.parse(normalized.timestamp) || 0;

  const isDuplicate = existingList.some((item) => {
    if (item.id === normalized.id) return true;
    const itemTime = Date.parse(item.timestamp) || 0;
    const withinWindow = Math.abs(newTime - itemTime) <= dedupeWindowMs;
    return (
      withinWindow &&
      item.type === normalized.type &&
      item.message === normalized.message &&
      item.severity === normalized.severity
    );
  });

  if (isDuplicate) return existingList;
  return sortEventsNewestFirst([normalized, ...existingList]);
}

export function loadStoredEvents(storageKey = STORAGE_KEYS.EVENT_HISTORY) {
  const storage = getSafeLocalStorage();
  if (!storage) return [];
  try {
    const raw = storage.getItem(storageKey);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return deduplicateEvents(Array.isArray(parsed) ? parsed : []);
  } catch {
    return [];
  }
}

export function saveStoredEvents(events, storageKey = STORAGE_KEYS.EVENT_HISTORY) {
  const storage = getSafeLocalStorage();
  if (!storage) return;
  try {
    storage.setItem(storageKey, JSON.stringify(deduplicateEvents(events)));
  } catch {
    // Ignore storage quota or privacy-mode errors gracefully.
  }
}

export function saveLastKnownPosition(
  position,
  timestamp = new Date().toISOString(),
  storageKey = STORAGE_KEYS.LAST_KNOWN_POSITION,
) {
  if (!isValidPosition(position)) return null;
  const record = {
    position: { lat: position.lat, lng: position.lng },
    timestamp,
    label: 'LAST KNOWN / CACHED DATA',
  };
  const storage = getSafeLocalStorage();
  if (storage) {
    try {
      storage.setItem(storageKey, JSON.stringify(record));
    } catch {
      // Ignore storage errors gracefully.
    }
  }
  return record;
}

export function loadLastKnownPosition(
  storageKey = STORAGE_KEYS.LAST_KNOWN_POSITION,
) {
  const storage = getSafeLocalStorage();
  if (!storage) return null;
  try {
    const raw = storage.getItem(storageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!isValidPosition(parsed?.position)) return null;
    return {
      position: { lat: parsed.position.lat, lng: parsed.position.lng },
      timestamp: parsed.timestamp || null,
      label: 'LAST KNOWN / CACHED DATA',
    };
  } catch {
    return null;
  }
}

export function saveLastWeather(
  weather,
  timestamp = new Date().toISOString(),
  storageKey = STORAGE_KEYS.LAST_WEATHER,
) {
  if (!weather || typeof weather !== 'object') return null;
  const record = {
    weather: { ...weather },
    timestamp,
    label: 'LAST KNOWN / CACHED DATA',
  };
  const storage = getSafeLocalStorage();
  if (storage) {
    try {
      storage.setItem(storageKey, JSON.stringify(record));
    } catch {
      // Ignore storage errors gracefully.
    }
  }
  return record;
}

export function loadLastWeather(storageKey = STORAGE_KEYS.LAST_WEATHER) {
  const storage = getSafeLocalStorage();
  if (!storage) return null;
  try {
    const raw = storage.getItem(storageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.weather || typeof parsed.weather !== 'object') return null;
    return {
      weather: parsed.weather,
      timestamp: parsed.timestamp || null,
      label: 'LAST KNOWN / CACHED DATA',
    };
  } catch {
    return null;
  }
}

export function saveActiveVoyage(
  voyage,
  storageKey = STORAGE_KEYS.ACTIVE_VOYAGE,
) {
  const storage = getSafeLocalStorage();
  if (!storage) return;
  try {
    if (!voyage) {
      storage.removeItem(storageKey);
    } else {
      storage.setItem(storageKey, JSON.stringify(voyage));
    }
  } catch {
    // Ignore storage errors gracefully.
  }
}

export function loadActiveVoyage(storageKey = STORAGE_KEYS.ACTIVE_VOYAGE) {
  const storage = getSafeLocalStorage();
  if (!storage) return null;
  try {
    const raw = storage.getItem(storageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || !parsed.id) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveCompletedVoyages(
  voyages,
  storageKey = STORAGE_KEYS.COMPLETED_VOYAGES,
) {
  const storage = getSafeLocalStorage();
  if (!storage) return;
  try {
    storage.setItem(
      storageKey,
      JSON.stringify(Array.isArray(voyages) ? voyages : []),
    );
  } catch {
    // Ignore storage errors gracefully.
  }
}

export function loadCompletedVoyages(
  storageKey = STORAGE_KEYS.COMPLETED_VOYAGES,
) {
  const storage = getSafeLocalStorage();
  if (!storage) return [];
  try {
    const raw = storage.getItem(storageKey);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}
