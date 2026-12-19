import React from 'react'
import VoyageForm from './VoyageForm'
import AlertPanel from './AlertPanel'
import SOSPanel from './SOSPanel'
import EventHistory from './EventHistory'
import { formatCoordinates, formatTimestamp } from '../utils/riskEngine.js'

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
    shortDesc: 'Manual distress test',
    tone: 'critical',
  },
}

const RISK_TONE = {
  NORMAL: 'normal',
  CAUTION: 'caution',
  WARNING: 'warning',
  CRITICAL: 'critical',
}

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

function MonitoringModeBar({
  monitoringMode,
  onModeChange,
  scenarios,
  demoScenario,
  onDemoScenarioChange,
  onOpenSos,
  activeVoyage,
}) {
  const isDemo = monitoringMode === 'DEMO'

  return (
    <section
      className={`panel mode-bar ${isDemo ? 'mode-bar--demo' : 'mode-bar--auto'}`}
      aria-label="Monitoring mode and test controls"
    >
      <div className="mode-bar__top">
        <div>
          <div className="mode-bar__badges">
            <span className={`sample-tag ${isDemo ? 'sample-tag--warning' : 'sample-tag--normal'}`}>
              {isDemo ? 'MANUAL DEMO / TEST MODE' : 'AUTOMATIC MONITORING MODE (DEFAULT)'}
            </span>
            <span className="sample-tag">
              {isDemo
                ? 'Evaluator Override Active'
                : activeVoyage
                  ? 'GPS + Weather Engines Running'
                  : 'Start a voyage to evolve weather'}
            </span>
          </div>
          <h2 className="panel__title" style={{ marginTop: 6 }}>
            {isDemo
              ? 'Demo / Test Scenario Controls'
              : 'Continuous Automatic Risk Monitoring'}
          </h2>
          <p className="panel__subtitle">
            {isDemo
              ? 'Predefined test scenarios are active for demonstration. Return to Automatic Monitoring anytime.'
              : 'Restricted zones, underwater hazards, and simulated weather are evaluated automatically from current coordinates without manual scenario selection.'}
          </p>
        </div>

        <div className="mode-bar__actions">
          <div className="mode-toggle" role="group" aria-label="Switch monitoring mode">
            <button
              type="button"
              className={`mode-toggle__btn ${!isDemo ? 'mode-toggle__btn--active' : ''}`}
              onClick={() => onModeChange('AUTOMATIC')}
              aria-pressed={!isDemo}
            >
              Automatic Mode
            </button>
            <button
              type="button"
              className={`mode-toggle__btn ${isDemo ? 'mode-toggle__btn--active' : ''}`}
              onClick={() => onModeChange('DEMO')}
              aria-pressed={isDemo}
            >
              Demo / Test Mode
            </button>
          </div>

          <button
            type="button"
            className="btn btn--outline-danger btn--sm"
            onClick={onOpenSos}
          >
            Manual SOS Console
          </button>
        </div>
      </div>

      {isDemo && (
        <div className="scenario-bar__buttons" role="group" aria-label="Select demo scenario" style={{ marginTop: 14 }}>
          {scenarios.map((key) => {
            const meta = SCENARIO_META[key] || { label: key, shortDesc: '', tone: 'normal' }
            const isActive = demoScenario === key

            return (
              <button
                key={key}
                type="button"
                className={`scenario-btn scenario-btn--${meta.tone} ${isActive ? 'scenario-btn--active' : ''}`}
                onClick={() => onDemoScenarioChange(key)}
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
      )}
    </section>
  )
}

function RiskStatusStrip({ riskSummary, vessel, hazardWarningKm }) {
  const nearest = vessel.nearestHazard
  const hasHazardWarning =
    nearest && Number.isFinite(nearest.distanceKm) && nearest.distanceKm <= hazardWarningKm

  return (
    <section className="risk-strip" aria-label="Automatic risk assessment indicators">
      <article className={`risk-tile risk-tile--${RISK_TONE[riskSummary.gpsRisk] || 'normal'}`}>
        <div className="risk-tile__label">GPS / Geofence Risk</div>
        <div className="risk-tile__value">{riskSummary.gpsRisk}</div>
        <div className="risk-tile__meta">
          Zone boundary: {vessel.distanceToZoneKm}
        </div>
      </article>

      <article className={`risk-tile risk-tile--${RISK_TONE[riskSummary.weatherRisk] || 'normal'}`}>
        <div className="risk-tile__label">Weather Risk</div>
        <div className="risk-tile__value">{riskSummary.weatherRisk}</div>
        <div className="risk-tile__meta">
          Auto wave &amp; wind thresholds
        </div>
      </article>

      <article className={`risk-tile risk-tile--${RISK_TONE[riskSummary.overallRisk] || 'normal'}`}>
        <div className="risk-tile__label">Overall Vessel Risk</div>
        <div className="risk-tile__value">{riskSummary.overallRisk}</div>
        <div className="risk-tile__meta">
          {riskSummary.sosActive
            ? 'Manual SOS active (simulated)'
            : 'Highest of GPS, hazard & weather'}
        </div>
      </article>

      <article className={`risk-tile risk-tile--${hasHazardWarning ? 'caution' : 'normal'}`}>
        <div className="risk-tile__label">Closest Underwater Hazard</div>
        <div className="risk-tile__value risk-tile__value--sm">
          {nearest ? nearest.name.split(' (')[0] : 'Clear'}
        </div>
        <div className="risk-tile__meta">
          {nearest && Number.isFinite(nearest.distanceKm)
            ? `${nearest.distanceKm.toFixed(2)} km (threshold ${hazardWarningKm.toFixed(1)} km · illustrative)`
            : 'No marked hazard in range'}
        </div>
      </article>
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
            {recommendation.isCritical ? 'CRITICAL CONFLICT · MOVEMENT PAUSED' : 'AUTOMATIC ROUTE ADVISORY'}
          </span>
          <h2 className="route-rec-panel__title">{recommendation.title}</h2>
          <p className="route-rec-panel__text">{recommendation.reason}</p>
          <p className="route-rec-panel__check">
            {recommendation.hasSafeAlternative ? (
              <>
                <strong>Alternative Route Available:</strong>{' '}
                {recommendation.safetyNote} (Requires fisher confirmation — not guaranteed safe.)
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

function VesselInfoGrid({ vessel, overallRisk, isOnline }) {
  const tone = RISK_TONE[overallRisk] || 'normal'

  const cards = [
    {
      id: 'vessel-name',
      label: 'Vessel Name',
      value: vessel.name,
      meta: vessel.fisherName ? `Operator: ${vessel.fisherName}` : 'Simulated fallback vessel',
      icon: 'vessel',
      tone: 'default',
    },
    {
      id: 'latitude',
      label: 'Latitude',
      value: vessel.latitude,
      meta: isOnline ? 'Simulated GPS (WGS84)' : 'Local Sim · Offline',
      icon: 'lat',
      tone: 'default',
    },
    {
      id: 'longitude',
      label: 'Longitude',
      value: vessel.longitude,
      meta: isOnline ? 'Simulated GPS (WGS84)' : 'Local Sim · Offline',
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
  weatherEvaluation,
  monitoringMode,
  isOnline,
  cachedAt,
}) {
  const level = weatherEvaluation?.riskLevel || 'NORMAL'
  const riskClass =
    level === 'CRITICAL'
      ? 'sample-tag--critical'
      : level === 'WARNING' || level === 'CAUTION'
        ? 'sample-tag--warning'
        : 'sample-tag--normal'

  return (
    <section className="panel weather-card" aria-label="Dynamic simulated weather summary">
      <div className="panel__header">
        <div>
          <h2 className="panel__title">Weather Summary</h2>
          <p className="panel__subtitle">
            {monitoringMode === 'DEMO'
              ? 'Manual demo weather scenario (simulated)'
              : 'Dynamic simulated weather progression'}
          </p>
        </div>
        <span className={`sample-tag ${riskClass}`}>
          {level} · SIMULATED
        </span>
      </div>

      <div className="weather-card__condition">
        <div className="weather-card__condition-icon">
          <CardIcon type="weather" />
        </div>
        <div>
          <div className="weather-card__condition-label">
            Weather Condition {weather.stageLabel ? `· ${weather.stageLabel}` : ''}
          </div>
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
          <div className="weather-metric__meta">Risk: {weatherEvaluation?.windRisk || 'NORMAL'}</div>
        </div>

        <div className="weather-metric">
          <div className="weather-metric__head">
            <CardIcon type="wave" />
            <span>Wave Height</span>
          </div>
          <div className="weather-metric__value">
            {Number(weather.waveHeightMeters || 0).toFixed(1)} m
          </div>
          <div className="weather-metric__meta">Risk: {weatherEvaluation?.waveRisk || 'NORMAL'}</div>
        </div>
      </div>

      <div className="weather-card__footer">
        <span>Sea State: <strong>{weather.seaState || 'Moderate'}</strong></span>
        <span>
          {monitoringMode === 'AUTOMATIC' && weather.totalStages
            ? `Stage ${(weather.stageIndex ?? 0) + 1}/${weather.totalStages}`
            : 'Demo Override'}
        </span>
      </div>

      <div className="weather-card__footer" style={{ marginTop: 6, paddingTop: 6 }}>
        <span>Updated: <strong>{formatTimestamp(weather.timestamp || cachedAt)}</strong></span>
        <span>{isOnline ? 'AUTO SIM' : 'LOCAL SIM (OFFLINE)'}</span>
      </div>
    </section>
  )
}

export default function Dashboard({
  activeView = 'dashboard',
  monitoringMode = 'AUTOMATIC',
  onModeChange,
  vessel,
  vesselPositionObj,
  weather,
  weatherEvaluation,
  cachedSnapshot,
  riskSummary,
  hazardWarningKm = 1.0,
  restrictedZones,
  polygonRisk,
  hazardWarnings = [],
  events = [],
  completedVoyages = [],
  scenarios = ['NORMAL', 'RESTRICTED_ZONE', 'HIGH_WAVE', 'SOS'],
  activeScenario = 'NORMAL',
  demoScenario = 'NORMAL',
  onDemoScenarioChange,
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
          <strong>SIMULATED MONITORING DATA:</strong> GPS coordinates, underwater hazard markers, and evolving weather values are deterministic simulated data — not real GPS, live weather feeds, or official maritime guidance.
        </span>
      </div>

      {!isOnline && (
        <div className="offline-banner" role="status">
          <strong>OFFLINE:</strong> Browser network disconnected. Local simulated monitoring continues below; last-known cached snapshot:
          {' '}
          {cachedSnapshot?.position
            ? `${formatCoordinates(cachedSnapshot.position.position)} (cached ${formatTimestamp(cachedSnapshot.position.timestamp)})`
            : 'none cached yet'}
          {cachedSnapshot?.weather?.weather
            ? ` · Weather: ${cachedSnapshot.weather.weather.condition} (cached ${formatTimestamp(cachedSnapshot.weather.timestamp)})`
            : ''}.
        </div>
      )}

      <VoyageForm
        activeVoyage={activeVoyage}
        lastSummary={lastSummary}
        onStartVoyage={onStartVoyage}
        onCompleteVoyage={onCompleteVoyage}
        onDismissSummary={onDismissSummary}
      />

      <MonitoringModeBar
        monitoringMode={monitoringMode}
        onModeChange={onModeChange}
        scenarios={scenarios}
        demoScenario={demoScenario}
        onDemoScenarioChange={onDemoScenarioChange}
        onOpenSos={() => onSelectView('sos')}
        activeVoyage={activeVoyage}
      />

      <RiskStatusStrip
        riskSummary={riskSummary}
        vessel={vessel}
        hazardWarningKm={hazardWarningKm}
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
            overallRisk={riskSummary.overallRisk}
            isOnline={isOnline}
          />

          <div className="main-grid">
            <div className="map-slot-wrap">{mapSlot}</div>

            <div className="side-stack">
              <WeatherSummaryCard
                weather={weather}
                weatherEvaluation={weatherEvaluation}
                monitoringMode={monitoringMode}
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
                riskSummary={riskSummary}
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
            overallRisk={riskSummary.overallRisk}
            isOnline={isOnline}
          />
          <div className="map-slot-wrap map-slot-wrap--expanded">{mapSlot}</div>
        </>
      )}

      {activeView === 'alerts' && (
        <>
          <VesselInfoGrid
            vessel={vessel}
            overallRisk={riskSummary.overallRisk}
            isOnline={isOnline}
          />
          <div className="alerts-layout-grid">
            <WeatherSummaryCard
              weather={weather}
              weatherEvaluation={weatherEvaluation}
              monitoringMode={monitoringMode}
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
              riskSummary={riskSummary}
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
              weatherEvaluation={weatherEvaluation}
              monitoringMode={monitoringMode}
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
