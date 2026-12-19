import {
  calculateDistance,
  checkRouteSafety,
  getClosestBoundaryPoint,
  isInsideRestrictedZone,
} from '../utils/riskEngine.js';

/**
 * ILLUSTRATIVE & SIMULATED MARITIME MAP DATA
 *
 * DISCLAIMER: All coordinates, vessel positions, routes, speeds, wave metrics,
 * restricted zone boundaries, underwater rocks, and coral reefs in this file
 * are ENTIRELY SIMULATED and ILLUSTRATIVE for software demonstration purposes.
 * They must NOT be used for real-world maritime navigation, safety, or routing.
 */

export const DATA_DISCLAIMER =
  'Simulated & illustrative data only — not actual maritime navigation data.';

/**
 * Default map viewport centered over illustrative open water west of Kochi
 * (Arabian Sea region; purely simulated scenario coordinates).
 * Format: [latitude, longitude]
 */
export const MAP_CENTER = [9.92, 75.965];
export const DEFAULT_ZOOM = 12;
export const MIN_ZOOM = 5;
export const MAX_ZOOM = 18;

/**
 * Supported voyage scenario identifiers.
 */
export const SCENARIOS = {
  NORMAL: 'NORMAL',
  RESTRICTED_ZONE: 'RESTRICTED_ZONE',
  HIGH_WAVE: 'HIGH_WAVE',
  SOS: 'SOS',
};

/**
 * Risk proximity thresholds (in kilometers) around the restricted zone boundary.
 */
export const RISK_THRESHOLDS = {
  proximityWarningKm: 1.5, // ~0.81 nautical miles
  proximityCautionKm: 2.5, // ~1.35 nautical miles
  hazardWarningKm: 1.0, // ~0.54 nautical miles for marked underwater hazards
};

/**
 * Simulated vessel speeds in knots for each scenario (illustrative only).
 */
export const SIMULATED_SPEEDS = {
  NORMAL: { base: 11.4, min: 10.6, max: 12.2 },
  RESTRICTED_ZONE: { base: 9.8, min: 8.8, max: 10.5 },
  HIGH_WAVE: { base: 5.2, min: 4.3, max: 6.1 },
  SOS: { base: 0.0, min: 0.0, max: 0.0 },
};

/**
 * Illustrative environmental/operational metadata per scenario.
 */
export const SCENARIO_META = {
  NORMAL: {
    id: 'NORMAL',
    label: 'Normal Navigation',
    shortLabel: 'NORMAL',
    routeColor: '#16a34a',
    accentColor: '#16a34a',
    waveHeightMeters: 1.1,
    windKnots: 9,
    description: 'Vessel proceeding along simulated open-water fishing route.',
    isIllustrative: true,
  },
  RESTRICTED_ZONE: {
    id: 'RESTRICTED_ZONE',
    label: 'Restricted Zone Approach',
    shortLabel: 'RESTRICTED ZONE',
    routeColor: '#dc2626',
    accentColor: '#dc2626',
    waveHeightMeters: 1.4,
    windKnots: 12,
    description:
      'Simulated course intersecting an illustrative restricted maritime zone.',
    isIllustrative: true,
  },
  HIGH_WAVE: {
    id: 'HIGH_WAVE',
    label: 'High-Wave Advisory',
    shortLabel: 'HIGH WAVE',
    routeColor: '#2563eb',
    accentColor: '#2563eb',
    waveHeightMeters: 3.8,
    windKnots: 28,
    description:
      'Elevated simulated sea state detected; vessel operating at reduced speed.',
    isIllustrative: true,
  },
  SOS: {
    id: 'SOS',
    label: 'SOS Emergency',
    shortLabel: 'SOS',
    routeColor: '#dc2626',
    accentColor: '#dc2626',
    waveHeightMeters: 2.1,
    windKnots: 16,
    description:
      'Simulated emergency distress signal active. Vessel movement halted.',
    isIllustrative: true,
  },
};

