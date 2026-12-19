import React from 'react'

function NavIcon({ name }) {
  switch (name) {
    case 'dashboard':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="14" width="7" height="7" rx="1.5" />
          <rect x="3" y="14" width="7" height="7" rx="1.5" />
        </svg>
      )
    case 'voyage-map':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21" />
          <line x1="9" y1="3" x2="9" y2="18" />
          <line x1="15" y1="6" x2="15" y2="21" />
        </svg>
      )
    case 'alerts':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
      )
    case 'sos':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z" />
          <line x1="12" y1="9" x2="12" y2="13" />
          <line x1="12" y1="17" x2="12.01" y2="17" />
        </svg>
      )
    case 'history':
    default:
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <polyline points="12 7 12 12 15.5 14" />
        </svg>
      )
  }
}

export default function Sidebar({
  navItems,
  activeView,
  onSelectView,
  activeScenario,
  alertCount = 0,
  isOpen = false,
  onClose,
}) {
  const isSosActive = activeScenario === 'SOS'

  const handleSelect = (id) => {
    onSelectView(id)
    if (onClose) onClose()
  }

  return (
    <>
      {isOpen && (
        <div
          className="sidebar-backdrop"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        className={`sidebar ${isOpen ? 'sidebar--open' : ''}`}
        aria-label="Primary navigation"
      >
        <div className="sidebar__brand">
          <div className="sidebar__logo" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="9" />
              <polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76" />
            </svg>
          </div>
          <div className="sidebar__brand-text">
            <span className="sidebar__brand-name">BlueWatch</span>
            <span className="sidebar__brand-sub">Maritime Safety</span>
          </div>
          <button
            type="button"
            className="sidebar__close-btn"
            onClick={onClose}
            aria-label="Close navigation menu"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        <div className="sidebar__section-label">Operations</div>

        <nav className="sidebar__nav">
          {navItems.map((item) => {
            const isActive = activeView === item.id
            const showAlertBadge = item.id === 'alerts' && alertCount > 0
            const showSosBadge = item.id === 'sos' && isSosActive

            return (
              <button
                key={item.id}
                type="button"
                className={`sidebar__link ${isActive ? 'sidebar__link--active' : ''} ${showSosBadge ? 'sidebar__link--sos' : ''}`}
                onClick={() => handleSelect(item.id)}
                aria-current={isActive ? 'page' : undefined}
              >
                <span className="sidebar__link-icon">
                  <NavIcon name={item.id} />
                </span>
                <span className="sidebar__link-label">{item.label}</span>
                {showAlertBadge && (
                  <span className="sidebar__badge" aria-label={`${alertCount} active simulated alerts`}>
                    {alertCount}
                  </span>
                )}
                {showSosBadge && (
                  <span className="sidebar__badge sidebar__badge--sos">
                    SOS
                  </span>
                )}
              </button>
            )
          })}
        </nav>

        <div className="sidebar__footer">
          <div className="sidebar__sim-card">
            <div className="sidebar__sim-dot" aria-hidden="true" />
            <div className="sidebar__sim-content">
              <span className="sidebar__sim-title">Demo Simulation Mode</span>
              <span className="sidebar__sim-text">Sample telemetry only. Not connected to live vessel feeds.</span>
            </div>
          </div>
        </div>
      </aside>
    </>
  )
}
