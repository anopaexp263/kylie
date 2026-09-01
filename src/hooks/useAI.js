import { useCallback, useEffect, useRef, useState } from 'react'
import * as inference from '../ai/inference'
import { EngineError } from '../ai/inference'
import { buildMessages } from '../ai/prompts'
import { DEFAULT_MODEL_ID } from '../ai/modelConfig'

/**
 * Owns the WebLLM engine lifecycle: load, generate, reset, switch, recover.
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
  const modelIdRef = useRef(modelId)
  modelIdRef.current = modelId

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

  /** Load (or download) the model the first time the app boots. */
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

  /**
   * Generate a Kylie reply. `history` is the current session's messages.
   *
   * Throws `EngineError` on engine failures. The caller (App) translates
   * `type === 'device-lost'` into a friendly recovery screen and stops
   * invoking the engine until the user reloads.
   */
  const generate = useCallback(async (history, { onDelta, signal } = {}) => {
    // Snapshot first: the React state array may keep racing with our ref
    // during fast-fire generate calls, and WebLLM rejects ?last message must
    // be user or tool? — see #MessageOrderError.
    const snapshot = Array.isArray(history) ? history.slice() : []
    const messages = buildMessages(snapshot)
    const reply = await inference.generate(messages, { onDelta, signal })
    return reply
  }, [])

  /** Forget the conversation inside the engine (New Session). */
  const reset = useCallback(async () => {
    await inference.resetChat()
  }, [])

  /** Swap to a different model preset (re-downloads if not cached). */
  const switchModel = useCallback(
    async (id) => {
      if (id === modelIdRef.current && statusRef.current === 'ready') return true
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
    },
    []
  )

  /**
   * Recover after a device-lost error: drop the broken engine handle, then
   * re-init the same model. Returns true if reloading succeeded.
   */
  const recover = useCallback(async () => {
    inference.discardEngine()
    inference.unloadModel().catch(() => {})
    return await init(modelIdRef.current, { silent: false })
  }, [init])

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
    recover,
    clearCache,
    isEngineError: (err) => err instanceof EngineError
  }
}
