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
  ok(!r.wall.on && !(await seen('#wall-bar')) && (await seen('#kpi-tiles')) && (await seen('#panel-toggle')) && (await seen('#wall-on')), `Off by default: the standard top bar, tiles and tool column, with a button to switch (stored ${r.stored})`)
}

// --- Switching on from the top bar, remembered ---
await p.click('#wall-on')
await p.waitForTimeout(600)
{
  const r = await p.evaluate(() => ({ stored: localStorage.getItem('homescape-wall'), tiles: Boolean(document.getElementById('kpi-tiles')), tools: Boolean(document.getElementById('panel-toggle')), panel: Boolean(document.getElementById('side-panel')) }))
  ok((await seen('#wall-bar')) && (await seen('#wall-dock')) && (await seen('#wall-plan')) && !r.tiles && !r.tools && !r.panel && r.stored === '1', `The wall layout replaces the bars: one bar, a room dock, view buttons, no tiles, tool column or overview card (${JSON.stringify(r)})`)
  await p.reload()
  await ready()
  ok(await seen('#wall-bar'), 'It is remembered after a reload')
  await p.screenshot({ path: 'shots/wall-home.png' })
}

// --- The bar: chips with the home's state, a clock, Dashboard ---
{
  const r = await p.evaluate(() => ({ lights: document.getElementById('wall-lights')?.textContent, clock: document.getElementById('wall-clock')?.textContent, w: document.getElementById('wall-bar').scrollWidth, vw: innerWidth }))
  ok(/\d+\/\d+/.test(r.lights ?? '') && /\d/.test(r.clock ?? '') && r.w <= r.vw, `The bar shows the lights (${r.lights}) and the time (${r.clock}) and fits the screen (${r.w}/${r.vw} px)`)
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

// --- A room from the dock: the card floats in only for a selection; closing it frees the screen ---
{
  const cam0 = await p.evaluate(() => window.__homescape.camera())
  await p.locator('#wall-dock button', { hasText: 'Living Room' }).click()
  await p.waitForTimeout(1500)
  const cam1 = await p.evaluate(() => window.__homescape.camera())
  const card = await p.evaluate(() => {
    const r = document.getElementById('side-panel')?.getBoundingClientRect()
    const v = document.getElementById('wall-plan')?.getBoundingClientRect()
    return r && v ? { bottom: r.bottom, buttonsTop: v.top, open: document.getElementById('side-panel').dataset.open } : null
  })
  ok(card?.open === '1' && card.bottom <= card.buttonsTop && cam1.distance < cam0.distance - 2, `A room from the dock opens its card above the view buttons (${card ? Math.round(card.bottom) : '-'} <= ${card ? Math.round(card.buttonsTop) : '-'}) and the camera frames it (${cam0.distance.toFixed(1)} -> ${cam1.distance.toFixed(1)} m)`)
  await p.screenshot({ path: 'shots/wall-room.png' })
  await p.click('#side-panel button[title="Close"]').catch(() => p.evaluate(() => window.__homescape.select(null)))
  await p.waitForTimeout(500)
  ok(!(await p.evaluate(() => Boolean(document.getElementById('side-panel')))), 'Closing the card leaves no panel')
}

// --- The menu: every other control, Edit and the walk go to the standard layout and back ---
{
  await p.click('#wall-menu-open')
  await p.waitForTimeout(300)
  const tiles = await p.locator('#wall-menu button').count()
  await p.screenshot({ path: 'shots/wall-menu.png' })
  ok(tiles >= 16, `The menu holds the modes, view options and this screen's settings (${tiles} buttons)`)
  await p.click('#wall-edit')
  await p.waitForTimeout(600)
  const edit = (await seen('button[role="tab"][aria-label="Edit"]')) && !(await seen('#wall-bar'))
  await p.click('button[role="tab"][aria-label="View"]')
  await p.waitForTimeout(600)
  ok(edit && (await seen('#wall-bar')), 'Edit from the menu shows the standard layout with all editing tools; back in View the wall layout returns')
  await p.click('#wall-menu-open')
  await p.click('#wall-search')
  await p.waitForTimeout(300)
  const search = await seen('input[type="search"], [role="dialog"] input')
  await p.keyboard.press('Escape')
  ok(search, 'Search opens from the menu')
}

// --- Idle after 30 s: everything closes, the camera returns to the whole home, animation pauses, the bars fade ---
{
  await p.evaluate(() => window.__homescape.focusRoom(window.__homescape.getState().layout.layout.levels[0].rooms[1].id))
  await p.locator('#wall-dock button', { hasText: 'Kitchen' }).click()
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
  await p.evaluate(() => window.__homescape.wallSleep())
  await p.waitForTimeout(1500)
  const r = await p.evaluate(() => ({ cam: window.__homescape.camera(), dash: document.querySelector('#wall-dashboard')?.getAttribute('aria-pressed') }))
  ok(dash === 'true' && r.dash === 'false' && r.cam.polar < 0.05, `Idle closes the Dashboard (${dash} -> ${r.dash}) and keeps plan view, framed from above (polar ${r.cam.polar.toFixed(3)})`)
  await p.mouse.move(300, 300)
  await p.click('#wall-plan')
  await p.waitForTimeout(800)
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
  ok(!(await seen('#wall-bar')) && (await seen('#kpi-tiles')) && r === '0', `"Standard layout" in the menu brings the standard layout back (stored ${r})`)
  await p.goto(`${BASE}?wall=1`)
  await ready()
  const on = await seen('#wall-bar')
  await p.goto(`${BASE}?wall=0`)
  await ready()
  ok(on && !(await seen('#wall-bar')), 'A link with ?wall=1 turns it on, ?wall=0 off')
}

ok(errors.length === 0, `No page errors${errors.length ? `: ${errors.join(' | ')}` : ''}`)
await b.close()
console.log(failures ? `${failures} checks failed` : 'All checks passed')
process.exit(failures ? 1 : 0)
