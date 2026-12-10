import * as THREE from 'three'
import { BOOK_COLORS, C, tone } from './palette'
import { useLitMaterial } from './effects'
import { Ball, Box, Cyl, mat } from './primitives'
import type { Visual } from './visual'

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
export function BoxySofa({ W, body }: { W: number; body: string }) {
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
      {[-1, 1].map((s) => (
        <Box key={s} size={[0.2, 0.65, D]} position={[s * (W / 2 - 0.1), 0.345, 0]} color={body} radius={0.035} />
      ))}
      <Box size={[W - 0.39, 0.6, 0.2]} position={[0, 0.35, -D / 2 + 0.1]} color={body} radius={0.035} />
      {seats.map((x) => (
        <group key={x}>
          <Box size={[step - 0.012, 0.17, D - 0.24]} position={[x, 0.395, 0.1]} color={cushion} radius={0.03} />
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
 * Sideboard: a two-door cabinet, an open oak niche with books and a narrow cabinet on short oak legs; top at 0.77 m, where
 * lamps and decor can stand (rules.ts SURFACE_Y). Item.body: carcass, Item.top: the wood of the niche and legs.
 */
export function Sideboard({ v }: P) {
  const body = bodyOf(v, C.offWhite)
  const wood = v.opts.top ?? OAK
  const seam = tone(body, -0.12)
  return (
    <group>
      {[-0.72, 0.72].flatMap((x) => [-0.14, 0.14].map((z) => <Cyl key={`${x}${z}`} r={0.02} h={0.15} position={[x, 0.075, z]} color={wood} segments={12} />))}
      <Box size={[0.91, 0.6, 0.4]} position={[-0.345, 0.45, 0]} color={body} radius={0.012} />
      <Box size={[0.31, 0.6, 0.4]} position={[0.645, 0.45, 0]} color={body} radius={0.012} />
      {/* the open niche: oak back, bottom, shelf and sides, with books */}
      <Box size={[0.38, 0.6, 0.02]} position={[0.3, 0.45, -0.19]} color={wood} />
      <Box size={[0.38, 0.02, 0.4]} position={[0.3, 0.16, 0]} color={wood} />
      <Box size={[0.38, 0.02, 0.38]} position={[0.3, 0.46, 0]} color={wood} />
      {[0.116, 0.484].map((x) => (
        <Box key={x} size={[0.012, 0.6, 0.4]} position={[x, 0.45, 0]} color={wood} />
      ))}
      <Books x0={0.14} y={0.17} z={0.02} n={7} seed={2} h={0.24} />
      <Box size={[1.62, 0.025, 0.41]} position={[0, 0.7625, 0]} color={body} radius={0.008} />
      {/* the seam between the two doors and the handle grooves */}
      <Box size={[0.006, 0.58, 0.004]} position={[-0.345, 0.45, 0.201]} color={seam} shadow={false} />
      {[-0.58, -0.11, 0.66].map((x) => (
        <Box key={x} size={[0.12, 0.012, 0.01]} position={[x, 0.7, 0.2]} color={wood} shadow={false} />
      ))}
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
      <Cyl r={0.2} rTop={0.19} h={0.03} position={[0, 0.015, 0]} color={C.ink} segments={32} />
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
