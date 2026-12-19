import { useEffect, useState } from 'react';
import {
  EVENT_TYPES,
  RISK_LEVELS,
  SCENARIOS,
  STORAGE_KEYS,
  createVoyageEvent,
  formatCoordinates,
  formatTimestamp,
  isValidPosition,
  loadLastKnownPosition,
  saveLastKnownPosition,
} from '../utils/riskEngine.js';

function loadSavedSosState() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(STORAGE_KEYS.SOS_STATE);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || !parsed.active) return null;
    return parsed;
  } catch {
    return null;
  }
}

function saveSosState(state) {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    if (!state) {
      window.localStorage.removeItem(STORAGE_KEYS.SOS_STATE);
    } else {
      window.localStorage.setItem(STORAGE_KEYS.SOS_STATE, JSON.stringify(state));
    }
  } catch {
    // Ignore storage errors gracefully.
  }
}

/**
 * SOSPanel — Simulated emergency SOS activation and cancellation workflow.
 *
 * IMPORTANT: Demonstration only. NEVER contacts real emergency services
 * or transmits real distress messages.
 *
 * Props:
 * - vesselPosition: { lat: number, lng: number } | null
 * - onEvent: (event: { id, type, message, timestamp, severity }) => void
 * - scenario?: optional dashboard scenario ('SOS' highlights the demo notice)
 */
