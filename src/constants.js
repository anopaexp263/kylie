export const PHASE = {
  BOOT: 'boot',
  LOADING: 'loading',
  IDLE: 'idle',
  LISTENING: 'listening',
  THINKING: 'thinking',
  SPEAKING: 'speaking',
  ERROR: 'error',
  UNSUPPORTED: 'unsupported'
}

export const STATUS_TEXT = {
  [PHASE.BOOT]: 'Starting…',
  [PHASE.LOADING]: 'Kylie is waking up…',
  [PHASE.IDLE]: 'Tap to talk',
  [PHASE.LISTENING]: "I'm listening…",
  [PHASE.THINKING]: 'One sec…',
  [PHASE.SPEAKING]: 'Kylie is talking…',
  [PHASE.ERROR]: 'Something went wrong',
  [PHASE.UNSUPPORTED]: ''
}

export const TAGLINE = 'ngatitaure mumwe wangu'

export const APP_NAME = 'KYLIE'

export const APP_VERSION = '0.1.0'
