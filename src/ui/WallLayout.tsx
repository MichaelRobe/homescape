import {
  Box,
  BrickWall,
  CircleHelp,
  DoorOpen,
  Ellipsis,
  Eye,
  Feather,
  House,
  Languages,
  LayoutDashboard,
  Lightbulb,
  Map as MapIcon,
  Maximize,
  Minimize,
  Minus,
  Monitor,
  Moon,
  Pencil,
  PersonStanding,
  Plus,
  Search,
  ShieldHalf,
  Sun,
  SunMoon,
  Tag,
  Thermometer,
  Trees,
  Users,
  Warehouse,
  Wifi,
  WifiOff,
  type LucideIcon,
} from 'lucide-react'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { useSound } from '@/audio/engine'
import { stateLabel } from '@/ha/derive'
import { useHa } from '@/ha/store'
import { skyLabel, useWeather } from '@/ha/weather'
import { currentLang, t } from '@/i18n'
import { homeRoom, isApartment } from '@/model/apartment'
import { activeLevel, type Theme, useLayout } from '@/model/layoutStore'
import { cameraApi, toggleRoof, useView } from '@/scene/camera'
import { useNight } from '@/scene/useNight'
import { AlarmControl, alarmTone } from './AlarmControl'
import { fullscreenButton, isStandalone, useFullscreen } from './fullscreen'
import { FloorSwitcher, HomeSwitcher } from './HomeMenus'
import { LanguageList } from './LanguageMenu'
import { Help, PeoplePanel } from './MapControls'
import { SoundIcon } from './SoundMenu'
import { fmt, type HomeTotals, type RoomStats } from './useHome'
import { useWheelScrollX } from './useWheelScrollX'
import { RAIL_W, useWall } from './wallState'
import { SkyIcon, WeatherPicker } from './WeatherTile'

/*
 * Custom (fork): the wall tablet layout (ui/wallState.ts). The home fills the screen; one slim bar on top holds the home and
 * floor menus, the info tiles as chips, a clock, Dashboard and a menu with every other control; the rooms are a dock at the
 * bottom (RoomBar wall), plan view and whole home sit at the bottom right, and the card floats in only for a selection
 * (Inspector, panelState override). Edit and the walk use the standard layout. ui/wallIdle.ts quiets it after IDLE_MS.
 */

/** Closes itself when a press lands outside `ref` (the idle wall sends one too) */
function useOutside(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onDown = (e: Event) => {
      if (ref.current && !ref.current.contains(e.target as Node)) close()
    }
    window.addEventListener('pointerdown', onDown, true)
    window.addEventListener('homescape:quiet', close)
    return () => {
      window.removeEventListener('pointerdown', onDown, true)
      window.removeEventListener('homescape:quiet', close)
    }
  }, [open, close])
  return ref
}

const chip = 'flex h-9 shrink-0 touch-manipulation items-center gap-1.5 whitespace-nowrap rounded-full border border-line bg-surface px-3 text-[13px] font-semibold tabular-nums text-ink'

function Chip({ icon: Icon, value, hot, title, id, className = '' }: { icon: LucideIcon; value: string; hot?: boolean; title: string; id?: string; className?: string }) {
  return (
    <span id={id} className={`${chip} ${className}`} title={title}>
      <Icon size={15} className={hot ? 'text-sun' : 'text-ink-3'} />
      {value}
    </span>
  )
}

/**
 * A chip that opens a card below the bar (weather, security). The card is placed against the bar (the header), not the
 * chip: the chip row scrolls on narrow screens and would clip it.
 */
function PopChip({ id, label, title, children, icon, place = 'left-1/2 -translate-x-1/2' }: { id: string; label: string; title: string; children: ReactNode; icon: ReactNode; place?: string }) {
  const [open, setOpen] = useState(false)
  const ref = useOutside(open, () => setOpen(false))
  return (
    <div ref={ref}>
      <button type="button" id={id} className={chip} title={title} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {icon}
        {label}
      </button>
      {open && (
        <div className={`glass absolute top-[calc(100%+8px)] z-50 w-[320px] max-w-[calc(100vw-24px)] rounded-2xl p-3 ${place}`} role="dialog" aria-label={title}>
          {children}
        </div>
      )}
    </div>
  )
}

