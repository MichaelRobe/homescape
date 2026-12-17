import * as THREE from 'three'
import { useMemo } from 'react'
import { BOOK_COLORS, C, tone } from './palette'
import { useLitMaterial } from './effects'
import { Ball, Box, Cyl, mat, rng } from './primitives'
import { blockFace, hip, HostBlock } from './block'
import type { Visual } from './visual'
import { Static } from './Static'

/*
 * Custom (fork): furniture ported from the Home 3D model (D:\homelab\home3d), redrawn in Homescape's style: rounded boxes,
 * soft colors, no textures. Measurements follow the real pieces (IKEA VIMLE, RÅDMANSÖ...). Same local convention as the
 * rest of the kit: origin at the center of the footprint on the floor, front at +z, width along x, meters.
 */

type P = { v: Visual }
type V3 = [number, number, number]

/** Body color: pale gray when unavailable, otherwise the color picked on the card (Item.body) or the default. */
const bodyOf = (v: Visual, def: string) => (v.unavailable ? '#9aa0b8' : (v.opts.body ?? def))

const UP = new THREE.Vector3(0, 1, 0)
/** A round bar from a to b (tubes of the pull-up tower, the arc lamp's stem) */
function Rod({ a, b, r, color, segments = 12 }: { a: V3; b: V3; r: number; color: string; segments?: number }) {
  const A = new THREE.Vector3(...a)
  const B = new THREE.Vector3(...b)
  const d = B.clone().sub(A)
  const h = d.length()
  const q = new THREE.Quaternion().setFromUnitVectors(UP, d.normalize())
  const p = A.add(B).multiplyScalar(0.5)
  return <Cyl r={r} h={h} position={[p.x, p.y, p.z]} quaternion={q} color={color} segments={segments} />
}

const OAK = C.kraft
const LINEN = '#f1ede4'

/** A plump cushion leaning back (rx), turned (ry) and tilted (rz) */
function Pillow({ size, at, rot = [0, 0, 0], color }: { size: V3; at: V3; rot?: V3; color: string }) {
  return <Box size={size} position={at} rotation={rot} color={color} radius={Math.min(size[1], size[2]) * 0.45} />
}

/** A few books standing on a shelf, from x0 to the right */
function Books({ x0, y, z, n, seed = 0, h = 0.2 }: { x0: number; y: number; z: number; n: number; seed?: number; h?: number }) {
  const widths = Array.from({ length: n }, (_, i) => 0.03 + ((i * 7 + seed) % 3) * 0.008)
  return (
    <>
      {widths.map((w, i) => {
        const hh = h * (0.82 + ((i * 5 + seed) % 4) * 0.06)
        const x = x0 + widths.slice(0, i).reduce((a, b) => a + b + 0.004, 0)
        return <Box key={i} size={[w, hh, 0.16]} position={[x + w / 2, y + hh / 2, z]} color={BOOK_COLORS[(i + seed) % BOOK_COLORS.length]} shadow={false} />
      })}
    </>
  )
}

/**
 * Pull-up tower (power tower): two uprights on long feet, a pull-up bar on top, dip handles with arm pads and a back pad.
 * Item.body is the frame color. 1.05 × 0.95 m, 2.17 m high.
 */
export function PullUpTower({ v }: P) {
  const frame = bodyOf(v, C.ink)
  const pad = C.inkSoft
  return (
    <group position={[0, 0, -0.025]}>
      {[-0.33, 0.33].map((x) => (
        <group key={x}>
          <Rod a={[x, 0.04, -0.35]} b={[x, 2.1, -0.35]} r={0.026} color={frame} />
          <Box size={[0.06, 0.05, 0.95]} position={[x, 0.025, 0.05]} color={frame} radius={0.015} />
          <Rod a={[x, 2.1, -0.35]} b={[x, 2.15, -0.05]} r={0.021} color={frame} />
          {/* dip arm with its pad and grip */}
          <Rod a={[x, 1.25, -0.35]} b={[x, 1.25, 0.22]} r={0.021} color={frame} />
          <Box size={[0.1, 0.045, 0.28]} position={[x, 1.295, -0.12]} color={pad} radius={0.018} />
          <Cyl r={0.03} h={0.12} position={[x, 1.25, 0.2]} rotation={[Math.PI / 2, 0, 0]} color={pad} segments={14} />
          {/* knee-raise handle low down */}
          <Rod a={[x, 0.55, -0.35]} b={[x, 0.55, -0.1]} r={0.018} color={frame} />
          <Box size={[0.08, 0.06, 0.08]} position={[x, 0.025, 0.5]} color={pad} radius={0.02} />
        </group>
      ))}
      <Box size={[0.9, 0.05, 0.05]} position={[0, 0.025, -0.42]} color={C.coral} radius={0.015} />
      {/* pull-up bar with foam grips at the ends */}
      <Rod a={[-0.52, 2.15, -0.05]} b={[0.52, 2.15, -0.05]} r={0.019} color={C.steel} />
      {[-0.44, 0.44].map((x) => (
        <Cyl key={x} r={0.026} h={0.16} position={[x, 2.15, -0.05]} rotation={[0, 0, Math.PI / 2]} color={pad} segments={14} />
      ))}
      <Rod a={[-0.33, 1.25, -0.35]} b={[0.33, 1.25, -0.35]} r={0.02} color={frame} />
      <Rod a={[-0.33, 0.9, -0.35]} b={[0.33, 0.9, -0.35]} r={0.02} color={frame} />
      <Box size={[0.24, 0.38, 0.06]} position={[0, 1.53, -0.31]} color={pad} radius={0.025} />
    </group>
  )
}

/** A pair of hex dumbbells side by side on the floor. Item.body is the weight color. */
export function Dumbbells({ v }: P) {
  const w = bodyOf(v, C.ink)
  return (
    <group>
      {[-0.09, 0.09].map((z) => (
        <group key={z}>
          <Cyl r={0.014} h={0.3} position={[0, 0.065, z]} rotation={[0, 0, Math.PI / 2]} color={C.steel} segments={10} />
          {[-0.12, 0.12].map((x) => (
            <Cyl key={x} r={0.065} h={0.07} position={[x, 0.065, z]} rotation={[0, 0, Math.PI / 2]} color={w} segments={6} />
          ))}
        </group>
      ))}
    </group>
  )
}

/**
 * Boxy modular sofa (Sofa with Item.style 'boxy', like IKEA VIMLE): square arms, a deep low base, one seat and one back
 * cushion per seat, scatter cushions. W is the width (Item.len); the depth is the sofa footprint's 0.9 m. Seat top at
 * 0.48 m, like the classic sofa, so people sit the same way (model/people.ts).
 */
export function BoxySofa({ W, body, chaise }: { W: number; body: string; chaise?: { side: 1 | -1; len2: number } }) {
  const D = 0.9
  const cushion = tone(body, 0.04)
  const n = W >= 2 ? 3 : 2
  const inner = W - 0.4
  const step = inner / n
  const seats = Array.from({ length: n }, (_, k) => -inner / 2 + step * (k + 0.5))
  const accents = ['#9fb39a', LINEN, '#d9c8a8', C.terracotta]
  return (
    <group>
      <Box size={[W, 0.29, D]} position={[0, 0.165, 0]} color={body} radius={0.02} />
      {[-1, 1].map((s) => {
        // custom.3: the chaise (an L variant) runs this end's base, arm and seat forward to len2
        const run = chaise && chaise.side === s ? chaise.len2 : D
        return <Box key={s} size={[0.2, 0.65, run]} position={[s * (W / 2 - 0.1), 0.345, -D / 2 + run / 2]} color={body} radius={0.035} />
      })}
      {chaise && <Box size={[step + 0.2, 0.29, chaise.len2 - D]} position={[chaise.side * (W / 2 - (step + 0.2) / 2), 0.165, D / 2 + (chaise.len2 - D) / 2]} color={body} radius={0.02} />}
      <Box size={[W - 0.39, 0.6, 0.2]} position={[0, 0.35, -D / 2 + 0.1]} color={body} radius={0.035} />
      {seats.map((x) => (
        <group key={x}>
          {chaise && Math.sign(x) === chaise.side && Math.abs(x) > inner / 2 - step ? (
            <Box size={[step - 0.012, 0.17, chaise.len2 - 0.24]} position={[x, 0.395, -D / 2 + 0.2 + (chaise.len2 - 0.24) / 2]} color={cushion} radius={0.03} />
          ) : (
            <Box size={[step - 0.012, 0.17, D - 0.24]} position={[x, 0.395, 0.1]} color={cushion} radius={0.03} />
          )}
          <Box size={[step - 0.016, 0.4, 0.2]} position={[x, 0.66, -0.19]} rotation={[-0.14, 0, 0]} color={cushion} radius={0.06} />
        </group>
      ))}
      <Pillow size={[0.46, 0.46, 0.15]} at={[-(W / 2 - 0.42), 0.7, -0.02]} rot={[-0.42, 0.4, 0.1]} color={accents[0]} />
      <Pillow size={[0.44, 0.44, 0.15]} at={[-(W / 2 - 0.66), 0.68, 0.05]} rot={[-0.5, 0.12, -0.1]} color={accents[1]} />
      <Pillow size={[0.46, 0.46, 0.15]} at={[W / 2 - 0.42, 0.7, -0.02]} rot={[-0.42, -0.4, -0.08]} color={accents[2]} />
      <Pillow size={[0.42, 0.28, 0.12]} at={[W / 2 - 0.5, 0.56, 0.22]} rot={[-1, -0.3, 0]} color={accents[3]} />
      {/* a throw over the right arm */}
      <Box size={[0.22, 0.035, 0.42]} position={[W / 2 - 0.1, 0.69, 0.05]} color={C.terracotta} radius={0.015} />
      <Box size={[0.035, 0.3, 0.42]} position={[W / 2 + 0.005, 0.54, 0.05]} color={C.terracotta} radius={0.015} />
    </group>
  )
}

/**
 * Upholstered bed (Bed with Item.style 'upholstered'): a tall channel-tufted headboard, a slim padded rail on tapered oak
 * legs, linen bedding, layered cushions and a throw at the foot. W is the width (Item.len), 2.1 m long. The headboard's
 * front stays where the classic bed's is, so the headboard light (Bed) sits on it the same way.
 */
