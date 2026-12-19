import React from 'react'
import VoyageForm from './VoyageForm'
import AlertPanel from './AlertPanel'
import SOSPanel from './SOSPanel'
import EventHistory from './EventHistory'
import { formatTimestamp } from '../utils/riskEngine.js'

const SCENARIO_META = {
  NORMAL: {
    label: 'NORMAL',
    shortDesc: 'Clear corridor',
    tone: 'normal',
  },
  RESTRICTED_ZONE: {
    label: 'RESTRICTED_ZONE',
    shortDesc: 'Geofence breach',
    tone: 'warning',
  },
  HIGH_WAVE: {
    label: 'HIGH_WAVE',
    shortDesc: 'Rough sea state',
    tone: 'caution',
  },
  SOS: {
    label: 'SOS',
    shortDesc: 'Distress alert',
    tone: 'critical',
  },
}

const WEATHER_OPTIONS = [
  { id: 'NORMAL', label: 'Normal' },
  { id: 'HIGH_WAVE', label: 'High Wave' },
  { id: 'STRONG_WIND', label: 'Strong Wind' },
  { id: 'SEVERE_STORM', label: 'Severe Storm' },
]

function CardIcon({ type }) {
  switch (type) {
    case 'vessel':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M2 20c2-1 4-1 6 0s4 1 6 0 4-1 6 0" />
          <path d="M4 16l1.5-5h13L20 16" />
          <path d="M9 11V7h6v4" />
          <line x1="12" y1="4" x2="12" y2="7" />
        </svg>
      )
    case 'lat':
    case 'lon':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <path d="M3 12h18" />
          <path d="M12 3a15 15 0 0 1 0 18a15 15 0 0 1 0-18Z" />
        </svg>
      )
    case 'speed':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 14l4-4" />
          <path d="M3.34 19a10 10 0 1 1 17.32 0" />
        </svg>
      )
    case 'status':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" />
          <polyline points="9 12 11 14 15 10" />
        </svg>
      )
    case 'wind':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M9.59 4.59A2 2 0 1 1 11 8H2" />
          <path d="M12.59 19.41A2 2 0 1 0 14 16H2" />
          <path d="M17.73 7.73A2.5 2.5 0 1 1 19.5 12H2" />
        </svg>
      )
    case 'wave':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M2 12c2-3 4-3 6 0s4 3 6 0 4-3 6 0" />
          <path d="M2 17c2-3 4-3 6 0s4 3 6 0 4-3 6 0" />
        </svg>
      )
    case 'weather':
    default:
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z" />
        </svg>
      )
  }
}

function ScenarioControls({ scenarios, activeScenario, onScenarioChange }) {
  return (
    <section className="panel scenario-bar" aria-label="Demo scenario controls">
      <div className="scenario-bar__header">
        <div>
          <h2 className="panel__title">Demo Scenario Controls</h2>
          <p className="panel__subtitle">
            Switch between simulated maritime safety scenarios across the integrated map, alerts, and SOS console.
          </p>
        </div>
        <span className="sample-tag">Sample Simulation</span>
      </div>

      <div className="scenario-bar__buttons" role="group" aria-label="Select demo scenario">
        {scenarios.map((key) => {
          const meta = SCENARIO_META[key] || { label: key, shortDesc: '', tone: 'normal' }
          const isActive = activeScenario === key

          return (
            <button
              key={key}
              type="button"
              className={`scenario-btn scenario-btn--${meta.tone} ${isActive ? 'scenario-btn--active' : ''}`}
              onClick={() => onScenarioChange(key)}
              aria-pressed={isActive}
            >
              <span className="scenario-btn__indicator" aria-hidden="true" />
              <span className="scenario-btn__text">
                <span className="scenario-btn__code">{meta.label}</span>
                <span className="scenario-btn__desc">{meta.shortDesc}</span>
              </span>
            </button>
          )
        })}
      </div>
    </section>
  )
}

