// Project file (.json). Stores placements and catalogue ids only;
// lengths and weights are always re-read from the catalogue.
// Version 1 = files of the first prototype ("parts", F34 only), still readable.

import type { Catalogs } from './catalog'
import type { Notice } from './i18n'
import { snapDeg } from './math'
import { newTruss, resolveTruss, type Item, type SceneDoc } from './model'
import { rollStep } from './truss'

export const PROJECT_FORMAT = 'stageforge-project'
export const PROJECT_VERSION = 2

/** Thrown for files that cannot be read at all. */
export class ProjectError extends Error {
  constructor(readonly notice: Notice) {
    super(notice.key)
    this.name = 'ProjectError'
  }
}

export function serializeProject(doc: SceneDoc): string {
  const items = doc.items.map((i) => ({
    type: i.type,
    uuid: i.uuid,
    catalogId: i.catalogId,
    name: i.name,
    position: i.position,
    x: i.x,
    y: i.y,
    z: i.z,
    yaw: i.yaw,
    pitch: i.pitch,
    roll: i.roll
  }))
  return JSON.stringify({ format: PROJECT_FORMAT, version: PROJECT_VERSION, items }, null, 2) + '\n'
}

export interface ParsedProject {
  doc: SceneDoc
  warnings: Notice[]
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0)
const str = (v: unknown): string => (typeof v === 'string' ? v : '')

export function parseProject(text: string, catalogs: Catalogs): ParsedProject {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new ProjectError({ key: 'project.invalidJson' })
  }
  if (typeof data !== 'object' || data === null || (data as { format?: unknown }).format !== PROJECT_FORMAT) {
    throw new ProjectError({ key: 'project.notAProject' })
  }
  const { version } = data as { version?: unknown }
  let raw: unknown
  if (version === 1) raw = (data as { parts?: unknown }).parts
  else if (version === 2) raw = (data as { items?: unknown }).items
  else throw new ProjectError({ key: 'project.unsupportedVersion', params: { version: String(version) } })

  const items: Item[] = []
  const warnings: Notice[] = []
  const seen = new Set<string>()
  for (const entry of Array.isArray(raw) ? raw : []) {
    const e = (typeof entry === 'object' && entry !== null ? entry : {}) as Record<string, unknown>
    const catalogId = str(e.catalogId)
    const type = version === 1 ? 'truss' : e.type
    const resolved = type === 'truss' ? resolveTruss({ catalogId }, catalogs) : undefined
    if (!resolved) {
      warnings.push({ key: 'project.unknownPart', params: { id: catalogId || '?' } })
      continue
    }
    let uuid = str(e.uuid)
    if (!UUID_RE.test(uuid) || seen.has(uuid.toLowerCase())) {
      warnings.push({ key: 'project.newUuid', params: { id: catalogId } })
      uuid = crypto.randomUUID()
    }
    seen.add(uuid.toLowerCase())
    items.push(
      newTruss(
        catalogId,
        {
          name: str(e.name),
          position: str(e.position),
          x: num(e.x),
          y: num(e.y),
          z: num(e.z),
          yaw: snapDeg(num(e.yaw), 90),
          pitch: snapDeg(num(e.pitch), 90),
          roll: snapDeg(num(e.roll), rollStep(resolved.catalog.profile))
        },
        uuid
      )
    )
  }
  return { doc: { items }, warnings }
}
