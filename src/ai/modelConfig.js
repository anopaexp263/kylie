/**
 * Model configuration for Kylie's local AI.
 *
 * All models run 100% on-device via WebLLM (WebGPU) and are downloaded once,
 * then cached in the browser. Model ids below are verified against the
 * @mlc-ai/web-llm prebuilt registry (v0.2.84).
 *
 * Swap or extend this list later without touching the rest of the app.
 */

export const MODEL_PRESETS = [
  {
    id: 'Qwen2.5-0.5B-Instruct-q4f16_1-MLC',
    label: 'Qwen 2.5 · 0.5B',
    tag: 'Fast',
    download: '~0.4 GB',
    memory: '~0.9 GB',
    description: 'Quickest to download and run. Best on older phones.'
  },
  {
    id: 'Qwen2.5-1.5B-Instruct-q4f16_1-MLC',
    label: 'Qwen 2.5 · 1.5B',
    tag: 'Balanced',
    download: '~1.0 GB',
    memory: '~1.6 GB',
    description: 'The default. Best mix of personality, speed and memory use.',
    recommended: true
  },
  {
    id: 'Qwen2.5-3B-Instruct-q4f16_1-MLC',
    label: 'Qwen 2.5 · 3B',
    tag: 'Quality',
    download: '~1.9 GB',
    memory: '~2.5 GB',
    description: 'Most thoughtful replies. Needs a recent, powerful phone.'
  }
]

export const DEFAULT_MODEL_ID =
  MODEL_PRESETS.find((m) => m.recommended)?.id ?? MODEL_PRESETS[1].id

export function getModelPreset(modelId) {
  return MODEL_PRESETS.find((m) => m.id === modelId) ?? MODEL_PRESETS[1]
}

/** Generation knobs for Kylie's conversational voice. */
export const GENERATION_CONFIG = {
  temperature: 0.85,
  top_p: 0.95,
  repetition_penalty: 1.15,
  max_tokens: 512
}
