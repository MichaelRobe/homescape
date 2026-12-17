import { useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { markShadows } from '../frame'

/*
 * Custom (fork): static part merging. Kit models are built from many small primitives (a radiator 13 meshes, a computer 45,
 * a plant 37), and each mesh is a draw call in the color pass and another in the shadow pass. <Static> renders its children
 * as usual, then merges their meshes into one mesh per material (and shadow setting) beside them. The originals stay in the
 * scene graph for React, taken off every layer (layers, not `visible`, so React keeps owning `visible`): they are not drawn,
 * cast no shadow and catch no ray (the raycaster tests layers); the merged meshes take their place for drawing, raycasts,
 * the selection outline (Selection > solidMeshes skips `staticOrig`) and the quick pill's box. After every render of
 * <Static> the parts are compared by a signature (geometry, material, shadow flags, visibility, transform) and merged again
 * only when it changed.
 *
 * Rules: only parts that never move on their own go inside (no refs animated in useFrame: door leaves, spinning fans, screen
 * shaders stay outside, or get their own <Static> inside the moving group: a nested <Static> and anything marked
 * userData.staticOut are skipped by the outer one). Animated parents are fine: the merged meshes sit beside the originals,
 * in the same parent. Transparent parts, parts with a custom raycast (glows, light pools), multi-material, instanced and
 * skinned meshes are left as they are.
 */

type Part = { m: THREE.Mesh; mat: THREE.Material; matrix: THREE.Matrix4 }

function mergeable(m: THREE.Mesh) {
  if (!m.isMesh || (m as THREE.InstancedMesh).isInstancedMesh || (m as THREE.SkinnedMesh).isSkinnedMesh) return false
  if (Array.isArray(m.material) || !m.material || m.material.transparent || m.raycast !== THREE.Mesh.prototype.raycast) return false
  if (m.userData.selectionAid || m.userData.staticOut || m.userData.staticMerged) return false
  return Boolean(m.geometry.getAttribute('position') && m.geometry.getAttribute('normal'))
}

/** Walks the subtree below root, skipping nested <Static> groups and anything marked userData.staticOut */
function walk(root: THREE.Object3D, fn: (o: THREE.Object3D) => void) {
  for (const c of root.children) {
    if (c.userData.staticRoot || c.userData.staticOut) continue
    fn(c)
    walk(c, fn)
  }
}

/** Visible relative to the Static root (the originals' own `visible`, as React set it) */
function shown(o: THREE.Object3D, root: THREE.Object3D) {
  for (let q: THREE.Object3D | null = o; q && q !== root; q = q.parent) if (!q.visible) return false
  return true
}

const inv = new THREE.Matrix4()

/** The part's geometry in root space: non-indexed, position, normal (and uv), triangles flipped back under a mirror */
function placed(p: Part, keepUv: boolean) {
  const src = p.m.geometry
  const g = src.index ? src.toNonIndexed() : src.clone()
  for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal' && !(keepUv && name === 'uv')) g.deleteAttribute(name)
  g.morphAttributes = {}
  g.clearGroups()
  g.applyMatrix4(p.matrix)
  if (p.matrix.determinant() < 0) {
    for (const a of Object.values(g.attributes) as THREE.BufferAttribute[]) {
      const s = a.itemSize
      const arr = a.array
      for (let t = 0; t + 3 * s <= arr.length; t += 3 * s) {
        for (let k = 0; k < s; k++) {
          const tmp = arr[t + s + k]
          arr[t + s + k] = arr[t + 2 * s + k]
          arr[t + 2 * s + k] = tmp
        }
      }
    }
  }
  return g
}

function clear(o: THREE.Object3D) {
  for (const c of [...o.children]) {
    o.remove(c)
    ;(c as THREE.Mesh).geometry?.dispose()
  }
}

export function Static({ children }: { children: ReactNode }) {
  const root = useRef<THREE.Group>(null)
  const out = useRef<THREE.Group>(null)
  const sig = useRef('')
  const invalidate = useThree((s) => s.invalidate)

  useLayoutEffect(() => {
    const r = root.current
    const o = out.current
    if (!r || !o) return
    // Marks for an outer <Static> (its effect runs after this one: children first)
    r.userData.staticRoot = true
    o.userData.staticRoot = true
    r.updateWorldMatrix(true, true)
    inv.copy(r.matrixWorld).invert()
    const parts: Part[] = []
    let s = ''
    walk(r, (x) => {
      const m = x as THREE.Mesh
      if (!m.isMesh) return
      if (mergeable(m)) {
        if (!m.userData.staticOrig) {
          m.userData.staticOrig = true
          m.userData.staticMask = m.layers.mask
        }
        m.layers.disableAll()
        if (!shown(m, r)) return
        const mat = m.material as THREE.Material
        const matrix = new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld)
        parts.push({ m, mat, matrix })
        s += `${m.geometry.uuid}/${mat.uuid}/${m.castShadow ? 1 : 0}${m.receiveShadow ? 1 : 0}/${matrix.elements.map((e) => e.toFixed(4)).join(',')};`
      } else if (m.userData.staticOrig) {
        // No longer mergeable (made transparent, e.g. the placing ghost's materials): drawn on its own again
        m.layers.mask = m.userData.staticMask
        delete m.userData.staticOrig
      }
    })
    if (s === sig.current) return
    sig.current = s
    clear(o)
    const groups = new Map<string, Part[]>()
    for (const p of parts) {
      const key = `${p.mat.uuid}/${p.m.castShadow}/${p.m.receiveShadow}`
      const list = groups.get(key)
      if (list) list.push(p)
      else groups.set(key, [p])
    }
    for (const list of groups.values()) {
      const keepUv = list.every((p) => p.m.geometry.getAttribute('uv'))
      const geos = list.map((p) => placed(p, keepUv))
      const geo = mergeGeometries(geos, false)
      for (const g of geos) g.dispose()
      if (!geo) continue
      geo.computeBoundingBox()
      geo.computeBoundingSphere()
      const mesh = new THREE.Mesh(geo, list[0].mat)
      mesh.castShadow = list[0].m.castShadow
      mesh.receiveShadow = list[0].m.receiveShadow
      mesh.userData.staticMerged = true
      o.add(mesh)
    }
    markShadows(1)
    invalidate()
  })

  // On unmount (and React's development double mount) the merged meshes go, and the next run must merge again
  useEffect(() => {
    const o = out.current
    return () => {
      if (o) clear(o)
      sig.current = ''
    }
  }, [])

  return (
    <>
      <group ref={root}>{children}</group>
      <group ref={out} />
    </>
  )
}
