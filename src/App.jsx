import { useCallback, useEffect, useRef, useState } from 'react'
import { PHASE, STATUS_TEXT, APP_NAME, TAGLINE, APP_VERSION } from './constants'
import { getDiagnostics } from './diagnostics'
import { useAI } from './hooks/useAI'
import { useVoice } from './hooks/useVoice'
import { useSession } from './hooks/useSession'
import { Cloud } from './components/Cloud'
import { VoiceButton } from './components/VoiceButton'
import { Waveform } from './components/Waveform'
import { ChatView } from './components/ChatView'
import { Settings } from './components/Settings'
import { SessionControls } from './components/SessionControls'
import { CompatibilityScreen } from './components/CompatibilityScreen'
import { ConfirmDialog } from './components/ConfirmDialog'
import { Toast } from './components/Toast'
import { getModelPreset } from './ai/modelConfig'
import { getStorageEstimate, requestPersistentStorage } from './ai/model'
import { EngineError } from './ai/inference'

const SETTINGS_KEY = 'kylie:settings:v1'

function loadSettings() {
  const defaults = {
    voiceURI: '',
    rate: 1.05,
    volume: 1,
    lang: 'en-US',
    modelId: 'Qwen2.5-1.5B-Instruct-q4f16_1-MLC'
  }
  try {
    const raw = localStorage.getItem(SETTINGS_KEY)
    if (raw) return { ...defaults, ...JSON.parse(raw) }
  } catch {
    /* corrupt settings — start fresh */
  }
  return defaults
}

function ModelErrorScreen({ error, onRetry }) {
  return (
    <div className="compat">
      <div className="compat-cloud" aria-hidden="true">
        <div className="compat-cloud-dot" />
      </div>
      <h1 className="compat-title">Kylie couldn't start the local AI.</h1>
      <p className="compat-body">
        Check that your browser supports WebGPU and try again. If your device
        is short on memory, try closing other tabs first.
      </p>
      <button type="button" className="btn btn--primary" onClick={onRetry}>
        Try again
      </button>
      {import.meta.env.DEV && (
        <details className="compat-details">
          <summary>Technical details (dev)</summary>
          <pre>{String(error ?? '')}</pre>
        </details>
      )}
    </div>
  )
}

/**
 * Shown when the GPU device is permanently lost (DXGI_ERROR_DEVICE_HUNG on
 * Windows, similar failures elsewhere). WebLLM keeps throwing on a disposed
 * engine, so the only sensible action is to reload the model — never to
 * retry the same generation.
 */
function DeviceLostOverlay({ ai, onRecover }) {
  const isLoading = ai.status === 'loading'
  const isReady = ai.status === 'ready'
  return (
    <div className="compat">
      <div className="compat-cloud" aria-hidden="true">
        <div className="compat-cloud-dot" />
      </div>
      <h1 className="compat-title">Your device lost its AI handle.</h1>
      <p className="compat-body">
        This usually means the GPU ran out of memory or another app crashed
        while Kylie was using it. Kylie doesn't have any persistent state, so
        restarting her is safe — your conversation will be cleared.
      </p>
      <ul className="compat-tips">
        <li>Close other GPU-heavy tabs (games, 3D editors, other AI chats).</li>
        <li>Reload Kylie from <strong>Settings → AI model → Fast</strong> (0.5B) to use less memory.</li>
        <li>If the same error keeps happening, your GPU may be overheating or underpowered for any local LLM.</li>
      </ul>
      <button
        type="button"
        className="btn btn--primary"
        onClick={onRecover}
        disabled={isLoading}
      >
        {isLoading
          ? `Restarting ${getModelPreset(ai.modelId).label}…`
          : isReady
            ? 'Ready — back to Kylie'
            : 'Restart Kylie'}
      </button>
      {import.meta.env.DEV && (
        <details className="compat-details">
          <summary>Technical details (dev)</summary>
          <pre>{ai.loadError ?? ''}</pre>
        </details>
      )}
    </div>
  )
}

