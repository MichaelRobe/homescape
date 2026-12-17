// Custom (fork): regression test for the wall tablet layout (ui/WallLayout.tsx, ui/wallState.ts, ui/wallIdle.ts): it is
// optional (the standard layout stays the default), keeps every control reachable, and quiets down after 30 s.
// `npm run dev` must be running first. Run: npm run check:wall. Screenshots: shots/wall-*.png
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'

const BASE = process.env.HOMESCAPE_URL ?? 'http://localhost:5190/'

mkdirSync('shots', { recursive: true })
let failures = 0
const ok = (c, m) => {
  if (!c) failures += 1
  console.log(`${c ? 'PASS ' : 'FAIL '} ${m}`)
}
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const ctx = await b.newContext({ viewport: { width: 1180, height: 820 }, locale: 'en-US' })
const p = await ctx.newPage()
const errors = []
p.on('pageerror', (e) => errors.push(e.message))
const ready = async () => {
  await p.waitForSelector('body[data-ready="1"]')
  await p.waitForTimeout(2500)
}
const WALL = '#wall-bar, #wall-rail'
const seen = (sel) => p.isVisible(sel).catch(() => false)
const frames = async (ms) => {
  const f0 = (await p.evaluate(() => window.__homescape.perf())).frames
  await p.waitForTimeout(ms)
  return (await p.evaluate(() => window.__homescape.perf())).frames - f0
}

// --- Off by default: the standard layout ---
await p.goto(BASE)
await ready()
{
  const r = await p.evaluate(() => ({ wall: window.__homescape.wall(), stored: localStorage.getItem('homescape-wall') }))
  ok(!r.wall.on && !(await seen(WALL)) && (await seen('#kpi-tiles')) && (await seen('#panel-toggle')) && (await seen('#wall-on')), `Off by default: the standard top bar, tiles and tool column, with a button to switch (stored ${r.stored})`)
}

// --- Switching on from the top bar, remembered ---
await p.click('#wall-on')
await p.waitForTimeout(600)
{
  const r = await p.evaluate(() => ({ stored: localStorage.getItem('homescape-wall'), tiles: Boolean(document.getElementById('kpi-tiles')), tools: Boolean(document.getElementById('panel-toggle')), panel: Boolean(document.getElementById('side-panel')) }))
  ok((await seen('#wall-rail')) && !(await seen('#wall-bar')) && (await seen('#wall-rooms')) && (await seen('#wall-plan')) && !r.tiles && !r.tools && !r.panel && r.stored === '1', `On a landscape tablet the wall layout puts everything in one column on the right: rooms, view buttons; no top bar, tiles, tool column or overview card (${JSON.stringify(r)})`)
  // The home is framed in the space left of the column, using the whole height
  const fr = await p.evaluate(() => {
    const L = window.__homescape.getState().layout.layout
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9
    for (const r of L.levels[0].rooms) for (const q of [r, ...(r.parts ?? [])]) { x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x + q.w); z0 = Math.min(z0, q.z); z1 = Math.max(z1, q.z + q.d) }
    const c = window.__homescape.project((x0 + x1) / 2, 0, (z0 + z1) / 2)
    return { cx: c.x, mid: (innerWidth - document.getElementById('wall-rail').getBoundingClientRect().width) / 2 }
  })
  ok(Math.abs(fr.cx - fr.mid) < 60, `The home is centred in the space left of the column (${Math.round(fr.cx)} vs ${Math.round(fr.mid)} px)`)
  await p.reload()
  await ready()
  ok(await seen(WALL), 'It is remembered after a reload')
  await p.screenshot({ path: 'shots/wall-home.png' })
}

