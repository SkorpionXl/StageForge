// What a project contains. Only user decisions are stored;
// lengths, weights and profiles always come from the catalogue.

import { findPart, type CatalogPart, type Catalogs, type TrussCatalog } from './catalog'

export interface Pose {
  /** origin of the item = start of the truss axis (mm) */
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

/** More item types (platform, fixture) follow in later stages. */
export type Item = TrussItem

export interface SceneDoc {
  readonly items: readonly Item[]
}

export const EMPTY_SCENE: SceneDoc = { items: [] }

export type ItemPatch = Partial<Omit<TrussItem, 'type' | 'uuid'>>

export function newTruss(catalogId: string, init: ItemPatch = {}, uuid: string = crypto.randomUUID()): TrussItem {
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

export const findItem = (doc: SceneDoc, uuid: string | null): Item | undefined =>
  uuid === null ? undefined : doc.items.find((i) => i.uuid === uuid)

export const addItem = (doc: SceneDoc, item: Item): SceneDoc => ({ items: [...doc.items, item] })

export const removeItem = (doc: SceneDoc, uuid: string): SceneDoc =>
  doc.items.some((i) => i.uuid === uuid) ? { items: doc.items.filter((i) => i.uuid !== uuid) } : doc

/** Returns the same doc object when nothing changed (so no empty undo step is created). */
export function updateItem(doc: SceneDoc, uuid: string, patch: ItemPatch): SceneDoc {
  let changed = false
  const items = doc.items.map((i) => {
    if (i.uuid !== uuid) return i
    const next = { ...i, ...patch }
    if ((Object.keys(next) as (keyof Item)[]).some((k) => next[k] !== i[k])) changed = true
    return next
  })
  return changed ? { items } : doc
}

export const displayName = (item: Item): string => item.name || item.catalogId

export const poseOf = (i: Pose): Pose => ({ x: i.x, y: i.y, z: i.z, yaw: i.yaw, pitch: i.pitch, roll: i.roll })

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
