// Straight truss geometry as tube segments (ported from the FreeCAD addon). Units mm, Z up.
// Local system: the truss runs along +X from x = 0 to x = length, the section is centred on X.
//   ladder (F32): chords above each other (Z) · triangle (F33): two chords at the bottom, apex up
//   square (F34): chords at the corners
// Chords come from the catalogue profile. The lacing is SCHEMATIC (45° zigzag plus end frames),
// because real brace positions are not in the catalogue yet. Wall thickness is ignored.

import type { TrussProfile } from './catalog'
import { clean, type Vec3 } from './math'

export interface Tube {
  start: Vec3
  end: Vec3
  diameter: number
}

/** (y, z) of every chord in the cross-section, ordered around the profile. */
export function chordPositions(p: TrussProfile): [number, number][] {
  const h = p.chord_spacing_mm / 2
  switch (p.type) {
    case 'tube':
      return [[0, 0]]
    case 'ladder':
      return [[0, h], [0, -h]]
    case 'triangle': {
      const height = p.chord_spacing_mm * Math.sin(Math.PI / 3)
      return [[-h, -height / 3], [h, -height / 3], [0, (2 * height) / 3]]
    }
    case 'square':
      return [[-h, -h], [h, -h], [h, h], [-h, h]]
  }
}

/** Allowed roll step around the truss axis (SPEC 4.1): 120° for triangle truss, else 90°. */
export function rollStep(p: TrussProfile): number {
  return p.type === 'triangle' ? 120 : 90
}

export function rollSteps(p: TrussProfile): number[] {
  const step = rollStep(p)
  const out: number[] = []
  for (let a = 0; a < 360; a += step) out.push(a)
  return out
}

/** Height of the truss axis when the truss lies flat on the floor with the given roll. */
export function floorAxisHeight(p: TrussProfile, rollDeg: number): number {
  const a = (rollDeg * Math.PI) / 180
  let minZ = Infinity
  for (const [y, z] of chordPositions(p)) minZ = Math.min(minZ, y * Math.sin(a) + z * Math.cos(a))
  return clean(-minZ + p.chord_diameter_mm / 2)
}

export function straightTubes(p: TrussProfile, length: number): Tube[] {
  if (!(length > 0)) throw new Error('length must be > 0')
  const chords = chordPositions(p)
  const tubes: Tube[] = chords.map(([y, z]) => ({
    start: [0, y, z],
    end: [length, y, z],
    diameter: p.chord_diameter_mm
  }))
  const bd = p.brace_diameter_mm
  if (!bd || chords.length < 2) return tubes

  // braces start one chord diameter in from each end (schematic)
  const x0 = p.chord_diameter_mm
  const x1 = length - p.chord_diameter_mm
  if (x1 <= x0) return tubes

  const faces: [number, number][] =
    chords.length === 2 ? [[0, 1]] : chords.map((_, i) => [i, (i + 1) % chords.length])
  for (const [a, b] of faces) {
    const [ya, za] = chords[a]
    const [yb, zb] = chords[b]
    const spacing = Math.hypot(yb - ya, zb - za)
    for (const x of [x0, x1]) tubes.push({ start: [x, ya, za], end: [x, yb, zb], diameter: bd })
    const n = Math.max(1, Math.round((x1 - x0) / spacing))
    const step = (x1 - x0) / n
    for (let i = 0; i < n; i++) {
      const xs = x0 + i * step
      const xe = xs + step
      const [from, to] = i % 2 === 0 ? [[ya, za], [yb, zb]] : [[yb, zb], [ya, za]]
      tubes.push({ start: [xs, from[0], from[1]], end: [xe, to[0], to[1]], diameter: bd })
    }
  }
  return tubes
}
