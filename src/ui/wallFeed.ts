import { useEffect, useMemo, useState } from 'react'
import { deviceClass, domainOf, friendlyName, isUnavailable, num } from '@/ha/derive'
import { useHa } from '@/ha/store'
import type { HassEntity, HaRegistry } from '@/ha/types'
import { t, tn } from '@/i18n'
import { bindingsOf } from '@/model/bindings'
import { ownsItem } from '@/model/geometry'
import { activeLevel, useLayout } from '@/model/layoutStore'
import type { Item, Level, Room } from '@/model/types'
import { itemName } from './Bindings'

/*
 * Custom (fork): what the wall tablet's floating panel (ui/WallLayout.tsx > WallRail) shows up front.
 * "Attention": things that need someone (a vacuum error, a leak or smoke sensor, a door left open, a low battery,
 * plan devices that dropped off). "Now": things running for a while that you may want to stop (media playing, a
 * vacuum or mower at work, heating or cooling, a timer, a backup). Things that are simply left on (lights, plugs,
 * fans, a tree) are not "now": the rooms show them. Works from Home Assistant states alone, so it suits any home; the plan only names things and
 * places them in rooms.
 */

export type FeedKind = 'vacuum' | 'media' | 'climate' | 'mower' | 'timer' | 'backup'
export type AlertKind = 'vacuum' | 'safety' | 'alarm' | 'opening' | 'battery' | 'offline'

export interface NowEntry {
  key: string
  kind: FeedKind
  entity: HassEntity
  title: string
  detail: string
  /** Plan room it is in, when known */
  roomId?: string
}

export interface AlertEntry {
  key: string
  kind: AlertKind
  tone: 'danger' | 'warning' | 'quiet'
  title: string
  detail: string
  entity?: HassEntity
  roomId?: string
}

/** How long a door or window stays open before it asks for attention, and paused media stays up (ms) */
export const OPEN_ALERT_MS = 5 * 60_000
export const PAUSED_KEEP_MS = 10 * 60_000
/** Below this a battery asks to be changed (%) */
export const LOW_BATTERY = 20
/** At most this many running things are shown */
export const NOW_MAX = 4

const since = (e: HassEntity, now: number) => (e.last_changed ? now - new Date(e.last_changed).getTime() : 0)
const minutes = (ms: number) => tn(Math.max(1, Math.round(ms / 60_000)), '{count} min', '{count} min')
const lc = (s: string) => s.trim().toLowerCase()

/** The plan room an entity belongs to: the room of an item it is bound to, else the room linked to its HA area */
function roomOf(id: string, level: Level, registry: HaRegistry | null): string | undefined {
  const item = level.items.find((it) => bindingsOf(it).includes(id))
  if (item) {
    const room = level.rooms.find((r) => ownsItem(r, item, level.rooms))
    if (room) return room.id
  }
  const area = registry?.entityArea[id]
  return area ? level.rooms.find((r) => r.areaId === area)?.id : undefined
}

/**
 * The plan room for a vacuum's own room name ("Master Bedroom", "Hallway"): the same name, the room linked to the HA
 * area of that name, or a name that contains the other ("Bedroom", "Hall")
 */
function roomByName(name: string, rooms: Room[], registry: HaRegistry | null): Room | undefined {
  const n = lc(name)
  const exact = rooms.find((r) => lc(r.name) === n)
  if (exact) return exact
  const area = registry?.areas.find((a) => lc(a.name) === n)
  const byArea = area && rooms.find((r) => r.areaId === area.area_id)
  if (byArea) return byArea
  return rooms.find((r) => r.name.length > 2 && (n.includes(lc(r.name)) || lc(r.name).includes(n)))
}

