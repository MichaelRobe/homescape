import { ArrowRight, Check, ChevronUp, Music, Pause, Play, Plus, SkipBack, SkipForward, Volume2, VolumeX } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { mediaCommand, mediaJoin, mediaPlayPause, mediaUnjoin, selectSource, setVolume } from '@/ha/actions'
import { friendlyName, isUnavailable } from '@/ha/derive'
import { accountPlayers, isGroupPlayer, MP, onePerDevice, playerTwins, supports } from '@/ha/players'
import { useHa } from '@/ha/store'
import type { HassEntity } from '@/ha/types'
import { t } from '@/i18n'
import { bindingsOf } from '@/model/bindings'
import { useLayout } from '@/model/layoutStore'
import { itemName } from './Bindings'
import type { NowEntry } from './wallFeed'

/**
 * Custom (fork): a speaker's "Now" card opened in place on the wall panel: artwork, title and artist, where it comes
 * from, progress, previous / play / next, volume and mute, and "Play on" to add other speakers to it. Each control goes
 * to the twin that offers it (ha/players.ts: Cast and Music Assistant add one speaker twice; grouping only works
 * through a player with the grouping feature, Music Assistant's).
 */

const fmtTime = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
const ctl = 'grid touch-manipulation place-items-center rounded-xl border border-line bg-surface-2 text-ink disabled:opacity-40'

/** Where the playback comes from: the app (Spotify) and the account player that drives it, if any */
function sourceOf(e: HassEntity, twins: HassEntity[], accounts: HassEntity[]) {
  const app = [e, ...twins].map((x) => x.attributes.app_name).find((x) => typeof x === 'string' && x) as string | undefined
  const acct = accounts.find((a) => a.state === 'playing' || a.state === 'paused')
  if (acct) return acct.attributes.friendly_name ? String(acct.attributes.friendly_name) : app
  return app
}

/** Seconds played now: HA reports the position at a moment; it runs on while playing */
function usePosition(e: HassEntity, live: boolean) {
  const [now, setNow] = useState<number | null>(null)
  useEffect(() => {
    if (!live) return
    const tick = () => setNow(Date.now())
    const first = window.setTimeout(tick, 0)
    const id = window.setInterval(tick, 1000)
    return () => {
      window.clearTimeout(first)
      window.clearInterval(id)
    }
  }, [live])
  const pos = Number(e.attributes.media_position)
  const dur = Number(e.attributes.media_duration)
  if (!Number.isFinite(pos) || !Number.isFinite(dur) || dur <= 0) return null
  const at = Date.parse(String(e.attributes.media_position_updated_at ?? ''))
  const run = live && now != null && Number.isFinite(at) ? (now - at) / 1000 : 0
  return { pos: Math.min(dur, Math.max(0, pos + run)), dur }
}