// --- The bar: chips with the home's state, a clock, Dashboard ---
{
  const r = await p.evaluate(() => ({ lights: document.getElementById('wall-lights')?.textContent, clock: document.getElementById('wall-clock')?.textContent, h: document.getElementById('wall-rail').scrollHeight, vh: innerHeight }))
  ok(/\d+\/\d+/.test(r.lights ?? '') && /\d/.test(r.clock ?? '') && r.h <= r.vh, `The column shows the lights (${r.lights}) and the time (${r.clock}) and fits the screen (${r.h}/${r.vh} px)`)
  await p.click('#wall-security')
  await p.waitForTimeout(300)
  // Seen and not clipped by the chip row: the point at the middle of the card is the card itself
  const alarm = await p.evaluate(() => {
    const d = document.querySelector('[role="dialog"][aria-label="Security"]')
    const r = d?.getBoundingClientRect()
    return Boolean(r && r.height > 80 && d.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)))
  })
  await p.mouse.click(600, 450)
  await p.waitForTimeout(300)
  ok(alarm && !(await seen('[role="dialog"][aria-label="Security"]')), 'The security chip opens the alarm modes; a tap elsewhere closes them')
}

// --- A room from the column: the card floats in only for a selection; closing it frees the screen ---
{
  const cam0 = await p.evaluate(() => window.__homescape.camera())
  await p.locator('#wall-rooms button', { hasText: 'Living Room' }).click()
  await p.waitForTimeout(1500)
  const cam1 = await p.evaluate(() => window.__homescape.camera())
  const card = await p.evaluate(() => {
    const r = document.getElementById('side-panel')?.getBoundingClientRect()
    const v = document.getElementById('wall-rail')?.getBoundingClientRect()
    // The room's centre on screen: it lands in the space left of the card
    const L = window.__homescape.getState().layout.layout
    const room = L.levels[0].rooms.find((x) => x.name === 'Living Room')
    const c = window.__homescape.project(room.x + room.w / 2, 0, room.z + room.d / 2)
    return r && v ? { left: r.left, right: r.right, rail: v.left, cx: c.x, open: document.getElementById('side-panel').dataset.open } : null
  })
  ok(card?.open === '1' && card.right <= card.rail && Math.abs(card.cx - card.left / 2) < 60 && Math.abs(cam1.distance - cam0.distance) > 0.5, `A room from the column opens its card beside it (${card ? Math.round(card.right) : '-'} <= ${card ? Math.round(card.rail) : '-'}) and the camera frames the room in the space left of the card (centre ${card ? Math.round(card.cx) : '-'} of ${card ? Math.round(card.left) : '-'} px)`)
  await p.screenshot({ path: 'shots/wall-room.png' })
  // The same tile again: the card closes and the camera goes back to the whole home
  await p.locator('#wall-rooms button', { hasText: 'Living Room' }).click()
  await p.waitForTimeout(1500)
  const back = await p.evaluate(() => ({ panel: Boolean(document.getElementById('side-panel')), sel: window.__homescape.getState().layout.selection, cam: window.__homescape.camera() }))
  ok(!back.panel && back.sel === null && Math.abs(back.cam.distance - cam0.distance) < 0.5, `Tapping the room again closes its card and returns to the whole home (${back.cam.distance.toFixed(1)} vs ${cam0.distance.toFixed(1)} m)`)
  await p.locator('#wall-rooms button', { hasText: 'Living Room' }).click()
  await p.waitForTimeout(800)
  await p.click('#side-panel button[title="Close"]').catch(() => p.evaluate(() => window.__homescape.select(null)))
  await p.waitForTimeout(500)
  ok(!(await p.evaluate(() => Boolean(document.getElementById('side-panel')))), 'Closing the card leaves no panel')
}

// --- custom: a tap on the panel's weather line switches the scene's weather off and on ---
{
  await p.click('#wall-weather-line')
  await p.waitForTimeout(200)
  const off = await p.evaluate(() => [localStorage.getItem('homescape-weather-off'), document.getElementById('wall-weather-line').getAttribute('aria-pressed')])
  await p.click('#wall-weather-line')
  await p.waitForTimeout(200)
  const on = await p.evaluate(() => [localStorage.getItem('homescape-weather-off'), document.getElementById('wall-weather-line').getAttribute('aria-pressed')])
  ok(off[0] === '1' && off[1] === 'false' && on[0] === null && on[1] === 'true', `Tapping the weather line turns the weather off and on (${off} / ${on})`)
}