export function UpholsteredBed({ W, body }: { W: number; body: string }) {
  const groove = tone(body, -0.06)
  const channels = Math.max(3, Math.round(W / 0.16))
  const pillows = W >= 1.3 ? [-(W / 4 - 0.03), W / 4 - 0.03] : [0]
  const cush = W >= 1.3
  return (
    <group>
      {[
        [-1, -0.9],
        [1, -0.9],
        [-1, 0.94],
        [1, 0.94],
      ].map(([sx, z]) => (
        <Cyl key={`${sx}${z}`} r={0.017} rTop={0.024} h={0.2} position={[sx * (W / 2 - 0.08), 0.1, z]} rotation={[z > 0 ? 0.1 : -0.1, 0, sx * -0.1]} color={OAK} segments={12} />
      ))}
      <Box size={[W, 0.2, 2.02]} position={[0, 0.28, 0.02]} color={body} radius={0.04} />
      {/* headboard: front face at z -0.955 like the classic bed */}
      <Box size={[W + 0.02, 1.0, 0.09]} position={[0, 0.69, -1.0]} color={body} radius={0.04} />
      {Array.from({ length: channels - 1 }, (_, i) => -W / 2 + ((i + 1) * W) / channels).map((x) => (
        <Box key={x} size={[0.012, 0.84, 0.006]} position={[x, 0.73, -0.955]} color={groove} shadow={false} />
      ))}
      <Box size={[W - 0.1, 0.2, 1.92]} position={[0, 0.44, 0.04]} color={C.white} radius={0.05} />
      <Box size={[W + 0.02, 0.08, 1.42]} position={[0, 0.56, 0.31]} color={LINEN} radius={0.04} />
      <Box size={[W + 0.04, 0.03, 0.48]} position={[0, 0.605, 0.66]} color={tone(body, 0.12)} radius={0.012} />
      <Box size={[W + 0.04, 0.032, 0.08]} position={[0, 0.606, 0.38]} color="#c9b79a" radius={0.012} />
      {pillows.map((x) => (
        <Pillow key={x} size={[W >= 1.3 ? 0.62 : 0.6, 0.38, 0.15]} at={[x, 0.72, -0.82]} rot={[-0.3, 0, 0]} color={LINEN} />
      ))}
      {cush ? (
        <>
          <Pillow size={[0.46, 0.42, 0.14]} at={[-W / 4, 0.72, -0.68]} rot={[-0.42, 0.12, 0.03]} color={C.terracotta} />
          <Pillow size={[0.44, 0.4, 0.14]} at={[W / 4 - 0.12, 0.71, -0.67]} rot={[-0.42, -0.1, -0.04]} color={tone(body, -0.08)} />
          <Pillow size={[0.4, 0.36, 0.13]} at={[W / 2 - 0.25, 0.68, -0.57]} rot={[-0.5, -0.25, 0.05]} color={C.sun} />
          <Pillow size={[0.56, 0.3, 0.13]} at={[0, 0.66, -0.52]} rot={[-0.6, 0.04, 0]} color="#7f9a80" />
        </>
      ) : (
        <Pillow size={[0.42, 0.36, 0.13]} at={[0, 0.68, -0.6]} rot={[-0.5, 0, 0]} color={C.terracotta} />
      )}
    </group>
  )
}

/** Box footstool (like IKEA VIMLE's): an upholstered base and a seat cushion. Item.body is the fabric. 0.98 × 0.73 m. */
export function Footstool({ v }: P) {
  const body = bodyOf(v, '#d6cdbd')
  return (
    <group>
      <Box size={[0.98, 0.29, 0.73]} position={[0, 0.165, 0]} color={body} radius={0.02} />
      <Box size={[0.96, 0.17, 0.71]} position={[0, 0.395, 0]} color={tone(body, 0.04)} radius={0.035} />
    </group>
  )
}

/** Bench at the foot of the bed: a padded seat on oak legs with a stretcher, folded blankets on one end. Item.body: seat. */
export function BedBench({ v }: P) {
  const seat = bodyOf(v, '#e6dccb')
  return (
    <group>
      {[-0.54, 0.54].flatMap((x) => [-0.15, 0.15].map((z) => <Box key={`${x}${z}`} size={[0.04, 0.33, 0.04]} position={[x, 0.165, z]} color={OAK} radius={0.008} />))}
      {[-0.54, 0.54].map((x) => (
        <Box key={x} size={[0.03, 0.03, 0.3]} position={[x, 0.12, 0]} color={OAK} />
      ))}
      <Box size={[1.1, 0.03, 0.03]} position={[0, 0.12, 0]} color={OAK} />
      <Box size={[1.2, 0.12, 0.4]} position={[0, 0.38, 0]} color={seat} radius={0.04} />
      <Box size={[0.42, 0.06, 0.36]} position={[0.3, 0.47, 0]} color={C.sun} radius={0.02} />
      <Box size={[0.38, 0.05, 0.34]} position={[0.3, 0.525, 0]} color="#7f9a80" radius={0.02} />
    </group>
  )
}

/**
 * Sideboard (from the photo: four white doors, an open oak cubby with a shelf between the third and fourth, tapered oak
 * legs); top at 0.77 m, where lamps and decor can stand (rules.ts SURFACE_Y). Item.body: carcass and doors, Item.top: the
 * wood of the cubby and legs.
 */
export function Sideboard({ v }: P) {
  const body = bodyOf(v, C.offWhite)
  const wood = v.opts.top ?? OAK
  const seam = tone(body, -0.14)
  const dw = 0.31
  const doors = [-0.81 + dw / 2, -0.81 + dw * 1.5, -0.81 + dw * 2.5, 0.81 - dw / 2]
  const cub = [-0.81 + dw * 3, 0.81 - dw]
  const cx = (cub[0] + cub[1]) / 2
  const cw = cub[1] - cub[0]
  return (
    <group>
      {[-0.74, 0.74].flatMap((x) => [-0.14, 0.14].map((z) => <Cyl key={`${x}${z}`} r={0.022} rTop={0.016} h={0.15} position={[x, 0.075, z]} color={wood} segments={12} />))}
      <Box size={[1.62, 0.6, 0.4]} position={[0, 0.45, -0.005]} color={body} radius={0.008} />
      {doors.map((x) => (
        <Box key={x} size={[dw - 0.006, 0.59, 0.016]} position={[x, 0.45, 0.2]} color={body} radius={0.004} />
      ))}
      {doors.slice(0, 2).map((x) => (
        <Box key={x} size={[0.004, 0.58, 0.004]} position={[x + dw / 2, 0.45, 0.209]} color={seam} shadow={false} />
      ))}
      {/* the open cubby: oak inside, a shelf, a few glasses */}
      <Box size={[cw, 0.58, 0.37]} position={[cx, 0.45, 0.025]} color={wood} />
      <Box size={[cw - 0.03, 0.27, 0.36]} position={[cx, 0.31, 0.04]} color={tone(wood, -0.2)} />
      <Box size={[cw - 0.03, 0.25, 0.36]} position={[cx, 0.6, 0.04]} color={tone(wood, -0.2)} />
      <Box size={[cw - 0.03, 0.018, 0.37]} position={[cx, 0.455, 0.035]} color={wood} />
      {[-0.08, 0, 0.08].map((x) => (
        <Cyl key={x} r={0.025} rTop={0.035} h={0.12} position={[cx + x, 0.53, 0.06]} material={mat('#e8f0f4', { opacity: 0.6 })} segments={12} shadow={false} />
      ))}
      <Box size={[1.64, 0.025, 0.41]} position={[0, 0.7625, 0]} color={body} radius={0.006} />
    </group>
  )
}

/**
 * Chest of three drawers on slim black legs with brass feet and knobs (like IKEA RÅDMANSÖ, 90 × 48 × 81 cm, 13 cm clear
 * underneath). Top at 0.81 m. Item.body: the wood.
 */
export function DrawerChest({ v }: P) {
  const wood = bodyOf(v, '#8a5a3b')
  const brass = '#c9a45c'
  return (
    <group>
      {[-0.33, 0.33].flatMap((x) => [-0.17, 0.17].map((z) => (
        <group key={`${x}${z}`}>
          <Cyl r={0.011} h={0.13} position={[x, 0.065, z]} color={C.ink} segments={10} />
          <Cyl r={0.013} h={0.012} position={[x, 0.006, z]} color={brass} segments={10} />
        </group>
      )))}
      <Box size={[0.9, 0.68, 0.48]} position={[0, 0.47, 0]} color={wood} radius={0.012} />
      <Box size={[0.92, 0.025, 0.49]} position={[0, 0.8, 0]} color={tone(wood, 0.04)} radius={0.008} />
      {[0, 1, 2].map((i) => (
        <group key={i}>
          <Box size={[0.85, 0.2, 0.02]} position={[0, 0.256 + i * 0.212, 0.245]} color={tone(wood, 0.05)} radius={0.006} />
          <Cyl r={0.012} h={0.025} position={[0, 0.256 + i * 0.212, 0.265]} rotation={[Math.PI / 2, 0, 0]} color={brass} segments={12} />
        </group>
      ))}
    </group>
  )
}

/** Hall console table: a narrow top, aprons, two lower shelves (books on the bottom one) on square legs. Item.body. */
export function ConsoleTable({ v }: P) {
  const body = bodyOf(v, '#7d8f84')
  return (
    <group>
      {[-0.43, 0.43].flatMap((x) => [-0.13, 0.13].map((z) => <Box key={`${x}${z}`} size={[0.04, 0.77, 0.04]} position={[x, 0.385, z]} color={body} radius={0.006} />))}
      <Box size={[0.92, 0.03, 0.32]} position={[0, 0.785, 0]} color={body} radius={0.008} />
      {[-0.13, 0.13].map((z) => (
        <Box key={z} size={[0.84, 0.06, 0.02]} position={[0, 0.74, z]} color={body} />
      ))}
      <Box size={[0.84, 0.02, 0.26]} position={[0, 0.61, 0]} color={body} />
      <Box size={[0.84, 0.02, 0.26]} position={[0, 0.13, 0]} color={body} />
      <Books x0={-0.36} y={0.14} z={0} n={6} seed={4} h={0.22} />
      <Box size={[0.24, 0.05, 0.18]} position={[0.22, 0.645, 0]} color={C.sunPale} radius={0.01} />
    </group>
  )
}

/**
 * Network cabinet (a low unit for the router and a small server): a slatted door, a plain door with a vent and a status
 * light that is on while the bound plug or sensor is (or always, unbound). Top at 0.82 m. Item.body: carcass.
 */
export function NetCabinet({ v }: P) {
  const body = bodyOf(v, '#7d8f84')
  const panel = tone(body, -0.22)
  const live = !v.unavailable && (v.state === '' || v.on)
  return (
    <group>
      {[-0.46, 0.46].flatMap((x) => [-0.12, 0.12].map((z) => <Box key={`${x}${z}`} size={[0.035, 0.08, 0.035]} position={[x, 0.04, z]} color={body} />))}
      <Box size={[1.0, 0.72, 0.3]} position={[0, 0.44, 0]} color={body} radius={0.01} />
      <Box size={[1.02, 0.02, 0.31]} position={[0, 0.81, 0]} color={body} radius={0.006} />
      <Box size={[0.62, 0.62, 0.004]} position={[-0.16, 0.44, 0.151]} color={panel} shadow={false} />
      {Array.from({ length: 16 }, (_, i) => -0.455 + i * 0.039).map((x) => (
        <Box key={x} size={[0.022, 0.62, 0.008]} position={[x, 0.44, 0.154]} color="#e2d6bc" shadow={false} />
      ))}
      <Box size={[0.3, 0.62, 0.004]} position={[0.33, 0.44, 0.151]} color={panel} shadow={false} />
      <Box size={[0.18, 0.2, 0.012]} position={[0.33, 0.27, 0.155]} color={tone(body, -0.32)} shadow={false} />
      <Box size={[0.014, 0.014, 0.006]} position={[0.42, 0.68, 0.156]} material={live ? mat(C.ok, { emissive: C.ok, emissiveIntensity: 1.6 }) : mat('#4a4e5a')} shadow={false} />
    </group>
  )
}