function WeatherChip({ place }: { place?: string }) {
  const w = useWeather()
  const night = useNight()
  const label = w.temperature != null && !w.preview ? `${Math.round(w.temperature)}${w.unit}` : skyLabel(w.sky)
  return (
    <PopChip id="wall-weather" place={place} label={label} title={t('Weather')} icon={<SkyIcon sky={w.sky} night={night} size={15} className={w.preview ? 'text-brand' : 'text-ink-3'} />}>
      <WeatherPicker />
    </PopChip>
  )
}

function SecurityChip({ place }: { place?: string }) {
  const alarm = useHa((s) => Object.values(s.entities).find((e) => e.entity_id.startsWith('alarm_control_panel.')))
  if (!alarm) return null
  const tone = alarm.state === 'disarmed' ? 'text-ink-3' : alarmTone(alarm.state)
  return (
    <PopChip id="wall-security" place={place} label={stateLabel(alarm)} title={t('Security')} icon={<ShieldHalf size={15} className={`rounded ${tone}`} />}>
      <AlarmControl e={alarm} />
    </PopChip>
  )
}

/** Time of day for the wall (minutes) */
function Clock({ className = 'hidden text-[14px] md:inline' }: { className?: string }) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 10_000)
    return () => window.clearInterval(timer)
  }, [])
  return (
    <span id="wall-clock" className={`shrink-0 font-mono font-semibold tabular-nums text-ink-2 ${className}`}>
      {new Intl.DateTimeFormat(currentLang(), { hour: '2-digit', minute: '2-digit' }).format(now)}
    </span>
  )
}

const THEMES: { id: Theme; label: string; Icon: LucideIcon }[] = [
  { id: 'auto', label: t('Automatic (follows the sun)'), Icon: SunMoon },
  { id: 'day', label: t('Day'), Icon: Sun },
  { id: 'night', label: t('Night'), Icon: Moon },
]

function Tile({ icon: Icon, label, on, onClick, id }: { icon: LucideIcon | (() => ReactNode); label: string; on?: boolean; onClick: () => void; id?: string }) {
  return (
    <button
      type="button"
      id={id}
      onClick={onClick}
      aria-pressed={on}
      className={`flex min-h-16 touch-manipulation flex-col items-center justify-center gap-1 rounded-xl px-1 text-center text-[11.5px] font-semibold leading-tight transition-colors ${
        on ? 'bg-brand text-white' : 'bg-surface-2 text-ink-2 hover:text-ink'
      }`}
    >
      <Icon size={18} />
      {label}
    </button>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <p className="mb-1.5 px-0.5 text-[11.5px] font-semibold text-ink-3">{title}</p>
      <div className="grid grid-cols-4 gap-1.5">{children}</div>
    </div>
  )
}

