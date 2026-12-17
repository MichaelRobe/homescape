// Controls regression test: verifies camera, edit and placement behavior with real mouse and keyboard movements.
// `npm run dev` must be running first. Run: npm run check:controls
// Intermediate screenshots: shots/controls-*.png
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'

const BASE = process.env.HOMESCAPE_URL ?? 'http://localhost:5190/'

mkdirSync('shots', { recursive: true })
let failures = 0
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const p = await b.newPage({ viewport: { width: 1600, height: 900 }, locale: 'en-US' })
const errors = []
p.on('pageerror', (e) => errors.push(e.message))
await p.goto(BASE)
await p.waitForSelector('body[data-ready="1"]')
await p.waitForTimeout(1500)

const H = (fn, arg) => p.evaluate(fn, arg)
const level = () => H(() => {
  const s = window.__homescape.getState().layout
  const l = s.layout.levels[0]
  return {
    rooms: l.rooms.map(({ id, name, x, z, w, d }) => ({ id, name, x, z, w, d })),
    items: l.items.map(({ id, kind, x, z, rot }) => ({ id, kind, x, z, rot })),
    sel: s.selection,
    past: s.past.length,
  }
})
const cam = () => H(() => window.__homescape.camera())
const placement = () => H(() => window.__homescape.placement())
const project = (x, z, y = 0) => H(([x, y, z]) => window.__homescape.project(x, y, z), [x, y, z])
const room = (st, name) => st.rooms.find((r) => r.name === name)
const centerOf = (r) => project(r.x + r.w / 2, r.z + r.d / 2)
const overlapCount = (rooms) => {
  let n = 0
  for (let i = 0; i < rooms.length; i++)
    for (let j = i + 1; j < rooms.length; j++) {
      const a = rooms[i]
      const c = rooms[j]
      if (Math.min(a.x + a.w, c.x + c.w) - Math.max(a.x, c.x) > 0.01 && Math.min(a.z + a.d, c.z + c.d) - Math.max(a.z, c.z) > 0.01) n++
    }
  return n
}
const labelCenter = (name) => H((n) => {
  const el = [...document.querySelectorAll('span')].find((s) => s.textContent === n && s.closest('[style*="translate3d"]'))
  const r = el.closest('div').getBoundingClientRect()
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 }
}, name)
const onCanvas = (pt) => H(({ x, y }) => document.elementFromPoint(x, y)?.tagName === 'CANVAS', pt)
/** An empty ground point outside the home that is visible on screen (so the camera drag does not land on an item). */
const emptyPoint = async () => {
  const L0 = await level()
  const xs = L0.rooms.flatMap((r) => [r.x, r.x + r.w])
  const zs = L0.rooms.flatMap((r) => [r.z, r.z + r.d])
  const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)]
  for (const [wx, wz] of [[x0 - 1.5, (z0 + z1) / 2], [x1 + 1.5, (z0 + z1) / 2], [(x0 + x1) / 2, z0 - 1.5], [(x0 + x1) / 2, z1 + 1.5], [x0 - 1.5, z0 - 1.5], [x1 + 1.5, z1 + 1.5]]) {
    const sp = await project(wx, wz)
    if (sp && sp.x > 80 && sp.x < 1100 && sp.y > 110 && sp.y < 660 && (await onCanvas(sp))) return sp
  }
  return { x: 700, y: 300 }
}
const drag = async (from, dx, dy, button = 'left') => {
  await p.mouse.move(from.x, from.y)
  await p.mouse.down({ button })
  for (let i = 1; i <= 10; i++) await p.mouse.move(from.x + (dx * i) / 10, from.y + (dy * i) / 10)
  await p.mouse.up({ button })
  await p.waitForTimeout(1200)
}
const bar = (text) => p.locator(`nav[aria-label="Build bar"] button:has-text("${text}")`).first()
/** Drags from a card to a point in the scene; `during` runs before the drop (screenshot, R key). */
const dragCard = async (text, to, during) => {
  const card = bar(text)
  await card.scrollIntoViewIfNeeded()
  const box = await card.boundingBox()
  await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await p.mouse.down()
  await p.mouse.move(to.x, to.y, { steps: 14 })
  await p.waitForTimeout(350)
  if (during) await during()
  await p.mouse.up()
  await p.waitForTimeout(500)
}
const ok = (c, m) => {
  if (!c) failures += 1
  console.log(`${c ? 'PASS ' : 'FAIL '} ${m}`)
}
const near = (a, b2, eps = 1e-3) => Math.abs(a - b2) < eps

