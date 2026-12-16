import { useEffect } from 'react'
import { create } from 'zustand'
import { useHa } from './store'
import type { HassEntity, HaSource } from './types'

/*
 * Room cleaning (custom): Home Assistant 2026.x cleans rooms through its own `vacuum.clean_area` action, which takes HA
 * area ids. The user maps the vacuum's rooms (segments) to areas once in Home Assistant (the vacuum's entity settings,
 * "Map vacuum segments to areas"); the mapping lives in the vacuum's entity registry options. Plan rooms reach a vacuum
 * through their `Room.areaId`. Works for any vacuum integration that supports it, not only one brand.
 */

/** VacuumEntityFeature.CLEAN_AREA */
export const CLEAN_AREA = 16384

/** Whether the entity is a vacuum that can clean chosen areas */
export const canCleanAreas = (e?: HassEntity) => Boolean(e && e.entity_id.startsWith('vacuum.') && Number(e.attributes.supported_features ?? 0) & CLEAN_AREA)

interface AreasState {
  source: HaSource | null
  at: number
  /** Vacuum entity id: the HA areas it has rooms mapped to */
  areas: Record<string, string[]>
}

const useAreas = create<AreasState>(() => ({ source: null, at: 0, areas: {} }))
const STALE_MS = 15_000
let loading = false

/** Reads the mapping again (at most every 15 s unless forced), so a mapping changed in Home Assistant shows up without a reload */
export async function loadVacuumAreas(force = false) {
  const { source, entities } = useHa.getState()
  if (!source?.vacuumAreas || loading) return
  const s = useAreas.getState()
  if (!force && s.source === source && Date.now() - s.at < STALE_MS) return
  const ids = Object.values(entities).filter(canCleanAreas).map((e) => e.entity_id)
  if (!ids.length) return
  loading = true
  try {
    const areas = await source.vacuumAreas(ids)
    if (useHa.getState().source === source) useAreas.setState({ source, at: Date.now(), areas })
  } catch {
    /* no access to the registry (non-admin users): room cleaning stays hidden */
  } finally {
    loading = false
  }
}

/** The areas each vacuum can clean, loaded when a card that needs them opens; undefined until known */
export function useVacuumAreas(): Record<string, string[]> | undefined {
  const source = useHa((s) => s.source)
  const any = useHa((s) => Object.values(s.entities).some(canCleanAreas))
  useEffect(() => {
    if (any) void loadVacuumAreas()
  }, [source, any])
  return useAreas((s) => (s.source === source && source ? s.areas : undefined))
}
