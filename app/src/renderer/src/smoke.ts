// Scripted end-to-end check, run by `npm run smoke` in a hidden window.
// Goes through the real UI where it matters (buttons, fields, pointer, dialogs).

import JSZip from 'jszip'
import type { StageApi } from '../../core/api'
import { straightParts, trussSystems } from '../../core/catalog'
import { itemConnectors } from '../../core/connectors'
import { t } from '../../core/i18n'
import { findItem, type TrussItem } from '../../core/model'
import { buildMvr } from '../../core/mvr'
import { serializeProject } from '../../core/project'
import { floorAxisHeight } from '../../core/truss'
import type { App } from './app'
import { isDialogOpen } from './dialogs'
import { byId } from './dom'
import { partGlb } from './gltf'
import type { GeometryCache } from './meshes'
import type { Ui } from './ui'
import type { View } from './view'

export interface SmokeContext {
  app: App
  view: View
  ui: Ui
  api: StageApi
  geometries: GeometryCache
  /** resolves when the first-start safety notice was confirmed */
  notice: Promise<void>
}

const tick = (ms = 50): Promise<void> => new Promise((r) => setTimeout(r, ms))

/** min/max of the first POSITION accessor in a .glb */
function glbBounds(glb: Uint8Array): { min: number[]; max: number[] } {
  const view = new DataView(glb.buffer, glb.byteOffset, glb.byteLength)
  const jsonLength = view.getUint32(12, true)
  const json = JSON.parse(new TextDecoder().decode(glb.subarray(20, 20 + jsonLength))) as {
    meshes: { primitives: { attributes: { POSITION: number } }[] }[]
    accessors: { min: number[]; max: number[] }[]
  }
  return json.accessors[json.meshes[0].primitives[0].attributes.POSITION]
}