// --- The menu: every other control, Edit and the walk go to the standard layout and back ---
{
  await p.click('#wall-menu-open')
  await p.waitForTimeout(300)
  const tiles = await p.locator('#wall-menu button').count()
  await p.screenshot({ path: 'shots/wall-menu.png' })
  ok(tiles >= 16, `The menu holds the modes, view options and this screen's settings (${tiles} buttons)`)
  // custom: beside the panel the menu opens where the detail card does, and the home list inside it is not clipped
  const place = await p.evaluate(() => {
    const m = document.getElementById('wall-menu').getBoundingClientRect()
    const r = document.getElementById('wall-rail').getBoundingClientRect()
    return { gap: Math.round(r.left - m.right), top: Math.round(m.top), weather: Boolean(document.getElementById('wall-weather')) }
  })
  ok(place.gap >= 8 && place.gap <= 24 && place.top <= 24 && place.weather, `The menu opens beside the panel at the top, like the card, with a weather switch (${JSON.stringify(place)})`)
  await p.click('#wall-menu #home-switcher')
  await p.waitForTimeout(300)
  const list = await p.evaluate(() => {
    const m = document.querySelector('#wall-menu [role="menu"]')
    if (!m) return null
    const b = m.getBoundingClientRect()
    const hit = document.elementFromPoint(b.left + b.width / 2, b.bottom - 6)
    return { inView: b.bottom <= innerHeight && b.left >= 0, top: Boolean(hit && m.contains(hit)) }
  })
  ok(list && list.inView && list.top, `The home list opens in full over the menu (${JSON.stringify(list)})`)
  await p.click('#wall-menu #home-switcher')
  await p.click('#wall-weather')
  await p.waitForTimeout(200)
  const wOff = await p.evaluate(() => [localStorage.getItem('homescape-weather-off'), document.getElementById('wall-weather').getAttribute('aria-pressed')])
  await p.click('#wall-weather')
  await p.waitForTimeout(200)
  const wOn = await p.evaluate(() => [localStorage.getItem('homescape-weather-off'), document.getElementById('wall-weather').getAttribute('aria-pressed')])
  ok(wOff[0] === '1' && wOff[1] === 'false' && wOn[0] === null && wOn[1] === 'true', `The weather switch turns the scene's weather off and on, remembered (${wOff} / ${wOn})`)
  await p.click('#wall-edit')
  await p.waitForTimeout(600)
  const edit = (await seen('button[role="tab"][aria-label="Edit"]')) && !(await seen(WALL))
  await p.click('button[role="tab"][aria-label="View"]')
  await p.waitForTimeout(600)
  ok(edit && (await seen(WALL)), 'Edit from the menu shows the standard layout with all editing tools; back in View the wall layout returns')
  await p.click('#wall-menu-open')
  await p.click('#wall-search')
  await p.waitForTimeout(300)
  const search = await seen('input[type="search"], [role="dialog"] input')
  await p.keyboard.press('Escape')
  ok(search, 'Search opens from the menu')
}

// --- custom: a room without smart devices (no bound item, light or sensor) gets no tile; selected, it shows ---
{
  const id = await p.evaluate(() => window.__homescape.getState().layout.addRoom({ name: 'Storeroom', x: 60, z: 60, w: 2, d: 2, floor: 'tile' }))
  await p.evaluate(() => window.__homescape.select(null))
  await p.waitForTimeout(400)
  const more = await p.$('#wall-rooms-more')
  if (more) await more.click()
  await p.waitForTimeout(200)
  const names = () => p.evaluate(() => [...document.querySelectorAll('#wall-rooms [data-room]')].map((n) => n.textContent))
  const hidden = !(await names()).some((n) => n.includes('Storeroom'))
  await p.evaluate((rid) => window.__homescape.select({ type: 'room', id: rid }), id)
  await p.waitForTimeout(300)
  const shown = (await names()).some((n) => n.includes('Storeroom'))
  await p.evaluate((rid) => (window.__homescape.select(null), window.__homescape.getState().layout.deleteRoom(rid)), id)
  await p.waitForTimeout(300)
  ok(hidden && shown, `A room without smart devices has no tile, and shows while selected (hidden ${hidden}, shown ${shown})`)
}