/**
 * Ladder shelf against the wall: two leaning rails, a closed cabinet at the bottom (top at 0.53 m) and three shelves that
 * get shallower toward the top, with books and a plant. Item.body: the wood.
 */
export function LadderShelf({ v }: P) {
  const wood = bodyOf(v, OAK)
  const shelves: [number, number][] = [
    [0.75, 0.3],
    [1.15, 0.26],
    [1.52, 0.22],
  ]
  return (
    <group>
      {[-0.28, 0.28].map((x) => (
        <Rod key={x} a={[x, 0, 0.17]} b={[x, 1.85, -0.17]} r={0.016} color={wood} />
      ))}
      <Box size={[0.56, 0.45, 0.34]} position={[0, 0.305, 0]} color={wood} radius={0.01} />
      <Box size={[0.006, 0.41, 0.004]} position={[0, 0.305, 0.171]} color={tone(wood, -0.12)} shadow={false} />
      {shelves.map(([y, d]) => (
        <group key={y}>
          <Box size={[0.56, 0.02, d]} position={[0, y + 0.01, -0.19 + d / 2]} color={wood} />
          <Box size={[0.56, 0.04, 0.012]} position={[0, y + 0.02, -0.19 + d]} color={wood} />
        </group>
      ))}
      <Books x0={-0.24} y={0.77} z={-0.06} n={6} seed={1} h={0.2} />
      <Books x0={-0.24} y={1.17} z={-0.08} n={3} seed={5} h={0.18} />
      <Cyl r={0.05} rTop={0.06} h={0.09} position={[0.14, 1.215, -0.08]} color={C.terracotta} segments={16} />
      <Ball r={0.08} position={[0.14, 1.32, -0.08]} color={C.leaf} flat />
      <Box size={[0.3, 0.05, 0.15]} position={[-0.05, 1.565, -0.1]} color={C.sunPale} radius={0.01} />
      <Ball r={0.07} position={[0.17, 1.61, -0.09]} color={C.leafDark} flat />
    </group>
  )
}

const domes = new Map<string, THREE.MeshStandardMaterial>()
const domeGeo = new THREE.SphereGeometry(0.21, 28, 10, 0, Math.PI * 2, 0, Math.PI / 2)
/** The shade's open skirt below the dome */
const skirtGeo = new THREE.CylinderGeometry(0.21, 0.21, 0.1, 28, 1, true)
/** Both faces of the open dome are drawn (its inside shows from below) */
const domeMat = (color: string) => {
  let m = domes.get(color)
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness: 0.35, side: THREE.DoubleSide })
    domes.set(color, m)
  }
  return m
}
/** Points of the arc, (x, y) from the base up to the shade */
const ARC: [number, number][] = [
  [0, 0.03],
  [0.04, 0.8],
  [0.1, 1.35],
  [0.22, 1.62],
  [0.42, 1.72],
  [0.62, 1.7],
]

/**
 * Arc floor lamp: a heavy round base, a curved stem reaching over the sofa and a dome shade; the bulb and the inside of the
 * shade glow while the bound light is on (light source in roomLights.ts SPEC.arcLamp). Drawn shifted 0.32 m so the 0.95 m
 * footprint is centered. Item.body: the shade.
 */
export function ArcLamp({ v }: P) {
  const shade = bodyOf(v, C.coral)
  const bulb = useLitMaterial(C.sunPale, v.on, v.color, v.level, 1.4)
  return (
    <group position={[-0.32, 0, 0]}>
      <Cyl r={0.2} rTop={0.19} h={0.035} position={[0, 0.0175, 0]} color="#26324f" segments={32} />
      {ARC.slice(1).map((p, i) => (
        <Rod key={i} a={[ARC[i][0], ARC[i][1], 0]} b={[p[0], p[1], 0]} r={0.014} color={C.ink} segments={10} />
      ))}
      <mesh geometry={domeGeo} material={domeMat(shade)} position={[0.64, 1.46, 0]} castShadow />
      <mesh geometry={skirtGeo} material={domeMat(shade)} position={[0.64, 1.41, 0]} />
      <Ball r={0.055} position={[0.64, 1.44, 0]} material={bulb} shadow={false} />
      <Cyl r={0.2} h={0.004} position={[0.64, 1.37, 0]} material={bulb} segments={28} shadow={false} />
    </group>
  )
}

/* ---------- custom.3: pieces drawn from the photos of the flat ---------- */

const WALNUT = '#6b4630'
const DARK_WOOD = '#4a3426'
const RATTAN = '#c9a46a'
const VENEER = '#c98a52'
const FROSTED = mat('#e4ebee', { roughness: 0.25, opacity: 0.92 })
const MIRROR = mat('#cfdbe6', { roughness: 0.08, metalness: 0.35 })

const torusGeo = new THREE.TorusGeometry(0.095, 0.055, 16, 40)
/**
 * Donut lamp lying flat (like IKEA VARMBLIXT, 30 cm across): an opal glass torus that glows in the bound light's color.
 * Item.body: the glass when off (white opal or orange). Light source in roomLights.ts SPEC.donutLamp.
 */
