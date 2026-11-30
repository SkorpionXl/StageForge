// Which 3D shape an item needs. Items with the same key share one mesh in the view
// and one Symdef + .glb in the MVR. The key is also the .glb file name (FAT/NTFS safe).
//   truss:    the catalogue id (the shape depends only on the part)
//   platform: catalogue id + size + height (the legs depend on the height)

import type { Catalogs } from './catalog'
import { resolveTruss, type Item } from './model'
import { resolvePlatform } from './platform'

export type GeometryRef =
  | { kind: 'truss'; key: string; catalogId: string }
  | { kind: 'platform'; key: string; catalogId: string; width: number; depth: number; height: number }

export function geometryRef(item: Item, catalogs: Catalogs): GeometryRef | undefined {
  if (item.type === 'truss') {
    return resolveTruss(item, catalogs) ? { kind: 'truss', key: item.catalogId, catalogId: item.catalogId } : undefined
  }
  const r = resolvePlatform(item, catalogs)
  if (!r) return undefined
  const width = Math.round(r.width)
  const depth = Math.round(r.depth)
  const height = Math.round(item.height)
  return {
    kind: 'platform',
    key: `${item.catalogId}_${width}x${depth}_h${height}`,
    catalogId: item.catalogId,
    width,
    depth,
    height
  }
}
