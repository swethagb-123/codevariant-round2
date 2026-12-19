import { useEffect, useMemo, useState } from 'react';
import {
  RISK_LEVELS,
  STORAGE_KEYS,
  deduplicateEvents,
  formatTimestamp,
  loadStoredEvents,
  saveStoredEvents,
} from '../utils/riskEngine.js';

const SEVERITY_BADGE_STYLES = {
  [RISK_LEVELS.NORMAL]: {
    bg: '#dcfce7',
    color: '#166534',
    border: '#86efac',
  },
  [RISK_LEVELS.WARNING]: {
    bg: '#fef3c7',
    color: '#92400e',
    border: '#fcd34d',
  },
  [RISK_LEVELS.DANGER]: {
    bg: '#fee2e2',
    color: '#991b1b',
    border: '#fca5a5',
  },
};

const FILTER_OPTIONS = ['ALL', RISK_LEVELS.DANGER, RISK_LEVELS.WARNING, RISK_LEVELS.NORMAL];

/**
 * EventHistory — Displays chronological voyage safety events (newest first)
 * with LocalStorage persistence, deduplication, and clear-history confirmation.
 *
 * State ownership modes (no conflicting duplicate copies):
 * - Controlled mode (recommended for App.jsx): Pass `events` and `onClear`.
 *   The parent owns the event array and persists it using `loadStoredEvents`,
 *   `mergeUniqueEvent`, and `saveStoredEvents` from `riskEngine.js`.
 * - Standalone mode: Omit `events`. `EventHistory` owns the state and reads/writes
 *   directly to `localStorage[storageKey]`.
 *
 * Props:
 * - events?: Array<{ id, type, message, timestamp, severity }>
 * - onClear?: () => void
 * - storageKey?: string (defaults to STORAGE_KEYS.EVENT_HISTORY)
 */
