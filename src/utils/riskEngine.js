/**
 * Maritime Safety & Voyage Monitoring - Risk Engine (Member 3)
 *
 * DISCLAIMER: All thresholds, zones, and calculations in this file are
 * SIMULATED PROTOTYPE LOGIC for hackathon demonstration purposes only.
 * They are NOT official maritime safety limits or navigation guidance.
 */

export const RISK_LEVELS = {
  NORMAL: 'NORMAL',
  WARNING: 'WARNING',
  DANGER: 'DANGER',
};

export const SCENARIOS = {
  NORMAL: 'NORMAL',
  RESTRICTED_ZONE: 'RESTRICTED_ZONE',
  HIGH_WAVE: 'HIGH_WAVE',
  SOS: 'SOS',
};

export const EVENT_TYPES = {
  VOYAGE_STARTED: 'VOYAGE_STARTED',
  RESTRICTED_ZONE_WARNING: 'RESTRICTED_ZONE_WARNING',
  RESTRICTED_ZONE_DANGER: 'RESTRICTED_ZONE_DANGER',
  HIGH_WAVE: 'HIGH_WAVE',
  STRONG_WIND: 'STRONG_WIND',
  SOS_ACTIVATED: 'SOS_ACTIVATED',
  SOS_CANCELLED: 'SOS_CANCELLED',
  CONNECTIVITY_LOST: 'CONNECTIVITY_LOST',
  CONNECTIVITY_RESTORED: 'CONNECTIVITY_RESTORED',
};

/**
 * Shared LocalStorage keys used across Member 3 components so there is a
 * single consistent persistence schema with no conflicting copies.
 */
export const STORAGE_KEYS = {
  EVENT_HISTORY: 'maritime_safety_event_history_v1',
  LAST_KNOWN_POSITION: 'maritime_safety_last_known_position_v1',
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

const EARTH_RADIUS_METERS = 6371000;

const RISK_PRIORITY = {
  [RISK_LEVELS.NORMAL]: 0,
  [RISK_LEVELS.WARNING]: 1,
  [RISK_LEVELS.DANGER]: 2,
};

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

function toRadians(degrees) {
  return (degrees * Math.PI) / 180;
}

/**
 * Calculate great-circle distance in meters between two `{ lat, lng }` points
 * using the Haversine formula. Returns `null` if either coordinate is invalid.
 */
export function calculateDistanceMeters(pointA, pointB) {
  if (!isValidPosition(pointA) || !isValidPosition(pointB)) {
    return null;
  }

  const dLat = toRadians(pointB.lat - pointA.lat);
  const dLng = toRadians(pointB.lng - pointA.lng);
  const lat1 = toRadians(pointA.lat);
  const lat2 = toRadians(pointB.lat);

  const sinHalfLat = Math.sin(dLat / 2);
  const sinHalfLng = Math.sin(dLng / 2);

  const h =
    sinHalfLat * sinHalfLat +
    Math.cos(lat1) * Math.cos(lat2) * sinHalfLng * sinHalfLng;

  // Clamp to [0, 1] to guard against floating-point overshoot on antipodal points.
  const clamped = Math.min(1, Math.max(0, h));
  const centralAngle = 2 * Math.atan2(Math.sqrt(clamped), Math.sqrt(1 - clamped));

  return EARTH_RADIUS_METERS * centralAngle;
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

/**
 * Assess vessel proximity to one or more restricted maritime zones.
 *
 * Expected zone shape (Member 2 contract):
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

/**
 * Create a standardized voyage event matching the project contract:
 *   { id, type, message, timestamp, severity }
 */
export function createVoyageEvent({
  id,
  type = EVENT_TYPES.VOYAGE_STARTED,
  message = 'Voyage event recorded',
  timestamp,
  severity = RISK_LEVELS.NORMAL,
} = {}) {
  const safeSeverity = RISK_LEVELS[severity] ? severity : RISK_LEVELS.NORMAL;
  const isoTimestamp = timestamp || new Date().toISOString();
  const uniqueId =
    id ||
    `${type}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  return {
    id: String(uniqueId),
    type: String(type),
    message: String(message),
    timestamp: isoTimestamp,
    severity: safeSeverity,
  };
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

function getSafeLocalStorage() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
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
