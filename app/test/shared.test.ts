import { readFileSync } from 'fs'
import { resolve } from 'path'
import { describe, expect, it } from 'vitest'
import { parseCatalog, straights } from '../src/shared/catalog'
import { sceneXml } from '../src/shared/mvr'
import { endPoints, mvrMatrix, type PlacedPart } from '../src/shared/placement'
import { parseProject, serializeProject } from '../src/shared/project'
import { snap } from '../src/shared/snap'
import { straightTubes } from '../src/shared/truss'

const catalog = parseCatalog(
  JSON.parse(readFileSync(resolve(__dirname, '../../data/trusses/global_truss_f34.json'), 'utf-8'))
)

const part = (over: Partial<PlacedPart>): PlacedPart => ({
  uuid: crypto.randomUUID(), catalogId: 'X', length: 2000, x: 0, y: 0, z: 0, yaw: 0, roll: 0, ...over
})

describe('catalogue', () => {
  it('loads F34 straights from data/', () => {
    const s = straights(catalog)
    expect(catalog.system).toBe('F34')
    expect(s.length).toBeGreaterThan(5)
    expect(s.every((p) => p.length_mm! > 0)).toBe(true)
  })
})

describe('truss geometry', () => {
  it('outer size matches the catalogue profile', () => {
    const tubes = straightTubes(catalog.profile, 2000)
    const r = catalog.profile.chord_diameter_mm / 2
    const ys = tubes.flatMap((t) => [t.start[1], t.end[1]])
    expect(Math.max(...ys) - Math.min(...ys) + 2 * r).toBeCloseTo(catalog.profile.outer_mm)
    expect(tubes.filter((t) => t.start[0] === 0 && t.end[0] === 2000)).toHaveLength(4)
  })
})

describe('snap', () => {
  const fixed = part({ x: 0, y: 0, z: 5000, yaw: 0 })

  it('start near the other end -> continues in line', () => {
    const m = part({ length: 1000, x: 2100, y: 50, yaw: 90 })
    expect(snap(m, [fixed])).toMatchObject({ x: 2000, y: 0, z: 5000, yaw: 0 })
  })

  it('end near the other start -> sits before it', () => {
    const m = part({ length: 1000, x: -1080, y: 0, yaw: 0 })
    const s = snap(m, [fixed])!
    expect(s).toMatchObject({ yaw: 0, z: 5000 })
    const placed = endPoints({ ...m, ...s })
    expect(placed.end[0]).toBeCloseTo(0)
    expect(placed.start[0]).toBeCloseTo(-1000)
  })

  it('ignores parts further away than 150 mm', () => {
    expect(snap(part({ x: 2151, y: 0 }), [fixed])).toBeNull()
  })

  it('works for parts running along Y', () => {
    const alongY = part({ x: 0, y: 0, yaw: 90 })
    const m = part({ length: 1000, x: 30, y: 2040 })
    expect(snap(m, [alongY])).toMatchObject({ x: 0, y: 2000, yaw: 90 })
  })
})

describe('MVR', () => {
  it('matrix: yaw 90 turns local X onto world Y', () => {
    const [u, v, w, o] = mvrMatrix(part({ x: 1, y: 2, z: 3, yaw: 90 }))
    expect(u).toEqual([0, 1, 0])
    expect(v).toEqual([-1, 0, 0])
    expect(w).toEqual([0, 0, 1])
    expect(o).toEqual([1, 2, 3])
  })

  it('matrix: roll 90 turns local Z onto -world Y', () => {
    const [, v, w] = mvrMatrix(part({ roll: 90 }))
    expect(v).toEqual([0, 0, 1])
    expect(w).toEqual([0, -1, 0])
  })

  it('scene xml has one Symdef per part type', () => {
    const parts = [part({ catalogId: 'F34200' }), part({ catalogId: 'F34200', x: 2000 })]
    const symdefs = new Map([['F34200', { uuid: crypto.randomUUID(), name: 'F34200', file: 'F34200.glb' }]])
    const xml = sceneXml(parts, symdefs, crypto.randomUUID())
    expect(xml.match(/<Symdef /g)).toHaveLength(1)
    expect(xml.match(/<Truss /g)).toHaveLength(2)
    expect(xml).toContain('<Matrix>{1.000000,0.000000,0.000000}{0.000000,1.000000,0.000000}{0.000000,0.000000,1.000000}{2000.000000,0.000000,0.000000}</Matrix>')
  })
})

describe('project file', () => {
  it('round-trips and keeps UUIDs', () => {
    const id = straights(catalog)[0].id
    const parts = [part({ catalogId: id, length: straights(catalog)[0].length_mm!, x: 5, yaw: 270, roll: 90 })]
    const back = parseProject(serializeProject(parts), catalog)
    expect(back.warnings).toEqual([])
    expect(back.parts).toEqual(parts)
  })

  it('skips unknown parts with a warning', () => {
    const text = serializeProject([part({ catalogId: 'NOPE' })])
    const back = parseProject(text, catalog)
    expect(back.parts).toHaveLength(0)
    expect(back.warnings[0]).toContain('NOPE')
  })
})
