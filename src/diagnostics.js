/**
 * Device capability detection.
 * Everything here is read-only and never leaves the device.
 */

export function speechRecognitionSupported() {
  return !!(window.SpeechRecognition || window.webkitSpeechRecognition)
}

export function speechSynthesisSupported() {
  return 'speechSynthesis' in window
}

export function microphoneApiSupported() {
  return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia)
}

export function webGPUSupported() {
  return 'gpu' in navigator
}

/**
 * Collect a full diagnostics snapshot (used by the compatibility screen and
 * the settings screen). Safe to call anywhere.
 */
export async function getDiagnostics() {
  const diag = {
    userAgent: navigator.userAgent,
    secureContext: !!window.isSecureContext,
    webgpu: { api: webGPUSupported(), adapter: null, info: null },
    speechRecognition: speechRecognitionSupported(),
    speechSynthesis: speechSynthesisSupported(),
    microphoneApi: microphoneApiSupported(),
    hardwareConcurrency: navigator.hardwareConcurrency ?? null,
    deviceMemory: navigator.deviceMemory ?? null,
    reducedMotion:
      typeof matchMedia !== 'undefined' &&
      matchMedia('(prefers-reduced-motion: reduce)').matches
  }

  if (diag.webgpu.api) {
    try {
      const adapter = await navigator.gpu.requestAdapter()
      diag.webgpu.adapter = !!adapter
      if (adapter) {
        diag.webgpu.info = adapter.info || null
        adapter.requestAdapterInfo?.().then?.((i) => (diag.webgpu.info = i)).catch?.()
      }
    } catch (err) {
      diag.webgpu.adapter = false
      diag.webgpu.error = String(err)
    }
  }
  return diag
}

/**
 * Returns a human-readable list of what this device is missing, used to build
 * the friendly compatibility message.
 */
export function missingCapabilities(diag) {
  const missing = []
  if (!diag.webgpu.api) missing.push('webgpu')
  else if (!diag.webgpu.adapter) missing.push('webgpu-adapter')
  if (!diag.secureContext) missing.push('secure-context')
  return missing
}
