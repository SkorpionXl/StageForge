# StageForge desktop prototype

Throw-away test: Electron + TypeScript + Three.js. Plans Global Truss F34 straights and exports MVR.
The FreeCAD addon in `../freecad/` stays the main project for now.

## Run

```bash
cd app
npm install
npm run dev        # app with hot reload
npm test           # unit tests (snap, MVR matrix, project file, catalogue)
npm run typecheck
npm run smoke      # builds, runs a hidden scripted check, writes smoke-out/
```

## Where things are

- `src/shared/` – logic without Electron/Three: catalogue, geometry, snapping, project file, MVR XML
- `src/renderer/src/gltf.ts` – the only place that converts mm/Z-up for `.glb` (Spike S1: variant A or B)
- `src/main/index.ts` – window, file dialogs, reads `../data/trusses/global_truss_f34.json`

No structural calculation. Weights are guide values from the catalogue.
