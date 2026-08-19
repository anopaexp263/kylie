import { useCallback, useEffect, useRef, useState } from 'react'
import { AudioEngine } from '../voice/audioAnalyzer'
import { SpeechRecognitionController } from '../voice/speechRecognition'
import { SpeechController } from '../voice/speechSynthesis'
import {
  microphoneApiSupported,
  speechRecognitionSupported,
  speechSynthesisSupported
} from '../diagnostics'

/**
 * Orchestrates all voice I/O: mic visualization, speech recognition and
 * speech synthesis. Exposes a tiny imperative API for the App to drive:
 *   startListening / stopListening / speak / stopSpeaking
 *
 * `energyRef` is a shared mutable ref (0..1) updated on a rAF loop — the
 * Cloud and Waveform read it every frame without triggering React renders.
 */
export function useVoice({ onUserSpeech }) {
  const audioRef = useRef(null)
  if (!audioRef.current) audioRef.current = new AudioEngine()

  const srRef = useRef(null)
  if (!srRef.current) {
    srRef.current = new SpeechRecognitionController({
      onFinal: (text) => {
        // Emit final transcripts to the app (empty ones included — the app
        // decides how to handle "nothing heard").
        pendingRef.current = text
        onUserSpeechRef.current?.(text)
      },
      onError: (code, message) => {
        onVoiceErrorRef.current?.(code, message)
      }
    })
  }

  const speechRef = useRef(null)
  if (!speechRef.current) {
    speechRef.current = new SpeechController({
      onStart: () => onSpeakStateRef.current?.(true),
      onEnd: () => onSpeakStateRef.current?.(false)
    })
  }

  // Latest-callback refs so hooks can be recreated without breaking the loop.
  const onUserSpeechRef = useRef(onUserSpeech)
  onUserSpeechRef.current = onUserSpeech
  const onVoiceErrorRef = useRef(null)
  const onSpeakStateRef = useRef(null)
  const pendingRef = useRef('')

  const energyRef = useRef(0)
  const modeRef = useRef('idle')
  const [micPermission, setMicPermission] = useState('unknown')
  const [voices, setVoices] = useState(() => speechRef.current.getVoices())

  // ---- rAF loop: keep `energyRef` fresh ---------------------------------
  useEffect(() => {
    let raf
    const loop = () => {
      energyRef.current = audioRef.current.tick(modeRef.current)
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [energyRef])

  // Refresh the voice list when the browser populates it.
  useEffect(() => {
    const refresh = () => setVoices(speechRef.current.getVoices())
    window.speechSynthesis?.addEventListener?.('voiceschanged', refresh)
    const t = setTimeout(refresh, 400)
    return () => {
      window.speechSynthesis?.removeEventListener?.('voiceschanged', refresh)
      clearTimeout(t)
    }
  }, [])

  // Cleanup on unmount.
  useEffect(() => {
    return () => {
      speechRef.current?.stop()
      audioRef.current?.stopMic()
    }
  }, [])

  const setMode = useCallback((mode) => {
    modeRef.current = mode
  }, [])

  const startListening = useCallback(async ({ lang } = {}) => {
    modeRef.current = 'listening'
    // 1) Open the mic for visualization (best-effort).
    const micOk = await audioRef.current.startMic()
    setMicPermission(micOk ? 'granted' : 'unavailable')

    // 2) Start recognition. If the browser objects to two mic consumers,
    // release ours and retry once with recognition alone.
    const started = srRef.current.start({ lang })
    if (!started) {
      await audioRef.current.stopMic()
      srRef.current.start({ lang })
    }
  }, [])

  const stopListening = useCallback(() => {
    modeRef.current = 'idle'
    srRef.current.stop()
    audioRef.current.stopMic()
  }, [])

  const cancelListening = useCallback(() => {
    modeRef.current = 'idle'
    srRef.current.abort()
    audioRef.current.stopMic()
  }, [])

  const speak = useCallback((text, { voiceURI, rate, volume, lang } = {}) => {
    modeRef.current = 'speaking'
    const ok = speechRef.current.speak(text, { voiceURI, rate, volume, lang })
    if (!ok) {
      modeRef.current = 'idle'
    }
    return ok
  }, [])

  const stopSpeaking = useCallback(() => {
    modeRef.current = 'idle'
    speechRef.current.stop()
  }, [])

  const supports = {
    recognition: speechRecognitionSupported(),
    synthesis: speechSynthesisSupported(),
    microphone: microphoneApiSupported()
  }

  return {
    energyRef,
    micPermission,
    voices,
    supports,
    setMode,
    startListening,
    stopListening,
    cancelListening,
    speak,
    stopSpeaking,
    isSpeaking: () => speechRef.current.isSpeaking(),
    setOnVoiceError: (fn) => {
      onVoiceErrorRef.current = fn
    },
    setOnSpeakState: (fn) => {
      onSpeakStateRef.current = fn
    },
    getPendingText: () => pendingRef.current
  }
}