export default function SOSPanel({
  vesselPosition = null,
  onEvent,
  scenario,
  activeVoyage = null,
  voyageStatus = 'STANDBY',
  onSosStateChange,
}) {
  const [sosState, setSosState] = useState(() => loadSavedSosState());
  const [confirmStep, setConfirmStep] = useState(null); // null | 'activate' | 'cancel'
  const [cachedPosition] = useState(() => loadLastKnownPosition());
  const [lastLivePosition, setLastLivePosition] = useState(null);
  const [lastPosKey, setLastPosKey] = useState('');
  const [lastActionNote, setLastActionNote] = useState('');

  const hasLivePosition = isValidPosition(vesselPosition);
  const currentPosKey = hasLivePosition
    ? `${vesselPosition.lat.toFixed(6)},${vesselPosition.lng.toFixed(6)}`
    : '';

  // Keep in-memory last valid coordinates if the prop later becomes null.
  if (hasLivePosition && currentPosKey !== lastPosKey) {
    setLastPosKey(currentPosKey);
    setLastLivePosition({ lat: vesselPosition.lat, lng: vesselPosition.lng });
  }

  // Persist last-known position to LocalStorage (external system sync).
  useEffect(() => {
    if (!hasLivePosition) return;
    saveLastKnownPosition(vesselPosition);
  }, [hasLivePosition, vesselPosition]);

  const displayPosition = hasLivePosition
    ? vesselPosition
    : sosState?.position || lastLivePosition || cachedPosition?.position || null;
  const usingCachedPosition = !hasLivePosition && Boolean(displayPosition);

  const handleConfirmActivate = () => {
    const activatedAt = new Date().toISOString();
    const storedFallback = loadLastKnownPosition()?.position || null;
    const capturedPosition = hasLivePosition
      ? { lat: vesselPosition.lat, lng: vesselPosition.lng }
      : lastLivePosition || storedFallback;

    const nextState = {
      active: true,
      activatedAt,
      position: capturedPosition,
      isSimulated: true,
    };

    setSosState(nextState);
    saveSosState(nextState);
    setConfirmStep(null);
    setLastActionNote('Simulated SOS activated locally (no external alert sent).');
    onSosStateChange?.(true, nextState);

    const coordText = capturedPosition
      ? formatCoordinates(capturedPosition)
      : 'unavailable coordinates';

    onEvent?.(
      createVoyageEvent({
        type: EVENT_TYPES.SOS_ACTIVATED,
        message: `SIMULATED SOS activated for ${activeVoyage?.vesselName || 'vessel'} at ${coordText} (demo only — no emergency services contacted).`,
        timestamp: activatedAt,
        severity: RISK_LEVELS.DANGER,
        vesselName: activeVoyage?.vesselName,
        coordinates: coordText,
        scenario: SCENARIOS.SOS,
      }),
    );
  };

  const handleConfirmCancel = () => {
    const cancelledAt = new Date().toISOString();

    setSosState(null);
    saveSosState(null);
    setConfirmStep(null);
    setLastActionNote(`Simulated SOS cancelled at ${formatTimestamp(cancelledAt)}.`);
    onSosStateChange?.(false, null);

    onEvent?.(
      createVoyageEvent({
        type: EVENT_TYPES.SOS_CANCELLED,
        message: `SIMULATED SOS alert cancelled by operator for ${activeVoyage?.vesselName || 'vessel'} (demo only).`,
        timestamp: cancelledAt,
        severity: RISK_LEVELS.NORMAL,
        vesselName: activeVoyage?.vesselName,
        scenario: SCENARIOS.NORMAL,
      }),
    );
  };

  const isActive = Boolean(sosState?.active);

  return (
    <section
      aria-label="Simulated Emergency SOS Panel"
      style={{
        backgroundColor: isActive ? '#fef2f2' : '#ffffff',
        color: isActive ? '#7f1d1d' : '#0f172a',
        border: `2px solid ${isActive ? '#dc2626' : '#cbd5e1'}`,
        borderRadius: '12px',
        padding: '16px',
        boxSizing: 'border-box',
        width: '100%',
        textAlign: 'left',
        boxShadow: isActive
          ? '0 4px 16px rgba(220, 38, 38, 0.2)'
          : '0 2px 8px rgba(15, 23, 42, 0.06)',
        display: 'flex',
        flexDirection: 'column',
        gap: '12px',
      }}
    >
      {/* Header */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '8px',
        }}
      >
        <h2
          style={{
            margin: 0,
            fontSize: '1.15rem',
            fontWeight: 700,
            color: isActive ? '#991b1b' : '#0f172a',
          }}
        >
          Emergency SOS Control
        </h2>

        <span
          style={{
            padding: '4px 10px',
            borderRadius: '999px',
            fontSize: '0.74rem',
            fontWeight: 700,
            backgroundColor: isActive ? '#dc2626' : '#e2e8f0',
            color: isActive ? '#ffffff' : '#334155',
            letterSpacing: '0.03em',
          }}
        >
          {isActive ? 'SIMULATED SOS ACTIVE' : 'STANDBY (DEMO)'}
        </span>
      </div>

      {/* Prominent non-emergency disclaimer */}
      <div
        style={{
          backgroundColor: isActive ? '#fee2e2' : '#fffbeb',
          border: `1px solid ${isActive ? '#f87171' : '#fcd34d'}`,
          borderRadius: '8px',
          padding: '8px 10px',
          fontSize: '0.76rem',
          fontWeight: 600,
          color: isActive ? '#7f1d1d' : '#92400e',
          lineHeight: 1.4,
        }}
      >
        DEMONSTRATION ONLY: This SOS workflow is strictly simulated. It does NOT
        contact coast guard, emergency services, or send real distress signals.
      </div>

      {scenario === SCENARIOS.SOS && !isActive && (
        <div
          style={{
            backgroundColor: '#fef2f2',
            border: '1px solid #fca5a5',
            borderRadius: '8px',
            padding: '8px 10px',
            fontSize: '0.8rem',
            color: '#991b1b',
          }}
        >
          <strong>SOS Demo Scenario Active:</strong> Press &ldquo;Activate Simulated
          SOS&rdquo; below to walk through the confirmation workflow.
        </div>
      )}

      {/* Coordinates and activation time readout */}
      <div
        style={{
          backgroundColor: isActive ? '#ffffff' : '#f8fafc',
          border: `1px solid ${isActive ? '#fca5a5' : '#e2e8f0'}`,
          borderRadius: '8px',
          padding: '10px 12px',
          fontSize: '0.84rem',
          color: '#0f172a',
          display: 'flex',
          flexDirection: 'column',
          gap: '6px',
        }}
      >
        {activeVoyage ? (
          <>
            <div>
              Active Vessel: <strong>{activeVoyage.vesselName}</strong> (Operator: {activeVoyage.fisherName})
            </div>
            <div>
              Voyage Status: <strong>{voyageStatus}</strong>
            </div>
          </>
        ) : (
          <div>
            Vessel Status: <strong>{voyageStatus}</strong> (No active voyage registered)
          </div>
        )}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center' }}>
          <span>Simulated Vessel Coordinates:</span>
          <strong>{formatCoordinates(displayPosition)}</strong>
          {usingCachedPosition && (
            <span
              style={{
                fontSize: '0.68rem',
                fontWeight: 700,
                padding: '2px 6px',
                borderRadius: '4px',
                backgroundColor: '#ffedd5',
                color: '#9a3412',
              }}
            >
              LAST KNOWN / CACHED DATA
            </span>
          )}
        </div>

        {isActive && (
          <div>
            Activation Time: <strong>{formatTimestamp(sosState.activatedAt)}</strong>
          </div>
        )}

        {!isActive && lastActionNote && (
          <div style={{ fontSize: '0.78rem', color: '#475569' }}>{lastActionNote}</div>
        )}
      </div>

      {/* Primary Action / Confirmation Workflow */}
      {!isActive && confirmStep !== 'activate' && (
        <button
          type="button"
          onClick={() => setConfirmStep('activate')}
          style={{
            width: '100%',
            minHeight: '46px',
            backgroundColor: '#dc2626',
            color: '#ffffff',
            border: 'none',
            borderRadius: '8px',
            fontSize: '0.95rem',
            fontWeight: 700,
            cursor: 'pointer',
            padding: '10px 16px',
            letterSpacing: '0.02em',
          }}
        >
          Activate Simulated SOS
        </button>
      )}

      {!isActive && confirmStep === 'activate' && (
        <div
          role="dialog"
          aria-label="Confirm Simulated SOS Activation"
          style={{
            backgroundColor: '#fef2f2',
            border: '2px solid #dc2626',
            borderRadius: '8px',
            padding: '12px',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
          }}
        >
          <p style={{ margin: 0, fontSize: '0.88rem', fontWeight: 700, color: '#991b1b' }}>
            Confirm Simulated SOS Activation?
          </p>
          <p style={{ margin: 0, fontSize: '0.8rem', color: '#7f1d1d' }}>
            This will switch the dashboard to an active demo SOS state and record an
            SOS_ACTIVATED event in Voyage History. No real emergency call will be placed.
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
            <button
              type="button"
              onClick={handleConfirmActivate}
              style={{
                flex: '1 1 140px',
                minHeight: '42px',
                backgroundColor: '#b91c1c',
                color: '#ffffff',
                border: 'none',
                borderRadius: '8px',
                fontWeight: 700,
                cursor: 'pointer',
                padding: '8px 14px',
              }}
            >
              Confirm SOS (Demo)
            </button>
            <button
              type="button"
              onClick={() => setConfirmStep(null)}
              style={{
                flex: '1 1 120px',
                minHeight: '42px',
                backgroundColor: '#ffffff',
                color: '#0f172a',
                border: '1px solid #cbd5e1',
                borderRadius: '8px',
                fontWeight: 600,
                cursor: 'pointer',
                padding: '8px 14px',
              }}
            >
              Go Back
            </button>
          </div>
        </div>
      )}

      {isActive && confirmStep !== 'cancel' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div
            role="alert"
            style={{
              backgroundColor: '#dc2626',
              color: '#ffffff',
              borderRadius: '8px',
              padding: '10px 12px',
              fontSize: '0.88rem',
              fontWeight: 700,
            }}
          >
            DEMO DISTRESS STATE ACTIVE — Operator confirmation recorded locally.
          </div>

          <button
            type="button"
            onClick={() => setConfirmStep('cancel')}
            style={{
              width: '100%',
              minHeight: '44px',
              backgroundColor: '#0f172a',
              color: '#ffffff',
              border: 'none',
              borderRadius: '8px',
              fontSize: '0.9rem',
              fontWeight: 700,
              cursor: 'pointer',
              padding: '10px 16px',
            }}
          >
            Cancel Simulated SOS
          </button>
        </div>
      )}

      {isActive && confirmStep === 'cancel' && (
        <div
          role="dialog"
          aria-label="Confirm Simulated SOS Cancellation"
          style={{
            backgroundColor: '#ffffff',
            border: '2px solid #0f172a',
            borderRadius: '8px',
            padding: '12px',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
          }}
        >
          <p style={{ margin: 0, fontSize: '0.88rem', fontWeight: 700, color: '#0f172a' }}>
            Confirm Cancellation of Simulated SOS?
          </p>
          <p style={{ margin: 0, fontSize: '0.8rem', color: '#475569' }}>
            This will return the panel to standby and log an SOS_CANCELLED event in
            Voyage History.
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
            <button
              type="button"
              onClick={handleConfirmCancel}
              style={{
                flex: '1 1 140px',
                minHeight: '42px',
                backgroundColor: '#15803d',
                color: '#ffffff',
                border: 'none',
                borderRadius: '8px',
                fontWeight: 700,
                cursor: 'pointer',
                padding: '8px 14px',
              }}
            >
              Confirm Cancel SOS
            </button>
            <button
              type="button"
              onClick={() => setConfirmStep(null)}
              style={{
                flex: '1 1 120px',
                minHeight: '42px',
                backgroundColor: '#f1f5f9',
                color: '#0f172a',
                border: '1px solid #cbd5e1',
                borderRadius: '8px',
                fontWeight: 600,
                cursor: 'pointer',
                padding: '8px 14px',
              }}
            >
              Keep Active
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
