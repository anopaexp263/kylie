import { useCallback, useRef, useState } from 'react'

/**
 * Current-session conversation state.
 *
 * Privacy contract: messages live ONLY in this React state (application
 * memory). They are never written to localStorage, IndexedDB, cookies, URL
 * params or any server. A page refresh or New Session destroys them.
 *
 * IMPORTANT — sync writes:
 *   `messagesRef.current` is the AUTHORITATIVE store and is updated
 *   synchronously by every mutator. We do NOT rely on React's batched
 *   `setState` to make the ref current — that would race against the next
 *   imperative read (e.g. an `await ai.generate(messagesRef.current)` call
 *   inside the same task), which is the root cause of `MessageOrderError`
 *   when WebLLM rejects our stale conversation.
 */
export function useSession() {
  const [messages, setMessages] = useState([])
  const messagesRef = useRef([])
  // Sync the ref with React state on every render so any helper that
  // captured the ref before this render still has the latest array.
  messagesRef.current = messages

  const addUser = useCallback((text) => {
    const trimmed = text.trim()
    if (!trimmed) return
    const next = [...messagesRef.current, { role: 'user', content: trimmed }]
    messagesRef.current = next
    setMessages(next)
  }, [])

  const addKylie = useCallback((text) => {
    const trimmed = text.trim()
    if (!trimmed) return
    const next = [...messagesRef.current, { role: 'assistant', content: trimmed }]
    messagesRef.current = next
    setMessages(next)
  }, [])

  /** Wipe the session. The previous conversation is gone for good. */
  const clear = useCallback(() => {
    messagesRef.current = []
    setMessages([])
  }, [])

  return {
    messages,
    messagesRef,
    addUser,
    addKylie,
    clear,
    hasMessages: messages.length > 0
  }
}
