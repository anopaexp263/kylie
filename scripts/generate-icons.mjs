/**
 * Generates Kylie's PWA icons (pure Node — no dependencies, no ImageMagick).
 *
 *   npm run icons
 *
 * Renders the puffy cloud onto an RGBA buffer with a soft halo and writes
 * PNGs into public/icons/. The same circle math as the in-app SVG cloud.
 */
import { deflateSync } from 'node:zlib'
import { writeFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'icons')

// ---------------------------------------------------------------------------
// PNG encoder
// ---------------------------------------------------------------------------

const CRC_TABLE = (() => {
  const t = new Int32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c
  }
  return t
})()

function crc32(buf) {
  let c = -1
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8)
  return (c ^ -1) >>> 0
}

function chunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length, 0)
  const t = Buffer.from(type, 'ascii')
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0)
  return Buffer.concat([len, t, data, crc])
}

function encodePNG(width, height, rgba) {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 6 // color type RGBA
  const stride = width * 4
  const raw = Buffer.alloc(height * (stride + 1))
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0 // filter: none
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride)
  }
  const idat = deflateSync(raw, { level: 9 })
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))])
}

// ---------------------------------------------------------------------------
// Cloud renderer (unit space is the 480x300 SVG viewBox)
// ---------------------------------------------------------------------------

const BASE = [240, 232, 175, 62] // ellipse: cx, cy, rx, ry
const PUFFS = [
  [62, 228, 45],
  [95, 215, 68],
  [160, 180, 85],
  [235, 165, 95],
  [310, 182, 82],
  [370, 212, 62],
  [398, 230, 48]
]

// gradient stops (top → bottom)
const STOPS = [
  [0.0, 219, 234, 254],
  [0.16, 147, 197, 253],
  [0.38, 96, 165, 250],
  [0.58, 99, 102, 241],
  [0.78, 139, 92, 246],
  [1.0, 49, 46, 129]
]

function lerp(a, b, t) {
  return a + (b - a) * t
}

function gradientAt(t) {
  t = Math.max(0, Math.min(1, t))
  for (let i = 1; i < STOPS.length; i++) {
    if (t <= STOPS[i][0]) {
      const [t0, r0, g0, b0] = STOPS[i - 1]
      const [t1, r1, g1, b1] = STOPS[i]
      const k = (t - t0) / (t1 - t0)
      return [lerp(r0, r1, k), lerp(g0, g1, k), lerp(b0, b1, k)]
    }
  }
  return [49, 46, 129]
}

function sdEllipse(px, py, [cx, cy, rx, ry]) {
  const dx = (px - cx) / rx
  const dy = (py - cy) / ry
  return Math.sqrt(dx * dx + dy * dy) - 1
}

function sdCircle(px, py, [cx, cy, r]) {
  return Math.hypot(px - cx, py - cy) - r
}

function cloudAlpha(px, py) {
  let sd = sdEllipse(px, py, BASE)
  for (const p of PUFFS) sd = Math.min(sd, sdCircle(px, py, p))
  return sd
}

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

function renderCloud(size, { background = null, scale = 1, offsetY = 0 } = {}) {
  const s = size / 480 // pixels per viewBox unit
  const buf = Buffer.alloc(size * size * 4)
  const cx = size / 2
  const cy = size / 2 + offsetY * size
  const w = 480 * scale

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // map pixel → viewBox coords centered & scaled
      const vx = (x - cx) / s + 240
      const vy = (y - cy) / s + 150
      const sd = cloudAlpha((vx - 240) / scale + 240, (vy - 150) / scale + 150) * s

      const idx = (y * size + x) * 4
      const aa = 1 - smoothstep(-1, 1.2, sd)

      if (background) {
        buf[idx] = background[0]
        buf[idx + 1] = background[1]
        buf[idx + 2] = background[2]
        buf[idx + 3] = 255
      }

      if (aa > 0.003) {
        const t = (vy - 120) / 160 // vertical gradient coord
        const [r, g, b] = gradientAt(t)
        // soft white highlight near the top
        const hd = Math.hypot(vx - 225, vy - 180)
        const hi = Math.max(0, 1 - hd / 130) * 0.22

        if (background) {
          // blend over background
          const a = aa
          const br = r + (255 - r) * hi
          const bg = g + (255 - g) * hi
          const bb = b + (255 - b) * hi
          buf[idx] = lerp(buf[idx], br, a)
          buf[idx + 1] = lerp(buf[idx + 1], bg, a)
          buf[idx + 2] = lerp(buf[idx + 2], bb, a)
        } else {
          buf[idx] = r + (255 - r) * hi
          buf[idx + 1] = g + (255 - g) * hi
          buf[idx + 2] = b + (255 - b) * hi
          buf[idx + 3] = Math.round(255 * aa)
        }
      } else if (!background) {
        // soft halo outside the silhouette
        const halo = Math.max(0, 1 + sd / 42) * 0.32
        if (halo > 0.01) {
          buf[idx] = 79
          buf[idx + 1] = 124
          buf[idx + 2] = 255
          buf[idx + 3] = Math.round(255 * halo * (1 - aa))
        }
      }
    }
  }
  return buf
}

// ---------------------------------------------------------------------------

mkdirSync(OUT, { recursive: true })

const BG = [4, 6, 12]

const jobs = [
  ['icon-64.png', 64, { scale: 0.9 }],
  ['icon-180.png', 180, { scale: 0.92 }],
  ['icon-192.png', 192, { scale: 0.92 }],
  ['icon-512.png', 512, { scale: 0.92 }],
  ['icon-512-maskable.png', 512, { scale: 0.66, background: BG, offsetY: -0.02 }]
]

for (const [name, size, opts] of jobs) {
  const buf = renderCloud(size, opts)
  writeFileSync(join(OUT, name), encodePNG(size, size, buf))
  console.log(`✓ ${name} (${size}×${size})`)
}

console.log('Icons written to public/icons/')