await H(() => window.__homescape.setMode('edit'))
await p.waitForTimeout(1800)

// --- Camera: by default left drag ROTATES (user decision), right drag pans ---
const moved = (a, b2) => Math.hypot(a.target[0] - b2.target[0], a.target[2] - b2.target[2])
let s0 = await level()
let c0 = await cam()
let pt = await labelCenter('Entrance')
await drag(pt, 160, 0)
let s1 = await level()
let c1 = await cam()
ok(room(s1, 'Entrance').x === room(s0, 'Entrance').x && room(s1, 'Entrance').z === room(s0, 'Entrance').z, 'Left drag on the floor of an unselected room does NOT move the room')
ok(Math.abs(c1.azimuth - c0.azimuth) > 0.2 && moved(c1, c0) < 0.05, 'Default: left drag (without Space) ROTATES the camera')
ok(s1.past === s0.past, 'Camera drag does NOT write an empty step to the undo history')

await drag({ x: 700, y: 300 }, 180, 0, 'right')
let c2 = await cam()
ok(moved(c2, c1) > 0.3 && near(c2.azimuth, c1.azimuth, 0.01), 'Right-click drag pans the camera')
await drag({ x: 700, y: 300 }, 0, 140, 'right')
const c2b = await cam()
ok(Math.abs(c2b.target[1]) < 0.01 && moved(c2b, c2) > 0.3, 'Vertical right drag pans FORWARD on the ground, the target does not rise into the air')

const sp0 = await cam()
await p.keyboard.down('Space')
await drag(await labelCenter('Entrance'), 0, 120)
await p.keyboard.up('Space')
ok(moved(await cam(), sp0) > 0.3, 'Space + left drag pans')

const wb = await cam()
await p.mouse.move(700, 300)
for (let i = 0; i < 6; i++) await p.mouse.wheel(40, 0)
await p.waitForTimeout(1200)
ok(Math.abs((await cam()).azimuth - wb.azimuth) > 0.2, 'Trackpad sideways scroll (horizontal wheel) rotates')

// Hand mode: left drag pans; ⌥ / ⇧ rotates; the choice is remembered
await p.click('button[title^="Left drag: pan"]')
await p.waitForTimeout(1500) // let the soft ending of the previous trackpad rotation settle
ok(await p.evaluate(() => localStorage.getItem('homescape-left-drag-v2') === 'pan'), 'The left drag choice is remembered')
const h0 = await cam()
const sh0 = await level()
await drag(await emptyPoint(), 160, 0)
const h1 = await cam()
ok(moved(h1, h0) > 0.3 && near(h1.azimuth, h0.azimuth, 0.03), 'In hand mode left drag pans')
ok(room(await level(), 'Entrance').x === room(sh0, 'Entrance').x, 'In hand mode dragging the floor does not move the room')
for (const key of ['Alt', 'Shift']) {
  const before = await cam()
  await p.keyboard.down(key)
  await p.waitForTimeout(150)
  await drag(await labelCenter('Entrance'), 160, 0)
  await p.keyboard.up(key)
  const after = await cam()
  ok(Math.abs(after.azimuth - before.azimuth) > 0.2 && moved(after, before) < 0.05, `In hand mode ${key === 'Alt' ? '⌥' : '⇧'} + left drag rotates`)
}
await p.click('button[title^="Left drag: rotate"]')
await p.waitForTimeout(200)
c2 = await cam()

await p.keyboard.press('q')
await p.waitForTimeout(2200)
let c3 = await cam()
ok(near(Math.abs(c3.azimuth - c2.azimuth), Math.PI / 4, 0.02), 'Q rotates the camera 45°')
await p.keyboard.press('e')
await p.waitForTimeout(2200)
ok(near((await cam()).azimuth, c2.azimuth, 0.02), 'E rotates 45° in the opposite direction')

await p.keyboard.press('w')
await p.waitForTimeout(700)
let c4 = await cam()
ok(Math.hypot(c4.target[0] - c2.target[0], c4.target[2] - c2.target[2]) > 0.8, 'W pans the camera forward')

// --- Room selection and moving ---
const entrance = room(s0, 'Entrance')
await H((id) => { window.__homescape.focusRoom(id); window.__homescape.select(null) }, entrance.id)
await p.waitForTimeout(1600)
pt = await labelCenter('Entrance')
await p.mouse.click(pt.x, pt.y)
await p.waitForTimeout(400)
ok((await level()).sel?.id === entrance.id, 'A single click on the floor selects the room')

