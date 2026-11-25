// Parts list (Stückliste): parts grouped by article number with guide weights.
// CSV for spreadsheets: ";" as separator, UTF-8 with BOM (Excel), CRLF line ends,
// numbers in the UI language (decimal comma in German). Safety notice in the header (SPEC 11).

import { findPart, isUnverified, type Catalogs } from './catalog'
import { formatNumber, t } from './i18n'
import type { SceneDoc } from './model'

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
}

export function buildBom(doc: SceneDoc, catalogs: Catalogs): Bom {
  const counts = new Map<string, number>()
  for (const item of doc.items) counts.set(item.catalogId, (counts.get(item.catalogId) ?? 0) + 1)

  const rows: BomRow[] = []
  for (const [id, qty] of counts) {
    const found = findPart(catalogs, id)
    if (!found) continue
    const { part, catalog } = found
    const system = catalog.category === 'truss' ? catalog.system : ''
    const description =
      part.kind === 'straight' && part.length_mm
        ? t('bom.straight', {
            manufacturer: catalog.manufacturer,
            system,
            length: formatNumber(part.length_mm / 1000)
          })
        : `${catalog.manufacturer} ${system} ${part.kind}`.replace(/\s+/g, ' ')
    const unitWeight = part.weight_kg
    rows.push({
      articleNo: id,
      description,
      qty,
      unitWeight,
      totalWeight: unitWeight === null ? null : Math.round(unitWeight * qty * 1000) / 1000,
      verified: part.verified === undefined ? null : !isUnverified(part),
      sortKey: `${catalog.category}|${system}|${part.kind}|${String(part.length_mm ?? 0).padStart(6, '0')}|${id}`
    })
  }
  rows.sort((a, b) => a.sortKey.localeCompare(b.sortKey))
  return {
    rows,
    knownWeight: Math.round(rows.reduce((s, r) => s + (r.totalWeight ?? 0), 0) * 1000) / 1000,
    partsWithoutWeight: rows.reduce((s, r) => s + (r.unitWeight === null ? r.qty : 0), 0)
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
    ...(bom.partsWithoutWeight ? [line(t('bom.missingWeights', { count: bom.partsWithoutWeight }))] : [])
  ]
  return '﻿' + lines.join('\r\n') + '\r\n'
}
