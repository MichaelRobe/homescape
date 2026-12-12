import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { isOutdoor, rectsOf, runOpenings, WALL_IN, wallRuns, type Opening, type Side, type WallRun } from '@/model/geometry'
import { activeLevel, FLOOR_H, useLayout } from '@/model/layoutStore'
import { homePart, streetFloors } from '@/model/apartment'
import type { Item, Level, Room } from '@/model/types'
import { RENDER } from './kit/block'
import { mat } from './kit/primitives'
import { useView } from './camera'

/*
 * The building under a flat (apartment mode, model/apartment.ts): a facade drops from the outer face of the flat's
 * exterior walls down to the street, so the flat does not float and a balcony looks down a real height. Only the outline
 * of the indoor rooms of the lowest drawn floor (balconies stick out of the building). The flats below are laid out like
 * this one: every floor repeats the flat's windows and glazed doors on that side, and its balconies (a slab and a railing
 * per floor). Brick with a rendered ground floor, like the blocks around (kit/block.tsx). One plane per side, a canvas
 * texture each: a few meshes, nothing per frame, not clickable.
 */

/** Test and debug (tools/apartment-check.mjs): how many facade sides are drawn and how tall they are */
export const facadeDebug = { sides: 0, height: 0 }

const PX = 24
const BRICK = '#94503d'
const RAIL = '#3a3f45'
const OUT: Record<Side, [number, number]> = { back: [0, -1], front: [0, 1], left: [-1, 0], right: [1, 0] }
const ROT: Record<Side, number> = { back: Math.PI, front: 0, left: -Math.PI / 2, right: Math.PI / 2 }
const noRay = () => null

/** The lowest floor drawn at the moment (same rule as Scene > Levels) */
function lowestDrawn(levels: Level[], active: Level, lower: boolean, fps: boolean) {
  const e0 = active.elevation ?? 0
  const shown = levels.filter((l) => {
    const e = l.elevation ?? 0
    return l.id === active.id || fps || (lower && e < e0 && e >= 0)
  })
  return shown.reduce((a, l) => ((l.elevation ?? 0) < (a.elevation ?? 0) ? l : a), active)
}

export function ApartmentFacade() {
  const layout = useLayout((s) => s.layout)
  const active = useLayout((s) => activeLevel(s))
  const lower = useView((s) => s.lowerFloors)
  const fps = useView((s) => s.fps)
  const base = active && layout ? lowestDrawn(layout.levels, active, lower, fps) : null
  const floors = layout && base ? streetFloors(layout, base) : 0
  // Top of the facade: the lowest drawn floor's level relative to the active floor (drawn at y = 0)
  const top = base && active ? ((base.elevation ?? 0) - (active.elevation ?? 0)) * FLOOR_H : 0
  const own = useMemo(() => (base ? homePart(base) : null), [base])
  const sides = useMemo(() => {
    if (!own || floors <= 0) return []
    const rects = own.rooms.filter((r) => !isOutdoor(r)).flatMap(rectsOf)
    if (!rects.length) return []
    // One room made of all indoor rectangles: its edges are the outline of the building (joints between rooms vanish)
    const [main, ...parts] = rects
    return wallRuns({ id: 'building', name: '', floor: 'concrete', ...main, parts }, [], 'edges')
  }, [own, floors])
  const balconies = useMemo(() => (own && floors > 0 ? balconyStack(own.rooms, floors) : []), [own, floors])
  const height = floors * FLOOR_H
  const planes = useMemo(() => sides.map((run) => facadePlane(run, height, floors, own?.items ?? [])), [sides, height, floors, own])
  useEffect(() => {
    facadeDebug.sides = planes.length
    facadeDebug.height = planes.length ? height : 0
  }, [planes, height])
  useEffect(
    () => () => {
      facadeDebug.sides = 0
      facadeDebug.height = 0
      for (const p of planes) {
        p.geo.dispose()
        p.mat.dispose()
        p.map.dispose()
      }
    },
    [planes],
  )
  if (!planes.length) return null
  return (
    <group position-y={top}>
      {planes.map((p, i) => (
        <mesh key={i} geometry={p.geo} material={p.mat} position={p.at} rotation-y={p.rot} castShadow receiveShadow raycast={noRay} />
      ))}
      {balconies.map((b, i) => (
        <mesh key={`b${i}`} position={b.at} material={mat(b.color)} castShadow receiveShadow raycast={noRay}>
          <boxGeometry args={b.size} />
        </mesh>
      ))}
    </group>
  )
}