export function DonutLamp({ v }: P) {
  const glass = useLitMaterial(bodyOf(v, '#f4efe6'), v.on, v.color, v.level, 1.8)
  return (
    <group>
      <mesh geometry={torusGeo} material={glass} position={[0, 0.055, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow />
      <Box size={[0.03, 0.006, 0.012]} position={[0, 0.003, 0.15]} color={C.white} shadow={false} />
    </group>
  )
}

/**
 * Built-in cupboard or wardrobe filling a recess from floor to ceiling: Item.len wide, Item.len2 deep (sizeOf).
 * Variant 'sliding': frosted glass sliding doors in white frames (the bedroom wardrobes); 'door' or 'double': a wall face
 * with one or two veneer doors of room-door height in a white frame (the hall cupboards); Item.style 'left' / 'right'
 * moves the door to that end. Item.body: the door color.
 */
export function BuiltIn({ v }: P) {
  const W = v.opts.len ?? 1.5
  const D = v.opts.len2 ?? 0.6
  const H = 2.58
  const f = D / 2
  const variant = v.opts.variant ?? 'sliding'
  if (variant === 'sliding') {
    const n = W > 2.1 ? 3 : 2
    const dw = W / n + 0.03
    return (
      <group>
        <Box size={[W, H, D - 0.08]} position={[0, H / 2, -0.04]} color={C.offWhite} />
        <Box size={[W, 0.07, 0.1]} position={[0, H - 0.035, f - 0.05]} color={C.white} />
        <Box size={[W, 0.04, 0.1]} position={[0, 0.02, f - 0.05]} color={C.white} />
        {Array.from({ length: n }, (_, i) => {
          const x = -W / 2 + (W / n) * (i + 0.5)
          const z = f - (i % 2 ? 0.075 : 0.035)
          return (
            <group key={i} position={[x, 0, z]}>
              <Box size={[dw, H - 0.13, 0.03]} position={[0, (H - 0.13) / 2 + 0.04, 0]} color={C.white} />
              <Box size={[dw - 0.06, H - 0.2, 0.012]} position={[0, (H - 0.13) / 2 + 0.04, 0.012]} material={FROSTED} shadow={false} />
            </group>
          )
        })}
      </group>
    )
  }
  // Cupboard doors match the room doors beside them (devices.tsx > Door: a 2.12 m leaf, 8 cm frame up to 2.19 m).
  // Leaves: 0.62 m single, 0.45 m each double. Item.style 'left' / 'right' (seen from the front) puts the door 8 cm
  // from that end, so a strip of wall shows on the other side (hall 03: wall between the end cupboard and the corner).
  // custom.9: a closet, not a solid block (the floor plan's C cupboards): side, back and front walls 5 cm thick with the
  // inside open from above, so the doll's house view shows a small walled space (and what hangs in it) rather than a
  // pillar. Narrow cupboards (under 0.8 m) get a 4 cm frame so the leaf fills the front, as on the plan.
  const leaves = variant === 'double' ? 2 : 1
  const FR = W < 0.8 ? 0.04 : 0.08
  const lw = Math.min((W - 2 * FR - 0.04) / leaves, leaves === 2 ? 0.45 : 0.62)
  const fw = lw * leaves + 2 * FR
  const room = Math.max(0, W / 2 - fw / 2 - 0.08)
  const cx = v.opts.style === 'left' ? -room : v.opts.style === 'right' ? room : 0
  const door = bodyOf(v, VENEER)
  const tw = 0.05
  const shell = '#f4f1ea'
  const l0 = -W / 2, l1 = cx - fw / 2, r0 = cx + fw / 2, r1 = W / 2
  return (
    <group>
      <Box size={[W, H, tw]} position={[0, H / 2, -D / 2 + tw / 2]} color={shell} />
      <Box size={[tw, H, D]} position={[-W / 2 + tw / 2, H / 2, 0]} color={shell} />
      <Box size={[tw, H, D]} position={[W / 2 - tw / 2, H / 2, 0]} color={shell} />
      {l1 - l0 > 0.005 && <Box size={[l1 - l0, H, tw]} position={[(l0 + l1) / 2, H / 2, f - tw / 2]} color={shell} />}
      {r1 - r0 > 0.005 && <Box size={[r1 - r0, H, tw]} position={[(r0 + r1) / 2, H / 2, f - tw / 2]} color={shell} />}
      <Box size={[fw, H - 2.19, tw]} position={[cx, (H + 2.19) / 2, f - tw / 2]} color={shell} />
      <group position={[cx, 0, 0]}>
        <Box size={[FR, 2.19, 0.03]} position={[-fw / 2 + FR / 2, 1.095, f + 0.012]} color={C.white} shadow={false} />
        <Box size={[FR, 2.19, 0.03]} position={[fw / 2 - FR / 2, 1.095, f + 0.012]} color={C.white} shadow={false} />
        <Box size={[fw, FR, 0.03]} position={[0, 2.19 - FR / 2, f + 0.012]} color={C.white} shadow={false} />
        {Array.from({ length: leaves }, (_, i) => {
          const x = leaves === 2 ? (i ? lw / 2 : -lw / 2) : 0
          const hx = leaves === 2 ? (i ? -lw / 2 + 0.06 : lw / 2 - 0.06) : lw / 2 - 0.07
          return (
            <group key={i}>
              <Box size={[lw - 0.008, 2.11, 0.035]} position={[x, 1.06, f + 0.018]} color={door} />
              <Box size={[0.11, 0.018, 0.02]} position={[x + hx - (leaves === 2 && i ? -0.045 : 0.045), 1.02, f + 0.05]} color={C.steel} shadow={false} />
            </group>
          )
        })}
      </group>
    </group>
  )
}

/**
 * Hob unit for a fitted kitchen, 60 cm: a four-drawer stack between steel side panels, the worktop (Item.top) with a gas
 * hob, a stainless chimney hood up to the ceiling. Item.body: the drawer fronts.
 */
export function HobUnit({ v }: P) {
  // custom.5 (kitchen photo 02): Item.len wide (default 0.62: drawers only). Wider: from the left a narrow steel door,
  // the drawer stack under the hob, a second steel door, and an oak filler for what is left. Item.body is the carcass
  // and plinth (the drawers too unless Item.front is set). Item.len2 > 0 extends the wood-strip splashback and a wall
  // cabinet that far to the left (into the corner); style 'nouppers' leaves the wall cabinets out.
  const L = Math.max(0.62, v.opts.len ?? 0.62)
  const body = bodyOf(v, C.white)
  const front = v.opts.front ?? body
  const top = v.opts.top ?? WALNUT
  const steel = mat('#d3d6da', { roughness: 0.35, metalness: 0.15 })
  const ext = v.opts.len2 ?? 0
  const wide = L >= 0.95
  const sw = wide ? 0.2 : 0
  const dx = wide ? -L / 2 + sw + 0.3 : 0
  const filler = wide ? L - 1.0 : 0
  const strips = useMemo(() => {
    // splashback planks: rows of 7 cm, random lengths and tones (seeded, stable)
    const r = rng(L * 1000 + ext * 7)
    const out: { x: number; y: number; w: number; t: number }[] = []
    const x0 = -L / 2 - ext
    for (let row = 0; row < 8; row++) {
      let x = x0 - r() * 0.4
      while (x < L / 2) {
        const w = 0.35 + r() * 0.6
        const a = Math.max(x, x0)
        const b = Math.min(x + w, L / 2)
        if (b - a > 0.02) out.push({ x: (a + b) / 2, y: 0.955 + row * 0.07, w: b - a - 0.004, t: (r() - 0.5) * 0.22 })
        x += w
      }
    }
    return out
  }, [L, ext])
  const splash = '#94633d'
  return (
    <group>
      <Box size={[L, 0.08, 0.5]} position={[0, 0.04, -0.05]} color={tone(body, -0.12)} />
      <Box size={[L, 0.78, 0.56]} position={[0, 0.47, -0.02]} color={body} />
      {wide && (
        <>
          {[-L / 2 + sw / 2, -L / 2 + sw + 0.6 + sw / 2].map((x) => (
            <group key={x}>
              <Box size={[sw - 0.008, 0.76, 0.02]} position={[x, 0.47, 0.27]} material={steel} radius={0.003} />
              <Box size={[0.014, 0.28, 0.02]} position={[x + (x < dx ? 0.06 : -0.06), 0.62, 0.295]} material={steel} shadow={false} />
            </group>
          ))}
          {filler > 0.02 && <Box size={[filler - 0.008, 0.76, 0.02]} position={[L / 2 - filler / 2, 0.47, 0.27]} color={tone(body, -0.04)} />}
        </>
      )}
      {!wide &&
        [-0.29, 0.29].map((x) => <Box key={x} size={[0.02, 0.86, 0.6]} position={[x, 0.43, 0]} material={steel} />)}
      {[0, 1, 2, 3].map((i) => (
        <group key={i}>
          <Box size={[0.592, 0.178, 0.02]} position={[dx, 0.18 + i * 0.19, 0.27]} color={front} radius={0.004} />
          <Box size={[0.22, 0.014, 0.02]} position={[dx, 0.245 + i * 0.19, 0.29]} material={steel} shadow={false} />
        </group>
      ))}
      <Box size={[L + 0.02, 0.04, 0.62]} position={[0, 0.88, 0]} color={top} />
      <Box size={[0.52, 0.012, 0.48]} position={[dx, 0.906, 0.01]} material={steel} shadow={false} />
      {[
        [-0.13, -0.1, 0.05],
        [0.13, -0.1, 0.04],
        [-0.13, 0.13, 0.04],
        [0.13, 0.13, 0.06],
      ].map(([x, z, r]) => (
        <group key={`${x}${z}`}>
          <Cyl r={r} h={0.014} position={[dx + x, 0.918, z]} color={C.ink} segments={20} shadow={false} />
          <Box size={[r * 2.6, 0.01, 0.012]} position={[dx + x, 0.93, z]} color={C.inkSoft} shadow={false} />
          <Box size={[0.012, 0.01, r * 2.6]} position={[dx + x, 0.93, z]} color={C.inkSoft} shadow={false} />
        </group>
      ))}
      {wide && (
        <>
          {/* wood-strip splashback from the worktop up to the wall cabinets */}
          <Box size={[L + ext, 0.58, 0.01]} position={[(ext ? -ext : 0) / 2, 1.19, -0.305]} color={splash} shadow={false} />
          {strips.map((p, i) => (
            <Box key={i} size={[p.w, 0.064, 0.004]} position={[p.x, p.y, -0.298]} color={tone(splash, p.t)} shadow={false} />
          ))}
        </>
      )}
      {/* chimney hood: a sloped canopy about 65 cm above the hob, the chimney up to the ceiling */}
      <group position={[dx, 0, 0]}>
        <Box size={[0.6, 0.03, 0.48]} position={[0, 1.56, -0.06]} material={steel} />
        <mesh position={[0, 1.66, -0.13]} geometry={hoodCanopy()} material={steel} castShadow />
        <Box size={[0.27, 0.86, 0.22]} position={[0, 2.17, -0.19]} material={steel} />
      </group>
      {wide && v.opts.style !== 'nouppers' && (
        <>
          {/* short wall cabinets either side of the hood: oak carcass, white lift-up front */}
          {[dx - 0.36 - Math.min(0.62, 0.3 + ext / 2) / 2, dx + 0.36 + 0.29].map((x, i) => {
            const w = i === 0 ? Math.min(0.62, 0.3 + ext / 2) : 0.58
            return (
              <group key={i} position={[x, 1.72, -0.15]}>
                <Box size={[w, 0.4, 0.32]} color={body} />
                <Box size={[w - 0.01, 0.39, 0.02]} position={[0, 0, 0.17]} color={front} radius={0.003} />
                <Box size={[0.2, 0.012, 0.02]} position={[0, -0.16, 0.19]} material={steel} shadow={false} />
              </group>
            )
          })}
        </>
      )}
    </group>
  )
}

/** Hood canopy: a truncated pyramid, 60 x 48 cm below, 28 x 22 cm on top, 20 cm high (built once) */
let canopyGeo: THREE.BufferGeometry | null = null
function hoodCanopy() {
  if (canopyGeo) return canopyGeo
  const g = new THREE.CylinderGeometry(0.2, 0.42, 0.2, 4, 1)
  g.rotateY(Math.PI / 4)
  g.scale(0.72, 1, 0.58)
  g.computeVertexNormals()
  canopyGeo = g
  return g
}

/**
 * Boxed-in cistern ledge (a bathroom's duct wall): a tiled box 1 m high and Item.len wide, a white shelf on top and a
 * mirror the full width above it (variant 'mirror', default; 'plain' without). Item.body: the tile color. A wall-hung
 * toilet (Toilet style 'wallHung') and a round basin stand in front of it.
 */
export function CisternLedge({ v }: P) {
  const W = v.opts.len ?? 1.6
  const tile = bodyOf(v, '#a9adb3')
  return (
    <group>
      <Box size={[W, 1.0, 0.22]} position={[0, 0.5, 0]} color={tile} />
      {Array.from({ length: Math.floor(W / 0.1) }, (_, i) => -W / 2 + 0.1 * (i + 1)).map((x) => (
        <Box key={x} size={[0.004, 0.98, 0.002]} position={[x, 0.5, 0.111]} color={tone(tile, -0.08)} shadow={false} />
      ))}
      <Box size={[W + 0.02, 0.025, 0.24]} position={[0, 1.0125, 0.005]} color={C.white} />
      {v.opts.variant !== 'plain' && <Box size={[W - 0.04, 0.8, 0.01]} position={[0, 1.45, -0.1]} material={MIRROR} shadow={false} />}
      <Cyl r={0.03} h={0.16} position={[W / 2 - 0.2, 1.105, 0.02]} color={C.white} segments={14} />
      <Cyl r={0.025} h={0.12} position={[W / 2 - 0.28, 1.085, 0.03]} color={C.mint} segments={14} />
      <Box size={[0.12, 0.05, 0.08]} position={[-W / 2 + 0.25, 1.05, 0.02]} color={C.kraft} radius={0.01} />
    </group>
  )
}

/** Wall-hung toilet (Toilet style 'wallHung'): a pan off the floor, its seat, the flush plate on the boxing behind it. */
export function WallHungToilet() {
  return (
    <group>
      <Box size={[0.36, 0.28, 0.5]} position={[0, 0.3, -0.07]} color={C.white} radius={0.12} />
      <Box size={[0.37, 0.035, 0.46]} position={[0, 0.455, -0.06]} color={C.offWhite} radius={0.1} />
      <Box size={[0.38, 0.06, 0.06]} position={[0, 0.42, -0.3]} color={C.white} radius={0.02} />
      <Box size={[0.24, 0.16, 0.012]} position={[0, 0.86, -0.32]} color={C.white} radius={0.006} />
      {[-0.05, 0.05].map((x) => (
        <Box key={x} size={[0.09, 0.12, 0.008]} position={[x, 0.86, -0.311]} color={C.steel} radius={0.004} shadow={false} />
      ))}
    </group>
  )
}

/**
 * Round wall-hung basin (Washbasin style 'round'): a deep 46 cm drum bowl (bathroom 01, en-suite 01), a mixer tap on its back
 * rim, a chrome bottle trap below.
 */
export function RoundBasin() {
  const chrome = mat('#d6dade', { roughness: 0.25, metalness: 0.35 })
  return (
    <group>
      <Cyl r={0.215} rTop={0.23} h={0.2} position={[0, 0.78, 0.02]} color={C.white} segments={40} />
      <Cyl r={0.19} rTop={0.205} h={0.012} position={[0, 0.876, 0.03]} color="#dfe6ea" segments={40} shadow={false} />
      <Cyl r={0.025} h={0.006} position={[0, 0.88, 0.05]} material={chrome} segments={16} shadow={false} />
      <Cyl r={0.022} h={0.14} position={[0, 0.95, -0.17]} material={chrome} segments={14} />
      <Cyl r={0.012} h={0.12} position={[0, 1.01, -0.12]} rotation={[Math.PI / 2 - 0.2, 0, 0]} material={chrome} segments={10} />
      <Box size={[0.015, 0.012, 0.08]} position={[0, 1.035, -0.2]} rotation={[0.5, 0, 0]} material={chrome} shadow={false} />
      <Cyl r={0.03} h={0.12} position={[0, 0.62, 0.0]} material={chrome} segments={14} />
      <Cyl r={0.015} h={0.2} position={[0, 0.56, -0.1]} rotation={[Math.PI / 2, 0, 0]} material={chrome} segments={10} />
    </group>
  )
}

/**
 * Folding padded moon chair (papasan): a round cushion tilted back in a padded rim, on crossed folding legs.
 * Item.body: the cushion. 0.85 × 0.8 m.
 */
const rimGeo = new THREE.TorusGeometry(0.38, 0.075, 10, 32)
export function MoonChair({ v }: P) {
  const pad = bodyOf(v, '#efebe3')
  const frame = '#e9ecf0'
  const padMat = mat(pad, { roughness: 0.95 })
  return (
    <group>
      {[-1, 1].map((s) => (
        <group key={s}>
          <Rod a={[s * 0.34, 0, 0.32]} b={[s * 0.26, 0.5, -0.18]} r={0.013} color={frame} />
          <Rod a={[s * 0.34, 0, -0.3]} b={[s * 0.24, 0.46, 0.2]} r={0.013} color={frame} />
        </group>
      ))}
      <group position={[0, 0.56, -0.02]} rotation={[-1.05, 0, 0]}>
        <mesh geometry={rimGeo} material={padMat} castShadow />
        <Cyl r={0.36} h={0.1} position={[0, 0, -0.03]} rotation={[Math.PI / 2, 0, 0]} material={padMat} segments={32} />
      </group>
    </group>
  )
}

/** Small round metal bistro table: a 60 cm top on three splayed legs with a ring. Item.body: the paint. */
export function BistroTable({ v }: P) {
  const paint = bodyOf(v, C.white)
  return (
    <group>
      <Cyl r={0.3} h={0.025} position={[0, 0.7, 0]} color={paint} segments={36} />
      {[0, 1, 2].map((i) => {
        const a = (i / 3) * Math.PI * 2
        return <Rod key={i} a={[Math.sin(a) * 0.12, 0.69, Math.cos(a) * 0.12]} b={[Math.sin(a) * 0.26, 0, Math.cos(a) * 0.26]} r={0.012} color={paint} />
      })}
      <mesh position={[0, 0.25, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.205, 0.008, 6, 32]} />
        <meshStandardMaterial color={paint} roughness={0.5} />
      </mesh>
    </group>
  )
}

/** A pile of wrapped presents with ribbons, for under the Christmas tree. */
export function Presents({ v }: P) {
  if (v.opts.style === 'single') return <BigPresent />
  const boxes: [number, number, number, number, number, number, string, string][] = [
    [-0.16, 0.12, 0.3, 0.24, 0.26, 0.2, '#c0392b', '#f5c04a'],
    [0.14, 0.08, 0.24, 0.16, 0.2, -0.3, '#2f6b46', '#f3f4fb'],
    [0.02, 0.05, -0.12, 0.1, 0.18, 0.5, '#f5c04a', '#c0392b'],
    [0.18, 0.06, 0.12, 0.12, 0.14, 0.1, '#3f56e0', '#f5c04a'],
  ]
  return (
    <group>
      {boxes.map(([x, hy, z, w, d, ry, col, rib], i) => (
        <group key={i} position={[x, hy, z]} rotation={[0, ry, 0]}>
          <Box size={[w, hy * 2, d]} color={col} radius={0.008} />
          <Box size={[w + 0.004, hy * 2 + 0.004, 0.025]} color={rib} shadow={false} />
          <Box size={[0.025, hy * 2 + 0.004, d + 0.004]} color={rib} shadow={false} />
          <Ball r={0.03} position={[0, hy + 0.02, 0]} color={rib} flat />
        </group>
      ))}
    </group>
  )
}

/** One large present in red tartan with a lid (Presents style 'single'; photos: lounge 11). */
function BigPresent() {
  const W = 0.5
  const D = 0.36
  const H = 0.22
  const line = '#1f4a34'
  return (
    <group rotation={[0, 0.15, 0]}>
      <Box size={[W, H - 0.04, D]} position={[0, (H - 0.04) / 2, 0]} color="#b3313c" radius={0.006} />
      <Box size={[W + 0.02, 0.045, D + 0.02]} position={[0, H - 0.022, 0]} color="#c43c45" radius={0.006} />
      {[-0.15, 0, 0.15].map((x) => (
        <Box key={x} size={[0.02, 0.002, D + 0.022]} position={[x, H + 0.001, 0]} color={line} shadow={false} />
      ))}
      {[-0.1, 0.1].map((z) => (
        <Box key={z} size={[W + 0.022, 0.002, 0.02]} position={[0, H + 0.001, z]} color={line} shadow={false} />
      ))}
      {[-0.15, 0, 0.15].map((x) => (
        <Box key={`f${x}`} size={[0.02, H - 0.05, 0.002]} position={[x, (H - 0.04) / 2, D / 2 + 0.001]} color={line} shadow={false} />
      ))}
      <Box size={[W + 0.004, 0.004, 0.006]} position={[0, H - 0.044, D / 2 + 0.012]} color="#e8c25a" shadow={false} />
    </group>
  )
}

/** Low open cube shelf on short legs (like IKEA KALLAX on its side): one row of 33 cm cubes, Item.len wide. Item.body. */
export function CubeShelf({ v }: P) {
  const W = v.opts.len ?? 1.1
  const body = bodyOf(v, C.white)
  const n = Math.max(1, Math.round(W / 0.36))
  return (
    <group>
      {[-1, 1].flatMap((sx) => [-1, 1].map((sz) => <Cyl key={`${sx}${sz}`} r={0.018} h={0.1} position={[sx * (W / 2 - 0.05), 0.05, sz * 0.13]} color={body} segments={10} />))}
      <Box size={[W, 0.03, 0.39]} position={[0, 0.115, 0]} color={body} />
      <Box size={[W, 0.03, 0.39]} position={[0, 0.505, 0]} color={body} />
      {Array.from({ length: n + 1 }, (_, i) => -W / 2 + 0.0125 + (i * (W - 0.025)) / n).map((x) => (
        <Box key={x} size={[0.025, 0.36, 0.39]} position={[x, 0.31, 0]} color={body} />
      ))}
      <Box size={[W - 0.02, 0.36, 0.01]} position={[0, 0.31, -0.19]} color={tone(body, -0.06)} shadow={false} />
      <Box size={[0.22, 0.2, 0.22]} position={[-W / 2 + 0.2, 0.23, 0.02]} color={C.kraft} radius={0.01} />
    </group>
  )
}

/* ---------- styles of upstream kinds (Item.style), drawn here and called from their kit components ---------- */

/** Pine slatted bed (Bed style 'slatted', like IKEA TARVA): corner posts, slatted head and foot boards. */
export function SlattedBed({ W, body }: { W: number; body: string }) {
  const n = Math.max(4, Math.round(W / 0.13))
  const slats = (y: number, h: number, z: number) =>
    Array.from({ length: n }, (_, i) => -W / 2 + 0.06 + ((i + 0.5) * (W - 0.12)) / n).map((x) => (
      <Box key={`${z}${x}`} size={[0.075, h, 0.018]} position={[x, y, z]} color={body} />
    ))
  return (
    <group>
      {[-1, 1].flatMap((sx) => [
        <Box key={`h${sx}`} size={[0.07, 0.95, 0.07]} position={[sx * (W / 2 - 0.035), 0.475, -1.0]} color={body} />,
        <Box key={`f${sx}`} size={[0.07, 0.58, 0.07]} position={[sx * (W / 2 - 0.035), 0.29, 1.0]} color={body} />,
        <Box key={`s${sx}`} size={[0.025, 0.16, 1.93]} position={[sx * (W / 2 - 0.02), 0.3, 0]} color={body} />,
      ])}
      <Box size={[W, 0.07, 0.04]} position={[0, 0.915, -1.0]} color={body} />
      <Box size={[W, 0.06, 0.04]} position={[0, 0.35, -1.0]} color={body} />
      {slats(0.63, 0.5, -0.985)}
      <Box size={[W, 0.06, 0.04]} position={[0, 0.55, 1.0]} color={body} />
      <Box size={[W, 0.05, 0.04]} position={[0, 0.3, 1.0]} color={body} />
      {slats(0.425, 0.2, 0.995)}
      <Box size={[W - 0.08, 0.18, 1.94]} position={[0, 0.45, 0]} color={C.white} radius={0.05} />
      <Box size={[W - 0.02, 0.07, 1.36]} position={[0, 0.565, 0.3]} color="#dfe3e8" radius={0.035} />
      {(W >= 1.3 ? [-(W / 4 - 0.03), W / 4 - 0.03] : [0]).map((x) => (
        <Pillow key={x} size={[0.6, 0.14, 0.38]} at={[x, 0.6, -0.74]} rot={[0.1, 0, 0]} color={C.white} />
      ))}
    </group>
  )
}

/** Dark wood bedside table with a rattan door (Nightstand style 'rattan'), top at 0.5 m like the plain one. */
export function RattanNightstand() {
  return (
    <group>
      {[-0.19, 0.19].flatMap((x) => [-0.15, 0.15].map((z) => <Box key={`${x}${z}`} size={[0.03, 0.08, 0.03]} position={[x, 0.04, z]} color={DARK_WOOD} />))}
      <Box size={[0.45, 0.42, 0.4]} position={[0, 0.29, 0]} color={DARK_WOOD} radius={0.008} />
      <Box size={[0.38, 0.3, 0.01]} position={[0, 0.27, 0.2]} color={RATTAN} shadow={false} />
      {[-0.12, -0.06, 0, 0.06, 0.12].map((x) => (
        <Box key={x} size={[0.004, 0.3, 0.004]} position={[x, 0.27, 0.206]} color={tone(RATTAN, -0.15)} shadow={false} />
      ))}
      <Box size={[0.4, 0.06, 0.01]} position={[0, 0.46, 0.2]} color={tone(DARK_WOOD, 0.05)} shadow={false} />
    </group>
  )
}

const capGeo = new THREE.SphereGeometry(0.13, 28, 10, 0, Math.PI * 2, 0, Math.PI / 2)
/** Mushroom table lamp (TableLamp variant 'mushroom'): a slim stem under a glowing dome cap. */
export function MushroomLamp({ v }: P) {
  const cap = useLitMaterial(v.opts.top ?? '#f6f0e4', v.on, v.color, v.level, 1.4)
  const body = bodyOf(v, '#f6f0e4')
  return (
    <group>
      <Cyl r={0.08} rTop={0.075} h={0.02} position={[0, 0.01, 0]} color={body} segments={24} />
      <Cyl r={0.025} rTop={0.02} h={0.24} position={[0, 0.14, 0]} color={body} segments={16} />
      <mesh geometry={capGeo} material={cap} position={[0, 0.255, 0]} scale={[1, 0.75, 1]} castShadow />
      <Cyl r={0.13} h={0.006} position={[0, 0.255, 0]} material={cap} segments={28} shadow={false} />
    </group>
  )
}

const ovalLeg = (x: number, z: number, top: number, color: string, out = 0.06) => (
  <Rod key={`${x}${z}`} a={[x, top, z]} b={[x * (1 + out / Math.abs(x || 1)), 0, z * (1 + out / Math.abs(z || 1))]} r={0.018} color={color} />
)
/** Oak coffee table (CoffeeTable style 'oval'): a soft egg-shaped top, a lower shelf, four splayed legs. */
/** Pebble outline in plan (x along the length, z across): an egg, wider at +x, so the top reads as a soft rounded triangle. */
function pebbleShape(a: number, b: number) {
  const pts: THREE.Vector2[] = []
  for (let i = 0; i < 48; i++) {
    const t = (i / 48) * Math.PI * 2
    pts.push(new THREE.Vector2(a * Math.cos(t), -b * Math.sin(t) * (1 + 0.28 * Math.cos(t))))
  }
  return new THREE.Shape(pts)
}
const pebbleCache = new Map<string, THREE.ExtrudeGeometry>()
function pebble(a: number, b: number, h: number) {
  const key = `${a}-${b}-${h}`
  let g = pebbleCache.get(key)
  if (!g) {
    g = new THREE.ExtrudeGeometry(pebbleShape(a, b), { depth: h, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.008, bevelSegments: 2, curveSegments: 4 })
    g.rotateX(-Math.PI / 2)
    pebbleCache.set(key, g)
  }
  return g
}

/** Oak coffee table (CoffeeTable style 'oval'): a pebble-shaped top and lower shelf on four splayed legs (photos: lounge 12). */
export function OvalCoffeeTable() {
  const leg = tone(OAK, -0.05)
  return (
    <group>
      <mesh geometry={pebble(0.55, 0.3, 0.03)} position={[0, 0.41, 0]} material={mat(OAK)} castShadow receiveShadow />
      <mesh geometry={pebble(0.42, 0.22, 0.018)} position={[0, 0.15, 0]} material={mat(OAK)} castShadow receiveShadow />
      {[
        [-0.34, -0.1],
        [0.3, -0.2],
        [-0.34, 0.1],
        [0.3, 0.2],
      ].map(([x, z]) => ovalLeg(x, z, 0.405, leg, 0.05))}
      <Box size={[0.26, 0.03, 0.19]} position={[0.18, 0.455, 0.02]} rotation={[0, 0.3, 0]} color="#9fb39a" radius={0.006} />
      <Cyl r={0.05} h={0.08} position={[-0.22, 0.48, -0.02]} color={C.white} segments={18} />
    </group>
  )
}

/** Oak dining table (DiningTable style 'oak'): a top with well rounded corners on four tapered, splayed legs. */
const TABLE_OAK = '#d3ad80'
export function OakDiningTable() {
  const W = 1.4
  const D = 0.85
  const r = 0.16
  const mats = mat('#b98a55', { roughness: 0.95 })
  return (
    <group>
      <Box size={[W - 2 * r, 0.035, D]} position={[0, 0.745, 0]} color={TABLE_OAK} />
      <Box size={[W, 0.035, D - 2 * r]} position={[0, 0.745, 0]} color={TABLE_OAK} />
      {[-1, 1].flatMap((sx) => [-1, 1].map((sz) => <Cyl key={`${sx}${sz}`} r={r} h={0.035} position={[sx * (W / 2 - r), 0.745, sz * (D / 2 - r)]} color={TABLE_OAK} segments={20} />))}
      {[-1, 1].flatMap((sx) => [-1, 1].map((sz) => <Rod key={`l${sx}${sz}`} a={[sx * 0.52, 0.73, sz * 0.27]} b={[sx * 0.6, 0, sz * 0.34]} r={0.022} color={tone(TABLE_OAK, -0.05)} />))}
      {/* custom.5: two woven placemats (lounge photos), no plant */}
      {[-0.35, 0.3].map((x, i) => (
        <Cyl key={x} r={0.17} h={0.008} position={[x, 0.767, i ? 0.12 : -0.14]} material={mats} segments={24} shadow={false} />
      ))}
    </group>
  )
}

/** Sit-stand desk (Desk style 'sitStand'): a T frame with two columns and feet, a crossbar, a control pad; Item.top/body. */
export function SitStandDesk({ L, top, frame }: { L: number; top: string; frame: string }) {
  return (
    <group>
      <Box size={[L, 0.03, 0.7]} position={[0, 0.735, 0]} color={top} radius={0.01} />
      {[-1, 1].map((s) => (
        <group key={s}>
          <Box size={[0.07, 0.68, 0.05]} position={[s * (L / 2 - 0.16), 0.37, -0.05]} color={frame} />
          <Box size={[0.08, 0.035, 0.66]} position={[s * (L / 2 - 0.16), 0.018, -0.02]} color={frame} radius={0.008} />
          <Box size={[0.06, 0.03, 0.6]} position={[s * (L / 2 - 0.16), 0.705, 0]} color={frame} />
        </group>
      ))}
      <Box size={[L - 0.4, 0.05, 0.04]} position={[0, 0.69, -0.12]} color={frame} />
      <Box size={[0.12, 0.02, 0.05]} position={[L / 2 - 0.25, 0.71, 0.33]} color={C.ink} shadow={false} />
    </group>
  )
}

/** White drum pendant (Pendant style 'drum'): a fabric drum shade that glows, on a cord. */
export function DrumPendant({ v }: P) {
  const shade = useLitMaterial(v.unavailable ? '#9aa0b8' : '#fbfaf6', v.on, v.color, v.level, 1.1)
  return (
    <group>
      <Cyl r={0.06} h={0.03} position={[0, 2.585, 0]} color={C.white} shadow={false} />
      <Cyl r={0.006} h={0.4} position={[0, 2.37, 0]} color={C.white} shadow={false} />
      <Cyl r={0.2} h={0.2} position={[0, 2.07, 0]} material={shade} segments={32} />
    </group>
  )
}

/** Orange and white checked shaggy rug (Rug style 'check'): squares in Item.body and cream, Item.len × Item.len2. */
const checkCache = new Map<string, THREE.CanvasTexture>()
function checkTexture(color: string, w: number, d: number) {
  const key = `${color}-${w.toFixed(2)}-${d.toFixed(2)}`
  let tex = checkCache.get(key)
  if (tex) return tex
  const px = 96
  const cw = Math.round(w * px)
  const ch = Math.round(d * px)
  const c = document.createElement('canvas')
  c.width = cw
  c.height = ch
  const g = c.getContext('2d')!
  // custom.5: about 27 cm squares (lounge photos: six across the short side)
  const n = Math.max(3, Math.round(w / 0.27))
  const s = cw / n
  for (let y = 0; y * s < ch; y++)
    for (let x = 0; x < n; x++) {
      g.fillStyle = (x + y) % 2 ? '#f1e8da' : color
      g.fillRect(x * s, y * s, s + 1, s + 1)
    }
  const rand = (i: number) => {
    const t = Math.sin(i * 12.9898) * 43758.5453
    return t - Math.floor(t)
  }
  for (let i = 0; i < cw * ch * 0.08; i++) {
    g.fillStyle = rand(i) > 0.5 ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.08)'
    g.fillRect(rand(i + 1) * cw, rand(i + 2) * ch, 2, 2)
  }
  tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  checkCache.set(key, tex)
  return tex
}
export function CheckRug({ v }: P) {
  const w = v.opts.len ?? 1.6
  const d = v.opts.len2 ?? 2.3
  const color = v.opts.body ?? '#d9773f'
  const m = useMemo(() => new THREE.MeshStandardMaterial({ map: checkTexture(color, w, d), roughness: 1 }), [color, w, d])
  return <Box size={[w, 0.025, d]} position={[0, 0.0125, 0]} material={m} radius={0.012} shadow={false} />
}

/** Boxy sofa's chaise (BoxySofa with an L variant): the seat on that side runs forward, with the arm along it and no back. */
export function Chaise({ W, len2, side, body }: { W: number; len2: number; side: 1 | -1; body: string }) {
  const D = 0.9
  const cw = 0.86
  const x = side * (W / 2 - cw / 2)
  const run = len2
  const z = -D / 2 + run / 2
  return (
    <group>
      <Box size={[cw, 0.29, run]} position={[x, 0.165, z]} color={body} radius={0.02} />
      <Box size={[0.2, 0.65, run]} position={[side * (W / 2 - 0.1), 0.345, z]} color={body} radius={0.035} />
      <Box size={[cw - 0.21, 0.17, run - 0.24]} position={[x - side * 0.1, 0.395, z + 0.1]} color={tone(body, 0.04)} radius={0.03} />
    </group>
  )
}

/** An n-pointed star outline, points up, in the xy plane. */
function starShape(n: number, R: number, r: number) {
  const pts: THREE.Vector2[] = []
  for (let i = 0; i < n * 2; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / n
    const k = i % 2 ? r : R
    pts.push(new THREE.Vector2(Math.cos(a) * k, Math.sin(a) * k))
  }
  return new THREE.Shape(pts)
}
const starCache = new Map<string, THREE.ExtrudeGeometry>()
/** A puffy star, centered on its thickness (cached per size). */
export function starGeometry(n: number, R: number, r: number, depth: number) {
  const key = `${n}-${R}-${r}-${depth}`
  let g = starCache.get(key)
  if (!g) {
    const bevel = Math.min(depth * 0.45, r * 0.3)
    g = new THREE.ExtrudeGeometry(starShape(n, R, r), { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * 0.6, bevelSegments: 2 })
    g.translate(0, 0, -depth / 2)
    starCache.set(key, g)
  }
  return g
}

/** Paper star lamp (Pendant style 'star', like IKEA STRALA): a seven-pointed white star hung low on a cord, glowing while on. */
export function StarPendant({ v }: P) {
  const paper = useLitMaterial(v.unavailable ? '#9aa0b8' : '#fbf6e8', v.on, v.color ?? '#ffd9a0', v.level, 1.2)
  return (
    <group>
      <Cyl r={0.004} h={1.0} position={[0, 2.1, 0]} color="#2a2c33" shadow={false} />
      <mesh geometry={starGeometry(7, 0.3, 0.14, 0.05)} position={[0, 1.38, 0]} material={paper} castShadow />
    </group>
  )
}

/* ---------- custom.6: models matched to the flat's photos ---------- */

/**
 * A leaf: a pointed blade along +y (base at the origin), Item width along x, curling toward +z by `bend` at the tip.
 * UVs span the blade (u across, v along) so a vein texture fits. Cached per size.
 */
const leafCache = new Map<string, THREE.BufferGeometry>()
function leafGeo(L: number, W: number, bend: number, round = 0.85) {
  const key = `${L}|${W}|${bend}|${round}`
  let g = leafCache.get(key)
  if (g) return g
  const n = 10
  const side = (t: number) => (W / 2) * Math.pow(Math.sin(Math.PI * Math.pow(t, round)), 0.9)
  const s = new THREE.Shape().moveTo(0, 0)
  for (let i = 1; i <= n; i++) s.lineTo(side(i / n), (L * i) / n)
  for (let i = n - 1; i >= 0; i--) s.lineTo(-side(i / n), (L * i) / n)
  g = new THREE.ShapeGeometry(s, 4)
  const p = g.attributes.position as THREE.BufferAttribute
  const uv = g.attributes.uv as THREE.BufferAttribute
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)
    const y = p.getY(i)
    p.setZ(i, bend * L * Math.pow(y / L, 2) + Math.abs(x) * 0.25)
    uv.setXY(i, x / W + 0.5, y / L)
  }
  g.computeVertexNormals()
  leafCache.set(key, g)
  return g
}

