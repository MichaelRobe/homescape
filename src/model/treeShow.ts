/**
 * custom.10: a light show on the Christmas tree. Any entity bound to the tree (usually a sensor next to the light) can
 * describe what the real lights are doing in its attributes:
 *   colours: ['#rrggbb', ...]   the colours, bottom to top for a per-bulb design, else the effect's colour list
 *   motion:  'still' | 'fade' | 'twinkle' | 'breathe' | 'stripes' | 'bounce' | 'whirlpool' | 'diffuse' | 'spin' |
 *            'spiral' | 'flow' | 'rainbow' | 'marquee' | 'sparkle' | 'brilliant' | 'meteor' (others draw still)
 *   show:    'design' (colours per bulb) | 'effect' (a colour list the motion cycles through) | 'colour'
 *   speed:   0-100
 * The tree's bulbs then simulate it (scene/kit/household.tsx > ShowLights). Pure helpers, no three.
 */
import type { HassEntity } from '@/ha/types'

export type TreeShow = { colours: string[]; motion: string; perBulb: boolean; speed: number }

const HEX = /^#?[0-9a-f]{6}$/i

/** The show described by the first bound entity with a colours attribute, or null. */
export function treeShowOf(ents: HassEntity[]): TreeShow | null {
  for (const e of ents) {
    const a = e?.attributes
    const raw = a?.colours
    if (!Array.isArray(raw)) continue
    const colours = raw.filter((c): c is string => typeof c === 'string' && HEX.test(c)).map((c) => (c.startsWith('#') ? c : `#${c}`))
    if (!colours.length) continue
    const motion = typeof a.motion === 'string' ? a.motion.toLowerCase() : 'still'
    const speed = typeof a.speed === 'number' && Number.isFinite(a.speed) ? Math.max(0, Math.min(100, a.speed)) : 50
    return { colours, motion, perBulb: a.show === 'design', speed }
  }
  return null
}

/** Small stable hash of two integers to [0, 1): which bulbs sparkle in a given time step. */
export function hash2(a: number, b: number) {
  let h = (a * 374761393 + b * 668265263) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

const frac = (x: number) => x - Math.floor(x)

/**
 * One bulb of the show: which colour (a position in the colour list, fractional values blend two neighbours) and how
 * bright (0-1). h: the bulb's height on the tree (0 bottom, 1 top), turn: its angle around the trunk in turns (0-1),
 * i / n: its index, t: seconds.
 */
export function bulbAt(show: TreeShow, h: number, turn: number, i: number, n: number, t: number): { at: number; blend: boolean; level: number } {
  const len = show.colours.length
  const s = show.speed <= 0 ? 0 : 0.3 + (show.speed / 100) * 1.2
  const T = t * s
  if (show.perBulb) {
    const at = Math.min(len - 1, Math.floor(h * len))
    switch (show.motion) {
      case 'fade':
        return { at, blend: false, level: 0.7 + 0.3 * Math.sin(T * 1.4 + i * 0.37) }
      case 'twinkle':
        return hash2(i, Math.floor(T * 3)) < 0.05 ? { at: -1, blend: false, level: 1 } : { at, blend: false, level: 1 }
      case 'breathe':
        return { at, blend: false, level: 0.08 + 0.92 * (0.5 + 0.5 * Math.sin(T * 1.8)) }
      default:
        return { at, blend: false, level: 1 }
    }
  }
  const idx = (x: number) => ((Math.floor(x) % len) + len) % len
  switch (show.motion) {
    case 'stripes':
      return { at: idx(h * len * 2 - T * 1.5), blend: false, level: 1 }
    case 'bounce': {
      const k = Math.floor(T * 0.8 / Math.PI + 0.5)
      const p = 0.5 + 0.5 * Math.sin(T * 1.6)
      return Math.abs(h - p) < 0.14 ? { at: idx(k), blend: false, level: 1 } : { at: idx(k + 1), blend: false, level: 0.1 }
    }
    case 'whirlpool':
      return { at: idx((turn + h * 2) * len + T * 1.2), blend: false, level: 1 }
    case 'diffuse':
      return { at: idx(Math.abs(h - 0.5) * 2 * len - T * 1.2), blend: false, level: 1 }
    case 'spin':
      return { at: idx((turn + T * 0.4) * len), blend: false, level: 1 }
    case 'spiral':
      return { at: idx((turn + h * 2.5 - T * 0.5) * len), blend: false, level: 1 }
    case 'flow':
      return { at: frac(h - T * 0.25) * len, blend: true, level: 1 }
    case 'rainbow':
      return { at: frac((i / n) * 2 - T * 0.35) * len, blend: true, level: 1 }
    case 'fade':
      return { at: frac(T * 0.12) * len, blend: true, level: 1 }
    case 'marquee':
      return { at: idx(i / 4), blend: false, level: (i + Math.floor(T * 6)) % 3 === 0 ? 1 : 0.1 }
    case 'breathe':
      return { at: idx(T * 0.28), blend: false, level: 0.06 + 0.94 * Math.max(0, Math.sin(T * 0.28 * Math.PI * 2 - Math.PI / 2) * 0.5 + 0.5) }
    case 'sparkle': {
      const r = hash2(i, Math.floor(T * 4))
      return r < 0.1 ? { at: idx(r * 97), blend: false, level: 1 } : { at: idx(i), blend: false, level: 0.12 }
    }
    case 'brilliant': {
      const r = hash2(i, Math.floor(T * 2 + hash2(i, 7) * 3))
      return { at: idx(r * 101), blend: false, level: 0.35 + 0.65 * r }
    }
    case 'meteor': {
      const run = T * 0.4
      const d = frac(run) * 1.3 - h
      return d >= 0 && d < 0.3 ? { at: idx(Math.floor(run)), blend: false, level: (1 - d / 0.3) ** 2 } : { at: idx(Math.floor(run)), blend: false, level: 0.04 }
    }
    default:
      return { at: idx(i), blend: false, level: 1 }
  }
}

/** Whether the show changes over time (frames are only requested then). */
export const showMoves = (show: TreeShow) => show.speed > 0 && !['still', 'colour'].includes(show.motion) && !(show.colours.length < 2 && ['stripes', 'whirlpool', 'diffuse', 'spin', 'spiral', 'flow', 'rainbow'].includes(show.motion))

/** Average colour of a show (the light it throws on the room): '#rrggbb'. */
export function showAverage(show: TreeShow) {
  let r = 0
  let g = 0
  let b = 0
  for (const c of show.colours) {
    const v = parseInt(c.slice(1), 16)
    r += (v >> 16) & 255
    g += (v >> 8) & 255
    b += v & 255
  }
  const n = show.colours.length
  const to = (x: number) => Math.round(x / n).toString(16).padStart(2, '0')
  return `#${to(r)}${to(g)}${to(b)}`
}