export default function App() {
  const [phase, setPhase] = useState(PHASE.BOOT)
  const [settings, setSettings] = useState(loadSettings)
  const [diagnostics, setDiagnostics] = useState(null)
  const [toast, setToast] = useState(null)
  const [chatOpen, setChatOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [confirmNew, setConfirmNew] = useState(false)
  const [transcript, setTranscript] = useState('')
  const [lastUserText, setLastUserText] = useState('')
  const [draft, setDraft] = useState('')
  const [typeText, setTypeText] = useState('')
  const [storageEstimate, setStorageEstimate] = useState(null)
  // When the engine hits a fatal GPU/device-lost error we show a recovery
  // overlay and disable the main UI until the user restarts Kylie.
  const [deviceLost, setDeviceLost] = useState(false)
  // Sticky flag: once a generation fails, do NOT send more messages until
  // either recovery succeeds or the user starts a New Session.
  const generationDisabledRef = useRef(false)
  const typeRef = useRef(null)

  const session = useSession()
  const ai = useAI()

  // Mirrors so imperative callbacks always see fresh values.
  const phaseRef = useRef(phase)
  phaseRef.current = phase
  const aiStatusRef = useRef(ai.status)
  aiStatusRef.current = ai.status
  const busyRef = useRef(false)
  const bootedRef = useRef(false)
  const toastTimerRef = useRef(null)

  const showToast = useCallback((message, type = 'info', ms = 4200) => {
    setToast({ message, type })
    clearTimeout(toastTimerRef.current)
    toastTimerRef.current = setTimeout(() => setToast(null), ms)
  }, [])

  // ---------- recovery ----------
  const recover = useCallback(async () => {
    setDeviceLost(false)
    generationDisabledRef.current = false
    session.clear()
    const ok = await ai.recover()
    if (ok) setPhase(PHASE.IDLE)
  }, [ai, session])

  // ---------- conversation pipeline ----------
  const handleUserText = useCallback(
    async (text, { fromMic = false } = {}) => {
      const clean = (text || '').trim()
      setTranscript('')

      if (!fromMic) {
        if (phaseRef.current === PHASE.LISTENING) voice.cancelListening()
        if (phaseRef.current === PHASE.SPEAKING) voice.stopSpeaking()
      }

      if (!clean) {
        if (fromMic) showToast("I didn't catch that. Try again.", 'info')
        setPhase(PHASE.IDLE)
        return
      }
      if (aiStatusRef.current !== 'ready') {
        showToast('Kylie is still waking up — give her a second.', 'info')
        setPhase(PHASE.IDLE)
        return
      }
      if (busyRef.current || generationDisabledRef.current) return

      busyRef.current = true
      session.addUser(clean)
      setLastUserText(clean)
      setPhase(PHASE.THINKING)
      setDraft('')

      try {
        const history = session.messagesRef.current
        const reply = await ai.generate(history, { onDelta: setDraft })
        // If a fatal recovery was triggered mid-flight, don't speak / append — those
        // actions will be reset by `recover()`.
        if (generationDisabledRef.current) return
        session.addKylie(reply)
        setDraft('')
        if (voice.supports.synthesis && settings.volume > 0) {
          const ok = voice.speak(reply, {
            voiceURI: settings.voiceURI,
            rate: settings.rate,
            volume: settings.volume,
            lang: settings.lang
          })
          setPhase(ok ? PHASE.SPEAKING : PHASE.IDLE)
        } else {
          setPhase(PHASE.IDLE)
        }
      } catch (err) {
        console.error('[kylie] generation failed:', err)
        // Fatal GPU errors: stop everything and show the recovery overlay.
        // Don't keep retrying — the engine handle is poisoned.
        const type = err instanceof EngineError ? err.type : null
        if (type === 'device-lost' || type === 'disposed') {
          voice.stopSpeaking()
          generationDisabledRef.current = true
          setDraft('')
          setDeviceLost(true)
          return
        }
        if (type === 'model-not-loaded') {
          // Engine got unloaded between requests (e.g. user switched models
          // and it failed). Just stay idle and let them try again.
          showToast("Kylie isn't ready — switch models in Settings if it keeps happening.", 'error')
        } else if (type === 'message-order') {
          // Should not happen anymore with the sync ref; surface for debugging.
          console.warn('[kylie] message-order error', err)
          showToast('Kylie lost her train of thought — try again.', 'error')
        } else {
          showToast('Kylie hit a snag — try that again.', 'error')
        }
        setDraft('')
        setPhase(PHASE.IDLE)
      } finally {
        busyRef.current = false
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ai, session, showToast, settings]
  )

  // ---------- voice ----------
  const voice = useVoice({
    onUserSpeech: (text) => handleUserText(text, { fromMic: true })
  })

  useEffect(() => {
    voice.setOnVoiceError((code, message) => {
      showToast(message, 'error')
      if (code !== 'permission-denied') {
        setPhase((p) => (p === PHASE.LISTENING ? PHASE.IDLE : p))
      }
    })
    voice.setOnSpeakState((speaking) => {
      if (!speaking) setPhase((p) => (p === PHASE.SPEAKING ? PHASE.IDLE : p))
    })
  }, [voice, showToast])

  // ---------- boot ----------
  useEffect(() => {
    if (bootedRef.current) return
    bootedRef.current = true
    ;(async () => {
      const diag = await getDiagnostics()
      setDiagnostics(diag)
      if (!diag.webgpu.api || !diag.webgpu.adapter || !diag.secureContext) {
        setPhase(PHASE.UNSUPPORTED)
        return
      }
      requestPersistentStorage().catch(() => {})
      getStorageEstimate().then(setStorageEstimate).catch(() => {})
      const ok = await ai.init(settings.modelId)
      if (ok) {
        setPhase(PHASE.IDLE)
        getStorageEstimate().then(setStorageEstimate).catch(() => {})
      } else {
        setPhase(PHASE.ERROR)
      }
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ai, settings.modelId])

  // ---------- settings persistence (preferences only, never conversation) --
  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings))
    } catch {
      /* storage unavailable — fine */
    }
  }, [settings])

  // ---------- actions ----------
  const onMicPress = useCallback(() => {
    if (deviceLost) return
    const p = phaseRef.current
    if (p === PHASE.IDLE) {
      if (!voice.supports.recognition) {
        showToast("Voice input isn't supported here — type a message instead.", 'info')
        typeRef.current?.focus()
        return
      }
      setPhase(PHASE.LISTENING)
      setLastUserText('')
      setDraft('')
      voice.startListening({ lang: settings.lang })
    } else if (p === PHASE.LISTENING) {
      voice.stopListening()
    } else if (p === PHASE.SPEAKING) {
      voice.stopSpeaking()
      setPhase(PHASE.IDLE)
    }
  }, [voice, settings.lang, showToast, deviceLost])

  const requestNewSession = useCallback(() => {
    if (session.hasMessages) setConfirmNew(true)
    else doNewSession()
  }, [session.hasMessages]) // eslint-disable-line react-hooks/exhaustive-deps

  const doNewSession = useCallback(async () => {
    voice.stopSpeaking()
    voice.cancelListening()
    session.clear()
    await ai.reset()
    setTranscript('')
    setLastUserText('')
    setDraft('')
    setTypeText('')
    setChatOpen(false)
    setMenuOpen(false)
    setConfirmNew(false)
    setPhase(PHASE.IDLE)
  }, [ai, session, voice])

  const openChat = useCallback(() => {
    if (phaseRef.current === PHASE.LISTENING) voice.cancelListening()
    if (phaseRef.current === PHASE.SPEAKING) voice.stopSpeaking()
    setMenuOpen(false)
    setPhase(PHASE.IDLE)
    setChatOpen(true)
  }, [voice])

  const handleSwitchModel = useCallback(
    async (id) => {
      setSettings((s) => ({ ...s, modelId: id }))
      setPhase(PHASE.LOADING)
      setDeviceLost(false)
      const ok = await ai.switchModel(id)
      if (ok) {
        setPhase(PHASE.IDLE)
        showToast(`Kylie switched to ${getModelPreset(id).label}.`, 'info')
        getStorageEstimate().then(setStorageEstimate).catch(() => {})
      } else {
        setPhase(PHASE.ERROR)
      }
    },
    [ai, showToast]
  )

  const handleClearModelCache = useCallback(
    async (id) => {
      await ai.clearCache(id)
      showToast('Cached model deleted. It will re-download next launch.', 'info')
      getStorageEstimate().then(setStorageEstimate).catch(() => {})
    },
    [ai, showToast]
  )

  const onTypeSubmit = useCallback(
    (e) => {
      e.preventDefault()
      const t = typeText
      if (!t.trim() || deviceLost) return
      setTypeText('')
      handleUserText(t, { fromMic: false })
    },
    [typeText, handleUserText, deviceLost]
  )

  // ---------- rendering ----------
  if (phase === PHASE.UNSUPPORTED) {
    return (
      <CompatibilityScreen
        diagnostics={diagnostics}
        onRetry={() => window.location.reload()}
      />
    )
  }

  if (phase === PHASE.ERROR) {
    return <ModelErrorScreen error={ai.loadError} onRetry={() => window.location.reload()} />
  }

  if (deviceLost) {
    return <DeviceLostOverlay ai={ai} onRecover={recover} />
  }

  const statusLine =
    phase === PHASE.LOADING && ai.progress
      ? `${STATUS_TEXT[phase]} ${Math.round(ai.progress.progress * 100)}%`
      : STATUS_TEXT[phase]

  return (
    <div className="app">
      <header className="topbar">
        <button
          type="button"
          className="icon-btn"
          onClick={() => setMenuOpen(true)}
          aria-label="Menu"
          aria-haspopup="true"
        >
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
            <path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
          </svg>
        </button>

        <div className="brand">
          <h1 className="brand-name">{APP_NAME}</h1>
          <p className="brand-tagline">{TAGLINE}</p>
        </div>

        <button
          type="button"
          className="icon-btn"
          onClick={() => setSettingsOpen(true)}
          aria-label="Settings"
        >
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
            <circle cx="12" cy="12" r="3.2" stroke="currentColor" strokeWidth="1.7" />
            <path
              d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M18.4 5.6l-1.8 1.8M7.4 16.6l-1.8 1.8"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
            />
          </svg>
        </button>
      </header>

      <main className="stage">
        <div className="stage-cloud">
          <Cloud phase={phase} energyRef={voice.energyRef} />
        </div>

        <div className="captions" aria-live="polite">
          {phase === PHASE.LISTENING && transcript && (
            <p className="captions-line captions-you">You: {transcript}</p>
          )}
          {(phase === PHASE.THINKING || phase === PHASE.SPEAKING) && lastUserText && (
            <p className="captions-line captions-you">You: {lastUserText}</p>
          )}
          {(phase === PHASE.THINKING || phase === PHASE.SPEAKING) && draft && (
            <p className="captions-line captions-kylie">Kylie: {draft}</p>
          )}
        </div>

        <Waveform energyRef={voice.energyRef} />

        <p className="status" aria-live="polite">
          {statusLine}
        </p>

        <VoiceButton phase={phase} onPress={onMicPress} />

        <form className="typebar" onSubmit={onTypeSubmit}>
          <input
            ref={typeRef}
            className="typebar-input"
            value={typeText}
            onChange={(e) => setTypeText(e.target.value)}
            placeholder={
              voice.supports.recognition
                ? 'Type instead…'
                : 'Voice input isn’t supported here — type your message'
            }
            aria-label="Type a message to Kylie"
            enterKeyHint="send"
            disabled={phase === PHASE.THINKING || phase === PHASE.LOADING}
          />
          <button
            type="submit"
            className="typebar-send"
            aria-label="Send message"
            disabled={!typeText.trim() || phase === PHASE.THINKING || phase === PHASE.LOADING}
          >
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
              <path
                d="M4 12l15-7-4 15-3.5-6.5L4 12z"
                fill="currentColor"
                stroke="currentColor"
                strokeWidth="1"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        </form>

        <SessionControls
          phase={phase}
          onViewChat={openChat}
          onNewSession={requestNewSession}
        />

        <p className="privacy-note">100% on-device · nothing is stored or uploaded</p>
      </main>

      {/* ---------- overlays ---------- */}
      <ChatView
        open={chatOpen}
        messages={session.messages}
        onClose={() => setChatOpen(false)}
        onNewSession={requestNewSession}
      />

      <Settings
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={settings}
        onSettingsChange={(patch) => setSettings((s) => ({ ...s, ...patch }))}
        ai={ai}
        voices={voice.voices}
        supports={voice.supports}
        diagnostics={diagnostics}
        micPermission={voice.micPermission}
        storageEstimate={storageEstimate}
        onSwitchModel={handleSwitchModel}
        onClearModelCache={handleClearModelCache}
      />

      {menuOpen && (
        <div className="sheet-backdrop" onClick={() => setMenuOpen(false)}>
          <div
            className="sheet sheet--menu"
            role="dialog"
            aria-modal="true"
            aria-label="Menu"
            onClick={(e) => e.stopPropagation()}
          >
            <button type="button" className="menu-item" onClick={openChat}>
              <span className="menu-icon">
                <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
                  <path d="M4 6h16M4 12h16M4 18h10" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                </svg>
              </span>
              View Chat
            </button>
            <button type="button" className="menu-item" onClick={requestNewSession}>
              <span className="menu-icon">
                <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
                  <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                </svg>
              </span>
              New Session
            </button>
            <button
              type="button"
              className="menu-item"
              onClick={() => {
                setMenuOpen(false)
                setSettingsOpen(true)
              }}
            >
              <span className="menu-icon">
                <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
                  <circle cx="12" cy="12" r="3.2" stroke="currentColor" strokeWidth="1.7" />
                  <path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M18.4 5.6l-1.8 1.8M7.4 16.6l-1.8 1.8" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
                </svg>
              </span>
              Settings
            </button>
            <p className="menu-foot">Kylie v{APP_VERSION}</p>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmNew}
        title="Start a new session?"
        body="This conversation will be deleted. Kylie won't remember any of it — that's the point."
        confirmLabel="Start fresh"
        onConfirm={doNewSession}
        onCancel={() => setConfirmNew(false)}
      />

      <Toast toast={toast} />
    </div>
  )
}