/** Leaf materials: a base color with a pale midrib and side veins, or calathea stripes (canvas drawn once per look). */
const leafMats = new Map<string, THREE.MeshStandardMaterial>()
function leafMat(base: string, vein: string, stripes = false) {
  const key = `${base}|${vein}|${stripes}`
  let m = leafMats.get(key)
  if (m) return m
  const c = document.createElement('canvas')
  c.width = 64
  c.height = 128
  const g = c.getContext('2d')!
  g.fillStyle = base
  g.fillRect(0, 0, 64, 128)
  g.strokeStyle = vein
  g.lineWidth = stripes ? 3 : 1.5
  g.globalAlpha = stripes ? 0.75 : 0.5
  for (let i = 0; i < (stripes ? 9 : 12); i++) {
    const y = 128 - (i + 1) * (stripes ? 13 : 10)
    for (const s of [-1, 1]) {
      g.beginPath()
      g.moveTo(32, y)
      g.quadraticCurveTo(32 + s * 16, y - 6, 32 + s * 31, y - (stripes ? 18 : 14))
      g.stroke()
    }
  }
  g.globalAlpha = 0.9
  g.lineWidth = 2.5
  g.beginPath()
  g.moveTo(32, 128)
  g.lineTo(32, 0)
  g.stroke()
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.flipY = false
  m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.75, side: THREE.DoubleSide })
  leafMats.set(key, m)
  return m
}

