// Connection points (Anschlusspunkte) of parts: a position plus the direction
// pointing out of the part. Two connectors are connected when they coincide.

import type { CatalogPart, Catalogs } from './catalog'
import { add, apply, cleanVec, dist, orientation, type Vec3 } from './math'
import { resolveTruss, type Item, type Pose, type SceneDoc } from './model'

export interface Connector {
  pos: Vec3
  /** unit vector pointing away from the part */
  dir: Vec3
}

export interface PlacedConnector extends Connector {
  itemUuid: string
  /** system of the item, only same systems connect */
  system: string
  index: number
}

/** Connectors closer than this count as connected. */
export const CONNECTED_MM = 1

/** Connectors in the part's local system. Corners, T-joints etc. follow with spike S4. */
export function localConnectors(part: CatalogPart): Connector[] {
  if (part.kind === 'straight' && part.length_mm) {
    return [
      { pos: [0, 0, 0], dir: [-1, 0, 0] },
      { pos: [part.length_mm, 0, 0], dir: [1, 0, 0] }
    ]
  }
  return []
}

export function toWorld(pose: Pose, c: Connector): Connector {
  const r = orientation(pose.yaw, pose.pitch, pose.roll)
  return { pos: cleanVec(add([pose.x, pose.y, pose.z], apply(r, c.pos))), dir: cleanVec(apply(r, c.dir)) }
}

export function itemConnectors(item: Item, catalogs: Catalogs): PlacedConnector[] {
  if (item.type !== 'truss') return []
  const r = resolveTruss(item, catalogs)
  if (!r) return []
  return localConnectors(r.part).map((c, index) => ({
    ...toWorld(item, c),
    itemUuid: item.uuid,
    system: r.catalog.system,
    index
  }))
}

/** Connectors of all items that are not connected to anything, optionally ignoring one item. */
export function freeConnectors(doc: SceneDoc, catalogs: Catalogs, ignoreUuid?: string): PlacedConnector[] {
  const all = doc.items.filter((i) => i.uuid !== ignoreUuid).flatMap((i) => itemConnectors(i, catalogs))
  return all.filter((c) => !all.some((o) => o.itemUuid !== c.itemUuid && dist(o.pos, c.pos) < CONNECTED_MM))
}