// --- The panel's "now" and "attention" sections, from fake devices in the sample home (ui/wallFeed.ts) ---
{
  const set = (e) => p.evaluate((x) => window.__homescape.setEntity(x), e)
  const feed = () =>
    p.evaluate(() => ({
      now: [...document.querySelectorAll('#wall-now [data-now]')].map((n) => ({ kind: n.dataset.now, text: n.textContent, button: Boolean(n.querySelector('[data-now-action]')) })),
      alerts: [...document.querySelectorAll('#wall-alerts [data-alert]')].map((n) => ({ kind: n.dataset.alert, tone: n.dataset.tone, text: n.textContent, locate: Boolean(n.querySelector('button')) })),
    }))
  const ago = (min) => new Date(Date.now() - min * 60_000).toISOString()
  let f = await feed()
  const tv = f.now.filter((n) => n.kind === 'media')
  ok(tv.length === 1 && tv[0].button, `A TV that is playing shows under "Now" with a pause button (${tv.map((n) => n.text).join(', ')})`)
  // The same TV through a second integration: still one card
  await set({ entity_id: 'media_player.wall_check_tv_copy', state: 'playing', attributes: { friendly_name: 'Living Room TV', app_name: 'Cast' } })
  await p.waitForTimeout(300)
  f = await feed()
  ok(f.now.filter((n) => n.kind === 'media').length === 1, 'The same TV seen twice (two integrations) is one card')
  // custom: on a live HA each integration gives the speaker its own device (Cast and Music Assistant): still one card
  const twins = await p.evaluate(async () => {
    const { buildFeed } = await import('/src/ui/wallFeed.ts')
    const play = (id, name) => ({ entity_id: id, state: 'playing', attributes: { friendly_name: name, media_title: 'Song' }, last_changed: new Date().toISOString() })
    const ents = { 'media_player.nest': play('media_player.nest', 'Living Room speaker'), 'media_player.nest_2': play('media_player.nest_2', 'Living Room speaker'), 'media_player.kitchen': play('media_player.kitchen', 'Kitchen display'), 'media_player.spotify_x': { ...play('media_player.spotify_x', 'Spotify Sam'), attributes: { friendly_name: 'Spotify Sam', media_title: 'Song', source: 'Living Room speaker' } }, 'media_player.spotify_y': { ...play('media_player.spotify_y', 'Spotify Alex'), attributes: { friendly_name: 'Spotify Alex', media_title: 'Other', source: 'Phone' } } }
    const registry = { areas: [], entityArea: {}, skip: [], entityDevice: { 'media_player.nest': 'cast-1', 'media_player.nest_2': 'ma-1', 'media_player.kitchen': 'cast-2' }, serviceEntities: ['media_player.spotify_x', 'media_player.spotify_y'] }
    return buildFeed(ents, registry, null, []).now.filter((n) => n.kind === 'media').map((n) => n.key)
  })
  ok(twins.length === 2 && twins.includes('media_player.kitchen'), `A speaker added by two integrations (two devices, one name) is one card, Spotify playing on it too; another speaker is its own; a Spotify account playing elsewhere is no card (${twins})`)
  // A vacuum in trouble, a door left open, a low battery
  await set({ entity_id: 'vacuum.wall_check', state: 'error', attributes: { friendly_name: 'Test vacuum', error: 'Wheel blocked', supported_features: 512 } })
  await set({ entity_id: 'binary_sensor.wall_check_door', state: 'on', last_changed: ago(12), attributes: { friendly_name: 'Back door', device_class: 'door' } })
  await set({ entity_id: 'binary_sensor.wall_check_window', state: 'on', last_changed: ago(1), attributes: { friendly_name: 'Fresh window', device_class: 'window' } })
  await set({ entity_id: 'sensor.wall_check_battery', state: '12', attributes: { friendly_name: 'Hall button Battery', device_class: 'battery', unit_of_measurement: '%' } })
  await p.waitForTimeout(400)
  f = await feed()
  const vac = f.alerts.find((a) => a.kind === 'vacuum')
  ok(vac?.tone === 'danger' && vac.locate && /Wheel blocked/.test(vac.text) && f.alerts[0].kind === 'vacuum', `A vacuum fault comes first, in red, with a locate button (${vac?.text})`)
  const doors = f.alerts.filter((a) => a.kind === 'opening')
  ok(doors.length === 1 && /Back door/.test(doors[0].text) && doors[0].tone === 'warning', `A door open for 12 min asks for attention; one opened a minute ago does not (${doors.map((d) => d.text).join(', ')})`)
  const bat = f.alerts.find((a) => a.kind === 'battery')
  ok(bat?.tone === 'warning' && /Hall button/.test(bat.text) && /12%/.test(bat.text), `A battery at 12% asks to be changed (${bat?.text})`)
  // custom: the room tiles fold only when they do not fit the space left (ui/WallLayout.tsx > RailRooms)
  const fold = () =>
    p.evaluate(() => {
      const n = document.getElementById('wall-rooms')
      return { more: Boolean(document.getElementById('wall-rooms-more')), scroll: n.scrollHeight - n.clientHeight, tiles: n.querySelectorAll('[data-room]').length, scenes: Boolean(document.getElementById('wall-scenes')) }
    })
  const busy = await fold()
  ok(busy.scroll <= 1 && !busy.scenes, `While busy the scenes step aside and the room tiles fit the panel without scrolling (${JSON.stringify(busy)})`)
  const size = p.viewportSize()
  // 760 px tall with the busy feed above leaves about two rows: some rooms fold, what shows fits
  await p.setViewportSize({ width: 1280, height: 760 })
  await p.waitForTimeout(500)
  const short = await fold()
  await p.setViewportSize({ width: 1280, height: 1000 })
  await p.waitForTimeout(500)
  const tall = await fold()
  await p.setViewportSize(size)
  await p.waitForTimeout(500)
  ok(short.more && short.scroll <= 1 && short.tiles > 1 && !tall.more && tall.tiles > short.tiles, `On a short screen the tiles that do not fit fold into "N more"; on a tall one every room shows (${JSON.stringify({ short, tall })})`)
  await p.screenshot({ path: 'shots/wall-busy.png' })
  // All settled: the alerts go
  await set({ entity_id: 'vacuum.wall_check', state: 'docked', attributes: { friendly_name: 'Test vacuum', error: 'No error' } })
  await set({ entity_id: 'binary_sensor.wall_check_door', state: 'off', last_changed: ago(0), attributes: { friendly_name: 'Back door', device_class: 'door' } })
  await set({ entity_id: 'binary_sensor.wall_check_window', state: 'off', attributes: { friendly_name: 'Fresh window', device_class: 'window' } })
  await set({ entity_id: 'sensor.wall_check_battery', state: '90', attributes: { friendly_name: 'Hall button Battery', device_class: 'battery', unit_of_measurement: '%' } })
  await set({ entity_id: 'media_player.wall_check_tv_copy', state: 'off', attributes: { friendly_name: 'Living Room TV' } })
  await p.waitForTimeout(400)
  f = await feed()
  ok(!f.alerts.some((a) => ['vacuum', 'opening', 'battery'].includes(a.kind)), 'When they are dealt with the alerts go away')
}

