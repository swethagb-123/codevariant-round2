import React, { useState } from 'react'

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

const VESSEL_MARKER_POS = {
  NORMAL: { left: '46%', top: '54%', heading: '062°' },
  RESTRICTED_ZONE: { left: '66%', top: '38%', heading: '044°' },
  HIGH_WAVE: { left: '53%', top: '45%', heading: '078°' },
  SOS: { left: '38%', top: '41%', heading: '015°' },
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

function ScenarioControls({ scenarios, activeScenario, onScenarioChange }) {
  return (
    <section className="panel scenario-bar" aria-label="Demo scenario controls">
      <div className="scenario-bar__header">
        <div>
          <h2 className="panel__title">Demo Scenario Controls</h2>
          <p className="panel__subtitle">
            Switch between simulated maritime safety scenarios to preview dashboard states.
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

function VesselInfoGrid({ vessel, activeScenario }) {
  const tone = SCENARIO_META[activeScenario]?.tone || 'normal'

  const cards = [
    {
      id: 'vessel-name',
      label: 'Vessel Name',
      value: vessel.name,
      meta: `IMO ${vessel.imo} (Sample)`,
      icon: 'vessel',
      tone: 'default',
    },
    {
      id: 'latitude',
      label: 'Latitude',
      value: vessel.latitude,
      meta: 'Simulated WGS84',
      icon: 'lat',
      tone: 'default',
    },
    {
      id: 'longitude',
      label: 'Longitude',
      value: vessel.longitude,
      meta: 'Simulated WGS84',
      icon: 'lon',
      tone: 'default',
    },
    {
      id: 'speed',
      label: 'Speed Over Ground',
      value: vessel.speed,
      meta: `Heading ${vessel.heading} (Sample)`,
      icon: 'speed',
      tone: 'default',
    },
    {
      id: 'voyage-status',
      label: 'Voyage Status',
      value: vessel.voyageStatus,
      meta: `Corridor: ${vessel.corridor}`,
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

function WeatherSummaryCard({ weather }) {
  return (
    <section className="panel weather-card" aria-label="Simulated weather summary">
      <div className="panel__header">
        <div>
          <h2 className="panel__title">Weather Summary</h2>
          <p className="panel__subtitle">Sample marine forecast for vessel sector</p>
        </div>
        <span className="sample-tag">Simulated</span>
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
          <div className="weather-metric__value">{weather.windSpeed}</div>
          <div className="weather-metric__meta">{weather.windDirection}</div>
        </div>

        <div className="weather-metric">
          <div className="weather-metric__head">
            <CardIcon type="wave" />
            <span>Wave Height</span>
          </div>
          <div className="weather-metric__value">{weather.waveHeight}</div>
          <div className="weather-metric__meta">Sea state: {weather.seaState}</div>
        </div>
      </div>

      <div className="weather-card__footer">
        <span>Visibility: <strong>{weather.visibility}</strong></span>
        <span>Barometer: <strong>{weather.pressure}</strong></span>
      </div>
    </section>
  )
}

function MapPlaceholder({ vessel, activeScenario, expanded = false, mapSlot }) {
  const marker = VESSEL_MARKER_POS[activeScenario] || VESSEL_MARKER_POS.NORMAL
  const tone = SCENARIO_META[activeScenario]?.tone || 'normal'

  return (
    <section
      className={`panel map-panel ${expanded ? 'map-panel--expanded' : ''}`}
      aria-label="Live Voyage Map placeholder"
    >
      <div className="panel__header">
        <div>
          <h2 className="panel__title">Live Voyage Map</h2>
          <p className="panel__subtitle">
            Map module placeholder — displays simulated vessel sector until map integration is connected.
          </p>
        </div>
        <div className="map-panel__badges">
          <span className="sample-tag">Placeholder · Simulated</span>
        </div>
      </div>

      <div className="map-canvas">
        {mapSlot ? (
          mapSlot
        ) : (
          <>
            <div className="map-canvas__grid" aria-hidden="true" />

            <svg
              className="map-canvas__svg"
              viewBox="0 0 800 420"
              preserveAspectRatio="xMidYMid slice"
              aria-hidden="true"
            >
              {/* Subtle simulated depth contours */}
              <path
                d="M0 300 Q180 250 340 290 T680 250 L800 265 L800 420 L0 420 Z"
                className="map-contour"
              />
              <path
                d="M0 110 Q150 60 290 120 T620 95 L800 130 L800 0 L0 0 Z"
                className="map-contour map-contour--upper"
              />

              {/* Simulated planned route */}
              <path
                d="M110 305 C230 270, 310 250, 370 226 C460 190, 560 165, 690 132"
                className="map-route"
              />

              {/* Highlighted simulated zone for RESTRICTED_ZONE scenario */}
              <polygon
                points="485,115 620,100 660,185 520,210"
                className={`map-zone map-zone--restricted ${activeScenario === 'RESTRICTED_ZONE' ? 'map-zone--active' : ''}`}
              />

              {/* Highlighted swell overlay for HIGH_WAVE scenario */}
              <circle
                cx="424"
                cy="189"
                r="76"
                className={`map-zone map-zone--wave ${activeScenario === 'HIGH_WAVE' ? 'map-zone--active' : ''}`}
              />

              {/* Waypoints */}
              <circle cx="110" cy="305" r="5" className="map-waypoint" />
              <circle cx="690" cy="132" r="5" className="map-waypoint map-waypoint--dest" />
              <text x="92" y="328" className="map-label">WP-01</text>
              <text x="668" y="120" className="map-label">WP-04 (Sample)</text>
              <text x="515" y="156" className="map-label map-label--zone">Restricted Sector</text>
            </svg>

            <div className="map-axis map-axis--top" aria-hidden="true">
              <span>072°00&apos;E</span>
              <span>072°30&apos;E</span>
              <span>073°00&apos;E</span>
              <span>073°30&apos;E</span>
            </div>

            <div className="map-axis map-axis--left" aria-hidden="true">
              <span>19°20&apos;N</span>
              <span>19°00&apos;N</span>
              <span>18°40&apos;N</span>
            </div>

            <div
              className={`map-vessel-marker map-vessel-marker--${tone}`}
              style={{ left: marker.left, top: marker.top }}
            >
              <span className="map-vessel-marker__ring" aria-hidden="true" />
              <span className="map-vessel-marker__dot" aria-hidden="true" />
              <div className="map-vessel-marker__tooltip">
                <strong>{vessel.name}</strong>
                <span>{vessel.latitude}, {vessel.longitude}</span>
              </div>
            </div>

            <div className="map-overlay-card">
              <div className="map-overlay-card__title">Live Voyage Map</div>
              <div className="map-overlay-card__text">
                Leaflet map slot ready for teammate integration (simulated coordinates shown).
              </div>
            </div>

            <div className="map-legend" aria-label="Map legend">
              <span className="map-legend__item">
                <i className="map-legend__swatch map-legend__swatch--route" /> Planned Route
              </span>
              <span className="map-legend__item">
                <i className="map-legend__swatch map-legend__swatch--zone" /> Restricted Zone
              </span>
              <span className="map-legend__item">
                <i className={`map-legend__swatch map-legend__swatch--${tone}`} /> Simulated Vessel
              </span>
            </div>
          </>
        )}
      </div>
    </section>
  )
}

function AlertsPanel({ alerts, title = 'Recent Alerts', showFilters = false, onViewAll }) {
  const [severityFilter, setSeverityFilter] = useState('ALL')

  const filteredAlerts = showFilters && severityFilter !== 'ALL'
    ? alerts.filter((alert) => alert.severity === severityFilter)
    : alerts

  return (
    <section className="panel alerts-panel" aria-label={title}>
      <div className="panel__header">
        <div>
          <h2 className="panel__title">{title}</h2>
          <p className="panel__subtitle">Sample safety notifications based on active scenario</p>
        </div>
        {onViewAll && (
          <button type="button" className="text-btn" onClick={onViewAll}>
            View all
          </button>
        )}
      </div>

      {showFilters && (
        <div className="filter-pills" role="group" aria-label="Filter alerts by severity">
          {['ALL', 'CRITICAL', 'WARNING', 'INFO'].map((level) => (
            <button
              key={level}
              type="button"
              className={`filter-pill ${severityFilter === level ? 'filter-pill--active' : ''}`}
              onClick={() => setSeverityFilter(level)}
            >
              {level}
            </button>
          ))}
        </div>
      )}

      {filteredAlerts.length === 0 ? (
        <div className="empty-state">
          No simulated alerts match the selected filter.
        </div>
      ) : (
        <ul className="alerts-list">
          {filteredAlerts.map((alert) => (
            <li
              key={alert.id}
              className={`alert-item alert-item--${alert.severity.toLowerCase()}`}
            >
              <div className="alert-item__top">
                <span className={`severity-badge severity-badge--${alert.severity.toLowerCase()}`}>
                  {alert.severity}
                </span>
                <span className="alert-item__time">{alert.time}</span>
              </div>
              <div className="alert-item__title">{alert.title}</div>
              <p className="alert-item__message">{alert.message}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function EventHistoryPanel({ events, compact = false, onViewAll }) {
  const visibleEvents = compact ? events.slice(0, 4) : events

  return (
    <section className="panel history-panel" aria-label="Event History">
      <div className="panel__header">
        <div>
          <h2 className="panel__title">Event History</h2>
          <p className="panel__subtitle">
            Simulated audit trail including scenario switches made in this session
          </p>
        </div>
        {onViewAll && (
          <button type="button" className="text-btn" onClick={onViewAll}>
            Open full log
          </button>
        )}
      </div>

      <div className="table-wrap">
        <table className="history-table">
          <thead>
            <tr>
              <th>Time (Simulated)</th>
              <th>Scenario</th>
              <th>Event</th>
              <th>Severity</th>
            </tr>
          </thead>
          <tbody>
            {visibleEvents.map((event) => (
              <tr key={event.id}>
                <td className="mono">{event.time}</td>
                <td>
                  <span className={`scenario-tag scenario-tag--${SCENARIO_META[event.scenario]?.tone || 'normal'}`}>
                    {event.scenario}
                  </span>
                </td>
                <td>{event.description}</td>
                <td>
                  <span className={`severity-badge severity-badge--${event.severity.toLowerCase()}`}>
                    {event.severity}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function SosSimulationPanel({ vessel, activeScenario, onScenarioChange }) {
  const isSos = activeScenario === 'SOS'

  return (
    <section className={`panel sos-panel ${isSos ? 'sos-panel--active' : ''}`} aria-label="SOS simulation console">
      <div className="sos-panel__banner">
        <div>
          <span className="sample-tag sample-tag--critical">SIMULATION ONLY · NO REAL DISTRESS SIGNAL</span>
          <h2 className="sos-panel__title">
            {isSos ? 'SOS Distress Scenario Active (Simulated)' : 'SOS Distress Simulation Console'}
          </h2>
          <p className="sos-panel__text">
            Test how the monitoring interface responds to an emergency beacon without transmitting any live maritime signal.
          </p>
        </div>

        <div className="sos-panel__actions">
          {!isSos ? (
            <button
              type="button"
              className="btn btn--danger"
              onClick={() => onScenarioChange('SOS')}
            >
              Trigger Simulated SOS
            </button>
          ) : (
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => onScenarioChange('NORMAL')}
            >
              Reset to NORMAL
            </button>
          )}
        </div>
      </div>

      <div className="sos-grid">
        <div className="sos-card">
          <div className="sos-card__label">Last Simulated Coordinates</div>
          <div className="sos-card__value mono">{vessel.latitude}, {vessel.longitude}</div>
          <div className="sos-card__meta">Sample beacon fix · Not GPS live data</div>
        </div>
        <div className="sos-card">
          <div className="sos-card__label">Vessel Speed &amp; Heading</div>
          <div className="sos-card__value">{vessel.speed} · {vessel.heading}</div>
          <div className="sos-card__meta">Simulated kinematics</div>
        </div>
        <div className="sos-card">
          <div className="sos-card__label">Simulated Escalation Channel</div>
          <div className="sos-card__value">{isSos ? 'MRCC Mock Alert Queued' : 'Standby'}</div>
          <div className="sos-card__meta">Demo safety module integration point</div>
        </div>
      </div>
    </section>
  )
}

export default function Dashboard({
  activeView = 'dashboard',
  vessel,
  weather,
  alerts = [],
  events = [],
  scenarios = ['NORMAL', 'RESTRICTED_ZONE', 'HIGH_WAVE', 'SOS'],
  activeScenario = 'NORMAL',
  onScenarioChange,
  onSelectView,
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
          <strong>Simulated Demo Environment:</strong> All vessel coordinates, weather readings, alerts, and events shown below are sample data for hackathon demonstration purposes. No live maritime feed is connected.
        </span>
      </div>

      <ScenarioControls
        scenarios={scenarios}
        activeScenario={activeScenario}
        onScenarioChange={onScenarioChange}
      />

      {activeView === 'dashboard' && (
        <>
          <VesselInfoGrid vessel={vessel} activeScenario={activeScenario} />

          <div className="main-grid">
            <MapPlaceholder
              vessel={vessel}
              activeScenario={activeScenario}
              mapSlot={mapSlot}
            />

            <div className="side-stack">
              <WeatherSummaryCard weather={weather} />
              <AlertsPanel
                alerts={alerts.slice(0, 3)}
                onViewAll={() => onSelectView('alerts')}
              />
            </div>
          </div>

          <EventHistoryPanel
            events={events}
            compact
            onViewAll={() => onSelectView('history')}
          />
        </>
      )}

      {activeView === 'voyage-map' && (
        <>
          <VesselInfoGrid vessel={vessel} activeScenario={activeScenario} />
          <MapPlaceholder
            vessel={vessel}
            activeScenario={activeScenario}
            expanded
            mapSlot={mapSlot}
          />
        </>
      )}

      {activeView === 'alerts' && (
        <>
          <VesselInfoGrid vessel={vessel} activeScenario={activeScenario} />
          <AlertsPanel
            alerts={alerts}
            title="Safety Alerts Feed (Simulated)"
            showFilters
          />
        </>
      )}

      {activeView === 'sos' && (
        <>
          <SosSimulationPanel
            vessel={vessel}
            activeScenario={activeScenario}
            onScenarioChange={onScenarioChange}
          />
          <div className="main-grid">
            <MapPlaceholder
              vessel={vessel}
              activeScenario={activeScenario}
              mapSlot={mapSlot}
            />
            <div className="side-stack">
              <WeatherSummaryCard weather={weather} />
              <AlertsPanel alerts={alerts.slice(0, 3)} title="Active Scenario Alerts" />
            </div>
          </div>
        </>
      )}

      {activeView === 'history' && (
        <EventHistoryPanel events={events} />
      )}
    </main>
  )
}
