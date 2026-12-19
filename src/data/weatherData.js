/**
 * Maritime Safety & Voyage Monitoring - Simulated Marine Weather Data
 *
 * DISCLAIMER: ALL VALUES IN THIS FILE ARE SIMULATED DATA created for a
 * hackathon prototype. They are NOT live weather reports or official forecasts.
 */

import { RISK_LEVELS, SCENARIOS } from '../utils/riskEngine.js';

export const SIMULATED_DATA_LABEL = 'SIMULATED WEATHER – DEMONSTRATION DATA';

export const SIMULATED_DATA_NOTICE =
  'SIMULATED WEATHER – DEMONSTRATION DATA — Not live marine weather or official maritime guidance.';

/**
 * Configurable update interval for automatic simulated weather progression.
 * Set to 8 seconds for gradual, reproducible changes during hackathon demos.
 */
export const WEATHER_UPDATE_INTERVAL_MS = 8000;

/**
 * Configurable starting index in `WEATHER_TIMELINE` for Automatic Monitoring Mode.
 * Index 0 starts with High Waves (2.8 m, 28 km/h, Rough sea, WARNING).
 */
export const DEFAULT_AUTO_WEATHER_START_INDEX = 0;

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
    condition: 'Calm Sea',
    timestamp: '2026-12-19T08:00:00.000Z',
    riskLevel: RISK_LEVELS.NORMAL,
    isSimulated: true,
    sourceLabel: SIMULATED_DATA_LABEL,
  },
  HIGH_WAVE: {
    id: 'high-wave',
    name: 'High-Wave Conditions',
    waveHeightMeters: 2.8,
    windSpeedKmh: 28,
    seaState: 'Rough (5)',
    condition: 'High Waves',
    timestamp: '2026-12-19T08:00:00.000Z',
    riskLevel: RISK_LEVELS.WARNING,
    isSimulated: true,
    sourceLabel: SIMULATED_DATA_LABEL,
  },
  STRONG_WIND: {
    id: 'strong-wind',
    name: 'Strong-Wind Conditions',
    waveHeightMeters: 2.0,
    windSpeedKmh: 44,
    seaState: 'Rough (4–5)',
    condition: 'Strong Winds',
    timestamp: '2026-12-19T08:00:00.000Z',
    riskLevel: RISK_LEVELS.WARNING,
    isSimulated: true,
    sourceLabel: SIMULATED_DATA_LABEL,
  },
  SEVERE_STORM: {
    id: 'severe-storm',
    name: 'Severe Storm Conditions (Extreme Demo)',
    waveHeightMeters: 4.1,
    windSpeedKmh: 60,
    seaState: 'High (6)',
    condition: 'Severe Squall',
    timestamp: '2026-12-19T08:00:00.000Z',
    riskLevel: RISK_LEVELS.DANGER,
    isSimulated: true,
    sourceLabel: SIMULATED_DATA_LABEL,
  },
};

export const WEATHER_SCENARIO_LIST = Object.values(WEATHER_SCENARIOS);

/**
 * Deterministic, gradual weather progression used in Automatic Monitoring Mode.
 * Starts with High Waves (WARNING) for immediate demonstration reliability:
 * High Waves -> Strong Winds -> Rough Sea -> Easing Swell -> Improving Conditions
 * -> Moderate Waves -> Calm Sea -> Building Breeze -> Moderate Swell -> High Waves.
 */
export const WEATHER_TIMELINE = [
  {
    id: 'auto-stage-0',
    stageLabel: 'High Waves',
    condition: 'High Waves',
    waveHeightMeters: 2.8,
    windSpeedKmh: 28,
    seaState: 'Rough',
    description: 'Elevated simulated swells and choppy coastal breakers (initial demo state).',
  },
  {
    id: 'auto-stage-1',
    stageLabel: 'Strong Winds',
    condition: 'Strong Winds',
    waveHeightMeters: 3.0,
    windSpeedKmh: 42,
    seaState: 'Rough',
    description: 'Strengthening offshore gusts producing steep wave faces.',
  },
  {
    id: 'auto-stage-2',
    stageLabel: 'Rough Sea',
    condition: 'Rough Sea',
    waveHeightMeters: 3.6,
    windSpeedKmh: 52,
    seaState: 'Very Rough',
    description: 'Peak simulated squall wave height crossing critical threshold.',
  },
  {
    id: 'auto-stage-3',
    stageLabel: 'Easing Swell',
    condition: 'High Waves',
    waveHeightMeters: 2.6,
    windSpeedKmh: 36,
    seaState: 'Rough',
    description: 'Squall easing gradually; residual high waves and gusty winds persist.',
  },
  {
    id: 'auto-stage-4',
    stageLabel: 'Improving Conditions',
    condition: 'Improving Conditions',
    waveHeightMeters: 1.9,
    windSpeedKmh: 26,
    seaState: 'Moderate',
    description: 'Sea state steadily calming with decreasing wind speed.',
  },
  {
    id: 'auto-stage-5',
    stageLabel: 'Moderate Waves',
    condition: 'Moderate Waves',
    waveHeightMeters: 1.6,
    windSpeedKmh: 22,
    seaState: 'Moderate',
    description: 'Moderate rolling swells with manageable coastal breeze.',
  },
  {
    id: 'auto-stage-6',
    stageLabel: 'Calm Sea',
    condition: 'Calm Sea',
    waveHeightMeters: 0.9,
    windSpeedKmh: 14,
    seaState: 'Slight',
    description: 'Settled coastal waters within normal simulated thresholds.',
  },
  {
    id: 'auto-stage-7',
    stageLabel: 'Building Breeze',
    condition: 'Calm Sea',
    waveHeightMeters: 1.3,
    windSpeedKmh: 19,
    seaState: 'Slight–Moderate',
    description: 'Light chop building slowly ahead of next swell cycle.',
  },
  {
    id: 'auto-stage-8',
    stageLabel: 'Moderate Swell',
    condition: 'Moderate Waves',
    waveHeightMeters: 2.0,
    windSpeedKmh: 25,
    seaState: 'Moderate',
    description: 'Renewed moderate swell approaching high-wave threshold.',
  },
  {
    id: 'auto-stage-9',
    stageLabel: 'High Waves Returning',
    condition: 'High Waves',
    waveHeightMeters: 2.7,
    windSpeedKmh: 29,
    seaState: 'Rough',
    description: 'Wave height returning to simulated high-wave advisory level.',
  },
];

export const WEATHER_TIMELINE_LENGTH = WEATHER_TIMELINE.length;

/**
 * Generates a deterministic simulated weather observation for the given step.
 * Wraps cleanly around `WEATHER_TIMELINE` for reproducible demonstrations.
 */
export function generateSimulatedWeatherStep(
  stepIndex = DEFAULT_AUTO_WEATHER_START_INDEX,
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