// --- custom: a speaker's "Now" card opens in place with transport, volume and "Play on" (ui/SpeakerCard.tsx) ---
{
  const set = (e) => p.evaluate((x) => window.__homescape.setEntity(x), e)
  const at = new Date().toISOString()
  await set({ entity_id: 'media_player.check_nest', state: 'playing', attributes: { friendly_name: 'Check speaker', media_title: 'Song A', media_artist: 'Band', app_name: 'Spotify', media_position: 60, media_duration: 180, media_position_updated_at: at, volume_level: 0.5, supported_features: 16384 | 1 | 4 | 8 | 16 | 32 } })
  await set({ entity_id: 'media_player.check_nest_ma', state: 'playing', attributes: { friendly_name: 'Check speaker', media_title: 'Song A', volume_level: 0.5, group_members: [], supported_features: 524288 | 4 | 1 } })
  await set({ entity_id: 'media_player.check_bed_ma', state: 'idle', attributes: { friendly_name: 'Check bedroom', group_members: [], supported_features: 524288 | 4 } })
  await p.waitForTimeout(400)
  await p.locator('#wall-now [data-now="media"]', { hasText: 'Check speaker' }).locator('button').first().click()
  await p.waitForTimeout(400)
  const open = await p.evaluate(() => {
    const c = document.querySelector('[data-now-open]')
    return c && { title: c.querySelector('[data-now-title]')?.textContent, prev: Boolean(c.querySelector('[data-now-prev]:not([disabled])')), next: Boolean(c.querySelector('[data-now-next]:not([disabled])')), vol: c.querySelector('[data-now-volume]')?.value, chips: [...c.querySelectorAll('[data-play-on]')].map((b) => b.dataset.playOn), cards: document.querySelectorAll('#wall-now [data-now="media"]').length }
  })
  ok(open && open.title === 'Song A' && open.prev && open.next && open.vol === '50' && open.chips.length === 1 && open.chips[0] === 'media_player.check_bed_ma', `Tapping a speaker opens it in place: title, previous and next, volume, and the other speaker under "Play on" (${JSON.stringify(open)})`)
  await p.locator('[data-now-open] [data-now-next]').click()
  await p.locator('[data-now-open] [data-play-on]').click()
  await p.waitForTimeout(300)
  const joined = await p.evaluate(() => [window.__homescape.entity('media_player.check_nest_ma').attributes.group_members, document.querySelector('[data-play-on]').getAttribute('aria-pressed')])
  await p.locator('[data-now-open] [data-play-on]').click()
  await p.waitForTimeout(300)
  const left = await p.evaluate(() => [window.__homescape.entity('media_player.check_nest_ma').attributes.group_members, document.querySelector('[data-play-on]').getAttribute('aria-pressed')])
  ok(joined[0].includes('media_player.check_bed_ma') && joined[1] === 'true' && !left[0].includes('media_player.check_bed_ma') && left[1] === 'false', `"Play on" groups the other speaker through the player that can group, and a second tap takes it out (${JSON.stringify({ joined, left })})`)
  await p.locator('[data-now-open] button[aria-expanded]').first().click()
  await p.waitForTimeout(300)
  ok(!(await p.$('[data-now-open]')), 'Tapping its title closes the speaker card')
  // Spotify Connect: the account player (a service device) playing on the speaker offers "Move to" its other devices
  await p.evaluate(() => window.__homescape.setRegistry({ serviceEntities: ['media_player.check_spotify'] }))
  await set({ entity_id: 'media_player.check_spotify', state: 'playing', attributes: { friendly_name: 'Spotify Sam', source: 'Check speaker', source_list: ['Check speaker', 'Speaker group', 'Phone'], media_title: 'Song A', supported_features: 2048 | 16 | 32 | 1 } })
  await p.waitForTimeout(300)
  await p.locator('#wall-now [data-now="media"]', { hasText: 'Check speaker' }).locator('button').first().click()
  await p.waitForTimeout(300)
  const moves = await p.evaluate(() => [...document.querySelectorAll('[data-now-open] [data-move-to]')].map((b) => b.dataset.moveTo))
  await p.locator('[data-now-open] [data-move-to="Speaker group"]').click()
  await p.waitForTimeout(300)
  const src = await p.evaluate(() => window.__homescape.entity('media_player.check_spotify').attributes.source)
  ok(moves.join() === 'Speaker group,Phone' && src === 'Speaker group', `Spotify playing on the speaker offers "Move to" its other devices, and moves there (${moves} -> ${src})`)
  await p.locator('[data-now-open] button[aria-expanded]').first().click()
  await set({ entity_id: 'media_player.check_spotify', state: 'idle', attributes: { friendly_name: 'Spotify Sam' } })
  await set({ entity_id: 'media_player.check_nest', state: 'off', attributes: { friendly_name: 'Check speaker' } })
  await set({ entity_id: 'media_player.check_nest_ma', state: 'off', attributes: { friendly_name: 'Check speaker' } })
  await p.waitForTimeout(300)
}

