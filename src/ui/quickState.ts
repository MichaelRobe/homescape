import { create } from 'zustand'
import { canToggle } from '@/ha/actions'
import type { HassEntity } from '@/ha/types'
import { useLayout } from '@/model/layoutStore'
import type { Item } from '@/model/types'
import { panelSpace, WIDE_PX } from './panelState'

/*
 * State of the quick on/off pill: hovering an item shows a button that toggles it; on touch screens one tap does it.
 * There is a single pill (ui/QuickPill.tsx, mounted once in App); which item it belongs to lives here, and
 * scene/QuickAnchor.tsx writes its screen position every frame (no React redraw). This file has no three import (the
 * main UI bundle must not pull in three).
 *
 * Mouse: the pill appears after a short pause on an item (so it does not flash on every item the cursor passes). It sits
 * centered above the item, not at the cursor, so it never shifts with where the cursor entered. Custom (fork): when the
 * cursor leaves the item it stays open while the cursor is in the corridor between the item and the pill (the union of
 * their screen boxes), however long the way takes; items crossed on the way only take the pill over after a longer rest
 * (DWELL_MS), and a pet crossed on the way does not close it. Outside the corridor it closes after LEAVE_MS. A pill opened
 * by touch (pinned) disappears when its time runs out or on a tap outside it and its item.
 */

/** Delays (ms): first show, switching items while the pill is open, switching to an item inside the corridor toward the
 * pill, hiding after the cursor left the item and the corridor */
const SHOW_MS = 90
const SWITCH_MS = 140
const DWELL_MS = 450
const LEAVE_MS = 220
/** Margin around the corridor (px) */
const CORRIDOR_PAD = 14
/** A pill opened by touch stays this long (renewed by each touch on the pill) */
const PIN_MS = 5000

interface QuickState {
  /** Item whose pill is shown */
  id: string | null
  /** Opened by touch (or by a click in the sample home): disappears when the time runs out, not when the cursor leaves */
  pinned: boolean
  show: (id: string, pinned?: boolean) => void
  /** The cursor left the item or the pill: hide after a short wait */
  leave: () => void
  /** The cursor (or finger) is on the pill: cancel hiding, renew the time of a pinned pill */
  keep: () => void
  /** The cursor moved to something else (a pet): it is not heading for the pill, so it hides at once (a pinned pill stays) */
  dismiss: () => void
  hide: () => void
}

let showTimer: ReturnType<typeof setTimeout> | undefined
let leaveTimer: ReturnType<typeof setTimeout> | undefined
/** The cursor just left the item with the pill (it may be heading for the pill) */
let leaving = false

type Rect = { left: number; right: number; top: number; bottom: number }
/** Screen boxes of the pill's item and of the pill, written by placePill */
let itemRect: Rect | null = null
let pillRect: Rect | null = null
/** Last mouse position (window, capture phase) */
const cursor = { x: -1, y: -1 }

/** Is the cursor between the item and the pill (the union of their boxes, with a margin)? */
function inCorridor() {
  if (!itemRect || !pillRect) return false
  const l = Math.min(itemRect.left, pillRect.left) - CORRIDOR_PAD
  const r = Math.max(itemRect.right, pillRect.right) + CORRIDOR_PAD
  const t = Math.min(itemRect.top, pillRect.top) - CORRIDOR_PAD
  const b = Math.max(itemRect.bottom, pillRect.bottom) + CORRIDOR_PAD
  return cursor.x >= l && cursor.x <= r && cursor.y >= t && cursor.y <= b
}

/**
 * Item last pressed in the scene (ItemNode, view mode): a tap on the pinned pill's own item toggles it again instead of
 * closing and reopening the pill
 */
export const quickPress = { id: null as string | null }

