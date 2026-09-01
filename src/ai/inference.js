/**
 * WebLLM inference layer.
 *
 * This module is the only place that talks to @mlc-ai/web-llm, so the model
 * runtime can be swapped later (different provider, WASM backend, …) without
 * rewriting the rest of the application.
 *
 * API facts verified against @mlc-ai/web-llm 0.2.84:
 *  - CreateMLCEngine(modelId, { initProgressCallback }) → MLCEngine
 *  - engine.chat.completions.create({ messages, stream: true }) →
 *    AsyncIterable<ChatCompletionChunk> with chunk.choices[0].delta.content
 *  - Passing the FULL messages array each turn REPLACES the internal
 *    conversation, so session memory is fully controlled by our own array.
 *  - engine.resetChat() clears the conversation (used by New Session).
 *
 * The package is loaded lazily so the heavy ~6 MB bundle does not block the
 * initial paint — Kylie only needs it once she decides to wake up.
 */
let webllmPromise = null
function getWebllm() {
  if (!webllmPromise) {
    webllmPromise = import('@mlc-ai/web-llm').then((m) => m.default ?? m)
  }
  return webllmPromise
}

let engine = null
let activeModelId = null

/** Categorized engine failure so the UI can show a friendly recovery screen. */
export class EngineError extends Error {
  constructor(type, message, original) {
    super(message)
    this.name = 'EngineError'
    this.type = type // 'message-order' | 'model-not-loaded' | 'disposed' | 'device-lost' | 'unknown'
    this.original = original
  }
}

function classifyEngineError(err) {
  if (!err) return 'unknown'
  const msg = String(err?.message || err)
  const name = String(err?.name || '')
  if (/(MessageOrder|SystemMessageOrder)/.test(name) || /MessageOrder/.test(msg))
    return 'message-order'
  if (/ModelNotLoaded/.test(name) || /Model not loaded before/.test(msg))
    return 'model-not-loaded'
  if (/already been disposed|disposed|GetHandle/.test(msg)) return 'disposed'
  if (/device.{0,4}lost|GetDeviceRemovedReason|DXGI_ERROR|webgpu/i.test(msg))
    return 'device-lost'
  return 'unknown'
}

export function isEngineReady() {
  return !!engine
}

export function getActiveModelId() {
  return activeModelId
}

/**
 * Download (if needed) and load a model.
 * @param {string} modelId - id from modelConfig.js
 * @param {(report: {progress:number, text:string}) => void} onProgress
 */
export async function initModel(modelId, { onProgress } = {}) {
  const webllm = await getWebllm()
  try {
    webllm.SetLogLevel?.('ERROR')
  } catch {
    /* not critical */
  }

  engine = await webllm.CreateMLCEngine(modelId, {
    initProgressCallback: (report) => {
      onProgress?.({
        progress: report.progress,
        text: report.text,
        timeElapsed: report.timeElapsed
      })
    }
  })
  activeModelId = modelId
  return engine
}

/**
 * Generate a reply for `messages` (already includes the system prompt).
 * Streams deltas to `onDelta` with the running text. Returns the full reply.
 *
 * Every error path is wrapped into an `EngineError` so the UI can show the
 * right recovery screen (transient vs. device-lost).
 */
export async function generate(messages, { onDelta, signal } = {}) {
  if (!engine)
    throw new EngineError('model-not-loaded', 'The AI model is not loaded.')

  let stream
  try {
    stream = await engine.chat.completions.create({
      messages,
      stream: true,
      temperature: 0.85,
      top_p: 0.95,
      repetition_penalty: 1.15,
      max_tokens: 512
    })
  } catch (err) {
    throw new EngineError(classifyEngineError(err), 'Failed to start generation.', err)
  }

  let text = ''
  try {
    for await (const chunk of stream) {
      if (signal?.aborted) {
        try {
          await engine.interruptGenerate?.()
        } catch {
          /* fine */
        }
        break
      }
      const piece = chunk.choices?.[0]?.delta?.content
      if (piece) {
        text += piece
        onDelta?.(text)
      }
    }
  } catch (err) {
    if (signal?.aborted) return text.trim() || ''
    throw new EngineError(classifyEngineError(err), err?.message || String(err), err)
  }
  return text.trim()
}

/** Forget the current conversation inside the engine. */
export async function resetChat() {
  try {
    await engine?.resetChat?.()
  } catch {
    /* engine may be disposed (device-lost); the next generate() replaces
       history anyway. */
  }
}

/** Release the model from memory (before loading a different one). */
export async function unloadModel() {
  try {
    await engine?.unload?.()
  } catch {
    /* engine is already disposed — just drop the reference */
  }
  engine = null
  activeModelId = null
}

/**
 * Reset the engine reference without touching it. Used after a fatal GPU
 * error (device-lost) where unload() can't be called safely on a disposed
 * handle.
 */
export function discardEngine() {
  engine = null
  activeModelId = null
}

/** Has this model's weights already been cached on-device? */
export async function modelIsCached(modelId) {
  try {
    const webllm = await getWebllm()
    return await webllm.hasModelInCache?.(modelId)
  } catch {
    return false
  }
}

/**
 * Remove a model's cached weights from the browser (not the conversation —
 * the conversation is never stored anywhere).
 */
export async function clearModelCache(modelId) {
  try {
    const webllm = await getWebllm()
    await webllm.deleteModelAllInfoInCache?.(modelId)
  } catch {
    /* ignore */
  }
}
