import { House } from 'lucide-react'
import { useMemo } from 'react'
import { homeRoom } from '@/model/apartment'
import { activeLevel, useLayout } from '@/model/layoutStore'
import { useView } from '@/scene/camera'
import { t } from '@/i18n'
import { fmt, type RoomStats } from './useHome'
import { deviceRooms } from './wallFeed'
import { useWheelScrollX } from './useWheelScrollX'

/**
 * Bottom bar: rooms; a click selects the room and moves the camera there. Custom (fork): `wall` makes it the wall tablet
 * layout's dock (ui/WallLayout.tsx): a pill only as wide as its rooms, clear of the buttons at the bottom right, fading when idle.
 */
export default function RoomBar({ stats, wall = false }: { stats: Record<string, RoomStats>; wall?: boolean }) {
  const level = useLayout((s) => activeLevel(s))
  const apartment = useLayout((s) => s.layout?.apartment)
  const selection = useLayout((s) => s.selection)
  const select = useLayout((s) => s.select)
  const request = useView((s) => s.request)
  // Street surfaces (road, sidewalk, crosswalk, parking), and under a flat the whole street, are not rooms of the home: not in the bar
  // Custom: on the wall layout rooms without smart devices stay out of the dock (ui/wallFeed.ts > deviceRooms)
  const equipped = useMemo(() => (wall ? deviceRooms(level, stats) : null), [wall, level, stats])
  const rooms = (level?.rooms ?? []).filter(
    (r) => homeRoom({ apartment }, r) && (!equipped || equipped.has(r.id) || (selection?.type === 'room' && selection.id === r.id)),
  )
  // The room list is a horizontal row: a plain mouse wheel scrolls it sideways (ui/useWheelScrollX.ts)
  const row = useWheelScrollX<HTMLDivElement>()

  return (
    <nav
      id={wall ? 'wall-dock' : undefined}
      className={
        wall
          ? 'wall-fade glass pointer-events-auto absolute bottom-3 left-3 z-30 flex max-w-[calc(100%-84px)] items-center gap-1.5 rounded-full p-1.5 lg:bottom-4 lg:left-4'
          : 'glass pointer-events-auto absolute inset-x-3 bottom-3 z-30 flex items-center gap-2 rounded-2xl px-2.5 py-2 lg:inset-x-4 lg:bottom-4'
      }
    >
      <button
        type="button"
        onClick={() => {
          select(null)
          request({ kind: 'house' })
        }}
        className={`flex h-10 shrink-0 items-center gap-2 bg-brand px-3 text-[13px] font-semibold text-white hover:bg-brand-600 ${wall ? 'rounded-full' : 'rounded-xl'}`}
        title={t('Whole home')}
      >
        <House size={16} />
        <span className="hidden sm:inline">{t('Whole home')}</span>
      </button>
      <div ref={row} data-wheel-row="rooms" className="flex min-w-0 flex-1 gap-2 overflow-x-auto [scrollbar-width:none]">
        {rooms.map((r) => {
          const s = stats[r.id]
          const active = selection?.type === 'room' && selection.id === r.id
          return (
            <button
              key={r.id}
              type="button"
              aria-pressed={wall ? active : undefined}
              onClick={() => {
                // Custom (fork): on the wall layout a second tap closes the room and goes back to the whole home
                if (wall && active) {
                  select(null)
                  request({ kind: 'house' })
                  return
                }
                select({ type: 'room', id: r.id })
                request({ kind: 'room', id: r.id })
              }}
              className={`flex h-10 shrink-0 items-center gap-2 border px-3 text-[13px] transition-colors ${wall ? 'rounded-full' : 'rounded-xl'} ${
                active ? 'border-brand bg-brand-50 text-brand' : 'border-line bg-surface text-ink-2 hover:text-ink'
              }`}
            >
              <span className={`size-2 rounded-full ${s?.lightsOn ? 'bg-sun shadow-[0_0_8px] shadow-sun' : 'bg-line'}`} />
              <span className="font-semibold">{r.name}</span>
              {s?.temp != null && <span className="font-mono text-[12px] tabular-nums text-ink-3">{fmt(s.temp)}°</span>}
            </button>
          )
        })}
      </div>
    </nav>
  )
}