/**
 * Illustrative vessel metadata (default fallback when no custom voyage is registered).
 */
export const SIMULATED_VESSEL = {
  id: 'SIM-FV-204',
  name: 'MV Horizon (Simulated)',
  type: 'Illustrative Coastal Fishing Vessel',
  callSign: 'SIM-204',
  isIllustrative: true,
};

/**
 * Predefined simulated starting locations and destinations for the Start New Voyage form.
 */
export const PREDEFINED_LOCATIONS = [
  {
    id: 'kochi-harbor',
    name: 'Kochi Fishing Harbor (Simulated)',
    coordinates: [9.892, 75.886],
    region: 'Southwest Sector',
  },
  {
    id: 'vypeen-anchorage',
    name: 'Vypeen Outer Anchorage (Simulated)',
    coordinates: [9.960, 76.040],
    region: 'Northeast Sector',
  },
  {
    id: 'munambam-bank',
    name: 'Munambam Fishing Bank (Simulated)',
    coordinates: [9.935, 76.024],
    region: 'East Sector',
  },
  {
    id: 'chellanam-point',
    name: 'Chellanam Offshore Point (Simulated)',
    coordinates: [9.886, 75.892],
    region: 'South Approach',
  },
  {
    id: 'arabian-grid-west',
    name: 'Arabian Sea West Grid (Simulated)',
    coordinates: [9.899, 75.916],
    region: 'West Channel',
  },
];

/**
 * Illustrative restricted maritime zone polygon ([lat, lng] vertices).
 * Represents a simulated exclusion area for proximity & containment testing.
 */
export const RESTRICTED_ZONE = {
  id: 'sim-rz-alpha',
  name: 'Restricted Maritime Zone Alpha (Illustrative)',
  reason: 'Simulated maritime exclusion zone — unauthorized entry prohibited.',
  isIllustrative: true,
  coordinates: [
    [9.956, 75.946],
    [9.963, 75.997],
    [9.938, 76.012],
    [9.919, 75.994],
    [9.921, 75.949],
    [9.940, 75.935],
  ],
};

/**
 * Illustrative alternative safe route avoiding the restricted zone,
 * underwater rocks, and coral reefs (displayed as a green dashed line).
 */
export const ALTERNATIVE_SAFE_ROUTE = {
  id: 'sim-safe-route-01',
  name: 'Alternative Safe Route (Illustrative)',
  description:
    'Simulated detour routing south and east clear of the restricted zone and mapped hazards.',
  isIllustrative: true,
  coordinates: [
    [9.892, 75.886],
    [9.882, 75.918],
    [9.878, 75.956],
    [9.884, 75.996],
    [9.899, 76.028],
    [9.924, 76.042],
    [9.956, 76.041],
    [9.978, 76.030],
  ],
};

/**
 * Illustrative vessel movement routes for all four scenarios ([lat, lng]).
 */
export const SCENARIO_ROUTES = {
  /**
   * NORMAL: Open-water passage staying comfortably outside the restricted zone
   * warning threshold and clear of mapped rock/reef markers.
   */
  NORMAL: [
    [9.892, 75.886],
    [9.890, 75.915],
    [9.889, 75.945],
    [9.891, 75.975],
    [9.895, 76.004],
    [9.908, 76.028],
    [9.932, 76.042],
    [9.960, 76.040],
  ],

  /**
   * RESTRICTED_ZONE: Begins outside the zone, enters the proximity warning
   * buffer, breaches inside the polygon, then crosses back out.
   */
  RESTRICTED_ZONE: [
    [9.899, 75.916],
    [9.910, 75.932],
    [9.922, 75.946],
    [9.934, 75.962],
    [9.944, 75.978],
    [9.951, 75.995],
    [9.946, 76.012],
    [9.935, 76.024],
  ],

  /**
   * HIGH_WAVE: Cautious open-water track operating south of the restricted zone
   * at reduced speed due to simulated rough seas.
   */
  HIGH_WAVE: [
    [9.886, 75.892],
    [9.884, 75.922],
    [9.885, 75.954],
    [9.888, 75.984],
    [9.896, 76.012],
    [9.912, 76.034],
  ],

  /**
   * SOS: Stationary distress position (vessel movement halted).
   */
  SOS: [
    [9.912, 75.918],
  ],
};

