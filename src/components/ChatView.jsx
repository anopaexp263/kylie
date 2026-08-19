import { useEffect, useRef } from 'react'

/**
 * Current-session transcript. Opens as a bottom sheet.
 * Only ever shows the live session — nothing is persisted.
 */
export function ChatView({ open, messages, onClose, onNewSession }) {
  const scrollRef = useRef(null)

  useEffect(() => {
    if (open) scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight })
  }, [open, messages])

  useEffect(() => {
    if (!open) return
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div
        className="sheet sheet--chat"
        role="dialog"
        aria-modal="true"
        aria-label="Conversation"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="sheet-head">
          <div>
            <h2 className="sheet-title">Conversation</h2>
            <p className="sheet-sub">Only this session — nothing is saved.</p>
          </div>
          <div className="sheet-actions">
            {messages.length > 0 && (
              <button type="button" className="btn btn--ghost" onClick={onNewSession}>
                New Session
              </button>
            )}
            <button
              type="button"
              className="icon-btn"
              onClick={onClose}
              aria-label="Close conversation"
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
          </div>
        </header>

        <div className="chat-scroll" ref={scrollRef}>
          {messages.length === 0 ? (
            <div className="chat-empty">
              <p>No messages yet.</p>
              <p className="chat-empty-hint">Press the mic and say hi 🎤</p>
            </div>
          ) : (
            messages.map((m, i) =>
              m.role === 'user' ? (
                <div className="msg msg--user" key={i}>
                  <div className="bubble bubble--user">{m.content}</div>
                </div>
              ) : (
                <div className="msg msg--kylie" key={i}>
                  <span className="msg-avatar" aria-hidden="true" />
                  <div className="bubble bubble--kylie">{m.content}</div>
                </div>
              )
            )
          )}
        </div>
      </div>
    </div>
  )
}
