import { useState } from 'react'
import Sidebar from './components/Sidebar'
import Topbar from './components/Topbar'
import Dashboard from './components/Dashboard'
import './App.css'

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'voyage-map', label: 'Voyage Map' },
  { id: 'alerts', label: 'Alerts' },
  { id: 'sos', label: 'SOS' },
  { id: 'history', label: 'Event History' },
]

const SCENARIOS = ['NORMAL', 'RESTRICTED_ZONE', 'HIGH_WAVE', 'SOS']

const SCENARIO_DATA = {
  NORMAL: {
    lastUpdated: '13:30 UTC (Sample)',
    vessel: {
      name: 'MV Ocean Sentinel',
      imo: '9842107',
      latitude: '18.9220° N',
      longitude: '72.8347° E',
      speed: '14.2 kn',
      heading: '062°',
      voyageStatus: 'On Course',
      corridor: 'Arabian Sea Lane A',
    },
    weather: {
      condition: 'Partly Cloudy · Calm',
      windSpeed: '11 knots',
      windDirection: 'WSW (245°)',
      waveHeight: '1.1 m',
      seaState: 'Slight (2)',
      visibility: '10 nm',
      pressure: '1014 hPa',
    },
    alerts: [
      {
        id: 'n-1',
        severity: 'INFO',
        time: '13:22 UTC',
        title: 'Routine Checkpoint Cleared',
        message: 'Sample telemetry indicates vessel passed WP-02 within the planned corridor.',
      },
      {
        id: 'n-2',
        severity: 'INFO',
        time: '12:55 UTC',
        title: 'Weather Advisory Nominal',
        message: 'Simulated sea conditions remain favorable with light swell across sector B.',
      },
      {
        id: 'n-3',
        severity: 'INFO',
        time: '12:10 UTC',
        title: 'AIS Mock Heartbeat Verified',
        message: 'Demo feed interval operating normally at 30-second simulated updates.',
      },
    ],
  },
  RESTRICTED_ZONE: {
    lastUpdated: '13:34 UTC (Sample)',
    vessel: {
      name: 'MV Ocean Sentinel',
      imo: '9842107',
      latitude: '19.0485° N',
      longitude: '73.0124° E',
      speed: '10.6 kn',
      heading: '044°',
      voyageStatus: 'Zone Warning',
      corridor: 'Restricted Buffer East',
    },
    weather: {
      condition: 'Hazy · Moderate Breeze',
      windSpeed: '16 knots',
      windDirection: 'SW (228°)',
      waveHeight: '1.8 m',
      seaState: 'Moderate (3)',
      visibility: '6 nm',
      pressure: '1011 hPa',
    },
    alerts: [
      {
        id: 'rz-1',
        severity: 'WARNING',
        time: '13:34 UTC',
        title: 'Restricted Zone Proximity Breach',
        message: 'Simulated vessel track crossed the eastern geofence perimeter. Course correction advised.',
      },
      {
        id: 'rz-2',
        severity: 'WARNING',
        time: '13:31 UTC',
        title: 'Speed Reduction Observed',
        message: 'Sample speed reduced from 14.2 kn to 10.6 kn approaching exclusion boundary.',
      },
      {
        id: 'rz-3',
        severity: 'INFO',
        time: '13:18 UTC',
        title: 'Geofence Module Armed',
        message: 'Demo monitoring rule active for coastal restricted sector Alpha-3.',
      },
    ],
  },
  HIGH_WAVE: {
    lastUpdated: '13:38 UTC (Sample)',
    vessel: {
      name: 'MV Ocean Sentinel',
      imo: '9842107',
      latitude: '18.9762° N',
      longitude: '72.9188° E',
      speed: '8.4 kn',
      heading: '078°',
      voyageStatus: 'Weather Caution',
      corridor: 'Offshore Swell Corridor',
    },
    weather: {
      condition: 'Heavy Squalls · High Swell',
      windSpeed: '34 knots',
      windDirection: 'SW (235°)',
      waveHeight: '4.6 m',
      seaState: 'Very Rough (6)',
      visibility: '2.5 nm',
      pressure: '998 hPa',
    },
    alerts: [
      {
        id: 'hw-1',
        severity: 'WARNING',
        time: '13:38 UTC',
        title: 'High Wave Threshold Exceeded',
        message: 'Simulated significant wave height reached 4.6 m, above the 3.5 m caution threshold.',
      },
      {
        id: 'hw-2',
        severity: 'WARNING',
        time: '13:35 UTC',
        title: 'Strong Gale Gust Warning',
        message: 'Sample wind speed sustained at 34 knots with reduced surface visibility.',
      },
      {
        id: 'hw-3',
        severity: 'INFO',
        time: '13:29 UTC',
        title: 'Steer-Slow Advisory Logged',
        message: 'Simulated crew throttle lowered to 8.4 kn to stabilize pitch and roll.',
      },
    ],
  },
  SOS: {
    lastUpdated: '13:41 UTC (Sample)',
    vessel: {
      name: 'MV Ocean Sentinel',
      imo: '9842107',
      latitude: '19.0124° N',
      longitude: '72.7416° E',
      speed: '2.1 kn',
      heading: '015°',
      voyageStatus: 'SOS Distress',
      corridor: 'Emergency Hold Sector',
    },
    weather: {
      condition: 'Stormy · Poor Visibility',
      windSpeed: '38 knots',
      windDirection: 'WSW (250°)',
      waveHeight: '5.1 m',
      seaState: 'High (6)',
      visibility: '1.2 nm',
      pressure: '994 hPa',
    },
    alerts: [
      {
        id: 'sos-1',
        severity: 'CRITICAL',
        time: '13:41 UTC',
        title: 'Simulated SOS Distress Triggered',
        message: 'Demo emergency flag activated for MV Ocean Sentinel. No live distress signal transmitted.',
      },
      {
        id: 'sos-2',
        severity: 'CRITICAL',
        time: '13:40 UTC',
        title: 'Sudden Deceleration Detected',
        message: 'Sample vessel speed dropped sharply to 2.1 kn inside stormy sea sector.',
      },
      {
        id: 'sos-3',
        severity: 'WARNING',
        time: '13:37 UTC',
        title: 'Nearest Support Vessel Identified',
        message: 'Simulated standby ship MV Harbor Watch logged 14.8 nm southeast (demo record).',
      },
    ],
  },
}

