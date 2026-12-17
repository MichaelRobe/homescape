# Homescape (custom): fork notes

A personal fork of [muratozturkdev/homescape](https://github.com/muratozturkdev/homescape) (GPL-3.0), customized for
one home. Read this before changing the fork; upstream's own rules are in `CLAUDE.md` and `DESIGN.md`.

## Branches and remotes

- `custom`: the fork's work, started from upstream tag `v0.5.0`. Releases are tagged here as `v<upstream>-custom.<n>`.
- `main`: kept identical to upstream `main`; never commit to it.
- Remotes: `origin` = MichaelRobe/homescape, `upstream` = muratozturkdev/homescape.
- GitHub Actions are turned off on the fork (upstream's workflows include a stats job that pushes).

To take an upstream release: `git fetch upstream --tags`, `git merge <upstream tag>` into `custom`, fix conflicts, then
release as below with the new upstream version in the tag.

## What is different from upstream

- **One-click lights** (`src/scene/ItemNode.tsx`, `CLICK_TOGGLES`): a mouse click in View toggles items whose quick
  target is a `light` or `switch`. Other domains keep upstream's behavior (the click opens the card).
- **Home Assistant app** (`homescape/`, `repository.yaml`): named "Homescape (custom)", sidebar title "Homescape+", and
  its Dockerfile builds this fork at the release tag (`HOMESCAPE_REPO`, `HOMESCAPE_REF`).

- **Ported furniture** (`src/scene/kit/custom.tsx`): ten kinds from the Home 3D model (`pullUpTower`, `dumbbells`,
  `footstool`, `bedBench`, `sideboard`, `drawerChest`, `consoleTable`, `netCabinet`, `ladderShelf`, `arcLamp`). Each is
  registered in `model/types.ts` (ItemKind), `model/catalog.ts` (CATALOG, OPTIONS, `FABRIC_COLORS`, `WOOD_COLORS`,
  LIGHT_KINDS for the lamp), `model/rules.ts` (SURFACE_Y), `scene/kit/registry.ts`, `ui/kindIcons.ts`, the arc lamp also in
  `scene/roomLights.ts` (SPEC) and `model/people.ts`; labels are translated in every `src/i18n/locales/*.json`
  (`npm run i18n:check`).
- **Styles** (`Item.style`, `OPTIONS[kind].styles`, a row of buttons in `ui/Inspector.tsx`): sofa `classic` | `boxy`, bed
  `classic` | `upholstered`. They stay the `sofa` and `bed` kinds on purpose, so people and pets keep using them; the
  drawing is in `scene/kit/furniture.tsx` (Sofa, Bed) with the new bodies in `custom.tsx`. Sofa and bed also take
  `Item.body` now (upholstery, frame).
- **custom.3 kinds** (also in `custom.tsx`, wired the same way): `donutLamp` (lit, `roomLights.ts` SPEC), `builtIn`
  (floor-to-ceiling cupboard: frosted sliding doors, one or two veneer doors; width and depth sliders), `hobUnit`
  (drawers, gas hob, chimney hood), `cisternLedge` (boxed cistern with shelf and mirror), `moonChair`, `bistroTable`,
  `presents`, `cubeShelf`.
- **More styles**, hooked in at the top of the upstream components with an early return (components that use hooks
  were split into a wrapper and a `...Base`, so switching style remounts cleanly): coffee table `oval` (pebble oak),
  dining table `oak`, chair `boucle`, toilet `wallHung`, washbasin `round`, nightstand `rattan`, pendant `drum` | `star`
  (paper star), plant `bird` | `calathea`, desk `sitStand`, rug `check`, bed `slatted`, kitchen counter `base` (no wall
  cabinets), presents `pile` | `single`, string lights `poles` | `railing` (custom.4, `kit/outdoor.tsx`); table lamp variant `mushroom`, Christmas tree variant `basket` (wicker skirt,
  star topper). A door takes a leaf color from `Item.body` (plan only, no card control).
- **custom.5 looks** (plan only, no card control yet): `Room.floorColor` (tints the floor texture), `Room.paint` (keyed
  like `Room.open`, `'*'` for every other wall; a thin painted skin on the room's face), `Room.tiles` (mosaic walls,
  `RoomMesh > mosaicMat`), `Room.railScreen` (an opaque railing screen), `Item.front` (kitchen counter door color). Door
  style `glazed`; window style `outerLeft` | `outerRight` (one curtain panel at that end); monitor style `ultrawide`;
  radiator style `cover` (`Item.len`); office chair frame from `Item.top`; round mirror diameter from `Item.len`; hob unit
  width (`RESIZABLE`, 0.62-2 m). Walk teleport takes `fov`, `eye` and `roll` (`fpsTeleport(x, z, yaw, pitch, opts)`), used
  by a private photo-matching script that renders the model from each reference photo's camera position.
- **custom.6** (`kit/custom.tsx`): kind `building` (Garden and balcony, `Building`: `Item.len` × `Item.len2`, floors in
  `Item.variant`, brick `Item.body`; style `cut` draws only the floors below a flat, no roof). `model/apartment.ts >
  homeRoom` keeps street rooms of a flat out of the room bar, the panel's room list and view mode names. Plan-only styles:
  sliding door `balcony` (`devices.tsx > BalconyUnit`), plant `bird` and `calathea` redrawn (curved leaf `ShapeGeometry`
  with a canvas vein texture), chair `boucle` redrawn (a stretched `TubeGeometry` band), round mirror with `Item.len` gets a
  flat ring frame, standing mirror `lean`, bathtub `panel`, shower `alcove`, drawer unit `bamboo`, trash bin `box`, robot
  vacuum `station`.
- **custom.7**: `useView.exterior` (`homescape-exterior`, map controls `#exterior-toggle`, phone menu
  `#exterior-toggle-mobile`, flats only): off, `Scene > Levels` skips a flat's street rooms and draws only
  `homePart(level).items`, and the facade, street life, street room names and street lights (`RoomLightSync`) go too.
  `model/apartment.ts > framedRooms` (a flat's own rooms) is what `CameraRig` and `HomeFlight` frame, so the orbit target
  is the flat. Under a flat `StreetLife` turns off `castShadow` on its actors and never calls `markShadows`. Checks in
  `check:apartment`.
- **custom.8**: `kit/block.tsx` (`blockFace` moved here; `HostBlock` for `Building` style `host`: full height, about
  12 m segments, each with a lower part and an upper part from the flat's floor that sinks when a ray from the camera to
  points spread over `framedRooms` crosses it; test hook `hostDebug`). `scene/Apartment.tsx` draws the flat's openings
  (`runOpenings`) and balconies (`balconyStack`) on every floor below. `EditLayer > Ground` takes `shadows`, off when a
  flat's surroundings are hidden. `BuiltIn` doors are 2.12 m with an optional `Item.style` 'left' / 'right'. Check in
  `check:apartment`.
- **custom.9**: `BuiltIn` door and double variants draw a hollow closet (5 cm side, back and front walls, a header over
  the door frame; 4 cm frame under 0.8 m wide). `decor.tsx > MousePad` reads `Item.len`, `Item.len2` and `Item.body`
  (plan-only).
- **custom.10**: Christmas tree light shows. `model/treeShow.ts` reads the first bound entity with a `colours` attribute
  (`motion`, `speed`, `show` 'design' for per-bulb colours bottom to top) and `bulbAt` gives each bulb's colour and level
  over time; `household.tsx > ShowLights` draws 130 (220 on tall trees) bulbs on the cone outline as one InstancedMesh,
  animated through `useAmbient` only while the show moves; `roomLights.ts` lights the room in the show's average colour.
  `Controls.tsx > swatchesOf` / `SwatchSelect`: a select with a `swatches` attribute (option to a colour or a list of
  colours) is a grid of buttons, shown open in `Bindings.tsx > BindingSummary` even though selects count as readings.
- **custom.11**: responsiveness. The quick pill is centered above its item's screen box (`quickState.ts > placePill`
  ignores the pointed spot; it only widens while open, so it does not jump when the state text changes). Leaving the item,
  the pill stays while the cursor is in the corridor between item and pill (`inCorridor`); items crossed on the way take
  it only after `DWELL_MS`. A mouse click toggles lights and switches without pinning the pill, and a tap on a pinned
  pill's own item keeps it (`quickPress`). On touch a 450 ms hold on an item opens its card without toggling
  (`ItemNode > startLongPress`). Commands show their result at once: `store.ts > predict` lays the expected state over
  the real one until Home Assistant reports a new state, the command fails or 4 s pass (`actions.ts` predicts toggles,
  brightness, colour, temperature, HVAC mode, fan speed, number and select). `ha/sceneEntities.ts > useSceneEntities`
  gives the scene (`Scene`, `People`, `Pets`, `Weather`) entities that ignore reports from sensors no item binds, so a
  live home's once-a-second sensor readings no longer recompute room lights and redraw the scene; `App` reads entities
  only while there is no plan. Checks in `check:pill`.
- **custom.12**: a prediction now waits until Home Assistant reports what it expects (`store.ts > confirms`, with a
  margin for brightness, kelvin and rgb) and keeps reporting it for `SETTLE_MS`, so quick clicks do not flicker when the
  expected state passes by on the way; `toggle` sends `turn_on` / `turn_off` for on/off domains. An off dimmable light
  keeps its pill slider greyed at `lastBrightness` (`QuickActions.tsx > QuickSlider dim`). Checks in `check:pill`.
- **custom.13**: `store.ts > HA_PROXIED`: a production build with `HA_URL` set (its origin proxies Home Assistant's
  paths, e.g. a homelab name for a wall tablet) defaults to live and signs in on boot like `servedByHomeAssistant`,
  unless `ConnSettings.chosen` (sample home picked in the dialog, or signed out). Dev builds are unchanged.
- **custom.14**: `layoutStore > editStart / cancelEdits` (the plan when Edit opened, per home, renewed by `switchHome`,
  `addHome`, `clearAll` and plans arriving through sync; Cancel is one undo step), `EditToolbar #edit-cancel`.
  `doors.ts > connectRooms(level, { apartment })` skips edges between two ground surfaces (type garden) and, in a flat,
  every ground surface. `TopBar #plan-toggle-mobile` in the More menu. Checks in `check:controls`.
- **custom.15**: room cleaning through Home Assistant's `vacuum.clean_area` (`VacuumEntityFeature.CLEAN_AREA` 16384).
  `ha/vacuumAreas.ts`: `HaSource.vacuumAreas(ids)` reads each vacuum's mapped areas (live: `config/entity_registry/get`,
  `options.vacuum.area_mapping`; demo: every snapshot area), loaded when a card needs it and again after 15 s.
  `Controls > VacuumRooms` (area chips named after the plan room bound to the area, `#vacuum-clean-rooms`),
  `Inspector > RoomClean` (`#room-clean`, when `Room.areaId` is mapped). `actions.ts > cleanAreas`. Checks in `check:controls`.
- **custom.16**: `ItemNode`: `ItemSelection` only in Edit (and the walk's aim), so View draws no outline, box or footprint
  on hover or click. `People` (`Crowd`) and `StreetLife` (`Street`) animate at the ambient rate through
  `ambientEnter/Leave` (lite mode too) instead of `state.invalidate()` every frame, shadows every other frame through
  `markShadows(n, request = false)`. `roof.ts > mergePlanar`: coplanar grid cells become one polygon per face (every grid
  point on the outline kept, so no T-junction specks), triangulated with `ShapeUtils`; the fascia still uses the fine grid.
  `dev/sceneProbe > itemObject` also returns the drawn box `center`. `check:world` runs again on Windows (Control+A / K) and
  checks the card on a sensor (a mouse click toggles lights since custom.11). Check in `check:controls`.
- **custom.17**: wall tablet layout. `ui/wallState.ts` (`useWall`: `on` in `homescape-wall`, `?wall=1` / `?wall=0`;
  `idle`), `ui/WallLayout.tsx` (`WallBar` header `#wall-bar` with `HomeSwitcher`, `FloorSwitcher`, chips, clock,
  `#wall-dashboard`, `WallMenu` `#wall-menu-open` / `#wall-menu`; `WallViewButtons` `#wall-plan`, `#wall-home`; zoom only
  for `pointer-fine`), `RoomBar wall` (`#wall-dock`). App renders it in View when on (not in Edit or the walk).
  `panelState`: `override` (the wall layout shows the card only for a selection without touching the remembered open
  state; `panelOpen()`), Inspector has no overview there. `ui/wallIdle.ts > useWallIdle`: 30 s (`IDLE_MS`) without
  pointer, wheel or key: an outside `pointerdown` plus `homescape:quiet` close popups (SearchPalette listens), selection,
  pill and cabinet doors cleared, Dashboard and walk end, `request({ kind: 'house' })`, `frame.ts > calm` stops the
  AmbientTicker, `body[data-wall-idle]` fades `.wall-fade`. `MapControls` exports `Help` and `PeoplePanel` (className).
  Test hooks `wall(on?)`, `wallSleep()`. Suite `check:wall`.
- **custom.18**: `WallLayout > WallRail` (`#wall-rail`, `RAIL_W` 232 px, rooms `#wall-rooms`) replaces `WallBar`, the
  dock and `WallViewButtons` when `wallState > RAIL_QUERY` matches (`useRailFits`: at least 1024 px wide and 6:5).
  `panelState.rail` (`setRail` from App; `railShown()`) adds the column to `panelSpace` and `--panel`; `camera.ts >
  fit` uses small margins there (no bars above or below) and `panelOffset` drops the vertical bias; `CameraRig` frames
  again when the column comes or goes. `quickState > placePill` keeps the pill in the full height with the column.
  `HomeMenus` menus open to the left inside it; `PopChip` takes a `place`.
- **custom.19**: `WallRail` is a floating panel (`RAIL_W` 240, `RAIL_SPACE` with its 12 px margin): clock, `WeatherLine`
  (`SunTime`), readings (`#wall-lights`, `Presence`), `#wall-alerts` (`AlertCard`, `data-alert`, `data-tone`),
  `#wall-now` (`NowCard`, `data-now`, one `data-now-action`), `#wall-scenes` while not busy, `#wall-lights-off` after
  sunset, `RailRooms` as a two-column grid (`#wall-rooms`, `#wall-rooms-more` folds dark rooms while busy and unfolds on
  `homescape:quiet`), then plan, whole home, Dashboard. `WallMenu places` holds the home and floor switchers. The rules
  live in `ui/wallFeed.ts` (`buildFeed`, `useWallFeed`, from HA states only: `vacuumRoom` from `current_segment` +
  `rooms` or `current_room`, matched to a plan room by name, HA area or containment; media de-duplicated per device
  through the new optional `HaRegistry.entityDevice`). Resting shows `RestCard` (`#wall-rail[data-rest]`) and sets
  `panelState.railRest` with no rail width: `CameraRig` frames the whole width on rest and only reoffsets on waking.
- **custom.20**: on the wall layout a room tile (`RailRooms`) or dock button (`RoomBar wall`) that is already selected
  clears the selection and requests the whole home (`aria-pressed` on both).
- **custom.21**: `RestCard` and `panelState.railRest` are gone: the panel keeps its place and stays clear while idle
  (no `.wall-fade`). With `usePanel.rail` the Dashboard (`#dashboard[data-wall]`) is a `glass` panel `inset-3
  rounded-[22px]` inside the overlay (which already stops at `RAIL_SPACE`); `index.css` flattens its inner `.glass` cards.
- **custom.22**: `frame.ts > calm.covered` (set by `Dashboard` while mounted, every layout) stops the AmbientTicker under
  the Dashboard; `CameraRig` holds panel reoffsets while `useView.dashboard` and applies one on close. `#dashboard[data-wall]`
  is opaque (`color-mix` of `--surface-solid` and `--ground`, no backdrop filter, `overscroll-behavior: contain`) with a
  `::-webkit-scrollbar` thumb whose track has a 22 px margin; none on `pointer: coarse`.
- **custom.29**: `ui/SpeakerCard.tsx`, the "Now" media card opened in place (`WallPanel` `openNow`, one at a time,
  folded on `homescape:quiet`). Each control goes to the first of the player, its device twins, then its account twin
  that has the feature (`players.ts > MP`, `supports`); "Play on" joins through a twin with the grouping feature
  (`actions.ts > mediaJoin`, `mediaUnjoin`; demo source imitates both), targets are other groupable non-group players,
  one per device; "Move to" is the account twin's `source_list` (`select_source`). Test hook `setRegistry` (demo only).
- **custom.28**: `HaRegistry.serviceEntities` (live source: entities of devices with `entry_type: 'service'`);
  `players.ts > accountPlayers`; `wallFeed > mediaNow` and the Dashboard (Now playing, devices not in the plan) leave
  them out.
- **custom.27**: `RailRooms` folds by measured space (ResizeObserver on its box; `TILE_H`, `TILE_GAP`, two per row)
  instead of the `busy` flag; folded order: selected and attention rooms (always shown), lit, the rest. `playerTwins`
  also joins a player whose `source` is another player's name (Spotify Connect).
- **custom.26**: `ha/players.ts`: `playerTwins` (media players joined by HA device or by name; Cast and Music Assistant
  register one speaker as two devices with one name) and `onePerDevice` (bound first, then playing, then titled).
  Used by `wallFeed.ts > mediaNow` and `Dashboard` (Now playing; devices not in the plan leave out a player whose twin is
  bound, and list twins once).
- **custom.25**: `WallLayout > WeatherLine` is a button (`#wall-weather-line`) toggling `useWeatherPref.off`; Lucide
  `CloudOff` while off.
- **custom.24**: `WallLayout > WallMenu side`: in the right-hand panel the menu and its sub-panels are portalled to
  `document.body` at the detail card's place (`SIDE_POP`: top 16, right `RAIL_SPACE + 16`, `--panel-w`); `useOutside`
  takes the portal as a second inside ref; opening it clears the selection. The home and floor switchers sit outside the
  menu's scrolling part (the overflow clipped the home list); `HomeMenus` trigger widths key on `#wall-menu`.
  `ha/weather.ts`: `off` in `useWeatherPref` (`homescape-weather-off`) and `sceneWeather()`, used by `scene/Weather.tsx`
  and `audio/SoundScape.tsx` (clear while off, a preview still shows); the UI keeps `useWeather`. Menu tile
  `#wall-weather`, picker row `data-weather-sky="off"`. `wallFeed.ts > deviceRooms`: rooms with a bound item, a light or
  a temperature or humidity reading; `RailRooms` and `RoomBar wall` show only those (plus the selected room).
- **custom.23**: `Scene.tsx` has no `AdaptiveDpr`, `regress` or `performance.min`: the resolution stays at its DPR while
  the camera moves. `RoomMesh` and `Human` are wrapped in `memo` (Scene > Levels re-renders on every HA change; their
  props are stable). `humanModel.ts > sphereFor` picks the sphere detail by part size in `bake` (24 x 16 from 0.1 m, then
  18 x 12, 14 x 10, 10 x 7), cylinders at most 18 segments, rings 6 x 28. `kit/Static.tsx > Static` merges its
  children's meshes into one mesh per material and shadow flags after each render (signature check), takes the
  originals off every layer (`userData.staticOrig`; `Selection > solidMeshes` skips them) and skips nested `Static`
  groups and `userData.staticOut`; used by the radiator (both styles), the hinged door's frame and leaf, the bird of
  paradise and calathea plants, the tower computer's case and each case fan's rotor.
- `D:/homelab/home3d/to_homescape.py` converts the Home 3D model straight into these kinds, adjusted to the photos in
  `D:/homelab/home3d/photos` (private, not in this repo).

The plan format and storage keys are unchanged, so a plan saved by upstream opens here and the other way around (until
custom item kinds are added: upstream cannot draw those).

## Building

Needs Node 22.13 or newer; the PC's system Node is older. A portable Node 22 sits in `.tools/node` (git-excluded through
`.git/info/exclude`; re-download from nodejs.org and check SHASUMS256 if it is gone). Put it first on PATH:

```bash
export PATH="/d/homelab/homescape/.tools/node:$PATH"
npm ci && npm run typecheck && npm run lint && npm run i18n:check && npm run build
```

Dev server: `homescape-dev` in `D:/homelab/.claude/launch.json` (port 5190, demo data). Regression suites run against it
(`node tools/<name>-check.mjs`, system Chrome). On v0.5.0 these fail already in this environment, so ignore them:
check:home "⌘Z undoes the size and the items", "The mini palm cannot go on the floor", "The armchair behind the wall
cannot be clicked"; a few others (walk stairs, computer chair) fail now and then from timing.

Without the portable Node, build in a container instead:

```bash
docker run --rm -v "$PWD":/src -w /src node:22-alpine sh -c "npm ci && npm run typecheck && npm run build"
```

## Releasing to Home Assistant

1. Raise `version` in `homescape/config.yaml` and `HOMESCAPE_REF` in `homescape/Dockerfile` to the new tag, and add a
   `homescape/CHANGELOG.md` entry.
2. Commit on `custom`, tag (`git tag v0.5.0-custom.<n>`), push the branch and the tag.
3. In Home Assistant, Settings > Apps shows the update (or check for updates); updating rebuilds the app from the tag.
   Auto-update stays off.