await drag({ x: 700, y: 200 }, -120, 40, 'right')
ok((await level()).sel?.id === entrance.id, 'Dragging the camera and releasing does NOT clear the selection')

let s3 = await level()
pt = await labelCenter('Entrance')
await p.keyboard.down('Space')
const panFlag = await H(() => document.body.dataset.pan)
await drag(pt, 0, 120)
await p.keyboard.up('Space')
let s4 = await level()
ok(panFlag === '1', 'While Space is held, pan mode turns on (the cursor is a hand)')
ok(room(s4, 'Entrance').x === room(s3, 'Entrance').x && room(s4, 'Entrance').z === room(s3, 'Entrance').z, 'Space + drag does NOT move even the selected room')
ok(await H(() => !document.body.dataset.pan), 'When Space is released, pan mode turns off')

await H((id) => { window.__homescape.focusRoom(id) }, entrance.id)
await p.waitForTimeout(1600)
pt = await labelCenter('Entrance')
// Moving toward a neighbor is blocked now; drag toward the outside of the home (away from the center).
const allX = s4.rooms.flatMap((r) => [r.x, r.x + r.w])
const allZ = s4.rooms.flatMap((r) => [r.z, r.z + r.d])
const house = await project((Math.min(...allX) + Math.max(...allX)) / 2, (Math.min(...allZ) + Math.max(...allZ)) / 2)
const gc = await centerOf(room(s4, 'Entrance'))
const len = Math.hypot(gc.x - house.x, gc.y - house.y) || 1
await drag(pt, ((gc.x - house.x) / len) * 90, ((gc.y - house.y) / len) * 90)
let s5 = await level()
ok(room(s5, 'Entrance').x !== room(s4, 'Entrance').x || room(s5, 'Entrance').z !== room(s4, 'Entrance').z, 'A selected room moves when dragged')
await p.keyboard.press('Meta+z')
await p.waitForTimeout(300)
let s6 = await level()
ok(room(s6, 'Entrance').x === room(s4, 'Entrance').x && room(s6, 'Entrance').z === room(s4, 'Entrance').z, '⌘Z undoes the room move in a single step')

await p.keyboard.press('ArrowRight')
await p.waitForTimeout(200)
ok(near(room(await level(), 'Entrance').x, room(s6, 'Entrance').x + 0.25), 'The arrow key nudges the selected room 25 cm')
await p.keyboard.press('Meta+z')
await p.waitForTimeout(200)

// Drag a room into its neighbor: the rooms must not overlap
pt = await labelCenter('Entrance')
const target = await centerOf(room(s6, 'Living Room'))
const pastBefore = (await level()).past
await drag(pt, target.x - pt.x, target.y - pt.y)
let s7 = await level()
ok(overlapCount(s7.rooms) === 0, 'A room dragged onto a neighboring room does NOT overlap it')
if (s7.past > pastBefore) await p.keyboard.press('Meta+z')
await H(() => { window.__homescape.select(null) })
await p.keyboard.press('f')
await p.waitForTimeout(1600)

