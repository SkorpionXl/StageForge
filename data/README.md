# Part data

One JSON file per truss system or platform manufacturer. Code never hard-codes part data; it reads these files.

## Rules
- Units: millimetres and kilograms.
- Every part carries `source` (an id from the file's `sources` list) and `verified`.
- `verified: true` only after checking the value against an **official** manufacturer document (datasheet, catalogue, official Vectorworks library). Note the document in the commit message.
- Unknown values are `null`. Never guess.
- A value that differs between sources goes in `conflict` with both numbers.

## Open data tasks
- Global Truss: check all weights (example: F34200 is 12.0 kg in catalogue v3, 12.5 kg at Thomann).
- Global Truss: F31 weights are missing.
- Global Truss: geometry of corners, T-joints, crosses and base plates (`geometry: null`) – leg lengths and node size from official drawings or by measuring a real part.
- F32/F33 outer dimensions are partly derived from F34 and the datasheet drawing – confirm.
- Bütec: frame height, weights of sizes other than 2×1 m indoor, and how leg length relates to deck height.
