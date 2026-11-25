// Part catalogues from data/ (trusses and platforms): types and lookups.
// Checking the JSON files lives in catalogCheck.ts (main process only).
// No part data lives in code – everything comes from the JSON files.

export type CatalogCategory = 'truss' | 'platform'
export type ProfileType = 'tube' | 'ladder' | 'triangle' | 'square'
export type PartKind =
  | 'straight'
  | 'corner'
  | 't_joint'
  | 'cross'
  | 'box_corner'
  | 'base_plate'
  | 'circle_part'
  | 'platform'

export interface Source {
  id: string
  title: string
  url: string
}

export interface TrussProfile {
  type: ProfileType
  chords: number
  outer_mm: number
  outer_height_mm?: number | null
  chord_spacing_mm: number
  chord_diameter_mm: number
  chord_wall_mm: number | null
  brace_diameter_mm: number | null
  brace_wall_mm: number | null
  material?: string
  connector?: string
  notes?: string
}

export interface CatalogPart {
  id: string
  kind: PartKind
  weight_kg: number | null
  source?: string
  verified?: boolean
  length_mm?: number
  ways?: number
  angle_deg?: number
  plane?: 'H' | 'V'
  geometry?: Record<string, unknown> | null
  circle_diameter_mm?: number
  arc_deg?: number
  width_mm?: number | null
  depth_mm?: number | null
  series?: string
  use?: 'indoor' | 'outdoor'
  conflict?: string
  notes?: string
}

interface CatalogBase {
  file: string
  manufacturer: string
  description: string
  sources: Source[]
  parts: CatalogPart[]
}

export interface TrussCatalog extends CatalogBase {
  category: 'truss'
  system: string
  profile: TrussProfile
  verification: string
}

export interface PlatformCatalog extends CatalogBase {
  category: 'platform'
  verification?: string
  series?: Record<string, Record<string, unknown>>
  defaults?: Record<string, unknown>
}

export type Catalog = TrussCatalog | PlatformCatalog

export interface Catalogs {
  /** by system, e.g. "F34" */
  trusses: Record<string, TrussCatalog>
  /** by manufacturer, e.g. "Bütec" */
  platforms: Record<string, PlatformCatalog>
}

/** One JSON file as read from disk. */
export interface CatalogFile {
  category: CatalogCategory
  file: string
  json: unknown
}

export interface FoundPart {
  part: CatalogPart
  catalog: Catalog
}

export function findPart(c: Catalogs, id: string): FoundPart | undefined {
  for (const catalog of [...Object.values(c.trusses), ...Object.values(c.platforms)]) {
    const part = catalog.parts.find((p) => p.id === id)
    if (part) return { part, catalog }
  }
  return undefined
}

/** Straight truss parts, shortest first. */
export function straightParts(c: TrussCatalog): CatalogPart[] {
  return c.parts
    .filter((p) => p.kind === 'straight')
    .sort((a, b) => (a.length_mm ?? 0) - (b.length_mm ?? 0))
}

/** True only for manufacturer data that has not been checked yet (generic parts have no flag). */
export function isUnverified(p: CatalogPart): boolean {
  return p.verified === false
}

export function trussSystems(c: Catalogs): string[] {
  return Object.keys(c.trusses).sort()
}
