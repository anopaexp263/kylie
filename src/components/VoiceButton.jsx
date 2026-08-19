import { PHASE } from '../constants'

/**
 * The big glowing microphone button.
 * - idle:     mic icon, soft glow ring
 * - listening: bright ring + "stop" affordance
 * - thinking:  disabled, spinner
 * - speaking:  stop icon — tapping interrupts Kylie
 */

function MicIcon() {
  return (
    <svg viewBox="0 0 24 24" width="34" height="34" fill="none" aria-hidden="true">
      <rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor" />
      <path
        d="M5 11a7 7 0 0 0 14 0M12 18v3"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  )
}

function StopIcon() {
  return (
    <svg viewBox="0 0 24 24" width="26" height="26" fill="none" aria-hidden="true">
      <rect x="7" y="7" width="10" height="10" rx="2.4" fill="currentColor" />
    </svg>
  )
}

export function VoiceButton({ phase, onPress }) {
  const disabled = phase === PHASE.THINKING || phase === PHASE.LOADING || phase === PHASE.BOOT

  const label =
    phase === PHASE.LISTENING
      ? 'Stop listening'
      : phase === PHASE.SPEAKING
        ? 'Stop Kylie'
        : phase === PHASE.THINKING || phase === PHASE.LOADING
          ? 'Kylie is thinking'
          : 'Start talking to Kylie'

  return (
    <div className={`vb state-${phase}`}>
      <button
        type="button"
        className="vb-ring"
        onClick={onPress}
        disabled={disabled}
        aria-label={label}
        aria-pressed={phase === PHASE.LISTENING ? true : undefined}
      >
        <span className="vb-ring__halo" aria-hidden="true" />
        <span className="vb-ring__core" aria-hidden="true">
          {phase === PHASE.SPEAKING ? <StopIcon /> : <MicIcon />}
        </span>
      </button>
    </div>
  )
}
