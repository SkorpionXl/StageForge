// Checks catalogue JSON files: structure with the JSON schemas in ./schemas,
// cross-references in code. Runs in the main process (Ajv compiles code, which the
// renderer's content security policy does not allow) and in the tests.

import Ajv2020 from 'ajv/dist/2020'
import type { ErrorObject, ValidateFunction } from 'ajv'
import type { Catalog, CatalogCategory, CatalogFile, CatalogPart, Catalogs, PlatformCatalog, Source, TrussCatalog } from './catalog'
import platformSchema from './schemas/platform.schema.json'
import trussSchema from './schemas/truss.schema.json'

/** All problems found while loading, so they can be fixed in one go. */
export class CatalogError extends Error {
  constructor(readonly problems: string[]) {
    super(problems.join('\n'))
    this.name = 'CatalogError'
  }
}

let validators: Record<CatalogCategory, ValidateFunction> | null = null

function getValidators(): Record<CatalogCategory, ValidateFunction> {
  if (!validators) {
    const ajv = new Ajv2020({ allErrors: true, strict: true, strictTypes: false, strictRequired: false })
    validators = { truss: ajv.compile(trussSchema), platform: ajv.compile(platformSchema) }
  }
  return validators
}

function describe(file: string, json: unknown, e: ErrorObject): string {
  // "/parts/3/weight_kg" -> "part F34200: weight_kg ..."
  const m = /^\/parts\/(\d+)(\/.*)?$/.exec(e.instancePath)
  let where = e.instancePath || '/'
  if (m && isRecord(json) && Array.isArray(json.parts)) {
    const part: unknown = json.parts[Number(m[1])]
    const id = isRecord(part) && typeof part.id === 'string' ? part.id : `#${Number(m[1]) + 1}`
    where = `part ${id}${m[2] ? ` ${m[2].slice(1)}` : ''}`
  }
  const extra =
    e.keyword === 'additionalProperties' ? ` (${String(e.params.additionalProperty)})` : ''
  return `${file}: ${where} ${e.message ?? 'is invalid'}${extra}`
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

/** Schema check plus cross-references inside one file. Returns problems (empty = ok). */
export function checkCatalogFile(f: CatalogFile): string[] {
  const validate = getValidators()[f.category]
  if (!validate(f.json)) return (validate.errors ?? []).map((e) => describe(f.file, f.json, e))

  const c = f.json as Omit<Catalog, 'category' | 'file'>
  const problems: string[] = []
  const sourceIds = new Set<string>()
  for (const s of c.sources ?? []) {
    if (sourceIds.has(s.id)) problems.push(`${f.file}: source id ${s.id} is used twice`)
    sourceIds.add(s.id)
  }
  const partIds = new Set<string>()
  for (const p of c.parts) {
    if (partIds.has(p.id)) problems.push(`${f.file}: part id ${p.id} is used twice`)
    partIds.add(p.id)
    if (p.source !== undefined && !sourceIds.has(p.source)) {
      problems.push(`${f.file}: part ${p.id} source ${p.source} is not in "sources"`)
    }
  }
  return problems
}

/** Checks all files and builds the lookup tables. Throws CatalogError with every problem found. */
export function buildCatalogs(files: CatalogFile[]): Catalogs {
  const problems: string[] = []
  const catalogs: Catalogs = { trusses: {}, platforms: {} }
  const owner = new Map<string, string>() // part id -> file

  for (const f of files) {
    const found = checkCatalogFile(f)
    if (found.length) {
      problems.push(...found)
      continue
    }
    if (f.category === 'truss') {
      const c: TrussCatalog = { ...(f.json as Omit<TrussCatalog, 'category' | 'file'>), category: 'truss', file: f.file }
      const other = catalogs.trusses[c.system]
      if (other) problems.push(`${f.file}: system ${c.system} is already defined in ${other.file}`)
      else catalogs.trusses[c.system] = c
    } else {
      const raw = f.json as Omit<PlatformCatalog, 'category' | 'file' | 'sources'> & { sources?: Source[] }
      const c: PlatformCatalog = { ...raw, sources: raw.sources ?? [], category: 'platform', file: f.file }
      const other = catalogs.platforms[c.manufacturer]
      if (other) problems.push(`${f.file}: manufacturer ${c.manufacturer} is already defined in ${other.file}`)
      else catalogs.platforms[c.manufacturer] = c
    }
    for (const p of (f.json as { parts: CatalogPart[] }).parts) {
      const first = owner.get(p.id)
      if (first) problems.push(`${f.file}: part id ${p.id} also exists in ${first}`)
      else owner.set(p.id, f.file)
    }
  }
  if (problems.length) throw new CatalogError(problems)
  return catalogs
}