function AlternativeRouteBanner({
  recommendation,
  onAcceptAlternative,
  onContinueMonitoring,
}) {
  if (!recommendation) return null

  return (
    <section
      className={`panel route-rec-panel ${recommendation.isCritical ? 'route-rec-panel--critical' : 'route-rec-panel--warning'}`}
      role="alert"
      aria-label="Alternative route recommendation"
    >
      <div className="route-rec-panel__body">
        <div>
          <span className={`sample-tag ${recommendation.isCritical ? 'sample-tag--critical' : 'sample-tag--warning'}`}>
            {recommendation.isCritical ? 'CRITICAL CONFLICT · MOVEMENT PAUSED' : 'ROUTE ADVISORY'}
          </span>
          <h2 className="route-rec-panel__title">{recommendation.title}</h2>
          <p className="route-rec-panel__text">{recommendation.reason}</p>
          <p className="route-rec-panel__check">
            {recommendation.hasSafeAlternative ? (
              <>
                <strong>Alternative Route Found:</strong>{' '}
                {recommendation.safetyNote} (Fisher confirmation required — alternative routes are simulated and not guaranteed safe.)
              </>
            ) : (
              <>
                <strong>No Verified Alternative Available:</strong>{' '}
                {recommendation.safetyNote}
              </>
            )}
          </p>
        </div>

        <div className="route-rec-panel__actions">
          {recommendation.hasSafeAlternative && (
            <button
              type="button"
              className="btn btn--success"
              onClick={onAcceptAlternative}
            >
              Accept Alternative Route
            </button>
          )}
          <button
            type="button"
            className="btn btn--secondary"
            onClick={onContinueMonitoring}
          >
            Continue Monitoring
          </button>
        </div>
      </div>
    </section>
  )
}

function VesselInfoGrid({ vessel, activeScenario, isOnline }) {
  const tone = SCENARIO_META[activeScenario]?.tone || 'normal'

  const cards = [
    {
      id: 'vessel-name',
      label: 'Vessel Name',
      value: vessel.name,
      meta: vessel.fisherName ? `Operator: ${vessel.fisherName}` : 'Demo fallback vessel (Simulated)',
      icon: 'vessel',
      tone: 'default',
    },
    {
      id: 'latitude',
      label: 'Latitude',
      value: vessel.latitude,
      meta: isOnline ? 'Simulated WGS84' : 'Cached / Possibly Outdated',
      icon: 'lat',
      tone: 'default',
    },
    {
      id: 'longitude',
      label: 'Longitude',
      value: vessel.longitude,
      meta: isOnline ? 'Simulated WGS84' : 'Cached / Possibly Outdated',
      icon: 'lon',
      tone: 'default',
    },
    {
      id: 'speed',
      label: 'Speed Over Ground',
      value: vessel.speed,
      meta: `Heading ${vessel.heading} · Dist ${vessel.distanceKm} km`,
      icon: 'speed',
      tone: 'default',
    },
    {
      id: 'voyage-status',
      label: 'Voyage Status',
      value: vessel.voyageStatus,
      meta: vessel.corridor,
      icon: 'status',
      tone,
    },
  ]

  return (
    <section className="kpi-grid" aria-label="Simulated vessel information">
      {cards.map((card) => (
        <article
          key={card.id}
          className={`kpi-card ${card.tone !== 'default' ? `kpi-card--${card.tone}` : ''}`}
        >
          <div className="kpi-card__top">
            <span className="kpi-card__label">{card.label}</span>
            <span className="kpi-card__icon">
              <CardIcon type={card.icon} />
            </span>
          </div>
          <div className="kpi-card__value">{card.value}</div>
          <div className="kpi-card__meta">{card.meta}</div>
        </article>
      ))}
    </section>
  )
}

