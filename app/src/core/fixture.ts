// Fixtures on trusses: a hanging fixture snaps onto the lowest chord of a horizontal truss
// (SPEC 4.3 "Lampe rastet auf Gurtrohr"). The hang point is directly under the chord;
// clamps are not modelled. Units mm, Z up.

import type { Catalogs } from './catalog'
import { add, apply, orientation, type Vec3 } from './math'
import { isFixture, isTruss, resolveTruss, type SceneDoc, type TrussItem } from './model'
import { chordPositions } from './truss'

export const HANG_SNAP_MM = 150

export interface HangLine {
  trussUuid: string
  start: Vec3
  end: Vec3
  /** z of the hang point: underside of the chord */
  hangZ: number
}

/** The lowest chords of a truss that lies horizontally (tilt 0° or 180°). */
export function trussHangLines(truss: TrussItem, catalogs: Catalogs): HangLine[] {
  if (truss.pitch % 180 !== 0) return []
  const r = resolveTruss(truss, catalogs)
  if (!r) return []
  const rot = orientation(truss.yaw, truss.pitch, truss.roll)
  const origin: Vec3 = [truss.x, truss.y, truss.z]
  const lines = chordPositions(r.catalog.profile).map(([y, z]) => ({
    start: add(origin, apply(rot, [0, y, z])),
    end: add(origin, apply(rot, [r.length, y, z]))
  }))
  const lowest = Math.min(...lines.map((l) => l.start[2]))
  const hangZ = Math.round((lowest - r.catalog.profile.chord_diameter_mm / 2) * 1000) / 1000
  return lines
    .filter((l) => Math.abs(l.start[2] - lowest) < 1)
    .map((l) => ({ trussUuid: truss.uuid, start: l.start, end: l.end, hangZ }))
}

export function hangLines(doc: SceneDoc, catalogs: Catalogs): HangLine[] {
  return doc.items.filter(isTruss).flatMap((t) => trussHangLines(t, catalogs))
}

/** Closest point on the line in plan view, with t = 0…1 along it. */
function project(line: HangLine, x: number, y: number): { x: number; y: number; t: number; d: number } {
  const dx = line.end[0] - line.start[0]
  const dy = line.end[1] - line.start[1]
  const len2 = dx * dx + dy * dy
  const t = len2 > 0 ? Math.min(1, Math.max(0, ((x - line.start[0]) * dx + (y - line.start[1]) * dy) / len2)) : 0
  const px = line.start[0] + t * dx
  const py = line.start[1] + t * dy
  return { x: px, y: py, t, d: Math.hypot(x - px, y - py) }
}

export interface HangSpot {
  x: number
  y: number
  z: number
  trussUuid: string
}

/** Hang point on the nearest truss chord within `tolerance` (plan view), or null. */
export function hangSpot(x: number, y: number, doc: SceneDoc, catalogs: Catalogs, tolerance = HANG_SNAP_MM): HangSpot | null {
  let best: (HangSpot & { d: number }) | null = null
  for (const line of hangLines(doc, catalogs)) {
    const p = project(line, x, y)
    if (p.d < tolerance && (!best || p.d < best.d)) {
      best = { x: Math.round(p.x), y: Math.round(p.y), z: line.hangZ, trussUuid: line.trussUuid, d: p.d }
    }
  }
  return best && { x: best.x, y: best.y, z: best.z, trussUuid: best.trussUuid }
}

/**
 * Free hang point on the front lowest chord of `truss`: the middle first, then alternately
 * left and right in steps of `spacing`. Null if the truss is full or not horizontal.
 */
export function spotAlongTruss(truss: TrussItem, doc: SceneDoc, catalogs: Catalogs, spacing: number): HangSpot | null {
  const lines = trussHangLines(truss, catalogs)
  if (!lines.length) return null
  const mid = (l: HangLine): number[] => [(l.start[0] + l.end[0]) / 2, (l.start[1] + l.end[1]) / 2]
  const line = [...lines].sort((a, b) => mid(a)[1] - mid(b)[1] || mid(a)[0] - mid(b)[0])[0]
  const length = Math.hypot(line.end[0] - line.start[0], line.end[1] - line.start[1])
  if (length <= 0 || spacing <= 0) return null
  const taken = doc.items
    .filter(isFixture)
    .filter((f) => Math.abs(f.z - line.hangZ) < 1)
    .map((f) => [f.x, f.y])
  const steps = Math.floor(length / 2 / spacing)
  for (let k = 0; k <= steps; k++) {
    for (const sign of k === 0 ? [0] : [-1, 1]) {
      const t = 0.5 + (sign * k * spacing) / length
      const x = line.start[0] + t * (line.end[0] - line.start[0])
      const y = line.start[1] + t * (line.end[1] - line.start[1])
      if (!taken.some(([fx, fy]) => Math.hypot(fx - x, fy - y) < spacing / 2)) {
        return { x: Math.round(x), y: Math.round(y), z: line.hangZ, trussUuid: truss.uuid }
      }
    }
  }
  return null
}
