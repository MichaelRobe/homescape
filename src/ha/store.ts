import { create } from 'zustand'
import { DEMO_SNAPSHOT } from '@/demo/snapshot'
import { t } from '@/i18n'
import { createDemoSource, hasDemoExtras, isDemoExtra, onDemoExtras } from './demoSource'
import { servedByHomeAssistant } from './embed'
import { clearSavedTokens, connectEmbedded, connectLive, hasSavedTokens, isAuthCallback } from './liveSource'
import type { Entities, HaRegistry, HaSource, HassEntity } from './types'

export type ConnStatus = 'idle' | 'connecting' | 'connected' | 'error'

export interface ConnSettings {
  mode: 'demo' | 'live'
  hassUrl: string
  /** Long-lived token, kept only when the user chooses "remember in this browser" */
  token: string | null
  /** Custom: the user picked the sample home (or signed out), so a build behind a Home Assistant proxy stays on it */
  chosen?: boolean
}

const SETTINGS_KEY = 'homescape-connection'
/** With the development proxy, Home Assistant is reachable on the same origin. */
export const PROXY_TARGET = __HA_PROXY_TARGET__
/** Served by Home Assistant itself (/local or ingress), Home Assistant is this origin and the default is to connect to it */
/**
 * Custom (fork): a production build made with HA_URL set and served behind a proxy that passes Home Assistant's paths
 * through on the same origin (a homelab name such as http://homescape.lan, for a wall tablet). Home Assistant is this
 * origin, so the app signs in there by itself, like inside Home Assistant, instead of opening the sample home.
 */
const HA_PROXIED = import.meta.env.PROD && Boolean(PROXY_TARGET)
const DEFAULTS: ConnSettings = servedByHomeAssistant() || HA_PROXIED
  ? { mode: 'live', hassUrl: location.origin, token: null }
  : { mode: 'demo', hassUrl: PROXY_TARGET ? location.origin : '', token: null }

function readSettings(): ConnSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY)
    if (raw) return { ...DEFAULTS, ...(JSON.parse(raw) as Partial<ConnSettings>) }
  } catch {
    /* storage unavailable */
  }
  return DEFAULTS
}

function writeSettings(s: ConnSettings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(s))
  } catch {
    /* storage unavailable */
  }
}

interface HaState {
  status: ConnStatus
  error: string | null
  source: HaSource | null
  entities: Entities
  registry: HaRegistry | null
  settings: ConnSettings
  /** Short-lived notice (service error etc.) */
  notice: string | null
  /** Shown inside the Home Assistant frontend, on its connection (ha/embed.ts): no sign-in, no connection settings */
  embedded: boolean

  boot: () => Promise<void>
  /** chosen (custom): the user picked the sample home, see ConnSettings.chosen */
  connectDemo: (chosen?: boolean) => Promise<void>
  connectLive: (hassUrl: string, token?: string | null, remember?: boolean) => Promise<void>
  disconnect: () => Promise<void>
  call: (domain: string, service: string, data: Record<string, unknown>) => Promise<void>
  clearNotice: () => void
  /** Attaches a source (demo, live, or a fake live source for tests) */
  attach: (source: HaSource) => Promise<void>
}

let unsubscribe: (() => void) | null = null

/*
 * Local simulation of the sample home: its objects can be toggled by clicking without linking anything to Home Assistant.
 * While connected to a live Home Assistant, the sample home's entities (us_) do not exist in the real home; while that home
 * is open, a separate demo source (ha/demoSource.ts) keeps them alive. They are merged with the live entities (the sample
 * home's first, so the first alarm and weather are its own), and commands to them never reach the real Home Assistant:
 * they are applied locally. Not needed on the demo connection (the demo source already carries them).
 */
let overlay: { source: HaSource; entities: Entities; off: () => void } | null = null
let mainEntities: Entities = {}

/*
 * Custom (fork): optimistic states. A command shows its expected result at once (ha/actions.ts > predict) instead of
 * waiting for the device's round trip through Home Assistant. The prediction stays until Home Assistant reports what it
 * expects (the predicted state, and attribute values such as brightness within a small margin) and has kept reporting
 * it for SETTLE_MS, the command fails, or PREDICT_MS pass after the last command (a device that never answers falls back
 * to its real state). Reports in between (quick clicks landing one by one: off, on, off) do not show, so rapid clicks do
 * not flicker even when the expected state passes by on the way.
 */
