# Changelog

## 0.5.0-custom.29

- **Speaker controls in the side panel:** tap a speaker in "Now" and it opens in place: artwork, title and artist,
  where it plays from (via Spotify and the account), progress, previous / play / next, volume and mute. "Move to" sends
  Spotify to another of its devices or groups; "Play on" adds other speakers (players that can group, such as Music
  Assistant's) and a second tap takes them out. Tap the title to fold it; resting folds it too.

## 0.5.0-custom.28

- **Accounts are not devices:** a Spotify account (and any other player that Home Assistant files as a service rather
  than a device) no longer shows in the side panel's "Now", the Dashboard's Now playing or its list of devices not in
  the plan. What it plays on a speaker in your home still shows on that speaker.

## 0.5.0-custom.27

- **Room tiles use the space there is:** the side panel used to fold dark rooms behind "N more" whenever two things
  were going on, even with plenty of room left. Now every room shows while it fits, and only when the panel runs out of
  space do the rest fold (the selected room and rooms that need attention always show, lit rooms come next).
- **Spotify shows once:** a Spotify player playing on a speaker in your home is now the same card as that speaker,
  instead of a second card with the same song.

## 0.5.0-custom.26

- **Each speaker and TV shows once:** when two integrations add the same speaker or TV (Google Cast and Music
  Assistant, for example), the side panel's "Now", the Dashboard's Now playing and its list of devices not in the plan
  used to show it twice. Players with the same device or the same name now count as one, and the one in your plan is
  shown, under its name there.

## 0.5.0-custom.25

- **Weather off from the panel:** on a landscape tablet, tapping the weather at the top of the side panel now turns the
  weather in the 3D home off and on (the same switch as Weather in the menu). While it is off a crossed-out cloud shows
  next to the temperature.

## 0.5.0-custom.24

- **Menu beside the side panel:** on a landscape tablet the menu (the three dots) now opens next to the panel, where a
  room or device card opens, instead of on top of the panel. The home and floor lists inside it open in full; the home
  list used to be cut off.
- **Weather can be turned off:** a Weather switch in the menu, and "No weather in the scene" in the weather picker, stop
  rain, snow, clouds, fog and their sounds in the 3D home. The panel still shows the real weather. The choice is
  remembered on that screen.
- **Rooms without smart devices are left out:** on the wall layout a room with no device, light or sensor (a bathroom
  with nothing in it) no longer gets a tile in the panel or the dock. It still shows while it is selected.

## 0.5.0-custom.23

- **No more blur when the view moves:** clicking a room or device, gliding to it or turning the home used to drop the
  picture to a lower resolution for a moment, which showed as a blur. The home now stays sharp the whole time.
- **Smoother with a live Home Assistant:** each change from Home Assistant no longer redraws every room, wall and
  person in the home, only what changed, so the short stutters on updates are about half as long.
- **Lighter people and furniture:** the people at home and in the street are drawn with about a third fewer triangles
  (they look the same), and doors, radiators, the potted plants and desktop computers are drawn in a few pieces instead
  of dozens, so there is less to draw every frame.

## 0.5.0-custom.22

- **Dashboard scrolls smoothly on a tablet:** the 3D home no longer keeps animating (films, mist, people, traffic)
  underneath while the Dashboard is open, and the camera no longer shifts under it as it opens; together with the blur
  behind it, that redrew the whole screen many times a second while you scrolled. On the wall layout the Dashboard is
  now an opaque panel (it looks the same) with no blur behind a scrolling sheet.
- **Scrollbar:** on the wall layout the Dashboard's scrollbar is a slim rounded bar that keeps clear of the rounded
  corners, and it is hidden on touch screens, where a finger scrolls.

## 0.5.0-custom.21

- **Wall tablet layout, resting:** the side panel now stays open and fully visible while the wall rests, so the time,
  what needs attention and what is running stay readable from across the room. Pop-ups, the room card and the Dashboard
  still close after 30 seconds, and the view goes back to the whole home.
- **Dashboard on the wall layout:** beside the side panel the Dashboard floats the same way, a rounded glass panel with
  the same margins, its cards flat tiles like the panel's, instead of a full-screen sheet that stopped short of it.
  The Dashboard button shows when it is open.

## 0.5.0-custom.20

- **Wall tablet layout:** tapping a room that is already open closes its card and takes the view back to the whole
  home, in the side panel and in the room dock on portrait tablets.

## 0.5.0-custom.19

- **Wall tablet layout, a floating panel that shows what is happening:** on a landscape screen the right-hand column is
  now a rounded panel floating over the home. From the top: a large clock with the weather and the next sunset or
  sunrise; lights on, average temperature, humidity and who is home; then what needs attention and what is running now.
- **Attention:** a robot vacuum that is stuck (with a Locate button so it beeps), a leak, smoke, gas or CO sensor, a
  triggered alarm, a door or window left open for more than 5 minutes, batteries below 20% (not phones or robots, which
  charge themselves) and plan devices that dropped off the network, red, amber or grey by how urgent they are.
- **Now:** up to four things running for a while that you may want to stop, each with one button: media playing (one
  card per device, even when the same TV shows up through several integrations; paused stays for 10 minutes), the
  robot vacuum cleaning (the room it is in, minutes, battery), a mower, heating or cooling, a timer, a Home Assistant
  backup. Lights, plugs and fans are not listed: the rooms show them.
- **Rooms as tiles:** two columns of equal tiles with a dot when lit and "N on", the temperature or Off. While a lot is
  going on, dark rooms fold into "N more". Scenes show as buttons while little is going on, and after sunset "All
  lights off" appears while any light is on. Home and floor moved into the menu.
- **Resting:** after 30 seconds untouched the panel shrinks to a small card with the time, the weather and what is on,
  and the home takes the whole screen; a touch brings the panel back.

## 0.5.0-custom.18

- **Wall tablet layout, landscape:** on a landscape screen (1024 px wide or more) every control moves into one column on
  the right: the clock and the menu, home and floor, the state chips, the rooms as a list, then Dashboard, plan view and
  whole home. Nothing sits above or below the home any more, so it gets the full height of the screen: a long, narrow
  plan in plan view is much larger. The home is framed in the space beside the column, and a room's card opens beside
  it. Portrait tablets and phones keep the slim bar on top and the room dock.

## 0.5.0-custom.17

- **Wall tablet layout (optional):** a layout for a tablet on the wall, turned on with the tablet button in the top bar
  (or More on small screens), or with a link ending in `?wall=1`. The home fills the screen; one slim bar holds the home
  and floor menus, lights, temperature, weather, doors and security as small chips, a clock, Dashboard and a menu with
  every other control (modes, plan view, roof, inner walls, room names, people, search, sound, theme, lite mode,
  language, fullscreen, connection, help). Rooms sit in a dock at the bottom, plan view and whole home at the bottom
  right, and the card floats in only while something is selected. Edit and the walk use the standard layout. "Standard
  layout" in its menu switches back; the standard layout stays the default everywhere else.
- **Rests when nobody is using it:** after 30 seconds without a touch the wall layout closes menus, pop-ups, the card
  and the Dashboard, ends a walk, closes cabinet doors, glides the camera back to the whole home (in 3D or plan view,
  whichever was on), pauses animations like lite mode and fades its bars. The next touch wakes it.

## 0.5.0-custom.16

- **No blue box in View:** hovering or clicking a device no longer draws an outline, box or footprint around it; the pill
  and the card say what you picked. Edit mode still shows them for moving and sizing.
- **Smoother and lighter:** people walking around the home and traffic on the street now animate at 24 frames a
  second like the other animations, instead of redrawing the whole scene as fast as the screen allows. On a plan with a
  street the scene used to keep the main thread fully busy all the time; now about a third, and much less in lite mode.
  Their shadows update every other frame.
- **Lighter roof:** flat roof faces are drawn as single shapes instead of 5 cm tiles (a small house went from about
  350,000 to 130,000 triangles drawn), with no visible change.

## 0.5.0-custom.15

- **Room cleaning:** the robot vacuum's card lists its rooms; pick one or several and press Clean. A room's card has a
  Clean this room button that sends the vacuum there. Uses Home Assistant's own room cleaning (2026.x, `vacuum.clean_area`),
  so it works with any vacuum integration that supports it. Map the vacuum's rooms to areas once in Home Assistant (the
  vacuum entity's settings, Map vacuum segments to areas), and bind your plan rooms to those areas.

## 0.5.0-custom.14

- **Cancel in Edit:** a new X button under Undo and Redo puts the plan back exactly as it was when you opened Edit
  (tap twice to confirm). Undo brings the changes back.
- **No more floating doors:** "Complete the inner doors" no longer puts doors between ground surfaces such as lawns,
  roads and pavements, which have no walls, and in a flat it leaves the street below alone.
- **Plan view on phones:** the More menu has a Plan view / 3D view row (the tool column with the plan button only
  shows on screens 1024 px and wider).

## 0.5.0-custom.13

- **Own address for tablets:** a build made with `HA_URL` and served behind a proxy that passes Home Assistant's
  paths through on the same address now signs in to Home Assistant by itself instead of opening the sample home
  (unless the sample home was picked by hand). The connection dialog no longer calls it a development server.

## 0.5.0-custom.12

- **No flicker on quick clicks:** clicking a light several times quickly now switches it exactly as many times, with no
  flashing while the device catches up, and it ends in the state shown. Lights and switches get an explicit on or off
  instead of a toggle, so two quick clicks can no longer both turn a light off.
- **Brightness slider stays when off:** an off light keeps its brightness slider, greyed out at the last level, so the
  quick pill keeps its size. Dragging it turns the light on at that level.

## 0.5.0-custom.11

- **Instant controls:** switching a light or device on or off, and moving a brightness, colour, temperature or speed
  control, shows the result at once instead of waiting for the device to answer. If it never answers, the real state
  comes back after a few seconds.
- **A steadier quick pill:** it sits centred above its item wherever the cursor is, stays open while you move to it, and
  no longer closes and reopens when you click the item again.
- **Hold for details on touch screens:** holding a finger on an item opens its card without switching it.
- **Smoother with a live home:** sensor readings that no item shows no longer redraw the 3D view.

## 0.5.0-custom.10

- **Christmas tree light shows:** bind an entity that describes the real lights (a `colours` list, a `motion` such as
  spiral, stripes, flow, marquee, sparkle or meteor, and a speed) and the tree's bulbs play the same show: a light string
  spiralling round the branches, moving in its colours. Per-bulb designs show their colours from bottom to top, a
  plain colour lights every bulb, and the room takes the show's colour.
- **Scene and colour buttons:** a bound select with colour swatches (a `swatches` attribute) is shown open on the card
  as buttons, each with its colours, so scenes and static colours are one tap away.

## 0.5.0-custom.9

- **Built-in cupboards are closets:** a built-in cupboard with hinged doors is now a small walled space, open from
  above, instead of a solid block up to the ceiling. In the doll's house view it reads like the cupboards on a floor
  plan, and anything hung inside it shows. Narrow cupboards get a slimmer frame, so the door fills the front.
- **Desk mats:** a plan can give a mouse pad its own size and colour, for a large desk mat.

## 0.5.0-custom.8

- **The flat's own block, whole:** a block drawn with the new host style stands at full height with its roof, like the
  blocks around it, and is cut away like a doll's house. It is split into segments about 12 m long. A segment that would
  hide part of the flat from the camera sinks to the flat's floor, showing a cut top. It rises again as you rotate away.
- **The building under a flat matches the flat:** the floors below repeat the flat's own windows and glazed doors on each
  side instead of a window every 1.6 m. They also repeat its balconies, each with a slab and railing. Brick, with a
  rendered ground floor.
- **No floating flat:** with the surroundings hidden, the ground no longer shows the flat's shadow.
- **Fixes:** a plant's soil no longer flickers in stripes against the pot rim. Built-in cupboard doors are as tall as the
  room doors beside them, and can sit at one end of the cupboard.

## 0.5.0-custom.7

- **Surroundings on and off:** a flat gets a trees button in the map controls (and a row in the phone menu) that hides or
  shows its surroundings: the street, the neighbouring blocks, the facade below, street lamps and street life. The choice
  is remembered.
- **The camera stays on the flat:** Whole home, the first view and the flight between homes frame the flat itself, so
  rotating turns around the flat instead of the middle of the street.
- **Lighter street:** under a flat, passing cars and walkers no longer redraw every shadow on each frame; walkers keep
  their soft shadow. A large street now costs about a fifth more to draw than the flat alone.

## 0.5.0-custom.6

- **Apartment blocks for the street:** a new Apartment block item (Garden and balcony) draws a neighbouring block: width,
  depth and 2 to 5 floors on the card, white render on the ground and top floors with brick between, a window per bay and
  floor, a dark fascia and a low grey metal roof. Under a flat, the street's lawns, paths and car parks no longer crowd
  the room bar, the room list or the room names.
- **Balcony glazing as one unit:** a sliding door style draws a three-pane white uPVC unit whose middle pane is a door
  that swings in when it opens, with curtains gathered on a black rod.
- **New models:** a bird of paradise with long paddle leaves and a calathea with arching blotched leaves, a bouclé dining
  chair with a raised band that drops to the arms, a flat oak frame on the round mirror, a leaning floor mirror with
  rounded corners, a white panel bath with a bamboo tray, an alcove shower with sliding glass doors and an electric
  shower, an open bamboo bathroom shelf, a robot vacuum base station, and a black lidded box bin. These are styles in the
  plan file; the cards have no control for them yet.

## 0.5.0-custom.5

- **Closer to the real flat:** a tiled-wall finish for bathrooms (small mosaic squares), floor tints, painted feature
  walls and a dark privacy screen on balcony railings. These come from the plan file; the cards have no control for them yet.
- **Glazed balcony door:** a door can be a white uPVC frame with a full glass pane; curtains can hang as one panel
  gathered at a window's outer end.
- **New looks:** a curved ultrawide monitor, a white-framed office chair, a white radiator cover, a larger round mirror
  (diameter on the plan), a wide hob unit with steel doors, drawers and a wood splashback, kitchen cabinets with their
  own door color, a deep drum basin with a chrome tap, and a slimmer bouclé dining chair with placemats on the oak table.

## 0.5.0-custom.4

- **String lights along a railing:** a new Style on the string lights card hangs a strand of small fairy lights along a
  balcony handrail, without poles; it lights the balcony from rail height.
- The moon chair has a white frame.

## 0.5.0-custom.3

- **New items:** donut table lamp (Lights; lies flat, glows in its light's color), built-in cupboard (frosted sliding
  doors, or one or two veneer doors, floor to ceiling, width and depth on the card), hob unit with drawers, gas hob and
  chimney hood, boxed cistern ledge with shelf and mirror, moon chair, bistro table, presents, cube shelf.
- **More styles on the card:** pebble oak coffee table, rounded oak dining table, bouclé dining armchair, wall-hung toilet,
  round basin, dark wood and rattan nightstand, drum and paper star pendants, bird of paradise and calathea plants,
  sit-stand desk, shaggy checked rug, slatted pine bed, mushroom table lamp, kitchen counter without wall cabinets, a
  single big present, and a Christmas tree in a wicker skirt with a star on top.
- Sideboard redrawn (four doors with an open oak cubby), boxy sofa can have a chaise end, the arc lamp base is navy, and
  a door can take a leaf color from the plan.

## 0.5.0-custom.2

- **Furniture from the Home 3D model**, redrawn in Homescape's style: pull-up tower and dumbbells (Furniture), footstool,
  bed-end bench, sideboard (top at 0.78 m), chest of drawers (like IKEA RÅDMANSÖ), hall console table, network cabinet
  (its status light follows a bound plug or ping sensor), ladder shelf, and an arc floor lamp (Lights) that lights the
  room from its shade. Each has a color choice on its card.
- **Sofa and bed styles:** a new Style row on the card. The sofa can be Classic or Boxy modular (like IKEA VIMLE, with
  scatter cushions and a throw); the bed Classic or Upholstered (tall channel-tufted headboard, oak legs, layered
  cushions). Both now take a fabric or frame color. People still sit and sleep on them, and the headboard light works
  with either bed.
- Upstream Homescape does not know these kinds or styles: open plans that use them in this build only.

## 0.5.0-custom.1

Custom build (fork MichaelRobe/homescape, branch `custom`), based on 0.5.0. See FORK.md.

- **One-click lights:** in View, a mouse click on an item bound to a light or a switch toggles it, as a tap does on
  touch. Locks, covers, alarms and other devices still open their card. The hover pill and its Details arrow are
  unchanged.

## 0.5.0

- **Garden lights** ([#17](https://github.com/muratozturkdev/homescape/pull/17)): mushroom, contemporary LED, tiered and
  pagoda models, an adjustable fixture height and width, six colors, a spotlight tilt and a power source. A solar light
  with no entity turns on by itself at night.
- **Outdoor wall lights** ([#16](https://github.com/muratozturkdev/homescape/pull/16)): traditional, modern and
  farmhouse lanterns, a gooseneck, an up/down sconce and a bulkhead, with a fixture color. They also hang on the outside
  of a house wall with no garden in front and light the outside around them.
- **Camera mounts** ([#14](https://github.com/muratozturkdev/homescape/pull/14)): a camera goes on a tree trunk, a fence
  or a gate post as well as a house wall, and follows its support when it moves.
- **Utility light** ([#13](https://github.com/muratozturkdev/homescape/pull/13)): a ceiling tube light for garages and
  workshops, fluorescent or LED, with an adjustable length and an optional diffuser cover.
- **Rowing machine** ([#11](https://github.com/muratozturkdev/homescape/pull/11)) for the home gym.
- **Tree height** ([#12](https://github.com/muratozturkdev/homescape/pull/12)): 0.8 to 8 m for every tree.
- **Openings in half walls** ([#15](https://github.com/muratozturkdev/homescape/pull/15)): a doorless opening can go
  into a half-height wall.
- **Apartment mode**: the plan's gardens, roads, sidewalks and parking, and what stands on them, are drawn down on the
  street below the flat. Balconies and terraces stay with the flat and get a railing toward the street.

## 0.4.0

- **Kitchen island** ([#9](https://github.com/muratozturkdev/homescape/pull/9)): 1.2 to 3.6 m long, with a seating
  overhang for bar stools and an optional built-in sink and dishwasher.
- **L-shaped sectional sofa** ([#10](https://github.com/muratozturkdev/homescape/issues/10)), left or right corner,
  with an adjustable second arm.
- **U-shaped stairs** ([#10](https://github.com/muratozturkdev/homescape/issues/10)) with a half landing, and walls
  along the stairs that furniture and wall items can use.
- **Tall kitchen cabinet** ([#10](https://github.com/muratozturkdev/homescape/issues/10)): pantry, oven and microwave,
  or fridge column.
- **Blender** ([#10](https://github.com/muratozturkdev/homescape/issues/10)): the contents spin while it is on.
- **Garage door width** ([#10](https://github.com/muratozturkdev/homescape/issues/10)): 2.2 to 5.5 m, with a Double
  garage door card.
- **Christmas tree** ([#8](https://github.com/muratozturkdev/homescape/pull/8)): a height from 0.6 to 5 m, in a pot or
  planted outdoors.
- The item search finds types and English names too (Ottoman, Rice cooker).
- The room bar scrolls with a mouse wheel.

## 0.3.1

- **Wall openings**: a passage with no door, 0.6 to 4 m wide, at door height or up to the ceiling. Put one or more in a
  wall to leave only part of it standing; people, pets, light and walk mode pass through.
- The build bar's category tabs and item cards scroll with a mouse wheel.

## 0.3.0

- **Kitchen islands** ([#6](https://github.com/muratozturkdev/homescape/issues/6)): counters, the stove, sink,
  dishwasher, oven and fridge can stand away from a wall; near a wall they still stick to it. A counter in an island has
  no wall cabinets.
- **Half walls** ([#6](https://github.com/muratozturkdev/homescape/issues/6)): every wall can be full height, half
  height (1.05 m) or open. Light passes over a half wall; people, pets and walk mode do not.
- **Sliding glass doors** ([#6](https://github.com/muratozturkdev/homescape/issues/6)), 1.2 to 3.6 m wide, that let
  daylight in like a window.
- **Double windows** ([#7](https://github.com/muratozturkdev/homescape/issues/7)): two sashes that open from the
  middle, each following its own sensor.
- **Fixed windows** that do not open ([#5](https://github.com/muratozturkdev/homescape/pull/5)).
- **Apartment mode** for flats: no roof, the street the right number of floors below, and the entrance opens onto the
  stairwell.
- **63 new items**: lights (night light, floodlight, light panels, neon sign), climate (portable AC, wood stove,
  extractor fan), media (turntable, floor speaker, streaming box, smart display, voice assistant), security, smart
  devices (hub, server rack, solar inverter, phone on a charger, UPS), kitchen (toaster, multicooker, freezer, wine
  fridge, ironing board), bathroom, furniture (bar stool, crib, pouf, coat rack, treadmill, exercise bike, piano, office
  chair), decor (wall clock, candles, Christmas tree, wall shelf, memo board...), pets, garden and garage. Beds come in
  three sizes and the sofa has a two-seat option.
- Plans are now saved in format 8. Older versions never write over them: they stop syncing until they are updated.

## 0.2.1

- The average temperature counts only indoor rooms: terraces, balconies and gardens no longer change it
  ([#3](https://github.com/muratozturkdev/homescape/issues/3)).
- LED strips have their own length, set in their card; the strip, its glow and its light follow it, and it never gets
  longer than its wall ([#4](https://github.com/muratozturkdev/homescape/issues/4)).
- Installing or updating the app builds exactly this version.

## 0.2.0

- Open-plan rooms: walls can be left out ([#2](https://github.com/muratozturkdev/homescape/issues/2)). In edit mode click
  a wall to select and delete it, or use the new Walls list in the room card, where a room can also lose all its walls.
  The rooms keep their own name, Home Assistant area and stats; lamps light the whole open space, and walk mode, people
  and pets pass through. Balcony and terrace railings can be removed the same way.
- Room names can be hidden in the 3D view (the tag button in the tool column, on phones in the three-dot menu).
- The sample home's names follow the language.
- The top bar fits small phones: under 640 px fullscreen moves into the three-dot menu.
- Plans are saved in a new format (6). Homescape 0.1.0 never writes over them: it stops syncing until it is updated.

## 0.1.0

- First release: Homescape in the Home Assistant sidebar through ingress.
