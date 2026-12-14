import { useRef } from 'react'
import { useLayout } from '@/model/layoutStore'
import type { Layout } from '@/model/types'
import { useHa } from './store'
import type { Entities } from './types'

/*
 * Custom (fork): entities for the 3D scene, without the churn of plain sensors. A live Home Assistant reports sensor
 * readings (power, temperature, signal...) about once a second, and every report made a new entities object: the room
 * lights were recomputed, every floor's items re-checked and a frame drawn, for values the scene never shows. This hook
 * keeps the previous object while the only changes are `sensor.*` entities that no item in the plan binds (main or extra);
 * any other change, or a change to a bound sensor, passes through at once. Card and label views that show readings keep
 * using useHa directly.
 */

let boundFor: Layout | null | undefined
let bound = new Set<string>()

/** Entities bound to any item on any floor of the plan (cached per plan object) */
function boundIds(layout: Layout | null) {
  if (layout === boundFor) return bound
  boundFor = layout
  bound = new Set()
  for (const l of layout?.levels ?? []) {
    for (const it of l.items) {
      if (it.entityId) bound.add(it.entityId)
      for (const x of it.extras ?? []) bound.add(x)
    }
  }
  return bound
}

/** Do a and b differ only in sensors the plan does not bind? */
function quiet(a: Entities, b: Entities, ids: Set<string>) {
  for (const id in b) {
    if (a[id] !== b[id] && (!id.startsWith('sensor.') || ids.has(id))) return false
  }
  for (const id in a) if (!(id in b)) return false
  return true
}

export function useSceneEntities(): Entities {
  const layout = useLayout((s) => s.layout)
  const ids = boundIds(layout)
  const last = useRef<{ entities: Entities; ids: Set<string> } | null>(null)
  return useHa((s) => {
    const prev = last.current
    if (prev && prev.ids === ids && (prev.entities === s.entities || quiet(prev.entities, s.entities, ids))) return prev.entities
    last.current = { entities: s.entities, ids }
    return s.entities
  })
}
