import { beforeAll, describe, expect, it } from 'vitest'
import type { Catalogs, TrussProfile } from '../src/core/catalog'
import { apply, orientation, rotX, snapDeg } from '../src/core/math'
import { chordPositions, floorAxisHeight, rollSteps, straightTubes, type Tube } from '../src/core/truss'
import { realCatalogs } from './helpers'

let c: Catalogs
const profile = (system: string): TrussProfile => c.trusses[system].profile
beforeAll(async () => {
  c = await realCatalogs()
})

function extent(tubes: Tube[], axis: 1 | 2): number {
  const r = Math.max(...tubes.map((t) => t.diameter / 2))
  const v = tubes.flatMap((t) => [t.start[axis], t.end[axis]])
  return Math.max(...v) - Math.min(...v) + 2 * r
}

describe('truss geometry', () => {
  it('chord count matches the catalogue', () => {
    for (const s of ['F31', 'F32', 'F33', 'F34']) expect(chordPositions(profile(s)).length).toBe(profile(s).chords)
  })

  it('outer size matches the catalogue', () => {
    expect(extent(straightTubes(profile('F34'), 2000), 1)).toBeCloseTo(profile('F34').outer_mm)
    expect(extent(straightTubes(profile('F34'), 2000), 2)).toBeCloseTo(profile('F34').outer_mm)
    expect(extent(straightTubes(profile('F32'), 2000), 2)).toBeCloseTo(profile('F32').outer_mm)
    expect(extent(straightTubes(profile('F33'), 2000), 1)).toBeCloseTo(profile('F33').outer_mm)
    // catalogue rounds the triangle height to full mm
    expect(Math.abs(extent(straightTubes(profile('F33'), 2000), 2) - (profile('F33').outer_height_mm ?? 0))).toBeLessThan(1.5)
  })

  it('chords run the full length, braces stay inside', () => {
    const p = profile('F34')
    const tubes = straightTubes(p, 3000)
    expect(tubes.filter((t) => t.start[0] === 0 && t.end[0] === 3000)).toHaveLength(4)
    const half = p.chord_spacing_mm / 2 + 1e-9
    for (const t of tubes) for (const q of [t.start, t.end]) expect(Math.abs(q[1]) <= half && Math.abs(q[2]) <= half).toBe(true)
  })

  it('single tube has no braces, short parts still work', () => {
    expect(straightTubes(profile('F31'), 1000)).toHaveLength(1)
    for (const s of ['F32', 'F33', 'F34']) expect(straightTubes(profile(s), 170).length).toBeGreaterThan(0)
  })

  it('axis height when lying on the floor', () => {
    expect(floorAxisHeight(profile('F34'), 0)).toBe(145)
    expect(floorAxisHeight(profile('F33'), 0)).toBeCloseTo(240 * Math.sin(Math.PI / 3) / 3 + 25, 6)
    expect(floorAxisHeight(profile('F32'), 0)).toBe(145)
    expect(floorAxisHeight(profile('F32'), 90)).toBe(25) // ladder lying flat
  })

  it('roll steps: 120° for triangle, 90° otherwise', () => {
    expect(rollSteps(profile('F33'))).toEqual([0, 120, 240])
    expect(rollSteps(profile('F34'))).toEqual([0, 90, 180, 270])
  })

  it('rejects bad input', () => {
    expect(() => straightTubes(profile('F34'), 0)).toThrow()
  })
})

describe('orientation', () => {
  it('yaw 90 turns local X onto world Y', () => {
    expect(orientation(90, 0, 0)).toEqual([[0, 1, 0], [-1, 0, 0], [0, 0, 1]])
  })

  it('pitch 270 makes the truss axis point up', () => {
    expect(apply(orientation(0, 270, 0), [1, 0, 0])).toEqual([0, 0, 1])
  })

  it('roll is applied first (around the own axis)', () => {
    // yaw 90 + roll 90: local Y ends up pointing up, local X along world Y
    const r = orientation(90, 0, 90)
    expect(r[0]).toEqual([0, 1, 0])
    expect(r[1]).toEqual([0, 0, 1])
    expect(rotX(90)[1]).toEqual([0, 0, 1])
  })

  it('snapDeg', () => {
    expect(snapDeg(130, 120)).toBe(120)
    expect(snapDeg(-90, 90)).toBe(270)
    expect(snapDeg(359, 90)).toBe(0)
  })
})