// --- Idle after 30 s: everything closes, the camera returns to the whole home, animation pauses, the bars fade ---
{
  await p.evaluate(() => window.__homescape.focusRoom(window.__homescape.getState().layout.layout.levels[0].rooms[1].id))
  await p.locator('#wall-rooms button', { hasText: 'Kitchen' }).click()
  await p.waitForTimeout(1200)
  await p.click('#wall-menu-open')
  await p.waitForTimeout(300)
  const home = await p.evaluate(() => {
    const s = window.__homescape.getState().layout
    return window.__homescape.framePose(s.layout.levels.find((l) => l.id === s.levelId).rooms, 0.4)
  })
  const t0 = Date.now()
  // No input at all for 31 s
  await p.waitForTimeout(31_000)
  const r = await p.evaluate(() => ({
    wall: window.__homescape.wall(),
    sel: window.__homescape.getState().layout.selection,
    menu: Boolean(document.getElementById('wall-menu')),
    faded: document.body.dataset.wallIdle,
    cam: window.__homescape.camera(),
  }))
  const dTarget = Math.hypot(r.cam.target[0] - home.target[0], r.cam.target[2] - home.target[2])
  ok(r.wall.idle && r.sel === null && !r.menu && r.faded === '1', `After ${Math.round((Date.now() - t0) / 1000)} s untouched it is idle: the card and the menu closed, the bars faded`)
  ok(dTarget < 0.3, `The camera glided back to the whole home (target ${dTarget.toFixed(2)} m from the home's center)`)
  const rest = await p.evaluate(() => {
    const el = document.getElementById('wall-rail')
    return { w: el?.getBoundingClientRect().width ?? 0, opacity: el ? Number(getComputedStyle(el).opacity) : 0, popup: Boolean(document.getElementById('side-panel')) }
  })
  ok(rest.w >= 200 && rest.opacity > 0.95 && !rest.popup, `Resting, the side panel stays open and clear (${Math.round(rest.w)} px, opacity ${rest.opacity}) while the room card is closed`)
  // Once the glide back and the roof settle (a few seconds), nothing draws
  await p.waitForTimeout(4000)
  const still = await frames(3000)
  ok(still <= 6, `While idle the scene rests once the camera has settled: ${still} frames in 3 s`)
  await p.screenshot({ path: 'shots/wall-idle.png' })
  await p.mouse.move(500, 400)
  await p.mouse.move(520, 410)
  await p.waitForTimeout(400)
  const awake = await p.evaluate(() => ({ wall: window.__homescape.wall(), faded: document.body.dataset.wallIdle }))
  ok(!awake.wall.idle && awake.faded === undefined, 'Any touch or move wakes it')
}

