/**
 * Maritime Safety & Voyage Monitoring - Simulated Marine Weather Data (Member 3)
 *
 * DISCLAIMER: ALL VALUES IN THIS FILE ARE SIMULATED DATA created for a
 * hackathon prototype. They are NOT live weather reports or official forecasts.
 */

import { RISK_LEVELS, SCENARIOS } from '../utils/riskEngine.js';

export const SIMULATED_DATA_LABEL = 'SIMULATED DATA';

export const SIMULATED_DATA_NOTICE =
  'SIMULATED DATA ONLY — Not live marine weather or official maritime guidance.';

/**
 * Sample simulated marine weather scenarios.
 * Each scenario's `riskLevel` aligns with `DEFAULT_THRESHOLDS` in `riskEngine.js`.
 */
export const WEATHER_SCENARIOS = {
  NORMAL: {
    id: 'normal-sea',
    name: 'Normal Sea Conditions',
    waveHeightMeters: 0.9,
    windSpeedKmh: 16,
    condition: 'Calm seas with light coastal breeze',
    timestamp: '2026-12-19T08:00:00.000Z',
    riskLevel: RISK_LEVELS.NORMAL,
    isSimulated: true,
    sourceLabel: SIMULATED_DATA_LABEL,
  },
  HIGH_WAVE: {
    id: 'high-wave',
    name: 'High-Wave Conditions',
    waveHeightMeters: 2.9,
    windSpeedKmh: 28,
    condition: 'Elevated swell with choppy breaking waves',
    timestamp: '2026-12-19T08:00:00.000Z',
    riskLevel: RISK_LEVELS.WARNING,
    isSimulated: true,
    sourceLabel: SIMULATED_DATA_LABEL,
  },
  STRONG_WIND: {
    id: 'strong-wind',
    name: 'Strong-Wind Conditions',
    waveHeightMeters: 1.8,
    windSpeedKmh: 46,
    condition: 'Strong gusting offshore winds with whitecaps',
    timestamp: '2026-12-19T08:00:00.000Z',
    riskLevel: RISK_LEVELS.WARNING,
    isSimulated: true,
    sourceLabel: SIMULATED_DATA_LABEL,
  },
  SEVERE_STORM: {
    id: 'severe-storm',
    name: 'Severe Storm Conditions (Extreme Demo)',
    waveHeightMeters: 4.2,
    windSpeedKmh: 62,
    condition: 'Rough dangerous sea state with squalls',
    timestamp: '2026-12-19T08:00:00.000Z',
    riskLevel: RISK_LEVELS.DANGER,
    isSimulated: true,
    sourceLabel: SIMULATED_DATA_LABEL,
  },
};

export const WEATHER_SCENARIO_LIST = Object.values(WEATHER_SCENARIOS);

/**
 * Return simulated marine weather matching a shared dashboard scenario key
 * (`NORMAL`, `RESTRICTED_ZONE`, `HIGH_WAVE`, `SOS`).
 * Optionally stamps the record with the current ISO time for live demos.
 */
export function getSimulatedWeatherForScenario(
  scenario = SCENARIOS.NORMAL,
  { useCurrentTimestamp = false } = {},
) {
  let template = WEATHER_SCENARIOS.NORMAL;

  if (scenario === SCENARIOS.HIGH_WAVE) {
    template = WEATHER_SCENARIOS.HIGH_WAVE;
  } else if (scenario === 'STRONG_WIND') {
    template = WEATHER_SCENARIOS.STRONG_WIND;
  } else if (scenario === 'SEVERE_STORM') {
    template = WEATHER_SCENARIOS.SEVERE_STORM;
  } else if (scenario === SCENARIOS.SOS) {
    // Pair SOS demo scenario with elevated sea conditions for realism.
    template = WEATHER_SCENARIOS.SEVERE_STORM;
  }

  return {
    ...template,
    timestamp: useCurrentTimestamp ? new Date().toISOString() : template.timestamp,
    isSimulated: true,
    sourceLabel: SIMULATED_DATA_LABEL,
  };
}
