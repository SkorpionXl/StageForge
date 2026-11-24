# FreeCAD Stage Workbench (working title)

A free alternative to Vectorworks Spotlight for people who plan events without making a living from it: hobby lighting crews, school and community venues, small rental companies, apprentices.

Plan trusses, stage platforms and lighting fixtures in FreeCAD and export the rig as **MVR** for grandMA3 and other MVR-capable consoles and visualisers. It covers the essentials (rig drawing, parts list, MVR export), not every Spotlight feature.

> **Status:** early development. Straight Global Truss sections (F31–F34) can be inserted; export is not there yet. See [`docs/SPEC.md`](docs/SPEC.md) (German) for scope and roadmap.

## Planned for v0.1
- Global Truss F31, F32, F33, F34: straights, corners, T-joints, crosses, base plates
- Stage platforms: generic sizes and Bütec Standard
- Fixtures from local GDTF files with mode, address and fixture ID
- MVR 1.6 export (DIN SPEC 15801)
- Parts list with weights as CSV
- English and German UI

## Safety
This tool does **not** do structural calculations. Weights are guide values for planning only.
Always follow the manufacturer's load tables and have every structure checked by a competent person.

## Data
Part data lives in [`data/`](data/) and is marked `verified: false` until checked against official manufacturer documents. Corrections are welcome – please include a source.

## License
LGPL-2.1-or-later. Bundled third-party libraries keep their own licenses (see `freecad/StageWB/_vendor/README.md` once present).

Global Truss and Bütec are trademarks of their respective owners. This project is not affiliated with them.
