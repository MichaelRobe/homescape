// Regression test (custom fork) for the quick pill and instant toggles: the pill is fixed above its item wherever the cursor
// is, it stays while the cursor travels to it, a click on the item keeps it open without a flash, toggles show at once
// even when Home Assistant answers late, and on touch a long press opens the card without toggling.
// `npm run dev` must be running first. Run: npm run check:pill
import { chromium } from 'playwright'

const BASE = process.env.HOMESCAPE_URL ?? 'http://localhost:5190/'
let failures = 0
const ok = (c, m) => {
  if (!c) failures += 1
  console.log(`${c ? 'PASS ' : 'FAIL '} ${m}`)
}
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const errors = []

async function open(ctxOpts) {
  const ctx = await b.newContext({ locale: 'en-US', ...ctxOpts })
  const p = await ctx.newPage()
  p.on('pageerror', (e) => errors.push(e.message))
  await p.goto(BASE)
  await p.waitForSelector('body[data-ready="1"]')
  await p.waitForTimeout(1200)
  const L = await p.evaluate(() => window.__homescape.getState().layout.layout.levels[0])
  // The pendant in the middle of the room is visible from above (as in world-check); its body is 1.9-2.3 m up
  const lamp = L.items.find((i) => i.kind === 'pendant' && i.entityId?.startsWith('light.'))
  const room = L.rooms.find((r) => lamp.x >= r.x && lamp.x <= r.x + r.w && lamp.z >= r.z && lamp.z <= r.z + r.d)
  await p.evaluate((id) => window.__homescape.focusRoom(id), room.id)
  await p.waitForTimeout(1700)
  return { ctx, p, lamp }
}
const pillRect = (p) =>
  p.evaluate(() => {
    const el = document.querySelector('[data-quick]')
    const r = el?.getBoundingClientRect()
    return r && el.parentElement.style.visibility !== 'hidden' ? { id: el.dataset.quick, x: r.x, y: r.y, w: r.width, h: r.height } : null
  })
const state = (p, id) => p.evaluate((x) => window.__homescape.entity(x)?.state, id)

// --- Mouse ---
{
  const { ctx, p, lamp } = await open({ viewport: { width: 1600, height: 900 } })
  const a = await p.evaluate(([x, z]) => window.__homescape.project(x, 1.95, z), [lamp.x, lamp.z])
  const c = await p.evaluate(([x, z]) => window.__homescape.project(x, 2.15, z), [lamp.x, lamp.z])
  await p.mouse.move(a.x, a.y, { steps: 4 })
  await p.waitForTimeout(400)
  const r1 = await pillRect(p)
  await p.mouse.move(c.x, c.y, { steps: 6 })
  await p.waitForTimeout(300)
  const r2 = await pillRect(p)
  ok(r1 && r2 && r1.id === lamp.id && Math.abs(r1.x - r2.x) < 1 && Math.abs(r1.y - r2.y) < 1, `The pill does not move with the cursor on the item (${r1 && r2 ? `${(r2.x - r1.x).toFixed(1)}, ${(r2.y - r1.y).toFixed(1)}` : 'no pill'} px)`)
  ok(r1 && r1.y + r1.h <= c.y, 'The pill sits above the item')

  // Slowly to the pill (1.2 s on the way): it stays open
  await p.mouse.move(a.x, a.y, { steps: 3 })
  await p.waitForTimeout(200)
  const r = await pillRect(p)
  const tx = r.x + r.w / 2
  const ty = r.y + r.h / 2
  let lost = false
  for (let i = 1; i <= 24; i++) {
    await p.mouse.move(a.x + ((tx - a.x) * i) / 24, a.y + ((ty - a.y) * i) / 24)
    await p.waitForTimeout(50)
    if (!(await pillRect(p))) lost = true
  }
  ok(!lost && (await pillRect(p))?.id === lamp.id, 'Moving slowly from the item to the pill keeps it open')

  // Off the item and away from the pill: it closes
  await p.mouse.move(5, 880, { steps: 3 })
  await p.waitForTimeout(500)
  ok(!(await pillRect(p)), 'Leaving the item away from the pill closes it')

  // A click on the item toggles it while the pill stays (no hide and show)
  await p.mouse.move(a.x, a.y, { steps: 3 })
  await p.waitForTimeout(400)
  await p.evaluate(() => {
    window.__flash = 0
    const tick = () => {
      const el = document.querySelector('[data-quick]')
      if (!el || el.parentElement.style.visibility === 'hidden') window.__flash++
      if (window.__watch) requestAnimationFrame(tick)
    }
    window.__watch = true
    requestAnimationFrame(tick)
  })
  const s0 = await state(p, lamp.entityId)
  await p.mouse.click(a.x, a.y)
  await p.waitForTimeout(150)
  await p.mouse.click(a.x, a.y)
  await p.waitForTimeout(400)
  const flash = await p.evaluate(() => {
    window.__watch = false
    return window.__flash
  })
  const s2 = await state(p, lamp.entityId)
  ok(flash === 0 && s2 === s0, `Two clicks on the item toggle it twice with the pill open throughout (hidden frames ${flash}, ${s0} -> ${s2})`)

  // Instant toggle: Home Assistant answers 1.5 s late, the state shows at once and the answer confirms it
  await p.evaluate(async () => {
    const { useHa } = await import('/src/ha/store.ts')
    const src = useHa.getState().source
    const orig = src.callService.bind(src)
    src.callService = (d, s, data) => new Promise((res) => setTimeout(() => res(orig(d, s, data)), 1500))
  })
  const before = await state(p, lamp.entityId)
  await p.mouse.click(a.x, a.y)
  await p.waitForTimeout(80)
  const soon = await state(p, lamp.entityId)
  await p.waitForTimeout(1800)
  const later = await state(p, lamp.entityId)
  ok(soon !== before && later === soon, `A click shows the new state before Home Assistant answers (${before} -> ${soon} after 80 ms, ${later} after the answer)`)
  // A command that never lands falls back to the real state
  await p.evaluate(async () => {
    const { useHa } = await import('/src/ha/store.ts')
    useHa.getState().source.callService = () => new Promise(() => {})
  })
  await p.mouse.click(a.x, a.y)
  await p.waitForTimeout(80)
  const guess = await state(p, lamp.entityId)
  await p.waitForTimeout(4300)
  const back = await state(p, lamp.entityId)
  ok(guess !== later && back === later, `With no answer the prediction falls back after 4 s (${later} -> ${guess} -> ${back})`)
  await ctx.close()
}

