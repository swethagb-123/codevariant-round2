/**
 * Unified Last-Known Information Cache Manager
 *
 * Stores a structured, timestamped snapshot in localStorage using the shared
 * STORAGE_KEYS schema from riskEngine.js. Handles corrupted or missing storage
 * safely and NEVER overwrites a valid cached section with empty/invalid data.
 *
 * NOTE: Cached values represent simulated prototype telemetry saved locally
 * in the browser — never live GPS hardware or verified server data.
 */

import { STORAGE_KEYS, isValidPosition } from './riskEngine.js';

function getSafeStorage() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

/**
 * Formats an ISO timestamp into a concise human-readable time string (e.g., "04:10 PM").
 */
export function formatTimeShort(timestamp) {
  if (!timestamp) return 'Unavailable';
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return 'Unavailable';
  return date.toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

/**
 * Loads the complete last-known snapshot from localStorage safely.
 */
export function loadLastSnapshot(storageKey = STORAGE_KEYS.LAST_SNAPSHOT) {
  const storage = getSafeStorage();
  if (!storage) return null;

  try {
    const raw = storage.getItem(storageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;

    return {
      vessel: parsed.vessel && typeof parsed.vessel === 'object' ? parsed.vessel : null,
      weather: parsed.weather && typeof parsed.weather === 'object' ? parsed.weather : null,
      safety: parsed.safety && typeof parsed.safety === 'object' ? parsed.safety : null,
      voyage: parsed.voyage && typeof parsed.voyage === 'object' ? parsed.voyage : null,
      lastSyncAt: typeof parsed.lastSyncAt === 'string' ? parsed.lastSyncAt : null,
      cachedAt: typeof parsed.cachedAt === 'string' ? parsed.cachedAt : null,
      sourceType: parsed.sourceType || 'SIMULATED_LOCAL_CACHE',
    };
  } catch {
    return null;
  }
}

/**
 * Merges updated sections into the existing cached snapshot without erasing
 * previously valid sections or replacing valid data with empty values.
 */
export function saveLastSnapshot(partial = {}, storageKey = STORAGE_KEYS.LAST_SNAPSHOT) {
  const existing = loadLastSnapshot(storageKey) || {
    vessel: null,
    weather: null,
    safety: null,
    voyage: null,
    lastSyncAt: null,
    cachedAt: null,
    sourceType: 'SIMULATED_LOCAL_CACHE',
  };

  const nowIso = new Date().toISOString();
  let changed = false;

  const next = { ...existing };

  if (
    partial.vessel &&
    typeof partial.vessel === 'object' &&
    isValidPosition({ lat: partial.vessel.latitude, lng: partial.vessel.longitude })
  ) {
    next.vessel = {
      ...partial.vessel,
      updatedAt: partial.vessel.updatedAt || nowIso,
      cachedAt: nowIso,
      source: partial.vessel.source || 'Cached simulated GPS',
    };
    changed = true;
  }

  if (
    partial.weather &&
    typeof partial.weather === 'object' &&
    typeof partial.weather.condition === 'string' &&
    partial.weather.condition.trim().length > 0
  ) {
    next.weather = {
      ...partial.weather,
      updatedAt: partial.weather.updatedAt || nowIso,
      cachedAt: nowIso,
      source: partial.weather.source || 'Cached simulated weather',
    };
    changed = true;
  }

  if (partial.safety && typeof partial.safety === 'object') {
    next.safety = {
      ...partial.safety,
      updatedAt: partial.safety.updatedAt || nowIso,
      cachedAt: nowIso,
      source: partial.safety.source || 'Cached simulated safety evaluation',
    };
    changed = true;
  }

  if (partial.voyage && typeof partial.voyage === 'object') {
    next.voyage = {
      ...partial.voyage,
      updatedAt: partial.voyage.updatedAt || nowIso,
      cachedAt: nowIso,
      source: partial.voyage.source || 'Cached voyage record',
    };
    changed = true;
  }

  if (!changed) {
    return existing;
  }

  next.lastSyncAt = partial.lastSyncAt || nowIso;
  next.cachedAt = nowIso;
  next.sourceType = 'SIMULATED_LOCAL_CACHE';

  const storage = getSafeStorage();
  if (storage) {
    try {
      storage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // Ignore quota / privacy mode errors gracefully.
    }
  }

  return next;
}
