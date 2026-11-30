// Parts list (Stückliste): parts grouped by article number with guide weights.
// CSV for spreadsheets: ";" as separator, UTF-8 with BOM (Excel), CRLF line ends,
// numbers in the UI language (decimal comma in German). Safety notice in the header (SPEC 11).

import { findPart, isUnverified, type Catalogs } from './catalog'
import type { FixtureTypes } from './gdtf'
import { formatNumber, t } from './i18n'
import type { Item, SceneDoc } from './model'
import { resolvePlatform } from './platform'

export interface BomRow {
  articleNo: string
  description: string
  qty: number
  /** kg, null = not known */
  unitWeight: number | null
  totalWeight: number | null
  /** null = nothing to verify (generic parts, GDTF data) */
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

type Line = Omit<BomRow, 'qty' | 'totalWeight'> & { key: string }

/** One parts-list line for an item, or null if its part / fixture type is unknown. */
function lineOf(item: Item, catalogs: Catalogs, types: FixtureTypes): Line | null {
  if (item.type === 'fixture') {
    const ft = types[item.fixtureType]
    if (!ft) return null
    return {
      key: `fixture|${ft.key}`,
      articleNo: ft.shortName || ft.name,
      description: [ft.manufacturer, ft.longName || ft.name].filter(Boolean).join(' '),
      unitWeight: ft.weightKg,
      verified: null,
      sortKey: `3|${ft.manufacturer}|${ft.name}|${ft.key}`
    }
  }
  const found = findPart(catalogs, item.catalogId)
  if (!found) return null
  const { part, catalog } = found
  const verified = part.verified === undefined ? null : !isUnverified(part)
  if (catalog.category === 'truss') {
    const description =
      part.kind === 'straight' && part.length_mm
        ? t('bom.straight', { manufacturer: catalog.manufacturer, system: catalog.system, length: metres(part.length_mm) })
        : `${catalog.manufacturer} ${catalog.system} ${part.kind}`
    const sortKey = `1|${catalog.system}|${part.kind}|${String(part.length_mm ?? 0).padStart(6, '0')}|${part.id}`
    return { key: part.id, articleNo: part.id, description, unitWeight: part.weight_kg, verified, sortKey }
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
  const description = [t('bom.platform', { manufacturer: maker, size: `${metres(r.width)} × ${metres(r.depth)} m` }), ...extras].join(' ')
  const size = `${Math.round(r.width)}x${Math.round(r.depth)}`
  return {
    key: r.custom ? `${part.id}|${size}` : part.id,
    articleNo: part.id,
    description,
    unitWeight: part.weight_kg,
    verified,
    sortKey: `2|${catalog.manufacturer}|${String(Math.round(r.width * r.depth)).padStart(10, '0')}|${part.id}|${size}`
  }
}

export function buildBom(doc: SceneDoc, catalogs: Catalogs, types: FixtureTypes = {}): Bom {
  const groups = new Map<string, { line: Line; qty: number }>()
  for (const item of doc.items) {
    const line = lineOf(item, catalogs, types)
    if (!line) continue
    const g = groups.get(line.key)
    if (g) g.qty++
    else groups.set(line.key, { line, qty: 1 })
  }
  const rows: BomRow[] = [...groups.values()].map(({ line, qty }) => ({
    articleNo: line.articleNo,
    description: line.description,
    qty,
    unitWeight: line.unitWeight,
    totalWeight: line.unitWeight === null ? null : Math.round(line.unitWeight * qty * 1000) / 1000,
    verified: line.verified,
    sortKey: line.sortKey
  }))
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