/** Everything the standard layout's top bar and tool column offer, as one menu */
function WallMenu({ onConnect }: { onConnect: () => void }) {
  const [open, setOpen] = useState(false)
  const [sub, setSub] = useState<null | 'people' | 'help' | 'language'>(null)
  const close = () => {
    setOpen(false)
    setSub(null)
  }
  const ref = useOutside(open || sub !== null, close)
  const view = useView()
  const flat = useLayout((s) => isApartment(s.layout))
  const theme = useLayout((s) => s.theme)
  const sound = useSound((s) => s.on)
  const fullscreen = useFullscreen()
  const live = useHa((s) => s.source?.kind === 'live')
  const current = THEMES.find((th) => th.id === theme) ?? THEMES[0]
  const next = THEMES[(THEMES.indexOf(current) + 1) % THEMES.length]
  const run = (fn: () => void) => () => {
    close()
    fn()
  }
  const panel = 'absolute right-0 top-[calc(100%+8px)] z-50 max-h-[calc(100dvh-72px)] overflow-y-auto'
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        id="wall-menu-open"
        aria-expanded={open}
        onClick={() => (open || sub ? close() : setOpen(true))}
        className={`grid size-9 touch-manipulation place-items-center rounded-full border ${open || sub ? 'border-brand bg-brand text-white' : 'border-line bg-surface text-ink-2'}`}
        title={t('Menu')}
      >
        <Ellipsis size={18} />
      </button>
      {open && !sub && (
        <div id="wall-menu" className={`glass grid w-[340px] max-w-[calc(100vw-24px)] gap-3 rounded-2xl p-3 ${panel}`}>
          <Section title={t('Mode')}>
            <Tile icon={Eye} label={t('View')} on={!view.dashboard} onClick={run(() => view.setDashboard(false))} />
            <Tile icon={LayoutDashboard} label={t('Dashboard')} on={view.dashboard} onClick={run(() => view.setDashboard(true))} />
            <Tile id="wall-edit" icon={Pencil} label={t('Edit')} onClick={run(() => (view.setDashboard(false), useLayout.getState().setMode('edit')))} />
            <Tile id="wall-walk" icon={PersonStanding} label={t('Walk')} onClick={run(() => (view.setDashboard(false), view.setFps(true)))} />
          </Section>
          <Section title={t('Show')}>
            <Tile icon={view.plan ? Box : MapIcon} label={view.plan ? t('3D view') : t('Plan view')} on={view.plan} onClick={run(() => view.setPlan(!view.plan))} />
            {flat ? (
              <Tile icon={Trees} label={t('Surroundings')} on={view.exterior} onClick={() => view.setExterior(!view.exterior)} />
            ) : (
              <Tile id="wall-roof" icon={Warehouse} label={view.roof === 'off' ? t('Roof: hidden') : t('Roof: automatic')} on={view.roof !== 'off'} onClick={() => toggleRoof()} />
            )}
            <Tile icon={BrickWall} label={view.innerWalls === 'low' ? t('Inner walls: low') : t('Inner walls: full')} on={view.innerWalls === 'low'} onClick={() => view.setInnerWalls(view.innerWalls === 'full' ? 'low' : 'full')} />
            <Tile icon={Tag} label={t('Room names')} on={view.labels} onClick={() => view.setLabels(!view.labels)} />
            <Tile icon={Users} label={t('People')} onClick={() => setSub('people')} />
          </Section>
          <Section title={t('This screen')}>
            <Tile id="wall-search" icon={Search} label={t('Search')} onClick={run(() => window.dispatchEvent(new Event('homescape:search')))} />
            <Tile icon={() => <SoundIcon size={18} />} label={sound ? t('Sound: on') : t('Sound: off')} on={sound} onClick={() => useSound.getState().setOn(!sound)} />
            <Tile icon={current.Icon} label={t('Theme')} onClick={() => useLayout.getState().setTheme(next.id)} />
            <Tile icon={Feather} label={t('Lite mode')} on={view.lite} onClick={() => view.setLite(!view.lite)} />
            <Tile icon={Languages} label={t('Language')} onClick={() => setSub('language')} />
            {!isStandalone() && <Tile icon={fullscreen ? Minimize : Maximize} label={fullscreen ? t('Exit fullscreen') : t('Fullscreen')} onClick={run(fullscreenButton)} />}
            <Tile icon={live ? Wifi : WifiOff} label={live ? t('Connected') : t('Demo mode')} onClick={run(onConnect)} />
            <Tile icon={CircleHelp} label={t('Controls')} onClick={() => setSub('help')} />
            <Tile id="wall-off" icon={Monitor} label={t('Standard layout')} onClick={run(() => useWall.getState().setOn(false))} />
          </Section>
        </div>
      )}
      {sub === 'people' && <PeoplePanel onClose={close} className={panel} />}
      {sub === 'help' && <Help onClose={close} className={panel} />}
      {sub === 'language' && (
        <div className={`glass w-[300px] rounded-2xl p-2 ${panel}`}>
          <LanguageList />
        </div>
      )}
    </div>
  )
}

