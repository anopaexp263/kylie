import { PHASE } from '../constants'

/**
 * Secondary controls: View Chat and New Session.
 * Deliberately quiet so the voice experience stays the hero.
 */
export function SessionControls({ phase, onViewChat, onNewSession, disabled }) {
  const busy = phase === PHASE.THINKING || phase === PHASE.LOADING || phase === PHASE.BOOT
  return (
    <div className="session-controls">
      <button
        type="button"
        className="pill-btn"
        onClick={onViewChat}
        disabled={busy || disabled}
      >
        <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
          <path
            d="M4 6h16M4 12h16M4 18h10"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
        View Chat
      </button>
      <button
        type="button"
        className="pill-btn"
        onClick={onNewSession}
        disabled={busy || disabled}
      >
        <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
          <path
            d="M12 5v14M5 12h14"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
        New Session
      </button>
    </div>
  )
}
