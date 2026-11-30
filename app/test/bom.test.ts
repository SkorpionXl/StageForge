import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { bomCsv, buildBom } from '../src/core/bom'
import { straightParts, type Catalogs } from '../src/core/catalog'
import { setLanguage, t } from '../src/core/i18n'
import { newPlatform, newTruss } from '../src/core/model'
import { realCatalogs } from './helpers'

let c: Catalogs
beforeAll(async () => {
  c = await realCatalogs()
})
beforeEach(() => setLanguage('en'))

const withWeight = (system: string) => {
  const p = straightParts(c.trusses[system]).find((x) => x.weight_kg !== null)
  if (!p || p.weight_kg === null) throw new Error(`no weighed straight in ${system}`)
  return { id: p.id, kg: p.weight_kg }
}
const withoutWeight = (system: string): string | undefined =>
  straightParts(c.trusses[system]).find((x) => x.weight_kg === null)?.id

describe('buildBom', () => {
  it('groups by article number with unit and total weight', () => {
    const w = withWeight('F34')
    const bom = buildBom({ items: [newTruss(w.id), newTruss(w.id), newTruss(w.id)] }, c)
    expect(bom.rows).toHaveLength(1)
    expect(bom.rows[0]).toMatchObject({ articleNo: w.id, qty: 3, unitWeight: w.kg, verified: false })
    expect(bom.rows[0].totalWeight).toBeCloseTo(w.kg * 3, 6)
    expect(bom.knownWeight).toBeCloseTo(w.kg * 3, 6)
  })

  it('counts parts without a weight and keeps them out of the sum', () => {
    const missing = withoutWeight('F31') // F31 has no weights in the catalogue
    if (!missing) return
    const w = withWeight('F34')
    const bom = buildBom({ items: [newTruss(missing), newTruss(missing), newTruss(w.id)] }, c)
    expect(bom.partsWithoutWeight).toBe(2)
    expect(bom.knownWeight).toBeCloseTo(w.kg, 6)
    expect(bom.rows.find((r) => r.articleNo === missing)?.totalWeight).toBeNull()
  })

  it('sorts by system and length', () => {
    const s = straightParts(c.trusses.F34)
    const bom = buildBom({ items: [newTruss(s[3].id), newTruss(s[0].id), newTruss(withWeight('F33').id)] }, c)
    expect(bom.rows.map((r) => r.articleNo)).toEqual([withWeight('F33').id, s[0].id, s[3].id])
  })
})

describe('platforms in the parts list', () => {
  it('after the trusses, custom sizes counted per size, Bütec weight, legs note', () => {
    const buetec = c.platforms['Bütec'].parts.find((p) => p.weight_kg !== null)
    if (!buetec || buetec.weight_kg === null) throw new Error('no Bütec weight in data')
    const items = [
      newPlatform('GEN-CUSTOM', { height: 400, width: 1500, depth: 750 }),
      newPlatform('GEN-CUSTOM', { height: 800, width: 1500, depth: 750 }),
      newPlatform('GEN-CUSTOM', { height: 400, width: 1000, depth: 500 }),
      newPlatform(buetec.id, { height: 800 }),
      newPlatform(buetec.id, { height: 600 }),
      newTruss(withWeight('F34').id)
    ]
    const bom = buildBom({ items }, c)
    expect(bom.rows[0].articleNo).toBe(withWeight('F34').id)
    expect(bom.rows.filter((r) => r.articleNo === 'GEN-CUSTOM').map((r) => r.qty).sort()).toEqual([1, 2])
    const b = bom.rows.find((r) => r.articleNo === buetec.id)
    expect(b).toMatchObject({ qty: 2, unitWeight: buetec.weight_kg, verified: false })
    expect(b?.description).toContain('2 × 1 m')
    expect(bom.hasPlatforms).toBe(true)
    expect(bomCsv(bom, 'P', 'D')).toContain(t('bom.legsMissing'))
  })
})

describe('bomCsv', () => {
  it('header with safety notice, semicolons, BOM, CRLF', () => {
    const w = withWeight('F34')
    const csv = bomCsv(buildBom({ items: [newTruss(w.id)] }, c), 'Test; "show"', '2026-11-25')
    expect(csv.startsWith('﻿')).toBe(true)
    expect(csv).toContain('\r\n')
    const lines = csv.slice(1).split('\r\n')
    expect(lines[0]).toBe(`${t('bom.title')};"Test; ""show"""`)
    expect(lines[2]).toContain(t('safety.short').slice(0, 20))
    expect(lines[4].split(';')).toHaveLength(6)
    expect(lines[5].startsWith(`${w.id};`)).toBe(true)
  })

  it('German: decimal comma and German headers', () => {
    setLanguage('de')
    const w = straightParts(c.trusses.F34).find((p) => p.weight_kg !== null && !Number.isInteger(p.weight_kg))
    if (!w || w.weight_kg === null) return
    const csv = bomCsv(buildBom({ items: [newTruss(w.id)] }, c), 'P', 'D')
    expect(csv).toContain('Artikelnummer;Bezeichnung;Anzahl')
    expect(csv).toContain(String(w.weight_kg).replace('.', ','))
    expect(csv).toContain(';nein')
  })
})