// --- Build bar: room cards ---
await bar('Rooms').click()
const sBase = await level()
const living = await centerOf(room(sBase, 'Living Room'))
await dragCard('Small room', living, async () => {
  const pl = await placement()
  ok(pl.target?.type === 'room' && pl.result && !pl.result.ok, 'The room card ghost is RED over an existing room')
  await p.screenshot({ path: 'shots/controls-room-red.png' })
})
let s8 = await level()
ok(s8.rooms.length === sBase.rooms.length, 'A room CANNOT be dropped onto another room')
ok(/Can't place it here/.test((await placement()).notice ?? ''), 'A rejected drop states the reason')

// Find an empty spot around the home that is visible on screen
const xs = sBase.rooms.flatMap((r) => [r.x, r.x + r.w])
const zs = sBase.rooms.flatMap((r) => [r.z, r.z + r.d])
const bb = { minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) }
const cx = (bb.minX + bb.maxX) / 2
const cz = (bb.minZ + bb.maxZ) / 2
let spot = null
for (const [wx, wz] of [[bb.maxX + 2.5, cz], [cx, bb.maxZ + 2.5], [bb.minX - 2.5, cz], [cx, bb.minZ - 2.5], [bb.maxX + 2.5, bb.maxZ + 2.5], [bb.minX - 2.5, bb.maxZ + 2.5]]) {
  const sp = await project(wx, wz)
  if (sp.x > 60 && sp.x < 1150 && sp.y > 110 && sp.y < 680 && (await onCanvas(sp))) {
    spot = sp
    break
  }
}
ok(Boolean(spot), 'Found an empty spot next to the home')
if (spot) {
  await dragCard('Small room', spot, async () => {
    const pl = await placement()
    ok(pl.result?.ok === true, 'The room ghost is GREEN on an empty spot')
    await p.screenshot({ path: 'shots/controls-room-green.png' })
  })
  let s9 = await level()
  const added = s9.rooms.find((r) => !sBase.rooms.some((o) => o.id === r.id))
  ok(s9.rooms.length === sBase.rooms.length + 1 && Boolean(added), 'Dragging the room card onto an empty spot: room added')
  ok(overlapCount(s9.rooms) === 0, 'The new room overlaps no other room')

  // --- Build bar: item cards ---
  await bar('Furniture').click()
  const c = await centerOf(added)
  const before = s9.items.length
  await dragCard('Armchair', c, async () => {
    await p.keyboard.press('r')
    await p.waitForTimeout(250)
    const pl = await placement()
    ok(near(pl.rot, Math.PI / 2), 'While dragging, R rotates the ghost 90°')
    ok(pl.result?.ok === true, 'The item ghost is GREEN in the middle of an empty room')
    await p.screenshot({ path: 'shots/controls-item-green.png' })
  })
  let s10 = await level()
  const chair = s10.items.find((i) => !s9.items.some((o) => o.id === i.id))
  ok(s10.items.length === before + 1 && chair?.kind === 'armchair', 'Dragging the armchair card into the scene: item added')
  ok(chair && near(chair.rot, Math.PI / 2), 'The item is placed with the ghost rotation')

  await dragCard('Armchair', c, async () => {
    const pl = await placement()
    ok(pl.result?.ok === false && /Too close/.test(pl.result.reason ?? ''), 'Second armchair at the same spot: ghost RED, reason "Too close"')
    await p.screenshot({ path: 'shots/controls-item-red.png' })
  })
  ok((await level()).items.length === before + 1, 'An item CANNOT be dropped on an occupied spot')

  // Click and place
  const plantCard = bar('Potted plant')
  await plantCard.scrollIntoViewIfNeeded()
  await plantCard.click()
  ok((await placement()).via === 'click' && (await placement()).target?.kind === 'plant', 'Clicking the card switches to click-to-place mode')
  const corner = await project(added.x + added.w / 2, added.z + added.d / 2 + 0.95)
  await p.mouse.move(corner.x, corner.y, { steps: 8 })
  await p.waitForTimeout(300)
  await p.mouse.click(corner.x, corner.y)
  await p.waitForTimeout(400)
  let s11 = await level()
  ok(s11.items.length === before + 2 && s11.items.some((i) => i.kind === 'plant' && !s10.items.some((o) => o.id === i.id)), 'Click-to-place: clicking the scene placed the plant')
  ok(!(await placement()).target, 'The tool closes after placing')

  await bar('Coffee table').click()
  await p.keyboard.press('Escape')
  ok(!(await placement()).target, 'Esc cancels placement')
}

