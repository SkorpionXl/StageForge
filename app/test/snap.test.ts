import { beforeAll, describe, expect, it } from 'vitest'
import { straightParts, type Catalogs } from '../src/core/catalog'
import { freeConnectors, itemConnectors } from '../src/core/connectors'
import { newTruss, type SceneDoc, type TrussItem } from '../src/core/model'
import { attachPose, snapItem } from '../src/core/snap'
import { realCatalogs } from './helpers'

let c: Catalogs
let F34: string // a 2 m F34 straight (or the longest one)
let F34_1M: string
let F33: string
beforeAll(async () => {
  c = await realCatalogs()
  const pick = (system: string, mm: number): string => {
    const s = straightParts(c.trusses[system])
    return (s.find((p) => p.length_mm === mm) ?? s[s.length - 1]).id
  }
  F34 = pick('F34', 2000)
  F34_1M = pick('F34', 1000)
  F33 = pick('F33', 2000)
})

const doc = (...items: TrussItem[]): SceneDoc => ({ items })

describe('snapItem', () => {
  it('start near the free end of another truss: continues in line and takes its height', () => {
    const fixed = newTruss(F34, { z: 5000 })
    const moving = newTruss(F34_1M, { x: 2100, y: 60, z: 145, yaw: 90 })
    expect(snapItem(moving, doc(fixed), c)?.pose).toEqual({ x: 2000, y: 0, z: 5000, yaw: 0, pitch: 0, roll: 0 })
  })

  it('end near the start of another truss: placed before it, same direction', () => {
    const fixed = newTruss(F34)
    const moving = newTruss(F34_1M, { x: -1080 })
    const pose = snapItem(moving, doc(fixed), c)?.pose
    expect(pose).toMatchObject({ x: -1000, y: 0, z: 0, yaw: 0 })
  })

  it('nothing within 150 mm: no snap', () => {
    expect(snapItem(newTruss(F34_1M, { x: 2151 }), doc(newTruss(F34)), c)).toBeNull()
  })

  it('does not connect different systems', () => {
    expect(snapItem(newTruss(F33, { x: 2050 }), doc(newTruss(F34)), c)).toBeNull()
  })

  it('skips connectors that are already used', () => {
    const a = newTruss(F34)
    const b = newTruss(F34, { x: 2000 }) // sits on the end of a
    const moving = newTruss(F34_1M, { x: 2050, y: 50 }) // close to the used joint only
    expect(snapItem(moving, doc(a, b), c)).toBeNull()
  })

  it('a part dragged on the floor next to a tower stacks on top (never below the floor)', () => {
    const tower = newTruss(F34, { x: 1000, pitch: 270 }) // stands on the floor, 2 m high
    const moving = newTruss(F34_1M, { x: 1060, y: 40, z: 145 })
    expect(snapItem(moving, doc(tower), c)?.pose).toMatchObject({ x: 1000, y: 0, z: 2000, pitch: 270 })
  })

  it('keeps the roll of a triangle truss', () => {
    const fixed = newTruss(F33, { roll: 120 })
    const moving = newTruss(F33, { x: 2080, roll: 120 })
    expect(snapItem(moving, doc(fixed), c)?.pose.roll).toBe(120)
  })
})

describe('attachPose', () => {
  it('attaches to the end first', () => {
    const anchor = newTruss(F34, { z: 145 })
    expect(attachPose(newTruss(F34_1M), anchor, doc(anchor), c)?.pose).toMatchObject({ x: 2000, z: 145, yaw: 0 })
  })

  it('uses the start when the end is taken, pointing away', () => {
    const anchor = newTruss(F34)
    const taken = newTruss(F34, { x: 2000 })
    const pose = attachPose(newTruss(F34_1M), anchor, doc(anchor, taken), c)?.pose
    expect(pose).toMatchObject({ x: 0, y: 0, yaw: 180 })
  })

  it('stacks on a vertical tower', () => {
    const tower = newTruss(F34, { pitch: 270 })
    expect(attachPose(newTruss(F34), tower, doc(tower), c)?.pose).toMatchObject({ x: 0, z: 2000, pitch: 270 })
  })

  it('returns null for another system', () => {
    const anchor = newTruss(F34)
    expect(attachPose(newTruss(F33), anchor, doc(anchor), c)).toBeNull()
  })
})

describe('connectors', () => {
  it('a straight has two, connected ones are not free', () => {
    const a = newTruss(F34)
    const b = newTruss(F34, { x: 2000 })
    expect(itemConnectors(a, c)).toHaveLength(2)
    expect(freeConnectors(doc(a, b), c)).toHaveLength(2)
    expect(freeConnectors(doc(a, b), c, b.uuid)).toHaveLength(2) // ignoring b frees a's end again
  })
})
