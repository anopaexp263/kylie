import { useCallback, useEffect, useRef, useState } from 'react'
import * as inference from '../ai/inference'
import { buildMessages } from '../ai/prompts'
import { DEFAULT_MODEL_ID } from '../ai/modelConfig'

/**
 * Owns the WebLLM engine lifecycle: load, generate, reset, switch model.
 * The model stays cached on-device; the conversation never leaves the app.
 */
export function useAI() {
  const [status, setStatus] = useState('idle') // idle | loading | ready | error
  const [progress, setProgress] = useState(null) // { progress, text } | null
  const [modelId, setModelId] = useState(DEFAULT_MODEL_ID)
  const [loadError, setLoadError] = useState(null)
  const [cached, setCached] = useState(false)

  const statusRef = useRef(status)
  statusRef.current = status

  useEffect(() => {
    let cancelled = false
    inference
      .modelIsCached(DEFAULT_MODEL_ID)
      .then((yes) => !cancelled && setCached(yes))
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [modelId])

  /** Load the model (first run downloads + caches it). */
  const init = useCallback(async (id = modelId, { silent = false } = {}) => {
    setLoadError(null)
    if (!silent) setStatus('loading')
    setProgress({ progress: 0, text: 'Contacting the model store…' })
    try {
      await inference.initModel(id, {
        onProgress: (report) => setProgress(report)
      })
      setModelId(id)
      setStatus('ready')
      setProgress(null)
      inference
        .modelIsCached(id)
        .then(setCached)
        .catch(() => {})
      return true
    } catch (err) {
      console.error('[kylie] model load failed:', err)
      setStatus('error')
      setLoadError(err?.message || String(err))
      setProgress(null)
      return false
    }
  }, [modelId])

  /** Generate a Kylie reply. `history` is the current session's messages. */
  const generate = useCallback(async (history, { onDelta, signal } = {}) => {
    const messages = buildMessages(history)
    const reply = await inference.generate(messages, { onDelta, signal })
    return reply
  }, [])

  /** Forget the conversation inside the engine (New Session). */
  const reset = useCallback(async () => {
    await inference.resetChat()
  }, [])

  /** Swap to a different model preset (re-downloads if not cached). */
  const switchModel = useCallback(async (id) => {
    if (id === modelId && statusRef.current === 'ready') return true
    setStatus('loading')
    setProgress({ progress: 0, text: 'Waking up a different Kylie…' })
    try {
      await inference.unloadModel()
      await inference.initModel(id, { onProgress: (r) => setProgress(r) })
      setModelId(id)
      setStatus('ready')
      setProgress(null)
      inference
        .modelIsCached(id)
        .then(setCached)
        .catch(() => {})
      return true
    } catch (err) {
      console.error('[kylie] model switch failed:', err)
      setStatus('error')
      setLoadError(err?.message || String(err))
      setProgress(null)
      return false
    }
  }, [modelId])

  /** Remove cached weights for a model id (user-initiated). */
  const clearCache = useCallback(async (id) => {
    await inference.clearModelCache(id)
    setCached(false)
  }, [])

  return {
    status,
    progress,
    modelId,
    loadError,
    cached,
    init,
    generate,
    reset,
    switchModel,
    clearCache
  }
}
