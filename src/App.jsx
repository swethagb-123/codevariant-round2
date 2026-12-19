import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Sidebar from './components/Sidebar'
import Topbar from './components/Topbar'
import Dashboard from './components/Dashboard'
import VoyageMap from './components/VoyageMap'
import {
  ALL_UNDERWATER_HAZARDS,
  ALTERNATIVE_SAFE_ROUTE,
  RESTRICTED_ZONE,
  SCENARIOS,
  SIMULATED_VESSEL,
  buildAlternativeDetourFromPosition,
  buildSimulatedRoute,
  getLocationById,
} from './data/mapData.js'
import { getSimulatedWeatherForScenario } from './data/weatherData.js'
import {
  EVENT_TYPES,
  RISK_LEVELS,
  STORAGE_KEYS,
  checkRouteSafety,
  createVoyageEvent,
  formatCoordinates,
  loadActiveVoyage,
  loadCompletedVoyages,
  loadLastKnownPosition,
  loadLastWeather,
  loadStoredEvents,
  mergeUniqueEvent,
  polygonToZoneSummary,
  saveActiveVoyage,
  saveCompletedVoyages,
  saveLastKnownPosition,
  saveLastWeather,
  saveStoredEvents,
} from './utils/riskEngine.js'
import './App.css'

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'voyage-map', label: 'Voyage Map' },
  { id: 'alerts', label: 'Alerts' },
  { id: 'sos', label: 'SOS' },
  { id: 'history', label: 'Event History' },
]

const SCENARIO_LIST = [
  SCENARIOS.NORMAL,
  SCENARIOS.RESTRICTED_ZONE,
  SCENARIOS.HIGH_WAVE,
  SCENARIOS.SOS,
]

function formatLatLng(value, isLat) {
  if (!Number.isFinite(value)) return '--'
  const dir = isLat ? (value >= 0 ? 'N' : 'S') : value >= 0 ? 'E' : 'W'
  return `${Math.abs(value).toFixed(4)}° ${dir}`
}

function getInitialOnline() {
  if (typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean') {
    return navigator.onLine
  }
  return true
}

function loadSavedSosActive() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false
    const raw = window.localStorage.getItem(STORAGE_KEYS.SOS_STATE)
    if (!raw) return false
    const parsed = JSON.parse(raw)
    return Boolean(parsed?.active)
  } catch {
    return false
  }
}

