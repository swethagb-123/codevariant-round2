import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Sidebar from './components/Sidebar'
import Topbar from './components/Topbar'
import Dashboard from './components/Dashboard'
import VoyageMap from './components/VoyageMap'
import {
  ALL_UNDERWATER_HAZARDS,
  ALTERNATIVE_SAFE_ROUTE,
  MAP_CENTER,
  RESTRICTED_ZONE,
  RISK_THRESHOLDS,
  SCENARIOS,
  SCENARIO_ROUTES,
  SIMULATED_SPEEDS,
  SIMULATED_VESSEL,
  buildDynamicAlternativeRoute,
  buildSimulatedRoute,
  getLocationById,
} from './data/mapData.js'
import {
  DEFAULT_AUTO_WEATHER_START_INDEX,
  SIMULATED_DATA_LABEL,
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
  calculateBearing,
  calculateDistance,
  classifyWeatherRisk,
  combineOverallRisk,
  createVoyageEvent,
  evaluateRisk,
  evaluateUnderwaterHazards,
  formatCoordinates,
  formatTimestamp,
  loadActiveVoyage,
  loadCompletedVoyages,
  loadStoredEvents,
  mergeUniqueEvent,
  polygonToZoneSummary,
  saveActiveVoyage,
  saveCompletedVoyages,
  saveLastKnownPosition,
  saveLastWeather,
  saveStoredEvents,
} from './utils/riskEngine.js'
import {
  loadLastSnapshot,
  saveLastSnapshot,
} from './utils/cacheManager.js'
import './App.css'

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'voyage-map', label: 'Voyage Map' },
  { id: 'alerts', label: 'Alerts' },
  { id: 'sos', label: 'SOS' },
  { id: 'history', label: 'Event History' },
]

// Demo scenario list exposed on Voyage Map (SOS activation stays exclusively on SOS page!)
const MAP_DEMO_SCENARIOS = [
  SCENARIOS.NORMAL,
  SCENARIOS.RESTRICTED_ZONE,
  SCENARIOS.HIGH_WAVE,
]

const GPS_INTERVAL_MS = 400
const LOOP_DURATION_MS = {
  NORMAL: 36000,
  RESTRICTED_ZONE: 28000,
  HIGH_WAVE: 52000,
  SOS: 0,
}

const RISK_RANK = {
  NORMAL: 0,
  CAUTION: 1,
  WARNING: 2,
  CRITICAL: 3,
}

function buildRouteMetrics(points) {
  if (!Array.isArray(points) || points.length === 0) {
    return { points: [MAP_CENTER], cumulative: [0], totalKm: 0 }
  }
  if (points.length === 1) {
    return { points, cumulative: [0], totalKm: 0 }
  }
  const cumulative = [0]
  let totalKm = 0
  for (let i = 0; i < points.length - 1; i++) {
    totalKm += calculateDistance(points[i], points[i + 1], 'km')
    cumulative.push(totalKm)
  }
  return { points, cumulative, totalKm }
}

function sampleRoute(metrics, progress) {
  const { points, cumulative, totalKm } = metrics
  if (points.length <= 1 || totalKm === 0) {
    return { position: points[0], heading: 0, traversed: [points[0]] }
  }
  const clamped = Math.max(0, Math.min(1, progress))
  const targetKm = clamped * totalKm
  let segIndex = 0
  for (let i = 0; i < cumulative.length - 1; i++) {
    if (targetKm >= cumulative[i] && targetKm <= cumulative[i + 1]) {
      segIndex = i
      break
    }
  }
  const start = points[segIndex]
  const end = points[segIndex + 1]
  const segStartKm = cumulative[segIndex]
  const segLenKm = cumulative[segIndex + 1] - segStartKm
  const localT = segLenKm > 0 ? (targetKm - segStartKm) / segLenKm : 0
  const position = [
    start[0] + localT * (end[0] - start[0]),
    start[1] + localT * (end[1] - start[1]),
  ]
  const heading = calculateBearing(start, end)
  const traversed = [...points.slice(0, segIndex + 1), position]
  return { position, heading, traversed }
}