// --- Rapid clicks with a slow Home Assistant: the light follows the clicks without flicker and ends where shown;
// an off light keeps a greyed slider at its last level (the pill keeps its width) and dragging it turns the light on ---
{
  const { ctx, p, lamp } = await open({ viewport: { width: 1600, height: 900 } })
  const a = await p.evaluate(([x, z]) => window.__homescape.project(x, 1.95, z), [lamp.x, lamp.z])
  await p.evaluate(async (id) => {
    const { useHa } = await import('/src/ha/store.ts')
    const src = useHa.getState().source
    const orig = src.callService.bind(src)
    // Like a Zigbee light: the device reports 600 ms after each command, in order
    let queue = Promise.resolve()
    src.callService = (d, s, data) => {
      queue = queue.then(() => new Promise((res) => setTimeout(() => res(orig(d, s, data)), 600)))
      return queue
    }
    window.__shown = []
    useHa.subscribe((s, prev) => {
      if (s.entities[id]?.state !== prev.entities[id]?.state) window.__shown.push(s.entities[id]?.state)
    })
  }, lamp.entityId)
  await p.mouse.move(a.x, a.y, { steps: 3 })
  await p.waitForTimeout(400)
  const s0 = await state(p, lamp.entityId)
  const w0 = (await pillRect(p))?.w
  for (let i = 0; i < 3; i++) {
    await p.mouse.click(a.x, a.y)
    await p.waitForTimeout(120)
  }
  await p.waitForTimeout(2600)
  const shown = await p.evaluate(() => window.__shown)
  const final = await state(p, lamp.entityId)
  const flips = shown.length
  ok(flips === 3 && final === shown[2] && final !== s0, `Three quick clicks: the light shows exactly three changes and ends where shown (${s0} -> ${shown.join(' -> ')}, final ${final})`)
  // Now off (three clicks from on): the slider stays, greyed, and the pill keeps its width
  const dim = await p.locator('[data-quick-dim]').count()
  const w1 = (await pillRect(p))?.w
  ok(final === 'off' && dim === 1 && w0 && w1 && Math.abs(w1 - w0) < 2, `An off light keeps a greyed brightness slider and the pill keeps its width (${w0?.toFixed(0)} -> ${w1?.toFixed(0)} px)`)
  const sl = await p.locator('[data-quick-slider]').boundingBox()
  await p.mouse.move(sl.x + sl.width * 0.3, sl.y + sl.height / 2, { steps: 3 })
  await p.mouse.down()
  await p.mouse.move(sl.x + sl.width * 0.6, sl.y + sl.height / 2, { steps: 4 })
  await p.mouse.up()
  await p.waitForTimeout(80)
  const soon = await state(p, lamp.entityId)
  ok(soon === 'on' && (await p.locator('[data-quick-dim]').count()) === 0, `Dragging the greyed slider turns the light on at once (${soon})`)
  await ctx.close()
}

// --- Touch: a long press opens the card, does not toggle ---
{
  const { ctx, p, lamp } = await open({ viewport: { width: 1024, height: 768 }, hasTouch: true })
  const a = await p.evaluate(([x, z]) => window.__homescape.project(x, 1.95, z), [lamp.x, lamp.z])
  const s0 = await state(p, lamp.entityId)
  const cdp = await ctx.newCDPSession(p)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: a.x, y: a.y }] })
  await p.waitForTimeout(700)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await p.waitForTimeout(400)
  const sel = await p.evaluate(() => window.__homescape.getState().layout.selection)
  const s1 = await state(p, lamp.entityId)
  ok(sel?.id === lamp.id && s1 === s0 && !(await pillRect(p)), `A long press selects the light (card) without toggling it (${s0} -> ${s1}, selection ${sel?.id === lamp.id})`)
  await p.evaluate(() => window.__homescape.select(null))
  await p.waitForTimeout(300)
  // A short tap still toggles, and a second tap on the same item keeps the pill (toggles back)
  await p.touchscreen.tap(a.x, a.y)
  await p.waitForTimeout(400)
  const s2 = await state(p, lamp.entityId)
  const pill1 = await pillRect(p)
  await p.touchscreen.tap(a.x, a.y)
  await p.waitForTimeout(400)
  const s3 = await state(p, lamp.entityId)
  const pill2 = await pillRect(p)
  ok(s2 !== s0 && s3 === s0 && pill1 && pill2, `Taps toggle (${s0} -> ${s2} -> ${s3}) and the pill stays on a second tap of its item`)
  await ctx.close()
}

ok(errors.length === 0, `No page errors (${errors.slice(0, 3).join(' | ')})`)
await b.close()
console.log(failures ? `${failures} failed` : 'all passed')
process.exit(failures ? 1 : 0)