/**
 * Illustrative underwater rock hazard coordinates (orange markers).
 */
export const UNDERWATER_ROCKS = [
  {
    id: 'sim-rock-01',
    name: 'Submerged Rock Shelf A (Simulated)',
    kind: 'ROCK',
    coordinates: [9.902, 75.942],
    depthMeters: 4.2,
    note: 'Illustrative underwater rock hazard at low depth.',
    isIllustrative: true,
  },
  {
    id: 'sim-rock-02',
    name: 'Basalt Outcrop B (Simulated)',
    kind: 'ROCK',
    coordinates: [9.948, 75.912],
    depthMeters: 3.1,
    note: 'Illustrative submerged rock cluster west of exclusion zone.',
    isIllustrative: true,
  },
  {
    id: 'sim-rock-03',
    name: 'Granite Pinnacle C (Simulated)',
    kind: 'ROCK',
    coordinates: [9.906, 76.008],
    depthMeters: 5.0,
    note: 'Illustrative rocky ridge east of normal approach.',
    isIllustrative: true,
  },
  {
    id: 'sim-rock-04',
    name: 'Shoal Rocks D (Simulated)',
    kind: 'ROCK',
    coordinates: [9.973, 75.966],
    depthMeters: 2.8,
    note: 'Illustrative shallow rocky ledge north of restricted zone.',
    isIllustrative: true,
  },
];

/**
 * Illustrative coral reef hazard coordinates (purple markers).
 */
export const CORAL_REEFS = [
  {
    id: 'sim-reef-01',
    name: 'South Coral Patch (Simulated)',
    kind: 'REEF',
    coordinates: [9.871, 75.974],
    status: 'Protected Marine Habitat (Simulated)',
    note: 'Illustrative sensitive coral reef zone.',
    isIllustrative: true,
  },
  {
    id: 'sim-reef-02',
    name: 'West Reef Cluster (Simulated)',
    kind: 'REEF',
    coordinates: [9.927, 75.902],
    status: 'Shallow Reef Formation (Simulated)',
    note: 'Illustrative coral formation requiring wide berth.',
    isIllustrative: true,
  },
  {
    id: 'sim-reef-03',
    name: 'Northeast Reef Shelf (Simulated)',
    kind: 'REEF',
    coordinates: [9.969, 76.018],
    status: 'Protected Coral Shelf (Simulated)',
    note: 'Illustrative reef habitat northeast of restricted zone.',
    isIllustrative: true,
  },
];

export const ALL_UNDERWATER_HAZARDS = [...UNDERWATER_ROCKS, ...CORAL_REEFS];

/**
 * Finds a predefined location by ID.
 */
export function getLocationById(locationId) {
  return (
    PREDEFINED_LOCATIONS.find((loc) => loc.id === locationId) ||
    PREDEFINED_LOCATIONS[0]
  );
}

/**
 * Builds a simulated route between two predefined locations, honoring the
 * active demo scenario when relevant. Not real maritime routing.
 */
