/**
 * Audio engine for driving the visualizations.
 *
 * Two sources of "energy" (0..1):
 *  - Real microphone level via Web Audio API (while listening)
 *  - A convincing simulated speech envelope (while Kylie speaks, since the
 *    SpeechSynthesis API does not expose its audio stream)
 *
 * The engine is deliberately framework-free: a single requestAnimationFrame
 * tick() is called each frame and it writes into a shared energy value that
 * the Cloud and Waveform components read directly (no React re-renders).
 */

const SMOOTH_UP = 0.35 // how fast energy rises
const SMOOTH_DOWN = 0.12 // how fast energy decays

export class AudioEngine {
  constructor() {
    this.ctx = null
    this.analyser = null
    this.analyserData = null
    this.stream = null
    this.mode = 'idle' // idle | listening | speaking
    this.energy = 0
    this.t = 0
    this.phase = Math.random() * 1000 // offset so speech looks organic
  }

  /** Open the microphone and wire it to an analyser. Resolves false on failure. */
  async startMic() {
    await this.stopMic()
    if (!navigator.mediaDevices?.getUserMedia) return false
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        }
      })
      const Ctx = window.AudioContext || window.webkitAudioContext
      this.ctx = new Ctx()
      const source = this.ctx.createMediaStreamSource(this.stream)
      this.analyser = this.ctx.createAnalyser()
      this.analyser.fftSize = 256
      this.analyser.smoothingTimeConstant = 0.6
      source.connect(this.analyser)
      this.analyserData = new Uint8Array(this.analyser.fftSize)
      return true
    } catch {
      await this.stopMic()
      return false
    }
  }

  /** Close the mic + audio context. Always safe to call. */
  async stopMic() {
    try {
      this.stream?.getTracks().forEach((t) => t.stop())
    } catch {
      /* ignore */
    }
    try {
      this.analyser?.disconnect()
    } catch {
      /* ignore */
    }
    try {
      await this.ctx?.close()
    } catch {
      /* ignore */
    }
    this.stream = null
    this.analyser = null
    this.analyserData = null
    this.ctx = null
  }

  /**
   * Per-frame update. Call from requestAnimationFrame.
   * @param {'idle'|'listening'|'speaking'} mode
   */
  tick(mode) {
    this.mode = mode
    this.t += 0.016

    let target = 0
    if (mode === 'listening') {
      target = this._micLevel()
    } else if (mode === 'speaking') {
      target = this._speechLevel()
    }

    const k = target > this.energy ? SMOOTH_UP : SMOOTH_DOWN
    this.energy += (target - this.energy) * k
    if (this.energy < 0.004) this.energy = 0
    return this.energy
  }

  getEnergy() {
    return this.energy
  }

  _micLevel() {
    if (!this.analyser || !this.analyserData) {
      // Mic not available for visualization — small organic baseline so the
      // cloud still feels alive, without pretending it's real input.
      return 0.06 + 0.04 * Math.sin(this.t * 2.1)
    }
    this.analyser.getByteTimeDomainData(this.analyserData)
    let sum = 0
    const d = this.analyserData
    for (let i = 0; i < d.length; i++) {
      const v = (d[i] - 128) / 128
      sum += v * v
    }
    const rms = Math.sqrt(sum / d.length)
    // rms 0..~0.6 for speech; scale up and clamp
    return Math.min(1, rms * 3.2)
  }

  /** Simulated speech amplitude: syllable rhythm + noise. */
  _speechLevel() {
    const t = this.t + this.phase
    const syll = Math.sin(t * 5.5) * 0.5 + 0.5
    const word = Math.sin(t * 2.3 + 0.7) * 0.5 + 0.5
    const noise = Math.random() * 0.18
    const v = 0.12 + 0.5 * syll * 0.6 + 0.45 * word * 0.4 + noise
    return Math.max(0.05, Math.min(1, v))
  }
}
