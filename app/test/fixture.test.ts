import JSZip from 'jszip'
import { beforeAll, describe, expect, it } from 'vitest'
import { buildBom } from '../src/core/bom'
import { straightParts, type Catalogs } from '../src/core/catalog'
import { hangSpot, spotAlongTruss, trussHangLines } from '../src/core/fixture'
import { gdtfKey, readGdtf, type FixtureType, type FixtureTypes } from '../src/core/gdtf'
import { newFixture, newTruss, type FixtureItem, type SceneDoc } from '../src/core/model'
import { absoluteAddress, buildMvr, MissingGdtfError, sceneXml, stableUuid } from '../src/core/mvr'
import { nextFixtureId, nextFreeAddress, patchProblems, rangeText } from '../src/core/patch'
import { parseProject, projectGdtfFiles, serializeProject } from '../src/core/project'
import { TEST_GDTF_FILE, testGdtfBytes } from './gdtfFixture'
import { realCatalogs } from './helpers'

let c: Catalogs
let spot: FixtureType
let types: FixtureTypes
let bytes: Uint8Array
let TWO_M: string
beforeAll(async () => {
  c = await realCatalogs()
  bytes = await testGdtfBytes()
  spot = await readGdtf(bytes, TEST_GDTF_FILE)
  types = { [spot.key]: spot }
  TWO_M = (straightParts(c.trusses.F34).find((p) => p.length_mm === 2000) ?? straightParts(c.trusses.F34)[0]).id
})

const doc = (...items: SceneDoc['items'][number][]): SceneDoc => ({ items })
const fx = (init: Partial<FixtureItem> = {}): FixtureItem => newFixture(TEST_GDTF_FILE, 'Basic (4ch)', init)

describe('hanging on trusses', () => {
  it('a horizontal F34 at 5 m: fixtures hang under the two bottom chords at 4855 mm', () => {
    const lines = trussHangLines(newTruss(TWO_M, { z: 5000 }), c)
    expect(lines).toHaveLength(2)
    expect(lines.every((l) => l.hangZ === 4855)).toBe(true)
  })

  it('a standing truss (tower) has no hang line', () => {
    expect(trussHangLines(newTruss(TWO_M, { pitch: 270 }), c)).toEqual([])
  })

  it('snaps onto the nearest chord within 150 mm', () => {
    const truss = newTruss(TWO_M, { z: 5000 })
    expect(hangSpot(800, -200, doc(truss), c)).toEqual({ x: 800, y: -120, z: 4855, trussUuid: truss.uuid })
    expect(hangSpot(800, -400, doc(truss), c)).toBeNull()
  })

  it('next free spot: middle first, then left and right', () => {
    const truss = newTruss(TWO_M, { z: 5000 })
    const first = spotAlongTruss(truss, doc(truss), c, 500)
    expect(first).toMatchObject({ x: 1000, y: -120, z: 4855 })
    const second = spotAlongTruss(truss, doc(truss, fx({ x: 1000, y: -120, z: 4855 })), c, 500)
    expect(second).toMatchObject({ x: 500, y: -120 })
  })
})

describe('patch', () => {
  it('finds overlaps, overflow, double fixture IDs and unknown modes', () => {
    const items = [
      fx({ fixtureId: 1, address: 1 }),
      fx({ fixtureId: 2, address: 3 }), // 3–6 overlaps 1–4
      fx({ fixtureId: 2, address: 510 }), // 510–513 > 512, ID 2 twice
      newFixture(TEST_GDTF_FILE, 'Nope', { fixtureId: 4, address: 100 })
    ]
    const kinds = patchProblems(doc(...items), types).map((p) => p.kind).sort()
    expect(kinds).toEqual(['duplicateId', 'overflow', 'overlap', 'unknownMode'])
  })

  it('next free address fits the footprint, then moves to the next universe', () => {
    const d = doc(fx({ address: 1 }), fx({ address: 9 }))
    expect(nextFreeAddress(d, types, 4)).toEqual({ universe: 1, address: 5 })
    expect(nextFreeAddress(d, types, 5)).toEqual({ universe: 1, address: 13 })
    expect(nextFreeAddress(doc(fx({ address: 509 })), types, 10, { universe: 1, address: 505 })).toEqual({ universe: 2, address: 1 })
  })

  it('fixture ID and range text', () => {
    expect(nextFixtureId(doc(fx({ fixtureId: 7 }), fx({ fixtureId: 3 })))).toBe(8)
    expect(rangeText({ uuid: '', universe: 2, first: 1, last: 24 })).toBe('2.001–2.024')
    expect(absoluteAddress(2, 1)).toBe(513)
  })
})

