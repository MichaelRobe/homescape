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
- `D:/homelab/home3d/to_homescape.py` converts the Home 3D model straight into these kinds.

The plan format and storage keys are unchanged, so a plan saved by upstream opens here and the other way around (until
custom item kinds are added: upstream cannot draw those).

## Building

Needs Node 22.13 or newer. Without it locally, build in a container:

```bash
docker run --rm -v "$PWD":/src -w /src node:22-alpine sh -c "npm ci && npm run typecheck && npm run build"
```

## Releasing to Home Assistant

1. Raise `version` in `homescape/config.yaml` and `HOMESCAPE_REF` in `homescape/Dockerfile` to the new tag, and add a
   `homescape/CHANGELOG.md` entry.
2. Commit on `custom`, tag (`git tag v0.5.0-custom.<n>`), push the branch and the tag.
3. In Home Assistant, Settings > Apps shows the update (or check for updates); updating rebuilds the app from the tag.
   Auto-update stays off.
