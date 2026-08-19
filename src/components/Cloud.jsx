import { useEffect, useRef } from 'react'
import { PHASE } from '../constants'

/**
 * Kylie's animated cloud — the visual identity of the app.
 *
 * Built from an SVG puffy cloud (gradient blue → deep blue → purple → cyan),
 * soft blurred glow layers, and a canvas particle field. A single rAF loop
 * reads the shared `energyRef` (0..1) and drives scale, glow and particles
 * directly via CSS custom properties — no React re-renders per frame.
 */

function phaseGlow(phase) {
  switch (phase) {
    case PHASE.LISTENING:
      return { base: 0.55, energy: 0.5, scale: 0.05 }
    case PHASE.SPEAKING:
      return { base: 0.6, energy: 0.6, scale: 0.06 }
    case PHASE.THINKING:
      return { base: 0.38, energy: 0.25, scale: 0.03 }
    case PHASE.LOADING:
    case PHASE.BOOT:
      return { base: 0.3, energy: 0.15, scale: 0.02 }
    case PHASE.ERROR:
      return { base: 0.2, energy: 0, scale: 0 }
    default:
      return { base: 0.26, energy: 0.1, scale: 0.015 }
  }
}

export function Cloud({ phase, energyRef }) {
  const rootRef = useRef(null)
  const canvasRef = useRef(null)
  const phaseRef = useRef(phase)
  phaseRef.current = phase

  useEffect(() => {
    const root = rootRef.current
    const canvas = canvasRef.current
    if (!root || !canvas) return
    const ctx = canvas.getContext('2d')
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches

    // ---- particles ------------------------------------------------------
    const DPR = Math.min(window.devicePixelRatio || 1, 2)
    const COUNT = 26
    let particles = []
    let width = 0
    let height = 0

    const resize = () => {
      const rect = root.getBoundingClientRect()
      width = rect.width
      height = rect.height
      canvas.width = width * DPR
      canvas.height = height * DPR
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0)
      particles = Array.from({ length: COUNT }, () => spawn(true))
    }

    const spawn = (anywhere) => ({
      x: Math.random() * width,
      y: anywhere ? Math.random() * height : height + 10,
      r: 0.8 + Math.random() * 2.4,
      vy: 0.12 + Math.random() * 0.35,
      vx: (Math.random() - 0.5) * 0.12,
      drift: Math.random() * Math.PI * 2,
      a: 0.15 + Math.random() * 0.4
    })

    let raf
    let t = 0

    const drawParticles = (energy) => {
      ctx.clearRect(0, 0, width, height)
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i]
        t += 0.0004
        p.y -= p.vy * (1 + energy * 1.6)
        p.x += p.vx + Math.sin(p.drift + t * 40) * 0.08 * (1 + energy * 2)
        if (p.y < -12) particles[i] = spawn(false)
        if (p.x < -12) p.x = width + 12
        if (p.x > width + 12) p.x = -12

        const alpha = p.a * (0.35 + energy * 0.65)
        const hue = 195 + Math.random() * 40
        ctx.beginPath()
        ctx.fillStyle = `hsla(${hue}, 90%, 72%, ${alpha})`
        ctx.arc(p.x, p.y, p.r * (0.8 + energy), 0, Math.PI * 2)
        ctx.fill()
      }
    }

    // ---- main loop: energy → scale/glow/particles ----------------------
    const loop = () => {
      const energy = energyRef.current ?? 0
      const cfg = phaseGlow(phaseRef.current)

      root.style.setProperty('--glow', (cfg.base + energy * cfg.energy).toFixed(3))
      const body = root.querySelector('.cloud-body')
      if (body) {
        const s = 1 + energy * cfg.scale
        body.style.transform = `scale(${s.toFixed(4)})`
      }

      if (!reduced) {
        drawParticles(energy)
      } else {
        ctx.clearRect(0, 0, width, height)
      }
      raf = requestAnimationFrame(loop)
    }

    resize()
    window.addEventListener('resize', resize)
    if (!reduced) {
      raf = requestAnimationFrame(loop)
    } else {
      // Static frame once.
      drawParticles(0)
    }
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', resize)
    }
  }, [energyRef])

  return (
    <div className={`cloud state-${phase}`} ref={rootRef} data-phase={phase}>
      <canvas className="cloud-particles" ref={canvasRef} aria-hidden="true" />
      <svg
        className="cloud-shape"
        viewBox="0 0 480 300"
        aria-hidden="true"
        focusable="false"
      >
        <defs>
          <linearGradient id="kylieCloudGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#dbeafe" />
            <stop offset="16%" stopColor="#93c5fd" />
            <stop offset="38%" stopColor="#60a5fa" />
            <stop offset="58%" stopColor="#6366f1" />
            <stop offset="78%" stopColor="#8b5cf6" />
            <stop offset="100%" stopColor="#312e81" />
          </linearGradient>
          <radialGradient id="kylieGlowCyan" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.9" />
            <stop offset="100%" stopColor="#22d3ee" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="kylieGlowPurple" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#8b5cf6" stopOpacity="0.85" />
            <stop offset="100%" stopColor="#8b5cf6" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="kylieGlowBlue" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.7" />
            <stop offset="100%" stopColor="#3b82f6" stopOpacity="0" />
          </radialGradient>
          <filter id="kylieBlur" x="-60%" y="-60%" width="220%" height="220%">
            <feGaussianBlur stdDeviation="16" />
          </filter>
        </defs>

        {/* ambient glows — opacity driven by --glow */}
        <circle
          className="cloud-glow cloud-glow--cyan"
          cx="318"
          cy="140"
          r="150"
          fill="url(#kylieGlowCyan)"
          filter="url(#kylieBlur)"
        />
        <circle
          className="cloud-glow cloud-glow--purple"
          cx="130"
          cy="235"
          r="160"
          fill="url(#kylieGlowPurple)"
          filter="url(#kylieBlur)"
        />
        <circle
          className="cloud-glow cloud-glow--blue"
          cx="240"
          cy="150"
          r="180"
          fill="url(#kylieGlowBlue)"
          filter="url(#kylieBlur)"
        />

        {/* the cloud body */}
        <g className="cloud-body">
          <ellipse cx="240" cy="232" rx="175" ry="62" fill="url(#kylieCloudGrad)" />
          <circle cx="62" cy="228" r="45" fill="url(#kylieCloudGrad)" />
          <circle cx="95" cy="215" r="68" fill="url(#kylieCloudGrad)" />
          <circle cx="160" cy="180" r="85" fill="url(#kylieCloudGrad)" />
          <circle cx="235" cy="165" r="95" fill="url(#kylieCloudGrad)" />
          <circle cx="310" cy="182" r="82" fill="url(#kylieCloudGrad)" />
          <circle cx="370" cy="212" r="62" fill="url(#kylieCloudGrad)" />
          <circle cx="398" cy="230" r="48" fill="url(#kylieCloudGrad)" />

          {/* soft white highlights */}
          <ellipse
            cx="212"
            cy="180"
            rx="92"
            ry="30"
            fill="#ffffff"
            opacity="0.28"
            filter="url(#kylieBlur)"
          />
          <ellipse
            cx="318"
            cy="200"
            rx="44"
            ry="13"
            fill="#ffffff"
            opacity="0.18"
            filter="url(#kylieBlur)"
          />
          <ellipse
            cx="150"
            cy="210"
            rx="40"
            ry="11"
            fill="#ffffff"
            opacity="0.14"
            filter="url(#kylieBlur)"
          />
        </g>
      </svg>
    </div>
  )
}
