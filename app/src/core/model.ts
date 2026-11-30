// What a project contains. Only user decisions are stored;
// lengths, sizes, weights and profiles always come from the catalogue.

import { findPart, type CatalogPart, type Catalogs, type TrussCatalog } from './catalog'

export interface Pose {
  /** origin of the item (mm); for a truss the start of its axis */
  x: number
  y: number
  z: number
  /** degrees, see orientation() in math.ts */
  yaw: number
  pitch: number
  roll: number
}

export interface TrussItem extends Pose {
  type: 'truss'
  /** fixed for the lifetime of the item (MVR re-export), copies get a new one */
  uuid: string
  catalogId: string
  /** label, empty = catalogue id */
  name: string
  /** MVR position name, empty = none */
  position: string
}

export interface PlatformItem {
  type: 'platform'
  uuid: string
  catalogId: string
  name: string
  /** centre of the deck in plan view (mm) */
  x: number
  y: number
  /** top of the deck above the floor (Oberkante, mm) */
  height: number
  /** turn in plan view, 90° steps */
  yaw: number
  /** only for catalogue parts without a fixed size ("custom"), otherwise null */
  width: number | null
  depth: number | null
}

export type Item = TrussItem | PlatformItem

export interface SceneDoc {
  readonly items: readonly Item[]
}

export const EMPTY_SCENE: SceneDoc = { items: [] }

export type TrussPatch = Partial<Omit<TrussItem, 'type' | 'uuid'>>
export type PlatformPatch = Partial<Omit<PlatformItem, 'type' | 'uuid'>>
export type ItemPatch = TrussPatch | PlatformPatch

export const isTruss = (i: Item): i is TrussItem => i.type === 'truss'
export const isPlatform = (i: Item): i is PlatformItem => i.type === 'platform'

export function newTruss(catalogId: string, init: TrussPatch = {}, uuid: string = crypto.randomUUID()): TrussItem {
  return {
    type: 'truss',
    uuid,
    catalogId,
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
    pitch: 0,
    roll: 0,
    name: '',
    position: '',
    ...init
  }
}

export function newPlatform(catalogId: string, init: PlatformPatch = {}, uuid: string = crypto.randomUUID()): PlatformItem {
  return {
    type: 'platform',
    uuid,
    catalogId,
    name: '',
    x: 0,
    y: 0,
    height: 0,
    yaw: 0,
    width: null,
    depth: null,
    ...init
  }
}

export const findItem = (doc: SceneDoc, uuid: string | null): Item | undefined =>
  uuid === null ? undefined : doc.items.find((i) => i.uuid === uuid)

export const addItem = (doc: SceneDoc, item: Item): SceneDoc => ({ items: [...doc.items, item] })

export const removeItem = (doc: SceneDoc, uuid: string): SceneDoc =>
  doc.items.some((i) => i.uuid === uuid) ? { items: doc.items.filter((i) => i.uuid !== uuid) } : doc

/**
 * Applies the fields of `patch` that the item actually has.
 * Returns the same doc object when nothing changed (so no empty undo step is created).
 */
export function updateItem(doc: SceneDoc, uuid: string, patch: ItemPatch): SceneDoc {
  let changed = false
  const items = doc.items.map((i) => {
    if (i.uuid !== uuid) return i
    const next: Record<string, unknown> = { ...i }
    for (const [key, value] of Object.entries(patch)) {
      if (key === 'type' || key === 'uuid' || !(key in i) || value === undefined) continue
      if (next[key] !== value) {
        next[key] = value
        changed = true
      }
    }
    return next as unknown as Item
  })
  return changed ? { items } : doc
}

export const displayName = (item: Item): string => item.name || item.catalogId

export const poseOf = (i: Pose): Pose => ({ x: i.x, y: i.y, z: i.z, yaw: i.yaw, pitch: i.pitch, roll: i.roll })

/** Placement of any item for the 3D view and the MVR matrix. Platforms stand on the floor. */
export function placementOf(item: Item): Pose {
  return item.type === 'truss'
    ? poseOf(item)
    : { x: item.x, y: item.y, z: 0, yaw: item.yaw, pitch: 0, roll: 0 }
}

export interface ResolvedTruss {
  part: CatalogPart
  catalog: TrussCatalog
  length: number
}

/** Catalogue data of a truss item, or undefined if the id is unknown or not a straight. */
export function resolveTruss(item: Pick<TrussItem, 'catalogId'>, catalogs: Catalogs): ResolvedTruss | undefined {
  const found = findPart(catalogs, item.catalogId)
  if (!found || found.catalog.category !== 'truss') return undefined
  const length = found.part.length_mm
  if (found.part.kind !== 'straight' || !length) return undefined
  return { part: found.part, catalog: found.catalog, length }
}
