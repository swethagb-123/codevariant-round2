import React from 'react'
import VoyageForm from './VoyageForm'
import AlertPanel from './AlertPanel'
import SOSPanel from './SOSPanel'
import EventHistory from './EventHistory'
import { formatTimeShort } from '../utils/cacheManager.js'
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
}

const RISK_TONE = {
  NORMAL: 'normal',
  CAUTION: 'caution',
  WARNING: 'warning',
  CRITICAL: 'critical',
}

function CardIcon({ type }) {
  switch (type) {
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

function ConnectionFreshnessPanel({
  isOnline,
  cachedSnapshot,
  lastSyncAt,
  weather,
  weatherEvaluation,
  vessel,
}) {
  const cachedVessel = cachedSnapshot?.vessel
  const cachedWeather = cachedSnapshot?.weather
  const cachedSafety = cachedSnapshot?.safety

  const freshnessBadge = isOnline ? 'FRESH SIMULATED DATA' : 'CACHED / LAST KNOWN DATA'
  const freshnessClass = isOnline ? 'sample-tag--normal' : 'sample-tag--warning'

  return (
    <section
      className={`panel freshness-panel ${isOnline ? 'freshness-panel--online' : 'freshness-panel--offline'}`}
      aria-label="Connection status and data freshness"
    >
      <div className="panel__header">
        <div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            <span className={`sample-tag ${isOnline ? 'sample-tag--normal' : 'sample-tag--critical'}`}>
              CONNECTION STATUS: {isOnline ? 'ONLINE' : 'OFFLINE'}
            </span>
            <span className={`sample-tag ${freshnessClass}`}>
              {freshnessBadge}
            </span>
          </div>
          <h2 className="panel__title" style={{ marginTop: 6 }}>
            Connection Status &amp; Data Freshness
          </h2>
          <p className="panel__subtitle">
            {isOnline
              ? 'Browser network connected (local connectivity check only — not verified remote server reachability).'
              : 'Browser network offline — preserving last successfully cached vessel, weather, and safety snapshots.'}
          </p>
        </div>
        <div className="freshness-panel__sync">
          <span className="freshness-panel__sync-label">Last Successful Update</span>
          <strong className="freshness-panel__sync-time">
            {formatTimeShort(cachedSnapshot?.lastSyncAt || lastSyncAt)}
          </strong>
        </div>
      </div>

      {!isOnline && (
        <div className="offline-banner" role="status" style={{ marginBottom: 12 }}>
          <strong>CONNECTION LOST</strong> — Showing last-known vessel and weather information.
          {' '}Last successful update: <strong>{formatTimeShort(cachedSnapshot?.lastSyncAt || lastSyncAt)}</strong>.
          {' '}Cached values may be outdated.
        </div>
      )}

      <div className="freshness-grid">
        <div className="freshness-card">
          <div className="freshness-card__title">Last Known GPS Position</div>
          <div className="freshness-card__value mono">
            {cachedVessel && Number.isFinite(cachedVessel.latitude)
              ? `${cachedVessel.latitude.toFixed(4)}, ${cachedVessel.longitude.toFixed(4)}`
              : `${vessel.latitude}, ${vessel.longitude}`}
          </div>
          <div className="freshness-card__meta">
            Last GPS update: <strong>{formatTimeShort(cachedVessel?.updatedAt || lastSyncAt)}</strong>
          </div>
          <div className="freshness-card__source">
            Source: {isOnline ? 'Simulated GPS' : (cachedVessel?.source || 'Cached simulated GPS')}
          </div>
        </div>

        <div className="freshness-card">
          <div className="freshness-card__title">Last Known Weather</div>
          <div className="freshness-card__value">
            {cachedWeather?.condition || weather.condition}
          </div>
          <div className="freshness-card__meta">
            Wave: <strong>{Number(cachedWeather?.waveHeightMeters ?? weather.waveHeightMeters ?? 0).toFixed(1)} m</strong>
            {' · '}
            Wind: <strong>{cachedWeather?.windSpeedKmh ?? weather.windSpeedKmh} km/h</strong>
          </div>
          <div className="freshness-card__meta">
            Last weather update: <strong>{formatTimeShort(cachedWeather?.updatedAt || weather.timestamp)}</strong>
          </div>
          <div className="freshness-card__source">
            Source: {isOnline ? 'Simulated weather' : (cachedWeather?.source || 'Cached simulated weather')}
          </div>
        </div>

        <div className="freshness-card">
          <div className="freshness-card__title">Cached Safety Status</div>
          <div className="freshness-card__value">
            {cachedSafety?.overallRiskLevel || weatherEvaluation?.riskLevel || 'NORMAL'}
          </div>
          <div className="freshness-card__meta">
            GPS: <strong>{cachedSafety?.gpsRiskLevel || 'NORMAL'}</strong>
            {' · '}
            Weather: <strong>{cachedSafety?.weatherRiskLevel || weatherEvaluation?.riskLevel || 'NORMAL'}</strong>
          </div>
          <div className="freshness-card__meta">
            Zone: <strong>{cachedSafety?.restrictedZoneStatus || 'NORMAL'}</strong>
          </div>
          <div className="freshness-card__source">
            Cached: {formatTimeShort(cachedSafety?.cachedAt || cachedSnapshot?.cachedAt)}
          </div>
        </div>
      </div>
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
    <section className="panel weather-card" aria-label="Simulated weather summary">
      <div className="panel__header">
        <div>
          <h2 className="panel__title">Weather Summary</h2>
          <p className="panel__subtitle">
            {monitoringMode === 'DEMO'
              ? 'Manual demo weather override (simulated)'
              : 'Automatic simulated weather progression'}
          </p>
        </div>
        <span className={`sample-tag ${riskClass}`}>
          {level}
        </span>
      </div>

      <div className="weather-card__condition">
        <div className="weather-card__condition-icon">
          <CardIcon type="weather" />
        </div>
        <div>
          <div className="weather-card__condition-label">
            SIMULATED WEATHER – DEMONSTRATION DATA
          </div>
          <div className="weather-card__condition-value">
            {weather.condition}
            {weather.stageLabel && weather.stageLabel !== weather.condition ? ` · ${weather.stageLabel}` : ''}
          </div>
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
        <span>Sea State: <strong>{weather.seaState || 'Rough'}</strong></span>
        <span>
          {monitoringMode === 'AUTOMATIC' && weather.totalStages
            ? `Stage ${(weather.stageIndex ?? 0) + 1}/${weather.totalStages}`
            : 'Demo Mode'}
        </span>
      </div>

      <div className="weather-card__footer" style={{ marginTop: 6, paddingTop: 6 }}>
        <span>Last Updated: <strong>{formatTimestamp(weather.timestamp || cachedAt)}</strong></span>
        <span>{isOnline ? 'AUTO SIM' : 'CACHED / LOCAL'}</span>
      </div>
    </section>
  )
}

function MapModeControls({
  monitoringMode,
  onModeChange,
  mapDemoScenarios,
  demoScenario,
  onDemoScenarioChange,
}) {
  const isDemo = monitoringMode === 'DEMO'

  return (
    <section
      className={`panel mode-bar ${isDemo ? 'mode-bar--demo' : 'mode-bar--auto'}`}
      aria-label="Map monitoring mode and route test controls"
    >
      <div className="mode-bar__top">
        <div>
          <span className={`sample-tag ${isDemo ? 'sample-tag--warning' : 'sample-tag--normal'}`}>
            {isDemo ? 'DEMO / TEST MODE' : 'AUTOMATIC GPS MONITORING'}
          </span>
          <p className="panel__subtitle" style={{ marginTop: 4 }}>
            {isDemo
              ? 'Select a map test scenario below, or return to Automatic Monitoring. For SOS, open the SOS sidebar tab.'
              : 'Map tracks active route continuously. Switch to Demo / Test Mode to preview restricted-zone or high-wave routes.'}
          </p>
        </div>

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
      </div>

      {isDemo && (
        <div className="scenario-bar__buttons scenario-bar__buttons--three" role="group" aria-label="Select map demo scenario" style={{ marginTop: 12 }}>
          {mapDemoScenarios.map((key) => {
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
    <section className="risk-strip" aria-label="Risk assessment indicators">
      <article className={`risk-tile risk-tile--${RISK_TONE[riskSummary.gpsRisk] || 'normal'}`}>
        <div className="risk-tile__label">GPS / Geofence Risk</div>
        <div className="risk-tile__value">{riskSummary.gpsRisk}</div>
        <div className="risk-tile__meta">Zone boundary: {vessel.distanceToZoneKm}</div>
      </article>

      <article className={`risk-tile risk-tile--${RISK_TONE[riskSummary.weatherRisk] || 'normal'}`}>
        <div className="risk-tile__label">Weather Risk</div>
        <div className="risk-tile__value">{riskSummary.weatherRisk}</div>
        <div className="risk-tile__meta">Wave &amp; wind thresholds</div>
      </article>

      <article className={`risk-tile risk-tile--${RISK_TONE[riskSummary.overallRisk] || 'normal'}`}>
        <div className="risk-tile__label">Overall Vessel Risk</div>
        <div className="risk-tile__value">{riskSummary.overallRisk}</div>
        <div className="risk-tile__meta">
          {riskSummary.sosActive ? 'Manual SOS active (simulated)' : 'Highest applicable risk'}
        </div>
      </article>

      <article className={`risk-tile risk-tile--${hasHazardWarning ? 'caution' : 'normal'}`}>
        <div className="risk-tile__label">Closest Underwater Hazard</div>
        <div className="risk-tile__value risk-tile__value--sm">
          {nearest ? nearest.name.split(' (')[0] : 'Clear'}
        </div>
        <div className="risk-tile__meta">
          {nearest && Number.isFinite(nearest.distanceKm)
            ? `${nearest.distanceKm.toFixed(2)} km (illustrative)`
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
      aria-label="Dynamic alternative route recommendation"
    >
      <div className="route-rec-panel__body">
        <div>
          <span className={`sample-tag ${recommendation.isCritical ? 'sample-tag--critical' : 'sample-tag--warning'}`}>
            {recommendation.isCritical ? 'CRITICAL CONFLICT · MOVEMENT PAUSED' : 'DYNAMIC ROUTE ADVISORY'}
          </span>
          <h2 className="route-rec-panel__title">{recommendation.title}</h2>
          <p className="route-rec-panel__text">{recommendation.reason}</p>
          <p className="route-rec-panel__check">
            {recommendation.hasSafeAlternative ? (
              <>
                <strong>Alternative Route Available (From Current Vessel Position):</strong>{' '}
                {recommendation.safetyNote}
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
  mapDemoScenarios = ['NORMAL', 'RESTRICTED_ZONE', 'HIGH_WAVE'],
  activeScenario = 'NORMAL',
  demoScenario = 'NORMAL',
  onDemoScenarioChange,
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
      {/* PAGE 1: DASHBOARD — Strictly Connection Status/Freshness, Voyage Form, Weather Summary */}
      {activeView === 'dashboard' && (
        <>
          <ConnectionFreshnessPanel
            isOnline={isOnline}
            cachedSnapshot={cachedSnapshot}
            lastSyncAt={lastSyncAt}
            weather={weather}
            weatherEvaluation={weatherEvaluation}
            vessel={vessel}
          />

          <VoyageForm
            activeVoyage={activeVoyage}
            lastSummary={lastSummary}
            onStartVoyage={onStartVoyage}
            onCompleteVoyage={onCompleteVoyage}
            onDismissSummary={onDismissSummary}
          />

          <WeatherSummaryCard
            weather={weather}
            weatherEvaluation={weatherEvaluation}
            monitoringMode={monitoringMode}
            isOnline={isOnline}
            cachedAt={lastSyncAt}
          />
        </>
      )}

      {/* PAGE 2: VOYAGE MAP — Strictly Interactive Map, Route Recommendations, and Map Mode Controls */}
      {activeView === 'voyage-map' && (
        <>
          <MapModeControls
            monitoringMode={monitoringMode}
            onModeChange={onModeChange}
            mapDemoScenarios={mapDemoScenarios}
            demoScenario={demoScenario}
            onDemoScenarioChange={onDemoScenarioChange}
          />

          <AlternativeRouteBanner
            recommendation={routeRecommendation}
            onAcceptAlternative={onAcceptAlternative}
            onContinueMonitoring={onContinueMonitoring}
          />

          <div className="map-slot-wrap map-slot-wrap--expanded">{mapSlot}</div>
        </>
      )}

      {/* PAGE 3: ALERTS — Strictly Weather Summary and Risk Alerts & Safety Monitor */}
      {activeView === 'alerts' && (
        <>
          <RiskStatusStrip
            riskSummary={riskSummary}
            vessel={vessel}
            hazardWarningKm={hazardWarningKm}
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
        </>
      )}

      {/* PAGE 4: SOS — Strictly Emergency SOS Control Box */}
      {activeView === 'sos' && (
        <div className="sos-solo-wrap">
          <SOSPanel
            vesselPosition={vesselPositionObj}
            onEvent={onEvent}
            scenario={activeScenario}
            activeVoyage={activeVoyage}
            voyageStatus={vessel.voyageStatus}
            onSosStateChange={onSosStateChange}
          />
        </div>
      )}

      {/* PAGE 5: EVENT HISTORY — Strictly Chronological Event Log & Completed Voyages */}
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
