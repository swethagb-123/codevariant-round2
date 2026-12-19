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
 * Illustrative vessel metadata (fictional vessel).
 */
export const SIMULATED_VESSEL = {
  id: 'SIM-FV-204',
  name: 'MV Horizon (Simulated)',
  type: 'Illustrative Coastal Fishing Vessel',
  callSign: 'SIM-204',
  isIllustrative: true,
};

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
    coordinates: [9.902, 75.942],
    depthMeters: 4.2,
    note: 'Illustrative underwater rock hazard at low depth.',
    isIllustrative: true,
  },
  {
    id: 'sim-rock-02',
    name: 'Basalt Outcrop B (Simulated)',
    coordinates: [9.948, 75.912],
    depthMeters: 3.1,
    note: 'Illustrative submerged rock cluster west of exclusion zone.',
    isIllustrative: true,
  },
  {
    id: 'sim-rock-03',
    name: 'Granite Pinnacle C (Simulated)',
    coordinates: [9.906, 76.008],
    depthMeters: 5.0,
    note: 'Illustrative rocky ridge east of normal approach.',
    isIllustrative: true,
  },
  {
    id: 'sim-rock-04',
    name: 'Shoal Rocks D (Simulated)',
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
    coordinates: [9.871, 75.974],
    status: 'Protected Marine Habitat (Simulated)',
    note: 'Illustrative sensitive coral reef zone.',
    isIllustrative: true,
  },
  {
    id: 'sim-reef-02',
    name: 'West Reef Cluster (Simulated)',
    coordinates: [9.927, 75.902],
    status: 'Shallow Reef Formation (Simulated)',
    note: 'Illustrative coral formation requiring wide berth.',
    isIllustrative: true,
  },
  {
    id: 'sim-reef-03',
    name: 'Northeast Reef Shelf (Simulated)',
    coordinates: [9.969, 76.018],
    status: 'Protected Coral Shelf (Simulated)',
    note: 'Illustrative reef habitat northeast of restricted zone.',
    isIllustrative: true,
  },
];