/** Where a vacuum is cleaning: Dreame and others report a segment id and their room list; some a room name */
export function vacuumRoom(e: HassEntity): string | null {
  const a = e.attributes
  const seg = a.current_segment
  if (seg != null && a.rooms && typeof a.rooms === 'object') {
    for (const list of Object.values(a.rooms as Record<string, unknown>)) {
      if (!Array.isArray(list)) continue
      const hit = list.find((r) => r && typeof r === 'object' && (r as { id?: unknown }).id === seg) as { name?: unknown } | undefined
      if (hit && typeof hit.name === 'string') return hit.name
    }
  }
  return typeof a.current_room === 'string' && a.current_room ? a.current_room : null
}

/** Whether a vacuum reports a fault */
export function vacuumFault(e: HassEntity): string | null {
  if (isUnavailable(e)) return null
  const err = e.attributes.error
  const text = typeof err === 'string' && !['', 'no error', 'no_error', 'none', 'ok'].includes(lc(err)) ? err : null
  if (e.state === 'error' || e.attributes.has_error === true || text) return text ?? t('Needs help')
  return null
}

const battery = (e: HassEntity) => num(e.attributes.battery_level ?? e.attributes.battery)

/** Name of a plan item bound to the entity, else the entity's own name */
function nameOf(e: HassEntity, items: Item[]) {
  const item = items.find((it) => it.entityId === e.entity_id) ?? items.find((it) => bindingsOf(it).includes(e.entity_id))
  return item ? itemName(item, e) : friendlyName(e)
}

function mediaDetail(e: HassEntity) {
  const a = e.attributes
  const what = [a.media_title, a.media_artist].filter((x) => typeof x === 'string' && x).join(' · ') || (typeof a.app_name === 'string' ? a.app_name : '')
  const state = e.state === 'paused' ? t('Paused') : t('Playing')
  return what ? `${what} · ${state.toLowerCase()}` : state
}

/**
 * Media playing (or paused a moment ago), one card per device: the same TV can appear as a Cast, a Music Assistant and
 * a remote entity. Groups give way to a member that plays on its own.
 */
function mediaNow(all: HassEntity[], registry: HaRegistry | null, bound: Set<string>, now: number) {
  const live = all.filter((e) => domainOf(e.entity_id) === 'media_player' && (e.state === 'playing' || (e.state === 'paused' && since(e, now) < PAUSED_KEEP_MS)))
  const members = (e: HassEntity) => {
    const m = e.attributes.group_members ?? e.attributes.entity_id
    return Array.isArray(m) ? (m as string[]).filter((id) => id !== e.entity_id) : []
  }
  const liveIds = new Set(live.map((e) => e.entity_id))
  const solo = live.filter((e) => !members(e).some((id) => liveIds.has(id)))
  const keyOf = (e: HassEntity) => registry?.entityDevice?.[e.entity_id] ?? lc(friendlyName(e))
  const best = new Map<string, HassEntity>()
  const score = (e: HassEntity) => (bound.has(e.entity_id) ? 4 : 0) + (e.state === 'playing' ? 2 : 0) + (e.attributes.media_title ? 1 : 0)
  for (const e of solo) {
    const k = keyOf(e)
    const cur = best.get(k)
    if (!cur || score(e) > score(cur)) best.set(k, e)
  }
  return [...best.values()]
}