describe('project file with fixtures', () => {
  it('embeds the GDTF and reads everything back', async () => {
    const items = [fx({ name: 'Spot 1', fixtureId: 101, universe: 2, address: 33, x: 1, y: 2, z: 4855, yaw: 90, layer: 'Front', position: 'FOH' })]
    const text = serializeProject({ items }, { [TEST_GDTF_FILE]: bytes })
    const files = projectGdtfFiles(text)
    expect(files.map((f) => f.file)).toEqual([TEST_GDTF_FILE])
    const loaded: FixtureTypes = {}
    for (const f of files) loaded[f.file] = await readGdtf(f.bytes, f.file)
    const back = parseProject(text, c, loaded)
    expect(back.warnings).toEqual([])
    expect(back.doc.items).toEqual(items)
  })

  it('unknown fixture type is skipped, unknown mode falls back to the first mode', () => {
    const text = serializeProject({ items: [fx(), newFixture(TEST_GDTF_FILE, 'Gone')] })
    expect(parseProject(text, c, {}).warnings.map((w) => w.key)).toEqual(['project.unknownPart', 'project.unknownPart'])
    const back = parseProject(text, c, types)
    expect((back.doc.items[1] as FixtureItem).mode).toBe('Basic (4ch)')
    expect(back.warnings.map((w) => w.key)).toEqual(['project.unknownMode'])
  })
})

describe('MVR with fixtures', () => {
  it('Fixture node with GDTF, mode, IDs and the absolute address, in its layer', () => {
    const f = fx({ name: 'Spot 1', fixtureId: 101, universe: 2, address: 1, x: 1000, z: 4855, layer: 'Front' })
    const { xml, gdtf, geometries } = sceneXml(doc(f), c, 'x')
    expect(gdtf).toEqual([TEST_GDTF_FILE])
    expect(geometries).toEqual([])
    expect(xml).toContain(`<Layer name="Front" uuid="${stableUuid('layer', 'Front')}">`)
    expect(xml).toContain(`<GDTFSpec>${TEST_GDTF_FILE}</GDTFSpec>`)
    expect(xml).toContain('<GDTFMode>Basic (4ch)</GDTFMode>')
    expect(xml).toContain('<FixtureID>101</FixtureID>')
    expect(xml).toContain('<FixtureIDNumeric>101</FixtureIDNumeric>')
    expect(xml).toContain('<Address break="0">513</Address>')
    expect(xml).toContain('<Matrix>{1,0,0}{0,1,0}{0,0,1}{1000,0,4855}</Matrix>')
  })

  it('standing fixtures are turned upside down, unpatched ones have no address', () => {
    const { xml } = sceneXml(doc(fx({ mount: 'standing' })), c, 'x')
    expect(xml).toContain('<Matrix>{1,0,0}{0,-1,0}{0,0,-1}{0,0,0}</Matrix>')
    expect(xml).not.toContain('<Addresses>')
  })

  it('puts the GDTF into the archive and refuses to export without it', async () => {
    const d = doc(fx())
    const zip = await JSZip.loadAsync(await buildMvr(d, c, async () => new Uint8Array(), 'x', () => bytes))
    expect(Object.keys(zip.files).sort()).toEqual(['GeneralSceneDescription.xml', TEST_GDTF_FILE])
    await expect(buildMvr(d, c, async () => new Uint8Array(), 'x')).rejects.toBeInstanceOf(MissingGdtfError)
  })
})

describe('fixtures in the parts list', () => {
  it('counted per type with the GDTF weight', () => {
    const bom = buildBom(doc(fx(), fx(), fx()), c, types)
    expect(bom.rows).toEqual([expect.objectContaining({ articleNo: 'TSpot', qty: 3, unitWeight: 12.5, totalWeight: 37.5, verified: null })])
  })
})

describe('gdtfKey', () => {
  it('file name only, no reserved characters, .gdtf at the end', () => {
    expect(gdtfKey('/home/x/GLP@X5.gdtf')).toBe('GLP@X5.gdtf')
    expect(gdtfKey('C:\\fix\\a:b?.GDTF')).toBe('a_b_.GDTF')
    expect(gdtfKey('plain')).toBe('plain.gdtf')
  })
})
