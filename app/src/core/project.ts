// Project file (.json). Stores placements and catalogue ids; lengths, sizes and weights are
// always re-read from the catalogue. The GDTF files of the fixtures are embedded (base64),
// so a project can be moved to another computer as one file.
// Version 1 = files of the first prototype ("parts", F34 only), still readable.

import { fromBase64, toBase64 } from './base64'
import type { Catalogs } from './catalog'
import { findMode, type FixtureTypes } from './gdtf'
import type { Notice } from './i18n'
import { snapDeg } from './math'
import {
  DEFAULT_FIXTURE_LAYER,
  newFixture,
  newPlatform,
  newTruss,
  resolveTruss,
  type Item,
  type SceneDoc
} from './model'
import { UNIVERSE_SIZE } from './patch'
import { minHeight, resolvePlatform } from './platform'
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

function stored(i: Item): Record<string, unknown> {
  const base = { type: i.type, uuid: i.uuid, name: i.name }
  switch (i.type) {
    case 'truss':
      return { ...base, catalogId: i.catalogId, position: i.position, x: i.x, y: i.y, z: i.z, yaw: i.yaw, pitch: i.pitch, roll: i.roll }
    case 'platform':
      return { ...base, catalogId: i.catalogId, x: i.x, y: i.y, height: i.height, yaw: i.yaw, width: i.width, depth: i.depth }
    case 'fixture':
      return {
        ...base,
        fixtureType: i.fixtureType,
        mode: i.mode,
        position: i.position,
        layer: i.layer,
        fixtureId: i.fixtureId,
        universe: i.universe,
        address: i.address,
        x: i.x,
        y: i.y,
        z: i.z,
        yaw: i.yaw,
        mount: i.mount
      }
  }
}

/** `gdtf` = file name → content of the GDTF files; only those used by fixtures are embedded. */
export function serializeProject(doc: SceneDoc, gdtf: Record<string, Uint8Array> = {}): string {
  const items = doc.items.map(stored)
  const used = [...new Set(doc.items.flatMap((i) => (i.type === 'fixture' ? [i.fixtureType] : [])))].sort()
  const fixtureTypes = used.flatMap((file) => {
    const bytes = gdtf[file]
    return bytes ? [{ file, data: toBase64(bytes) }] : []
  })
  return JSON.stringify({ format: PROJECT_FORMAT, version: PROJECT_VERSION, items, fixtureTypes }, null, 2) + '\n'
}

function readJson(text: string): Record<string, unknown> {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new ProjectError({ key: 'project.invalidJson' })
  }
  if (typeof data !== 'object' || data === null || (data as { format?: unknown }).format !== PROJECT_FORMAT) {
    throw new ProjectError({ key: 'project.notAProject' })
  }
  return data as Record<string, unknown>
}

/** The GDTF files embedded in a project (read them with readGdtf before parseProject). */
export function projectGdtfFiles(text: string): { file: string; bytes: Uint8Array }[] {
  const list = readJson(text).fixtureTypes
  if (!Array.isArray(list)) return []
  return list.flatMap((e: unknown) => {
    const { file, data } = (typeof e === 'object' && e !== null ? e : {}) as { file?: unknown; data?: unknown }
    if (typeof file !== 'string' || typeof data !== 'string') return []
    try {
      return [{ file, bytes: fromBase64(data) }]
    } catch {
      return []
    }
  })
}

export interface ParsedProject {
  doc: SceneDoc
  warnings: Notice[]
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0)
const str = (v: unknown): string => (typeof v === 'string' ? v : '')
const size = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null)
const int = (v: unknown, min: number, fallback: number): number =>
  typeof v === 'number' && Number.isInteger(v) && v >= min ? v : fallback

/** Builds an item from one stored entry, or null if its part / fixture type is unknown. */
function readItem(
  e: Record<string, unknown>,
  type: unknown,
  uuid: string,
  catalogs: Catalogs,
  types: FixtureTypes,
  warnings: Notice[]
): Item | null {
  const catalogId = str(e.catalogId)
  if (type === 'truss') {
    const r = resolveTruss({ catalogId }, catalogs)
    if (!r) return null
    return newTruss(
      catalogId,
      {
        name: str(e.name),
        position: str(e.position),
        x: num(e.x),
        y: num(e.y),
        z: num(e.z),
        yaw: snapDeg(num(e.yaw), 90),
        pitch: snapDeg(num(e.pitch), 90),
        roll: snapDeg(num(e.roll), rollStep(r.catalog.profile))
      },
      uuid
    )
  }
  if (type === 'platform') {
    const width = size(e.width)
    const depth = size(e.depth)
    const r = resolvePlatform({ catalogId, width, depth }, catalogs)
    if (!r) return null
    return newPlatform(
      catalogId,
      {
        name: str(e.name),
        x: num(e.x),
        y: num(e.y),
        height: Math.max(num(e.height), minHeight(r.spec)),
        yaw: snapDeg(num(e.yaw), 90),
        width: r.custom ? width : null,
        depth: r.custom ? depth : null
      },
      uuid
    )
  }
  if (type === 'fixture') {
    const fixtureType = types[str(e.fixtureType)]
    if (!fixtureType) return null
    let mode = str(e.mode)
    if (!findMode(fixtureType, mode)) {
      warnings.push({ key: 'project.unknownMode', params: { mode, type: fixtureType.name } })
      mode = fixtureType.modes[0].name
    }
    const address = int(e.address, 1, 0)
    return newFixture(
      fixtureType.key,
      mode,
      {
        name: str(e.name),
        position: str(e.position),
        layer: str(e.layer) || DEFAULT_FIXTURE_LAYER,
        fixtureId: int(e.fixtureId, 1, 1),
        universe: int(e.universe, 1, 1),
        address: address >= 1 && address <= UNIVERSE_SIZE ? address : null,
        x: num(e.x),
        y: num(e.y),
        z: num(e.z),
        yaw: snapDeg(num(e.yaw), 90),
        mount: e.mount === 'standing' ? 'standing' : 'hanging'
      },
      uuid
    )
  }
  return null
}

export function parseProject(text: string, catalogs: Catalogs, types: FixtureTypes = {}): ParsedProject {
  const data = readJson(text)
  const { version } = data
  let raw: unknown
  if (version === 1) raw = data.parts
  else if (version === 2) raw = data.items
  else throw new ProjectError({ key: 'project.unsupportedVersion', params: { version: String(version) } })

  const items: Item[] = []
  const warnings: Notice[] = []
  const seen = new Set<string>()
  for (const entry of Array.isArray(raw) ? raw : []) {
    const e = (typeof entry === 'object' && entry !== null ? entry : {}) as Record<string, unknown>
    const label = str(e.catalogId) || str(e.fixtureType) || '?'
    let uuid = str(e.uuid)
    const fresh = !UUID_RE.test(uuid) || seen.has(uuid.toLowerCase())
    if (fresh) uuid = crypto.randomUUID()
    const item = readItem(e, version === 1 ? 'truss' : e.type, uuid, catalogs, types, warnings)
    if (!item) {
      warnings.push({ key: 'project.unknownPart', params: { id: label } })
      continue
    }
    if (fresh) warnings.push({ key: 'project.newUuid', params: { id: label } })
    seen.add(uuid.toLowerCase())
    items.push(item)
  }
  return { doc: { items }, warnings }
}
