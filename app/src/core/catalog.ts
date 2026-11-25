// Truss catalogue as stored in data/trusses/*.json. No part data in code.

export interface TrussProfile {
  type: 'tube' | 'ladder' | 'triangle' | 'square'
  chords: number
  outer_mm: number
  chord_spacing_mm: number
  chord_diameter_mm: number
  brace_diameter_mm: number | null
}

export interface CatalogPart {
  id: string
  kind: string
  length_mm?: number
  weight_kg: number | null
  source: string
  verified: boolean
}

export interface TrussCatalog {
  schema_version: number
  manufacturer: string
  system: string
  profile: TrussProfile
  parts: CatalogPart[]
}

export function parseCatalog(json: unknown): TrussCatalog {
  const c = json as TrussCatalog
  if (!c || c.schema_version !== 1) throw new Error('catalogue: schema_version must be 1')
  if (!c.profile || !Array.isArray(c.parts)) throw new Error('catalogue: profile or parts missing')
  const ids = new Set<string>()
  for (const p of c.parts) {
    if (ids.has(p.id)) throw new Error(`catalogue: part id ${p.id} used twice`)
    ids.add(p.id)
    if (p.kind === 'straight' && !(p.length_mm && p.length_mm > 0)) {
      throw new Error(`catalogue: ${p.id} has no length_mm`)
    }
  }
  return c
}

/** Straight parts, shortest first. */
export function straights(c: TrussCatalog): CatalogPart[] {
  return c.parts
    .filter((p) => p.kind === 'straight')
    .sort((a, b) => (a.length_mm ?? 0) - (b.length_mm ?? 0))
}

export function findPart(c: TrussCatalog, id: string): CatalogPart | undefined {
  return c.parts.find((p) => p.id === id)
}