export function buildSimulatedRoute(originId, destinationId, scenario = 'NORMAL') {
  if (scenario === SCENARIOS.RESTRICTED_ZONE) {
    return [...SCENARIO_ROUTES.RESTRICTED_ZONE];
  }
  if (scenario === SCENARIOS.HIGH_WAVE) {
    return [...SCENARIO_ROUTES.HIGH_WAVE];
  }
  if (
    originId === 'kochi-harbor' &&
    destinationId === 'vypeen-anchorage'
  ) {
    return [...SCENARIO_ROUTES.NORMAL];
  }
  if (
    originId === 'arabian-grid-west' &&
    destinationId === 'munambam-bank'
  ) {
    return [...SCENARIO_ROUTES.RESTRICTED_ZONE];
  }

  const origin = getLocationById(originId);
  const destination = getLocationById(destinationId);
  if (!origin || !destination || origin.id === destination.id) {
    return [...SCENARIO_ROUTES.NORMAL];
  }

  const [lat1, lng1] = origin.coordinates;
  const [lat2, lng2] = destination.coordinates;
  const steps = 6;
  const waypoints = [];

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const curve = Math.sin(t * Math.PI) * -0.012;
    waypoints.push([
      Number((lat1 + (lat2 - lat1) * t + curve).toFixed(5)),
      Number((lng1 + (lng2 - lng1) * t).toFixed(5)),
    ]);
  }

  return waypoints;
}

/**
 * Builds a detour continuation from the vessel's current position onto the
 * alternative safe route toward the destination (illustrative prototype only).
 */
export function buildAlternativeDetourFromPosition(currentPosition, safeRoute = ALTERNATIVE_SAFE_ROUTE.coordinates) {
  if (!Array.isArray(currentPosition) || currentPosition.length < 2) {
    return [...safeRoute];
  }

  const southSafe = safeRoute.slice(2);
  let bestIdx = 0;
  let bestDist = Infinity;

  for (let i = 0; i < southSafe.length; i++) {
    const dLat = southSafe[i][0] - currentPosition[0];
    const dLng = southSafe[i][1] - currentPosition[1];
    const dist = dLat * dLat + dLng * dLng;
    if (dist < bestDist) {
      bestDist = dist;
      bestIdx = i;
    }
  }

  return [
    [currentPosition[0], currentPosition[1]],
    ...southSafe.slice(bestIdx),
  ];
}

/**
 * Dynamically generates a verified alternative route STARTING EXACTLY at the
 * vessel's current GPS coordinates, exiting the restricted polygon if inside,
 * routing along hazard-free corridor waypoints, and connecting to destination.
 *
 * Returns { isAvailable, route, exitedPolygon, safetyCheck, reason }.
 */
