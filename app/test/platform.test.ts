import { beforeAll, describe, expect, it } from 'vitest'
import type { Catalogs } from '../src/core/catalog'
import { geometryRef } from '../src/core/geometryRef'
import { newPlatform, newTruss, type PlatformItem, type SceneDoc } from '../src/core/model'
import {
  besidePlatform,
  footprint,
  heightPresets,
  minHeight,
  platformBoxes,
  resolvePlatform,
  SCHEMATIC_LEG_MM,
  snapPlatform
} from '../src/core/platform'
import { realCatalogs } from './helpers'

let c: Catalogs
let BUETEC: string
beforeAll(async () => {
  c = await realCatalogs()
  BUETEC = c.platforms['Bütec'].parts[0].id
})

const doc = (...items: SceneDoc['items'][number][]): SceneDoc => ({ items })
const deck = (id: string, init: Partial<PlatformItem> = {}): PlatformItem => newPlatform(id, { height: 800, ...init })

describe('catalogue values', () => {
  it('generic: deck, frame and legs from the catalogue defaults', () => {
    const r = resolvePlatform(deck('GEN-2000x1000'), c)
    const d = c.platforms.Generic.defaults ?? {}
    expect(r).toMatchObject({ width: 2000, depth: 1000, custom: false })
    expect(r?.spec).toMatchObject({ deck: d.deck_thickness_mm, frame: d.frame_height_mm, leg: d.leg_size_mm, legFromCatalogue: true })
  })

  it('Bütec: values from the series, legs schematic', () => {
    const r = resolvePlatform(deck(BUETEC), c)
    const s = c.platforms['Bütec'].series?.Standard ?? {}
    expect(r?.spec).toMatchObject({ deck: s.deck_thickness_mm, frame: s.frame_height_mm, leg: SCHEMATIC_LEG_MM, legFromCatalogue: false })
  })

  it('custom size needs width and depth from the item', () => {
    expect(resolvePlatform(deck('GEN-CUSTOM'), c)).toBeUndefined()
    expect(resolvePlatform(deck('GEN-CUSTOM', { width: 1500, depth: 750 }), c)).toMatchObject({ width: 1500, depth: 750, custom: true })
    expect(resolvePlatform(deck('NOPE'), c)).toBeUndefined()
    expect(resolvePlatform({ catalogId: 'F34200', width: null, depth: null }, c)).toBeUndefined()
  })

  it('height presets come from the data', () => {
    expect(heightPresets(c)).toEqual(c.platforms.Generic.defaults?.height_presets_mm)
  })
})

describe('platformBoxes', () => {
  it('deck top at the height, legs from the floor to the frame', () => {
    const r = resolvePlatform(deck('GEN-2000x1000'), c)
    if (!r) throw new Error('unresolved')
    const boxes = platformBoxes(r.spec, 2000, 1000, 800)
    const top = Math.max(...boxes.map((b) => b.max[2]))
    expect(top).toBe(800)
    const legs = boxes.filter((b) => b.role === 'leg')
    expect(legs).toHaveLength(4)
    for (const l of legs) {
      expect(l.min[2]).toBe(0)
      expect(l.max[2]).toBe(800 - r.spec.deck - r.spec.frame)
      expect(Math.abs(l.min[0]) <= 1000 && Math.abs(l.max[0]) <= 1000 && Math.abs(l.max[1]) <= 500).toBe(true)
    }
    expect(boxes.filter((b) => b.role === 'frame')).toHaveLength(4)
  })

  it('at the lowest height there is no room for legs', () => {
    const r = resolvePlatform(deck('GEN-1000x500'), c)
    if (!r) throw new Error('unresolved')
    const boxes = platformBoxes(r.spec, 1000, 500, minHeight(r.spec))
    expect(boxes.some((b) => b.role === 'leg')).toBe(false)
    expect(boxes.some((b) => b.role === 'deck')).toBe(true)
  })
})

describe('footprint', () => {
  it('turning by 90° swaps width and depth', () => {
    expect(footprint({ x: 0, y: 0, yaw: 0 }, 2000, 1000)).toEqual({ minX: -1000, maxX: 1000, minY: -500, maxY: 500 })
    expect(footprint({ x: 0, y: 0, yaw: 90 }, 2000, 1000)).toEqual({ minX: -500, maxX: 500, minY: -1000, maxY: 1000 })
  })
})

describe('snapPlatform', () => {
  const fixed = (): PlatformItem => deck('GEN-2000x1000', { x: 0, y: 0 })

  it('side by side and flush', () => {
    // 1 x 1 m deck, left edge 80 mm right of the fixed deck, front edge 60 mm behind its front edge
    const moving = deck('GEN-1000x1000', { x: 1000 + 80 + 500, y: -500 + 60 + 500 })
    expect(snapPlatform(moving, doc(fixed()), c)).toMatchObject({ x: 1500, y: 0 })
  })

  it('nothing near: no snap', () => {
    expect(snapPlatform(deck('GEN-1000x1000', { x: 3000, y: 0 }), doc(fixed()), c)).toBeNull()
  })

  it('an X edge only counts if the decks are near in Y', () => {
    const farBehind = deck('GEN-1000x1000', { x: 1500, y: 3000 })
    expect(snapPlatform(farBehind, doc(fixed()), c)).toBeNull()
  })

  it('ignores trusses', () => {
    expect(snapPlatform(deck('GEN-1000x1000', { x: 1580, y: 0 }), doc(newTruss('F34200')), c)).toBeNull()
  })
})

describe('besidePlatform', () => {
  it('right of the anchor, then behind it when the right side is taken', () => {
    const anchor = deck('GEN-2000x1000')
    const next = deck('GEN-2000x1000')
    expect(besidePlatform(next, anchor, doc(anchor), c)).toEqual({ x: 2000, y: 0 })
    const right = deck('GEN-2000x1000', { x: 2000 })
    expect(besidePlatform(next, anchor, doc(anchor, right), c)).toEqual({ x: 0, y: 1000 })
  })

  it('null when every side is taken', () => {
    const anchor = deck('GEN-1000x1000')
    const around = [
      [1000, 0],
      [0, 1000],
      [-1000, 0],
      [0, -1000]
    ].map(([x, y]) => deck('GEN-1000x1000', { x, y }))
    expect(besidePlatform(deck('GEN-1000x1000'), anchor, doc(anchor, ...around), c)).toBeNull()
  })
})

describe('geometryRef', () => {
  it('one shape per part, size and height', () => {
    const a = geometryRef(deck('GEN-2000x1000', { height: 800 }), c)
    const b = geometryRef(deck('GEN-2000x1000', { height: 800, x: 5000 }), c)
    const d = geometryRef(deck('GEN-2000x1000', { height: 400 }), c)
    expect(a?.key).toBe('GEN-2000x1000_2000x1000_h800')
    expect(b?.key).toBe(a?.key)
    expect(d?.key).not.toBe(a?.key)
    expect(geometryRef(deck('GEN-CUSTOM', { width: 1500, depth: 750 }), c)?.key).toBe('GEN-CUSTOM_1500x750_h800')
    expect(geometryRef(newTruss('F34200'), c)?.key).toBe('F34200')
  })
})
