import { useEffect, useMemo, useRef, useState } from 'react';
import {
  FALLBACK_RESTRICTED_ZONES,
  EVENT_TYPES,
  RISK_LEVELS,
  SCENARIOS,
  assessOverallRisk,
  createVoyageEvent,
  formatCoordinates,
  formatTimestamp,
  isValidPosition,
  loadLastKnownPosition,
  loadLastWeather,
  saveLastKnownPosition,
  saveLastWeather,
} from '../utils/riskEngine.js';
import {
  SIMULATED_DATA_NOTICE,
  getSimulatedWeatherForScenario,
} from '../data/weatherData.js';

const SEVERITY_STYLES = {
  [RISK_LEVELS.NORMAL]: {
    bg: '#ecfdf5',
    border: '#16a34a',
    text: '#14532d',
    badgeBg: '#16a34a',
    badgeText: '#ffffff',
    label: 'NORMAL',
  },
  [RISK_LEVELS.WARNING]: {
    bg: '#fffbeb',
    border: '#d97706',
    text: '#78350f',
    badgeBg: '#d97706',
    badgeText: '#ffffff',
    label: 'WARNING',
  },
  [RISK_LEVELS.DANGER]: {
    bg: '#fef2f2',
    border: '#dc2626',
    text: '#7f1d1d',
    badgeBg: '#dc2626',
    badgeText: '#ffffff',
    label: 'DANGER',
  },
};

function getInitialOnlineStatus() {
  if (typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean') {
    return navigator.onLine;
  }
  return true;
}

/**
 * AlertPanel — Risk alerts, simulated weather summary, connectivity indicator,
 * cached last-known position display, and in-app toast notifications.
 *
 * Props:
 * - scenario: 'NORMAL' | 'RESTRICTED_ZONE' | 'HIGH_WAVE' | 'SOS'
 * - vesselPosition: { lat: number, lng: number } | null
 * - weather: { waveHeightMeters, windSpeedKmh, condition, timestamp, riskLevel, isSimulated } | null
 * - restrictedZones: Array<{ id, name, center: { lat, lng }, radiusMeters }>
 * - onEvent: (event: { id, type, message, timestamp, severity }) => void
 */
