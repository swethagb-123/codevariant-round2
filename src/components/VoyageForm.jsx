import { useState } from 'react';
import { PREDEFINED_LOCATIONS } from '../data/mapData.js';
import { formatTimestamp } from '../utils/riskEngine.js';

/**
 * VoyageForm — Vessel registration, Start New Voyage workflow, active voyage
 * controls, and Voyage Completion Summary display.
 */
function toLocalDateTimeInputValue(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export default function VoyageForm({
  activeVoyage = null,
  lastSummary = null,
  onStartVoyage,
  onCompleteVoyage,
  onDismissSummary,
}) {
  const [vesselName, setVesselName] = useState('');
  const [fisherName, setFisherName] = useState('');
  const [originId, setOriginId] = useState(PREDEFINED_LOCATIONS[0]?.id || '');
  const [destinationId, setDestinationId] = useState(
    PREDEFINED_LOCATIONS[1]?.id || '',
  );
  const [plannedDeparture, setPlannedDeparture] = useState(() =>
    toLocalDateTimeInputValue(),
  );
  const [minDeparture] = useState(() =>
    toLocalDateTimeInputValue(new Date(Date.now() - 5 * 60 * 1000)),
  );
  const [errors, setErrors] = useState({});
  const [confirmEnd, setConfirmEnd] = useState(false);

  const handleSubmit = (event) => {
    event.preventDefault();

    if (activeVoyage) {
      setErrors({
        form: 'An active voyage is already running. Complete the current voyage before starting a new one.',
      });
      return;
    }

    const nextErrors = {};
    const trimmedVessel = vesselName.trim();
    const trimmedFisher = fisherName.trim();

    if (!trimmedVessel) {
      nextErrors.vesselName = 'Vessel name is required.';
    } else if (trimmedVessel.length < 2) {
      nextErrors.vesselName = 'Vessel name must be at least 2 characters.';
    }

    if (!trimmedFisher) {
      nextErrors.fisherName = 'Fisher / Operator name is required.';
    } else if (trimmedFisher.length < 2) {
      nextErrors.fisherName = 'Operator name must be at least 2 characters.';
    }

    if (!originId) {
      nextErrors.originId = 'Please select a starting location.';
    }

    if (!destinationId) {
      nextErrors.destinationId = 'Please select a destination.';
    } else if (destinationId === originId) {
      nextErrors.destinationId = 'Destination must be different from the starting location.';
    }

    let normalizedPlannedDeparture = null;
    if (plannedDeparture) {
      const parsedMs = new Date(plannedDeparture).getTime();
      if (Number.isNaN(parsedMs)) {
        nextErrors.plannedDeparture = 'Please enter a valid planned departure date and time.';
      } else if (parsedMs < Date.now() - 5 * 60 * 1000) {
        nextErrors.plannedDeparture = 'Planned departure cannot be more than 5 minutes in the past.';
      } else {
        normalizedPlannedDeparture = new Date(parsedMs).toISOString();
      }
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    onStartVoyage?.({
      vesselName: trimmedVessel,
      fisherName: trimmedFisher,
      originId,
      destinationId,
      plannedDeparture: normalizedPlannedDeparture,
    });
  };

  const handleConfirmComplete = () => {
    setConfirmEnd(false);
    onCompleteVoyage?.();
  };

  const handleStartAnother = () => {
    setVesselName('');
    setFisherName('');
    setPlannedDeparture(toLocalDateTimeInputValue());
    setErrors({});
    onDismissSummary?.();
  };

  if (lastSummary && !activeVoyage) {
    return (
      <section className="panel voyage-summary-panel" aria-label="Voyage completion summary">
        <div className="panel__header">
          <div>
            <span className="sample-tag sample-tag--normal">Voyage Completed · Saved to History</span>
            <h2 className="panel__title" style={{ marginTop: 6 }}>
              Voyage Completion Summary
            </h2>
            <p className="panel__subtitle">
              Computed from simulated voyage telemetry and recorded events.
            </p>
          </div>
          <button
            type="button"
            className="btn btn--primary"
            onClick={handleStartAnother}
          >
            Start Another Voyage
          </button>
        </div>

        <div className="summary-grid">
          <div className="summary-item">
            <span className="summary-item__label">Vessel Name</span>
            <strong className="summary-item__value">{lastSummary.vesselName}</strong>
          </div>
          <div className="summary-item">
            <span className="summary-item__label">Fisher / Operator</span>
            <strong className="summary-item__value">{lastSummary.fisherName}</strong>
          </div>
          <div className="summary-item">
            <span className="summary-item__label">Starting Location</span>
            <strong className="summary-item__value">{lastSummary.originName}</strong>
          </div>
          <div className="summary-item">
            <span className="summary-item__label">Destination</span>
            <strong className="summary-item__value">{lastSummary.destinationName}</strong>
          </div>
          <div className="summary-item">
            <span className="summary-item__label">Planned Departure</span>
            <strong className="summary-item__value">
              {lastSummary.plannedDeparture
                ? formatTimestamp(lastSummary.plannedDeparture)
                : 'Immediate / Not specified'}
            </strong>
          </div>
          <div className="summary-item">
            <span className="summary-item__label">Actual Start Time</span>
            <strong className="summary-item__value">
              {formatTimestamp(lastSummary.departureTime)}
            </strong>
          </div>
          <div className="summary-item">
            <span className="summary-item__label">Completion Time</span>
            <strong className="summary-item__value">
              {formatTimestamp(lastSummary.completionTime)}
            </strong>
          </div>
          <div className="summary-item">
            <span className="summary-item__label">Total Distance (Simulated)</span>
            <strong className="summary-item__value">
              {Number(lastSummary.totalDistanceKm || 0).toFixed(2)} km
            </strong>
          </div>
          <div className="summary-item">
            <span className="summary-item__label">Warnings Triggered</span>
            <strong className="summary-item__value">{lastSummary.warningCount}</strong>
          </div>
          <div className="summary-item">
            <span className="summary-item__label">Route Changes</span>
            <strong className="summary-item__value">{lastSummary.routeChanges}</strong>
          </div>
          <div className="summary-item">
            <span className="summary-item__label">SOS Status</span>
            <strong
              className={`summary-item__value ${lastSummary.sosTriggered ? 'text-critical' : 'text-normal'}`}
            >
              {lastSummary.sosTriggered ? 'Simulated SOS Activated' : 'No SOS Triggered'}
            </strong>
          </div>
        </div>
      </section>
    );
  }

  if (activeVoyage) {
    return (
      <section className="panel active-voyage-panel" aria-label="Active voyage details">
        <div className="active-voyage-panel__row">
          <div className="active-voyage-panel__info">
            <div className="active-voyage-panel__badges">
              <span className="sample-tag sample-tag--normal">Active Voyage · Simulated</span>
              <span className="sample-tag">
                Route: {activeVoyage.routeMode === 'ALTERNATIVE' ? 'Alternative Safe Route' : 'Planned Route'}
              </span>
            </div>
            <h2 className="panel__title" style={{ marginTop: 6 }}>
              {activeVoyage.vesselName} — <span className="active-voyage-panel__fisher">{activeVoyage.fisherName}</span>
            </h2>
            <p className="panel__subtitle">
              <strong>{activeVoyage.originName}</strong> &rarr; <strong>{activeVoyage.destinationName}</strong>
              {' · '}Started: {formatTimestamp(activeVoyage.startedAt)}
              {' · '}Planned Departure:{' '}
              <strong>
                {activeVoyage.plannedDeparture
                  ? formatTimestamp(activeVoyage.plannedDeparture)
                  : 'Immediate'}
              </strong>
            </p>
          </div>

          <div className="active-voyage-panel__actions">
            {!confirmEnd ? (
              <button
                type="button"
                className="btn btn--outline-danger"
                onClick={() => setConfirmEnd(true)}
              >
                Complete Voyage
              </button>
            ) : (
              <div className="confirm-inline">
                <span className="confirm-inline__text">End this voyage?</span>
                <button
                  type="button"
                  className="btn btn--danger btn--sm"
                  onClick={handleConfirmComplete}
                >
                  Confirm Complete
                </button>
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  onClick={() => setConfirmEnd(false)}
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="panel voyage-form-panel" aria-label="Start new voyage registration">
      <div className="panel__header">
        <div>
          <h2 className="panel__title">Start New Voyage</h2>
          <p className="panel__subtitle">
            Register vessel and simulated route details before launching voyage monitoring.
          </p>
        </div>
        <span className="sample-tag">Simulated Routing Only</span>
      </div>

      {errors.form && (
        <div className="form-error-banner" role="alert">
          {errors.form}
        </div>
      )}

      <form className="voyage-form" onSubmit={handleSubmit} noValidate>
        <div className="voyage-form__grid">
          <div className="form-field">
            <label htmlFor="vf-vessel-name">
              Vessel Name <span className="req">*</span>
            </label>
            <input
              id="vf-vessel-name"
              type="text"
              placeholder="e.g., MV Sea Guardian"
              value={vesselName}
              onChange={(e) => {
                setVesselName(e.target.value);
                if (errors.vesselName) setErrors((prev) => ({ ...prev, vesselName: undefined }));
              }}
              aria-invalid={Boolean(errors.vesselName)}
              required
            />
            {errors.vesselName && <span className="field-error">{errors.vesselName}</span>}
          </div>

          <div className="form-field">
            <label htmlFor="vf-fisher-name">
              Fisher / Operator Name <span className="req">*</span>
            </label>
            <input
              id="vf-fisher-name"
              type="text"
              placeholder="e.g., Arun Kumar"
              value={fisherName}
              onChange={(e) => {
                setFisherName(e.target.value);
                if (errors.fisherName) setErrors((prev) => ({ ...prev, fisherName: undefined }));
              }}
              aria-invalid={Boolean(errors.fisherName)}
              required
            />
            {errors.fisherName && <span className="field-error">{errors.fisherName}</span>}
          </div>

          <div className="form-field">
            <label htmlFor="vf-origin">
              Starting Location <span className="req">*</span>
            </label>
            <select
              id="vf-origin"
              value={originId}
              onChange={(e) => {
                setOriginId(e.target.value);
                if (errors.originId || errors.destinationId) {
                  setErrors((prev) => ({
                    ...prev,
                    originId: undefined,
                    destinationId: undefined,
                  }));
                }
              }}
              aria-invalid={Boolean(errors.originId)}
              required
            >
              {PREDEFINED_LOCATIONS.map((loc) => (
                <option key={loc.id} value={loc.id}>
                  {loc.name}
                </option>
              ))}
            </select>
            {errors.originId && <span className="field-error">{errors.originId}</span>}
          </div>

          <div className="form-field">
            <label htmlFor="vf-destination">
              Destination <span className="req">*</span>
            </label>
            <select
              id="vf-destination"
              value={destinationId}
              onChange={(e) => {
                setDestinationId(e.target.value);
                if (errors.destinationId) {
                  setErrors((prev) => ({ ...prev, destinationId: undefined }));
                }
              }}
              aria-invalid={Boolean(errors.destinationId)}
              required
            >
              {PREDEFINED_LOCATIONS.map((loc) => (
                <option key={loc.id} value={loc.id}>
                  {loc.name}
                </option>
              ))}
            </select>
            {errors.destinationId && (
              <span className="field-error">{errors.destinationId}</span>
            )}
          </div>

          <div className="form-field">
            <label htmlFor="vf-departure">Planned Departure Date &amp; Time</label>
            <input
              id="vf-departure"
              type="datetime-local"
              value={plannedDeparture}
              min={minDeparture}
              onChange={(e) => {
                setPlannedDeparture(e.target.value);
                if (errors.plannedDeparture) {
                  setErrors((prev) => ({ ...prev, plannedDeparture: undefined }));
                }
              }}
              aria-invalid={Boolean(errors.plannedDeparture)}
            />
            {errors.plannedDeparture && (
              <span className="field-error">{errors.plannedDeparture}</span>
            )}
          </div>
        </div>

        <div className="voyage-form__footer">
          <span className="voyage-form__note">
            Predefined simulated coastal sectors are used for hackathon demonstration (not live GPS routing).
          </span>
          <button type="submit" className="btn btn--primary">
            Start Voyage
          </button>
        </div>
      </form>
    </section>
  );
}