export default function EventHistory({
  events,
  onClear,
  storageKey = STORAGE_KEYS.EVENT_HISTORY,
  completedVoyages = [],
}) {
  const isControlled = Array.isArray(events);

  const [internalEvents, setInternalEvents] = useState(() =>
    isControlled ? [] : loadStoredEvents(storageKey),
  );
  const [loadedKey, setLoadedKey] = useState(storageKey);
  const [severityFilter, setSeverityFilter] = useState('ALL');
  const [confirmClear, setConfirmClear] = useState(false);

  // Reload stored events if storageKey prop changes in standalone mode.
  if (!isControlled && storageKey !== loadedKey) {
    setLoadedKey(storageKey);
    setInternalEvents(loadStoredEvents(storageKey));
  }

  // Keep standalone mode in sync when another tab updates LocalStorage.
  useEffect(() => {
    if (isControlled || typeof window === 'undefined') return undefined;
    const handleStorage = (event) => {
      if (event.key === storageKey) {
        setInternalEvents(loadStoredEvents(storageKey));
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [isControlled, storageKey]);

  const rawEvents = isControlled ? events : internalEvents;

  // Always deduplicate by ID and sort newest first for rendering.
  const orderedEvents = useMemo(
    () => deduplicateEvents(rawEvents),
    [rawEvents],
  );

  const visibleEvents = useMemo(() => {
    if (severityFilter === 'ALL') return orderedEvents;
    return orderedEvents.filter((evt) => evt.severity === severityFilter);
  }, [orderedEvents, severityFilter]);

  const handleConfirmClear = () => {
    if (isControlled) {
      onClear?.();
    } else {
      setInternalEvents([]);
      saveStoredEvents([], storageKey);
      onClear?.();
    }
    setConfirmClear(false);
  };

  return (
    <section
      aria-label="Voyage Event History"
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
        gap: '12px',
      }}
    >
      {/* Header row */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '8px',
          borderBottom: '1px solid #e2e8f0',
          paddingBottom: '10px',
        }}
      >
        <div>
          <h2 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700, color: '#0f172a' }}>
            Voyage Event History ({orderedEvents.length})
          </h2>
          <p style={{ margin: '3px 0 0', fontSize: '0.76rem', color: '#475569' }}>
            Newest first · Saved in browser LocalStorage (simulated prototype log)
          </p>
        </div>

        {orderedEvents.length > 0 && !confirmClear && (
          <button
            type="button"
            onClick={() => setConfirmClear(true)}
            style={{
              minHeight: '36px',
              padding: '6px 12px',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              backgroundColor: '#f8fafc',
              color: '#b91c1c',
              fontSize: '0.8rem',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Clear History
          </button>
        )}
      </div>

      {/* Inline clear-history confirmation */}
      {confirmClear && (
        <div
          role="dialog"
          aria-label="Confirm Clear Voyage History"
          style={{
            backgroundColor: '#fef2f2',
            border: '1px solid #f87171',
            borderRadius: '8px',
            padding: '10px 12px',
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '8px',
            fontSize: '0.82rem',
            color: '#7f1d1d',
          }}
        >
          <span>
            <strong>Clear all {orderedEvents.length} recorded events?</strong> This cannot
            be undone.
          </span>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              type="button"
              onClick={handleConfirmClear}
              style={{
                minHeight: '36px',
                padding: '6px 12px',
                borderRadius: '6px',
                border: 'none',
                backgroundColor: '#dc2626',
                color: '#ffffff',
                fontWeight: 700,
                fontSize: '0.8rem',
                cursor: 'pointer',
              }}
            >
              Confirm Clear
            </button>
            <button
              type="button"
              onClick={() => setConfirmClear(false)}
              style={{
                minHeight: '36px',
                padding: '6px 12px',
                borderRadius: '6px',
                border: '1px solid #cbd5e1',
                backgroundColor: '#ffffff',
                color: '#0f172a',
                fontWeight: 600,
                fontSize: '0.8rem',
                cursor: 'pointer',
              }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Severity filter chips */}
      <div
        role="group"
        aria-label="Filter events by severity"
        style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}
      >
        {FILTER_OPTIONS.map((option) => {
          const isSelected = severityFilter === option;
          return (
            <button
              key={option}
              type="button"
              onClick={() => setSeverityFilter(option)}
              style={{
                minHeight: '30px',
                padding: '4px 10px',
                borderRadius: '999px',
                border: `1px solid ${isSelected ? '#0f172a' : '#cbd5e1'}`,
                backgroundColor: isSelected ? '#0f172a' : '#f8fafc',
                color: isSelected ? '#ffffff' : '#334155',
                fontSize: '0.73rem',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              {option}
            </button>
          );
        })}
      </div>

      {/* Events list */}
      {visibleEvents.length === 0 ? (
        <div
          style={{
            backgroundColor: '#f8fafc',
            border: '1px dashed #cbd5e1',
            borderRadius: '8px',
            padding: '18px 12px',
            textAlign: 'center',
            fontSize: '0.84rem',
            color: '#64748b',
          }}
        >
          {orderedEvents.length === 0
            ? 'No voyage events recorded yet. Alerts, SOS actions, and connectivity changes will appear here.'
            : `No ${severityFilter} events match the selected filter.`}
        </div>
      ) : (
        <ul
          style={{
            listStyle: 'none',
            margin: 0,
            padding: 0,
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
            maxHeight: '340px',
            overflowY: 'auto',
          }}
        >
          {visibleEvents.map((event) => {
            const badge =
              SEVERITY_BADGE_STYLES[event.severity] ||
              SEVERITY_BADGE_STYLES[RISK_LEVELS.NORMAL];
            return (
              <li
                key={event.id}
                style={{
                  border: '1px solid #e2e8f0',
                  borderLeft: `4px solid ${badge.border}`,
                  borderRadius: '8px',
                  padding: '10px 12px',
                  backgroundColor: '#f8fafc',
                  fontSize: '0.82rem',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '4px',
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
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px' }}>
                    <span
                      style={{
                        backgroundColor: badge.bg,
                        color: badge.color,
                        border: `1px solid ${badge.border}`,
                        padding: '1px 7px',
                        borderRadius: '4px',
                        fontSize: '0.68rem',
                        fontWeight: 700,
                      }}
                    >
                      {event.severity || RISK_LEVELS.NORMAL}
                    </span>
                    <code
                      style={{
                        fontSize: '0.73rem',
                        backgroundColor: '#e2e8f0',
                        color: '#1e293b',
                        padding: '1px 6px',
                        borderRadius: '4px',
                      }}
                    >
                      {event.type}
                    </code>
                  </div>
                  <span style={{ fontSize: '0.72rem', color: '#64748b' }}>
                    {formatTimestamp(event.timestamp)}
                  </span>
                </div>
                <p style={{ margin: 0, color: '#1e293b', lineHeight: 1.4 }}>
                  {event.message}
                </p>
                {(event.vesselName || event.coordinates) && (
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: '12px',
                      fontSize: '0.72rem',
                      color: '#475569',
                      marginTop: '2px',
                    }}
                  >
                    {event.vesselName && (
                      <span>
                        Vessel: <strong>{event.vesselName}</strong>
                      </span>
                    )}
                    {event.coordinates && (
                      <span>
                        Coordinates: <span style={{ fontFamily: 'ui-monospace, monospace' }}>{event.coordinates}</span>
                      </span>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {Array.isArray(completedVoyages) && completedVoyages.length > 0 && (
        <div
          style={{
            marginTop: '8px',
            paddingTop: '12px',
            borderTop: '1px solid #e2e8f0',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
          }}
        >
          <h3 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 700, color: '#0f172a' }}>
            Completed Voyages ({completedVoyages.length})
          </h3>
          <div style={{ overflowX: 'auto' }}>
            <table
              style={{
                width: '100%',
                borderCollapse: 'collapse',
                fontSize: '0.78rem',
              }}
            >
              <thead>
                <tr style={{ backgroundColor: '#f8fafc', textAlign: 'left' }}>
                  <th style={{ padding: '8px', borderBottom: '1px solid #cbd5e1' }}>Vessel / Operator</th>
                  <th style={{ padding: '8px', borderBottom: '1px solid #cbd5e1' }}>Route</th>
                  <th style={{ padding: '8px', borderBottom: '1px solid #cbd5e1' }}>Planned Departure</th>
                  <th style={{ padding: '8px', borderBottom: '1px solid #cbd5e1' }}>Completed</th>
                  <th style={{ padding: '8px', borderBottom: '1px solid #cbd5e1' }}>Distance</th>
                  <th style={{ padding: '8px', borderBottom: '1px solid #cbd5e1' }}>Warnings / Changes</th>
                  <th style={{ padding: '8px', borderBottom: '1px solid #cbd5e1' }}>SOS</th>
                </tr>
              </thead>
              <tbody>
                {completedVoyages.map((v) => (
                  <tr key={v.id}>
                    <td style={{ padding: '8px', borderBottom: '1px solid #e2e8f0' }}>
                      <strong>{v.vesselName}</strong>
                      <div style={{ color: '#64748b', fontSize: '0.72rem' }}>{v.fisherName}</div>
                    </td>
                    <td style={{ padding: '8px', borderBottom: '1px solid #e2e8f0' }}>
                      {v.originName} &rarr; {v.destinationName}
                    </td>
                    <td style={{ padding: '8px', borderBottom: '1px solid #e2e8f0' }}>
                      {v.plannedDeparture ? formatTimestamp(v.plannedDeparture) : 'Immediate'}
                    </td>
                    <td style={{ padding: '8px', borderBottom: '1px solid #e2e8f0' }}>
                      {formatTimestamp(v.completionTime)}
                    </td>
                    <td style={{ padding: '8px', borderBottom: '1px solid #e2e8f0' }}>
                      {Number(v.totalDistanceKm || 0).toFixed(2)} km
                    </td>
                    <td style={{ padding: '8px', borderBottom: '1px solid #e2e8f0' }}>
                      {v.warningCount} / {v.routeChanges}
                    </td>
                    <td style={{ padding: '8px', borderBottom: '1px solid #e2e8f0', fontWeight: 700, color: v.sosTriggered ? '#b91c1c' : '#15803d' }}>
                      {v.sosTriggered ? 'YES (Sim)' : 'No'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
