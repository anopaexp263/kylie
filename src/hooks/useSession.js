import { useCallback, useRef, useState } from 'react'

/**
 * Current-session conversation state.
 *
 * Privacy contract: messages live ONLY in this React state (application
 * memory). They are never written to localStorage, IndexedDB, cookies, URL
 * params or any server. A page refresh or New Session destroys them.
 */
export function useSession() {
  const [messages, setMessages] = useState([])
  const messagesRef = useRef(messages)
  messagesRef.current = messages

  const addUser = useCallback((text) => {
    const trimmed = text.trim()
    if (!trimmed) return
    setMessages((m) => {
      const next = [...m, { role: 'user', content: trimmed }]
      messagesRef.current = next
      return next
    })
  }, [])

  const addKylie = useCallback((text) => {
    const trimmed = text.trim()
    if (!trimmed) return
    setMessages((m) => {
      const next = [...m, { role: 'assistant', content: trimmed }]
      messagesRef.current = next
      return next
    })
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