const PREDICT_MS = 4000
const SETTLE_MS = 800
interface Prediction {
  entity: HassEntity
  /** What Home Assistant must report for the prediction to give way */
  expect: { state?: string; attributes: Record<string, unknown> }
  until: number
  /** Since when Home Assistant has reported what is expected */
  matched?: number
}
const predicted = new Map<string, Prediction>()
let predictTimer: ReturnType<typeof setTimeout> | undefined
/** Last attributes of each light while it was on: a light predicted on keeps its brightness and colour */
const lastOn = new Map<string, Record<string, unknown>>()
let applyMerge: () => void = () => {}

/** Brightness of a light the last time it was on (0-255), if known */
export function lastBrightness(id: string) {
  const b = lastOn.get(id)?.brightness
  return typeof b === 'number' ? b : undefined
}

/** Shows the expected state of an entity at once (custom; see above) */
export function predict(e: HassEntity, change: { state?: string; attributes?: Record<string, unknown> }) {
  const base = mainEntities[e.entity_id] ?? overlay?.entities[e.entity_id]
  if (!base) return
  const prev = predicted.get(e.entity_id)
  const from = prev ? prev.entity : base
  const state = change.state ?? from.state
  const prior = state === 'on' && from.state !== 'on' ? lastOn.get(e.entity_id) : undefined
  // Expected attributes: the values asked for (the colour mode a device reports may differ, e.g. xy for rgb)
  const attrs = Object.fromEntries(Object.entries(change.attributes ?? {}).filter(([k, v]) => v !== undefined && k !== 'color_mode'))
  predicted.set(e.entity_id, {
    entity: { ...from, state, attributes: { ...from.attributes, ...prior, ...change.attributes } },
    // A new state replaces the attributes expected before (they belonged to the old state)
    expect: { state, attributes: change.state && change.state !== prev?.expect.state ? attrs : { ...prev?.expect.attributes, ...attrs } },
    until: Date.now() + PREDICT_MS,
  })
  applyMerge()
}

/** Drops the predictions of these entities (the command failed) */
function unpredict(ids: string[]) {
  let any = false
  for (const id of ids) any = predicted.delete(id) || any
  if (any) applyMerge()
}

/** How far a reported number may be from the one asked for (devices round brightness, colour and kelvin) */
const margin = (k: string, v: number) => (k === 'brightness' ? 4 : k === 'color_temp_kelvin' ? v * 0.03 : k === 'rgb_color' ? 10 : 0.01)
const near = (k: string, r: unknown, v: unknown): boolean => {
  if (typeof v === 'number' && typeof r === 'number') return Math.abs(r - v) <= margin(k, v)
  if (Array.isArray(v) && Array.isArray(r)) return v.length === r.length && v.every((x, i) => near(k, r[i], x))
  return JSON.stringify(r) === JSON.stringify(v)
}

/** Does the reported entity match what the prediction expects? */
function confirms(real: HassEntity, expect: Prediction['expect']) {
  if (expect.state != null && real.state !== expect.state) return false
  return Object.entries(expect.attributes).every(([k, v]) => near(k, real.attributes[k], v))
}

/** Base entities with the live predictions laid over them; expired or confirmed predictions are dropped */
function withPredictions(base: Entities): Entities {
  if (!predicted.size) return base
  const now = Date.now()
  let out: Entities | null = null
  let next = Infinity
  for (const [id, p] of predicted) {
    const real = base[id]
    // An off light reports no brightness: a prediction of off only waits for the state
    const expect = p.expect.state === 'off' ? { state: 'off', attributes: {} } : p.expect
    if (!real || now >= p.until) {
      predicted.delete(id)
      continue
    }
    if (!confirms(real, expect)) p.matched = undefined
    else {
      p.matched ??= now
      if (now - p.matched >= SETTLE_MS) {
        predicted.delete(id)
        continue
      }
    }
    out ??= { ...base }
    out[id] = p.entity
    next = Math.min(next, p.until, p.matched != null ? p.matched + SETTLE_MS : Infinity)
  }
  clearTimeout(predictTimer)
  if (next < Infinity) predictTimer = setTimeout(() => applyMerge(), next - now + 5)
  return out ?? base
}

function rememberOn(entities: Entities) {
  for (const id in entities) {
    const e = entities[id]
    if (e.state === 'on' && id.startsWith('light.')) lastOn.set(id, e.attributes)
  }
}

/** Is it a locally simulated entity of the sample home (demo or live connection)? In view mode a click toggles it directly */
export function isSimulated(entityId: string) {
  return isDemoExtra(entityId) && (useHa.getState().source?.kind === 'demo' || Boolean(overlay?.entities[entityId]))
}