export const useQuick = create<QuickState>((set, get) => {
  const clear = () => {
    clearTimeout(showTimer)
    clearTimeout(leaveTimer)
    leaveTimer = undefined
  }
  const hideLater = () => {
    if (leaveTimer) return
    leaveTimer = setTimeout(() => {
      leaveTimer = undefined
      leaving = false
      set({ id: null })
    }, LEAVE_MS)
  }
  // While the cursor heads for the pill: inside the corridor the pill waits, outside it closes after LEAVE_MS
  if (typeof window !== 'undefined') {
    window.addEventListener(
      'pointermove',
      (e) => {
        if (e.pointerType !== 'mouse') return
        cursor.x = e.clientX
        cursor.y = e.clientY
        const s = get()
        if (!leaving || s.pinned || !s.id) return
        if (inCorridor()) {
          clearTimeout(leaveTimer)
          leaveTimer = undefined
        } else hideLater()
      },
      { capture: true, passive: true },
    )
  }
  const pinTimer = () => {
    clearTimeout(leaveTimer)
    leaveTimer = setTimeout(() => {
      leaveTimer = undefined
      set({ id: null, pinned: false })
    }, PIN_MS)
  }
  return {
    id: null,
    pinned: false,
    show: (id, pinned = false) => {
      if (pinned) {
        clear()
        leaving = false
        set({ id, pinned: true })
        pinTimer()
        return
      }
      const cur = get()
      if (cur.pinned) return
      clearTimeout(showTimer)
      if (cur.id === id) {
        clearTimeout(leaveTimer)
        leaveTimer = undefined
        leaving = false
        return
      }
      // Crossing another item on the way to the pill: the pill stays unless the cursor rests there
      const toward = Boolean(cur.id) && leaving && inCorridor()
      if (!toward) {
        clearTimeout(leaveTimer)
        leaveTimer = undefined
      }
      const delay = !cur.id ? SHOW_MS : toward ? DWELL_MS : SWITCH_MS
      showTimer = setTimeout(() => {
        clearTimeout(leaveTimer)
        leaveTimer = undefined
        leaving = false
        set({ id, pinned: false })
      }, delay)
    },
    leave: () => {
      clearTimeout(showTimer)
      if (get().pinned || !get().id) return
      leaving = true
      if (!inCorridor()) hideLater()
    },
    keep: () => {
      clearTimeout(showTimer)
      leaving = false
      if (get().pinned) pinTimer()
      else {
        clearTimeout(leaveTimer)
        leaveTimer = undefined
      }
    },
    hide: () => {
      clear()
      leaving = false
      set({ id: null, pinned: false })
    },
    dismiss: () => {
      if (get().pinned || (leaving && inCorridor())) return
      clear()
      leaving = false
      if (get().id) set({ id: null })
    },
  }
})

/**
 * Item whose pill is shown: the hovered (or touched) item; a selected item has no pill. Only one thing is open at a time:
 * hovering shows only the quick pill; clicking (selecting) shows only the detail card on the right, the pill closes, and in
 * view mode the status tag above the item does not appear either (ui/PinLayer.tsx > SelectedTag). Hovering another item
 * while one is selected shows that item's pill.
 */
export function useQuickId() {
  const hover = useQuick((s) => s.id)
  const selected = useLayout((s) => (s.mode === 'view' && s.selection?.type === 'item' ? s.selection.id : null))
  return hover && hover !== selected ? hover : null
}

/** Whether the item has a pill (a linked entity, or an extra that can be toggled) */
export function hasQuick(item: Item, entities: Record<string, HassEntity>) {
  if (item.entityId && entities[item.entityId]) return true
  return (item.extras ?? []).some((id) => canToggle(entities[id]))
}

/** Entity the quick button controls: the main entity if it can be toggled, else the first extra that can */
export function quickTarget(entity: HassEntity | undefined, related: HassEntity[]) {
  if (entity && canToggle(entity)) return entity
  return related.find((e) => canToggle(e))
}

/** DOM element of the pill (registered by ui/QuickPill.tsx); the scene writes its position */
export const quickPill = { el: null as HTMLDivElement | null }