// --- Walls: select one in the scene, delete it with the door in it, put it back; a room without walls (GitHub issue #2) ---
{
  await H(() => window.__homescape.select(null))
  const L = await level()
  let wall = null
  let home = null
  for (const r of L.rooms) {
    const walls = await H((id) => window.__homescape.walls(id), r.id)
    wall = walls.find((w) => w.neighbor && !w.open && w.at && L.items.some((i) => i.kind === 'door' && w.items.includes(i.id)))
    if (wall) {
      home = r
      break
    }
  }
  ok(Boolean(wall), 'The sample home has a wall with a door between two rooms')
  if (wall) {
    const doors = L.items.filter((i) => wall.items.includes(i.id)).map((i) => i.id)
    await H(() => window.__homescape.planView(true))
    await H((id) => window.__homescape.focusRoom(id), home.id)
    await p.waitForTimeout(1600)
    pt = await project(wall.at.x, wall.at.z, 0.3)
    await p.mouse.click(pt.x, pt.y)
    await p.waitForTimeout(400)
    const sel = (await level()).sel
    const same = sel?.type === 'wall' && ((sel.id === home.id && sel.wall === wall.key) || (sel.id === wall.neighbor && sel.wall === home.id))
    ok(same, 'A click on a wall in edit mode selects that wall')
    ok(await p.isVisible('#wall-delete'), 'The wall card offers Delete wall')
    const past = (await level()).past
    await p.keyboard.press('Delete')
    await p.waitForTimeout(400)
    const s1 = await level()
    const after = (await H((id) => window.__homescape.walls(id), home.id)).find((w) => w.key === wall.key)
    ok(after?.open && !s1.items.some((i) => doors.includes(i.id)), 'Delete leaves the wall out together with the door in it')
    ok(s1.past === past + 1, 'Deleting a wall is one undo step')
    ok(await p.isVisible('#wall-restore'), 'The open wall stays selected and can be put back')
    await p.keyboard.press('Meta+z')
    await p.waitForTimeout(400)
    const back = (await H((id) => window.__homescape.walls(id), home.id)).find((w) => w.key === wall.key)
    const restored = (await level()).items.filter((i) => doors.includes(i.id)).length
    ok(back && !back.open && restored === doors.length, '⌘Z brings the wall and its door back')

    await H((id) => window.__homescape.select({ type: 'room', id }), home.id)
    await p.waitForTimeout(400)
    await p.click('#walls-remove-all')
    await p.waitForTimeout(400)
    const none = await H((id) => window.__homescape.walls(id), home.id)
    ok(none.length > 1 && none.every((w) => w.open), 'Remove all walls leaves a room without walls')
    await p.click('#walls-restore-all')
    await p.waitForTimeout(400)
    ok((await H((id) => window.__homescape.walls(id), home.id)).every((w) => !w.open), 'Put all walls back restores them')
    await p.keyboard.press('Meta+z')
    await p.keyboard.press('Meta+z')

    // Half wall (GitHub issue #6): from the room card; the door in it goes, the wall stays a wall in the walk and the grid
    const pastHalf = (await level()).past
    await p.click(`#walls-${home.id} [data-wall="${wall.key}"] [data-wall-state="half"]`)
    await p.waitForTimeout(400)
    const halfW = (await H((id) => window.__homescape.walls(id), home.id)).find((w) => w.key === wall.key)
    const halfL = await level()
    ok(halfW?.state === 'half' && halfW.half && !halfL.items.some((i) => doors.includes(i.id)) && halfL.past === pastHalf + 1, 'Half makes a half wall in one undo step, without the door that was in it')
    const blocked = await p.evaluate(async (at) => {
      const fps = await import('/src/scene/fps.ts')
      const s = window.__homescape.getState().layout
      const lv = s.layout.levels.find((l) => l.id === s.levelId) ?? s.layout.levels[0]
      return fps.buildColliders(lv).segs.some((g) => Math.min(g.x1, g.x2) - 0.01 <= at.x && Math.max(g.x1, g.x2) + 0.01 >= at.x && Math.min(g.z1, g.z2) - 0.01 <= at.z && Math.max(g.z1, g.z2) + 0.01 >= at.z)
    }, wall.at)
    ok(blocked, 'A half wall still blocks the walk')
    await H(({ id, key }) => window.__homescape.select({ type: 'wall', id, wall: key }), { id: home.id, key: wall.key })
    await p.waitForTimeout(400)
    ok((await p.isVisible('#wall-half')) && (await p.isVisible('#wall-full')), 'The wall card offers Full / Half height')
    await p.click('#wall-full')
    await p.waitForTimeout(400)
    ok((await H((id) => window.__homescape.walls(id), home.id)).find((w) => w.key === wall.key)?.state === 'wall', 'Full puts the wall back at full height')
    await p.keyboard.press('Meta+z')
    await p.keyboard.press('Meta+z')
    await p.waitForTimeout(300)
    const undone = await level()
    ok((await H((id) => window.__homescape.walls(id), home.id)).find((w) => w.key === wall.key)?.state === 'wall' && undone.items.filter((i) => doors.includes(i.id)).length === doors.length, '⌘Z brings the full wall and its door back')
    await H(() => window.__homescape.planView(false))
    await H(() => window.__homescape.select(null))
  }
}

// --- Sofa card: the Seats option makes an L-shaped sectional with an arm length slider, undo brings it back (#10) ---
{
  const ids = await H(() => {
    const h = window.__homescape
    const s = h.getState().layout
    const room = s.addRoom({ name: 'Sectional test', floor: 'wood', x: 40, z: 40, w: 7, d: 6 })
    const id = s.addItem('sofa', 43.5, 40.6, 0)
    h.setMode('edit')
    h.select({ type: 'item', id })
    return { room, id }
  })
  await p.waitForTimeout(500)
  const item = () => H((id) => window.__homescape.getState().layout.layout.levels[0].items.find((i) => i.id === id), ids.id)
  await p.click('aside button:has-text("L (right corner)")')
  await p.waitForTimeout(400)
  const s1 = await item()
  const slider = await p.isVisible('aside >> text=L arm length (from the corner)')
  ok(s1?.variant === 'lRight' && s1.len === 2.6 && slider, `The sofa card makes it an L-shaped sectional with an arm length slider (${s1?.variant}, ${s1?.len} m)`)
  await p.keyboard.press('Meta+z')
  await p.waitForTimeout(300)
  ok(!(await item())?.variant, 'Undo brings back the straight sofa')
  await H((room) => {
    const h = window.__homescape
    h.select(null)
    h.getState().layout.deleteRoom(room)
  }, ids.room)
  await p.waitForTimeout(300)
}