const INITIAL_EVENTS = [
  {
    id: 'evt-init-1',
    time: '13:30 UTC',
    scenario: 'NORMAL',
    description: 'Initialized dashboard with simulated baseline telemetry for MV Ocean Sentinel.',
    severity: 'INFO',
  },
  {
    id: 'evt-init-2',
    time: '13:22 UTC',
    scenario: 'NORMAL',
    description: 'Sample route checkpoint WP-02 marked complete.',
    severity: 'INFO',
  },
  {
    id: 'evt-init-3',
    time: '12:55 UTC',
    scenario: 'NORMAL',
    description: 'Simulated marine forecast loaded (11 knots wind, 1.1 m waves).',
    severity: 'INFO',
  },
  {
    id: 'evt-init-4',
    time: '12:10 UTC',
    scenario: 'NORMAL',
    description: 'Mock voyage monitoring session started.',
    severity: 'INFO',
  },
]

const SCENARIO_SEVERITY = {
  NORMAL: 'INFO',
  RESTRICTED_ZONE: 'WARNING',
  HIGH_WAVE: 'WARNING',
  SOS: 'CRITICAL',
}

function App() {
  const [activeView, setActiveView] = useState('dashboard')
  const [activeScenario, setActiveScenario] = useState('NORMAL')
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [events, setEvents] = useState(INITIAL_EVENTS)

  const currentData = SCENARIO_DATA[activeScenario] || SCENARIO_DATA.NORMAL
  const activeNavItem = NAV_ITEMS.find((item) => item.id === activeView) || NAV_ITEMS[0]
  const activeAlertCount = currentData.alerts.filter(
    (alert) => alert.severity === 'WARNING' || alert.severity === 'CRITICAL',
  ).length

  const handleScenarioChange = (nextScenario) => {
    if (!SCENARIO_DATA[nextScenario] || nextScenario === activeScenario) return

    setActiveScenario(nextScenario)

    const nowLabel = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })

    setEvents((prev) => [
      {
        id: `evt-${Date.now()}`,
        time: `${nowLabel} (Demo)`,
        scenario: nextScenario,
        description: `Switched demo simulation scenario to ${nextScenario} (${SCENARIO_DATA[nextScenario].vessel.voyageStatus}).`,
        severity: SCENARIO_SEVERITY[nextScenario] || 'INFO',
      },
      ...prev,
    ])
  }

  return (
    <div className={`app-shell ${activeScenario === 'SOS' ? 'app-shell--sos' : ''}`}>
      <Sidebar
        navItems={NAV_ITEMS}
        activeView={activeView}
        onSelectView={setActiveView}
        activeScenario={activeScenario}
        alertCount={activeAlertCount}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      <div className="app-main">
        <Topbar
          title="Maritime Safety & Voyage Monitoring Platform"
          activeViewLabel={activeNavItem.label}
          vesselName={currentData.vessel.name}
          vesselStatus={currentData.vessel.voyageStatus}
          activeScenario={activeScenario}
          lastUpdatedLabel={currentData.lastUpdated}
          onMenuToggle={() => setSidebarOpen(true)}
        />

        <Dashboard
          activeView={activeView}
          vessel={currentData.vessel}
          weather={currentData.weather}
          alerts={currentData.alerts}
          events={events}
          scenarios={SCENARIOS}
          activeScenario={activeScenario}
          onScenarioChange={handleScenarioChange}
          onSelectView={setActiveView}
        />
      </div>
    </div>
  )
}

export default App
