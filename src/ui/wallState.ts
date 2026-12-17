import { useSyncExternalStore } from 'react'
import { create } from 'zustand'

/*
 * Custom (fork): the wall tablet layout, an optional layout for a tablet on the wall (ui/WallLayout.tsx). Off by default:
 * the standard layout stays for desktops and everything else. Remembered per browser (`homescape-wall`); a link with
 * `?wall=1` turns it on (and `?wall=0` off) so a tablet can be set up from a bookmark. Only View mode uses it (and the
 * Dashboard over it); Edit and the walk show the standard layout.
 *
 * Idle: after IDLE_MS without a touch, click, wheel or key the wall layout goes quiet (useWallIdle): menus, popups, the
 * pill and the card close, the Dashboard and the walk end, the camera glides back to the whole home (3D or plan, as it
 * was), ambient animation pauses (scene/frame.ts > calm, like lite mode) and the bars fade. Any touch wakes it.
 * This file has no three import.
 */

const KEY = 'homescape-wall'
export const IDLE_MS = 30_000
/** Width of the wall layout's right-hand column on landscape screens (px) */
export const RAIL_W = 240
/** Room the floating panel takes from the right edge: its width and its margin (px) */
export const RAIL_SPACE = RAIL_W + 12
/** Landscape screens wide enough get the right-hand column; others keep the bar on top and the room dock */
export const RAIL_QUERY = '(min-width: 1024px) and (min-aspect-ratio: 6/5)'

function readOn() {
  try {
    const q = new URLSearchParams(window.location.search).get('wall')
    if (q === '1' || q === '0') {
      localStorage.setItem(KEY, q)
      return q === '1'
    }
    return localStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
}

interface WallState {
  /** The wall tablet layout is chosen on this browser */
  on: boolean
  /** Nothing touched for IDLE_MS (only while the wall layout shows) */
  idle: boolean
  setOn: (on: boolean) => void
  setIdle: (idle: boolean) => void
}

export const useWall = create<WallState>((set) => ({
  on: readOn(),
  idle: false,
  setOn: (on) => {
    try {
      localStorage.setItem(KEY, on ? '1' : '0')
    } catch {
      /* storage unavailable: for this session */
    }
    set({ on, idle: false })
  },
  setIdle: (idle) => set({ idle }),
}))

/** Whether this screen gets the right-hand column (RAIL_QUERY), following resizes and rotation */
export function useRailFits() {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(RAIL_QUERY)
      m.addEventListener('change', cb)
      return () => m.removeEventListener('change', cb)
    },
    () => window.matchMedia(RAIL_QUERY).matches,
  )
}
