import { domainOf, friendlyName } from './derive'
import type { HassEntity, HaRegistry } from './types'

/**
 * Custom (fork): media players that are one speaker or TV. Google Cast, Music Assistant and Android TV Remote each
 * register the same device as a device of their own, with the same name, so a player counts as the twin of another
 * when they share an HA device or a name, and a player whose source is another player's name (Spotify playing on a
 * speaker) is that player's playback. Returns each player's group key (an entity id of the group).
 */
export function playerTwins(all: HassEntity[], registry: HaRegistry | null): Map<string, string> {
  const players = all.filter((e) => domainOf(e.entity_id) === 'media_player')
  const parent = new Map(players.map((p) => [p.entity_id, p.entity_id]))
  const find = (x: string) => {
    while (parent.get(x) !== x) x = parent.get(x)!
    return x
  }
  const seen = new Map<string, string>()
  for (const p of players) {
    const dev = registry?.entityDevice?.[p.entity_id]
    for (const k of [dev ? `d:${dev}` : '', `n:${friendlyName(p).trim().toLowerCase()}`]) {
      if (!k) continue
      const other = seen.get(k)
      if (!other) seen.set(k, p.entity_id)
      else if (find(other) !== find(p.entity_id)) parent.set(find(p.entity_id), find(other))
    }
  }
  // A Spotify-like player names the speaker it plays on as its source: it is that speaker's playback
  for (const p of players) {
    const src = p.attributes.source
    const other = typeof src === 'string' ? seen.get(`n:${src.trim().toLowerCase()}`) : undefined
    if (other && find(other) !== find(p.entity_id)) parent.set(find(p.entity_id), find(other))
  }
  return new Map(players.map((p) => [p.entity_id, find(p.entity_id)]))
}

/** Media player features (Home Assistant's MediaPlayerEntityFeature bits) */
export const MP = { volumeSet: 4, mute: 8, previous: 16, next: 32, selectSource: 2048, grouping: 524288 } as const

/** Does the player offer this feature? Without a feature list (some demo players) the basic ones count as offered */
export function supports(e: HassEntity, bit: number) {
  const f = e.attributes.supported_features
  if (typeof f !== 'number') return bit !== MP.grouping
  return (f & bit) !== 0
}

/** A group player (a Cast group, a Music Assistant sync group): it lists members and is not one of them */
export function isGroupPlayer(e: HassEntity) {
  const m = e.attributes.group_members
  return Array.isArray(m) && m.length > 0 && !m.includes(e.entity_id)
}

/** Players that are an account rather than a device in the home (Spotify): kept out of "now" and the device lists */
export const accountPlayers = (registry: HaRegistry | null) => new Set(registry?.serviceEntities ?? [])

/** One player per device from `list`: the one bound in the plan first, then a playing one, then one with a title */
export function onePerDevice(list: HassEntity[], twins: Map<string, string>, bound: Set<string>): HassEntity[] {
  const score = (e: HassEntity) => (bound.has(e.entity_id) ? 4 : 0) + (e.state === 'playing' ? 2 : 0) + (e.attributes.media_title ? 1 : 0)
  const best = new Map<string, HassEntity>()
  for (const e of list) {
    const k = twins.get(e.entity_id) ?? e.entity_id
    const cur = best.get(k)
    if (!cur || score(e) > score(cur)) best.set(k, e)
  }
  return [...best.values()]
}