// --- Build bar search: a type or style option is found by its own name, with its preset card (GitHub issue #10) ---
{
  await H(() => window.__homescape.setMode('edit'))
  await p.waitForTimeout(500)
  const cards = async (q) => {
    await p.fill('#build-search', q)
    await p.waitForTimeout(250)
    return p.$$eval('nav[aria-label="Build bar"] [data-wheel-row="cards"] button span.text-center', (els) => els.map((e) => e.textContent))
  }
  const ottoman = await cards('ottoman')
  const rice = await cards('rice cooker')
  await p.fill('#build-search', '')
  ok(ottoman.includes('Pouf') && ottoman.includes('Ottoman'), `Searching "ottoman" finds the pouf (its Ottoman type) and the Ottoman card (${ottoman.join(', ')})`)
  ok(rice.includes('Multicooker') && rice.includes('Rice cooker'), `Searching "rice cooker" finds the multicooker and the Rice cooker card (${rice.join(', ')})`)
}

// --- Horizontal rows: a plain mouse wheel scrolls the build bar's tab and card rows (Edit) and the room bar (View)
// sideways, and does not zoom the camera ---
{
  // Narrower windows so every row overflows (the test home has few rooms: the room bar needs a phone-size window)
  for (const [row, mode, bar, width] of [
    ['tabs', 'edit', "build bar's tab", 1100],
    ['cards', 'edit', "build bar's card", 1100],
    ['rooms', 'view', 'room bar', 560],
  ]) {
    await p.setViewportSize({ width, height: 900 })
    await H((m) => window.__homescape.setMode(m), mode)
    await p.waitForTimeout(900)
    const sel = `[data-wheel-row="${row}"]`
    await p.$eval(sel, (el) => {
      el.scrollLeft = 0
    })
    const box = await p.locator(sel).boundingBox()
    const before = await p.$eval(sel, (el) => ({ left: el.scrollLeft, over: el.scrollWidth - el.clientWidth }))
    await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    // Let the camera settle after the window resize (it reframes), so only the wheel could move it
    let c0 = await cam()
    for (let i = 0; i < 20; i++) {
      await p.waitForTimeout(250)
      const c = await cam()
      const still = Math.abs(c.distance - c0.distance) < 1e-4
      c0 = c
      if (still) break
    }
    await p.mouse.wheel(0, 300)
    await p.waitForTimeout(400)
    const after = await p.$eval(sel, (el) => el.scrollLeft)
    const c1 = await cam()
    ok(before.over > 0 && after > before.left + 50 && Math.abs(c1.distance - c0.distance) < 1e-3, `A mouse wheel over the ${bar} row scrolls it sideways (${before.left} to ${Math.round(after)} of ${before.over} px), the camera does not zoom (distance ${c0.distance.toFixed(3)} to ${c1.distance.toFixed(3)})`)
  }
  await H(() => window.__homescape.setMode('edit'))
  await p.setViewportSize({ width: 1600, height: 900 })
  await p.waitForTimeout(500)
}

// Custom: phones and portrait tablets reach plan view from the More menu (the tool column shows from 1024 px)
{
  await p.setViewportSize({ width: 390, height: 844 })
  await p.waitForTimeout(500)
  const planState = () => p.evaluate(async () => (await import('/src/scene/camera.ts')).useView.getState().plan)
  const before = await planState()
  await p.click('#more-menu')
  await p.click('#plan-toggle-mobile')
  await p.waitForTimeout(900)
  const on = await planState()
  const polar = (await p.evaluate(() => window.__homescape.camera())).polar
  const closed = !(await p.isVisible('#plan-toggle-mobile'))
  await p.screenshot({ path: 'shots/plan-phone.png' })
  await p.click('#more-menu')
  const label = await p.textContent('#plan-toggle-mobile')
  await p.click('#plan-toggle-mobile')
  await p.waitForTimeout(600)
  ok(!before && on && polar < 0.2 && closed && /3D/.test(label) && !(await planState()), `On a phone the More menu switches to plan view and back (polar ${polar.toFixed(2)}, menu closed ${closed}, then "${label?.trim()}")`)
  await p.setViewportSize({ width: 1600, height: 900 })
  await p.waitForTimeout(500)
}

