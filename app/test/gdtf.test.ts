import { readdirSync, readFileSync, existsSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import { GdtfError, parseDmxAddress, parseMatrix, readGdtf } from '../src/core/gdtf'
import { TEST_GDTF_FILE, testGdtfBytes } from './gdtfFixture'

describe('readGdtf with the made-up test spot', () => {
  it('reads name, manufacturer and weight', async () => {
    const t = await readGdtf(await testGdtfBytes(), TEST_GDTF_FILE)
    expect(t).toMatchObject({ key: TEST_GDTF_FILE, name: 'Test Spot', shortName: 'TSpot', manufacturer: 'StageForge Test', weightKg: 12.5 })
    expect(t.modes.map((m) => m.name)).toEqual(['Basic (4ch)', 'Pixel (10ch)'])
  })

  it('counts channels, including instanced geometries (offset + DMXOffset − 1)', async () => {
    const t = await readGdtf(await testGdtfBytes(), TEST_GDTF_FILE)
    expect(t.modes[0].footprint).toBe(4) // 16 bit pan uses 2 and 3
    expect(t.modes[1].footprint).toBe(10) // pixel 2 starts at 8: 8 + 3 − 1
  })

  it('placeholder box hangs from z = 0 and covers base, head and pixels', async () => {
    const { bounds, schematic } = (await readGdtf(await testGdtfBytes(), TEST_GDTF_FILE)).modes[0]
    expect(schematic).toBe(false)
    expect(bounds.max[2]).toBe(0)
    // base 0.1 m centred on 0 → top 0.05; pixels end at −0.355 → height 0.405 m
    expect(bounds.min[2]).toBeCloseTo(-405, 1)
    expect(bounds.max[0] - bounds.min[0]).toBeCloseTo(300, 1)
  })

  it('rejects files that are not GDTF', async () => {
    await expect(readGdtf(new Uint8Array([1, 2, 3]), 'x.gdtf')).rejects.toBeInstanceOf(GdtfError)
    await expect(readGdtf(await testGdtfBytes('<GDTF/>'), 'y.gdtf')).rejects.toThrow(/FixtureType/)
  })
})

describe('value parsing', () => {
  it('DMX address formats', () => {
    expect(parseDmxAddress('5')).toBe(5)
    expect(parseDmxAddress('2.1')).toBe(513)
    expect(parseDmxAddress(undefined)).toBe(1)
  })

  it('matrix: translation in the 4th column', () => {
    expect(parseMatrix('{1,0,0,0.5}{0,1,0,0}{0,0,1,-0.2}{0,0,0,1}').slice(0, 12)).toEqual([1, 0, 0, 0.5, 0, 1, 0, 0, 0, 0, 1, -0.2])
    expect(parseMatrix('garbage')).toEqual([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])
  })
})

// Optional: real GDTF files from a local folder, e.g.
//   STAGEFORGE_GDTF_DIR=~/Dokumente/VA/Neuer\ Ordner npm test
// Checks the channel count against "(NNch)" in the mode names.
const dir = process.env.STAGEFORGE_GDTF_DIR
describe.skipIf(!dir || !existsSync(dir))('real GDTF files', () => {
  it('channel counts match the mode names', async () => {
    let checked = 0
    const wrong: string[] = []
    for (const file of readdirSync(dir ?? '').filter((f) => f.endsWith('.gdtf'))) {
      const t = await readGdtf(new Uint8Array(readFileSync(join(dir ?? '', file))), file)
      expect(t.modes.length).toBeGreaterThan(0)
      for (const m of t.modes) {
        expect(m.bounds.max[2]).toBe(0)
        const named = /(\d+)\s*ch/i.exec(m.name)
        if (!named) continue
        checked++
        if (Number(named[1]) !== m.footprint) wrong.push(`${file}: ${m.name} → ${m.footprint}`)
      }
    }
    expect(checked).toBeGreaterThan(0)
    // one known case: the X5 "Mulipix Compressed (71ch)" file only uses 70 addresses
    expect(wrong.length, wrong.join('\n')).toBeLessThanOrEqual(1)
  })
})
