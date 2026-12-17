import {
  BatteryLow,
  Bot,
  Box,
  BrickWall,
  ChevronDown,
  CircleHelp,
  CloudOff,
  CloudSun,
  DatabaseBackup,
  DoorOpen,
  Droplet,
  Ellipsis,
  Eye,
  Feather,
  Flame,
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
  Pause,
  Pencil,
  PersonStanding,
  Play,
  Plus,
  Power,
  Search,
  ShieldHalf,
  Siren,
  Sparkles,
  Sun,
  SunMoon,
  Sunrise,
  Sunset,
  Tag,
  Thermometer,
  Timer,
  Trees,
  Tv,
  Unplug,
  User,
  Users,
  Volume2,
  Warehouse,
  Wifi,
  WifiOff,
  type LucideIcon,
} from 'lucide-react'
import { type ReactNode, type RefObject, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useSound } from '@/audio/engine'
import { mediaPlayPause, mowerCommand, toggle, turnOffAll, vacuumCommand } from '@/ha/actions'
import { friendlyName, isActive, stateLabel } from '@/ha/derive'
import { useHa } from '@/ha/store'
import { skyLabel, useWeather, useWeatherPref } from '@/ha/weather'
import { currentLang, t, tn } from '@/i18n'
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
import { SpeakerCard } from './SpeakerCard'
import { fmt, type HomeTotals, type RoomStats } from './useHome'
import { useWheelScrollX } from './useWheelScrollX'
import { type AlertEntry, type AlertKind, type FeedKind, type NowEntry, deviceRooms, useWallFeed } from './wallFeed'
import { RAIL_SPACE, RAIL_W, useWall } from './wallState'
import { SkyIcon, WeatherPicker } from './WeatherTile'

/*
 * Custom (fork): the wall tablet layout (ui/wallState.ts). The home fills the screen; one slim bar on top holds the home and
 * floor menus, the info tiles as chips, a clock, Dashboard and a menu with every other control; the rooms are a dock at the
 * bottom (RoomBar wall), plan view and whole home sit at the bottom right, and the card floats in only for a selection
 * (Inspector, panelState override). Edit and the walk use the standard layout. ui/wallIdle.ts quiets it after IDLE_MS.
 */

/** Closes itself when a press lands outside `ref` (the idle wall sends one too) */
function useOutside(open: boolean, close: () => void, also?: RefObject<HTMLElement | null>) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onDown = (e: Event) => {
      const at = e.target as Node
      // `also`: a part rendered elsewhere (the menu beside the side panel, in a portal) counts as inside
      if (ref.current && !ref.current.contains(at) && !also?.current?.contains(at)) close()
    }
    window.addEventListener('pointerdown', onDown, true)
    window.addEventListener('homescape:quiet', close)
    return () => {
      window.removeEventListener('pointerdown', onDown, true)
      window.removeEventListener('homescape:quiet', close)
    }
  }, [open, close, also])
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
/**
 * Custom (fork): beside the side panel (`side`) the menu opens where the detail card does (same top edge, gap and width),
 * rendered into the page: inside the panel the glass's backdrop filter would make `fixed` relative to the panel. Opening it
 * clears the selection, so the card and the menu never stack.
 */
const SIDE_POP = { top: 16, right: RAIL_SPACE + 16, width: 'var(--panel-w, 360px)', maxHeight: 'calc(100dvh - 32px)' }