type Stem = { a: number; len: number; lean: number; leaf: [number, number]; tilt: number; roll: number }
/** Stems from a point (the soil), each ending in a leaf that carries on outward from the stem. */
function Stems({ y, stems, stem, leaf, bend, round }: { y: number; stems: Stem[]; stem: string; leaf: THREE.Material; bend: number; round?: number }) {
  return (
    <group position={[0, y, 0]}>
      {stems.map((s, i) => {
        const tip: V3 = [Math.sin(s.a) * Math.sin(s.lean) * s.len, Math.cos(s.lean) * s.len, Math.cos(s.a) * Math.sin(s.lean) * s.len]
        return (
          <group key={i}>
            {s.len > 0.03 && <Rod a={[0, 0, 0]} b={tip} r={0.007} color={stem} segments={5} />}
            <mesh geometry={leafGeo(s.leaf[0], s.leaf[1], bend, round)} material={leaf} position={tip} rotation={new THREE.Euler(s.tilt, s.a, s.roll, 'YXZ')} castShadow />
          </group>
        )
      })}
    </group>
  )
}

/** Seeded stem layout: n stems spread round (golden angle), lengths, leans and leaf sizes within the given ranges. */
function stemSet(seed: number, n: number, len: [number, number], lean: [number, number], leaf: [number, number], wRatio: number, tiltAdd: number): Stem[] {
  const r = rng(seed)
  return Array.from({ length: n }, (_, i) => {
    const k = r()
    const L = leaf[0] + r() * (leaf[1] - leaf[0])
    const ln = lean[0] + k * (lean[1] - lean[0])
    return { a: i * 2.39996 + r() * 0.4, len: len[1] - k * (len[1] - len[0]), lean: ln, leaf: [L, L * wRatio], tilt: ln + tiltAdd + r() * 0.25, roll: (r() - 0.5) * 0.5 }
  })
}