export function buildFeed(entities: Record<string, HassEntity>, registry: HaRegistry | null, level: Level | null, items: Item[], now = Date.now()) {
  const all = Object.values(entities)
  const bound = new Set(items.flatMap(bindingsOf))
  const room = (id: string) => (level ? roomOf(id, level, registry) : undefined)
  const rooms = level?.rooms ?? []
  const alerts: AlertEntry[] = []
  const running: NowEntry[] = []

  // Vacuums: a fault asks for help; cleaning, returning or paused is "now"
  for (const v of all.filter((e) => domainOf(e.entity_id) === 'vacuum')) {
    const where = vacuumRoom(v)
    const planRoom = where ? roomByName(where, rooms, registry) : undefined
    const place = planRoom?.name ?? where
    const fault = vacuumFault(v)
    if (fault) {
      alerts.push({ key: v.entity_id, kind: 'vacuum', tone: 'danger', title: t('{name} needs help', { name: nameOf(v, items) }), detail: [place, fault].filter(Boolean).join(' · '), entity: v, roomId: planRoom?.id })
      continue
    }
    if (!['cleaning', 'returning', 'paused'].includes(v.state)) continue
    const mins = num(v.attributes.cleaning_time)
    const pct = battery(v)
    const state = v.state === 'returning' ? t('Going home') : v.state === 'paused' ? t('Paused') : null
    running.push({
      key: v.entity_id,
      kind: 'vacuum',
      entity: v,
      title: nameOf(v, items),
      detail: [state ?? place, mins ? minutes(mins * 60_000) : null, pct != null ? `${Math.round(pct)}%` : null].filter(Boolean).join(' · '),
      roomId: planRoom?.id,
    })
  }

  // Safety sensors and a triggered alarm
  for (const e of all) {
    const d = domainOf(e.entity_id)
    if (d === 'binary_sensor' && e.state === 'on' && ['smoke', 'gas', 'carbon_monoxide', 'moisture', 'safety'].includes(deviceClass(e)))
      alerts.push({ key: e.entity_id, kind: 'safety', tone: 'danger', title: nameOf(e, items), detail: deviceClass(e) === 'moisture' ? t('Water detected') : t('Alarm'), entity: e, roomId: room(e.entity_id) })
    if (d === 'alarm_control_panel' && e.state === 'triggered') alerts.push({ key: e.entity_id, kind: 'alarm', tone: 'danger', title: t('Alarm triggered'), detail: nameOf(e, items), entity: e })
  }

  // Doors, windows and garage doors left open
  for (const e of all) {
    const d = domainOf(e.entity_id)
    const open =
      (d === 'binary_sensor' && e.state === 'on' && ['door', 'window', 'opening', 'garage_door'].includes(deviceClass(e))) ||
      (d === 'cover' && e.state === 'open' && ['door', 'garage', 'gate'].includes(deviceClass(e)))
    if (!open) continue
    const ms = since(e, now)
    if (ms < OPEN_ALERT_MS) continue
    alerts.push({ key: e.entity_id, kind: 'opening', tone: 'warning', title: t('{name} open', { name: nameOf(e, items) }), detail: minutes(ms), entity: e, roomId: room(e.entity_id) })
  }

  // Low batteries, not of things that charge themselves (phones, vacuums, mowers)
  const selfCharging = new Set<string>()
  if (registry?.entityDevice)
    for (const [id, dev] of Object.entries(registry.entityDevice)) if (['device_tracker', 'vacuum', 'lawn_mower'].includes(domainOf(id))) selfCharging.add(dev)
  for (const e of all) {
    if (registry?.entityDevice?.[e.entity_id] && selfCharging.has(registry.entityDevice[e.entity_id])) continue
    if (domainOf(e.entity_id) !== 'sensor' || deviceClass(e) !== 'battery') continue
    const pct = num(e.state)
    if (pct == null || pct >= LOW_BATTERY) continue
    const name = friendlyName(e).replace(/\s*battery( level)?$/i, '')
    const where = rooms.find((r) => r.id === room(e.entity_id))?.name
    alerts.push({ key: e.entity_id, kind: 'battery', tone: 'warning', title: name, detail: [where, t('Battery {pct}%', { pct: Math.round(pct) })].filter(Boolean).join(' · '), entity: e, roomId: room(e.entity_id) })
  }

  // Plan devices that dropped off: one quiet line
  const offline = items.filter((it) => it.entityId && entities[it.entityId] && isUnavailable(entities[it.entityId]))
  if (offline.length)
    alerts.push({
      key: 'offline',
      kind: 'offline',
      tone: 'quiet',
      title: tn(offline.length, '{count} device offline', '{count} devices offline'),
      detail: offline.map((it) => itemName(it, entities[it.entityId!])).join(', '),
    })

  // Running now
  for (const e of mediaNow(all, registry, bound, now)) running.push({ key: e.entity_id, kind: 'media', entity: e, title: nameOf(e, items), detail: mediaDetail(e), roomId: room(e.entity_id) })
  for (const e of all) {
    const d = domainOf(e.entity_id)
    const action = String(e.attributes.hvac_action ?? '')
    if ((d === 'climate' || d === 'water_heater') && ['heating', 'cooling', 'drying'].includes(action)) {
      const target = num(e.attributes.temperature)
      const verb = action === 'heating' ? t('Heating') : action === 'cooling' ? t('Cooling') : t('Drying')
      running.push({ key: e.entity_id, kind: 'climate', entity: e, title: nameOf(e, items), detail: target != null ? t('{action} to {temp}°', { action: verb, temp: target }) : verb, roomId: room(e.entity_id) })
    }
    if (d === 'lawn_mower' && ['mowing', 'returning'].includes(e.state))
      running.push({ key: e.entity_id, kind: 'mower', entity: e, title: nameOf(e, items), detail: e.state === 'mowing' ? t('Mowing') : t('Going home'), roomId: room(e.entity_id) })
    if (d === 'timer' && e.state === 'active') {
      const end = typeof e.attributes.finishes_at === 'string' ? new Date(e.attributes.finishes_at) : null
      const at = end && !Number.isNaN(end.getTime()) ? new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' }).format(end) : null
      running.push({ key: e.entity_id, kind: 'timer', entity: e, title: friendlyName(e), detail: at ? t('Until {time}', { time: at }) : t('Running') })
    }
    if (e.entity_id === 'sensor.backup_backup_manager_state' && !['idle', 'unknown', 'unavailable'].includes(e.state))
      running.push({ key: e.entity_id, kind: 'backup', entity: e, title: t('Home Assistant backup'), detail: t('In progress') })
  }

  const order: Record<string, number> = { danger: 0, warning: 1, quiet: 2 }
  alerts.sort((a, b) => order[a.tone] - order[b.tone])
  return { alerts, now: running.slice(0, NOW_MAX) }
}

