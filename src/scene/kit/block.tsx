import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { framedRooms, streetFloors } from '@/model/apartment'
import { rectsOf } from '@/model/geometry'
import { activeLevel, FLOOR_H, useLayout } from '@/model/layoutStore'
import { useView } from '../camera'
import { markShadows } from '../frame'
import { mat } from './primitives'

/*
 * Apartment blocks (kind 'building'): the facade texture shared by every block, and the flat's own block ('host'), drawn
 * whole like a doll's house: the floors below the flat are always solid; the block from the flat's floor up is split into
 * segments of about 12 m, and a segment standing between the camera and the flat sinks to the flat's floor (its top then
 * shows as a cut), so the block never hides the flat while the rest stays at full height.
 */

export const RENDER = '#ecebe6'
const CUT_TOP = '#b9bcc1'
const FASCIA = '#3a3d42'

const faces = new Map<string, THREE.MeshStandardMaterial>()
/**
 * One face of a block: white render on the ground and top floors and in a vertical bay every fourth bay, brick between,
 * a window per bay and floor (bay ~3.2 m; the host block uses wider bays, about one window per room).
 */
export function blockFace(len: number, floors: number, H: number, brick: string, render = RENDER, bay = 3.2) {
  const key = `${len.toFixed(1)}|${floors}|${H.toFixed(2)}|${brick}|${render}|${bay}`
  let m = faces.get(key)
  if (m) return m
  const PX = 14
  const c = document.createElement('canvas')
  c.width = Math.min(2048, Math.max(32, Math.round(len * PX)))
  c.height = Math.round(H * PX)
  const sx = c.width / len
  const g = c.getContext('2d')!
  const y = (m_: number) => c.height - m_ * PX // metres above ground to canvas y
  g.fillStyle = brick
  g.fillRect(0, 0, c.width, c.height)
  g.strokeStyle = 'rgba(255,255,255,0.10)'
  g.lineWidth = 1
  for (let h = 0; h < H; h += 0.3) {
    g.beginPath()
    g.moveTo(0, y(h))
    g.lineTo(c.width, y(h))
    g.stroke()
  }
  g.fillStyle = render
  g.fillRect(0, y(FLOOR_H), c.width, FLOOR_H * PX) // ground floor
  if (floors > 2) g.fillRect(0, 0, c.width, y((floors - 1) * FLOOR_H)) // top floor
  const bays = Math.max(1, Math.round(len / bay))
  const bw = len / bays
  for (let b = 0; b < bays; b++) {
    const x0 = b * bw
    if (bays > 3 && b % 4 === 1) g.fillRect(x0 * sx, 0, bw * sx, c.height) // a white render bay
    for (let f = 0; f < floors; f++) {
      const wx = (x0 + bw / 2 - 0.65) * sx
      const wy = y(f * FLOOR_H + 2.25)
      g.fillStyle = '#e9eaec'
      g.fillRect(wx - 2, wy - 2, 1.3 * sx + 4, 1.3 * PX + 4)
      g.fillStyle = '#3e4652'
      g.fillRect(wx, wy, 1.3 * sx, 1.3 * PX)
      g.fillStyle = '#e9eaec'
      g.fillRect(wx + 0.62 * sx, wy, 2, 1.3 * PX)
      g.fillStyle = render
    }
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 })
  faces.set(key, m)
  return m
}

/** A box whose side faces show only the band v0..v1 of their texture (the lower or upper part of a full-height face). */
function bandBox(w: number, h: number, d: number, v0: number, v1: number) {
  const g = new THREE.BoxGeometry(w, h, d)
  const uv = g.getAttribute('uv') as THREE.BufferAttribute
  for (const face of [0, 1, 4, 5]) {
    for (let k = face * 4; k < face * 4 + 4; k++) uv.setY(k, v0 + uv.getY(k) * (v1 - v0))
  }
  uv.needsUpdate = true
  return g
}

/** A ridge roof along x, gable ends: base 1 x 1 on y = 0, ridge 1 high (scaled per segment). */
let ridgeGeo: THREE.CylinderGeometry | null = null
function ridge() {
  ridgeGeo ??= (() => {
    const g = new THREE.CylinderGeometry(1, 1, 1, 3, 1).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2)
    g.translate(0, 0.5, 0)
    g.scale(1, 1 / 1.5, 1 / Math.sqrt(3))
    return g
  })()
  return ridgeGeo
}
let hipGeo: THREE.CylinderGeometry | null = null
export function hip() {
  hipGeo ??= new THREE.CylinderGeometry(0.16, Math.SQRT1_2, 1, 4, 1).rotateY(Math.PI / 4)
  return hipGeo
}

const SEG = 12
const ROOF_H = 1.8
const ray = new THREE.Ray()
const inv = new THREE.Matrix4()
const camL = new THREE.Vector3()
const ptL = new THREE.Vector3()
const hit = new THREE.Vector3()
const segBox = new THREE.Box3()

/** Test hook (tools/apartment-check.mjs): segments of host blocks and how many are cut away right now */
export const hostDebug = { segments: 0, cut: 0 }
const cutBy = new Map<object, number>()

/**
 * The flat's own block (Building with Item.style 'host'): Item.len × Item.len2, Item.variant floors in all. Outside a
 * flat (nothing below the floor) it is a plain block.
 */