export function buildDynamicAlternativeRoute({
  currentPosition,
  destination,
  restrictedPolygon = RESTRICTED_ZONE.coordinates,
  hazards = ALL_UNDERWATER_HAZARDS,
  plannedRoute = [],
  safeCorridor = ALTERNATIVE_SAFE_ROUTE.coordinates,
  hazardClearanceKm = 0.45,
}) {
  if (
    !Array.isArray(currentPosition) ||
    currentPosition.length < 2 ||
    !Number.isFinite(Number(currentPosition[0])) ||
    !Number.isFinite(Number(currentPosition[1]))
  ) {
    return {
      isAvailable: false,
      route: null,
      exitedPolygon: false,
      safetyCheck: null,
      reason: 'Current vessel position is unavailable to compute a dynamic detour.',
    };
  }

  const start = [Number(currentPosition[0]), Number(currentPosition[1])];
  const dest =
    Array.isArray(destination) && destination.length >= 2
      ? [Number(destination[0]), Number(destination[1])]
      : Array.isArray(plannedRoute) && plannedRoute.length > 0
        ? [
            Number(plannedRoute[plannedRoute.length - 1][0]),
            Number(plannedRoute[plannedRoute.length - 1][1]),
          ]
        : safeCorridor[safeCorridor.length - 1];

  const isInside =
    restrictedPolygon.length >= 3 &&
    isInsideRestrictedZone(start, restrictedPolygon);

  const waypoints = [start];
  let exitPoint = null;

  // If currently inside the restricted polygon, compute an immediate outward exit point
  // slightly past the closest boundary edge (still anchored at `start`).
  if (isInside) {
    const boundary = getClosestBoundaryPoint(start, restrictedPolygon);
    if (boundary?.point) {
      const bLat = boundary.point[0];
      const bLng = boundary.point[1];
      const dLat = bLat - start[0];
      const dLng = bLng - start[1];
      const mag = Math.hypot(dLat, dLng) || 1;
      // Step ~0.008 deg (~0.9 km) past the polygon boundary outward
      const stepLat = (dLat / mag) * 0.008;
      const stepLng = (dLng / mag) * 0.008;
      const candidateExit = [
        Number((bLat + stepLat).toFixed(6)),
        Number((bLng + stepLng).toFixed(6)),
      ];
      if (!isInsideRestrictedZone(candidateExit, restrictedPolygon)) {
        exitPoint = candidateExit;
        waypoints.push(candidateExit);
      } else {
        // Fallback: drop directly south clear of the restricted polygon
        const southExit = [9.908, start[1]];
        exitPoint = southExit;
        waypoints.push(southExit);
      }
    }
  }

  const anchor = exitPoint || start;

  // Select the best forward safe corridor entry index closest to anchor
  let entryIdx = 0;
  let bestEntryDist = Infinity;
  for (let i = 0; i < safeCorridor.length; i++) {
    const d = calculateDistance(anchor, safeCorridor[i], 'km');
    if (d < bestEntryDist) {
      bestEntryDist = d;
      entryIdx = i;
    }
  }

  // Pick safe corridor exit index closest to destination
  let endIdx = safeCorridor.length - 1;
  let bestEndDist = Infinity;
  for (let i = entryIdx; i < safeCorridor.length; i++) {
    const d = calculateDistance(safeCorridor[i], dest, 'km');
    if (d < bestEndDist) {
      bestEndDist = d;
      endIdx = i;
    }
  }

  const corridorCandidates = [
    // Primary: anchor -> southern/eastern safe corridor from entryIdx to endIdx -> dest
    [
      ...waypoints,
      ...safeCorridor.slice(entryIdx, Math.max(entryIdx + 1, endIdx + 1)),
      dest,
    ],
    // Fallback: route cleanly around the south side of the polygon (index 2+)
    [
      ...waypoints,
      ...safeCorridor.slice(2),
      dest,
    ],
    // Fallback 2: anchor -> full safe corridor reversed/forward to nearest destination vertex
    [
      ...waypoints,
      safeCorridor[2],
      safeCorridor[3],
      safeCorridor[4],
      safeCorridor[5],
      dest,
    ],
  ];

  // Filter duplicate consecutive points & verify segments after exiting the polygon
  let bestFailure = null;
  for (const rawCandidate of corridorCandidates) {
    const deduped = [];
    for (const pt of rawCandidate) {
      const prev = deduped[deduped.length - 1];
      if (!prev || calculateDistance(prev, pt, 'km') > 0.05) {
        deduped.push([Number(pt[0]), Number(pt[1])]);
      }
    }
    if (deduped.length < 2) continue;

    // Always verify segments OUTSIDE the initial exit leg when starting inside the zone
    const routeToVerify = isInside && deduped.length > 2 ? deduped.slice(1) : deduped;
    const check = checkRouteSafety(
      routeToVerify,
      restrictedPolygon,
      hazards,
      hazardClearanceKm,
    );

    if (check.isSafe) {
      return {
        isAvailable: true,
        route: deduped,
        exitedPolygon: isInside,
        safetyCheck: check,
        reason: isInside
          ? 'Dynamic detour starts at current position, exits the restricted polygon, and follows the verified safe corridor toward the destination (illustrative — not guaranteed safe).'
          : 'Dynamic detour starts at current position and avoids the restricted zone and marked hazards toward the destination (illustrative — not guaranteed safe).',
      };
    }

    if (!bestFailure) bestFailure = check;
  }

  return {
    isAvailable: false,
    route: null,
    exitedPolygon: isInside,
    safetyCheck: bestFailure,
    reason: bestFailure?.reason || 'No verified alternative route avoids the restricted polygon and marked hazards.',
  };
}