function errorText(err: unknown) {
  if (err === 1) return t('Could not connect (the Home Assistant address is unreachable).')
  if (err === 2) return t('Authentication failed. Sign in again or check the token.')
  if (err === 3) return t('Connection lost.')
  if (err === 4) return t('The Home Assistant address is required.')
  if (err instanceof Error) return err.message
  return t('Unknown error.')
}

export const useHa = create<HaState>()((set, get) => {
  const merge = () => set({ entities: withPredictions(overlay ? { ...overlay.entities, ...mainEntities } : mainEntities) })
  applyMerge = merge
  /** On a live source, sets up the local simulation layer while the sample home is open, otherwise removes it */
  const syncOverlay = () => {
    const need = get().source?.kind === 'live' && hasDemoExtras()
    if (need && !overlay) {
      const source = createDemoSource({ areas: [], entities: [] })
      overlay = { source, entities: {}, off: () => {} }
      const o = overlay
      o.off = source.subscribe((e) => {
        o.entities = e
        merge()
      })
    } else if (!need && overlay) {
      overlay.off()
      overlay.source.close()
      overlay = null
      merge()
    }
  }
  onDemoExtras(syncOverlay)
  const attach = async (source: HaSource) => {
    unsubscribe?.()
    get().source?.close()
    mainEntities = {}
    set({ source, status: 'connected', error: null, entities: {} })
    predicted.clear()
    unsubscribe = source.subscribe((entities) => {
      mainEntities = entities
      rememberOn(entities)
      merge()
    })
    syncOverlay()
    try {
      set({ registry: await source.registry() })
    } catch {
      // Non-admin users may not be able to read the registry; the plan still works.
      set({ registry: null, notice: t('Could not read the area list; you can match rooms by hand.') })
    }
  }

  return {
    status: 'idle',
    error: null,
    source: null,
    entities: {},
    registry: null,
    settings: readSettings(),
    notice: null,
    embedded: false,

    boot: async () => {
      // Inside Home Assistant: the frontend's own connection (falls back to the usual ways if it fails)
      try {
        set({ status: 'connecting', error: null })
        const host = await connectEmbedded()
        if (host) {
          set({ embedded: true })
          return await attach(host)
        }
      } catch {
        set({ embedded: false })
      }
      const s = get().settings
      if (isAuthCallback()) return get().connectLive(s.hassUrl || location.origin)
      if (s.mode === 'live' && s.hassUrl && (s.token || hasSavedTokens())) return get().connectLive(s.hassUrl, s.token)
      // Opened from Home Assistant's own address: sign in through Home Assistant there
      if (servedByHomeAssistant() && s.mode === 'live') return get().connectLive(s.hassUrl || location.origin)
      if (HA_PROXIED && !s.chosen) return get().connectLive(location.origin)
      return get().connectDemo()
    },

    connectDemo: async (chosen = false) => {
      await attach(createDemoSource(DEMO_SNAPSHOT))
      const settings = { ...get().settings, mode: 'demo' as const, chosen: chosen || get().settings.chosen }
      writeSettings(settings)
      set({ settings })
    },

    connectLive: async (hassUrl, token, remember = false) => {
      set({ status: 'connecting', error: null })
      const settings: ConnSettings = { mode: 'live', hassUrl, token: token && remember ? token : null }
      writeSettings(settings)
      set({ settings })
      try {
        await attach(await connectLive({ hassUrl, token: token ?? undefined }))
      } catch (err) {
        set({ status: 'error', error: errorText(err) })
      }
    },

    disconnect: async () => {
      clearSavedTokens()
      const settings = { ...get().settings, mode: 'demo' as const, token: null, chosen: true }
      writeSettings(settings)
      set({ settings })
      await get().connectDemo()
    },

    call: async (domain, service, data) => {
      // The sample home's entities are local (never sent to the real Home Assistant)
      const ids = Array.isArray(data.entity_id) ? (data.entity_id as string[]) : typeof data.entity_id === 'string' ? [data.entity_id] : []
      const source = overlay && ids.length && ids.every((id) => overlay!.entities[id]) ? overlay.source : get().source
      if (!source) return
      try {
        await source.callService(domain, service, data)
      } catch (err) {
        unpredict(ids)
        set({ notice: t('Could not send the command: {error}', { error: errorText(err) }) })
      }
    },

    clearNotice: () => set({ notice: null }),
    attach,
  }
})