function computeSpeedKnots(scenario, progress, paused) {
  if (paused || scenario === SCENARIOS.SOS) return 0
  const profile = SIMULATED_SPEEDS[scenario] ?? SIMULATED_SPEEDS.NORMAL
  if (profile.max <= 0) return 0
  const halfRange = (profile.max - profile.min) / 2
  const mid = (profile.max + profile.min) / 2
  const speed = mid + Math.sin(progress * Math.PI * 6) * halfRange
  return Number(Math.max(profile.min, Math.min(profile.max, speed)).toFixed(1))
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

const INITIAL_AUTO_WEATHER = generateSimulatedWeatherStep(
  DEFAULT_AUTO_WEATHER_START_INDEX,
)
const INITIAL_WEATHER_EVAL = classifyWeatherRisk(
  INITIAL_AUTO_WEATHER,
  WEATHER_THRESHOLDS,
)

function App() {
  const [activeView, setActiveView] = useState('dashboard')
  const [sidebarOpen, setSidebarOpen] = useState(false)

  // Two distinct operating modes: AUTOMATIC (default) vs DEMO (manual testing)
  const [monitoringMode, setMonitoringMode] = useState('AUTOMATIC')

  // Browser connectivity status & unified last-known snapshot cache
  const [isOnline, setIsOnline] = useState(getInitialOnline)
  const [cachedSnapshot, setCachedSnapshot] = useState(() => loadLastSnapshot())
  const [lastSyncAt, setLastSyncAt] = useState(() => {
    const snap = loadLastSnapshot()
    return snap?.lastSyncAt || INITIAL_AUTO_WEATHER.timestamp
  })

  // Shared voyage lifecycle state
  const [activeVoyage, setActiveVoyage] = useState(() => loadActiveVoyage())
  const [completedVoyages, setCompletedVoyages] = useState(() => loadCompletedVoyages())
  const [lastSummary, setLastSummary] = useState(null)

  // Manual SOS state (controlled exclusively on the SOS page)
  const [sosActive, setSosActive] = useState(() => loadSavedSosActive())

  // Manual Demo / Test Mode scenario state (isolated from Automatic Mode)
  const [demoScenario, setDemoScenario] = useState(SCENARIOS.NORMAL)
  const [demoWeatherScenario, setDemoWeatherScenario] = useState('HIGH_WAVE')
  const [demoRouteOverride, setDemoRouteOverride] = useState(null)

  // Automatic simulated weather state (starts at High Waves / WARNING immediately)
  const [autoWeather, setAutoWeather] = useState(() => INITIAL_AUTO_WEATHER)

  // Dynamic route conflict / alternative guidance state
  const [routeRecommendation, setRouteRecommendation] = useState(null)
  const [suggestedAlternative, setSuggestedAlternative] = useState(null)
  const [conflictPaused, setConflictPaused] = useState(false)
  const [continuedMonitoring, setContinuedMonitoring] = useState(false)

  // Shared event history — seeds initial High-Wave WARNING exactly once
  const [events, setEvents] = useState(() => {
    const loaded = loadStoredEvents()
    if (loaded.length > 0) return loaded
    return [
      createVoyageEvent({
        id: 'initial-high-wave-warning',
        type: EVENT_TYPES.WEATHER_WARNING,
        message: `Initial simulated weather advisory (${INITIAL_WEATHER_EVAL.riskLevel}): ${INITIAL_AUTO_WEATHER.condition} — ${INITIAL_AUTO_WEATHER.waveHeightMeters.toFixed(1)} m waves, ${INITIAL_AUTO_WEATHER.windSpeedKmh} km/h wind, sea state: ${INITIAL_AUTO_WEATHER.seaState}.`,
        severity: risk4ToEventSeverity(INITIAL_WEATHER_EVAL.riskLevel),
        timestamp: INITIAL_AUTO_WEATHER.timestamp,
        vesselName: SIMULATED_VESSEL.name,
        scenario: 'AUTOMATIC',
      }),
    ]
  })

  // Shared vessel telemetry updated centrally in App.jsx (survives page navigation!)
  const [telemetry, setTelemetry] = useState(() => {
    const snap = loadLastSnapshot()
    const lat = snap?.vessel?.latitude ?? 9.892
    const lng = snap?.vessel?.longitude ?? 75.886
    return {
      position: [lat, lng],
      latitude: lat,
      longitude: lng,
      speedKnots: snap?.vessel?.speedKnots ?? 0,
      heading: snap?.vessel?.heading ?? 0,
      traversed: [[lat, lng]],
      routeProgress: 0,
      distanceTravelledKm: 0,
      distanceToRestrictedZoneKm: snap?.safety?.distanceToZoneKm ?? null,
      distanceToRestrictedZoneNm: null,
      nearestHazard: snap?.safety?.nearestHazard ?? null,
      risk: evaluateRisk([lat, lng], SCENARIOS.NORMAL, RESTRICTED_ZONE.coordinates, RISK_THRESHOLDS),
      hazardWarnings: [],
      timestamp: snap?.vessel?.updatedAt || INITIAL_AUTO_WEATHER.timestamp,
    }
  })

  // Centralized GPS simulation refs (never reset on sidebar page switches!)
  const progressRef = useRef(0)
  const distanceRef = useRef(0)
  const lastPosRef = useRef(null)
  const activeRouteKeyRef = useRef('')
  const breadcrumbPrefixRef = useRef([])

  // Transition tracking refs to prevent duplicate alerts or spurious cache bumps
  const prevZoneRiskRef = useRef(RISK_LEVELS_4.NORMAL)
  const prevWeatherRiskRef = useRef(INITIAL_WEATHER_EVAL.riskLevel)
  const activeHazardIdsRef = useRef(new Set())
  const altSuggestedStageRef = useRef(null)
  const voyageWarningCountRef = useRef(0)
  const voyageSosTriggeredRef = useRef(false)
  const weatherStepRef = useRef(DEFAULT_AUTO_WEATHER_START_INDEX)
  const lastCachedPosSigRef = useRef('')
  const lastCachedWeatherSigRef = useRef('')
  const lastCachedSafetySigRef = useRef('')
  const wasOnlineRef = useRef(isOnline)

  const activeVoyageRef = useRef(activeVoyage)
  const monitoringModeRef = useRef(monitoringMode)
  const sosActiveRef = useRef(sosActive)
  const isOnlineRef = useRef(isOnline)
  const continuedMonitoringRef = useRef(continuedMonitoring)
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
    isOnlineRef.current = isOnline
  }, [isOnline])

  useEffect(() => {
    continuedMonitoringRef.current = continuedMonitoring
  }, [continuedMonitoring])

  useEffect(() => {
    telemetryPosRef.current = { lat: telemetry.latitude, lng: telemetry.longitude }
  }, [telemetry.latitude, telemetry.longitude])

  // Persist event log, active voyage, and completed voyages safely
  useEffect(() => {
    saveStoredEvents(events)
  }, [events])

  useEffect(() => {
    saveActiveVoyage(activeVoyage)
  }, [activeVoyage])

  useEffect(() => {
    saveCompletedVoyages(completedVoyages)
  }, [completedVoyages])

  // Standardized event recorder with deduplication window
  const appendEvent = useCallback((evt) => {
    if (!evt) return
    setEvents((prev) => mergeUniqueEvent(prev, evt, 60000))
    if (evt.severity === RISK_LEVELS.WARNING || evt.severity === RISK_LEVELS.DANGER) {
      voyageWarningCountRef.current += 1
    }
  }, [])

  // Authoritative restricted zone adapter so AlertPanel evaluates the exact same Kochi zone
  const sharedRestrictedZones = useMemo(
    () => [polygonToZoneSummary(RESTRICTED_ZONE)],
    [],
  )

  // Effective scenario & active route
  const effectiveMapScenario = sosActive
    ? SCENARIOS.SOS
    : monitoringMode === 'DEMO'
      ? demoScenario
      : SCENARIOS.NORMAL

  const currentRoute = useMemo(() => {
    if (activeVoyage?.routeCoordinates?.length >= 1) {
      return activeVoyage.routeCoordinates
    }
    if (monitoringMode === 'DEMO' && demoRouteOverride?.length >= 1) {
      return demoRouteOverride
    }
    return SCENARIO_ROUTES[effectiveMapScenario] ?? SCENARIO_ROUTES.NORMAL
  }, [activeVoyage, monitoringMode, demoRouteOverride, effectiveMapScenario])

  const currentRouteMetrics = useMemo(
    () => buildRouteMetrics(currentRoute),
    [currentRoute],
  )

  const currentRouteKey = useMemo(
    () => `${activeVoyage?.id || 'demo'}|${effectiveMapScenario}|${currentRoute.length}|${currentRoute[0]?.[0]?.toFixed(4)}|${currentRoute[0]?.[1]?.toFixed(4)}|${currentRoute[currentRoute.length - 1]?.[0]?.toFixed(4)}`,
    [activeVoyage?.id, effectiveMapScenario, currentRoute],
  )

  // Effective current weather (starts at High Waves / WARNING immediately)
  const currentWeather = useMemo(() => {
    if (monitoringMode === 'DEMO') {
      return getSimulatedWeatherForScenario(demoWeatherScenario, {
        useCurrentTimestamp: false,
      })
    }
    return autoWeather
  }, [monitoringMode, demoWeatherScenario, autoWeather])

  const weatherEvaluation = useMemo(
    () => classifyWeatherRisk(currentWeather, WEATHER_THRESHOLDS),
    [currentWeather],
  )

  // Helper to commit a timestamped snapshot only when online
  const commitSnapshotIfOnline = useCallback((partial) => {
    if (!isOnlineRef.current) return
    const nextSnap = saveLastSnapshot(partial)
    setCachedSnapshot(nextSnap)
    if (nextSnap?.lastSyncAt) {
      setLastSyncAt(nextSnap.lastSyncAt)
    }
  }, [])

  // Evaluate dynamic alternative route STARTING EXACTLY from vessel's current GPS position
  const prepareDynamicRecommendation = useCallback((currentPos, isCritical, title, reason) => {
    const v = activeVoyageRef.current
    const plannedRoute = currentRoute
    const destination =
      v?.destinationCoordinates ||
      plannedRoute[plannedRoute.length - 1] ||
      ALTERNATIVE_SAFE_ROUTE.coordinates[ALTERNATIVE_SAFE_ROUTE.coordinates.length - 1]

    const result = buildDynamicAlternativeRoute({
      currentPosition: currentPos,
      destination,
      restrictedPolygon: RESTRICTED_ZONE.coordinates,
      hazards: ALL_UNDERWATER_HAZARDS,
      plannedRoute,
      safeCorridor: ALTERNATIVE_SAFE_ROUTE.coordinates,
      hazardClearanceKm: 0.45,
    })

    setSuggestedAlternative(result.isAvailable ? result.route : null)
    setRouteRecommendation({
      isCritical,
      title,
      reason,
      hasSafeAlternative: result.isAvailable,
      candidateRoute: result.isAvailable ? result.route : null,
      exitedPolygon: result.exitedPolygon,
      originPosition: currentPos,
      safetyNote: result.reason,
    })

    const stage = isCritical ? 'CRITICAL' : 'CAUTION'
    if (altSuggestedStageRef.current !== stage) {
      altSuggestedStageRef.current = stage
      appendEvent(
        createVoyageEvent({
          type: EVENT_TYPES.ALTERNATIVE_ROUTE_SUGGESTED,
          message: result.isAvailable
            ? `Suggested dynamic alternative route starting from vessel position (${formatCoordinates({ lat: currentPos[0], lng: currentPos[1] })}). Awaiting fisher confirmation.`
            : `No verified alternative route available from current position: ${result.reason}`,
          severity: isCritical ? RISK_LEVELS.DANGER : RISK_LEVELS.WARNING,
          vesselName: v?.vesselName || SIMULATED_VESSEL.name,
          coordinates: formatCoordinates({ lat: currentPos[0], lng: currentPos[1] }),
          scenario: monitoringModeRef.current === 'DEMO' ? 'DEMO' : 'AUTOMATIC',
        }),
      )
    }
  }, [appendEvent, currentRoute])

  const isMapPaused =
    sosActive ||
    conflictPaused ||
    Boolean(lastSummary && !activeVoyage)

  // Process a single centralized GPS simulation frame
  const processGpsFrame = useCallback((prog, pausedNow) => {
    const sample = sampleRoute(currentRouteMetrics, prog)
    const speedKnots = computeSpeedKnots(effectiveMapScenario, prog, pausedNow)
    const risk = evaluateRisk(
      sample.position,
      effectiveMapScenario,
      RESTRICTED_ZONE.coordinates,
      RISK_THRESHOLDS,
    )
    const hazardEval = evaluateUnderwaterHazards(
      sample.position,
      ALL_UNDERWATER_HAZARDS,
      RISK_THRESHOLDS.hazardWarningKm,
    )
    const nowIso = new Date().toISOString()

    if (lastPosRef.current && !pausedNow) {
      const delta = calculateDistance(lastPosRef.current, sample.position, 'km')
      if (Number.isFinite(delta) && delta < 5) {
        distanceRef.current += delta
      }
    }
    lastPosRef.current = sample.position

    const combinedTraversed =
      breadcrumbPrefixRef.current.length > 0
        ? [...breadcrumbPrefixRef.current, ...sample.traversed]
        : sample.traversed

    const payload = {
      latitude: Number(sample.position[0].toFixed(6)),
      longitude: Number(sample.position[1].toFixed(6)),
      position: sample.position,
      speedKnots,
      heading: Math.round(sample.heading),
      traversed: combinedTraversed,
      routeProgress: prog,
      distanceTravelledKm: Number(distanceRef.current.toFixed(2)),
      risk,
      distanceToRestrictedZoneKm: Number.isFinite(risk.distanceToZoneKm)
        ? Number(risk.distanceToZoneKm.toFixed(2))
        : null,
      distanceToRestrictedZoneNm: Number.isFinite(risk.distanceToZoneNm)
        ? Number(risk.distanceToZoneNm.toFixed(2))
        : null,
      nearestHazard: hazardEval.nearestHazard || null,
      hazardWarnings: hazardEval.warnings || [],
      timestamp: nowIso,
    }

    setTelemetry(payload)

    const v = activeVoyageRef.current
    const vName = v?.vesselName || SIMULATED_VESSEL.name
    const coordStr = formatCoordinates({ lat: payload.latitude, lng: payload.longitude })
    const modeTag = monitoringModeRef.current === 'DEMO' ? 'DEMO' : 'AUTOMATIC'

    const nextZoneRisk = risk.isInsideZone
      ? RISK_LEVELS_4.CRITICAL
      : risk.isNearZone
        ? RISK_LEVELS_4.CAUTION
        : RISK_LEVELS_4.NORMAL
    const nextHazardRisk =
      hazardEval.warnings.length > 0 ? RISK_LEVELS_4.CAUTION : RISK_LEVELS_4.NORMAL

    // Cache full vessel/safety/voyage snapshot only when online & values genuinely changed
    const posSig = `${payload.latitude.toFixed(5)}|${payload.longitude.toFixed(5)}|${payload.speedKnots}|${payload.heading}`
    const safetySig = `${nextZoneRisk}|${nextHazardRisk}|${payload.nearestHazard?.id || ''}|${payload.hazardWarnings.length}`

    if (isOnlineRef.current && (lastCachedPosSigRef.current !== posSig || lastCachedSafetySigRef.current !== safetySig)) {
      lastCachedPosSigRef.current = posSig
      lastCachedSafetySigRef.current = safetySig
      saveLastKnownPosition({ lat: payload.latitude, lng: payload.longitude }, nowIso)

      const combinedNow = combineOverallRisk({
        gpsRiskLevel: nextZoneRisk,
        hazardRiskLevel: nextHazardRisk,
        weatherRiskLevel: prevWeatherRiskRef.current,
        sosActive: sosActiveRef.current,
      })

      commitSnapshotIfOnline({
        vessel: {
          vesselName: vName,
          fisherName: v?.fisherName || null,
          originName: v?.originName || 'Coastal Corridor Start (Simulated)',
          destinationName: v?.destinationName || 'Coastal Corridor End (Simulated)',
          latitude: payload.latitude,
          longitude: payload.longitude,
          speedKnots: payload.speedKnots,
          heading: payload.heading,
          voyageStatus: sosActiveRef.current
            ? 'SOS Active (Manual Sim)'
            : v
              ? 'Active Voyage'
              : combinedNow.overallRisk,
          updatedAt: nowIso,
          source: 'Cached simulated GPS',
        },
        safety: {
          overallRiskLevel: combinedNow.overallRisk,
          gpsRiskLevel: combinedNow.gpsRisk,
          restrictedZoneRiskLevel: nextZoneRisk,
          weatherRiskLevel: prevWeatherRiskRef.current,
          restrictedZoneStatus: risk.label || nextZoneRisk,
          distanceToZoneKm: payload.distanceToRestrictedZoneKm,
          nearestHazard: payload.nearestHazard,
          activeWarnings:
            (nextZoneRisk !== RISK_LEVELS_4.NORMAL ? 1 : 0) +
            (prevWeatherRiskRef.current !== RISK_LEVELS_4.NORMAL ? 1 : 0) +
            payload.hazardWarnings.length,
          updatedAt: nowIso,
          source: 'Cached simulated safety evaluation',
        },
        voyage: {
          activeVoyageId: v?.id || null,
          plannedDeparture: v?.plannedDeparture || null,
          routeMode: v?.routeMode || 'PLANNED',
          routeCoordinates: currentRoute,
          lastKnownPosition: { lat: payload.latitude, lng: payload.longitude },
          updatedAt: nowIso,
          source: 'Cached voyage state',
        },
        lastSyncAt: nowIso,
      })
    }

    // State transition logging & conflict handling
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
        altSuggestedStageRef.current = null
        setRouteRecommendation(null)
        setSuggestedAlternative(null)
        setContinuedMonitoring(false)
        setConflictPaused(false)
      }
      prevZoneRiskRef.current = nextZoneRisk
    }

    if (
      nextZoneRisk === RISK_LEVELS_4.CRITICAL &&
      !continuedMonitoringRef.current &&
      !sosActiveRef.current &&
      activeVoyageRef.current?.routeMode !== 'ALTERNATIVE'
    ) {
      setConflictPaused(true)
      prepareDynamicRecommendation(
        sample.position,
        true,
        'Restricted Zone Entry Detected',
        `${vName} has entered ${RESTRICTED_ZONE.name}. Route progression is paused; dynamic alternative route computed from current coordinates.`,
      )
    } else if (
      nextZoneRisk === RISK_LEVELS_4.CAUTION &&
      !continuedMonitoringRef.current &&
      !sosActiveRef.current &&
      activeVoyageRef.current?.routeMode !== 'ALTERNATIVE'
    ) {
      prepareDynamicRecommendation(
        sample.position,
        false,
        'Approaching Restricted Maritime Zone',
        `${vName} is ${payload.distanceToRestrictedZoneKm ?? 'N/A'} km from ${RESTRICTED_ZONE.name}. Dynamic alternative route starts at your current coordinates.`,
      )
    }

    // Automatic underwater hazard proximity detection with deduplication
    const currentHazardIds = new Set()
    for (const haz of hazardEval.warnings) {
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
    activeHazardIdsRef.current = currentHazardIds
  }, [appendEvent, commitSnapshotIfOnline, currentRoute, currentRouteMetrics, effectiveMapScenario, prepareDynamicRecommendation])

  // Single centralized GPS simulation interval (persists seamlessly across all sidebar tabs!)
  useEffect(() => {
    if (activeRouteKeyRef.current !== currentRouteKey) {
      activeRouteKeyRef.current = currentRouteKey
      progressRef.current = 0
      lastPosRef.current = null
    }

    const durationMs = LOOP_DURATION_MS[effectiveMapScenario] ?? LOOP_DURATION_MS.NORMAL
    const step =
      effectiveMapScenario !== SCENARIOS.SOS && durationMs > 0
        ? GPS_INTERVAL_MS / durationMs
        : 0

    const initTimer = window.setTimeout(() => {
      processGpsFrame(progressRef.current, isMapPaused)
    }, 0)

    if (isMapPaused || step <= 0) {
      return () => window.clearTimeout(initTimer)
    }

    const intervalId = window.setInterval(() => {
      progressRef.current = (progressRef.current + step) % 1
      processGpsFrame(progressRef.current, false)
    }, GPS_INTERVAL_MS)

    return () => {
      window.clearTimeout(initTimer)
      window.clearInterval(intervalId)
    }
  }, [currentRouteKey, effectiveMapScenario, isMapPaused, processGpsFrame])

  // Track browser connectivity (ONLINE / OFFLINE) with clean listener teardown
  useEffect(() => {
    if (typeof window === 'undefined') return undefined

    const handleOnline = () => {
      if (wasOnlineRef.current) return
      wasOnlineRef.current = true
      setIsOnline(true)
      const nowIso = new Date().toISOString()

      const v = activeVoyageRef.current
      const recoveredSnap = saveLastSnapshot({
        vessel: {
          vesselName: v?.vesselName || SIMULATED_VESSEL.name,
          fisherName: v?.fisherName || null,
          originName: v?.originName || null,
          destinationName: v?.destinationName || null,
          latitude: telemetryPosRef.current.lat,
          longitude: telemetryPosRef.current.lng,
          updatedAt: nowIso,
          source: 'Simulated GPS (resumed online)',
        },
        weather: {
          condition: currentWeather.condition,
          stageLabel: currentWeather.stageLabel || currentWeather.name,
          windSpeedKmh: currentWeather.windSpeedKmh,
          waveHeightMeters: currentWeather.waveHeightMeters,
          seaState: currentWeather.seaState,
          riskLevel: classifyWeatherRisk(currentWeather, WEATHER_THRESHOLDS).riskLevel,
          updatedAt: nowIso,
          source: 'Simulated weather (resumed online)',
        },
        lastSyncAt: nowIso,
      })
      setCachedSnapshot(recoveredSnap)
      setLastSyncAt(nowIso)

      appendEvent(
        createVoyageEvent({
          type: EVENT_TYPES.CONNECTION_RESTORED,
          message:
            'Browser network connectivity restored. Fresh simulated snapshots resumed (browser status only; not verified server reachability).',
          severity: RISK_LEVELS.NORMAL,
          timestamp: nowIso,
          vesselName: v?.vesselName || SIMULATED_VESSEL.name,
          coordinates: formatCoordinates(telemetryPosRef.current),
        }),
      )
    }

    const handleOffline = () => {
      if (!wasOnlineRef.current) return
      wasOnlineRef.current = false
      setIsOnline(false)
      setCachedSnapshot(loadLastSnapshot())

      appendEvent(
        createVoyageEvent({
          type: EVENT_TYPES.CONNECTION_LOST,
          message:
            'Browser network connectivity lost. Showing last-known cached vessel, weather, and safety information.',
          severity: RISK_LEVELS.WARNING,
          timestamp: new Date().toISOString(),
          vesselName: activeVoyageRef.current?.vesselName || SIMULATED_VESSEL.name,
          coordinates: formatCoordinates(telemetryPosRef.current),
        }),
      )
    }

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [appendEvent, currentWeather])

  // Cache weather snapshot only when weather values genuinely change
  useEffect(() => {
    if (!isOnline || !currentWeather) return
    const sig = `${currentWeather.id}|${currentWeather.waveHeightMeters}|${currentWeather.windSpeedKmh}|${currentWeather.condition}|${weatherEvaluation.riskLevel}`
    if (lastCachedWeatherSigRef.current === sig) return
    lastCachedWeatherSigRef.current = sig

    const updatedAt = currentWeather.timestamp || new Date().toISOString()
    saveLastWeather(currentWeather, updatedAt)
    const nextSnap = saveLastSnapshot({
      weather: {
        condition: currentWeather.condition,
        stageLabel: currentWeather.stageLabel || currentWeather.name,
        windSpeedKmh: currentWeather.windSpeedKmh,
        waveHeightMeters: currentWeather.waveHeightMeters,
        seaState: currentWeather.seaState,
        riskLevel: weatherEvaluation.riskLevel,
        updatedAt,
        source: SIMULATED_DATA_LABEL,
      },
      lastSyncAt: updatedAt,
    })
    const timer = window.setTimeout(() => {
      setCachedSnapshot(nextSnap)
      setLastSyncAt(updatedAt)
    }, 0)
    return () => window.clearTimeout(timer)
  }, [isOnline, currentWeather, weatherEvaluation.riskLevel])

  // Dynamic Automatic Simulated Weather Engine (single deterministic interval)
  useEffect(() => {
    if (monitoringMode !== 'AUTOMATIC' || !activeVoyage) {
      return undefined
    }

    const intervalId = window.setInterval(() => {
      const nextStep = weatherStepRef.current + 1
      weatherStepRef.current = nextStep
      const nowIso = new Date().toISOString()
      const nextWeather = generateSimulatedWeatherStep(nextStep, nowIso)

      setAutoWeather(nextWeather)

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
              message: `Weather escalated (${prevRisk} → ${nextRisk}): ${nextWeather.condition} — ${nextWeather.waveHeightMeters.toFixed(1)} m waves, ${nextWeather.windSpeedKmh} km/h wind, sea state: ${nextWeather.seaState}.`,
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
              message: `Weather improved (${prevRisk} → ${nextRisk}): ${nextWeather.condition} — ${nextWeather.waveHeightMeters.toFixed(1)} m waves, ${nextWeather.windSpeedKmh} km/h wind, sea state: ${nextWeather.seaState}.`,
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

    return () => window.clearInterval(intervalId)
  }, [monitoringMode, activeVoyage, appendEvent])

  // Start a new voyage (stores validated planned departure & resets route/metrics cleanly)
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

    const initialW = generateSimulatedWeatherStep(
      DEFAULT_AUTO_WEATHER_START_INDEX,
      startedAt,
    )
    const initialWEval = classifyWeatherRisk(initialW, WEATHER_THRESHOLDS)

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

    progressRef.current = 0
    distanceRef.current = 0
    lastPosRef.current = origin.coordinates
    breadcrumbPrefixRef.current = []
    prevZoneRiskRef.current = RISK_LEVELS_4.NORMAL
    prevWeatherRiskRef.current = initialWEval.riskLevel
    activeHazardIdsRef.current.clear()
    altSuggestedStageRef.current = null
    voyageWarningCountRef.current = initialWEval.riskLevel !== RISK_LEVELS_4.NORMAL ? 1 : 0
    voyageSosTriggeredRef.current = sosActive
    weatherStepRef.current = DEFAULT_AUTO_WEATHER_START_INDEX

    setDemoRouteOverride(null)
    setAutoWeather(initialW)
    setContinuedMonitoring(false)
    setConflictPaused(false)
    setRouteRecommendation(null)
    setSuggestedAlternative(null)
    setLastSummary(null)
    setActiveVoyage(nextVoyage)

    const depNote = plannedDeparture
      ? ` Planned departure: ${formatTimestamp(plannedDeparture)}.`
      : ''

    appendEvent(
      createVoyageEvent({
        type: EVENT_TYPES.VOYAGE_STARTED,
        message: `Voyage started by ${fisherName}: ${origin.name} → ${destination.name}.${depNote} Automatic GPS & simulated weather monitoring engaged.`,
        severity: RISK_LEVELS.NORMAL,
        timestamp: startedAt,
        vesselName,
        coordinates: formatCoordinates({ lat: origin.coordinates[0], lng: origin.coordinates[1] }),
        scenario: monitoringMode,
      }),
    )

    if (initialWEval.riskLevel !== RISK_LEVELS_4.NORMAL) {
      appendEvent(
        createVoyageEvent({
          id: `voyage-init-wx-${nextVoyage.id}`,
          type: EVENT_TYPES.WEATHER_WARNING,
          message: `Initial simulated weather advisory (${initialWEval.riskLevel}): ${initialW.condition} — ${initialW.waveHeightMeters.toFixed(1)} m waves, ${initialW.windSpeedKmh} km/h wind, sea state: ${initialW.seaState}.`,
          severity: risk4ToEventSeverity(initialWEval.riskLevel),
          timestamp: startedAt,
          vesselName,
          coordinates: formatCoordinates({ lat: origin.coordinates[0], lng: origin.coordinates[1] }),
          scenario: monitoringMode,
        }),
      )
    }
  }, [activeVoyage, appendEvent, demoScenario, monitoringMode, sosActive])

  // Complete the active voyage & save summary (including planned departure)
  const handleCompleteVoyage = useCallback(() => {
    if (!activeVoyage) return

    const completionTime = new Date().toISOString()
    const summary = {
      id: `summary-${activeVoyage.id}`,
      vesselName: activeVoyage.vesselName,
      fisherName: activeVoyage.fisherName,
      originName: activeVoyage.originName,
      destinationName: activeVoyage.destinationName,
      plannedDeparture: activeVoyage.plannedDeparture || null,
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
    setDemoRouteOverride(null)
    breadcrumbPrefixRef.current = []
    altSuggestedStageRef.current = null
    setRouteRecommendation(null)
    setSuggestedAlternative(null)
    setConflictPaused(false)
    setContinuedMonitoring(false)

    if (nextMode === 'AUTOMATIC') {
      setDemoScenario(SCENARIOS.NORMAL)
      setDemoWeatherScenario('HIGH_WAVE')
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

  // Demo scenario selection on Voyage Map (NORMAL | RESTRICTED_ZONE | HIGH_WAVE)
  const handleDemoScenarioChange = useCallback((nextScenario) => {
    if (nextScenario === SCENARIOS.SOS) return // SOS stays strictly manual on the SOS page!
    setMonitoringMode('DEMO')
    setDemoScenario(nextScenario)
    setDemoRouteOverride(null)
    breadcrumbPrefixRef.current = []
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
          message: 'DEMO MODE: HIGH_WAVE scenario activated (simulated wave height 2.8 m, wind 28 km/h).',
          severity: RISK_LEVELS.WARNING,
          vesselName: activeVoyage?.vesselName || SIMULATED_VESSEL.name,
          scenario: nextScenario,
        }),
      )
    } else if (nextScenario === SCENARIOS.NORMAL) {
      setDemoWeatherScenario('NORMAL')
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
  }, [activeVoyage, appendEvent])

  // Accept dynamic alternative route — vessel CONTINUES FROM ITS EXACT CURRENT POSITION!
  const handleAcceptAlternative = useCallback(() => {
    if (!routeRecommendation?.candidateRoute) return

    const detour = routeRecommendation.candidateRoute
    // Preserve prior travelled breadcrumb history so the map shows the complete track
    breadcrumbPrefixRef.current = Array.isArray(telemetry.traversed)
      ? [...telemetry.traversed]
      : []
    progressRef.current = 0
    lastPosRef.current = detour[0]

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
    } else {
      setDemoRouteOverride(detour)
    }

    appendEvent(
      createVoyageEvent({
        type: EVENT_TYPES.ALTERNATIVE_ROUTE_ACCEPTED,
        message: `Operator accepted dynamic alternative route starting from ${formatCoordinates({ lat: detour[0][0], lng: detour[0][1] })}. Vessel resumed forward along detour.`,
        severity: RISK_LEVELS.NORMAL,
        vesselName: activeVoyage?.vesselName || SIMULATED_VESSEL.name,
        coordinates: formatCoordinates({ lat: detour[0][0], lng: detour[0][1] }),
        scenario: monitoringMode,
      }),
    )
  }, [activeVoyage, appendEvent, monitoringMode, routeRecommendation, telemetry.traversed])

  const handleContinueMonitoring = useCallback(() => {
    setContinuedMonitoring(true)
    setConflictPaused(false)
    setRouteRecommendation(null)
  }, [])

  // Manual SOS state sync (controlled ONLY from SOSPanel on the SOS page)
  const handleSosStateChange = useCallback((isActive) => {
    setSosActive(isActive)
    if (isActive) {
      voyageSosTriggeredRef.current = true
    }
  }, [])

  // Separate GPS, Hazard, Weather, and Combined Overall Vessel Risk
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

  const polygonRiskWithTime = useMemo(
    () => ({ ...telemetry.risk, timestamp: telemetry.timestamp }),
    [telemetry.risk, telemetry.timestamp],
  )

  const voyageMapElement = (
    <VoyageMap
      scenario={effectiveMapScenario}
      activeVoyage={activeVoyage}
      routeOverride={currentRoute}
      suggestedAlternative={suggestedAlternative}
      isPaused={isMapPaused}
      externalTelemetry={telemetry}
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
          cachedSnapshot={cachedSnapshot}
          riskSummary={riskSummary}
          hazardWarningKm={RISK_THRESHOLDS.hazardWarningKm}
          restrictedZones={sharedRestrictedZones}
          polygonRisk={polygonRiskWithTime}
          hazardWarnings={telemetry.hazardWarnings || []}
          events={events}
          completedVoyages={completedVoyages}
          mapDemoScenarios={MAP_DEMO_SCENARIOS}
          activeScenario={effectiveMapScenario}
          demoScenario={demoScenario}
          onDemoScenarioChange={handleDemoScenarioChange}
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
