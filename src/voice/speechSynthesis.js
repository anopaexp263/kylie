/**
 * Speech output wrapper around the SpeechSynthesis API.
 *
 * Handles the well-known browser quirks:
 *  - long utterances get cut short in Chrome → text is split into sentence
 *    chunks and queued
 *  - some engines get stuck in a paused state → resume() before speaking
 *  - emoji / markdown noise is stripped so TTS reads cleanly
 */

export function isSpeechSynthesisSupported() {
  return 'speechSynthesis' in window
}

/** Rough heuristic: pick a nice English voice if we can find one. */
export function pickBestVoice(voices, preferredURI) {
  if (!voices || !voices.length) return null
  if (preferredURI) {
    const exact = voices.find((v) => v.voiceURI === preferredURI)
    if (exact) return exact
  }
  const namePrefs = [
    'Google UK English Female',
    'Google US English',
    'Microsoft Libby',
    'Microsoft Aria',
    'Microsoft Jenny',
    'Samantha',
    'Google UK English Male',
    'Google español'
  ]
  for (const n of namePrefs) {
    const v = voices.find((voice) => voice.name.includes(n))
    if (v) return v
  }
  const en = voices.find((v) => v.lang && v.lang.toLowerCase().startsWith('en'))
  return en ?? voices[0]
}

const EMOJI_RE =
  /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}\u{200D}]/gu

/** Strip things that sound wrong when read aloud. */
export function cleanForSpeech(text) {
  return text
    .replace(EMOJI_RE, '')
    .replace(/[*_#`~>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Split text into chunks small enough for reliable TTS on every browser. */
function chunkText(text, max = 190) {
  if (!text) return []
  const sentences = text.match(/[^.!?]+[.!?]*/g) ?? [text]
  const chunks = []
  let current = ''
  for (const s of sentences) {
    if ((current + ' ' + s).trim().length > max && current) {
      chunks.push(current.trim())
      current = s
    } else {
      current = (current + ' ' + s).trim()
    }
  }
  if (current) chunks.push(current.trim())
  return chunks
}

export class SpeechController {
  /**
   * @param {object} callbacks
   * @param {() => void} callbacks.onStart
   * @param {() => void} callbacks.onEnd
   */
  constructor({ onStart, onEnd } = {}) {
    this.onStart = onStart
    this.onEnd = onEnd
    this.queue = []
    this.current = null
    this.speaking = false
    this.epoch = 0
  }

  getVoices() {
    try {
      return window.speechSynthesis?.getVoices() ?? []
    } catch {
      return []
    }
  }

  /** speak() must be called after a user gesture on some browsers. */
  speak(text, { voiceURI, rate = 1.05, volume = 1, lang } = {}) {
    if (!isSpeechSynthesisSupported()) return false
    const synth = window.speechSynthesis
    const clean = cleanForSpeech(text)
    if (!clean) return false

    const epoch = ++this.epoch
    this.queue = chunkText(clean)
    this.speaking = true
    this.current = null

    const voices = this.getVoices()
    const voice = pickBestVoice(voices, voiceURI)

    const playNext = () => {
      if (epoch !== this.epoch) return
      const chunk = this.queue.shift()
      if (!chunk) {
        this.speaking = false
        this.current = null
        this.onEnd?.()
        return
      }
      const u = new SpeechSynthesisUtterance(chunk)
      if (voice) u.voice = voice
      if (lang) u.lang = lang
      u.rate = rate
      u.volume = volume
      u.onstart = () => {
        if (epoch !== this.epoch) return
        this.current = u
        this.onStart?.()
      }
      u.onend = () => {
        if (epoch !== this.epoch) return
        this.current = null
        playNext()
      }
      u.onerror = (e) => {
        if (epoch !== this.epoch) return
        // 'interrupted' happens on cancel() — ignore it.
        if (e?.error && e.error !== 'interrupted') {
          this.speaking = false
          this.current = null
          this.onEnd?.()
          return
        }
        this.current = null
        playNext()
      }
      synth.speak(u)
    }

    // Some engines get stuck paused after a cancel; nudge them.
    try {
      synth.resume()
    } catch {
      /* ignore */
    }
    playNext()
    return true
  }

  stop() {
    this.epoch++ // invalidate queued callbacks
    this.queue = []
    this.speaking = false
    this.current = null
    try {
      window.speechSynthesis?.cancel()
    } catch {
      /* ignore */
    }
  }

  isSpeaking() {
    return this.speaking
  }
}
