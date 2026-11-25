// Project file (.json). Stores only placements and catalogue ids;
// lengths and weights are always re-read from the catalogue.

import { findPart, type TrussCatalog } from './catalog'
import { normDeg, type PlacedPart } from './placement'

export const PROJECT_FORMAT = 'stageforge-project'
export const PROJECT_VERSION = 1

interface StoredPart {
  uuid: string
  catalogId: string
  x: number
  y: number
  z: number
  yaw: number
  roll: number
}

export function serializeProject(parts: PlacedPart[]): string {
  const stored: StoredPart[] = parts.map(({ uuid, catalogId, x, y, z, yaw, roll }) => ({
    uuid, catalogId, x, y, z, yaw, roll
  }))
  return JSON.stringify({ format: PROJECT_FORMAT, version: PROJECT_VERSION, parts: stored }, null, 2)
}

export function parseProject(
  text: string,
  catalog: TrussCatalog
): { parts: PlacedPart[]; warnings: string[] } {
  const data = JSON.parse(text)
  if (data?.format !== PROJECT_FORMAT) throw new Error('not a StageForge project file')
  if (data.version !== PROJECT_VERSION) throw new Error(`unsupported project version ${data.version}`)
  const parts: PlacedPart[] = []
  const warnings: string[] = []
  const seen = new Set<string>()
  for (const s of data.parts as StoredPart[]) {
    const part = findPart(catalog, s.catalogId)
    if (!part || part.kind !== 'straight' || !part.length_mm) {
      warnings.push(`unknown part ${s.catalogId} skipped`)
      continue
    }
    if (typeof s.uuid !== 'string' || seen.has(s.uuid)) {
      warnings.push(`part ${s.catalogId}: missing or duplicate uuid, new one assigned`)
      s.uuid = crypto.randomUUID()
    }
    seen.add(s.uuid)
    const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0)
    parts.push({
      uuid: s.uuid,
      catalogId: s.catalogId,
      length: part.length_mm,
      x: num(s.x),
      y: num(s.y),
      z: num(s.z),
      yaw: normDeg(Math.round(num(s.yaw) / 90) * 90),
      roll: normDeg(Math.round(num(s.roll) / 90) * 90)
    })
  }
  return { parts, warnings }
}
