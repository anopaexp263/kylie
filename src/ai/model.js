/**
 * Model storage management.
 *
 * The AI model's weights may be cached on-device (that is what makes the app
 * usable offline and fast on repeat visits). Conversations are NEVER stored —
 * they live only in application memory and die with the session.
 *
 * This module keeps those two things clearly separated.
 */
import { clearModelCache as clearWebLLMCache, modelIsCached } from './inference'

/** Request the browser keep our storage (model cache) across restarts. */
export async function requestPersistentStorage() {
  try {
    if (navigator.storage?.persist) return await navigator.storage.persist()
  } catch {
    /* not supported — fine */
  }
  return false
}

/** Storage usage (model cache + other site data) if the API is available. */
export async function getStorageEstimate() {
  try {
    if (navigator.storage?.estimate) {
      const { usage = 0, quota = 0 } = await navigator.storage.estimate()
      return { usage, quota }
    }
  } catch {
    /* ignore */
  }
  return null
}

export function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB'
  const mb = bytes / (1024 * 1024)
  if (mb < 1024) return `${mb.toFixed(0)} MB`
  return `${(mb / 1024).toFixed(2)} GB`
}

/** Is the given model already downloaded? */
export async function isModelCached(modelId) {
  return modelIsCached(modelId)
}

/**
 * Delete a model's cached weights. Only affects model storage —
 * never touches conversation data (there is none to touch).
 */
export async function removeModelCache(modelId) {
  await clearWebLLMCache(modelId)
}
