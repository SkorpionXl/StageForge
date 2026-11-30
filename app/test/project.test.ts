import { beforeAll, describe, expect, it } from 'vitest'
import { straightParts, type Catalogs } from '../src/core/catalog'
import { newPlatform, newTruss } from '../src/core/model'
import { parseProject, ProjectError, serializeProject } from '../src/core/project'
import { realCatalogs } from './helpers'

let c: Catalogs
let F34: string
let F33: string
beforeAll(async () => {
  c = await realCatalogs()
  F34 = straightParts(c.trusses.F34)[0].id
  F33 = straightParts(c.trusses.F33)[0].id
})

function errorKey(text: string): string {
  try {
    parseProject(text, c)
  } catch (e) {
    if (e instanceof ProjectError) return e.notice.key
  }
  return 'no error'
}

describe('project file', () => {
  it('round-trips all fields and keeps UUIDs', () => {
    const items = [
      newTruss(F34, { x: 5, y: -3, z: 5000, yaw: 270, pitch: 90, roll: 180, name: 'Front', position: 'FOH' }),
      newTruss(F33, { roll: 240 })
    ]
    const back = parseProject(serializeProject({ items }), c)
    expect(back.warnings).toEqual([])
    expect(back.doc.items).toEqual(items)
  })

  it('reads version 1 files of the first prototype', () => {
    const v1 = JSON.stringify({
      format: 'stageforge-project',
      version: 1,
      parts: [{ uuid: crypto.randomUUID(), catalogId: F34, x: 1, y: 2, z: 3, yaw: 90, roll: 0 }]
    })
    const { doc } = parseProject(v1, c)
    expect(doc.items[0]).toMatchObject({ type: 'truss', catalogId: F34, x: 1, yaw: 90, pitch: 0, name: '' })
  })

  it('skips unknown parts and replaces duplicate UUIDs, with warnings', () => {
    const a = newTruss(F34)
    const text = serializeProject({ items: [a, { ...a }, newTruss('NOPE')] })
    const { doc, warnings } = parseProject(text, c)
    expect(doc.items).toHaveLength(2)
    expect(doc.items[0].uuid).toBe(a.uuid)
    expect(doc.items[1].uuid).not.toBe(a.uuid)
    expect(warnings.map((w) => w.key).sort()).toEqual(['project.newUuid', 'project.unknownPart'])
  })

  it('snaps angles to the allowed steps', () => {
    const text = serializeProject({ items: [newTruss(F33, { yaw: 95, roll: 100 })] })
    expect(parseProject(text, c).doc.items[0]).toMatchObject({ yaw: 90, roll: 120 })
  })

  it('round-trips platforms, keeps custom sizes, raises too low heights', () => {
    const items = [
      newPlatform('GEN-2000x1000', { x: 1, y: 2, height: 800, yaw: 90, name: 'Stage left' }),
      newPlatform('GEN-CUSTOM', { height: 400, width: 1500, depth: 750 })
    ]
    const back = parseProject(serializeProject({ items }), c)
    expect(back.warnings).toEqual([])
    expect(back.doc.items).toEqual(items)
    const low = parseProject(serializeProject({ items: [newPlatform('GEN-1000x1000', { height: 5 })] }), c)
    expect((low.doc.items[0] as { height: number }).height).toBeGreaterThan(5)
    const noSize = parseProject(serializeProject({ items: [newPlatform('GEN-CUSTOM', { height: 400 })] }), c)
    expect(noSize.warnings.map((w) => w.key)).toEqual(['project.unknownPart'])
  })

  it('rejects files it cannot read', () => {
    expect(errorKey('{ nope')).toBe('project.invalidJson')
    expect(errorKey('{"format":"other"}')).toBe('project.notAProject')
    expect(errorKey('{"format":"stageforge-project","version":99}')).toBe('project.unsupportedVersion')
  })
})