// Custom: Cancel in Edit puts back the plan from when Edit was opened; Undo brings the changes back
{
  const store = () => p.evaluate(async () => {
    const { useLayout } = await import('/src/model/layoutStore.ts')
    const s = useLayout.getState()
    return { json: JSON.stringify(s.layout), start: Boolean(s.editStart), mode: s.mode }
  })
  await p.evaluate(() => window.__homescape.setMode('view'))
  await p.evaluate(() => window.__homescape.setMode('edit'))
  await p.waitForTimeout(300)
  const before = await store()
  const disabledFirst = await p.isDisabled('#edit-cancel')
  // Two edits: an item moved 1 m and one deleted
  await p.evaluate(async () => {
    const { useLayout, activeLevel } = await import('/src/model/layoutStore.ts')
    const st = useLayout.getState()
    const items = activeLevel(st).items.filter((i) => i.kind !== 'door' && i.kind !== 'window')
    st.updateItem(items[0].id, { x: items[0].x + 1 })
    useLayout.getState().deleteItem(items[1].id)
  })
  await p.waitForTimeout(200)
  const edited = await store()
  await p.click('#edit-cancel')
  const stillEdited = (await store()).json === edited.json
  await p.click('#edit-cancel')
  await p.waitForTimeout(200)
  const after = await store()
  await p.keyboard.press(process.platform === 'darwin' ? 'Meta+z' : 'Control+z')
  await p.waitForTimeout(200)
  const undone = await store()
  ok(
    disabledFirst && edited.json !== before.json && stillEdited && after.json === before.json && undone.json === edited.json,
    `Edit > Cancel asks once more, then puts the plan back as it was when Edit opened; Undo brings the changes back (disabled with no changes ${disabledFirst}, first click kept them ${stillEdited})`,
  )
  await p.evaluate(() => window.__homescape.setMode('view'))
  ok(!(await store()).start, 'Leaving Edit forgets the plan Cancel would go back to')
}

// Custom: completing inner doors never puts a door between ground surfaces (no walls), nor on the street of a flat
{
  const r = await p.evaluate(async () => {
    const { connectRooms } = await import('/src/model/doors.ts')
    const room = (id, name, x, z, w, d, type) => ({ id, name, x, z, w, d, floor: 'wood', ...(type ? { type } : {}) })
    const level = {
      id: 'l', name: '', items: [],
      rooms: [room('a', 'Hall', 0, 0, 4, 4), room('b', 'Bedroom', 4, 0, 4, 4), room('c', 'Lawn', 0, 4, 8, 4, 'garden'), room('d', 'Pavement', 0, 8, 8, 2, 'garden')],
    }
    const where = (doors) => doors.map((d) => (d.z > 7.5 ? 'street-street' : d.z > 3.5 ? 'room-street' : 'room-room'))
    return { house: where(connectRooms(level)), flat: where(connectRooms(level, { apartment: true })) }
  })
  ok(
    !r.house.includes('street-street') && r.house.includes('room-room') && r.flat.length === 1 && r.flat[0] === 'room-room',
    `Completing inner doors leaves ground surfaces alone, and the street of a flat entirely (house: ${r.house.join(', ')}; flat: ${r.flat.join(', ')})`,
  )
}

// Custom: no outline or box around a device in View, on hover or click; Edit still outlines the selection
{
  await p.evaluate(() => window.__homescape.setMode('view'))
  const lamp = await p.evaluate(async () => {
    const { useLayout, activeLevel } = await import('/src/model/layoutStore.ts')
    const it = activeLevel(useLayout.getState()).items.find((i) => i.entityId?.startsWith('light.') && i.kind === 'pendant')
    return { id: it.id, ...window.__homescape.project(it.x, 2.1, it.z) }
  })
  const outlines = async () => (await p.evaluate(() => window.__homescape.perf())).outlines
  await p.mouse.move(lamp.x, lamp.y, { steps: 2 })
  await p.waitForTimeout(500)
  const hover = await outlines()
  await p.evaluate((id) => window.__homescape.select({ type: 'item', id }), lamp.id)
  await p.waitForTimeout(500)
  const view = await outlines()
  await p.screenshot({ path: 'shots/view-select.png' })
  await p.evaluate(() => window.__homescape.setMode('edit'))
  await p.waitForTimeout(500)
  const edit = await outlines()
  await p.evaluate(() => window.__homescape.select(null))
  await p.evaluate(() => window.__homescape.setMode('view'))
  await p.mouse.move(20, 450)
  ok(hover === 0 && view === 0 && edit > 0, `View draws no outline or box on hover (${hover}) or when a device is clicked (${view}); Edit outlines the selection (${edit} parts)`)
}

