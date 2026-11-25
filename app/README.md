# StageForge desktop app

Electron + TypeScript + Three.js. Plans Global Truss F31–F34 and exports MVR 1.6 and a parts list.
Rules for contributors (and Claude) are in [`../CLAUDE.md`](../CLAUDE.md), the scope in [`../docs/SPEC.md`](../docs/SPEC.md).

## Commands

```bash
npm install          # once
npm run dev          # app with hot reload
npm run check        # typecheck + ESLint (no warnings allowed) + unit tests – must be green before a commit
npm test             # unit tests only (src/core)
npm run smoke        # builds, runs a scripted check in a hidden window, writes smoke-out/
npm run dist:linux   # AppImage in dist/ (dist:win / dist:mac on those systems)
```

`smoke-out/` after a smoke run: `result.json` (all checks), `screenshot.png`, `project.json`, `project.mvr`, `project.csv`.

## Layout

| Folder | What | Rule |
|---|---|---|
| `src/core/` | catalogues, geometry, connectors, snapping, undo, project file, MVR, parts list, texts | no DOM, no Electron, no Three.js – tested with Vitest |
| `src/core/schemas/` | JSON schemas for `../data` | |
| `src/main/` | window, menu, file dialogs, reads and checks `../data`, settings | |
| `src/preload/` | `window.api` – the only bridge to Node | |
| `src/renderer/` | UI and 3D view; `gltf.ts` is the only place that converts axes for `.glb` | thin, calls core |
| `test/` | Vitest | |

## How it works (short)

- Coordinates are mm with Z up everywhere, like MVR. A part's origin is the start of its truss axis.
- Orientation = Rz(turn) · Ry(tilt) · Rx(roll), in 90° steps (roll 120° for F33).
- Every straight has two connectors (start, end). Dragging snaps a free connector onto a free connector of the same system when they are less than 150 mm apart in plan view.
- Undo keeps whole document snapshots; dragging is one undo step.
- The MVR uses one `Symdef` + `.glb` per part type. Item UUIDs are fixed; layer/symdef/position UUIDs are derived from names, so a re-export hits the same objects.

No structural calculation. Weights are guide values from the catalogue.