export function SpeakerCard({ n, onClose }: { n: NowEntry; onClose: () => void }) {
  const entities = useHa((s) => s.entities)
  const registry = useHa((s) => s.registry)
  const layout = useLayout((s) => s.layout)
  const items = useMemo(() => layout?.levels.flatMap((l) => l.items) ?? [], [layout])
  const all = useMemo(() => Object.values(entities), [entities])
  const twinOf = useMemo(() => playerTwins(all, registry), [all, registry])
  const accounts = useMemo(() => accountPlayers(registry), [registry])
  const e = entities[n.entity.entity_id] ?? n.entity
  const key = twinOf.get(e.entity_id) ?? e.entity_id
  const twins = all.filter((x) => x.entity_id !== e.entity_id && (twinOf.get(x.entity_id) ?? x.entity_id) === key)
  const devTwins = twins.filter((x) => !accounts.has(x.entity_id))
  const accTwins = twins.filter((x) => accounts.has(x.entity_id))
  // Each control on the player that has it: this one first, then its twins, then the account playing on it (Spotify)
  const pick = (bit: number) => [e, ...devTwins, ...accTwins].find((x) => !isUnavailable(x) && supports(x, bit))
  const playing = e.state === 'playing'
  const prog = usePosition(e, playing)
  const volEnt = pick(MP.volumeSet)
  const volLevel = volEnt ? Number(volEnt.attributes.volume_level) : NaN
  // The slider's own value while dragging, until HA reports a new level
  const [drag, setDrag] = useState<{ v: number; from: number } | null>(null)
  const sent = useRef(0)
  const shown = drag && drag.from === volLevel ? drag.v : Number.isFinite(volLevel) ? Math.round(volLevel * 100) : null
  // While dragging, at most every 0.25 s (the event's own time stamp); the last value on release
  const sendVol = (v: number, at: number, force = false) => {
    if (!volEnt) return
    if (force || at - sent.current > 250) {
      sent.current = at
      setVolume(volEnt, v)
    }
  }
  const muteEnt = pick(MP.mute)
  const muted = Boolean(muteEnt?.attributes.is_volume_muted)
  const prev = pick(MP.previous)
  const next = pick(MP.next)
  const leader = [e, ...devTwins].find((x) => supports(x, MP.grouping) && !isUnavailable(x))
  const members = (leader?.attributes.group_members as string[] | undefined) ?? []
  // "Play on": one chip per other speaker that can be grouped (not groups, not accounts, not this speaker)
  const nameOf = (x: HassEntity) => {
    const ids = all.filter((y) => (twinOf.get(y.entity_id) ?? y.entity_id) === (twinOf.get(x.entity_id) ?? x.entity_id)).map((y) => y.entity_id)
    const item = items.find((it) => bindingsOf(it).some((id) => ids.includes(id)))
    return item ? itemName(item, x) : friendlyName(x)
  }
  const targets = leader
    ? onePerDevice(
        all.filter((x) => x.entity_id !== leader.entity_id && supports(x, MP.grouping) && !isGroupPlayer(x) && !accounts.has(x.entity_id) && !isUnavailable(x) && (twinOf.get(x.entity_id) ?? x.entity_id) !== key),
        twinOf,
        new Set(),
      )
    : []
  // Spotify Connect: the account player moves playback to another of its devices (a speaker group plays in several rooms)
  const acct = accTwins.find((x) => (x.state === 'playing' || x.state === 'paused') && Array.isArray(x.attributes.source_list) && supports(x, MP.selectSource))
  const moveTo = acct ? (acct.attributes.source_list as string[]).filter((name) => name !== acct.attributes.source) : []
  const pic = [e, ...devTwins].map((x) => x.attributes.entity_picture).find((x) => typeof x === 'string' && x) as string | undefined
  const [badPic, setBadPic] = useState<string | null>(null)
  const picOk = pic !== badPic
  const a = e.attributes
  const title = typeof a.media_title === 'string' && a.media_title ? a.media_title : n.detail
  const artist = typeof a.media_artist === 'string' ? a.media_artist : ''
  const via = sourceOf(e, devTwins, accTwins)

  return (
    <div data-now="media" data-now-open className="grid w-full min-w-0 gap-2.5 rounded-2xl border border-line bg-surface p-3">
      <button type="button" onClick={onClose} className="flex min-w-0 touch-manipulation items-center gap-2 text-left" aria-expanded title={t('Close')}>
        <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-ink">{n.title}</span>
        <ChevronUp size={16} className="shrink-0 text-ink-3" />
      </button>
      <div className="flex min-w-0 items-center gap-3">
        <span className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-xl bg-surface-2 text-ink-3">
          {pic && picOk ? <img src={pic} alt="" className="size-full object-cover" onError={() => setBadPic(pic ?? null)} /> : <Music size={22} />}
        </span>
        <span className="min-w-0">
          <span data-now-title className="block truncate text-[14px] font-semibold text-ink">{title}</span>
          {artist && <span className="block truncate text-[12px] text-ink-2">{artist}</span>}
          {via && <span className="block truncate text-[11px] text-ink-3">{t('via {source}', { source: via })}</span>}
        </span>
      </div>
      {prog && (
        <div className="grid gap-1">
          <div className="h-1 overflow-hidden rounded-full bg-line">
            <div className="h-full rounded-full bg-ink-2" style={{ width: `${(prog.pos / prog.dur) * 100}%` }} />
          </div>
          <div className="flex justify-between font-mono text-[10.5px] tabular-nums text-ink-3">
            <span>{fmtTime(prog.pos)}</span>
            <span>{fmtTime(prog.dur)}</span>
          </div>
        </div>
      )}
      <div className="flex items-center justify-center gap-4">
        <button type="button" data-now-prev disabled={!prev} onClick={() => prev && mediaCommand(prev, 'media_previous_track')} className={`${ctl} size-10`} title={t('Previous')} aria-label={t('Previous')}>
          <SkipBack size={17} />
        </button>
        <button type="button" data-now-action onClick={() => mediaPlayPause(e)} className="grid size-12 touch-manipulation place-items-center rounded-full bg-ink text-surface" title={playing ? t('Pause') : t('Play')} aria-label={playing ? t('Pause') : t('Play')}>
          {playing ? <Pause size={20} /> : <Play size={20} />}
        </button>
        <button type="button" data-now-next disabled={!next} onClick={() => next && mediaCommand(next, 'media_next_track')} className={`${ctl} size-10`} title={t('Next')} aria-label={t('Next')}>
          <SkipForward size={17} />
        </button>
      </div>
      {shown != null && (
        <div className="flex items-center gap-2">
          <button type="button" data-now-mute disabled={!muteEnt} onClick={() => muteEnt && mediaCommand(muteEnt, 'volume_mute')} className={`${ctl} size-8 shrink-0`} title={muted ? t('Unmute') : t('Mute')} aria-label={muted ? t('Unmute') : t('Mute')}>
            {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
          </button>
          <input
            type="range"
            data-now-volume
            min={0}
            max={100}
            step={1}
            value={shown}
            aria-label={t('Volume')}
            onChange={(ev) => {
              const v = Number(ev.target.value)
              setDrag({ v, from: volLevel })
              sendVol(v, ev.timeStamp)
            }}
            onPointerUp={(ev) => sendVol(Number((ev.target as HTMLInputElement).value), ev.timeStamp, true)}
            onKeyUp={(ev) => sendVol(Number((ev.target as HTMLInputElement).value), ev.timeStamp, true)}
            className="h-8 min-w-0 flex-1 touch-manipulation accent-(--color-brand)"
          />
          <span className="w-7 text-right font-mono text-[11px] tabular-nums text-ink-3">{shown}</span>
        </div>
      )}
      {moveTo.length > 0 && (
        <div className="grid gap-1.5">
          <p className="text-[11px] font-semibold text-ink-3">{t('Move to')}</p>
          <div className="flex flex-wrap gap-1.5">
            {moveTo.map((name) => (
              <button
                key={name}
                type="button"
                data-move-to={name}
                onClick={() => selectSource(acct!, name)}
                className="flex h-8 touch-manipulation items-center gap-1 rounded-full border border-line bg-surface-2 px-2.5 text-[12px] font-semibold text-ink-2"
              >
                <ArrowRight size={13} />
                {name}
              </button>
            ))}
          </div>
        </div>
      )}
      {targets.length > 0 && (
        <div className="grid gap-1.5">
          <p className="text-[11px] font-semibold text-ink-3">{t('Play on')}</p>
          <div className="flex flex-wrap gap-1.5">
            {targets.map((x) => {
              const ids = all.filter((y) => (twinOf.get(y.entity_id) ?? y.entity_id) === (twinOf.get(x.entity_id) ?? x.entity_id)).map((y) => y.entity_id)
              const joined = members.find((m) => ids.includes(m))
              return (
                <button
                  key={x.entity_id}
                  type="button"
                  data-play-on={x.entity_id}
                  aria-pressed={Boolean(joined)}
                  onClick={() => (joined ? mediaUnjoin(joined) : mediaJoin(leader!, x.entity_id))}
                  className={`flex h-8 touch-manipulation items-center gap-1 rounded-full border px-2.5 text-[12px] font-semibold ${joined ? 'border-brand bg-brand-50 text-brand' : 'border-line bg-surface-2 text-ink-2'}`}
                >
                  {joined ? <Check size={13} /> : <Plus size={13} />}
                  {nameOf(x)}
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