// Custom: room cleaning. The vacuum card picks several rooms and cleans them; the room card sends the vacuum to that room
{
  await p.evaluate(() => window.__homescape.setMode('view'))
  const found = await p.evaluate(async () => {
    const { useHa } = await import('/src/ha/store.ts')
    const { useLayout, activeLevel } = await import('/src/model/layoutStore.ts')
    const src = useHa.getState().source
    window.__calls = []
    if (!src.__spied) {
      const orig = src.callService.bind(src)
      src.callService = (d, sv, data) => (window.__calls.push([d, sv, data]), orig(d, sv, data))
      src.__spied = true
    }
    const lv = activeLevel(useLayout.getState())
    const vac = lv.items.find((i) => i.entityId?.startsWith('vacuum.') && i.kind === 'robotVacuum')
    const kitchen = lv.rooms.find((r) => r.areaId === 'kitchen')
    return { vac: vac?.id, entity: vac?.entityId, kitchen: kitchen?.id, mapped: lv.rooms.filter((r) => r.areaId).length }
  })
  await p.evaluate((id) => window.__homescape.select({ type: 'item', id }), found.vac)
  await p.waitForSelector('#vacuum-rooms', { timeout: 4000 }).catch(() => {})
  const chips = await p.$$eval('[data-vacuum-area]', (els) => els.map((e) => e.textContent))
  const idle = await p.textContent('#vacuum-clean-rooms')
  const disabled = await p.isDisabled('#vacuum-clean-rooms')
  await p.click('[data-vacuum-area="kitchen"]')
  await p.click('[data-vacuum-area="office"]')
  const two = await p.textContent('#vacuum-clean-rooms')
  await p.screenshot({ path: 'shots/vacuum-rooms.png' })
  await p.click('#vacuum-clean-rooms')
  await p.waitForTimeout(300)
  const after = await p.evaluate((id) => ({ calls: window.__calls.slice(), state: window.__homescape.entity?.(id)?.state }), found.entity)
  const sent = after.calls.find((c) => c[1] === 'clean_area')
  ok(
    chips.length >= found.mapped && disabled && /Pick/.test(idle) && /Clean 2 rooms/.test(two) && sent && sent[2].entity_id === found.entity && sent[2].cleaning_area_id.join() === 'kitchen,office',
    `The vacuum card lists its rooms (${chips.join(', ')}), cleans the picked ones in one go (${JSON.stringify(sent?.[2])})`,
  )
  await p.evaluate(() => (window.__calls = []))
  await p.evaluate((id) => window.__homescape.select({ type: 'room', id }), found.kitchen)
  await p.waitForSelector('#room-clean', { timeout: 4000 }).catch(() => {})
  await p.click('#room-clean')
  await p.waitForTimeout(200)
  const label = await p.textContent('#room-clean')
  await p.screenshot({ path: 'shots/room-clean.png' })
  const one = await p.evaluate(() => window.__calls.find((c) => c[1] === 'clean_area'))
  ok(one && one[2].cleaning_area_id.join() === 'kitchen' && /on its way/.test(label), `The room card sends the vacuum to that room (${JSON.stringify(one?.[2])}, then "${label?.trim()}")`)
  const hidden = await p.evaluate(async () => {
    const { useLayout, activeLevel } = await import('/src/model/layoutStore.ts')
    const r = activeLevel(useLayout.getState()).rooms.find((x) => !x.areaId)
    if (!r) return null
    window.__homescape.select({ type: 'room', id: r.id })
    return r.name
  })
  await p.waitForTimeout(200)
  if (hidden) ok(!(await p.isVisible('#room-clean')), `A room with no Home Assistant area has no Clean button (${hidden})`)
  await p.evaluate(() => window.__homescape.select(null))
}

await p.click('button[title="Controls and shortcuts"]')
await p.waitForTimeout(300)
ok(await p.isVisible('text=Left click + drag'), 'The help card shows the new controls')
await p.screenshot({ path: 'shots/controls.png' })
ok(errors.length === 0, `No page errors${errors.length ? `: ${errors.join(' | ')}` : ''}`)
await b.close()
console.log(failures ? `${failures} checks failed` : 'All checks passed')
process.exit(failures ? 1 : 0)