export default function AlertPanel({
  scenario = SCENARIOS.NORMAL,
  vesselPosition = null,
  weather = null,
  restrictedZones,
  onEvent,
  polygonRisk = null,
  hazardWarnings = [],
  activeVoyage = null,
  isOnlineOverride = null,
  riskSummary = null,
}) {
  const [browserOnline, setBrowserOnline] = useState(getInitialOnlineStatus);
  const isOnline = typeof isOnlineOverride === 'boolean' ? isOnlineOverride : browserOnline;
  const [lastKnown, setLastKnown] = useState(() => loadLastKnownPosition());
  const [cachedWeatherRecord, setCachedWeatherRecord] = useState(() => loadLastWeather());
  const [lastPosKey, setLastPosKey] = useState('');
  const [lastWeatherKey, setLastWeatherKey] = useState('');
  const [dismissedToastKeys, setDismissedToastKeys] = useState([]);

  const onEventRef = useRef(onEvent);
  const emittedAlertKeysRef = useRef(new Set());
  const toastTimersRef = useRef(new Map());

  useEffect(() => {
    onEventRef.current = onEvent;
  }, [onEvent]);

  // Monitor browser online/offline connectivity only when parent is not already managing it.
  useEffect(() => {
    if (typeof window === 'undefined' || typeof isOnlineOverride === 'boolean') {
      return undefined;
    }

    const handleOnline = () => {
      setBrowserOnline(true);
      onEventRef.current?.(
        createVoyageEvent({
          type: EVENT_TYPES.CONNECTION_RESTORED,
          message:
            'Browser network connectivity restored (device/browser status only; not satellite status).',
          severity: RISK_LEVELS.NORMAL,
          vesselName: activeVoyage?.vesselName,
        }),
      );
    };

    const handleOffline = () => {
      setBrowserOnline(false);
      const latestCached = loadLastKnownPosition();
      if (latestCached) {
        setLastKnown(latestCached);
      }
      const latestWeather = loadLastWeather();
      if (latestWeather) {
        setCachedWeatherRecord(latestWeather);
      }
      onEventRef.current?.(
        createVoyageEvent({
          type: EVENT_TYPES.CONNECTION_LOST,
          message:
            'Browser network connectivity lost — displaying last known / cached vessel & weather data (potentially outdated).',
          severity: RISK_LEVELS.WARNING,
          vesselName: activeVoyage?.vesselName,
        }),
      );
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [activeVoyage?.vesselName, isOnlineOverride]);

  // Track last-known valid position in state during render when live coordinates change.
  const hasLivePosition = isValidPosition(vesselPosition);
  const currentPosKey = hasLivePosition
    ? `${vesselPosition.lat.toFixed(6)},${vesselPosition.lng.toFixed(6)}`
    : '';

  if (hasLivePosition && currentPosKey !== lastPosKey) {
    setLastPosKey(currentPosKey);
    setLastKnown((prev) => ({
      position: { lat: vesselPosition.lat, lng: vesselPosition.lng },
      timestamp: vesselPosition.timestamp || prev?.timestamp || null,
      label: 'LAST KNOWN / CACHED DATA',
    }));
  }

  // Persist last-known valid vessel position to LocalStorage (external system sync).
  useEffect(() => {
    if (!hasLivePosition) return;
    saveLastKnownPosition(vesselPosition);
  }, [hasLivePosition, vesselPosition]);

  // Clean up any active toast auto-dismiss timers on unmount.
  useEffect(() => {
    const timers = toastTimersRef.current;
    return () => {
      for (const timerId of timers.values()) {
        clearTimeout(timerId);
      }
      timers.clear();
    };
  }, []);

  const usingFallbackZones = !Array.isArray(restrictedZones);
  const effectiveZones = usingFallbackZones
    ? FALLBACK_RESTRICTED_ZONES
    : restrictedZones;

  const usingSimulatedWeather = !weather;
  const effectiveWeather = useMemo(
    () =>
      !isOnline && cachedWeatherRecord?.weather
        ? cachedWeatherRecord.weather
        : weather || getSimulatedWeatherForScenario(scenario),
    [weather, scenario, isOnline, cachedWeatherRecord],
  );

  // Cache weather in memory and LocalStorage when online.
  const currentWeatherKey = effectiveWeather
    ? `${effectiveWeather.id || ''}|${effectiveWeather.waveHeightMeters}|${effectiveWeather.windSpeedKmh}|${effectiveWeather.condition}`
    : '';

  if (isOnline && effectiveWeather && currentWeatherKey !== lastWeatherKey) {
    setLastWeatherKey(currentWeatherKey);
    setCachedWeatherRecord({
      weather: effectiveWeather,
      timestamp: effectiveWeather.timestamp || null,
      label: 'LAST KNOWN / CACHED DATA',
    });
  }

  useEffect(() => {
    if (!isOnline || !effectiveWeather) return;
    saveLastWeather(effectiveWeather, effectiveWeather.timestamp || new Date().toISOString());
  }, [isOnline, effectiveWeather]);

  // When offline or missing live coordinates, continue evaluating with cached position.
  const evaluationPosition = hasLivePosition
    ? vesselPosition
    : lastKnown?.position || null;

  const baseAssessment = useMemo(
    () =>
      assessOverallRisk({
        vesselPosition: evaluationPosition,
        weather: effectiveWeather,
        restrictedZones: effectiveZones,
        scenario,
      }),
    [evaluationPosition, effectiveWeather, effectiveZones, scenario],
  );

  // Merge polygon restricted-zone status & underwater hazard alerts from VoyageMap.
  const assessment = useMemo(() => {
    const mergedAlerts = [...baseAssessment.alerts];
    let mergedRisk = baseAssessment.riskLevel;

    const fallbackTimestamp = effectiveWeather?.timestamp || cachedWeatherRecord?.timestamp || null;

    if (polygonRisk?.isInsideZone) {
      mergedRisk = RISK_LEVELS.DANGER;
      const exists = mergedAlerts.some(
        (a) => a.type === EVENT_TYPES.RESTRICTED_ZONE_DANGER || a.id === 'poly-zone-breach',
      );
      if (!exists) {
        mergedAlerts.unshift({
          id: 'poly-zone-breach',
          type: EVENT_TYPES.RESTRICTED_ZONE_ENTERED,
          severity: RISK_LEVELS.DANGER,
          title: 'Inside Restricted Maritime Zone',
          description: polygonRisk.message,
          timestamp: polygonRisk.timestamp || fallbackTimestamp,
          vesselPosition: evaluationPosition,
          zone: null,
          isSimulated: true,
        });
      }
    } else if (polygonRisk?.isNearZone) {
      if (mergedRisk === RISK_LEVELS.NORMAL) mergedRisk = RISK_LEVELS.WARNING;
      const exists = mergedAlerts.some(
        (a) => a.type === EVENT_TYPES.RESTRICTED_ZONE_WARNING || a.id === 'poly-zone-prox',
      );
      if (!exists) {
        mergedAlerts.unshift({
          id: 'poly-zone-prox',
          type: EVENT_TYPES.PROXIMITY_WARNING,
          severity: RISK_LEVELS.WARNING,
          title: 'Approaching Restricted Zone Boundary',
          description: polygonRisk.message,
          timestamp: polygonRisk.timestamp || fallbackTimestamp,
          vesselPosition: evaluationPosition,
          zone: null,
          isSimulated: true,
        });
      }
    }

    if (Array.isArray(hazardWarnings) && hazardWarnings.length > 0) {
      if (mergedRisk === RISK_LEVELS.NORMAL) mergedRisk = RISK_LEVELS.WARNING;
      for (const haz of hazardWarnings) {
        mergedAlerts.push({
          id: `hazard-${haz.id}`,
          type: EVENT_TYPES.UNDERWATER_HAZARD_WARNING,
          severity: RISK_LEVELS.WARNING,
          title: `Underwater Hazard: ${haz.name}`,
          description: haz.message,
          timestamp: polygonRisk?.timestamp || fallbackTimestamp,
          vesselPosition: evaluationPosition,
          zone: null,
          isSimulated: true,
        });
      }
    }

    const rank = { [RISK_LEVELS.DANGER]: 2, [RISK_LEVELS.WARNING]: 1, [RISK_LEVELS.NORMAL]: 0 };
    mergedAlerts.sort((a, b) => (rank[b.severity] ?? 0) - (rank[a.severity] ?? 0));

    return {
      ...baseAssessment,
      riskLevel: mergedRisk,
      alerts: mergedAlerts,
    };
  }, [baseAssessment, polygonRisk, hazardWarnings, evaluationPosition, effectiveWeather?.timestamp, cachedWeatherRecord?.timestamp]);

  const dismissToast = (toastKey) => {
    const timer = toastTimersRef.current.get(toastKey);
    if (timer) {
      clearTimeout(timer);
      toastTimersRef.current.delete(toastKey);
    }
    setDismissedToastKeys((prev) =>
      prev.includes(toastKey) ? prev : [...prev, toastKey],
    );
  };

  // Derive visible in-app toasts directly from active alerts (max 3 shown).
  const toasts = useMemo(() => {
    return assessment.alerts
      .map((alert) => ({
        key: `${alert.id}|${alert.severity}|${alert.title}`,
        severity: alert.severity,
        title: alert.title,
        description: alert.description,
        timestamp: alert.timestamp,
      }))
      .filter((item) => !dismissedToastKeys.includes(item.key))
      .slice(0, 3);
  }, [assessment.alerts, dismissedToastKeys]);

  // Emit voyage events for newly active alerts and schedule toast auto-dismiss.
  useEffect(() => {
    const currentKeys = new Set();

    for (const alert of assessment.alerts) {
      const signature = `${alert.id}|${alert.severity}|${alert.title}`;
      currentKeys.add(signature);

      if (!emittedAlertKeysRef.current.has(signature)) {
        emittedAlertKeysRef.current.add(signature);
        onEventRef.current?.(
          createVoyageEvent({
            type: alert.type,
            message: `${alert.title}: ${alert.description}`,
            timestamp: alert.timestamp,
            severity: alert.severity,
            vesselName: activeVoyage?.vesselName,
            coordinates: evaluationPosition
              ? formatCoordinates(evaluationPosition)
              : undefined,
            scenario,
          }),
        );
      }

      if (!toastTimersRef.current.has(signature)) {
        const timerId = setTimeout(() => {
          setDismissedToastKeys((prev) =>
            prev.includes(signature) ? prev : [...prev, signature],
          );
          toastTimersRef.current.delete(signature);
        }, 6000);
        toastTimersRef.current.set(signature, timerId);
      }
    }

    // Clear signatures that are no longer active so they can re-alert if triggered again.
    for (const existingKey of Array.from(emittedAlertKeysRef.current)) {
      if (!currentKeys.has(existingKey)) {
        emittedAlertKeysRef.current.delete(existingKey);
      }
    }

    for (const [timerKey, timerId] of Array.from(toastTimersRef.current.entries())) {
      if (!currentKeys.has(timerKey)) {
        clearTimeout(timerId);
        toastTimersRef.current.delete(timerKey);
      }
    }
  }, [assessment.alerts, activeVoyage?.vesselName, evaluationPosition, scenario]);

  const overallStyle =
    riskSummary?.overallRisk === 'CRITICAL'
      ? SEVERITY_STYLES[RISK_LEVELS.DANGER]
      : riskSummary?.overallRisk === 'WARNING' || riskSummary?.overallRisk === 'CAUTION'
        ? SEVERITY_STYLES[RISK_LEVELS.WARNING]
        : SEVERITY_STYLES[assessment.riskLevel] || SEVERITY_STYLES[RISK_LEVELS.NORMAL];
  const overallBadgeText = riskSummary?.overallRisk || overallStyle.label;

  const zoneStatus = assessment.zoneAssessment;
  const weatherStatus = assessment.weatherAssessment;

  return (
    <section
      aria-label="Risk Alerts and Safety Status"
      style={{
        backgroundColor: '#ffffff',
        color: '#0f172a',
        border: '1px solid #cbd5e1',
        borderRadius: '12px',
        padding: '16px',
        boxSizing: 'border-box',
        width: '100%',
        textAlign: 'left',
        boxShadow: '0 2px 8px rgba(15, 23, 42, 0.06)',
        display: 'flex',
        flexDirection: 'column',
        gap: '14px',
      }}
    >
      {/* Header row with overall risk badge & connectivity indicator */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          gap: '10px',
          borderBottom: '1px solid #e2e8f0',
          paddingBottom: '12px',
        }}
      >
        <div>
          <h2
            style={{
              margin: 0,
              fontSize: '1.15rem',
              fontWeight: 700,
              color: '#0f172a',
            }}
          >
            Risk Alerts &amp; Safety Monitor
          </h2>
          <p style={{ margin: '4px 0 0', fontSize: '0.8rem', color: '#475569' }}>
            Active Scenario: <strong>{scenario}</strong>
          </p>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '4px 10px',
              borderRadius: '999px',
              fontSize: '0.75rem',
              fontWeight: 700,
              backgroundColor: isOnline ? '#dcfce7' : '#fee2e2',
              color: isOnline ? '#166534' : '#991b1b',
              border: `1px solid ${isOnline ? '#86efac' : '#fca5a5'}`,
            }}
          >
            <span
              aria-hidden="true"
              style={{
                width: '8px',
                height: '8px',
                borderRadius: '50%',
                backgroundColor: isOnline ? '#16a34a' : '#dc2626',
              }}
            />
            {isOnline ? 'ONLINE' : 'OFFLINE'}
          </span>

          <span
            style={{
              padding: '4px 12px',
              borderRadius: '999px',
              fontSize: '0.75rem',
              fontWeight: 700,
              backgroundColor: overallStyle.badgeBg,
              color: overallStyle.badgeText,
              letterSpacing: '0.03em',
            }}
          >
            RISK: {overallBadgeText}
          </span>
        </div>
      </div>

      {/* Connectivity & simulated-data disclaimer bar */}
      <div
        style={{
          fontSize: '0.75rem',
          color: '#475569',
          backgroundColor: '#f8fafc',
          border: '1px solid #e2e8f0',
          borderRadius: '8px',
          padding: '8px 10px',
          lineHeight: 1.45,
        }}
      >
        <strong>Note:</strong>{' '}
        {usingSimulatedWeather || effectiveWeather?.isSimulated !== false
          ? `${SIMULATED_DATA_NOTICE} `
          : ''}
        ONLINE/OFFLINE reflects browser device connectivity only and does{' '}
        <strong>not</strong> confirm satellite or maritime radio connectivity.
      </div>

      {/* Offline / Cached last-known position banner */}
      {(!isOnline || !hasLivePosition) && (
        <div
          role="status"
          style={{
            backgroundColor: !isOnline ? '#fff7ed' : '#f1f5f9',
            border: `1px solid ${!isOnline ? '#fb923c' : '#cbd5e1'}`,
            borderRadius: '8px',
            padding: '10px 12px',
            fontSize: '0.82rem',
            color: !isOnline ? '#9a3412' : '#334155',
          }}
        >
          <div style={{ fontWeight: 700, marginBottom: '4px' }}>
            {!isOnline
              ? 'OFFLINE — Showing LAST KNOWN / CACHED DATA (Potentially Outdated)'
              : 'Live coordinates unavailable — Showing LAST KNOWN / CACHED DATA'}
          </div>
          {lastKnown ? (
            <div>
              <div>Cached Position: {formatCoordinates(lastKnown.position)}</div>
              <div>
                Position Cached At:{' '}
                {lastKnown.timestamp
                  ? formatTimestamp(lastKnown.timestamp)
                  : 'Saved during current session'}
              </div>
              {cachedWeatherRecord?.weather && (
                <div>
                  Cached Weather: {cachedWeatherRecord.weather.condition} ({cachedWeatherRecord.weather.waveHeightMeters} m wave, {cachedWeatherRecord.weather.windSpeedKmh} km/h wind) — cached {formatTimestamp(cachedWeatherRecord.timestamp)}
                </div>
              )}
            </div>
          ) : (
            <div>No cached vessel position has been saved yet.</div>
          )}
        </div>
      )}

      {/* In-app toast notifications for new alerts (no browser permission prompt) */}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}
        >
          {toasts.map((toast) => {
            const toastStyle =
              SEVERITY_STYLES[toast.severity] || SEVERITY_STYLES[RISK_LEVELS.NORMAL];
            return (
              <div
                key={toast.key}
                role="alert"
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  gap: '10px',
                  backgroundColor: toastStyle.bg,
                  border: `1px solid ${toastStyle.border}`,
                  borderLeft: `4px solid ${toastStyle.border}`,
                  borderRadius: '8px',
                  padding: '10px 12px',
                  color: toastStyle.text,
                  fontSize: '0.82rem',
                  boxShadow: '0 4px 10px rgba(15, 23, 42, 0.1)',
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 700 }}>
                    New Alert ({toastStyle.label}): {toast.title}
                  </div>
                  <div style={{ marginTop: '2px', opacity: 0.92 }}>
                    {toast.description}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => dismissToast(toast.key)}
                  aria-label={`Dismiss ${toast.title} notification`}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: toastStyle.text,
                    fontSize: '1.1rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    padding: '0 4px',
                    lineHeight: 1,
                    flexShrink: 0,
                  }}
                >
                  ×
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Overall risk summary cards: Weather + Restricted Zone */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: '10px',
        }}
      >
        <div
          style={{
            backgroundColor: '#f8fafc',
            border: '1px solid #e2e8f0',
            borderRadius: '8px',
            padding: '10px 12px',
            fontSize: '0.82rem',
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '6px',
              marginBottom: '6px',
            }}
          >
            <strong style={{ color: '#0f172a' }}>Marine Weather</strong>
            <span
              style={{
                fontSize: '0.7rem',
                fontWeight: 700,
                padding: '2px 7px',
                borderRadius: '4px',
                backgroundColor: '#e0f2fe',
                color: '#075985',
              }}
            >
              {effectiveWeather?.sourceLabel || 'SIMULATED DATA'}
            </span>
          </div>
          <div>
            Wave height:{' '}
            <strong>
              {weatherStatus.waveHeightMeters !== null
                ? `${weatherStatus.waveHeightMeters.toFixed(1)} m`
                : 'N/A'}
            </strong>
          </div>
          <div>
            Wind speed:{' '}
            <strong>
              {weatherStatus.windSpeedKmh !== null
                ? `${weatherStatus.windSpeedKmh.toFixed(0)} km/h`
                : 'N/A'}
            </strong>
          </div>
          <div style={{ color: '#475569', marginTop: '4px' }}>
            {effectiveWeather?.condition || 'Unspecified'}
          </div>
          <div style={{ color: '#64748b', fontSize: '0.74rem', marginTop: '4px' }}>
            Updated: {formatTimestamp(effectiveWeather?.timestamp)}
          </div>
        </div>

        <div
          style={{
            backgroundColor: '#f8fafc',
            border: '1px solid #e2e8f0',
            borderRadius: '8px',
            padding: '10px 12px',
            fontSize: '0.82rem',
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '6px',
              marginBottom: '6px',
            }}
          >
            <strong style={{ color: '#0f172a' }}>Vessel &amp; Zone Check</strong>
            <span
              style={{
                fontSize: '0.7rem',
                fontWeight: 700,
                padding: '2px 7px',
                borderRadius: '4px',
                backgroundColor: hasLivePosition ? '#dcfce7' : '#ffedd5',
                color: hasLivePosition ? '#166534' : '#9a3412',
              }}
            >
              {hasLivePosition ? 'LIVE PROP' : 'CACHED / NONE'}
            </span>
          </div>
          <div>
            Vessel: <strong>{formatCoordinates(evaluationPosition)}</strong>
          </div>
          <div style={{ marginTop: '4px', color: '#334155' }}>
            Zones monitored: <strong>{effectiveZones.length}</strong>
            {usingFallbackZones ? ' (contract fallback)' : ''}
          </div>
          {zoneStatus.zones[0] && zoneStatus.zones[0].distanceMeters !== null && (
            <div style={{ color: '#475569', marginTop: '4px' }}>
              Nearest: {zoneStatus.zones[0].name} —{' '}
              {zoneStatus.zones[0].distanceToBoundaryMeters} m from boundary (
              {zoneStatus.zones[0].status})
            </div>
          )}
        </div>
      </div>

      {/* Active alerts list OR Normal/Safe status */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <h3
          style={{
            margin: '4px 0 0',
            fontSize: '0.92rem',
            fontWeight: 700,
            color: '#1e293b',
          }}
        >
          Active Safety Alerts ({assessment.alerts.length})
        </h3>

        {assessment.alerts.length === 0 ? (
          <div
            style={{
              backgroundColor: SEVERITY_STYLES.NORMAL.bg,
              border: `1px solid ${SEVERITY_STYLES.NORMAL.border}`,
              borderLeft: `5px solid ${SEVERITY_STYLES.NORMAL.border}`,
              borderRadius: '8px',
              padding: '12px',
              color: SEVERITY_STYLES.NORMAL.text,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 700 }}>
              <span
                style={{
                  backgroundColor: SEVERITY_STYLES.NORMAL.badgeBg,
                  color: SEVERITY_STYLES.NORMAL.badgeText,
                  padding: '2px 8px',
                  borderRadius: '4px',
                  fontSize: '0.7rem',
                }}
              >
                NORMAL
              </span>
              All Monitored Conditions Safe
            </div>
            <p style={{ margin: '6px 0 0', fontSize: '0.84rem' }}>
              No high-wave, strong-wind, or restricted-zone warnings are currently active
              under simulated prototype thresholds.
            </p>
            <p style={{ margin: '4px 0 0', fontSize: '0.75rem', opacity: 0.85 }}>
              Last checked: {formatTimestamp(effectiveWeather?.timestamp)}
            </p>
          </div>
        ) : (
          assessment.alerts.map((alert) => {
            const style =
              SEVERITY_STYLES[alert.severity] || SEVERITY_STYLES[RISK_LEVELS.NORMAL];
            return (
              <article
                key={alert.id}
                style={{
                  backgroundColor: style.bg,
                  border: `1px solid ${style.border}`,
                  borderLeft: `5px solid ${style.border}`,
                  borderRadius: '8px',
                  padding: '12px',
                  color: style.text,
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '6px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <span
                      style={{
                        backgroundColor: style.badgeBg,
                        color: style.badgeText,
                        padding: '2px 8px',
                        borderRadius: '4px',
                        fontSize: '0.7rem',
                        fontWeight: 700,
                      }}
                    >
                      {style.label}
                    </span>
                    <strong style={{ fontSize: '0.92rem' }}>{alert.title}</strong>
                  </div>
                  {alert.isSimulated && (
                    <span style={{ fontSize: '0.68rem', fontWeight: 700, opacity: 0.85 }}>
                      SIMULATED
                    </span>
                  )}
                </div>

                <p style={{ margin: '6px 0 0', fontSize: '0.84rem', lineHeight: 1.45 }}>
                  {alert.description}
                </p>

                <div
                  style={{
                    marginTop: '8px',
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: '12px',
                    fontSize: '0.75rem',
                    opacity: 0.9,
                  }}
                >
                  <span>Time: {formatTimestamp(alert.timestamp)}</span>
                  {alert.vesselPosition && (
                    <span>Vessel: {formatCoordinates(alert.vesselPosition)}</span>
                  )}
                  {alert.zone && (
                    <span>
                      Zone: {alert.zone.name}
                      {alert.zone.distanceMeters !== null
                        ? ` (${alert.zone.distanceMeters} m from center)`
                        : ''}
                    </span>
                  )}
                </div>
              </article>
            );
          })
        )}
      </div>
    </section>
  );
}
