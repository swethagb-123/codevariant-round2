import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Sidebar from './components/Sidebar'
import Topbar from './components/Topbar'
import Dashboard from './components/Dashboard'
import VoyageMap from './components/VoyageMap'
import {
  ALL_UNDERWATER_HAZARDS,
  ALTERNATIVE_SAFE_ROUTE,
  RESTRICTED_ZONE,
  RISK_THRESHOLDS,
  SCENARIOS,
  SIMULATED_VESSEL,
  buildAlternativeDetourFromPosition,
  buildSimulatedRoute,
  getLocationById,
} from './data/mapData.js'
import {
  WEATHER_THRESHOLDS,
  WEATHER_UPDATE_INTERVAL_MS,
  generateSimulatedWeatherStep,
  getSimulatedWeatherForScenario,
} from './data/weatherData.js'
import {
  EVENT_TYPES,
  RISK_LEVELS,
  RISK_LEVELS_4,
  STORAGE_KEYS,
  checkRouteSafety,
  classifyWeatherRisk,
  combineOverallRisk,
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

const RISK_RANK = {
  NORMAL: 0,
  CAUTION: 1,
  WARNING: 2,
  CRITICAL: 3,
}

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

function risk4ToEventSeverity(risk4) {
  if (risk4 === RISK_LEVELS_4.CRITICAL) return RISK_LEVELS.DANGER
  if (risk4 === RISK_LEVELS_4.WARNING || risk4 === RISK_LEVELS_4.CAUTION) {
    return RISK_LEVELS.WARNING
  }
  return RISK_LEVELS.NORMAL
}

function App() {
  const [activeView, setActiveView] = useState('dashboard')
  const [sidebarOpen, setSidebarOpen] = useState(false)

  // Two distinct operating modes: AUTOMATIC (default) vs DEMO (manual testing)
  const [monitoringMode, setMonitoringMode] = useState('AUTOMATIC')

  // Shared browser online/offline status & cached snapshots
  const [isOnline, setIsOnline] = useState(getInitialOnline)
  const [cachedSnapshot, setCachedSnapshot] = useState(() => ({
    position: loadLastKnownPosition(),
    weather: loadLastWeather(),
  }))
  const [lastSyncAt, setLastSyncAt] = useState(() => {
    const cachedPos = loadLastKnownPosition()
    const cachedW = loadLastWeather()
    return cachedPos?.timestamp || cachedW?.timestamp || new Date().toISOString()
  })

  // Shared voyage lifecycle state
  const [activeVoyage, setActiveVoyage] = useState(() => loadActiveVoyage())
  const [completedVoyages, setCompletedVoyages] = useState(() => loadCompletedVoyages())
  const [lastSummary, setLastSummary] = useState(null)

  // SOS remains a separate manual emergency action
  const [sosActive, setSosActive] = useState(() => loadSavedSosActive())

  // Manual Demo / Test Mode scenario state (isolated from Automatic Mode)
  const [demoScenario, setDemoScenario] = useState(() =>
    loadSavedSosActive() ? SCENARIOS.SOS : SCENARIOS.NORMAL,
  )
  const [demoWeatherScenario, setDemoWeatherScenario] = useState('NORMAL')

  // Automatic simulated weather state (deterministic progression)
  const [autoWeatherStep, setAutoWeatherStep] = useState(0)
  const [autoWeather, setAutoWeather] = useState(() =>
    generateSimulatedWeatherStep(0),
  )

  // Dynamic route conflict / alternative guidance state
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
        id: 'init-auto-1',
        type: EVENT_TYPES.VOYAGE_STARTED,
        message: 'Automatic Monitoring Mode active (simulated GPS & weather). Start a voyage to begin automatic weather progression.',
        severity: RISK_LEVELS.NORMAL,
      }),
    ]
  })

  // Shared vessel telemetry updated by VoyageMap
  const [telemetry, setTelemetry] = useState(() => {
    const cached = loadLastKnownPosition()
    return {
      latitude: cached?.position?.lat ?? 9.892,
      longitude: cached?.position?.lng ?? 75.886,
      speedKnots: 0,
      heading: 0,
      distanceTravelledKm: 0,
      distanceToRestrictedZoneKm: null,
      nearestHazard: null,
      risk: {
        status: 'NORMAL',
        code: 'NORMAL',
        message: 'Automatic GPS monitoring ready.',
        isInsideZone: false,
        isNearZone: false,
      },
      hazardWarnings: [],
      timestamp: cached?.timestamp || new Date().toISOString(),
    }
  })

  // Transition tracking refs to prevent duplicate alerts per GPS/weather tick
  const prevZoneRiskRef = useRef(RISK_LEVELS_4.NORMAL)
  const prevWeatherRiskRef = useRef(RISK_LEVELS_4.NORMAL)
  const activeHazardIdsRef = useRef(new Set())
  const altSuggestedStageRef = useRef(null)
  const voyageWarningCountRef = useRef(0)
  const voyageSosTriggeredRef = useRef(false)
  const weatherStepRef = useRef(0)

  const activeVoyageRef = useRef(activeVoyage)
  const monitoringModeRef = useRef(monitoringMode)
  const sosActiveRef = useRef(sosActive)
  const telemetryPosRef = useRef({ lat: telemetry.latitude, lng: telemetry.longitude })

  useEffect(() => {
    activeVoyageRef.current = activeVoyage
  }, [activeVoyage])

  useEffect(() => {
    monitoringModeRef.current = monitoringMode
  }, [monitoringMode])

  useEffect(() => {
    sosActiveRef.current = sosActive
  }, [sosActive])

  useEffect(() => {
    telemetryPosRef.current = { lat: telemetry.latitude, lng: telemetry.longitude }
  }, [telemetry.latitude, telemetry.longitude])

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
      setCachedSnapshot({
        position: loadLastKnownPosition(),
        weather: loadLastWeather(),
      })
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

  // Authoritative restricted zone adapter so AlertPanel evaluates the same Kochi zone as VoyageMap
  const sharedRestrictedZones = useMemo(
    () => [polygonToZoneSummary(RESTRICTED_ZONE)],
    [],
  )

  // Effective scenario passed to VoyageMap (in AUTOMATIC mode, only manual SOS overrides map scenario)
  const effectiveMapScenario = sosActive
    ? SCENARIOS.SOS
    : monitoringMode === 'DEMO'
      ? demoScenario
      : SCENARIOS.NORMAL

  // Effective current weather (automatic evolving timeline vs manual demo scenario)
  const currentWeather = useMemo(() => {
    if (monitoringMode === 'DEMO') {
      return getSimulatedWeatherForScenario(demoWeatherScenario, {
        useCurrentTimestamp: false,
      })
    }
    return autoWeather
  }, [monitoringMode, demoWeatherScenario, autoWeather])

  // Evaluate 4-level weather risk using dedicated classifier
  const weatherEvaluation = useMemo(
    () => classifyWeatherRisk(currentWeather, WEATHER_THRESHOLDS),
    [currentWeather],
  )

  // Cache latest weather in LocalStorage whenever online
  useEffect(() => {
    if (!isOnline || !currentWeather) return
    saveLastWeather(currentWeather, currentWeather.timestamp || new Date().toISOString())
  }, [isOnline, currentWeather])

  // Dynamic Automatic Simulated Weather Engine (single deterministic interval; stops when voyage ends or in DEMO mode)
  useEffect(() => {
    if (monitoringMode !== 'AUTOMATIC' || !activeVoyage) {
      return undefined
    }

    const intervalId = window.setInterval(() => {
      const nextStep = weatherStepRef.current + 1
      weatherStepRef.current = nextStep
      const nowIso = new Date().toISOString()
      const nextWeather = generateSimulatedWeatherStep(nextStep, nowIso)

      setAutoWeatherStep(nextStep)
      setAutoWeather(nextWeather)
      if (isOnline) {
        setLastSyncAt(nowIso)
      }

      const evaluation = classifyWeatherRisk(nextWeather, WEATHER_THRESHOLDS)
      const prevRisk = prevWeatherRiskRef.current
      const nextRisk = evaluation.riskLevel

      if (nextRisk !== prevRisk) {
        const prevRank = RISK_RANK[prevRisk] ?? 0
        const nextRank = RISK_RANK[nextRisk] ?? 0
        const vName = activeVoyageRef.current?.vesselName || SIMULATED_VESSEL.name
        const coordStr = formatCoordinates(telemetryPosRef.current)

        if (nextRank > prevRank) {
          appendEvent(
            createVoyageEvent({
              type: EVENT_TYPES.WEATHER_WARNING,
              message: `Weather escalated (${prevRisk} → ${nextRisk}): ${nextWeather.stageLabel} — ${nextWeather.waveHeightMeters.toFixed(1)} m waves, ${nextWeather.windSpeedKmh} km/h wind (simulated).`,
              severity: risk4ToEventSeverity(nextRisk),
              timestamp: nowIso,
              vesselName: vName,
              coordinates: coordStr,
              scenario: 'AUTOMATIC',
            }),
          )
        } else if (prevRank > 0) {
          appendEvent(
            createVoyageEvent({
              type: EVENT_TYPES.WEATHER_IMPROVED,
              message: `Weather improved (${prevRisk} → ${nextRisk}): ${nextWeather.stageLabel} — ${nextWeather.waveHeightMeters.toFixed(1)} m waves, ${nextWeather.windSpeedKmh} km/h wind (simulated).`,
              severity: risk4ToEventSeverity(nextRisk),
              timestamp: nowIso,
              vesselName: vName,
              coordinates: coordStr,
              scenario: 'AUTOMATIC',
            }),
          )
        }

        prevWeatherRiskRef.current = nextRisk
      }
    }, WEATHER_UPDATE_INTERVAL_MS)

    return () => {
      window.clearInterval(intervalId)
    }
  }, [monitoringMode, activeVoyage, appendEvent, isOnline])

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
        candidateRoute = [...ALTERNATIVE_SAFE_ROUTE.coordinates]
        check = {
          ...baseCheck,
          reason:
            'Exit the restricted zone immediately onto the alternative safe corridor (illustrative route avoids the restricted zone and marked hazards).',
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

    const stage = isCritical ? 'CRITICAL' : 'CAUTION'
    if (altSuggestedStageRef.current !== stage) {
      altSuggestedStageRef.current = stage
      appendEvent(
        createVoyageEvent({
          type: EVENT_TYPES.ALTERNATIVE_ROUTE_SUGGESTED,
          message: check.isSafe
            ? 'Suggested simulated alternative route avoiding restricted zone and marked hazards. Awaiting fisher confirmation.'
            : `No verified safe alternative route available: ${check.reason}`,
          severity: isCritical ? RISK_LEVELS.DANGER : RISK_LEVELS.WARNING,
          vesselName: activeVoyageRef.current?.vesselName || SIMULATED_VESSEL.name,
          coordinates: formatCoordinates({ lat: position[0], lng: position[1] }),
          scenario: monitoringModeRef.current === 'DEMO' ? 'DEMO' : 'AUTOMATIC',
        }),
      )
    }
  }, [appendEvent])

  // Continuous automatic GPS-based risk evaluation from VoyageMap updates
  const handlePositionUpdate = useCallback((payload) => {
    const nowIso = payload.timestamp || new Date().toISOString()
    setTelemetry(payload)

    if (isOnline) {
      const savedPos = saveLastKnownPosition({ lat: payload.latitude, lng: payload.longitude }, nowIso)
      if (savedPos) {
        setCachedSnapshot((prev) => ({ ...prev, position: savedPos }))
      }
      setLastSyncAt(nowIso)
    }

    const vName = activeVoyageRef.current?.vesselName || SIMULATED_VESSEL.name
    const coordStr = formatCoordinates({ lat: payload.latitude, lng: payload.longitude })
    const modeTag = monitoringModeRef.current === 'DEMO' ? 'DEMO' : 'AUTOMATIC'

    // Classify restricted-zone GPS risk on the 4-level scale
    const nextZoneRisk = payload.risk?.isInsideZone
      ? RISK_LEVELS_4.CRITICAL
      : payload.risk?.isNearZone
        ? RISK_LEVELS_4.CAUTION
        : RISK_LEVELS_4.NORMAL

    const prevZoneRisk = prevZoneRiskRef.current

    if (nextZoneRisk !== prevZoneRisk) {
      if (nextZoneRisk === RISK_LEVELS_4.CRITICAL) {
        appendEvent(
          createVoyageEvent({
            type: EVENT_TYPES.RESTRICTED_ZONE_ENTERED,
            message: `CRITICAL: ${vName} entered ${RESTRICTED_ZONE.name}. Route paused awaiting fisher confirmation.`,
            severity: RISK_LEVELS.DANGER,
            timestamp: nowIso,
            vesselName: vName,
            coordinates: coordStr,
            scenario: modeTag,
          }),
        )
      } else if (nextZoneRisk === RISK_LEVELS_4.CAUTION) {
        appendEvent(
          createVoyageEvent({
            type: EVENT_TYPES.PROXIMITY_WARNING,
            message: `CAUTION: ${vName} approaching restricted zone (${payload.distanceToRestrictedZoneKm ?? 'N/A'} km from boundary).`,
            severity: RISK_LEVELS.WARNING,
            timestamp: nowIso,
            vesselName: vName,
            coordinates: coordStr,
            scenario: modeTag,
          }),
        )
      } else if (prevZoneRisk !== RISK_LEVELS_4.NORMAL) {
        // Vessel moved away from danger — clear old advisory automatically
        altSuggestedStageRef.current = null
        setRouteRecommendation(null)
        setSuggestedAlternative(null)
        setContinuedMonitoring(false)
        setConflictPaused(false)
      }

      prevZoneRiskRef.current = nextZoneRisk
    }

    // Trigger route pause & alternative suggestion when entering or approaching restricted zone
    if (
      nextZoneRisk === RISK_LEVELS_4.CRITICAL &&
      !continuedMonitoring &&
      !sosActiveRef.current &&
      activeVoyageRef.current?.routeMode !== 'ALTERNATIVE'
    ) {
      setConflictPaused(true)
      prepareAlternativeRecommendation(
        payload.position,
        true,
        'Restricted Zone Entry Detected',
        `${vName} has entered ${RESTRICTED_ZONE.name}. Route progression is paused until you confirm a route action.`,
      )
    } else if (
      nextZoneRisk === RISK_LEVELS_4.CAUTION &&
      !continuedMonitoring &&
      !sosActiveRef.current &&
      activeVoyageRef.current?.routeMode !== 'ALTERNATIVE'
    ) {
      prepareAlternativeRecommendation(
        payload.position,
        false,
        'Approaching Restricted Maritime Zone',
        `${vName} is ${payload.distanceToRestrictedZoneKm ?? 'N/A'} km from ${RESTRICTED_ZONE.name}. Consider switching to the illustrative alternative route.`,
      )
    }

    // Automatic Underwater Hazard proximity detection with deduplication
    const currentHazardIds = new Set()
    if (Array.isArray(payload.hazardWarnings)) {
      for (const haz of payload.hazardWarnings) {
        currentHazardIds.add(haz.id)
        if (!activeHazardIdsRef.current.has(haz.id)) {
          appendEvent(
            createVoyageEvent({
              type: EVENT_TYPES.UNDERWATER_HAZARD_WARNING,
              message: haz.message,
              severity: RISK_LEVELS.WARNING,
              timestamp: nowIso,
              vesselName: vName,
              coordinates: coordStr,
              scenario: modeTag,
            }),
          )
        }
      }
    }
    activeHazardIdsRef.current = currentHazardIds
  }, [appendEvent, continuedMonitoring, isOnline, prepareAlternativeRecommendation])

  // Start a new voyage (resets weather timeline and transition tracking cleanly)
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
    const plannedRoute = buildSimulatedRoute(
      originId,
      destinationId,
      monitoringMode === 'DEMO' ? demoScenario : SCENARIOS.NORMAL,
    )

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

    prevZoneRiskRef.current = RISK_LEVELS_4.NORMAL
    prevWeatherRiskRef.current = RISK_LEVELS_4.NORMAL
    activeHazardIdsRef.current.clear()
    altSuggestedStageRef.current = null
    voyageWarningCountRef.current = 0
    voyageSosTriggeredRef.current = sosActive
    weatherStepRef.current = 0

    setAutoWeatherStep(0)
    setAutoWeather(generateSimulatedWeatherStep(0, startedAt))
    setContinuedMonitoring(false)
    setConflictPaused(false)
    setRouteRecommendation(null)
    setSuggestedAlternative(null)
    setLastSummary(null)
    setActiveVoyage(nextVoyage)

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
        message: `Voyage started by ${fisherName}: ${origin.name} → ${destination.name}. Automatic GPS & simulated weather monitoring engaged.`,
        severity: RISK_LEVELS.NORMAL,
        timestamp: startedAt,
        vesselName,
        coordinates: formatCoordinates({ lat: origin.coordinates[0], lng: origin.coordinates[1] }),
        scenario: monitoringMode,
      }),
    )
  }, [activeVoyage, appendEvent, demoScenario, monitoringMode, sosActive])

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
        scenario: monitoringMode,
      }),
    )
  }, [activeVoyage, appendEvent, monitoringMode, sosActive, telemetry])

  // Switch between AUTOMATIC (default) and DEMO / TEST mode
  const handleModeChange = useCallback((nextMode) => {
    if (nextMode === monitoringMode) return

    setMonitoringMode(nextMode)
    altSuggestedStageRef.current = null
    setRouteRecommendation(null)
    setSuggestedAlternative(null)
    setConflictPaused(false)
    setContinuedMonitoring(false)

    if (nextMode === 'AUTOMATIC') {
      // Restore automatic monitoring cleanly without overwriting active SOS
      setDemoScenario(SCENARIOS.NORMAL)
      setDemoWeatherScenario('NORMAL')
      prevWeatherRiskRef.current = classifyWeatherRisk(autoWeather, WEATHER_THRESHOLDS).riskLevel
      if (activeVoyage) {
        setActiveVoyage((prev) =>
          prev
            ? {
                ...prev,
                routeMode: 'PLANNED',
                routeCoordinates: buildSimulatedRoute(prev.originId, prev.destinationId, SCENARIOS.NORMAL),
              }
            : null,
        )
      }
    }
  }, [activeVoyage, autoWeather, monitoringMode])

  // Demo / Test Mode scenario selection (isolated from Automatic Mode)
  const handleDemoScenarioChange = useCallback((nextScenario) => {
    setMonitoringMode('DEMO')
    setDemoScenario(nextScenario)
    prevZoneRiskRef.current = RISK_LEVELS_4.NORMAL
    altSuggestedStageRef.current = null
    activeHazardIdsRef.current.clear()
    setContinuedMonitoring(false)
    setRouteRecommendation(null)
    setSuggestedAlternative(null)
    setConflictPaused(false)

    if (nextScenario === SCENARIOS.HIGH_WAVE) {
      setDemoWeatherScenario('HIGH_WAVE')
      appendEvent(
        createVoyageEvent({
          type: EVENT_TYPES.WEATHER_WARNING,
          message: 'DEMO MODE: HIGH_WAVE scenario activated (simulated wave height 2.9 m).',
          severity: RISK_LEVELS.WARNING,
          vesselName: activeVoyage?.vesselName || SIMULATED_VESSEL.name,
          scenario: nextScenario,
        }),
      )
    } else if (nextScenario === SCENARIOS.NORMAL) {
      setDemoWeatherScenario('NORMAL')
      setSosActive(false)
      try {
        if (typeof window !== 'undefined' && window.localStorage) {
          window.localStorage.removeItem(STORAGE_KEYS.SOS_STATE)
        }
      } catch {
        // Ignore storage errors gracefully.
      }
    } else if (nextScenario === SCENARIOS.SOS) {
      setDemoWeatherScenario('SEVERE_STORM')
      setSosActive(true)
      voyageSosTriggeredRef.current = true
      appendEvent(
        createVoyageEvent({
          type: EVENT_TYPES.SOS_ACTIVATED,
          message: `DEMO MODE: Simulated SOS activated for ${activeVoyage?.vesselName || SIMULATED_VESSEL.name}. Vessel movement paused (no real responder contacted).`,
          severity: RISK_LEVELS.DANGER,
          vesselName: activeVoyage?.vesselName || SIMULATED_VESSEL.name,
          coordinates: formatCoordinates({ lat: telemetry.latitude, lng: telemetry.longitude }),
          scenario: nextScenario,
        }),
      )
    }

    if (activeVoyage) {
      setActiveVoyage((prev) =>
        prev
          ? {
              ...prev,
              routeMode: 'PLANNED',
              routeCoordinates: buildSimulatedRoute(prev.originId, prev.destinationId, nextScenario),
            }
          : null,
      )
    }
  }, [activeVoyage, appendEvent, telemetry.latitude, telemetry.longitude])

  // Accept recommended alternative safe route (fisher confirmation required)
  const handleAcceptAlternative = useCallback(() => {
    if (!routeRecommendation?.candidateRoute) return

    const detour = routeRecommendation.candidateRoute
    setRouteRecommendation(null)
    setSuggestedAlternative(null)
    setConflictPaused(false)
    setContinuedMonitoring(false)
    altSuggestedStageRef.current = null
    prevZoneRiskRef.current = RISK_LEVELS_4.NORMAL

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
    } else if (monitoringMode === 'DEMO') {
      setDemoScenario(SCENARIOS.NORMAL)
    }

    appendEvent(
      createVoyageEvent({
        type: EVENT_TYPES.ALTERNATIVE_ROUTE_ACCEPTED,
        message: 'Operator accepted simulated alternative route to avoid restricted zone/hazards.',
        severity: RISK_LEVELS.NORMAL,
        vesselName: activeVoyage?.vesselName || SIMULATED_VESSEL.name,
        coordinates: formatCoordinates({ lat: telemetry.latitude, lng: telemetry.longitude }),
        scenario: monitoringMode,
      }),
    )
  }, [activeVoyage, appendEvent, monitoringMode, routeRecommendation, telemetry.latitude, telemetry.longitude])

  const handleContinueMonitoring = useCallback(() => {
    setContinuedMonitoring(true)
    setConflictPaused(false)
    setRouteRecommendation(null)
  }, [])

  // Manual SOS state sync (remains separate emergency action in both modes)
  const handleSosStateChange = useCallback((isActive) => {
    setSosActive(isActive)
    if (isActive) {
      voyageSosTriggeredRef.current = true
    } else if (demoScenario === SCENARIOS.SOS) {
      setDemoScenario(SCENARIOS.NORMAL)
    }
  }, [demoScenario])

  // Compute separate GPS Risk, Hazard Risk, Weather Risk, and Combined Overall Vessel Risk
  const restrictedZoneRiskLevel = telemetry.risk?.isInsideZone
    ? RISK_LEVELS_4.CRITICAL
    : telemetry.risk?.isNearZone
      ? RISK_LEVELS_4.CAUTION
      : RISK_LEVELS_4.NORMAL

  const hazardRiskLevel =
    Array.isArray(telemetry.hazardWarnings) && telemetry.hazardWarnings.length > 0
      ? RISK_LEVELS_4.CAUTION
      : RISK_LEVELS_4.NORMAL

  const riskSummary = useMemo(
    () =>
      combineOverallRisk({
        gpsRiskLevel: restrictedZoneRiskLevel,
        hazardRiskLevel,
        weatherRiskLevel: weatherEvaluation.riskLevel,
        sosActive,
      }),
    [restrictedZoneRiskLevel, hazardRiskLevel, weatherEvaluation.riskLevel, sosActive],
  )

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
    distanceToZoneKm: Number.isFinite(telemetry.distanceToRestrictedZoneKm)
      ? `${telemetry.distanceToRestrictedZoneKm.toFixed(2)} km`
      : 'N/A',
    nearestHazard: telemetry.nearestHazard || null,
    voyageStatus: sosActive
      ? 'SOS Active (Manual Sim)'
      : riskSummary.overallRisk === RISK_LEVELS_4.CRITICAL
        ? 'CRITICAL Risk'
        : conflictPaused
          ? 'Paused · Conflict'
          : activeVoyage
            ? 'Active Voyage'
            : riskSummary.overallRisk,
    corridor: activeVoyage
      ? `${activeVoyage.originName.split(' (')[0]} → ${activeVoyage.destinationName.split(' (')[0]}`
      : 'Coastal Monitoring Corridor',
  }), [activeVoyage, conflictPaused, riskSummary.overallRisk, sosActive, telemetry])

  const activeNavItem = NAV_ITEMS.find((item) => item.id === activeView) || NAV_ITEMS[0]
  const activeAlertCount =
    (restrictedZoneRiskLevel !== RISK_LEVELS_4.NORMAL ? 1 : 0) +
    (weatherEvaluation.riskLevel !== RISK_LEVELS_4.NORMAL ? 1 : 0) +
    (Array.isArray(telemetry.hazardWarnings) ? telemetry.hazardWarnings.length : 0) +
    (sosActive ? 1 : 0)

  const isMapPaused =
    sosActive ||
    conflictPaused ||
    Boolean(lastSummary && !activeVoyage)

  const polygonRiskWithTime = useMemo(
    () => ({ ...telemetry.risk, timestamp: telemetry.timestamp }),
    [telemetry.risk, telemetry.timestamp],
  )

  const voyageMapElement = (
    <VoyageMap
      scenario={effectiveMapScenario}
      onPositionUpdate={handlePositionUpdate}
      activeVoyage={activeVoyage}
      routeOverride={activeVoyage?.routeCoordinates || null}
      suggestedAlternative={suggestedAlternative}
      isPaused={isMapPaused}
      highlightRestrictedZone={
        Boolean(routeRecommendation) ||
        restrictedZoneRiskLevel !== RISK_LEVELS_4.NORMAL ||
        effectiveMapScenario === SCENARIOS.RESTRICTED_ZONE
      }
    />
  )

  return (
    <div className={`app-shell ${sosActive ? 'app-shell--sos' : ''}`}>
      <Sidebar
        navItems={NAV_ITEMS}
        activeView={activeView}
        onSelectView={setActiveView}
        activeScenario={sosActive ? SCENARIOS.SOS : riskSummary.overallRisk}
        alertCount={activeAlertCount}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      <div className="app-main">
        <Topbar
          title="Maritime Safety & Voyage Monitoring Platform"
          activeViewLabel={activeNavItem.label}
          vesselName={displayVessel.name}
          vesselStatus={riskSummary.overallRisk}
          overallRisk={riskSummary.overallRisk}
          monitoringMode={monitoringMode}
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
          monitoringMode={monitoringMode}
          onModeChange={handleModeChange}
          vessel={displayVessel}
          vesselPositionObj={vesselPositionObj}
          weather={currentWeather}
          weatherEvaluation={weatherEvaluation}
          autoWeatherStep={autoWeatherStep}
          cachedSnapshot={cachedSnapshot}
          riskSummary={riskSummary}
          hazardWarningKm={RISK_THRESHOLDS.hazardWarningKm}
          restrictedZones={sharedRestrictedZones}
          polygonRisk={polygonRiskWithTime}
          hazardWarnings={telemetry.hazardWarnings || []}
          events={events}
          completedVoyages={completedVoyages}
          scenarios={SCENARIO_LIST}
          activeScenario={effectiveMapScenario}
          demoScenario={demoScenario}
          onDemoScenarioChange={handleDemoScenarioChange}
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
          sosActive={sosActive}
          isOnline={isOnline}
          lastSyncAt={lastSyncAt}
          mapSlot={voyageMapElement}
        />
      </div>
    </div>
  )
}

export default App