/** The bar at the top of the wall layout */
export function WallBar({ totals, onConnect }: { totals: HomeTotals; onConnect: () => void }) {
  const dashboard = useView((s) => s.dashboard)
  // The chips scroll sideways on narrow screens; a plain mouse wheel scrolls them too (ui/useWheelScrollX.ts)
  const row = useWheelScrollX<HTMLDivElement>()
  return (
    <header id="wall-bar" className="wall-fade glass pointer-events-auto relative z-40 flex h-14 items-center gap-2 rounded-none border-x-0 border-t-0 px-3">
      <HomeSwitcher />
      <FloorSwitcher />
      <div ref={row} data-wheel-row="wall-chips" className="flex min-w-0 flex-1 items-center justify-start gap-1.5 overflow-x-auto [scrollbar-width:none] md:justify-center">
        <Chip id="wall-lights" icon={Lightbulb} value={`${totals.lightsOn}/${totals.lights}`} hot={totals.lightsOn > 0} title={t('Lights on')} />
        <Chip icon={Thermometer} value={`${fmt(totals.avgTemp)}°`} title={t('Average temperature')} className="hidden sm:flex" />
        <WeatherChip />
        <Chip icon={DoorOpen} value={totals.openings ? t('{count} open', { count: totals.openings }) : t('Closed')} hot={totals.openings > 0} title={t('Doors / windows')} className="hidden md:flex" />
        <SecurityChip />
      </div>
      <Clock />
      <button
        type="button"
        id="wall-dashboard"
        aria-pressed={dashboard}
        onClick={() => useView.getState().setDashboard(!dashboard)}
        className={`flex h-9 shrink-0 touch-manipulation items-center gap-1.5 rounded-full border px-3 text-[13px] font-semibold ${dashboard ? 'border-brand bg-brand text-white' : 'border-line bg-surface text-ink-2'}`}
        title={t('Dashboard')}
      >
        <LayoutDashboard size={16} />
        <span className="hidden sm:inline">{t('Dashboard')}</span>
      </button>
      <WallMenu onConnect={onConnect} />
    </header>
  )
}

/** Plan view and whole home at the bottom right; zoom buttons only for a mouse (a finger pinches) */
export function WallViewButtons() {
  const plan = useView((s) => s.plan)
  const btn = 'grid size-11 touch-manipulation place-items-center rounded-full text-ink-2 hover:text-ink'
  return (
    <div className="wall-fade glass pointer-events-auto absolute bottom-3 right-3 z-30 flex flex-col overflow-hidden rounded-full lg:bottom-4 lg:right-4">
      <button type="button" className={`${btn} hidden pointer-fine:grid`} onClick={cameraApi.zoomIn} title={t('Zoom in (+)')}>
        <Plus size={18} />
      </button>
      <button type="button" className={`${btn} hidden pointer-fine:grid`} onClick={cameraApi.zoomOut} title={t('Zoom out (-)')}>
        <Minus size={18} />
      </button>
      <button type="button" id="wall-plan" aria-pressed={plan} className={`${btn} ${plan ? 'text-brand' : ''}`} onClick={() => useView.getState().setPlan(!plan)} title={plan ? t('3D view') : t("Plan view (bird's-eye)")}>
        {plan ? <Box size={18} /> : <MapIcon size={18} />}
      </button>
      <button
        type="button"
        id="wall-home"
        className={btn}
        onClick={() => {
          useLayout.getState().select(null)
          useView.getState().request({ kind: 'house' })
        }}
        title={t('Whole home (F)')}
      >
        <House size={18} />
      </button>
    </div>
  )
}

/** The rooms as a column (the right-hand column of the wall layout); a tap frames the room and opens its card */
function RailRooms({ stats }: { stats: Record<string, RoomStats> }) {
  const level = useLayout((s) => activeLevel(s))
  const apartment = useLayout((s) => s.layout?.apartment)
  const selection = useLayout((s) => s.selection)
  const rooms = (level?.rooms ?? []).filter((r) => homeRoom({ apartment }, r))
  const row = 'flex min-h-10 w-full shrink-0 touch-manipulation items-center gap-2 rounded-xl border px-3 text-left text-[13px]'
  return (
    <nav id="wall-rooms" className="-mx-1 flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto px-1 [scrollbar-width:none]">
      <button
        type="button"
        onClick={() => {
          useLayout.getState().select(null)
          useView.getState().request({ kind: 'house' })
        }}
        className={`${row} border-brand bg-brand font-semibold text-white`}
      >
        <House size={16} />
        {t('Whole home')}
      </button>
      {rooms.map((r) => {
        const s = stats[r.id]
        const active = selection?.type === 'room' && selection.id === r.id
        return (
          <button
            key={r.id}
            type="button"
            data-room={r.id}
            onClick={() => {
              useLayout.getState().select({ type: 'room', id: r.id })
              useView.getState().request({ kind: 'room', id: r.id })
            }}
            className={`${row} ${active ? 'border-brand bg-brand-50 text-brand' : 'border-line bg-surface text-ink-2'}`}
          >
            <span className={`size-2 shrink-0 rounded-full ${s?.lightsOn ? 'bg-sun shadow-[0_0_8px] shadow-sun' : 'bg-line'}`} />
            <span className="min-w-0 flex-1 truncate font-semibold">{r.name}</span>
            {s?.temp != null && <span className="font-mono text-[12px] tabular-nums text-ink-3">{fmt(s.temp)}°</span>}
          </button>
        )
      })}
    </nav>
  )
}

