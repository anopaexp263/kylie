import { useEffect, useRef } from 'react'

/**
 * A lightweight canvas bar visualizer.
 * Reads the shared `energyRef` every frame — zero React re-renders.
 */

const BAR_COUNT = 28
const GAP = 3

export function Waveform({ energyRef }) {
  const canvasRef = useRef(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    const DPR = Math.min(window.devicePixelRatio || 1, 2)

    const resize = () => {
      const { width, height } = canvas.getBoundingClientRect()
      canvas.width = width * DPR
      canvas.height = height * DPR
    }
    resize()
    window.addEventListener('resize', resize)

    let raf
    const loop = () => {
      const energy = energyRef.current ?? 0
      const w = canvas.width
      const h = canvas.height
      ctx.clearRect(0, 0, w, h)

      const usable = w - GAP * (BAR_COUNT - 1)
      const bw = usable / BAR_COUNT

      for (let i = 0; i < BAR_COUNT; i++) {
        const env = Math.pow(Math.sin((i / (BAR_COUNT - 1)) * Math.PI), 1.5)
        const barH = Math.max(DPR * 2, energy * env * (h - DPR * 6))
        const x = i * (bw + GAP)
        const y = (h - barH) / 2

        // cyan → purple gradient along the bar's height
        const g = ctx.createLinearGradient(0, y, 0, y + barH)
        g.addColorStop(0, 'rgba(103, 232, 249, 0.95)')
        g.addColorStop(0.5, 'rgba(99, 102, 241, 0.9)')
        g.addColorStop(1, 'rgba(139, 92, 246, 0.9)')
        ctx.fillStyle = g

        // rounded bars
        const r = Math.min(bw / 2, barH / 2)
        ctx.beginPath()
        ctx.roundRect(x, y, bw, barH, r)
        ctx.fill()
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)

    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', resize)
    }
  }, [energyRef])

  return <canvas className="waveform" ref={canvasRef} aria-hidden="true" />
}
