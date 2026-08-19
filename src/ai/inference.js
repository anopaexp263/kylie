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
 */
export async function generate(messages, { onDelta, signal } = {}) {
  if (!engine) throw new Error('The AI model is not loaded.')

  const stream = await engine.chat.completions.create({
    messages,
    stream: true,
    temperature: 0.85,
    top_p: 0.95,
    repetition_penalty: 1.15,
    max_tokens: 512
  })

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
    // Interruptions surface as an aborted stream in some browsers — not fatal.
    if (signal?.aborted) return text.trim()
    throw err
  }
  return text.trim()
}

/** Forget the current conversation inside the engine. */
export async function resetChat() {
  try {
    await engine?.resetChat?.()
  } catch {
    /* engine may be mid-lifecycle; the next generate() replaces history anyway */
  }
}

/** Release the model from memory (before loading a different one). */
export async function unloadModel() {
  try {
    await engine?.unload?.()
  } catch {
    /* ignore */
  }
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