const BIRD_STEMS = stemSet(7, 8, [0.55, 1.12], [0.06, 0.45], [0.4, 0.55], 0.42, 0.18)
/** Bird of paradise in a white pot (Plant style 'bird', lounge 06, 13): long upright stems with big paddle leaves. Item.body: the pot. */
export function BirdOfParadise({ pot }: { pot: string }) {
  // custom (fork): merged, 37 meshes to 4 (kit/Static.tsx)
  return (
    <Static>
      <Cyl r={0.17} rTop={0.2} h={0.36} position={[0, 0.18, 0]} color={pot} segments={28} />
      {/* soil 4 mm proud of the pot top (level with it, the two faces fought and showed as stripes) */}
      <Cyl r={0.185} h={0.008} position={[0, 0.364, 0]} color="#4a3a2c" segments={28} shadow={false} />
      <Stems y={0.36} stems={BIRD_STEMS} stem="#5d7f4a" leaf={leafMat('#2f6a3e', '#5f9467')} bend={0.14} />
    </Static>
  )
}

const CAL_STEMS = stemSet(3, 20, [0.06, 0.22], [0.2, 1.0], [0.3, 0.42], 0.26, 0.35)
/** Rattlesnake calathea in a pot on a three-legged wooden stand (Plant style 'calathea', lounge 06): long arching leaves with dark blotches. Item.body: the pot. */
export function CalatheaOnStand({ pot }: { pot: string }) {
  // custom (fork): merged (kit/Static.tsx)
  return (
    <Static>
      {[0, 1, 2].map((i) => {
        const a = (i / 3) * Math.PI * 2
        return <Rod key={i} a={[Math.sin(a) * 0.1, 0.42, Math.cos(a) * 0.1]} b={[Math.sin(a) * 0.18, 0, Math.cos(a) * 0.18]} r={0.014} color={OAK} />
      })}
      <Cyl r={0.15} h={0.025} position={[0, 0.43, 0]} color={OAK} segments={24} />
      <Cyl r={0.12} rTop={0.14} h={0.2} position={[0, 0.54, 0]} color={pot} segments={22} />
      <Cyl r={0.128} h={0.008} position={[0, 0.644, 0]} color="#4a3a2c" segments={22} shadow={false} />
      <Stems y={0.63} stems={CAL_STEMS} stem="#6f8f5c" leaf={leafMat('#5d8a4c', '#2b4a2e', true)} bend={0.22} />
    </Static>
  )
}

/**
 * The bouclé chair's band: a padded roll from one front corner round the back to the other, highest at the back (0.75 m)
 * and dropping to the armrests (0.63 m). A tube, stretched upright so it reads as a band (taller than thick).
 */
let bandGeo: THREE.TubeGeometry | null = null
function chairBand() {
  if (bandGeo) return bandGeo
  const S = 1.6
  const end = Math.PI - 0.72
  const pts = Array.from({ length: 25 }, (_, i) => {
    const a = -end + (2 * end * i) / 24
    const y = 0.63 + 0.12 * ((1 + Math.cos(a)) / 2)
    return new THREE.Vector3(0.25 * Math.sin(a), y / S, -0.24 * Math.cos(a) + 0.02)
  })
  bandGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 64, 0.03, 10, false)
  bandGeo.scale(1, S, 1)
  return bandGeo
}

/**
 * Grey bouclé dining armchair on oak legs (Chair style 'boucle', lounge photo 08): a thick padded seat and an upholstered
 * band above it that wraps from one front corner round the back to the other, its ends forming the armrests; tipped back
 * a little, it rests on the seat only at the back.
 */
export function BoucleChair() {
  const fabric = mat('#96948f', { roughness: 1 })
  return (
    <group>
      {[-1, 1].flatMap((sx) => [-1, 1].map((sz) => <Rod key={`${sx}${sz}`} a={[sx * 0.15, 0.42, sz * 0.14]} b={[sx * 0.21, 0, sz * 0.2]} r={0.018} color="#d0ab7c" />))}
      <Box size={[0.5, 0.1, 0.47]} position={[0, 0.46, 0.02]} material={fabric} radius={0.045} />
      {/* the back joint between seat and band */}
      <Box size={[0.2, 0.2, 0.05]} position={[0, 0.6, -0.2]} rotation={[-0.12, 0, 0]} material={fabric} radius={0.02} />
      <mesh geometry={chairBand()} material={fabric} castShadow />
      {[-1, 1].map((sx) => (
        <Ball key={sx} r={0.03} position={[sx * 0.25 * Math.sin(Math.PI - 0.72), 0.636, 0.24 * Math.cos(0.72) + 0.02]} scale={[1, 1.6, 1]} material={fabric} />
      ))}
    </group>
  )
}

/** Round mirror frame: a flat wooden band (the hall mirror, hall 01, 06). Cached per radius. */
const ringCache = new Map<number, THREE.ExtrudeGeometry>()
export function flatRing(R: number, band = 0.055, depth = 0.022) {
  let g = ringCache.get(R)
  if (g) return g
  const s = new THREE.Shape().absarc(0, 0, R, 0, Math.PI * 2, false)
  s.holes.push(new THREE.Path().absarc(0, 0, R - band, 0, Math.PI * 2, true))
  g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 2, curveSegments: 64 })
  ringCache.set(R, g)
  return g
}

/** A rectangle with rounded top corners (the leaning mirror), x centered, y from 0. */
function archRect(w: number, h: number, r: number) {
  const s = new THREE.Shape().moveTo(-w / 2, 0).lineTo(w / 2, 0).lineTo(w / 2, h - r)
  s.quadraticCurveTo(w / 2, h, w / 2 - r, h)
  s.lineTo(-w / 2 + r, h)
  s.quadraticCurveTo(-w / 2, h, -w / 2, h - r)
  s.closePath()
  return s
}
let leanGeos: { frame: THREE.ExtrudeGeometry; glass: THREE.ShapeGeometry } | null = null
/**
 * Leaning floor mirror (Standing mirror style 'lean', main bedroom 01): a tall mirror with rounded top corners in a light
 * wooden frame, leaning back on a fold-out leg. Item.body: the frame.
 */
export function LeaningMirror({ v }: P) {
  if (!leanGeos) {
    const outer = archRect(0.56, 1.6, 0.1)
    const inner = archRect(0.48, 1.52, 0.07)
    const hole = new THREE.Path(inner.getPoints(24).map((p) => new THREE.Vector2(p.x, p.y + 0.04)))
    outer.holes.push(hole)
    const glassShape = new THREE.Shape(inner.getPoints(24).map((p) => new THREE.Vector2(p.x, p.y + 0.04)))
    leanGeos = { frame: new THREE.ExtrudeGeometry(outer, { depth: 0.03, bevelEnabled: false, curveSegments: 12 }), glass: new THREE.ShapeGeometry(glassShape) }
  }
  const frame = mat(v.opts.body ?? '#e6dcc8', { roughness: 0.6 })
  const glass = mat('#dfe8f5', { metalness: 0.75, roughness: 0.08, emissive: '#cfdcf0', emissiveIntensity: 0.15 })
  return (
    <group position={[0, 0, 0.1]} rotation-x={-0.17}>
      <mesh geometry={leanGeos.frame} material={frame} position={[0, 0, -0.015]} castShadow />
      <mesh geometry={leanGeos.glass} material={glass} position={[0, 0, 0.016]} />
      <Box size={[0.04, 1.1, 0.025]} position={[0, 0.6, -0.15]} rotation={[0.3, 0, 0]} material={frame} />
    </group>
  )
}