export function HostBlock({ W, D, floors, brick, top }: { W: number; D: number; floors: number; brick: string; top?: string }) {
  const layout = useLayout((s) => s.layout)
  const level = useLayout((s) => activeLevel(s))
  const below = layout && level ? Math.min(floors - 1, streetFloors(layout, level)) : 0
  const low = below * FLOOR_H
  const H = floors * FLOOR_H
  const n = Math.max(1, Math.round(W / SEG))
  const sl = W / n
  // Points spread over the flat (each part's corners and middle, low and high): a segment that hides any of them from
  // the camera goes down
  const samples = useMemo(() => {
    const out: THREE.Vector3[] = []
    for (const q of framedRooms(layout, level).flatMap(rectsOf)) {
      const ix = Math.min(0.3, q.w / 4)
      const iz = Math.min(0.3, q.d / 4)
      for (const [x, z] of [[q.x + ix, q.z + iz], [q.x + q.w - ix, q.z + iz], [q.x + ix, q.z + q.d - iz], [q.x + q.w - ix, q.z + q.d - iz], [q.x + q.w / 2, q.z + q.d / 2]])
        for (const y of [0.4, 2.2]) out.push(new THREE.Vector3(x, y, z))
    }
    return out
  }, [layout, level])

  const parts = useMemo(() => {
    const lower = below > 0 ? bandBox(sl, low, D, 0, low / H) : null
    const upper = bandBox(sl, H - low, D, low / H, 1)
    return { lower, upper }
  }, [sl, low, H, D, below])
  useEffect(() => () => {
    parts.lower?.dispose()
    parts.upper.dispose()
  }, [parts])

  const mats = useMemo(() => {
    const front = blockFace(sl, floors, H, brick, RENDER, 4.6)
    const side = blockFace(D, floors, H, brick, RENDER, 4.6)
    const party = mat(brick, { roughness: 0.9 })
    const roof = mat(top ?? '#9aa0a8', { roughness: 0.7, flat: true })
    const cut = mat(CUT_TOP, { roughness: 0.9 })
    // per segment: the end faces of the block show the facade, the joints between segments a plain party wall
    const seg = (i: number, cap: THREE.Material) => [i === n - 1 ? side : party, i === 0 ? side : party, cap, cut, front, front]
    return { seg, roof, cut }
  }, [sl, D, floors, H, brick, top, n])

  const group = useRef<THREE.Group>(null)
  const uppers = useRef<(THREE.Group | null)[]>([])
  const scale = useRef<number[]>([])
  const key = useRef({})
  useEffect(() => {
    hostDebug.segments += n
    const k = key.current
    return () => {
      hostDebug.segments -= n
      cutBy.delete(k)
      hostDebug.cut = [...cutBy.values()].reduce((a, b) => a + b, 0)
    }
  }, [n])

  useFrame((state, dt) => {
    const g = group.current
    if (!g || below <= 0 || !samples.length) return
    if (scale.current.length !== n) scale.current = Array.from({ length: n }, () => 1)
    const walking = useView.getState().fps
    inv.copy(g.matrixWorld).invert()
    camL.copy(state.camera.position).applyMatrix4(inv)
    let moving = false
    let cut = 0
    for (let i = 0; i < n; i++) {
      let want = 1
      if (!walking) {
        // the segment from the flat's floor up, a little larger once down (no flicker at the edge)
        const m = scale.current[i] < 0.5 ? 0.8 : 0
        segBox.min.set(-W / 2 + sl * i - m, low - m, -D / 2 - m)
        segBox.max.set(-W / 2 + sl * (i + 1) + m, H + ROOF_H + m, D / 2 + m)
        for (const p of samples) {
          ptL.copy(p).applyMatrix4(inv)
          ray.origin.copy(camL)
          ray.direction.subVectors(ptL, camL)
          const far = ray.direction.length()
          ray.direction.divideScalar(far)
          if (segBox.containsPoint(camL) || (ray.intersectBox(segBox, hit) && hit.distanceTo(camL) < far - 0.05)) {
            want = 0
            break
          }
        }
      }
      if (!want) cut++
      const s = scale.current[i]
      if (s !== want) {
        let nx = s + (want - s) * Math.min(1, dt * 9)
        if (Math.abs(nx - want) < 0.01) {
          nx = want
          markShadows(2)
        }
        scale.current[i] = nx
        moving = true
      }
      const u = uppers.current[i]
      if (u) {
        u.scale.y = Math.max(0.001, scale.current[i])
        u.visible = scale.current[i] > 0.01
      }
    }
    cutBy.set(key.current, cut)
    hostDebug.cut = [...cutBy.values()].reduce((a, b) => a + b, 0)
    if (moving) state.invalidate()
  })

  return (
    <group ref={group}>
      {Array.from({ length: n }, (_, i) => {
        const x = -W / 2 + sl * (i + 0.5)
        const m = mats.seg(i, mats.cut)
        return (
          <group key={i} position-x={x}>
            {parts.lower && <mesh geometry={parts.lower} material={m} position-y={low / 2} castShadow receiveShadow />}
            <group
              ref={(o) => {
                uppers.current[i] = o
              }}
              position-y={low}
            >
              <mesh geometry={parts.upper} material={mats.seg(i, mats.roof)} position-y={(H - low) / 2} castShadow receiveShadow />
              <mesh position-y={H - low + 0.17} material={mat(FASCIA)} castShadow>
                <boxGeometry args={[sl + (i === 0 ? 0.15 : 0) + (i === n - 1 ? 0.15 : 0), 0.35, D + 0.3]} />
              </mesh>
              {n === 1 ? (
                <mesh geometry={hip()} material={mats.roof} position-y={H - low + 0.35 + ROOF_H / 2} scale={[sl + 0.3, ROOF_H, D + 0.3]} castShadow />
              ) : (
                <mesh geometry={ridge()} material={mats.roof} position-y={H - low + 0.35} scale={[sl, ROOF_H, D + 0.3]} castShadow />
              )}
            </group>
          </group>
        )
      })}
    </group>
  )
}
