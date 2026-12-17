import { useEffect } from 'react'
import { useLayout } from '@/model/layoutStore'
import { useBins } from '@/scene/bins'
import { useView } from '@/scene/camera'
import { calm, kick } from '@/scene/frame'
import { useQuick } from './quickState'
import { IDLE_MS, useWall } from './wallState'

/** Puts the wall layout to rest now (the idle timer, and the test hook) */
let sleepNow: (() => void) | null = null
export const wallSleep = () => sleepNow?.()

/**
 * Idle wall tablet: after IDLE_MS without a touch, click, wheel or key, everything closes (menus and popups get an outside
 * press and `homescape:quiet`, the selection, the pill, open cabinet doors, the Dashboard, the walk), the camera glides back
 * to the whole home (in 3D or plan view, as it was; the standard framing angle), ambient animation pauses and the bars fade
 * (index.css, body[data-wall-idle]). The next touch wakes it and is not swallowed.
 */
export function useWallIdle(active: boolean) {
  useEffect(() => {
    if (!active) return
    let timer = 0
    let quieting = false
    const sleep = () => {
      quieting = true
      try {
        document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
        window.dispatchEvent(new Event('homescape:quiet'))
      } finally {
        quieting = false
      }
      useLayout.getState().select(null)
      useQuick.getState().hide()
      useBins.setState({ open: {} })
      const v = useView.getState()
      if (v.dashboard) v.setDashboard(false)
      if (v.fps) v.setFps(false)
      v.request({ kind: 'house' })
      calm.on = true
      document.body.dataset.wallIdle = '1'
      useWall.getState().setIdle(true)
    }
    const wake = () => {
      if (quieting) return
      window.clearTimeout(timer)
      if (useWall.getState().idle) {
        calm.on = false
        delete document.body.dataset.wallIdle
        useWall.getState().setIdle(false)
        kick()
      }
      timer = window.setTimeout(sleep, IDLE_MS)
    }
    sleepNow = () => {
      window.clearTimeout(timer)
      sleep()
    }
    const events = ['pointerdown', 'pointermove', 'wheel', 'keydown'] as const
    for (const e of events) window.addEventListener(e, wake, { capture: true, passive: true })
    wake()
    return () => {
      window.clearTimeout(timer)
      for (const e of events) window.removeEventListener(e, wake, { capture: true })
      sleepNow = null
      calm.on = false
      delete document.body.dataset.wallIdle
      useWall.getState().setIdle(false)
    }
  }, [active])
}