/** Space taken by the top / bottom bars (px): the pill does not cover them (right panel: ui/panelState.ts > panelSpace) */
const TOP_PX = 64
const BOTTOM_PX = 84
const GAP = 10

/** Last written position: the DOM is not touched when it has not changed */
let last = ''
/** Item the pill was last placed for, and the widest the pill has been for it (it never narrows while open, so the
 * centered pill does not jump sideways when the state text changes, e.g. On to Off) */
let placedFor: string | null = null
let widest = 0

/**
 * Positions the pill (called every frame by scene/QuickAnchor.tsx). box: the item's box on screen. Custom (fork): the
 * pill is centered above the item's top, wherever the cursor is (it used to follow the pointed spot and shifted with
 * it); below the item when there is no room above. It stays inside the screen edges, the right panel and the bars.
 * box null: the item is off screen (the pill hides).
 */
export function placePill(box: Rect | null, panel: boolean) {
  const el = quickPill.el
  if (!el) return
  if (!box) {
    itemRect = null
    if (last !== 'hidden') {
      el.style.visibility = 'hidden'
      last = 'hidden'
    }
    return
  }
  itemRect = box
  let w = el.offsetWidth
  if (w > widest) {
    widest = w
    el.style.minWidth = `${w}px`
  } else w = widest
  const h = el.offsetHeight
  const vw = window.innerWidth
  const vh = window.innerHeight
  const right = vw - (panel ? panelSpace(vw) : 0) - 8
  // Below the top bar (lower by the status bar height in the home screen app)
  // (custom: the wall layout's right-hand column has no bar on top or below)
  const head = document.querySelector('header')
  const railed = !head && document.getElementById('wall-rail')
  const minY = (head ? head.getBoundingClientRect().bottom : railed ? 0 : TOP_PX) + 6
  // On narrow screens it does not cover the open bottom sheet (the right panel)
  let floor = vh - (railed ? 8 : BOTTOM_PX)
  if (panel && vw < WIDE_PX) {
    const sheet = document.getElementById('side-panel')
    if (sheet?.dataset.open === '1') {
      const r = sheet.getBoundingClientRect()
      if (r.height > 0 && r.top < floor) floor = r.top - 4
    }
  }
  const maxY = floor - h - 6
  let x = (box.left + box.right) / 2 - w / 2
  x = Math.max(8, Math.min(right - w, x))
  let y = box.top - GAP - h
  let below = false
  if (y < minY) {
    // No room above: below the item
    y = box.bottom + GAP
    below = true
  }
  y = Math.max(minY, Math.min(maxY, y))
  // It does not cover the info tiles at the top (#kpi-tiles): it moves below the item, else below the tiles. Each tile
  // counts on its own: when the tiles wrap into two rows, the empty end of the second row stays free
  const tiles = [...(document.getElementById('kpi-tiles')?.children ?? [])].map((c) => c.getBoundingClientRect()).filter((r) => r.height > 0)
  const hits = (yy: number) => tiles.some((r) => x < r.right + 6 && x + w > r.left - 6 && yy < r.bottom + 6 && yy + h > r.top - 6)
  const kpi = tiles.length ? { bottom: Math.max(...tiles.map((r) => r.bottom)) } : null
  if (hits(y)) {
    const under = Math.max(minY, Math.min(maxY, box.bottom + GAP))
    y = hits(under) && kpi ? Math.min(maxY, kpi.bottom + 8) : under
    below = true
  }
  pillRect = { left: x, right: x + w, top: y, bottom: y + h }
  const key = `${Math.round(x)},${Math.round(y)},${below ? 1 : 0}`
  if (key === last) return
  last = key
  el.style.visibility = 'visible'
  el.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)`
  el.dataset.side = below ? 'below' : 'above'
}

/** On every render of the pill the position is written again; for another item the width starts afresh */
export function resetPill(id: string | null) {
  last = ''
  if (id === placedFor) return
  placedFor = id
  widest = 0
  pillRect = null
  itemRect = null
  if (quickPill.el) quickPill.el.style.minWidth = ''
}