function WeatherSummaryCard({
  weather,
  weatherScenario,
  onWeatherScenarioChange,
  isOnline,
  cachedAt,
}) {
  const riskClass =
    weather.riskLevel === 'DANGER'
      ? 'sample-tag--critical'
      : weather.riskLevel === 'WARNING'
        ? 'sample-tag--warning'
        : 'sample-tag--normal'

  return (
    <section className="panel weather-card" aria-label="Simulated weather summary">
      <div className="panel__header">
        <div>
          <h2 className="panel__title">Weather Summary</h2>
          <p className="panel__subtitle">
            {isOnline ? 'Simulated marine forecast' : 'Cached forecast (potentially outdated)'}
          </p>
        </div>
        <span className={`sample-tag ${riskClass}`}>
          {weather.riskLevel || 'NORMAL'} · SIMULATED
        </span>
      </div>

      <div className="weather-card__condition">
        <div className="weather-card__condition-icon">
          <CardIcon type="weather" />
        </div>
        <div>
          <div className="weather-card__condition-label">Weather Condition</div>
          <div className="weather-card__condition-value">{weather.condition}</div>
        </div>
      </div>

      <div className="weather-card__metrics">
        <div className="weather-metric">
          <div className="weather-metric__head">
            <CardIcon type="wind" />
            <span>Wind Speed</span>
          </div>
          <div className="weather-metric__value">{weather.windSpeedKmh} km/h</div>
          <div className="weather-metric__meta">Simulated offshore wind</div>
        </div>

        <div className="weather-metric">
          <div className="weather-metric__head">
            <CardIcon type="wave" />
            <span>Wave Height</span>
          </div>
          <div className="weather-metric__value">
            {Number(weather.waveHeightMeters || 0).toFixed(1)} m
          </div>
          <div className="weather-metric__meta">Significant wave estimate</div>
        </div>
      </div>

      <div className="weather-selector" role="group" aria-label="Simulate weather condition">
        <span className="weather-selector__label">Simulate Weather:</span>
        <div className="weather-selector__pills">
          {WEATHER_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              className={`filter-pill ${weatherScenario === opt.id ? 'filter-pill--active' : ''}`}
              onClick={() => onWeatherScenarioChange(opt.id)}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="weather-card__footer">
        <span>Updated: <strong>{formatTimestamp(cachedAt || weather.timestamp)}</strong></span>
        <span>{isOnline ? 'SIMULATED' : 'CACHED'}</span>
      </div>
    </section>
  )
}

export default function Dashboard({
  activeView = 'dashboard',
  vessel,
  vesselPositionObj,
  weather,
  weatherScenario,
  onWeatherScenarioChange,
  restrictedZones,
  polygonRisk,
  hazardWarnings = [],
  events = [],
  completedVoyages = [],
  scenarios = ['NORMAL', 'RESTRICTED_ZONE', 'HIGH_WAVE', 'SOS'],
  activeScenario = 'NORMAL',
  onScenarioChange,
  onSelectView,
  onEvent,
  onClearEvents,
  activeVoyage = null,
  lastSummary = null,
  onStartVoyage,
  onCompleteVoyage,
  onDismissSummary,
  routeRecommendation = null,
  onAcceptAlternative,
  onContinueMonitoring,
  onSosStateChange,
  isOnline = true,
  lastSyncAt = null,
  mapSlot = null,
}) {
  return (
    <main className="dashboard-content">
      <div className="demo-disclaimer" role="note">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <line x1="12" y1="8" x2="12" y2="12" />
          <line x1="12" y1="16" x2="12.01" y2="16" />
        </svg>
        <span>
          <strong>SIMULATED DEMO ENVIRONMENT:</strong> All vessel coordinates, routes, weather conditions, underwater hazards, and alerts are illustrative sample data. Not live GPS or official maritime navigation guidance.
        </span>
      </div>

      {!isOnline && (
        <div className="offline-banner" role="status">
          <strong>OFFLINE MODE:</strong> Browser connectivity lost. Displaying cached vessel position, weather, and event history
          {lastSyncAt ? ` (last cached ${formatTimestamp(lastSyncAt)})` : ''}. Cached data may be outdated.
        </div>
      )}

      <VoyageForm
        activeVoyage={activeVoyage}
        lastSummary={lastSummary}
        onStartVoyage={onStartVoyage}
        onCompleteVoyage={onCompleteVoyage}
        onDismissSummary={onDismissSummary}
      />

      <ScenarioControls
        scenarios={scenarios}
        activeScenario={activeScenario}
        onScenarioChange={onScenarioChange}
      />

      <AlternativeRouteBanner
        recommendation={routeRecommendation}
        onAcceptAlternative={onAcceptAlternative}
        onContinueMonitoring={onContinueMonitoring}
      />

      {activeView === 'dashboard' && (
        <>
          <VesselInfoGrid
            vessel={vessel}
            activeScenario={activeScenario}
            isOnline={isOnline}
          />

          <div className="main-grid">
            <div className="map-slot-wrap">{mapSlot}</div>

            <div className="side-stack">
              <WeatherSummaryCard
                weather={weather}
                weatherScenario={weatherScenario}
                onWeatherScenarioChange={onWeatherScenarioChange}
                isOnline={isOnline}
                cachedAt={lastSyncAt}
              />
              <AlertPanel
                scenario={activeScenario}
                vesselPosition={vesselPositionObj}
                weather={weather}
                restrictedZones={restrictedZones}
                onEvent={onEvent}
                polygonRisk={polygonRisk}
                hazardWarnings={hazardWarnings}
                activeVoyage={activeVoyage}
                isOnlineOverride={isOnline}
              />
            </div>
          </div>

          <EventHistory
            events={events}
            onClear={onClearEvents}
            completedVoyages={completedVoyages}
          />
        </>
      )}

      {activeView === 'voyage-map' && (
        <>
          <VesselInfoGrid
            vessel={vessel}
            activeScenario={activeScenario}
            isOnline={isOnline}
          />
          <div className="map-slot-wrap map-slot-wrap--expanded">{mapSlot}</div>
        </>
      )}

      {activeView === 'alerts' && (
        <>
          <VesselInfoGrid
            vessel={vessel}
            activeScenario={activeScenario}
            isOnline={isOnline}
          />
          <div className="alerts-layout-grid">
            <WeatherSummaryCard
              weather={weather}
              weatherScenario={weatherScenario}
              onWeatherScenarioChange={onWeatherScenarioChange}
              isOnline={isOnline}
              cachedAt={lastSyncAt}
            />
            <AlertPanel
              scenario={activeScenario}
              vesselPosition={vesselPositionObj}
              weather={weather}
              restrictedZones={restrictedZones}
              onEvent={onEvent}
              polygonRisk={polygonRisk}
              hazardWarnings={hazardWarnings}
              activeVoyage={activeVoyage}
              isOnlineOverride={isOnline}
            />
          </div>
          {hazardWarnings.length > 0 && (
            <section className="panel" aria-label="Marked underwater hazards nearby">
              <div className="panel__header">
                <div>
                  <h2 className="panel__title">Nearby Marked Underwater Hazards</h2>
                  <p className="panel__subtitle">
                    Illustrative rocks and reefs only — does not represent all real underwater obstacles.
                  </p>
                </div>
                <button
                  type="button"
                  className="text-btn"
                  onClick={() => onSelectView('voyage-map')}
                >
                  Open Map
                </button>
              </div>
              <ul className="alerts-list">
                {hazardWarnings.map((h) => (
                  <li key={h.id} className="alert-item alert-item--warning">
                    <div className="alert-item__title">{h.name}</div>
                    <p className="alert-item__message">{h.message}</p>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}

      {activeView === 'sos' && (
        <>
          <div className="sos-layout-grid">
            <SOSPanel
              vesselPosition={vesselPositionObj}
              onEvent={onEvent}
              scenario={activeScenario}
              activeVoyage={activeVoyage}
              onSosStateChange={onSosStateChange}
            />
            <WeatherSummaryCard
              weather={weather}
              weatherScenario={weatherScenario}
              onWeatherScenarioChange={onWeatherScenarioChange}
              isOnline={isOnline}
              cachedAt={lastSyncAt}
            />
          </div>
          <div className="map-slot-wrap">{mapSlot}</div>
        </>
      )}

      {activeView === 'history' && (
        <EventHistory
          events={events}
          onClear={onClearEvents}
          completedVoyages={completedVoyages}
        />
      )}
    </main>
  )
}