/** The balconies of the flats below: under each balcony or terrace of the flat, a slab and its railing on every floor. */
function balconyStack(rooms: Room[], floors: number) {
  const out: { at: [number, number, number]; size: [number, number, number]; color: string }[] = []
  for (const r of rooms) {
    if (r.type !== 'balcony' && r.type !== 'terrace') continue
    const rails = wallRuns(r, rooms)
    for (let k = 1; k <= floors - (r.type === 'terrace' ? 1 : 0); k++) {
      const y = -k * FLOOR_H
      for (const q of rectsOf(r)) out.push({ at: [q.x + q.w / 2, y - 0.09, q.z + q.d / 2], size: [q.w, 0.18, q.d], color: '#d9d7d0' })
      for (const run of rails) {
        const len = run.a1 - run.a0
        const mid = (run.a0 + run.a1) / 2
        out.push({ at: run.horizontal ? [mid, y + 0.5, run.line] : [run.line, y + 0.5, mid], size: run.horizontal ? [len, 1, 0.05] : [0.05, 1, len], color: RAIL })
      }
    }
  }
  return out
}

/** A side of the facade: brick, the ground floor rendered, a slab line per floor, and the flat's openings on every floor. */
function facadePlane(run: WallRun, height: number, floors: number, items: Item[]) {
  const len = run.a1 - run.a0 + 2 * WALL_IN
  const [ox, oz] = OUT[run.side]
  const mid = (run.a0 + run.a1) / 2
  const line = run.line + (run.horizontal ? oz : ox) * WALL_IN
  const at: [number, number, number] = run.horizontal ? [mid, -height / 2, line] : [line, -height / 2, mid]
  const geo = new THREE.PlaneGeometry(len, height)
  const map = facadeTexture(run, len, floors, runOpenings(run, items), items)
  const mat_ = new THREE.MeshStandardMaterial({ map, roughness: 0.92 })
  return { geo, mat: mat_, map, at, rot: ROT[run.side] }
}

function facadeTexture(run: WallRun, len: number, floors: number, openings: Opening[], items: Item[]) {
  const c = document.createElement('canvas')
  c.width = Math.min(2048, Math.max(16, Math.round(len * PX)))
  c.height = Math.min(2048, Math.round(floors * FLOOR_H * PX))
  const sx = c.width / len
  const sy = c.height / (floors * FLOOR_H)
  const g = c.getContext('2d')!
  // texture u runs along the plane's local x: with the world axis on the front and left sides, against it on the others
  const flip = run.side === 'back' || run.side === 'right'
  const u = (a: number) => (flip ? run.a1 + WALL_IN - a : a - (run.a0 - WALL_IN)) * sx
  const y = (m: number) => c.height - m * sy
  g.fillStyle = BRICK
  g.fillRect(0, 0, c.width, c.height)
  g.fillStyle = RENDER
  g.fillRect(0, y(FLOOR_H), c.width, FLOOR_H * sy)
  g.fillStyle = 'rgba(255,255,255,0.10)'
  for (let h = 0.3; h < floors * FLOOR_H; h += 0.3) g.fillRect(0, y(h), c.width, 1)
  // doors with a hinge (a front door) stay out: below them the other flats have theirs inside the stairwell
  const glazed = openings.filter((o) => !items.some((it) => it.kind === 'door' && !it.variant && Math.abs(o.a0 + (o.a1 - o.a0) / 2 - (run.horizontal ? it.x : it.z)) < 0.05))
  for (let f = 0; f < floors; f++) {
    if (f > 0) {
      g.fillStyle = 'rgba(0,0,0,0.12)'
      g.fillRect(0, y(f * FLOOR_H) - 1, c.width, 2)
    }
    for (const o of glazed) {
      const x0 = Math.min(u(o.a0), u(o.a1))
      const x1 = Math.max(u(o.a0), u(o.a1))
      const top = y(f * FLOOR_H + o.y1)
      const bot = y(f * FLOOR_H + o.y0)
      g.fillStyle = '#eceef0'
      g.fillRect(x0 - 2, top - 2, x1 - x0 + 4, bot - top + 4)
      g.fillStyle = '#3e4652'
      g.fillRect(x0 + 1, top + 1, x1 - x0 - 2, bot - top - 2)
      g.fillStyle = '#eceef0'
      const panes = Math.max(1, Math.round((o.a1 - o.a0) / 0.9))
      for (let k = 1; k < panes; k++) g.fillRect(x0 + ((x1 - x0) * k) / panes - 1, top, 2, bot - top)
    }
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}