// --- Idle in plan view stays in plan view; idle ends the Dashboard ---
{
  await p.click('#wall-plan')
  await p.waitForTimeout(1200)
  await p.click('#wall-dashboard')
  await p.waitForTimeout(600)
  const dash = await p.evaluate(() => document.querySelector('#wall-dashboard')?.getAttribute('aria-pressed'))
  const look = await p.evaluate(() => {
    const d = document.getElementById('dashboard')
    const b = d.getBoundingClientRect()
    const rail = document.getElementById('wall-rail').getBoundingClientRect()
    const btn = getComputedStyle(document.getElementById('wall-dashboard')).backgroundColor
    return { radius: parseFloat(getComputedStyle(d).borderTopLeftRadius), top: b.top, gap: rail.left - b.right, btn }
  })
  ok(look.radius >= 16 && look.top >= 8 && look.gap >= 8 && look.gap <= 16 && look.btn !== 'rgba(0, 0, 0, 0)', `Beside the panel the Dashboard floats like it: rounded ${look.radius} px, inset ${Math.round(look.top)} px, ${Math.round(look.gap)} px from the panel; its button shows it is on (${look.btn})`)
  await p.screenshot({ path: 'shots/wall-dashboard.png' })
  // Under the Dashboard the scene rests: no frames, and no blur behind a scrolling sheet (it made scrolling heavy)
  // (the glide into plan view, started just before, may finish under it)
  await p.waitForTimeout(600)
  await frames(2000)
  const under = await frames(2000)
  const blur = await p.evaluate(() => getComputedStyle(document.getElementById('dashboard')).backdropFilter)
  ok(under <= 4 && blur === 'none', `Under the open Dashboard the scene draws nothing (${under} frames in 2 s) and the sheet has no backdrop blur (${blur})`)
  await p.evaluate(() => window.__homescape.wallSleep())
  await p.waitForTimeout(1500)
  const r = await p.evaluate(() => ({ cam: window.__homescape.camera(), dash: document.getElementById('dashboard') ? 'true' : 'false' }))
  ok(dash === 'true' && r.dash === 'false' && r.cam.polar < 0.05, `Idle closes the Dashboard (${dash} -> ${r.dash}) and keeps plan view, framed from above (polar ${r.cam.polar.toFixed(3)})`)
  await p.mouse.move(300, 300)
  await p.click('#wall-plan')
  await p.waitForTimeout(800)
}

