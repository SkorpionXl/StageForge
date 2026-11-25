# StageForge

A free alternative to Vectorworks Spotlight for people who plan events without making a living from it: hobby lighting crews, school and community venues, small rental companies, apprentices.

Plan trusses, stage platforms and lighting fixtures in a desktop app for Windows, macOS and Linux and export the rig as **MVR** for grandMA3 and other MVR-capable consoles and visualisers. It covers the essentials (rig drawing, parts list, MVR export), not every Spotlight feature.

> **Status:** early development. Global Truss F31–F34 straights can be placed, dragged, snapped and exported as MVR. The `.glb` axis convention inside the MVR is still being checked against grandMA3 (spike S1). See [`docs/SPEC.md`](docs/SPEC.md) (German) for scope and roadmap.

## Run from source

Needs Node.js 22 or newer.

```bash
cd app
npm install
npm run dev
```

More commands (tests, checks, building an installer) are listed in [`app/README.md`](app/README.md).

## Planned for v0.1
- Global Truss F31, F32, F33, F34: straights, corners, T-joints, crosses, base plates
- Stage platforms: generic sizes and Bütec Standard
- Fixtures from local GDTF files with mode, address and fixture ID
- MVR 1.6 export (DIN SPEC 15801)
- Parts list with weights as CSV
- English and German UI, installers for Windows, macOS and Linux

## Safety
This tool does **not** do structural or load calculations. Weights are guide values for planning only.
Always follow the manufacturer's load tables and have every structure checked by a competent person.
The software comes without any warranty (see the license).

## Data
Part data lives in [`data/`](data/) and is marked `verified: false` until checked against official manufacturer documents. Corrections are welcome – please include a source.

## History
The project started as a FreeCAD addon. That code is kept, frozen, in [`archive/freecad/`](archive/freecad/).

## License
LGPL-2.1-or-later. Third-party libraries keep their own licenses (all MIT or similar).

Global Truss and Bütec are trademarks of their respective owners. This project is not affiliated with them.