function App() {
  const [activeView, setActiveView] = useState('dashboard')
  const [sidebarOpen, setSidebarOpen] = useState(false)

  // Shared online/offline status & cached timestamps
  const [isOnline, setIsOnline] = useState(getInitialOnline)
  const [lastSyncAt, setLastSyncAt] = useState(() => {
    const cachedPos = loadLastKnownPosition()
    const cachedW = loadLastWeather()
    return cachedPos?.timestamp || cachedW?.timestamp || new Date().toISOString()
  })

  // Shared voyage lifecycle state
  const [activeVoyage, setActiveVoyage] = useState(() => loadActiveVoyage())
  const [completedVoyages, setCompletedVoyages] = useState(() => loadCompletedVoyages())
  const [lastSummary, setLastSummary] = useState(null)

  // Shared scenario, weather, SOS & route state
  const [sosActive, setSosActive] = useState(() => loadSavedSosActive())
  const [activeScenario, setActiveScenario] = useState(() =>
    loadSavedSosActive() ? SCENARIOS.SOS : SCENARIOS.NORMAL,
  )
  const [weatherScenario, setWeatherScenario] = useState('NORMAL')
  const [routeRecommendation, setRouteRecommendation] = useState(null)
  const [suggestedAlternative, setSuggestedAlternative] = useState(null)
  const [conflictPaused, setConflictPaused] = useState(false)
  const [continuedMonitoring, setContinuedMonitoring] = useState(false)

  // Shared event history (persisted in LocalStorage with deduplication)
  const [events, setEvents] = useState(() => {
    const loaded = loadStoredEvents()
    if (loaded.length > 0) return loaded
    return [
      createVoyageEvent({
        id: 'init-session-1',
        type: EVENT_TYPES.VOYAGE_STARTED,
        message: 'Monitoring dashboard initialized in simulated demo mode. Start a new voyage or test any scenario.',
        severity: RISK_LEVELS.NORMAL,
      }),
    ]
  })

  // Shared vessel telemetry updated by VoyageMap (or cached position)
  const [telemetry, setTelemetry] = useState(() => {
    const cached = loadLastKnownPosition()
    return {
      latitude: cached?.position?.lat ?? 9.892,
      longitude: cached?.position?.lng ?? 75.886,
      speedKnots: 0,
      heading: 0,
      distanceTravelledKm: 0,
      risk: {
        status: 'NORMAL',
        code: 'NORMAL',
        message: 'Simulated monitoring ready.',
        isInsideZone: false,
        isNearZone: false,
      },
      hazardWarnings: [],
      timestamp: cached?.timestamp || new Date().toISOString(),
    }
  })

  // Voyage metrics refs for summary & deduplication (avoid spamming event log per GPS tick)
  const warningKeysRef = useRef(new Set())
  const voyageWarningCountRef = useRef(0)
  const voyageSosTriggeredRef = useRef(false)
  const activeVoyageRef = useRef(activeVoyage)
  const activeScenarioRef = useRef(activeScenario)

  useEffect(() => {
    activeVoyageRef.current = activeVoyage
  }, [activeVoyage])

  useEffect(() => {
    activeScenarioRef.current = activeScenario
  }, [activeScenario])

  // Persist shared state to LocalStorage
  useEffect(() => {
    saveStoredEvents(events)
  }, [events])

  useEffect(() => {
    saveActiveVoyage(activeVoyage)
  }, [activeVoyage])

  useEffect(() => {
    saveCompletedVoyages(completedVoyages)
  }, [completedVoyages])

  // Track browser connectivity (ONLINE / OFFLINE)
  useEffect(() => {
    if (typeof window === 'undefined') return undefined

    const handleOnline = () => {
      setIsOnline(true)
      setLastSyncAt(new Date().toISOString())
    }
    const handleOffline = () => {
      setIsOnline(false)
    }

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [])

  // Standardized event recorder with deduplication window
  const appendEvent = useCallback((evt) => {
    if (!evt) return
    setEvents((prev) => mergeUniqueEvent(prev, evt, 60000))
    if (evt.severity === RISK_LEVELS.WARNING || evt.severity === RISK_LEVELS.DANGER) {
      voyageWarningCountRef.current += 1
    }
  }, [])

  // Authoritative restricted zone adapter so AlertPanel evaluates the exact same Kochi zone as VoyageMap
  const sharedRestrictedZones = useMemo(
    () => [polygonToZoneSummary(RESTRICTED_ZONE)],
    [],
  )

  // Shared simulated weather (uses cached copy when offline)
  const currentWeather = useMemo(() => {
    if (!isOnline) {
      const cached = loadLastWeather()
      if (cached?.weather) return cached.weather
    }
    return getSimulatedWeatherForScenario(weatherScenario, {
      useCurrentTimestamp: false,
    })
  }, [weatherScenario, isOnline])

  // Cache weather whenever online
  useEffect(() => {
    if (!isOnline || !currentWeather) return
    saveLastWeather(currentWeather, new Date().toISOString())
  }, [isOnline, currentWeather])

  // Evaluate alternative route safety whenever we need to suggest a detour
  const prepareAlternativeRecommendation = useCallback((position, isCritical, title, reason) => {
    const baseCheck = checkRouteSafety(
      ALTERNATIVE_SAFE_ROUTE.coordinates,
      RESTRICTED_ZONE.coordinates,
      ALL_UNDERWATER_HAZARDS,
      0.5,
    )

    let candidateRoute = null
    let check = baseCheck

    if (baseCheck.isSafe) {
      if (isCritical) {
        // Vessel is already inside the restricted polygon; route onto the verified safe corridor.
        candidateRoute = [...ALTERNATIVE_SAFE_ROUTE.coordinates]
        check = {
          ...baseCheck,
          reason:
            'Exit the restricted zone immediately onto the alternative safe route (illustrative detour avoids the restricted zone and marked hazards).',
        }
      } else {
        const connectedDetour = buildAlternativeDetourFromPosition(
          position,
          ALTERNATIVE_SAFE_ROUTE.coordinates,
        )
        const detourCheck = checkRouteSafety(
          connectedDetour,
          RESTRICTED_ZONE.coordinates,
          ALL_UNDERWATER_HAZARDS,
          0.5,
        )
        candidateRoute = detourCheck.isSafe
          ? connectedDetour
          : [...ALTERNATIVE_SAFE_ROUTE.coordinates]
        check = detourCheck.isSafe ? detourCheck : baseCheck
      }
    }

    setSuggestedAlternative(check.isSafe ? candidateRoute : null)
    setRouteRecommendation({
      isCritical,
      title,
      reason,
      hasSafeAlternative: check.isSafe,
      candidateRoute: check.isSafe ? candidateRoute : null,
      safetyNote: check.reason,
    })

    const key = `alt-suggested-${isCritical ? 'crit' : 'warn'}`
    if (!warningKeysRef.current.has(key)) {
      warningKeysRef.current.add(key)
      appendEvent(
        createVoyageEvent({
          type: EVENT_TYPES.ALTERNATIVE_ROUTE_SUGGESTED,
          message: check.isSafe
            ? `Suggested simulated alternative route avoiding restricted zone and marked hazards. Awaiting fisher confirmation.`
            : `No verified safe alternative route available: ${check.reason}`,
          severity: isCritical ? RISK_LEVELS.DANGER : RISK_LEVELS.WARNING,
          vesselName: activeVoyageRef.current?.vesselName || SIMULATED_VESSEL.name,
          coordinates: formatCoordinates({ lat: position[0], lng: position[1] }),
          scenario: activeScenarioRef.current,
        }),
      )
    }
  }, [appendEvent])

  // Handle continuous simulated GPS updates from VoyageMap
  const handlePositionUpdate = useCallback((payload) => {
    const nowIso = payload.timestamp || new Date().toISOString()
    setTelemetry(payload)

    if (isOnline) {
      saveLastKnownPosition({ lat: payload.latitude, lng: payload.longitude }, nowIso)
      setLastSyncAt(nowIso)
    }

    const vName = activeVoyageRef.current?.vesselName || SIMULATED_VESSEL.name
    const coordStr = formatCoordinates({ lat: payload.latitude, lng: payload.longitude })

    // Stage 3: Entering restricted zone
    if (payload.risk?.isInsideZone) {
      const enterKey = `rz-entered-${activeVoyageRef.current?.id || activeScenarioRef.current}`
      if (!warningKeysRef.current.has(enterKey)) {
        warningKeysRef.current.add(enterKey)
        appendEvent(
          createVoyageEvent({
            type: EVENT_TYPES.RESTRICTED_ZONE_ENTERED,
            message: `CRITICAL: ${vName} entered ${RESTRICTED_ZONE.name}. Route paused awaiting fisher confirmation.`,
            severity: RISK_LEVELS.DANGER,
            vesselName: vName,
            coordinates: coordStr,
            scenario: activeScenarioRef.current,
          }),
        )
      }
      if (!continuedMonitoring && activeVoyageRef.current?.routeMode !== 'ALTERNATIVE') {
        setConflictPaused(true)
        prepareAlternativeRecommendation(
          payload.position,
          true,
          'Restricted Zone Entry Detected',
          `${vName} has entered ${RESTRICTED_ZONE.name}. Simulated route progression is paused until you confirm a route action.`,
        )
      }
    } else if (payload.risk?.isNearZone) {
      // Stage 2: Approaching restricted zone
      const proxKey = `rz-prox-${activeVoyageRef.current?.id || activeScenarioRef.current}`
      if (!warningKeysRef.current.has(proxKey)) {
        warningKeysRef.current.add(proxKey)
        appendEvent(
          createVoyageEvent({
            type: EVENT_TYPES.PROXIMITY_WARNING,
            message: `WARNING: ${vName} approaching restricted zone (${payload.distanceToRestrictedZoneKm ?? 'N/A'} km from boundary).`,
            severity: RISK_LEVELS.WARNING,
            vesselName: vName,
            coordinates: coordStr,
            scenario: activeScenarioRef.current,
          }),
        )
      }
      if (!continuedMonitoring && activeVoyageRef.current?.routeMode !== 'ALTERNATIVE') {
        prepareAlternativeRecommendation(
          payload.position,
          false,
          'Approaching Restricted Maritime Zone',
          `${vName} is ${payload.distanceToRestrictedZoneKm ?? 'N/A'} km from ${RESTRICTED_ZONE.name}. Consider switching to the illustrative alternative route.`,
        )
      }
    }

    // Underwater hazard warnings
    if (Array.isArray(payload.hazardWarnings) && payload.hazardWarnings.length > 0) {
      for (const haz of payload.hazardWarnings) {
        const hazKey = `haz-${haz.id}-${activeVoyageRef.current?.id || activeScenarioRef.current}`
        if (!warningKeysRef.current.has(hazKey)) {
          warningKeysRef.current.add(hazKey)
          appendEvent(
            createVoyageEvent({
              type: EVENT_TYPES.UNDERWATER_HAZARD_WARNING,
              message: haz.message,
              severity: RISK_LEVELS.WARNING,
              vesselName: vName,
              coordinates: coordStr,
              scenario: activeScenarioRef.current,
            }),
          )
        }
      }
    }
  }, [appendEvent, continuedMonitoring, isOnline, prepareAlternativeRecommendation])

  // Start a new voyage (validates no duplicate active voyage)
  const handleStartVoyage = useCallback(({
    vesselName,
    fisherName,
    originId,
    destinationId,
    plannedDeparture,
  }) => {
    if (activeVoyage) return

    const origin = getLocationById(originId)
    const destination = getLocationById(destinationId)
    const startedAt = new Date().toISOString()
    const plannedRoute = buildSimulatedRoute(originId, destinationId, activeScenario)

    const nextVoyage = {
      id: `voyage-${Date.now()}`,
      vesselName,
      fisherName,
      originId,
      originName: origin.name,
      originCoordinates: origin.coordinates,
      destinationId,
      destinationName: destination.name,
      destinationCoordinates: destination.coordinates,
      plannedDeparture,
      startedAt,
      status: 'ACTIVE',
      routeMode: 'PLANNED',
      routeCoordinates: plannedRoute,
      routeChanges: 0,
    }

    warningKeysRef.current.clear()
    voyageWarningCountRef.current = 0
    voyageSosTriggeredRef.current = activeScenario === SCENARIOS.SOS || sosActive
    setContinuedMonitoring(false)
    setConflictPaused(false)
    setRouteRecommendation(null)
    setSuggestedAlternative(null)
    setLastSummary(null)
    setActiveVoyage(nextVoyage)

    // Initialize shared vessel position immediately at selected origin
    setTelemetry((prev) => ({
      ...prev,
      latitude: origin.coordinates[0],
      longitude: origin.coordinates[1],
      distanceTravelledKm: 0,
      timestamp: startedAt,
    }))

    appendEvent(
      createVoyageEvent({
        type: EVENT_TYPES.VOYAGE_STARTED,
        message: `Voyage started by ${fisherName}: ${origin.name} → ${destination.name} (simulated tracking).`,
        severity: RISK_LEVELS.NORMAL,
        timestamp: startedAt,
        vesselName,
        coordinates: formatCoordinates({ lat: origin.coordinates[0], lng: origin.coordinates[1] }),
        scenario: activeScenario,
      }),
    )
  }, [activeVoyage, activeScenario, appendEvent, sosActive])

  // Complete the active voyage & generate summary
  const handleCompleteVoyage = useCallback(() => {
    if (!activeVoyage) return

    const completionTime = new Date().toISOString()
    const summary = {
      id: `summary-${activeVoyage.id}`,
      vesselName: activeVoyage.vesselName,
      fisherName: activeVoyage.fisherName,
      originName: activeVoyage.originName,
      destinationName: activeVoyage.destinationName,
      departureTime: activeVoyage.startedAt,
      completionTime,
      totalDistanceKm: Number((telemetry.distanceTravelledKm || 0).toFixed(2)),
      warningCount: voyageWarningCountRef.current,
      routeChanges: activeVoyage.routeChanges || 0,
      sosTriggered: voyageSosTriggeredRef.current || sosActive,
    }

    setCompletedVoyages((prev) => [summary, ...prev])
    setLastSummary(summary)
    setActiveVoyage(null)
    setConflictPaused(true)
    setRouteRecommendation(null)
    setSuggestedAlternative(null)

    appendEvent(
      createVoyageEvent({
        type: EVENT_TYPES.VOYAGE_COMPLETED,
        message: `Voyage completed (${activeVoyage.originName} → ${activeVoyage.destinationName}). Distance: ${summary.totalDistanceKm.toFixed(2)} km, Warnings: ${summary.warningCount}, Route Changes: ${summary.routeChanges}.`,
        severity: RISK_LEVELS.NORMAL,
        timestamp: completionTime,
        vesselName: activeVoyage.vesselName,
        coordinates: formatCoordinates({ lat: telemetry.latitude, lng: telemetry.longitude }),
        scenario: activeScenario,
      }),
    )
  }, [activeVoyage, activeScenario, appendEvent, sosActive, telemetry])

  // Switch between the 4 demo scenarios
  const handleScenarioChange = useCallback((nextScenario) => {
    setActiveScenario(nextScenario)
    warningKeysRef.current.clear()
    setContinuedMonitoring(false)
    setRouteRecommendation(null)
    setSuggestedAlternative(null)
    setConflictPaused(false)

    // Sync weather scenario for realistic HIGH_WAVE / NORMAL demos
    if (nextScenario === SCENARIOS.HIGH_WAVE) {
      setWeatherScenario('HIGH_WAVE')
      appendEvent(
        createVoyageEvent({
          type: EVENT_TYPES.WEATHER_WARNING,
          message: 'HIGH_WAVE scenario activated — simulated wave height elevated to 2.9 m.',
          severity: RISK_LEVELS.WARNING,
          vesselName: activeVoyage?.vesselName || SIMULATED_VESSEL.name,
          scenario: nextScenario,
        }),
      )
    } else if (nextScenario === SCENARIOS.NORMAL) {
      setWeatherScenario('NORMAL')
      setSosActive(false)
      try {
        if (typeof window !== 'undefined' && window.localStorage) {
          window.localStorage.removeItem(STORAGE_KEYS.SOS_STATE)
        }
      } catch {
        // Ignore storage errors gracefully.
      }
    } else if (nextScenario === SCENARIOS.SOS) {
      setWeatherScenario('SEVERE_STORM')
      setSosActive(true)
      voyageSosTriggeredRef.current = true
      appendEvent(
        createVoyageEvent({
          type: EVENT_TYPES.SOS_ACTIVATED,
          message: `SOS demo scenario activated for ${activeVoyage?.vesselName || SIMULATED_VESSEL.name}. Vessel movement paused (simulated only — no real responder contacted).`,
          severity: RISK_LEVELS.DANGER,
          vesselName: activeVoyage?.vesselName || SIMULATED_VESSEL.name,
          coordinates: formatCoordinates({ lat: telemetry.latitude, lng: telemetry.longitude }),
          scenario: nextScenario,
        }),
      )
    }

    // If an active voyage exists, switch its route to match the selected demo scenario
    if (activeVoyage) {
      setActiveVoyage((prev) =>
        prev
          ? {
              ...prev,
              routeMode: 'PLANNED',
              routeCoordinates: buildSimulatedRoute(
                prev.originId,
                prev.destinationId,
                nextScenario,
              ),
            }
          : null,
      )
    }
  }, [activeVoyage, appendEvent, telemetry.latitude, telemetry.longitude])

  // Manual simulated weather selector
  const handleWeatherScenarioChange = useCallback((nextWeather) => {
    setWeatherScenario(nextWeather)
    const wData = getSimulatedWeatherForScenario(nextWeather)
    if (wData.riskLevel === RISK_LEVELS.WARNING || wData.riskLevel === RISK_LEVELS.DANGER) {
      appendEvent(
        createVoyageEvent({
          type: EVENT_TYPES.WEATHER_WARNING,
          message: `Simulated weather updated to ${wData.name} (${wData.waveHeightMeters} m wave, ${wData.windSpeedKmh} km/h wind).`,
          severity: wData.riskLevel,
          vesselName: activeVoyage?.vesselName || SIMULATED_VESSEL.name,
          scenario: activeScenario,
        }),
      )
    }
  }, [activeScenario, activeVoyage, appendEvent])

  // Accept recommended alternative safe route (fisher confirmation required!)
  const handleAcceptAlternative = useCallback(() => {
    if (!routeRecommendation?.candidateRoute) return

    const detour = routeRecommendation.candidateRoute
    setRouteRecommendation(null)
    setSuggestedAlternative(null)
    setConflictPaused(false)
    setContinuedMonitoring(false)

    if (activeVoyage) {
      setActiveVoyage((prev) =>
        prev
          ? {
              ...prev,
              routeMode: 'ALTERNATIVE',
              routeCoordinates: detour,
              routeChanges: (prev.routeChanges || 0) + 1,
            }
          : null,
      )
    } else {
      setActiveScenario(SCENARIOS.NORMAL)
    }

    appendEvent(
      createVoyageEvent({
        type: EVENT_TYPES.ALTERNATIVE_ROUTE_ACCEPTED,
        message: `Operator accepted simulated alternative route to avoid restricted zone/hazards.`,
        severity: RISK_LEVELS.NORMAL,
        vesselName: activeVoyage?.vesselName || SIMULATED_VESSEL.name,
        coordinates: formatCoordinates({ lat: telemetry.latitude, lng: telemetry.longitude }),
        scenario: activeScenario,
      }),
    )
  }, [activeScenario, activeVoyage, appendEvent, routeRecommendation, telemetry.latitude, telemetry.longitude])

  // Continue monitoring without changing route
  const handleContinueMonitoring = useCallback(() => {
    setContinuedMonitoring(true)
    setConflictPaused(false)
    setRouteRecommendation(null)
  }, [])

  // Sync SOS state from SOSPanel
  const handleSosStateChange = useCallback((isActive) => {
    setSosActive(isActive)
    if (isActive) {
      voyageSosTriggeredRef.current = true
      setActiveScenario(SCENARIOS.SOS)
    } else if (activeScenarioRef.current === SCENARIOS.SOS) {
      setActiveScenario(SCENARIOS.NORMAL)
    }
  }, [])

  // Derived UI summary values
  const vesselPositionObj = useMemo(
    () => ({ lat: telemetry.latitude, lng: telemetry.longitude }),
    [telemetry.latitude, telemetry.longitude],
  )

  const displayVessel = useMemo(() => ({
    name: activeVoyage?.vesselName || SIMULATED_VESSEL.name,
    fisherName: activeVoyage?.fisherName || null,
    latitude: formatLatLng(telemetry.latitude, true),
    longitude: formatLatLng(telemetry.longitude, false),
    speed: `${Number(telemetry.speedKnots || 0).toFixed(1)} kn`,
    heading: `${String(Math.round(telemetry.heading || 0)).padStart(3, '0')}°`,
    distanceKm: Number(telemetry.distanceTravelledKm || 0).toFixed(2),
    voyageStatus: sosActive || activeScenario === SCENARIOS.SOS
      ? 'SOS Active (Sim)'
      : telemetry.risk?.isInsideZone
        ? 'Zone Breach'
        : conflictPaused
          ? 'Paused · Conflict'
          : activeVoyage
            ? 'Active Voyage'
            : telemetry.risk?.status || 'NORMAL',
    corridor: activeVoyage
      ? `${activeVoyage.originName.split(' (')[0]} → ${activeVoyage.destinationName.split(' (')[0]}`
      : 'Demo Monitoring Corridor',
  }), [activeScenario, activeVoyage, conflictPaused, sosActive, telemetry])

  const activeNavItem = NAV_ITEMS.find((item) => item.id === activeView) || NAV_ITEMS[0]
  const activeAlertCount =
    (telemetry.risk?.isInsideZone || telemetry.risk?.isNearZone ? 1 : 0) +
    (currentWeather.riskLevel !== RISK_LEVELS.NORMAL ? 1 : 0) +
    (Array.isArray(telemetry.hazardWarnings) ? telemetry.hazardWarnings.length : 0) +
    (activeScenario === SCENARIOS.SOS ? 1 : 0)

  const isMapPaused =
    sosActive ||
    activeScenario === SCENARIOS.SOS ||
    conflictPaused ||
    Boolean(lastSummary && !activeVoyage)

  const polygonRiskWithTime = useMemo(
    () => ({ ...telemetry.risk, timestamp: telemetry.timestamp }),
    [telemetry.risk, telemetry.timestamp],
  )

  const voyageMapElement = (
    <VoyageMap
      scenario={activeScenario}
      onPositionUpdate={handlePositionUpdate}
      activeVoyage={activeVoyage}
      routeOverride={activeVoyage?.routeCoordinates || null}
      suggestedAlternative={suggestedAlternative}
      isPaused={isMapPaused}
      highlightRestrictedZone={
        Boolean(routeRecommendation) ||
        activeScenario === SCENARIOS.RESTRICTED_ZONE ||
        Boolean(telemetry.risk?.isInsideZone)
      }
    />
  )

  return (
    <div className={`app-shell ${activeScenario === SCENARIOS.SOS ? 'app-shell--sos' : ''}`}>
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
          vesselName={displayVessel.name}
          vesselStatus={displayVessel.voyageStatus}
          activeScenario={activeScenario}
          isOnline={isOnline}
          lastUpdatedLabel={new Date(lastSyncAt).toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          })}
          onMenuToggle={() => setSidebarOpen(true)}
        />

        <Dashboard
          activeView={activeView}
          vessel={displayVessel}
          vesselPositionObj={vesselPositionObj}
          weather={currentWeather}
          weatherScenario={weatherScenario}
          onWeatherScenarioChange={handleWeatherScenarioChange}
          restrictedZones={sharedRestrictedZones}
          polygonRisk={polygonRiskWithTime}
          hazardWarnings={telemetry.hazardWarnings || []}
          events={events}
          completedVoyages={completedVoyages}
          scenarios={SCENARIO_LIST}
          activeScenario={activeScenario}
          onScenarioChange={handleScenarioChange}
          onSelectView={setActiveView}
          onEvent={appendEvent}
          onClearEvents={() => setEvents([])}
          activeVoyage={activeVoyage}
          lastSummary={lastSummary}
          onStartVoyage={handleStartVoyage}
          onCompleteVoyage={handleCompleteVoyage}
          onDismissSummary={() => setLastSummary(null)}
          routeRecommendation={routeRecommendation}
          onAcceptAlternative={handleAcceptAlternative}
          onContinueMonitoring={handleContinueMonitoring}
          onSosStateChange={handleSosStateChange}
          isOnline={isOnline}
          lastSyncAt={lastSyncAt}
          mapSlot={voyageMapElement}
        />
      </div>
    </div>
  )
}

export default App
