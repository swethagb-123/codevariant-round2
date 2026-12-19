import React from 'react'

const RISK_TONE = {
  NORMAL: 'normal',
  CAUTION: 'caution',
  WARNING: 'warning',
  CRITICAL: 'critical',
  DANGER: 'critical',
}

export default function Topbar({
  title = 'Maritime Safety & Voyage Monitoring Platform',
  activeViewLabel = 'Dashboard',
  vesselName,
  vesselStatus,
  overallRisk = 'NORMAL',
  monitoringMode = 'AUTOMATIC',
  isOnline = true,
  lastUpdatedLabel,
  onMenuToggle,
}) {
  const tone = RISK_TONE[overallRisk] || 'normal'
  const isDemo = monitoringMode === 'DEMO'

  return (
    <header className="topbar">
      <div className="topbar__left">
        <button
          type="button"
          className="topbar__menu-btn"
          onClick={onMenuToggle}
          aria-label="Open navigation menu"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <line x1="3" y1="6" x2="21" y2="6" />
            <line x1="3" y1="12" x2="21" y2="12" />
            <line x1="3" y1="18" x2="21" y2="18" />
          </svg>
        </button>

        <div className="topbar__titles">
          <div className="topbar__breadcrumb">
            <span>{activeViewLabel}</span>
            {vesselName && (
              <>
                <span className="topbar__divider" aria-hidden="true">/</span>
                <span className="topbar__vessel-ref">{vesselName} (Simulated)</span>
              </>
            )}
          </div>
          <h1 className="topbar__title">{title}</h1>
        </div>
      </div>

      <div className="topbar__right">
        <span
          className={`mode-pill ${isDemo ? 'mode-pill--demo' : 'mode-pill--auto'}`}
          title={isDemo ? 'Manual scenario testing active' : 'Continuous automatic GPS and weather risk monitoring active'}
        >
          {isDemo ? 'DEMO / TEST MODE' : 'AUTO MONITORING'}
        </span>

        <span
          className={`conn-pill ${isOnline ? 'conn-pill--online' : 'conn-pill--offline'}`}
          title="Browser network status only — does not confirm satellite or maritime radio connectivity"
        >
          <span className="conn-pill__dot" aria-hidden="true" />
          {isOnline ? 'ONLINE' : 'OFFLINE'}
        </span>

        <span className="topbar__sim-pill" title="All GPS and weather values are simulated sample data">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="9" />
            <line x1="12" y1="8" x2="12" y2="12" />
            <line x1="12" y1="16" x2="12.01" y2="16" />
          </svg>
          Simulated
        </span>

        <div
          className={`status-pill status-pill--${tone}`}
          role="status"
          aria-live="polite"
        >
          <span className="status-pill__dot" aria-hidden="true" />
          <span className="status-pill__label">
            <span className="status-pill__prefix">Overall Risk:</span> {vesselStatus}
          </span>
        </div>

        {lastUpdatedLabel && (
          <div className="topbar__timestamp">
            <span className="topbar__timestamp-label">{isOnline ? 'Updated' : 'Cached'}</span>
            <span className="topbar__timestamp-value">{lastUpdatedLabel}</span>
          </div>
        )}
      </div>
    </header>
  )
}
