/**
 * MARITIME RISK ENGINE
 *
 * Reusable geographic and risk evaluation helpers for simulated vessel tracking.
 * Accepts coordinates as either [lat, lng] arrays or { lat, lng } objects.
 *
 * NOTE: Designed for illustrative/simulated map monitoring. Not certified for
 * real-world maritime navigation or safety-of-life-at-sea (SOLAS) operations.
 */

const EARTH_RADIUS_KM = 6371.0088;
const KM_PER_NAUTICAL_MILE = 1.852;
const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;
const EPSILON = 1e-12;

export const DEFAULT_PROXIMITY_WARNING_KM = 1.5;
export const DEFAULT_PROXIMITY_CAUTION_KM = 2.5;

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
 * Converts kilometers to nautical miles.
 */
export function kmToNauticalMiles(km) {
  return km / KM_PER_NAUTICAL_MILE;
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
 * Normalizes a scenario string into one of the four supported values.
 */
export function normalizeScenario(scenario) {
  if (typeof scenario !== 'string') {
    return 'NORMAL';
  }
  const upper = scenario.trim().toUpperCase();
  if (
    upper === 'NORMAL' ||
    upper === 'RESTRICTED_ZONE' ||
    upper === 'HIGH_WAVE' ||
    upper === 'SOS'
  ) {
    return upper;
  }
  return 'NORMAL';
}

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

  const dLat = (b.lat - a.lat) * DEG_TO_RAD;
  const dLng = (b.lng - a.lng) * DEG_TO_RAD;
  const lat1 = a.lat * DEG_TO_RAD;
  const lat2 = b.lat * DEG_TO_RAD;

  const sinHalfLat = Math.sin(dLat / 2);
  const sinHalfLng = Math.sin(dLng / 2);

  const h =
    sinHalfLat * sinHalfLat +
    Math.cos(lat1) * Math.cos(lat2) * sinHalfLng * sinHalfLng;

  const clampedH = Math.min(1, Math.max(0, h));
  const centralAngle = 2 * Math.atan2(Math.sqrt(clampedH), Math.sqrt(1 - clampedH));
  const distanceKm = EARTH_RADIUS_KM * centralAngle;

  return convertFromKm(distanceKm, unit);
}

/**
 * Calculates the initial compass bearing (0-360 degrees) from pointA to pointB.
 */
export function calculateBearing(pointA, pointB) {
  const a = normalizePoint(pointA);
  const b = normalizePoint(pointB);

  const lat1 = a.lat * DEG_TO_RAD;
  const lat2 = b.lat * DEG_TO_RAD;
  const dLng = (b.lng - a.lng) * DEG_TO_RAD;

  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);

  const theta = Math.atan2(y, x) * RAD_TO_DEG;
  return (theta + 360) % 360;
}

/**
 * Checks whether a point lies directly on the line segment [segA, segB]
 * within a small tolerance (in local tangent-plane degrees).
 */
function isPointOnSegment(point, segA, segB) {
  const cosLat = Math.cos(point.lat * DEG_TO_RAD);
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
 * Finds the closest geographic point on a polygon edge segment [segA, segB]
 * to a reference point using a local equirectangular tangent-plane projection
 * clamped to t in [0, 1], then measures distance with the Haversine formula.
 */
function closestPointOnSegment(point, segA, segB) {
  const refLatRad = ((point.lat + segA.lat + segB.lat) / 3) * DEG_TO_RAD;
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

/**
 * Finds the closest point on the restricted zone polygon boundary and the
 * Haversine distance to it.
 *
 * @param {[number, number]|{lat: number, lng: number}} point
 * @param {Array<[number, number]|{lat: number, lng: number}>} polygon
 * @returns {{ point: [number, number] | null, distanceKm: number, isInside: boolean }}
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
  scenario = 'NORMAL',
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

  if (activeScenario === 'SOS') {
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

  if (activeScenario === 'HIGH_WAVE') {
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

  if (activeScenario === 'RESTRICTED_ZONE') {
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