/** The feed for the active floor, refreshed with the states and every 30 s (open for 5 min, paused for 10 min) */
export function useWallFeed() {
  const entities = useHa((s) => s.entities)
  const registry = useHa((s) => s.registry)
  const level = useLayout((s) => activeLevel(s))
  const layout = useLayout((s) => s.layout)
  const items = useMemo(() => layout?.levels.flatMap((l) => l.items) ?? [], [layout])
  const [tick, setTick] = useState(0)
  useEffect(() => {
    const timer = window.setInterval(() => setTick((n) => n + 1), 30_000)
    return () => window.clearInterval(timer)
  }, [])
  // oxlint-disable-next-line exhaustive-deps -- tick re-reads the clock
  return useMemo(() => buildFeed(entities, registry, level ?? null, items), [entities, registry, level, items, tick])
}

/**
 * Custom (fork): rooms worth a tile on the wall layout (side panel and dock): a bound item in them (main or extra entity), a
 * light, or a temperature or humidity reading. A room with no smart devices (a bathroom with nothing bound) stays out.
 */
export function deviceRooms(level: Level | null | undefined, stats: Record<string, { lights: number; temp: number | null; humidity: number | null }>) {
  const out = new Set<string>()
  if (!level) return out
  for (const r of level.rooms) {
    const s = stats[r.id]
    if (s && (s.lights > 0 || s.temp != null || s.humidity != null)) out.add(r.id)
  }
  for (const it of level.items) {
    if (!bindingsOf(it).length) continue
    const room = level.rooms.find((r) => ownsItem(r, it, level.rooms))
    if (room) out.add(room.id)
  }
  return out
}