function WallMenu({ onConnect, places = false, side = false }: { onConnect: () => void; places?: boolean; side?: boolean }) {
  const [open, setOpen] = useState(false)
  const [sub, setSub] = useState<null | 'people' | 'help' | 'language'>(null)
  const close = () => {
    setOpen(false)
    setSub(null)
  }
  const pop = useRef<HTMLDivElement>(null)
  const ref = useOutside(open || sub !== null, close, pop)
  const weatherOff = useWeatherPref((s) => s.off)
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
  const panel = side ? 'max-h-[inherit] overflow-y-auto' : 'absolute right-0 top-[calc(100%+8px)] z-50 max-h-[calc(100dvh-72px)] overflow-y-auto'
  // Beside the side panel: in the page at the card's place; else under the button
  const place = (node: ReactNode) =>
    side
      ? createPortal(
          <div ref={pop} id="wall-menu-pop" className="pointer-events-auto fixed z-50 flex flex-col" style={SIDE_POP}>
            {node}
          </div>,
          document.body,
        )
      : node
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        id="wall-menu-open"
        aria-expanded={open}
        onClick={() => {
          if (open || sub) return close()
          if (side) useLayout.getState().select(null)
          setOpen(true)
        }}
        className={`grid size-9 touch-manipulation place-items-center rounded-full border ${open || sub ? 'border-brand bg-brand text-white' : 'border-line bg-surface text-ink-2'}`}
        title={t('Menu')}
      >
        <Ellipsis size={18} />
      </button>
      {open &&
        !sub &&
        place(
        <div
          id="wall-menu"
          className={`glass flex flex-col gap-3 rounded-2xl p-3 ${side ? 'max-h-[inherit] w-full' : 'w-[340px] max-w-[calc(100vw-24px)]'} ${side ? '' : 'absolute right-0 top-[calc(100%+8px)] z-50 max-h-[calc(100dvh-72px)]'}`}
        >
          {/* Home and floor stay outside the scrolling part, so their lists are not clipped; the floor list opens to the left */}
          {places && (
            <div className="grid shrink-0 grid-cols-2 gap-1.5 [&>:last-child_[role=menu]]:left-auto [&>:last-child_[role=menu]]:right-0">
              <HomeSwitcher />
              <FloorSwitcher />
            </div>
          )}
          <div className="-mx-1 grid min-h-0 gap-3 overflow-y-auto px-1 [scrollbar-width:thin]">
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
            <Tile id="wall-weather" icon={weatherOff ? CloudOff : CloudSun} label={weatherOff ? t('Weather: off') : t('Weather: on')} on={!weatherOff} onClick={() => useWeatherPref.getState().setOff(!weatherOff)} />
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
        </div>,
        )}
      {sub === 'people' && place(<PeoplePanel onClose={close} className={`${panel} ${side ? 'w-full!' : ''}`} />)}
      {sub === 'help' && place(<Help onClose={close} className={`${panel} ${side ? 'w-full!' : ''}`} />)}
      {sub === 'language' &&
        place(
          <div className={`glass rounded-2xl p-2 ${side ? 'w-full' : 'w-[300px]'} ${panel}`}>
            <LanguageList />
          </div>,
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

const NOW_ICON: Record<FeedKind, LucideIcon> = { vacuum: Bot, media: Tv, climate: Flame, mower: Bot, timer: Timer, backup: DatabaseBackup }
const ALERT_ICON: Record<AlertKind, LucideIcon> = { vacuum: Bot, safety: Siren, alarm: Siren, opening: DoorOpen, battery: BatteryLow, offline: Unplug }
const TONE = {
  danger: 'border-red-300 bg-red-50 text-red-800 dark:border-red-400/40 dark:bg-red-500/15 dark:text-red-200',
  warning: 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-400/40 dark:bg-amber-500/15 dark:text-amber-100',
  quiet: 'border-line bg-surface text-ink-2',
}
const card = 'flex min-h-11 w-full min-w-0 shrink-0 items-center gap-2.5 rounded-2xl border px-3 py-2 text-left'
const roundBtn = 'grid size-9 shrink-0 touch-manipulation place-items-center rounded-xl border'

/** The one control a running thing gets: pause / play for media and vacuums, send a mower home */
function nowAction(n: NowEntry): { icon: LucideIcon; label: string; run: () => void } | null {
  const e = n.entity
  if (n.kind === 'media') return { icon: e.state === 'playing' ? Pause : Play, label: e.state === 'playing' ? t('Pause') : t('Play'), run: () => mediaPlayPause(e) }
  if (n.kind === 'vacuum')
    return e.state === 'paused' ? { icon: Play, label: t('Resume'), run: () => vacuumCommand(e, 'start') } : e.state === 'cleaning' ? { icon: Pause, label: t('Pause'), run: () => vacuumCommand(e, 'pause') } : null
  if (n.kind === 'mower' && e.state === 'mowing') return { icon: House, label: t('Dock'), run: () => mowerCommand(e, 'dock') }
  return null
}

function NowCard({ n, onOpen }: { n: NowEntry; onOpen?: () => void }) {
  const Icon = NOW_ICON[n.kind]
  const act = nowAction(n)
  const focus = () => {
    // Custom: a speaker's card opens in place (ui/SpeakerCard.tsx) instead of going to its room
    if (onOpen) return onOpen()
    if (!n.roomId) return
    useLayout.getState().select({ type: 'room', id: n.roomId })
    useView.getState().request({ kind: 'room', id: n.roomId })
  }
  return (
    <div data-now={n.kind} className={`${card} border-line bg-surface`}>
      <button type="button" onClick={focus} aria-expanded={onOpen ? false : undefined} className="flex min-w-0 flex-1 touch-manipulation items-center gap-2.5 text-left">
        <Icon size={18} className="shrink-0 text-ink-2" />
        <span className="min-w-0">
          <span className="block truncate text-[13px] font-semibold text-ink">{n.title}</span>
          <span className="block truncate text-[11.5px] text-ink-3">{n.detail}</span>
        </span>
      </button>
      {act && (
        <button type="button" data-now-action className={`${roundBtn} border-line bg-surface-2 text-ink`} onClick={act.run} title={act.label} aria-label={act.label}>
          <act.icon size={16} />
        </button>
      )}
    </div>
  )
}

function AlertCard({ a }: { a: AlertEntry }) {
  const Icon = ALERT_ICON[a.kind]
  const canLocate = a.kind === 'vacuum' && a.entity
  return (
    <div data-alert={a.kind} data-tone={a.tone} className={`${card} ${TONE[a.tone]}`}>
      <Icon size={18} className="shrink-0" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] font-semibold">{a.title}</span>
        <span className={`block text-[11.5px] ${a.tone === 'quiet' ? 'line-clamp-2 text-ink-3' : 'truncate opacity-80'}`}>{a.detail}</span>
      </span>
      {canLocate && (
        <button type="button" className={`${roundBtn} border-current/30`} onClick={() => vacuumCommand(a.entity!, 'locate')} title={t('Locate')} aria-label={t('Locate')}>
          <Volume2 size={16} />
        </button>
      )}
    </div>
  )
}

/** Sunset while the sun is up, else sunrise (HA sun.sun) */
function SunTime() {
  const sun = useHa((s) => s.entities['sun.sun'])
  if (!sun) return null
  const up = sun.state === 'above_horizon'
  const at = sun.attributes[up ? 'next_setting' : 'next_rising']
  if (typeof at !== 'string') return null
  const time = new Intl.DateTimeFormat(currentLang(), { hour: '2-digit', minute: '2-digit' }).format(new Date(at))
  const Icon = up ? Sunset : Sunrise
  return (
    <span className="flex items-center gap-1 text-[12px] text-ink-3" title={up ? t('Sunset') : t('Sunrise')}>
      <Icon size={14} />
      {time}
    </span>
  )
}

/** Who is home: one person says Home / Away, several say how many are home */
function Presence() {
  const people = useHa((s) => s.entities)
  const list = Object.values(people).filter((e) => e.entity_id.startsWith('person.'))
  if (!list.length) return null
  const home = list.filter((e) => e.state === 'home').length
  const label = list.length === 1 ? (home ? t('Home') : t('Away')) : t('{count} home', { count: home })
  return (
    <span className="flex items-center gap-1" title={t('People')}>
      <User size={13} className="text-ink-3" />
      {label}
    </span>
  )
}

/** HA scenes, run with one tap (shown while little else is going on) */
function Scenes() {
  const entities = useHa((s) => s.entities)
  const skip = useHa((s) => s.registry?.skip)
  const scenes = useMemo(() => Object.values(entities).filter((e) => e.entity_id.startsWith('scene.') && !skip?.includes(e.entity_id)).slice(0, 4), [entities, skip])
  if (!scenes.length) return null
  return (
    <div id="wall-scenes" className="grid grid-cols-2 gap-1.5">
      {scenes.map((e) => (
        <button key={e.entity_id} type="button" onClick={() => toggle(e)} className="flex h-10 min-w-0 touch-manipulation items-center justify-center gap-1.5 rounded-xl border border-line bg-surface px-2 text-[12.5px] font-semibold text-ink-2">
          <Sparkles size={14} className="shrink-0 text-ink-3" />
          <span className="truncate">{friendlyName(e)}</span>
        </button>
      ))}
    </div>
  )
}

/** The rooms as two columns of equal tiles; when they do not all fit, dark rooms fold into "N more" */
/** Height of a room tile and the gap between tiles (h-12, gap-1.5): how many fit is measured from these */
const TILE_H = 48
const TILE_GAP = 6

function RailRooms({ stats, keep, alarm }: { stats: Record<string, RoomStats>; keep: Set<string>; alarm: Set<string> }) {
  const level = useLayout((s) => activeLevel(s))
  const apartment = useLayout((s) => s.layout?.apartment)
  const selection = useLayout((s) => s.selection)
  const [more, setMore] = useState(false)
  useEffect(() => {
    const fold = () => setMore(false)
    window.addEventListener('homescape:quiet', fold)
    return () => window.removeEventListener('homescape:quiet', fold)
  }, [])
  const selected = (id: string) => selection?.type === 'room' && selection.id === id
  // Custom: rooms without smart devices stay out (ui/wallFeed.ts > deviceRooms), unless selected or named by the feed
  const equipped = useMemo(() => deviceRooms(level, stats), [level, stats])
  const rooms = (level?.rooms ?? []).filter((r) => homeRoom({ apartment }, r) && (equipped.has(r.id) || selected(r.id) || keep.has(r.id)))
  // Custom: the tiles fold only when they do not fit the space left in the panel (measured, two per row); the rest go
  // behind "N more"
  const box = useRef<HTMLDivElement>(null)
  const nav = useRef<HTMLElement>(null)
  const [cap, setCap] = useState(Infinity)
  useLayoutEffect(() => {
    const el = box.current
    const n = nav.current
    if (!el || !n) return
    const measure = () => {
      const space = el.getBoundingClientRect().bottom - n.getBoundingClientRect().top - 4
      setCap(Math.max(1, Math.floor((space + TILE_GAP) / (TILE_H + TILE_GAP))) * 2)
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  // Order when folded: the selected room and rooms that need attention (always shown), then lit rooms, then the rest
  const rank = (r: (typeof rooms)[number]) => (selected(r.id) || keep.has(r.id) ? 2 : (stats[r.id]?.lightsOn ?? 0) > 0 ? 1 : 0)
  const fits = rooms.length <= cap
  const list = fits || more ? rooms : [...rooms].sort((a, b) => rank(b) - rank(a))
  const visible = fits || more ? list : list.filter((r, i) => i < cap - 1 || rank(r) === 2)
  const hidden = list.length - visible.length
  const lit = rooms.filter((r) => (stats[r.id]?.lightsOn ?? 0) > 0).length
  return (
    <div ref={box} className="flex min-h-0 flex-1 flex-col gap-1.5">
      <p className="flex justify-between px-0.5 text-[11.5px] font-semibold text-ink-3">
        <span>{t('Rooms')}</span>
        {lit > 0 && <span>{tn(lit, '{count} lit', '{count} lit')}</span>}
      </p>
      <nav ref={nav} id="wall-rooms" className="-mx-1 grid min-h-0 auto-rows-min grid-cols-2 gap-1.5 overflow-y-auto px-1 pb-1 [scrollbar-width:none]">
        {visible.map((r) => {
          const s = stats[r.id]
          const on = (s?.lightsOn ?? 0) > 0
          const active = selected(r.id)
          const sub = on ? t('{count} on', { count: s!.lightsOn }) : s?.temp != null ? `${fmt(s.temp)}°` : t('Off')
          return (
            <button
              key={r.id}
              type="button"
              data-room={r.id}
              aria-pressed={active}
              onClick={() => {
                // A second tap closes the room's card and goes back to the whole home
                const open = !active
                useLayout.getState().select(open ? { type: 'room', id: r.id } : null)
                useView.getState().request(open ? { kind: 'room', id: r.id } : { kind: 'house' })
              }}
              className={`flex h-12 min-w-0 touch-manipulation flex-col justify-center rounded-xl border px-2.5 text-left ${
                active ? 'border-brand bg-brand-50 text-brand' : alarm.has(r.id) ? 'border-red-400 bg-surface text-ink' : 'border-line bg-surface text-ink'
              }`}
            >
              <span className="flex w-full items-center gap-1.5">
                <span className="min-w-0 flex-1 truncate text-[13px] font-semibold">{r.name}</span>
                <span className={`size-2 shrink-0 rounded-full ${on ? 'bg-sun shadow-[0_0_6px] shadow-sun' : 'bg-line'}`} />
              </span>
              <span className={`truncate font-mono text-[11px] tabular-nums ${on && !active ? 'text-amber-700 dark:text-amber-300' : 'text-ink-3'}`}>{sub}</span>
            </button>
          )
        })}
        {(hidden > 0 || (more && !fits)) && (
          <button type="button" id="wall-rooms-more" aria-expanded={more} onClick={() => setMore(!more)} className="flex h-12 touch-manipulation items-center justify-center gap-1 rounded-xl border border-dashed border-line text-[12px] font-semibold text-ink-3">
            {more ? t('Fewer') : tn(hidden, '{count} more', '{count} more')}
            <ChevronDown size={14} className={more ? 'rotate-180' : ''} />
          </button>
        )}
      </nav>
    </div>
  )
}

/** Weather (opens the weather picker) and the next sunset or sunrise */
function WeatherLine() {
  const w = useWeather()
  const night = useNight()
  // A tap switches the weather in the scene off and on (the menu's Weather tile); the reading stays
  const off = useWeatherPref((s) => s.off)
  return (
    <span className="flex items-center gap-2 text-[12.5px] text-ink-2">
      <button
        type="button"
        id="wall-weather-line"
        aria-pressed={!off}
        onClick={() => useWeatherPref.getState().setOff(!off)}
        title={off ? t('Weather: off') : t('Weather: on')}
        className="-mx-1 flex touch-manipulation items-center gap-1 rounded-lg px-1 py-0.5 hover:bg-surface-2"
      >
        {off ? <CloudOff size={14} className="text-ink-3" /> : <SkyIcon sky={w.sky} night={night} size={14} className="text-ink-3" />}
        {w.temperature != null && !w.preview ? `${Math.round(w.temperature)}${w.unit}` : skyLabel(w.sky)}
      </button>
      <SunTime />
    </span>
  )
}

/**
 * Custom (fork): the wall layout on landscape screens: a floating panel on the right, so the home gets the whole
 * height. From the top: the time and the menu; weather and a line of readings; what needs attention and what is
 * running (ui/wallFeed.ts); scenes while little else is going on, and "All lights off" after dark; the rooms as tiles;
 * plan view, whole home and Dashboard. It stays open while the wall rests (its popups and folded rooms close).
 */
export function WallRail({ totals, stats, onConnect }: { totals: HomeTotals; stats: Record<string, RoomStats>; onConnect: () => void }) {
  const dashboard = useView((s) => s.dashboard)
  const plan = useView((s) => s.plan)
  const night = useNight()
  const { alerts, now } = useWallFeed()
  const lights = useMemo(() => Object.values(stats).flatMap((s) => s.lightEntities).filter(isActive), [stats])
  const hum = useMemo(() => {
    const xs = Object.values(stats).map((s) => s.humidity).filter((n): n is number => n != null)
    return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null
  }, [stats])
  const loud = alerts.filter((a) => a.tone !== 'quiet').length
  // Custom: the one "Now" media card opened in place; resting closes it
  const [openNow, setOpenNow] = useState<string | null>(null)
  useEffect(() => {
    const fold = () => setOpenNow(null)
    window.addEventListener('homescape:quiet', fold)
    return () => window.removeEventListener('homescape:quiet', fold)
  }, [])
  const busy = now.length + loud >= 2
  // Rooms where something runs or needs help stay in view while busy; a problem outlines its room in red
  const keep = new Set([...alerts, ...now].map((x) => x.roomId).filter((id): id is string => Boolean(id)))
  const alarm = new Set(alerts.filter((a) => a.tone === 'danger').map((a) => a.roomId).filter((id): id is string => Boolean(id)))
  const square = 'grid h-10 touch-manipulation place-items-center rounded-xl border'
  const idleBtn = 'border-line bg-surface text-ink-2'
  return (
    <aside
      id="wall-rail"
      style={{ width: RAIL_W }}
      className="glass pointer-events-auto absolute bottom-3 right-3 top-3 z-40 flex flex-col gap-2.5 rounded-[22px] p-3"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <Clock className={`whitespace-nowrap leading-none text-ink ${busy ? 'text-[24px]' : 'text-[32px]'}`} />
          <div className="mt-1.5">
            <WeatherLine />
          </div>
        </div>
        <WallMenu onConnect={onConnect} places side />
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] font-semibold tabular-nums text-ink-2">
        <span id="wall-lights" className={`flex items-center gap-1 ${totals.lightsOn ? 'text-amber-700 dark:text-amber-300' : ''}`} title={t('Lights on')}>
          <Lightbulb size={13} />
          {`${totals.lightsOn}/${totals.lights}`}
        </span>
        {totals.avgTemp != null && (
          <span className="flex items-center gap-1" title={t('Average temperature')}>
            <Thermometer size={13} className="text-ink-3" />
            {fmt(totals.avgTemp)}°
          </span>
        )}
        {hum != null && (
          <span className="flex items-center gap-1" title={t('Humidity')}>
            <Droplet size={13} className="text-ink-3" />
            {Math.round(hum)}%
          </span>
        )}
        <Presence />
      </div>
      <div className="relative empty:hidden">
        <SecurityChip place="right-0" />
      </div>
      {alerts.length > 0 && (
        <div id="wall-alerts" className="grid grid-cols-[minmax(0,1fr)] gap-1.5">
          {alerts.map((a) => (
            <AlertCard key={a.key} a={a} />
          ))}
        </div>
      )}
      {now.length > 0 && (
        <div id="wall-now" className="grid grid-cols-[minmax(0,1fr)] gap-1.5">
          <p className="px-0.5 text-[11.5px] font-semibold text-ink-3">{t('Now')}</p>
          {now.map((n) =>
            n.kind === 'media' && openNow === n.key ? (
              <SpeakerCard key={n.key} n={n} onClose={() => setOpenNow(null)} />
            ) : (
              <NowCard key={n.key} n={n} onOpen={n.kind === 'media' ? () => setOpenNow(n.key) : undefined} />
            ),
          )}
        </div>
      )}
      {!busy && <Scenes />}
      {night && lights.length > 0 && (
        <button type="button" id="wall-lights-off" onClick={() => turnOffAll(lights)} className="flex h-10 shrink-0 touch-manipulation items-center justify-center gap-2 rounded-xl border border-amber-300 bg-amber-50 text-[13px] font-semibold text-amber-900 dark:border-amber-400/40 dark:bg-amber-500/15 dark:text-amber-100">
          <Power size={15} />
          {t('All lights off')}
        </button>
      )}
      <RailRooms stats={stats} keep={keep} alarm={alarm} />
      <div className="grid shrink-0 grid-cols-3 gap-1.5">
        <button type="button" id="wall-plan" aria-pressed={plan} className={`${square} border-line bg-surface ${plan ? 'text-brand' : 'text-ink-2'}`} onClick={() => useView.getState().setPlan(!plan)} title={plan ? t('3D view') : t("Plan view (bird's-eye)")}>
          {plan ? <Box size={18} /> : <MapIcon size={18} />}
        </button>
        <button
          type="button"
          id="wall-home"
          className={`${square} ${idleBtn}`}
          onClick={() => {
            useLayout.getState().select(null)
            useView.getState().request({ kind: 'house' })
          }}
          title={t('Whole home (F)')}
        >
          <House size={18} />
        </button>
        <button type="button" id="wall-dashboard" aria-pressed={dashboard} onClick={() => useView.getState().setDashboard(!dashboard)} className={`${square} ${dashboard ? 'border-brand bg-brand text-white' : idleBtn}`} title={t('Dashboard')}>
          <LayoutDashboard size={18} />
        </button>
        <button type="button" className={`${square} ${idleBtn} hidden pointer-fine:grid`} onClick={cameraApi.zoomIn} title={t('Zoom in (+)')}>
          <Plus size={18} />
        </button>
        <button type="button" className={`${square} ${idleBtn} hidden pointer-fine:grid`} onClick={cameraApi.zoomOut} title={t('Zoom out (-)')}>
          <Minus size={18} />
        </button>
      </div>
    </aside>
  )
}
