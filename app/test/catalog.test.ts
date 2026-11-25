import { mkdtempSync, mkdirSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import { findPart, isUnverified, straightParts } from '../src/core/catalog'
import { buildCatalogs, CatalogError, checkCatalogFile } from '../src/core/catalogCheck'
import { readCatalogFiles } from '../src/main/catalogs'
import { dataJson, DATA_DIR, file, realCatalogs } from './helpers'

type Json = Record<string, unknown>
const parts = (j: Json): Json[] => j.parts as Json[]

describe('real data in data/', () => {
  it('loads every file without problems', async () => {
    const { files, problems } = await readCatalogFiles(DATA_DIR)
    expect(problems).toEqual([])
    expect(files.length).toBe(6)
  })

  it('has all truss systems and both platform catalogues', async () => {
    const c = await realCatalogs()
    expect(Object.keys(c.trusses).sort()).toEqual(['F31', 'F32', 'F33', 'F34'])
    expect(Object.keys(c.platforms).sort()).toEqual(['Bütec', 'Generic'])
  })

  it('every truss system has straights with a length', async () => {
    const c = await realCatalogs()
    for (const cat of Object.values(c.trusses)) {
      const s = straightParts(cat)
      expect(s.length).toBeGreaterThan(0)
      expect(s.every((p) => (p.length_mm ?? 0) > 0)).toBe(true)
      expect(s.map((p) => p.length_mm)).toEqual([...s.map((p) => p.length_mm)].sort((a, b) => (a ?? 0) - (b ?? 0)))
    }
  })

  it('generic platforms need no verification, manufacturer parts do', async () => {
    const c = await realCatalogs()
    expect(c.platforms.Generic.parts.every((p) => !isUnverified(p))).toBe(true)
    expect(c.trusses.F34.parts.every((p) => typeof p.verified === 'boolean')).toBe(true)
    expect(findPart(c, c.trusses.F33.parts[0].id)?.catalog.file).toBe('trusses/global_truss_f33.json')
    expect(findPart(c, 'DOES-NOT-EXIST')).toBeUndefined()
  })
})

describe('schema catches mistakes', () => {
  const f34 = (): Json => dataJson('trusses/global_truss_f34.json')

  it('unknown kind', () => {
    const j = f34()
    parts(j)[0].kind = 'banana'
    expect(checkCatalogFile(file('truss', 'f34.json', j)).join()).toContain(`part ${String(parts(j)[0].id)}`)
  })

  it('typo in a field name', () => {
    const j = f34()
    parts(j)[0].lenght_mm = parts(j)[0].length_mm
    delete parts(j)[0].length_mm
    expect(checkCatalogFile(file('truss', 'f34.json', j)).join()).toContain('lenght_mm')
  })

  it('negative weight', () => {
    const j = f34()
    parts(j)[0].weight_kg = -1
    expect(checkCatalogFile(file('truss', 'f34.json', j)).length).toBeGreaterThan(0)
  })

  it('manufacturer platforms need verified, generic ones do not', () => {
    const b = dataJson('platforms/buetec.json')
    delete parts(b)[0].verified
    expect(checkCatalogFile(file('platform', 'b.json', b)).length).toBeGreaterThan(0)
    expect(checkCatalogFile(file('platform', 'g.json', dataJson('platforms/generic.json')))).toEqual([])
  })

  it('source reference must exist', () => {
    const j = f34()
    parts(j)[0].source = 'nope'
    expect(checkCatalogFile(file('truss', 'f34.json', j)).join()).toContain('source nope')
  })
})

describe('across files', () => {
  it('same part id in two files', () => {
    const a = dataJson('trusses/global_truss_f34.json')
    const b = dataJson('trusses/global_truss_f33.json')
    parts(b)[0].id = parts(a)[0].id
    expect(() => buildCatalogs([file('truss', 'a.json', a), file('truss', 'b.json', b)])).toThrow(/also exists in a.json/)
  })

  it('same system twice, all problems reported at once', () => {
    const a = dataJson('trusses/global_truss_f34.json')
    const broken = dataJson('trusses/global_truss_f31.json')
    parts(broken)[0].kind = 'banana'
    try {
      buildCatalogs([file('truss', 'a.json', a), file('truss', 'b.json', a), file('truss', 'c.json', broken)])
      expect.unreachable()
    } catch (e) {
      expect(e).toBeInstanceOf(CatalogError)
      const problems = (e as CatalogError).problems.join('\n')
      expect(problems).toContain('already defined in a.json')
      expect(problems).toContain('c.json')
    }
  })

  it('reports unreadable files by name', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'sf-'))
    mkdirSync(join(dir, 'trusses'))
    mkdirSync(join(dir, 'platforms'))
    writeFileSync(join(dir, 'trusses', 'broken.json'), '{ oops')
    const { problems } = await readCatalogFiles(dir)
    expect(problems.join()).toContain('trusses/broken.json')
  })
})