/**
 * Alcove shower (Shower style 'alcove', en-suite 01): a low white tray, a chrome-framed front of two overlapping sliding
 * glass doors, a tiled pier on the open side (Item.body), and an electric shower with a riser rail on the back wall.
 */
export function AlcoveShower({ v, S, glass }: { v: Visual; S: number; glass: THREE.Material }) {
  const chrome = mat('#d4d8dc', { roughness: 0.25, metalness: 0.35 })
  const H = 1.9
  const pw = S / 2 + 0.03
  return (
    <group>
      <Box size={[S, 0.05, S]} position={[0, 0.025, 0]} color={C.white} radius={0.01} />
      <Box size={[S - 0.12, 0.006, S - 0.12]} position={[0, 0.051, 0]} color="#eef1f3" shadow={false} />
      <Cyl r={0.04} h={0.004} position={[-S / 2 + 0.25, 0.055, -S / 2 + 0.3]} material={chrome} segments={16} shadow={false} />
      {/* tiled pier on the open side */}
      <Box size={[0.1, 2.0, S]} position={[S / 2 - 0.05, 1.05, 0]} color={v.opts.body ?? '#c9b393'} />
      {/* front: rails, posts and two sliding panes */}
      <Box size={[S - 0.1, 0.035, 0.05]} position={[-0.05, 0.07, S / 2 - 0.03]} material={chrome} />
      <Box size={[S - 0.1, 0.045, 0.06]} position={[-0.05, 0.05 + H, S / 2 - 0.03]} material={chrome} />
      <Box size={[0.03, H, 0.04]} position={[-S / 2 + 0.015, 0.05 + H / 2, S / 2 - 0.03]} material={chrome} />
      {[0, 1].map((i) => {
        const x = -S / 2 + 0.03 + pw / 2 + i * (S - 0.1 - pw - 0.03)
        return (
          <group key={i} position={[x, 0.05 + H / 2, S / 2 - 0.02 - i * 0.025]}>
            <mesh material={glass} renderOrder={4}>
              <boxGeometry args={[pw, H - 0.06, 0.008]} />
            </mesh>
            <Box size={[0.02, H - 0.06, 0.02]} position={[(i ? -1 : 1) * (pw / 2 - 0.01), 0, 0]} material={chrome} shadow={false} />
            <Cyl r={0.009} h={0.32} position={[(i ? -1 : 1) * (pw / 2 - 0.06), 0, 0.03]} material={chrome} segments={8} />
          </group>
        )
      })}
      {/* electric shower unit, riser rail and head on the back wall */}
      <Box size={[0.2, 0.3, 0.09]} position={[-S / 2 + 0.2, 1.4, -S / 2 + 0.05]} color={C.white} radius={0.025} />
      <Box size={[0.06, 0.04, 0.01]} position={[-S / 2 + 0.2, 1.47, -S / 2 + 0.096]} color="#9aa3ad" shadow={false} />
      <Cyl r={0.011} h={0.95} position={[-S / 2 + 0.42, 1.55, -S / 2 + 0.04]} material={chrome} segments={8} />
      <Cyl r={0.055} h={0.025} position={[-S / 2 + 0.42, 1.95, -S / 2 + 0.11]} rotation={[0.45, 0, 0]} material={chrome} segments={20} />
    </group>
  )
}

/**
 * Panel bath (Bathtub style 'panel', bathroom 01, 02): a white acrylic bath with a flat front panel, a rolled rim round a
 * hollow tub, a mixer at the +x end and a bamboo bath tray across.
 */
export function PanelBath() {
  const chrome = mat('#d4d8dc', { roughness: 0.25, metalness: 0.35 })
  const L = 1.6
  const D = 0.72
  const H = 0.56
  return (
    <group>
      <Box size={[L, H - 0.04, 0.03]} position={[0, (H - 0.04) / 2, D / 2 - 0.015]} color={C.white} radius={0.008} />
      <Box size={[L, 0.008, 0.02]} position={[0, 0.07, D / 2 + 0.002]} color="#e6e8eb" shadow={false} />
      {/* rim */}
      <Box size={[L, 0.04, 0.09]} position={[0, H - 0.02, D / 2 - 0.045]} color={C.white} radius={0.015} />
      <Box size={[L, 0.04, 0.09]} position={[0, H - 0.02, -D / 2 + 0.045]} color={C.white} radius={0.015} />
      <Box size={[0.14, 0.04, D - 0.16]} position={[-L / 2 + 0.07, H - 0.02, 0]} color={C.white} radius={0.015} />
      <Box size={[0.14, 0.04, D - 0.16]} position={[L / 2 - 0.07, H - 0.02, 0]} color={C.white} radius={0.015} />
      {/* the tub inside: floor and sloping walls */}
      <Box size={[L - 0.34, 0.02, D - 0.26]} position={[0.03, 0.16, 0]} color="#f1f3f5" shadow={false} />
      <Box size={[L - 0.26, H - 0.2, D - 0.18]} position={[0.03, 0.16 + (H - 0.2) / 2 - 0.02, 0]} color="#f7f8fa" radius={0.08} shadow={false} />
      <Box size={[L - 0.1, H - 0.06, D - 0.04]} position={[0, (H - 0.06) / 2, 0]} color={C.white} shadow={false} />
      <Cyl r={0.022} h={0.004} position={[L / 2 - 0.3, 0.172, 0]} material={chrome} segments={14} shadow={false} />
      {/* mixer at the +x end */}
      <Cyl r={0.02} h={0.12} position={[L / 2 - 0.08, H + 0.06, -0.12]} material={chrome} segments={10} />
      <Cyl r={0.014} h={0.12} position={[L / 2 - 0.12, H + 0.11, -0.12]} rotation={[0, 0, Math.PI / 2]} material={chrome} segments={8} />
      <Box size={[0.05, 0.015, 0.03]} position={[L / 2 - 0.08, H + 0.125, -0.12]} material={chrome} shadow={false} />
      {/* bamboo tray across the bath */}
      <Box size={[0.15, 0.02, D + 0.02]} position={[-0.3, H + 0.01, 0]} color="#c99a5e" />
    </group>
  )
}

/** Bamboo bathroom shelf (Drawer unit style 'bamboo', bathroom 02): open tiers between two ladder sides, a plant on top. */
export function BambooShelf({ v }: P) {
  const wood = v.opts.body ?? '#c9a26a'
  return (
    <group>
      {[-1, 1].map((s) => (
        <group key={s}>
          <Box size={[0.025, 0.84, 0.03]} position={[s * 0.19, 0.42, 0.2]} color={wood} />
          <Box size={[0.025, 0.84, 0.03]} position={[s * 0.19, 0.42, -0.2]} color={wood} />
        </group>
      ))}
      {[0.08, 0.42, 0.8].map((y) => (
        <Box key={y} size={[0.4, 0.018, 0.44]} position={[0, y, 0]} color={wood} />
      ))}
      <Cyl r={0.07} rTop={0.08} h={0.1} position={[0.08, 0.86, 0]} color="#2a2c33" segments={16} />
      <Ball r={0.09} position={[0.08, 0.96, 0]} scale={[1.2, 0.6, 1.2]} color="#5b8a5e" flat detail={1} />
      <Cyl r={0.035} h={0.22} position={[-0.1, 0.92, 0.05]} color="#3b8fd0" segments={12} />
    </group>
  )
}

/** Black woven box bin with a lid (Trash bin style 'box', lounge 10): 40 × 28 cm, 65 cm high. */
export function BoxBin() {
  const black = '#1f2024'
  return (
    <group>
      <Box size={[0.38, 0.6, 0.27]} position={[0, 0.3, 0]} color={black} radius={0.01} />
      {Array.from({ length: 11 }, (_, i) => (
        <Box key={i} size={[0.384, 0.008, 0.274]} position={[0, 0.06 + i * 0.05, 0]} color="#34363b" shadow={false} />
      ))}
      <Box size={[0.4, 0.035, 0.29]} position={[0, 0.618, 0]} color={black} radius={0.012} />
    </group>
  )
}

/**
 * Robot vacuum base station (Robot vacuum style 'station', lounge 03): a white auto-empty tower with a dust-bag lid and a
 * low ramp in front where the robot parks.
 */
export function VacuumStation() {
  return (
    <group>
      <Box size={[0.34, 0.02, 0.3]} position={[0, 0.01, 0.02]} color="#eceef1" radius={0.006} />
      <Box size={[0.32, 0.4, 0.2]} position={[0, 0.2, -0.09]} color={C.white} radius={0.03} />
      <Box size={[0.3, 0.02, 0.18]} position={[0, 0.405, -0.09]} color="#d9dce1" radius={0.008} />
      <Box size={[0.08, 0.012, 0.004]} position={[0, 0.3, 0.012]} color="#9aa3ad" shadow={false} />
    </group>
  )
}

/**
 * Apartment block (custom.6, kind 'building', Garden and balcony): the massing of a neighbouring block for the street
 * around a flat (apartment mode). Item.len × Item.len2, Item.variant floors (2.8 m each). The facade is painted on a
 * canvas per face: white render on the ground and top floors and in a vertical bay every 12 m, brick (Item.body) between,
 * a window per 3.2 m bay and floor; a dark fascia and a low grey metal hip roof (Item.top). Like the real blocks round the
 * flat (street view, aerial photos). Item.style 'cut': the rest of the flat's own block, drawn only up to the flat's
 * floor (the floors below it, Item.variant minus one) with no fascia or roof, so it never hides the dollhouse flat.
 * Item.style 'host' (custom.8): the flat's own block at full height, cut away only where it stands in front of the flat
 * (kit/block.tsx > HostBlock).
 */
export function Building({ v }: P) {
  const W = v.opts.len ?? 20
  const D = v.opts.len2 ?? 12
  const floors = Math.max(1, Math.min(8, Number(v.opts.variant ?? 4) || 4))
  const brick = v.opts.body ?? '#94503d'
  if (v.opts.style === 'host') return <HostBlock W={W} D={D} floors={floors} brick={brick} top={v.opts.top} />
  const cut = v.opts.style === 'cut'
  const shown = cut ? Math.max(1, floors - 1) : floors
  const H = shown * 2.8 + (cut ? 0 : 0.3)
  const front = blockFace(W, shown, H, brick)
  const side = blockFace(D, shown, H, brick)
  const top = mat(v.opts.top ?? (cut ? '#6f7378' : '#8f959c'), { roughness: 0.55, metalness: 0.15 })
  return (
    <group>
      <mesh position={[0, H / 2, 0]} material={[side, side, top, top, front, front]} castShadow receiveShadow>
        <boxGeometry args={[W, H, D]} />
      </mesh>
      {!cut && (
        <>
          <Box size={[W + 0.3, 0.35, D + 0.3]} position={[0, H + 0.17, 0]} color="#3a3d42" />
          <mesh geometry={hip()} material={top} position={[0, H + 0.35 + 0.9, 0]} scale={[W + 0.3, 1.8, D + 0.3]} castShadow />
        </>
      )}
    </group>
  )
}
