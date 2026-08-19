/**
 * Thin, resilient wrapper around the Web Speech API (SpeechRecognition).
 *
 * Handles the browser quirks the MVP needs:
 *  - continuous listening with interim results
 *  - silence detection (auto-finalize when the user stops talking)
 *  - a hard timeout in case the engine never finalizes
 *  - friendly error mapping (permission denied, no speech, …)
 *  - a generation token so stale callbacks can't fire after a new session
 */

const SR = window.SpeechRecognition || window.webkitSpeechRecognition

export function isSpeechRecognitionSupported() {
  return !!SR
}

const SILENCE_MS = 1800 // no speech for this long → treat as done
const HARD_TIMEOUT_MS = 20000 // absolute cap for one listening session

export class SpeechRecognitionController {
  /**
   * @param {object} callbacks
   * @param {(text: string) => void} callbacks.onFinal  final transcript (may be '')
   * @param {(text: string) => void} callbacks.onInterim live partial transcript
   * @param {(code: string, message: string) => void} callbacks.onError
   * @param {() => void} callbacks.onEnd  recognition fully stopped
   */
  constructor({ onFinal, onInterim, onError, onEnd } = {}) {
    this.onFinal = onFinal
    this.onInterim = onInterim
    this.onError = onError
    this.onEnd = onEnd
    this.rec = null
    this.epoch = 0
    this.finalText = ''
    this.silenceTimer = null
    this.hardTimer = null
    this._expectingEnd = false
  }

  start({ lang = 'en-US' } = {}) {
    if (!SR) {
      this.onError?.('unsupported', 'Speech recognition is not supported in this browser.')
      return false
    }
    const epoch = ++this.epoch
    this.finalText = ''
    this._expectingEnd = true

    const rec = new SR()
    rec.lang = lang
    rec.continuous = true
    rec.interimResults = true
    rec.maxAlternatives = 1

    rec.onresult = (event) => {
      if (epoch !== this.epoch) return
      let interim = ''
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i]
        const text = result[0]?.transcript ?? ''
        if (result.isFinal) {
          this.finalText += (this.finalText ? ' ' : '') + text.trim()
        } else {
          interim += text
        }
      }
      this.onInterim?.((this.finalText + ' ' + interim).trim())
      this._armSilenceTimer()
    }

    rec.onerror = (event) => {
      if (epoch !== this.epoch) return
      const code = event.error
      // 'aborted' happens when we intentionally stop — not an error.
      if (code === 'aborted') return
      // 'no-speech' means the engine never detected audio in this session;
      // the App's empty-final path will already show a friendly toast.
      if (code === 'no-speech') return
      this.onError?.(mapRecognitionError(code), messageFor(code))
    }

    rec.onend = () => {
      if (epoch !== this.epoch) return
      this._clearTimers()
      const wasExpecting = this._expectingEnd
      this._expectingEnd = false
      this.rec = null
      const text = this.finalText.trim()
      this.onFinal?.(text)
      this.onEnd?.()
      void wasExpecting
    }

    try {
      rec.start()
    } catch (err) {
      this.onError?.('start-failed', 'Could not start listening. Try again.')
      return false
    }
    this.rec = rec
    this._armSilenceTimer()
    this._armHardTimer()
    return true
  }

  /** Ask the engine to finalize and stop. */
  stop() {
    this._expectingEnd = false
    try {
      this.rec?.stop()
    } catch {
      /* already stopped */
    }
  }

  /** Hard-stop without emitting a final result. */
  abort() {
    this.epoch++ // invalidate pending callbacks
    this._clearTimers()
    try {
      this.rec?.abort()
    } catch {
      /* ignore */
    }
    this.rec = null
  }

  _armSilenceTimer() {
    clearTimeout(this.silenceTimer)
    this.silenceTimer = setTimeout(() => {
      if (this._expectingEnd && this.rec) {
        this._expectingEnd = false
        try {
          this.rec.stop()
        } catch {
          /* ignore */
        }
      }
    }, SILENCE_MS)
  }

  _armHardTimer() {
    clearTimeout(this.hardTimer)
    this.hardTimer = setTimeout(() => {
      if (this._expectingEnd && this.rec) {
        this._expectingEnd = false
        try {
          this.rec.stop()
        } catch {
          /* ignore */
        }
      }
    }, HARD_TIMEOUT_MS)
  }

  _clearTimers() {
    clearTimeout(this.silenceTimer)
    clearTimeout(this.hardTimer)
  }
}

function mapRecognitionError(code) {
  if (code === 'not-allowed' || code === 'service-not-allowed') return 'permission-denied'
  if (code === 'audio-capture') return 'audio-capture'
  if (code === 'network') return 'network'
  return code || 'unknown'
}

function messageFor(code) {
  switch (code) {
    case 'not-allowed':
    case 'service-not-allowed':
      return "I can't access your microphone. Check your browser permissions."
    case 'audio-capture':
      return 'No microphone was found on this device.'
    case 'network':
      return 'Speech recognition hit a network problem. Try again.'
    default:
      return 'I didn\'t catch that. Try again.'
  }
}