// --- A portrait tablet keeps the slim bar on top and the room dock ---
{
  await p.setViewportSize({ width: 820, height: 1180 })
  await p.waitForTimeout(1200)
  const r = await p.evaluate(() => ({ w: document.getElementById('wall-bar')?.scrollWidth, vw: innerWidth, rail: Boolean(document.getElementById('wall-rail')) }))
  await p.screenshot({ path: 'shots/wall-portrait.png' })
  ok(r.w <= r.vw && !r.rail && (await seen('#wall-dock')), `On a portrait tablet the bar sits on top (${r.w}/${r.vw} px) with the room dock below, no column`)
  await p.locator('#wall-dock button', { hasText: 'Living Room' }).click()
  await p.waitForTimeout(1200)
  const card = await p.evaluate(() => {
    const c = document.getElementById('side-panel')?.getBoundingClientRect()
    const v = document.getElementById('wall-plan')?.getBoundingClientRect()
    return c && v ? { bottom: c.bottom, top: v.top, right: c.right, left: v.left } : null
  })
  ok(card && (card.bottom <= card.top || card.right <= card.left), `There a room's card stays clear of the view buttons (${JSON.stringify(card && Object.fromEntries(Object.entries(card).map(([k, v]) => [k, Math.round(v)])))})`)
  await p.locator('#wall-dock button', { hasText: 'Living Room' }).click()
  await p.waitForTimeout(600)
  ok(!(await p.evaluate(() => Boolean(document.getElementById('side-panel')) || window.__homescape.getState().layout.selection)), 'There too a second tap on the room closes it')
  await p.evaluate(() => window.__homescape.select(null))
}

// --- A phone with the wall layout still fits ---
{
  await p.setViewportSize({ width: 390, height: 844 })
  await p.waitForTimeout(800)
  const r = await p.evaluate(() => ({ w: document.getElementById('wall-bar').scrollWidth, vw: innerWidth, menu: Boolean(document.getElementById('wall-menu-open')) }))
  await p.screenshot({ path: 'shots/wall-phone.png' })
  ok(r.w <= r.vw && r.menu, `On a phone the bar fits (${r.w}/${r.vw} px) and keeps the menu`)
  // The chips that do not fit scroll sideways, with a finger or a plain mouse wheel (ui/useWheelScrollX.ts)
  const box = await p.locator('[data-wheel-row="wall-chips"]').boundingBox()
  await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await p.mouse.wheel(0, 200)
  await p.waitForTimeout(300)
  const left = await p.evaluate(() => document.querySelector('[data-wheel-row="wall-chips"]').scrollLeft)
  ok(left > 0, `On a phone the chips scroll sideways with the wheel (scrolled ${Math.round(left)} px)`)
  await p.setViewportSize({ width: 1180, height: 820 })
  await p.waitForTimeout(500)
}

// --- Back to the standard layout from the menu; a link can choose either ---
{
  await p.click('#wall-menu-open')
  await p.click('#wall-off')
  await p.waitForTimeout(600)
  const r = await p.evaluate(() => localStorage.getItem('homescape-wall'))
  ok(!(await seen(WALL)) && (await seen('#kpi-tiles')) && r === '0', `"Standard layout" in the menu brings the standard layout back (stored ${r})`)
  await p.goto(`${BASE}?wall=1`)
  await ready()
  const on = await seen(WALL)
  await p.goto(`${BASE}?wall=0`)
  await ready()
  ok(on && !(await seen(WALL)), 'A link with ?wall=1 turns it on, ?wall=0 off')
}

ok(errors.length === 0, `No page errors${errors.length ? `: ${errors.join(' | ')}` : ''}`)
await b.close()
console.log(failures ? `${failures} checks failed` : 'All checks passed')
process.exit(failures ? 1 : 0)
