/**
 * Non-intrusive status toast. Auto-dismissed by the App.
 */
export function Toast({ toast }) {
  if (!toast) return null
  return (
    <div className={`toast toast--${toast.type ?? 'info'}`} role="status" aria-live="polite">
      {toast.message}
    </div>
  )
}
