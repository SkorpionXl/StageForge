// Snapping (Einrasten): a part that comes close to a free connector of another part
// of the same system jumps onto it and turns so that it continues from there.
//
// "Close" is measured in plan view (X/Y) so that parts can be dragged on the floor and
// still snap onto a truss at 5 m height. If several connectors are close, the one with the
// smallest real 3D distance wins. Poses that would put a connector below the floor are skipped.

import type { Catalogs } from './catalog'
import { freeConnectors, localConnectors, toWorld, type Connector, type PlacedConnector } from './connectors'
import { apply, clean, dist, distXY, dot, orientation, scale, similarity, sub, type Mat3 } from './math'
import { resolveTruss, type Pose, type SceneDoc, type TrussItem } from './model'
import { rollSteps } from './truss'

export const SNAP_DISTANCE_MM = 150

const YAWS = [0, 90, 180, 270]
const PITCHES = [0, 90, 180, 270]

export interface SnapResult {
  pose: Pose
  targetUuid: string
}

type Angles = Pick<Pose, 'yaw' | 'pitch' | 'roll'>

/**
 * Pose that puts the local connector `mine` onto `target`, facing it.
 * Of all allowed orientations the one closest to `current` wins, ties are broken by
 *   1. keeping the part's top side up (turn rather than flip over), then
 *   2. changing as few angles as possible (shows as "turn 180°", not "tilt 180° + roll 180°").
 */
export function alignConnector(mine: Connector, target: Connector, current: Angles, rolls: number[]): Pose | null {
  const want = scale(target.dir, -1)
  const cur = orientation(current.yaw, current.pitch, current.roll)
  type Candidate = { score: number; up: number; changes: number; angles: Angles; r: Mat3 }
  const better = (a: Candidate, b: Candidate): boolean => {
    if (Math.abs(a.score - b.score) > 1e-9) return a.score > b.score
    if (Math.abs(a.up - b.up) > 1e-9) return a.up > b.up
    return a.changes < b.changes
  }
  let best: Candidate | null = null
  for (const yaw of YAWS) {
    for (const pitch of PITCHES) {
      for (const roll of rolls) {
        const r = orientation(yaw, pitch, roll)
        if (dist(apply(r, mine.dir), want) > 1e-6) continue
        const candidate: Candidate = {
          score: similarity(cur, r),
          up: dot(r[2], cur[2]),
          changes: Number(yaw !== current.yaw) + Number(pitch !== current.pitch) + Number(roll !== current.roll),
          angles: { yaw, pitch, roll },
          r
        }
        if (!best || better(candidate, best)) best = candidate
      }
    }
  }
  if (!best) return null
  const o = sub(target.pos, apply(best.r, mine.pos))
  return { x: clean(o[0]), y: clean(o[1]), z: clean(o[2]), ...best.angles }
}

function aboveFloor(pose: Pose, local: Connector[]): boolean {
  return local.every((c) => toWorld(pose, c).pos[2] >= -1)
}

/** Where `moving` snaps to, or null. `doc` must not contain a newer copy of `moving`. */
export function snapItem(
  moving: TrussItem,
  doc: SceneDoc,
  catalogs: Catalogs,
  tolerance = SNAP_DISTANCE_MM
): SnapResult | null {
  const r = resolveTruss(moving, catalogs)
  if (!r) return null
  const local = localConnectors(r.part)
  const rolls = rollSteps(r.catalog.profile)
  const targets = freeConnectors(doc, catalogs, moving.uuid).filter((t) => t.system === r.catalog.system)

  const candidates: { d: number; mine: Connector; target: PlacedConnector }[] = []
  for (const mine of local) {
    const pos = toWorld(moving, mine).pos
    for (const target of targets) {
      if (distXY(pos, target.pos) < tolerance) candidates.push({ d: dist(pos, target.pos), mine, target })
    }
  }
  candidates.sort((a, b) => a.d - b.d)
  for (const c of candidates) {
    const pose = alignConnector(c.mine, c.target, moving, rolls)
    if (pose && aboveFloor(pose, local)) return { pose, targetUuid: c.target.itemUuid }
  }
  return null
}

/**
 * Pose for a new item attached to a free connector of `anchor` (the end before the start).
 * Returns null if the systems differ or the anchor has no usable free connector.
 */
export function attachPose(
  item: TrussItem,
  anchor: TrussItem,
  doc: SceneDoc,
  catalogs: Catalogs
): SnapResult | null {
  const r = resolveTruss(item, catalogs)
  const a = resolveTruss(anchor, catalogs)
  if (!r || !a || r.catalog.system !== a.catalog.system) return null
  const local = localConnectors(r.part)
  const first = local[0]
  if (!first) return null
  const rolls = rollSteps(r.catalog.profile)
  const free = freeConnectors(doc, catalogs)
    .filter((c) => c.itemUuid === anchor.uuid)
    .reverse()
  for (const target of free) {
    const pose = alignConnector(first, target, anchor, rolls)
    if (pose && aboveFloor(pose, local)) return { pose, targetUuid: anchor.uuid }
  }
  return null
}
