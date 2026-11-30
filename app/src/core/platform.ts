// Stage platforms (Podeste): size, height, geometry and edge-to-edge snapping. Units mm, Z up.
//
// Local system: origin on the floor under the centre of the deck, X = width, Y = depth.
// The deck top is at z = height (Oberkante, SPEC 4.2). Below it: deck, frame, legs to the floor.
// Deck thickness and frame height come from the catalogue. The frame bars and the legs are
// simple square bars (SPEC 4.2: "Beine als einfache Stäbe"); where the catalogue has no leg
// size the bars are SCHEMATIC (SCHEMATIC_LEG_MM, visual only – never a part dimension).

import { findPart, type CatalogPart, type Catalogs, type PlatformCatalog } from './catalog'
import type { Vec3 } from './math'
import { isPlatform, type PlatformItem, type SceneDoc } from './model'

/** Bar size for drawing legs and frame when the catalogue has none. Visual only. */
export const SCHEMATIC_LEG_MM = 50
export const PLATFORM_SNAP_MM = 150

export interface PlatformSpec {
  deck: number
  frame: number
  leg: number
  legInset: number
  /** false = leg size is schematic */
  legFromCatalogue: boolean
}

function num(o: Record<string, unknown> | undefined, key: string): number | null {
  const v = o?.[key]
  return typeof v === 'number' && Number.isFinite(v) ? v : null
}

/** Construction values from the series (Bütec) or the catalogue defaults (generic). */
export function platformSpec(part: CatalogPart, catalog: PlatformCatalog): PlatformSpec | null {
  const source = part.series ? catalog.series?.[part.series] : catalog.defaults
  const deck = num(source, 'deck_thickness_mm')
  const frame = num(source, 'frame_height_mm')
  if (deck === null || frame === null) return null
  const leg = num(source, 'leg_size_mm')
  return {
    deck,
    frame,
    leg: leg ?? SCHEMATIC_LEG_MM,
    legInset: num(source, 'leg_inset_mm') ?? 0,
    legFromCatalogue: leg !== null
  }
}

/** Parts without a fixed size in the catalogue (e.g. GEN-CUSTOM): the user sets width and depth. */
export const isCustomSize = (part: CatalogPart): boolean => part.width_mm == null && part.depth_mm == null

/** Lowest possible height: deck and frame must fit. */
export const minHeight = (spec: PlatformSpec): number => spec.deck + spec.frame

/** Height shortcuts (SPEC 4.2), from the first platform catalogue that defines them. */
export function heightPresets(catalogs: Catalogs): number[] {
  for (const c of Object.values(catalogs.platforms)) {
    const p = c.defaults?.height_presets_mm
    if (Array.isArray(p) && p.every((n): n is number => typeof n === 'number')) return p
  }
  return []
}

export interface ResolvedPlatform {
  part: CatalogPart
  catalog: PlatformCatalog
  spec: PlatformSpec
  width: number
  depth: number
  custom: boolean
}

/** Catalogue data and effective size of a platform item, or undefined if unusable. */
export function resolvePlatform(
  item: Pick<PlatformItem, 'catalogId' | 'width' | 'depth'>,
  catalogs: Catalogs
): ResolvedPlatform | undefined {
  const found = findPart(catalogs, item.catalogId)
  if (!found || found.catalog.category !== 'platform' || found.part.kind !== 'platform') return undefined
  const spec = platformSpec(found.part, found.catalog)
  if (!spec) return undefined
  const custom = isCustomSize(found.part)
  const width = custom ? item.width : found.part.width_mm
  const depth = custom ? item.depth : found.part.depth_mm
  if (!width || !depth || width <= 0 || depth <= 0) return undefined
  return { part: found.part, catalog: found.catalog, spec, width, depth, custom }
}

export interface Box {
  min: Vec3
  max: Vec3
  role: 'deck' | 'frame' | 'leg'
}

/** Boxes in the local system (see top of file). Frame and legs only where there is room. */
export function platformBoxes(spec: PlatformSpec, width: number, depth: number, height: number): Box[] {
  const hw = width / 2
  const hd = depth / 2
  const deckBottom = Math.max(height - spec.deck, 0)
  const frameBottom = deckBottom - spec.frame
  const boxes: Box[] = [{ min: [-hw, -hd, deckBottom], max: [hw, hd, height], role: 'deck' }]
  if (spec.frame > 0 && frameBottom >= 0) {
    const b = Math.min(spec.leg, hw, hd)
    boxes.push(
      { min: [-hw, -hd, frameBottom], max: [hw, -hd + b, deckBottom], role: 'frame' },
      { min: [-hw, hd - b, frameBottom], max: [hw, hd, deckBottom], role: 'frame' },
      { min: [-hw, -hd + b, frameBottom], max: [-hw + b, hd - b, deckBottom], role: 'frame' },
      { min: [hw - b, -hd + b, frameBottom], max: [hw, hd - b, deckBottom], role: 'frame' }
    )
  }
  if (frameBottom > 0) {
    const s = Math.min(spec.leg, hw, hd)
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        const cx = sx * (hw - spec.legInset - s / 2)
        const cy = sy * (hd - spec.legInset - s / 2)
        boxes.push({ min: [cx - s / 2, cy - s / 2, 0], max: [cx + s / 2, cy + s / 2, frameBottom], role: 'leg' })
      }
    }
  }
  return boxes
}

