import { useEffect, useState } from 'react'
import { MODEL_PRESETS } from '../ai/modelConfig'
import { APP_VERSION, TAGLINE } from '../constants'
import { formatBytes } from '../ai/model'

/**
 * Settings sheet: voice & speech, AI model, device status, about/privacy.
 * Settings are the only thing persisted (localStorage) — conversations never are.
 */
export function Settings({
  open,
  onClose,
  settings,
  onSettingsChange,
  ai,
  voices,
  supports,
  diagnostics,
  micPermission,
  storageEstimate,
  onSwitchModel,
  onClearModelCache
}) {
  const [confirmClear, setConfirmClear] = useState(false)

  useEffect(() => {
    if (!open) return
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  const progress = ai.progress?.progress ?? 0
  const loading = ai.status === 'loading'
  const ready = ai.status === 'ready'

  const StatusChip = ({ ok, label }) => (
    <span className={`chip ${ok ? 'chip--ok' : 'chip--bad'}`}>
      <span className="chip-dot" aria-hidden="true" />
      {label}
    </span>
  )

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div
        className="sheet sheet--settings"
        role="dialog"
        aria-modal="true"
        aria-label="Settings"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="sheet-head">
          <div>
            <h2 className="sheet-title">Settings</h2>
            <p className="sheet-sub">Everything lives on your device.</p>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close settings"
          >
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
              <path
                d="M6 6l12 12M18 6L6 18"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </header>

        <div className="settings-scroll">
          {/* ---------- Voice & speech ---------- */}
          <section className="settings-section">
            <h3 className="settings-h">Voice &amp; speech</h3>

            {supports.synthesis ? (
              <>
                <label className="field">
                  <span className="field-label">Kylie's voice</span>
                  <select
                    className="select"
                    value={settings.voiceURI}
                    onChange={(e) => onSettingsChange({ voiceURI: e.target.value })}
                  >
                    <option value="">Automatic (best match)</option>
                    {voices.map((v) => (
                      <option key={v.voiceURI} value={v.voiceURI}>
                        {v.name} ({v.lang})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="field">
                  <span className="field-label">
                    Speech speed <em>{settings.rate.toFixed(2)}×</em>
                  </span>
                  <input
                    type="range"
                    min="0.6"
                    max="1.6"
                    step="0.05"
                    value={settings.rate}
                    onChange={(e) => onSettingsChange({ rate: Number(e.target.value) })}
                  />
                </label>

                <label className="field">
                  <span className="field-label">
                    Volume <em>{Math.round(settings.volume * 100)}%</em>
                  </span>
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.05"
                    value={settings.volume}
                    onChange={(e) => onSettingsChange({ volume: Number(e.target.value) })}
                  />
                </label>
              </>
            ) : (
              <p className="settings-note">
                This browser can't speak aloud. Kylie will reply as text.
              </p>
            )}

            <div className="chips">
              <StatusChip ok={supports.recognition} label="Voice input" />
              <StatusChip ok={supports.synthesis} label="Voice output" />
              <StatusChip ok={supports.microphone} label="Microphone API" />
            </div>
          </section>

          {/* ---------- AI model ---------- */}
          <section className="settings-section">
            <h3 className="settings-h">AI model</h3>
            <div className="model-list">
              {MODEL_PRESETS.map((m) => {
                const active = m.id === ai.modelId
                return (
                  <button
                    type="button"
                    key={m.id}
                    className={`model-card ${active ? 'model-card--active' : ''}`}
                    onClick={() => !active && onSwitchModel(m.id)}
                    disabled={loading}
                  >
                    <span className="model-card-top">
                      <span className="model-name">{m.label}</span>
                      <span className="model-tag">{m.tag}</span>
                    </span>
                    <span className="model-meta">
                      {m.download} download · {m.memory} memory
                    </span>
                    <span className="model-desc">{m.description}</span>
                  </button>
                )
              })}
            </div>

            {loading && (
              <div className="model-progress" role="status">
                <div className="model-progress-bar">
                  <div className="model-progress-fill" style={{ width: `${Math.max(2, progress * 100)}%` }} />
                </div>
                <p>
                  {ai.progress?.text || 'Downloading model…'} —{' '}
                  {(progress * 100).toFixed(0)}%
                </p>
              </div>
            )}
            {ready && (
              <p className="settings-note">
                {ai.cached
                  ? '✓ Model cached on this device — works offline.'
                  : 'Model will be cached on this device after first download.'}
              </p>
            )}

            {confirmClear ? (
              <div className="clear-confirm">
                <p>Delete the downloaded model? It will re-download next time.</p>
                <div className="clear-confirm-actions">
                  <button type="button" className="btn btn--ghost" onClick={() => setConfirmClear(false)}>
                    Keep it
                  </button>
                  <button
                    type="button"
                    className="btn btn--danger"
                    onClick={async () => {
                      await onClearModelCache(ai.modelId)
                      setConfirmClear(false)
                    }}
                  >
                    Delete model
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                className="btn btn--ghost btn--small"
                onClick={() => setConfirmClear(true)}
              >
                Clear cached model
              </button>
            )}

            {storageEstimate && (
              <p className="settings-note settings-note--muted">
                Device storage in use: {formatBytes(storageEstimate.usage)} of{' '}
                {formatBytes(storageEstimate.quota)}
              </p>
            )}
          </section>

          {/* ---------- Device ---------- */}
          <section className="settings-section">
            <h3 className="settings-h">Device</h3>
            <div className="chips">
              <StatusChip ok={!!diagnostics?.webgpu?.adapter} label="WebGPU" />
              <StatusChip ok={micPermission === 'granted'} label="Microphone" />
              <StatusChip ok={!!diagnostics?.secureContext} label="Secure context" />
            </div>
            {diagnostics?.webgpu?.info && (
              <p className="settings-note settings-note--muted">
                GPU: {diagnostics.webgpu.info.vendor} · {diagnostics.webgpu.info.architecture}
              </p>
            )}
            <details className="settings-details">
              <summary>Full diagnostics</summary>
              <pre className="settings-pre">
                {JSON.stringify(diagnostics, null, 2)}
              </pre>
            </details>
          </section>

          {/* ---------- About / privacy ---------- */}
          <section className="settings-section">
            <h3 className="settings-h">About Kylie</h3>
            <p className="settings-note">
              Kylie v{APP_VERSION} — {TAGLINE}
            </p>
            <p className="settings-note">
              Kylie is a conversational AI friend that runs 100% on your device.
              No accounts. No cloud. No analytics. No tracking. Your
              conversation exists only while the session is open and is deleted
              the moment you start a new one — not even Kylie remembers it
              afterwards.
            </p>
          </section>
        </div>
      </div>
    </div>
  )
}