/**
 * Custom (fork): the wall layout on landscape screens. Everything sits in one column on the right, so the home gets the
 * whole height (a tall plan was limited by the bars above and below): the clock and the menu, home and floor, the chips,
 * the rooms, then Dashboard, plan view, whole home (and zoom for a mouse). The scene, the card and the framing keep clear
 * of it (panelState rail).
 */
export function WallRail({ totals, stats, onConnect }: { totals: HomeTotals; stats: Record<string, RoomStats>; onConnect: () => void }) {
  const dashboard = useView((s) => s.dashboard)
  const plan = useView((s) => s.plan)
  const square = 'grid h-10 touch-manipulation place-items-center rounded-xl border border-line bg-surface text-ink-2'
  return (
    <aside
      id="wall-rail"
      style={{ width: RAIL_W }}
      className="wall-fade glass pointer-events-auto absolute inset-y-0 right-0 z-40 flex flex-col gap-3 rounded-none border-y-0 border-r-0 p-3"
    >
      <div className="flex items-center justify-between gap-2">
        <Clock className="text-[22px] leading-none" />
        <WallMenu onConnect={onConnect} />
      </div>
      <div className="grid gap-1.5">
        <HomeSwitcher />
        <FloorSwitcher />
      </div>
      <div className="relative flex flex-wrap gap-1.5">
        <Chip id="wall-lights" icon={Lightbulb} value={`${totals.lightsOn}/${totals.lights}`} hot={totals.lightsOn > 0} title={t('Lights on')} />
        <Chip icon={Thermometer} value={`${fmt(totals.avgTemp)}°`} title={t('Average temperature')} />
        <WeatherChip place="right-0" />
        <Chip icon={DoorOpen} value={totals.openings ? t('{count} open', { count: totals.openings }) : t('Closed')} hot={totals.openings > 0} title={t('Doors / windows')} />
        <SecurityChip place="right-0" />
      </div>
      <RailRooms stats={stats} />
      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          id="wall-dashboard"
          aria-pressed={dashboard}
          onClick={() => useView.getState().setDashboard(!dashboard)}
          className={`col-span-2 flex h-10 touch-manipulation items-center justify-center gap-1.5 rounded-xl border text-[13px] font-semibold ${dashboard ? 'border-brand bg-brand text-white' : 'border-line bg-surface text-ink-2'}`}
        >
          <LayoutDashboard size={16} />
          {t('Dashboard')}
        </button>
        <button type="button" className={`${square} hidden pointer-fine:grid`} onClick={cameraApi.zoomIn} title={t('Zoom in (+)')}>
          <Plus size={18} />
        </button>
        <button type="button" className={`${square} hidden pointer-fine:grid`} onClick={cameraApi.zoomOut} title={t('Zoom out (-)')}>
          <Minus size={18} />
        </button>
        <button type="button" id="wall-plan" aria-pressed={plan} className={`${square} ${plan ? 'text-brand' : ''}`} onClick={() => useView.getState().setPlan(!plan)} title={plan ? t('3D view') : t("Plan view (bird's-eye)")}>
          {plan ? <Box size={18} /> : <MapIcon size={18} />}
        </button>
        <button
          type="button"
          id="wall-home"
          className={square}
          onClick={() => {
            useLayout.getState().select(null)
            useView.getState().request({ kind: 'house' })
          }}
          title={t('Whole home (F)')}
        >
          <House size={18} />
        </button>
      </div>
    </aside>
  )
}
