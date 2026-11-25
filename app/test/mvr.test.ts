import JSZip from 'jszip'
import { beforeAll, describe, expect, it } from 'vitest'
import { straightParts, type Catalogs } from '../src/core/catalog'
import { newTruss } from '../src/core/model'
import { buildMvr, matrixText, sceneXml, stableUuid } from '../src/core/mvr'
import { realCatalogs } from './helpers'

let c: Catalogs
let A: string
let B: string
beforeAll(async () => {
  c = await realCatalogs()
  const s = straightParts(c.trusses.F34)
  A = s[0].id
  B = s[1].id
})

const UUID = /^[0-9A-F]{8}-[0-9A-F]{4}-8[0-9A-F]{3}-[89AB][0-9A-F]{3}-[0-9A-F]{12}$/

describe('stableUuid', () => {
  it('same input gives the same uuid, valid version-8 format', () => {
    expect(stableUuid('layer', 'Truss')).toBe(stableUuid('layer', 'Truss'))
    expect(stableUuid('layer', 'Truss')).toMatch(UUID)
    expect(stableUuid('layer', 'Truss')).not.toBe(stableUuid('layer', 'Truss 2'))
    expect(stableUuid('position', 'Truss')).not.toBe(stableUuid('layer', 'Truss'))
  })
})

describe('matrix', () => {
  it('rows u, v, w, o like the spike (yaw 90 at 5 m)', () => {
    expect(matrixText(newTruss(A, { z: 5000, yaw: 90 }))).toBe('{0,1,0}{-1,0,0}{0,0,1}{0,0,5000}')
  })

  it('vertical tower', () => {
    expect(matrixText(newTruss(A, { x: 10, pitch: 270 }))).toBe('{0,0,1}{0,1,0}{-1,0,0}{10,0,0}')
  })
})

describe('scene xml', () => {
  it('one Symdef per part type, one Truss per item, stable layer', () => {
    const items = [newTruss(A), newTruss(A, { x: 2000 }), newTruss(B, { name: 'Back & "left"' })]
    const { xml, geometries } = sceneXml({ items }, c, '0.1.0')
    expect(geometries).toEqual([A, B].sort())
    expect(xml.match(/<Symdef /g)).toHaveLength(2)
    expect(xml.match(/<Truss /g)).toHaveLength(3)
    expect(xml).toContain(`uuid="${items[0].uuid.toUpperCase()}"`)
    expect(xml).toContain(`<Layer name="Truss" uuid="${stableUuid('layer', 'Truss')}">`)
    expect(xml).toContain('name="Back &amp; &quot;left&quot;"')
    expect(xml).toContain('<FixtureID>0</FixtureID>')
    expect(xml).toContain('provider="StageForge" providerVersion="0.1.0"')
  })

  it('positions are declared once and referenced', () => {
    const items = [newTruss(A, { position: 'FOH' }), newTruss(A, { position: 'FOH' }), newTruss(A)]
    const { xml } = sceneXml({ items }, c, 'x')
    const id = stableUuid('position', 'FOH')
    expect(xml.match(/<Position name="FOH"/g)).toHaveLength(1)
    expect(xml.match(new RegExp(`<Position>${id}</Position>`, 'g'))).toHaveLength(2)
  })
})

describe('archive', () => {
  it('contains the scene and one glb per part type at the root', async () => {
    const items = [newTruss(A), newTruss(A), newTruss(B)]
    const asked: string[] = []
    const data = await buildMvr({ items }, c, async (id) => {
      asked.push(id)
      return new Uint8Array([1, 2, 3])
    }, 't')
    const zip = await JSZip.loadAsync(data)
    expect(Object.keys(zip.files).sort()).toEqual(['GeneralSceneDescription.xml', `${A}.glb`, `${B}.glb`].sort())
    expect(asked.sort()).toEqual([A, B].sort())
  })
})
