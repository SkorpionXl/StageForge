// End-to-end snapping of straight truss parts.
// Distance is measured in plan view (X/Y); the snapped part takes over the
// other part's height and continues in line with it.

import { direction, endPoints, normDeg, type PlacedPart } from './placement'

export const SNAP_DISTANCE_MM = 150

export interface SnapResult {
  x: number
  y: number
  z: number
  yaw: number
  targetUuid: string
}

export function snap(
  moving: PlacedPart,
  others: PlacedPart[],
  tolerance = SNAP_DISTANCE_MM
): SnapResult | null {
  const mine = endPoints(moving)
  let best: { dist: number; result: SnapResult } | null = null

  for (const other of others) {
    if (other.uuid === moving.uuid) continue
    const theirs = endPoints(other)
    const [dx, dy] = direction(other)
    // each end of the other part, with the direction pointing away from it
    const targets = [
      { p: theirs.end, out: [dx, dy] },
      { p: theirs.start, out: [-dx, -dy] }
    ]
    for (const t of targets) {
      for (const which of ['start', 'end'] as const) {
        const m = mine[which]
        const dist = Math.hypot(m[0] - t.p[0], m[1] - t.p[1])
        if (dist >= tolerance || (best && dist >= best.dist)) continue
        // the moving part must extend away from the other part
        const dir = which === 'start' ? t.out : [-t.out[0], -t.out[1]]
        const yaw = normDeg((Math.atan2(dir[1], dir[0]) * 180) / Math.PI)
        const x = which === 'start' ? t.p[0] : t.p[0] - dir[0] * moving.length
        const y = which === 'start' ? t.p[1] : t.p[1] - dir[1] * moving.length
        best = { dist, result: { x, y, z: other.z, yaw, targetUuid: other.uuid } }
      }
    }
  }
  return best?.result ?? null
}
