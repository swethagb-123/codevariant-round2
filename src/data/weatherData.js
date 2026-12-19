/**
 * Maritime Safety & Voyage Monitoring - Simulated Marine Weather Data
 *
 * DISCLAIMER: ALL VALUES IN THIS FILE ARE SIMULATED DATA created for a
 * hackathon prototype. They are NOT live weather reports or official forecasts.
 */

import { RISK_LEVELS, SCENARIOS } from '../utils/riskEngine.js';

export const SIMULATED_DATA_LABEL = 'SIMULATED DATA';

export const SIMULATED_DATA_NOTICE =
  'SIMULATED DATA ONLY — Not live marine weather or official maritime guidance.';

/**
 * Configurable update interval for automatic simulated weather progression.
 * Set to 6 seconds for gradual, observable changes during hackathon demos.
 */
export const WEATHER_UPDATE_INTERVAL_MS = 6000;

/**
 * Configurable 4-level weather risk thresholds (simulated prototype limits).
 */
export const WEATHER_THRESHOLDS = {
  waveCautionMeters: 1.5,
  waveWarningMeters: 2.2,
  waveCriticalMeters: 3.5,
  windCautionKmh: 22,
  windWarningKmh: 35,
  windCriticalKmh: 55,
};

/**
 * Sample simulated marine weather scenarios (used by Demo / Test Mode).
 * Each scenario's `riskLevel` aligns with `WEATHER_THRESHOLDS`.
 */
export const WEATHER_SCENARIOS = {
  NORMAL: {
    id: 'normal-sea',
    name: 'Normal Sea Conditions',
    waveHeightMeters: 0.9,
    windSpeedKmh: 16,
    seaState: 'Slight (2)',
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
    windSpeedKmh: 32,
    seaState: 'Rough (5)',
    condition: 'Elevated swell with choppy breaking waves',
    timestamp: '2026-12-19T08:00:00.000Z',
    riskLevel: RISK_LEVELS.WARNING,
    isSimulated: true,
    sourceLabel: SIMULATED_DATA_LABEL,
  },
  STRONG_WIND: {
    id: 'strong-wind',
    name: 'Strong-Wind Conditions',
    waveHeightMeters: 2.0,
    windSpeedKmh: 46,
    seaState: 'Rough (4–5)',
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
    seaState: 'High (6)',
    condition: 'Rough dangerous sea state with squalls',
    timestamp: '2026-12-19T08:00:00.000Z',
    riskLevel: RISK_LEVELS.DANGER,
    isSimulated: true,
    sourceLabel: SIMULATED_DATA_LABEL,
  },
};

export const WEATHER_SCENARIO_LIST = Object.values(WEATHER_SCENARIOS);

/**
 * Deterministic, gradual weather progression used in Automatic Monitoring Mode.
 * Smoothly evolves: Calm Sea -> Moderate Waves -> High Waves -> Strong Winds
 * -> Severe Squall -> Improving Conditions -> Calm Sea.
 */
export const WEATHER_TIMELINE = [
  {
    id: 'auto-stage-0',
    stageLabel: 'Calm Sea',
    waveHeightMeters: 0.8,
    windSpeedKmh: 14,
    seaState: 'Calm / Slight (1–2)',
    condition: 'Calm coastal sea with gentle offshore breeze',
  },
  {
    id: 'auto-stage-1',
    stageLabel: 'Freshening Breeze',
    waveHeightMeters: 1.3,
    windSpeedKmh: 20,
    seaState: 'Slight (2)',
    condition: 'Light chop developing under steady breeze',
  },
  {
    id: 'auto-stage-2',
    stageLabel: 'Moderate Waves',
    waveHeightMeters: 1.8,
    windSpeedKmh: 28,
    seaState: 'Moderate (3)',
    condition: 'Moderate swells with occasional whitecaps',
  },
  {
    id: 'auto-stage-3',
    stageLabel: 'Building Swell',
    waveHeightMeters: 2.1,
    windSpeedKmh: 33,
    seaState: 'Moderate–Rough (4)',
    condition: 'Increasing cross-swell and gusting winds',
  },
  {
    id: 'auto-stage-4',
    stageLabel: 'High Waves',
    waveHeightMeters: 2.9,
    windSpeedKmh: 39,
    seaState: 'Rough (5)',
    condition: 'High rolling waves and strong offshore gusts',
  },
  {
    id: 'auto-stage-5',
    stageLabel: 'Strong Winds',
    waveHeightMeters: 3.2,
    windSpeedKmh: 48,
    seaState: 'Very Rough (5–6)',
    condition: 'Strong winds generating steep breaking chop',
  },
  {
    id: 'auto-stage-6',
    stageLabel: 'Severe Squall',
    waveHeightMeters: 3.9,
    windSpeedKmh: 58,
    seaState: 'High (6)',
    condition: 'Severe simulated squall with heavy swell and gusts',
  },
  {
    id: 'auto-stage-7',
    stageLabel: 'Easing Storm',
    waveHeightMeters: 2.7,
    windSpeedKmh: 40,
    seaState: 'Rough (5)',
    condition: 'Squall subsiding; residual high swell persists',
  },
  {
    id: 'auto-stage-8',
    stageLabel: 'Improving Conditions',
    waveHeightMeters: 1.6,
    windSpeedKmh: 24,
    seaState: 'Moderate (3)',
    condition: 'Conditions improving with diminishing winds',
  },
  {
    id: 'auto-stage-9',
    stageLabel: 'Calm Sea Returning',
    waveHeightMeters: 0.9,
    windSpeedKmh: 15,
    seaState: 'Slight (2)',
    condition: 'Settled coastal waters returning to calm state',
  },
];

export const WEATHER_TIMELINE_LENGTH = WEATHER_TIMELINE.length;

/**
 * Generates a deterministic simulated weather observation for the given step.
 * Wraps cleanly around `WEATHER_TIMELINE` for reproducible demonstrations.
 */
export function generateSimulatedWeatherStep(
  stepIndex = 0,
  timestamp = new Date().toISOString(),
) {
  const safeIndex =
    ((Math.floor(Number(stepIndex) || 0) % WEATHER_TIMELINE.length) +
      WEATHER_TIMELINE.length) %
    WEATHER_TIMELINE.length;
  const stage = WEATHER_TIMELINE[safeIndex];

  return {
    ...stage,
    name: stage.stageLabel,
    stageIndex: safeIndex,
    totalStages: WEATHER_TIMELINE.length,
    timestamp,
    isSimulated: true,
    isAutomatic: true,
    sourceLabel: SIMULATED_DATA_LABEL,
  };
}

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
    isAutomatic: false,
    sourceLabel: SIMULATED_DATA_LABEL,
  };
}
