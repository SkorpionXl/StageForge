// Parts list (Stückliste): parts grouped by article number with guide weights.
// CSV for spreadsheets: ";" as separator, UTF-8 with BOM (Excel), CRLF line ends,
// numbers in the UI language (decimal comma in German). Safety notice in the header (SPEC 11).

import { findPart, isUnverified, type CatalogPart, type Catalog, type Catalogs } from './catalog'
import { formatNumber, t } from './i18n'
import type { Item, SceneDoc } from './model'
import { resolvePlatform } from './platform'

export interface BomRow {
  articleNo: string
  description: string
  qty: number
  /** kg, null = not in the catalogue */
  unitWeight: number | null
  totalWeight: number | null
  /** null = nothing to verify (generic parts) */
  verified: boolean | null
  sortKey: string
}

export interface Bom {
  rows: BomRow[]
  /** sum of all known weights (kg) */
  knownWeight: number
  /** number of parts (not rows) without weight */
  partsWithoutWeight: number
  /** platform legs are not listed yet (no leg parts in the catalogue, spike S5) */
  hasPlatforms: boolean
}

const metres = (mm: number): string => formatNumber(mm / 1000)

interface Group {
  part: CatalogPart
  catalog: Catalog
  qty: number
  description: string
  sortKey: string
}

/** Grouping key, description and sort key of one item, or null if its part is unknown. */
function describe(item: Item, catalogs: Catalogs): Omit<Group, 'qty'> & { key: string } | null {
  const found = findPart(catalogs, item.catalogId)
  if (!found) return null
  const { part, catalog } = found
  if (catalog.category === 'truss') {
    const description =
      part.kind === 'straight' && part.length_mm
        ? t('bom.straight', { manufacturer: catalog.manufacturer, system: catalog.system, length: metres(part.length_mm) })
        : `${catalog.manufacturer} ${catalog.system} ${part.kind}`
    const sortKey = `1|${catalog.system}|${part.kind}|${String(part.length_mm ?? 0).padStart(6, '0')}|${part.id}`
    return { key: part.id, part, catalog, description, sortKey }
  }
  if (item.type !== 'platform') return null
  const r = resolvePlatform(item, catalogs)
  if (!r) return null
  const maker = [catalog.manufacturer === 'Generic' ? t('platform.generic') : catalog.manufacturer, part.series ?? '']
    .filter(Boolean)
    .join(' ')
  const extras = [
    part.use ? t(part.use === 'indoor' ? 'platform.indoor' : 'platform.outdoor') : '',
    r.custom ? `(${t('bom.customSize')})` : ''
  ].filter(Boolean)
  const description = [
    t('bom.platform', { manufacturer: maker, size: `${metres(r.width)} × ${metres(r.depth)} m` }),
    ...extras
  ].join(' ')
  const size = `${Math.round(r.width)}x${Math.round(r.depth)}`
  return {
    key: r.custom ? `${part.id}|${size}` : part.id,
    part,
    catalog,
    description,
    sortKey: `2|${catalog.manufacturer}|${String(Math.round(r.width * r.depth)).padStart(10, '0')}|${part.id}|${size}`
  }
}

export function buildBom(doc: SceneDoc, catalogs: Catalogs): Bom {
  const groups = new Map<string, Group>()
  for (const item of doc.items) {
    const d = describe(item, catalogs)
    if (!d) continue
    const g = groups.get(d.key)
    if (g) g.qty++
    else groups.set(d.key, { part: d.part, catalog: d.catalog, description: d.description, sortKey: d.sortKey, qty: 1 })
  }

  const rows: BomRow[] = [...groups.values()].map((g) => {
    const unitWeight = g.part.weight_kg
    return {
      articleNo: g.part.id,
      description: g.description,
      qty: g.qty,
      unitWeight,
      totalWeight: unitWeight === null ? null : Math.round(unitWeight * g.qty * 1000) / 1000,
      verified: g.part.verified === undefined ? null : !isUnverified(g.part),
      sortKey: g.sortKey
    }
  })
  rows.sort((a, b) => a.sortKey.localeCompare(b.sortKey))
  return {
    rows,
    knownWeight: Math.round(rows.reduce((s, r) => s + (r.totalWeight ?? 0), 0) * 1000) / 1000,
    partsWithoutWeight: rows.reduce((s, r) => s + (r.unitWeight === null ? r.qty : 0), 0),
    hasPlatforms: doc.items.some((i) => i.type === 'platform')
  }
}

const SEP = ';'

function cell(v: string | number | null): string {
  if (v === null) return ''
  const s = typeof v === 'number' ? formatNumber(v, 3) : v
  return /[";\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

const line = (...cells: (string | number | null)[]): string => cells.map(cell).join(SEP)

export function bomCsv(bom: Bom, projectName: string, date: string): string {
  const weight = (w: number | null): string | number => (w === null ? t('bom.unknown') : w)
  const verified = (v: boolean | null): string => (v === null ? '' : v ? t('bom.yes') : t('bom.no'))
  const lines = [
    line(t('bom.title'), projectName),
    line(t('bom.date'), date),
    line(t('safety.title'), t('safety.short')),
    '',
    line(t('bom.articleNo'), t('bom.description'), t('bom.qty'), t('bom.unitWeight'), t('bom.totalWeight'), t('bom.verified')),
    ...bom.rows.map((r) =>
      line(r.articleNo, r.description, r.qty, weight(r.unitWeight), weight(r.totalWeight), verified(r.verified))
    ),
    '',
    line(t('bom.sum'), null, bom.rows.reduce((s, r) => s + r.qty, 0), null, bom.knownWeight, null),
    ...(bom.partsWithoutWeight ? [line(t('bom.missingWeights', { count: bom.partsWithoutWeight }))] : []),
    ...(bom.hasPlatforms ? [line(t('bom.legsMissing'))] : [])
  ]
  return '﻿' + lines.join('\r\n') + '\r\n'
}