export interface Rect {
  minX: number
  maxX: number
  minY: number
  maxY: number
}

/** Footprint in plan view (yaw is a multiple of 90°, so it stays axis-aligned). */
export function footprint(item: Pick<PlatformItem, 'x' | 'y' | 'yaw'>, width: number, depth: number): Rect {
  const turned = item.yaw % 180 !== 0
  const hx = (turned ? depth : width) / 2
  const hy = (turned ? width : depth) / 2
  return { minX: item.x - hx, maxX: item.x + hx, minY: item.y - hy, maxY: item.y + hy }
}

/** True if the rectangles share area (touching edges do not count). */
export function overlaps(a: Rect, b: Rect): boolean {
  const e = 0.5
  return a.minX < b.maxX - e && a.maxX > b.minX + e && a.minY < b.maxY - e && a.maxY > b.minY + e
}

function otherFootprints(doc: SceneDoc, catalogs: Catalogs, ignore: string): { uuid: string; rect: Rect }[] {
  const out: { uuid: string; rect: Rect }[] = []
  for (const i of doc.items) {
    if (!isPlatform(i) || i.uuid === ignore) continue
    const r = resolvePlatform(i, catalogs)
    if (r) out.push({ uuid: i.uuid, rect: footprint(i, r.width, r.depth) })
  }
  return out
}

export interface PlatformSnap {
  x: number
  y: number
  targetUuid: string
}

/**
 * Edge snapping: an edge of the moving platform jumps onto an edge of another platform
 * (side by side or flush) when it is closer than `tolerance`. X and Y snap independently;
 * only platforms that are near in the other direction count.
 */
export function snapPlatform(
  moving: PlatformItem,
  doc: SceneDoc,
  catalogs: Catalogs,
  tolerance = PLATFORM_SNAP_MM
): PlatformSnap | null {
  const r = resolvePlatform(moving, catalogs)
  if (!r) return null
  const p = footprint(moving, r.width, r.depth)
  let bestX: { delta: number; uuid: string } | null = null
  let bestY: { delta: number; uuid: string } | null = null
  for (const { uuid, rect: q } of otherFootprints(doc, catalogs, moving.uuid)) {
    const nearInY = p.minY < q.maxY + tolerance && p.maxY > q.minY - tolerance
    const nearInX = p.minX < q.maxX + tolerance && p.maxX > q.minX - tolerance
    if (nearInY) {
      for (const [mine, theirs] of [[p.minX, q.maxX], [p.maxX, q.minX], [p.minX, q.minX], [p.maxX, q.maxX]]) {
        const delta = theirs - mine
        if (Math.abs(delta) < tolerance && (!bestX || Math.abs(delta) < Math.abs(bestX.delta))) bestX = { delta, uuid }
      }
    }
    if (nearInX) {
      for (const [mine, theirs] of [[p.minY, q.maxY], [p.maxY, q.minY], [p.minY, q.minY], [p.maxY, q.maxY]]) {
        const delta = theirs - mine
        if (Math.abs(delta) < tolerance && (!bestY || Math.abs(delta) < Math.abs(bestY.delta))) bestY = { delta, uuid }
      }
    }
  }
  const target = bestX ?? bestY
  if (!target) return null
  return { x: moving.x + (bestX?.delta ?? 0), y: moving.y + (bestY?.delta ?? 0), targetUuid: target.uuid }
}

/**
 * Spot right next to `anchor` for a new platform (same turn): right of it, then behind,
 * left, in front – flush with the anchor's edge. Null if every side is taken.
 */
export function besidePlatform(
  item: PlatformItem,
  anchor: PlatformItem,
  doc: SceneDoc,
  catalogs: Catalogs
): { x: number; y: number } | null {
  const rn = resolvePlatform(item, catalogs)
  const ra = resolvePlatform(anchor, catalogs)
  if (!rn || !ra) return null
  const a = footprint(anchor, ra.width, ra.depth)
  const size = footprint({ x: 0, y: 0, yaw: item.yaw }, rn.width, rn.depth)
  const hx = size.maxX
  const hy = size.maxY
  const spots = [
    { x: a.maxX + hx, y: a.minY + hy },
    { x: a.minX + hx, y: a.maxY + hy },
    { x: a.minX - hx, y: a.minY + hy },
    { x: a.minX + hx, y: a.minY - hy }
  ]
  const others = otherFootprints(doc, catalogs, item.uuid)
  for (const s of spots) {
    const rect = footprint({ ...s, yaw: item.yaw }, rn.width, rn.depth)
    if (!others.some((o) => overlaps(rect, o.rect))) return s
  }
  return null
}