export async function runSmoke(ctx: SmokeContext): Promise<{ ok: boolean; checks: Record<string, unknown> }> {
  const { app, view, api, geometries } = ctx
  const checks: Record<string, unknown> = {}
  const ok = (name: string, cond: boolean, info?: unknown): void => {
    checks[name] = cond ? true : { failed: info ?? true }
  }
  const sel = (): TrussItem | undefined => app.selection
  const click = (id: string): void => byId(id, HTMLButtonElement).click()

  // first start: safety notice, then remembered
  await tick(200)
  ok('safety notice on first start', isDialogOpen() && byId('dialog', HTMLDialogElement).textContent?.includes(t('safety.title')) === true)
  byId('dialog', HTMLDialogElement).querySelector<HTMLButtonElement>('button')?.click()
  await ctx.notice
  ok('safety notice remembered', (await api.getSettings()).safetyNoticeShown)

  // library
  ok('all truss systems in library', byId('system', HTMLSelectElement).options.length === trussSystems(app.catalogs).length)
  ok('texts translated', byId('btn-mvr', HTMLButtonElement).textContent === t('toolbar.exportMvr'))
  const f34 = app.catalogs.trusses.F34
  const straights = straightParts(f34)
  const byLength = (mm: number): string => (straights.find((p) => p.length_mm === mm) ?? straights[straights.length - 1]).id
  const two = byLength(2000)
  const one = byLength(1000)
  const libButton = (id: string): HTMLButtonElement => {
    const b = document.querySelector<HTMLButtonElement>(`#parts button[data-part-id="${id}"]`)
    if (!b) throw new Error(`no library button for ${id}`)
    return b
  }
  ok('library lists the catalogue', document.querySelectorAll('#parts button').length === straights.length)

  // insert by clicking the library
  libButton(two).click()
  const a = sel()
  ok('insert lies on the floor', !!a && a.z === floorAxisHeight(f34.profile, 0), a)
  libButton(one).click()
  const b = sel()
  ok('insert attaches to the selected end', !!a && !!b && b.x === 2000 && b.y === a.y && b.z === a.z, b)

  // inspector field + undo/redo
  const z = byId('f-z', HTMLInputElement)
  z.value = '5000'
  z.dispatchEvent(new Event('change'))
  ok('height field', sel()?.z === 5000)
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true }))
  ok('Ctrl+Z undoes', sel()?.z === a?.z)
  click('btn-redo')
  ok('redo', sel()?.z === 5000)

  // a third part, dragged with the pointer from the floor onto the end of b at 5 m
  app.select(null)
  libButton(two).click()
  const c = sel()
  if (!a || !b || !c) throw new Error('setup failed')
  view.fit()
  await tick(300)
  const bEnd = itemConnectors(findItem(app.doc, b.uuid) as TrussItem, app.catalogs)[1].pos
  const canvas = view.renderer.domElement
  const pointer = (type: string, at: { clientX: number; clientY: number }): void => {
    canvas.dispatchEvent(new PointerEvent(type, { ...at, button: 0, pointerId: 1, bubbles: true }))
  }
  // aim at the front top chord (y −120, z +120 from the axis), move the part by (dx, dy)
  const half = f34.profile.chord_spacing_mm / 2
  const at = (x: number, y: number): { clientX: number; clientY: number } =>
    view.toScreen([x + 1000, y - half, c.z + half])
  const grab = at(c.x, c.y)
  const drop = at(bEnd[0] + 60, bEnd[1] + 40)
  pointer('pointerdown', grab)
  ok('pointer selects', app.selected === c.uuid, app.selected)
  pointer('pointermove', drop)
  pointer('pointerup', drop)
  const c2 = findItem(app.doc, c.uuid)
  ok('drag snaps onto truss at height', !!c2 && c2.x === bEnd[0] && c2.y === bEnd[1] && c2.z === 5000 && c2.yaw === 0, c2)
  app.undo()
  const back = findItem(app.doc, c.uuid)
  ok('drag is one undo step', back?.x === c.x && back.y === c.y && back.z === c.z, back)
  app.redo()

  // tilt: a stands up on the floor, a new part stacks on top
  app.select(a.uuid)
  click('btn-tilt')
  const tower = sel()
  ok('tilt stands the part on the floor', tower?.pitch === 270 && tower.z === 0 && tower.x === 1000, tower)
  libButton(two).click()
  const top = sel()
  ok('insert stacks on the tower', top?.pitch === 270 && top.x === 1000 && top.z === 2000, top)

  // roll, turn, delete
  app.select(c.uuid)
  click('btn-roll')
  ok('roll 90', sel()?.roll === 90)
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'r' }))
  ok('turn with R', sel()?.yaw === 90)
  app.select(top?.uuid ?? null)
  click('btn-delete')
  ok('delete', view.meshCount === 3 && app.doc.items.length === 3)
  ok('free ends are marked', view.markerCount === app.freeEnds().length && view.markerCount > 0, view.markerCount)

  // name + MVR position via the inspector
  app.select(b.uuid)
  const position = byId('f-position', HTMLInputElement)
  position.value = 'Front truss'
  position.dispatchEvent(new Event('change'))
  ok('position field', sel()?.position === 'Front truss')

  // save, new, open
  const before = serializeProject(app.doc)
  await app.save()
  ok('saved = not dirty', !app.history.dirty)
  click('btn-new')
  ok('new project is empty', app.doc.items.length === 0)
  await app.open()
  ok('save/open roundtrip', serializeProject(app.doc) === before && view.meshCount === 3)

  // MVR via the export dialog
  const exporting = ctx.ui.exportMvr()
  await tick(100)
  const dialogText = byId('dialog', HTMLDialogElement).textContent ?? ''
  const safetyStart = t('safety.long').split('\n\n')[0]
  ok('export dialog shows safety + unverified', dialogText.includes(safetyStart) && dialogText.includes('⚠') && dialogText.includes(two))
  byId('export-ok', HTMLButtonElement).click()
  ok('MVR exported', (await exporting) !== null)

  const glb = (id: string, cv: 'A' | 'B'): Promise<Uint8Array> => partGlb(geometries.get(id), id, cv)
  const zip = await JSZip.loadAsync(await buildMvr(app.doc, app.catalogs, (id) => glb(id, 'B'), 'smoke'))
  const xml = (await zip.file('GeneralSceneDescription.xml')?.async('string')) ?? ''
  ok('MVR: 3 trusses', (xml.match(/<Truss /g) ?? []).length === 3)
  ok('MVR: one glb per part type', Object.keys(zip.files).filter((f) => f.endsWith('.glb')).length === 2)
  ok('MVR: position', xml.includes('<Position name="Front truss"') && xml.includes('<Position>'))
  const bGlb = await zip.file(`${two}.glb`)?.async('uint8array')
  const boundsB = bGlb ? glbBounds(bGlb) : null
  ok('glb B in metres', !!boundsB && Math.abs(boundsB.max[0] - 2) < 1e-6, boundsB)
  const boundsA = glbBounds(await glb(two, 'A'))
  ok('glb A in millimetres', Math.abs(boundsA.max[0] - 2000) < 1e-3, boundsA)

  // parts list
  ok('parts list exported', (await app.exportBom()) !== null)

  // picture for the result
  app.select(null)
  view.fit()
  await tick(400)

  const failed = Object.entries(checks).filter(([, v]) => v !== true)
  return { ok: failed.length === 0, checks }
}
