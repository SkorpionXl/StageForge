// Scripted end-to-end check, run by `npm run smoke` in a hidden window.
// Goes through the real UI where it matters (buttons, fields, pointer, dialogs).

import JSZip from 'jszip'
import type { StageApi } from '../../core/api'
import { buildBom } from '../../core/bom'
import { straightParts, trussSystems } from '../../core/catalog'
import { itemConnectors } from '../../core/connectors'
import { geometryRef } from '../../core/geometryRef'
import { t } from '../../core/i18n'
import { displayName, findItem, isFixture, isPlatform, isTruss, type FixtureItem, type Item, type PlatformItem, type TrussItem } from '../../core/model'
import { TEST_GDTF_FILE, testGdtfBytes } from '../../../test/gdtfFixture'
import { buildMvr } from '../../core/mvr'
import { footprint, minHeight, resolvePlatform } from '../../core/platform'
import { serializeProject } from '../../core/project'
import { floorAxisHeight } from '../../core/truss'
import type { App } from './app'
import { isDialogOpen } from './dialogs'
import { byId } from './dom'
import { partGlb } from './gltf'
import { materialsFor, type GeometryCache } from './meshes'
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
  const sel = (): Item | undefined => app.selection
  const truss = (): TrussItem | undefined => {
    const s = sel()
    return s && isTruss(s) ? s : undefined
  }
  const platform = (uuid?: string): PlatformItem | undefined => {
    const s = uuid ? findItem(app.doc, uuid) : sel()
    return s && isPlatform(s) ? s : undefined
  }
  const fixture = (): FixtureItem | undefined => {
    const s = sel()
    return s && isFixture(s) ? s : undefined
  }
  const click = (id: string): void => byId(id, HTMLButtonElement).click()
  const change = (id: string, value: string): void => {
    const el = document.getElementById(id) as HTMLInputElement | HTMLSelectElement
    el.value = value
    el.dispatchEvent(new Event('change'))
  }
  const libButton = (id: string): HTMLButtonElement => {
    const b = document.querySelector<HTMLButtonElement>(`#library button[data-part-id="${id}"]`)
    if (!b) throw new Error(`no library button for ${id}`)
    return b
  }
  const canvas = view.renderer.domElement
  const pointer = (type: string, at: { clientX: number; clientY: number }): void => {
    canvas.dispatchEvent(new PointerEvent(type, { ...at, button: 0, pointerId: 1, bubbles: true }))
  }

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
  ok('library lists the catalogue', document.querySelectorAll('#parts button').length === straights.length)

  // ---- trusses ----------------------------------------------------------------
  libButton(two).click()
  const a = truss()
  ok('insert lies on the floor', !!a && a.z === floorAxisHeight(f34.profile, 0), a)
  libButton(one).click()
  const b = truss()
  ok('insert attaches to the selected end', !!a && !!b && b.x === 2000 && b.y === a.y && b.z === a.z, b)

  change('f-z', '5000')
  ok('height field', truss()?.z === 5000)
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true }))
  ok('Ctrl+Z undoes', truss()?.z === a?.z)
  click('btn-redo')
  ok('redo', truss()?.z === 5000)

  // a third truss, dragged with the pointer from the floor onto the end of b at 5 m
  app.select(null)
  libButton(two).click()
  const c = truss()
  if (!a || !b || !c) throw new Error('setup failed')
  view.fit()
  await tick(300)
  const bEnd = itemConnectors(findItem(app.doc, b.uuid) as TrussItem, app.catalogs)[1].pos
  // aim at the front top chord (y −120, z +120 from the axis), move the part by (dx, dy)
  const half = f34.profile.chord_spacing_mm / 2
  const at = (x: number, y: number): { clientX: number; clientY: number } =>
    view.toScreen([x + 1000, y - half, c.z + half])
  const drop = at(bEnd[0] + 60, bEnd[1] + 40)
  pointer('pointerdown', at(c.x, c.y))
  ok('pointer selects', app.selected === c.uuid, app.selected)
  pointer('pointermove', drop)
  pointer('pointerup', drop)
  const c2 = findItem(app.doc, c.uuid)
  ok('drag snaps onto truss at height', !!c2 && isTruss(c2) && c2.x === bEnd[0] && c2.y === bEnd[1] && c2.z === 5000 && c2.yaw === 0, c2)
  app.undo()
  const back = findItem(app.doc, c.uuid)
  ok('drag is one undo step', !!back && isTruss(back) && back.x === c.x && back.y === c.y && back.z === c.z, back)
  app.redo()

  // tilt: a stands up on the floor, a new truss stacks on top
  app.select(a.uuid)
  click('btn-tilt')
  const tower = truss()
  ok('tilt stands the part on the floor', tower?.pitch === 270 && tower.z === 0 && tower.x === 1000, tower)
  libButton(two).click()
  const top = truss()
  ok('insert stacks on the tower', top?.pitch === 270 && top.x === 1000 && top.z === 2000, top)

  // roll, turn, delete
  app.select(c.uuid)
  click('btn-roll')
  ok('roll 90', truss()?.roll === 90)
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'r' }))
  ok('turn with R', truss()?.yaw === 90)
  app.select(top?.uuid ?? null)
  click('btn-delete')
  ok('delete', view.meshCount === 3 && app.doc.items.length === 3)
  ok('free ends are marked', view.markerCount === app.freeEnds().length && view.markerCount > 0, view.markerCount)

  app.select(b.uuid)
  change('f-position', 'Front truss')
  ok('position field', truss()?.position === 'Front truss')

  // ---- platforms ----------------------------------------------------------------
  click('tab-platforms')
  ok('platform tab', !byId('lib-platforms', HTMLElement).hidden && byId('lib-trusses', HTMLElement).hidden)
  ok('platform makers', byId('platform-maker', HTMLSelectElement).options.length === Object.keys(app.catalogs.platforms).length)
  const presets = app.heightPresets()
  app.select(null)
  libButton('GEN-2000x1000').click()
  const p1 = platform()
  ok('platform default height', p1?.height === presets[Math.floor(presets.length / 2)], p1)
  libButton('GEN-2000x1000').click()
  const p2 = platform()
  ok('platform placed beside', !!p1 && !!p2 && p2.x === p1.x + 2000 && p2.y === p1.y && p2.height === p1.height, p2)
  change('f-preset', '400')
  ok('height preset', platform()?.height === 400)
  const p2r = p2 && resolvePlatform(p2, app.catalogs)
  change('f-height', '50')
  ok('minimum height', !!p2r && platform()?.height === minHeight(p2r.spec), platform())
  ok('platform fields', byId('field-z', HTMLElement).hidden && !byId('field-height', HTMLElement).hidden && byId('btn-tilt', HTMLButtonElement).hidden)

  libButton('GEN-CUSTOM').click()
  ok('custom size fields', !byId('field-size', HTMLElement).hidden)
  change('f-width', '1500')
  const p3 = platform()
  ok('custom width', p3?.width === 1500 && p3.depth === 1000, p3)

  change('platform-maker', 'Bütec')
  const buetec = app.catalogs.platforms['Bütec'].parts.find((p) => p.weight_kg !== null)
  if (!buetec || !p3) throw new Error('no Bütec part with weight')
  libButton(buetec.id).click()
  const p4 = platform()
  const p3r = resolvePlatform(p3, app.catalogs)
  ok('Bütec beside custom', !!p4 && !!p3r && p4.x - (p3.x + p3r.width / 2) === (resolvePlatform(p4, app.catalogs)?.width ?? 0) / 2, p4)
  ok('Bütec weight from catalogue', byId('sel-info', HTMLElement).textContent?.includes(String(buetec.weight_kg)) === true)

  // drag a 1 × 1 m platform close to the right edge of p4: snaps edge to edge, flush
  change('platform-maker', 'Generic')
  app.select(null)
  libButton('GEN-1000x1000').click()
  const p5 = platform()
  if (!p4 || !p5) throw new Error('platform setup failed')
  const r4 = resolvePlatform(p4, app.catalogs)
  if (!r4) throw new Error('p4 unresolved')
  const f4 = footprint(p4, r4.width, r4.depth)
  view.fit()
  await tick(300)
  pointer('pointerdown', view.toScreen([p5.x, p5.y, p5.height]))
  ok('pointer selects platform', app.selected === p5.uuid, app.selected)
  const dropAt = view.toScreen([f4.maxX + 500 + 80, f4.minY + 500 + 60, p5.height])
  pointer('pointermove', dropAt)
  pointer('pointerup', dropAt)
  const p5b = platform(p5.uuid)
  ok('platform snaps edge to edge', p5b?.x === f4.maxX + 500 && p5b.y === f4.minY + 500, { p5b, f4 })
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'r' }))
  ok('platform turn', platform()?.yaw === 90)
  const platformCount = app.doc.items.filter(isPlatform).length

  // ---- fixtures ----------------------------------------------------------------
  click('tab-fixtures')
  ok('fixture tab', !byId('lib-fixtures', HTMLElement).hidden)
  const gdtfBytes = await testGdtfBytes()
  const loaded = await app.addFixtureTypes([{ file: TEST_GDTF_FILE, data: gdtfBytes }])
  const typeButton = (): HTMLButtonElement => {
    const btn = document.querySelector<HTMLButtonElement>('#fixture-types button')
    if (!btn) throw new Error('no fixture type in the library')
    return btn
  }
  ok('GDTF loaded', loaded === 1 && document.querySelectorAll('#fixture-types button').length === 1)
  app.select(b.uuid)
  typeButton().click()
  const f1 = fixture()
  const bNow = findItem(app.doc, b.uuid)
  const hangZ = bNow && isTruss(bNow) ? bNow.z - f34.profile.chord_spacing_mm / 2 - f34.profile.chord_diameter_mm / 2 : NaN
  ok('fixture hangs under the truss', f1?.mount === 'hanging' && f1.z === hangZ && f1.fixtureId === 1 && f1.universe === 1 && f1.address === 1, f1)
  typeButton().click()
  const f2 = fixture()
  const f1Size = f1 ? (app.fixtureTypes[f1.fixtureType]?.modes.find((m) => m.name === f1.mode)?.footprint ?? 0) : 0
  ok('next fixture: next spot, ID and address', !!f1 && !!f2 && f2.z === f1.z && f2.x !== f1.x && f2.fixtureId === 2 && f2.address === 1 + f1Size, f2)
  change('f-address', '3')
  ok('patch overlap reported', app.patchTexts().length === 1 && document.querySelectorAll('#sel-problems li').length === 1, app.patchTexts())
  click('btn-next-free')
  ok('next free address solves it', fixture()?.address === 1 + f1Size && app.patchTexts().length === 0, fixture())
  change('f-mode', 'Pixel (10ch)')
  ok('mode change', fixture()?.mode === 'Pixel (10ch)' && (byId('patch-info', HTMLElement).textContent ?? '').includes('1.005–1.014'), byId('patch-info', HTMLElement).textContent)
  change('f-layer', 'Front')
  change('f-mount', 'standing')
  const f3 = fixture()
  ok('standing fixture on the floor', f3?.mount === 'standing' && f3.z === 0 && f3.layer === 'Front', f3)
  if (!f3) throw new Error('fixture setup failed')
  view.fit()
  await tick(300)
  pointer('pointerdown', view.toScreen([f3.x, f3.y, 200]))
  ok('pointer selects fixture', app.selected === f3.uuid, app.selected)
  const fixDrop = view.toScreen([2700, -60, 200])
  pointer('pointermove', fixDrop)
  pointer('pointerup', fixDrop)
  ok('fixture drags onto the truss chord', fixture()?.mount === 'hanging' && fixture()?.z === hangZ && fixture()?.y === -120, fixture())
  const fixtureCount = app.doc.items.filter(isFixture).length

  // ---- save, new, open ----------------------------------------------------------------
  const before = serializeProject(app.doc)
  await app.save()
  ok('saved = not dirty', !app.history.dirty)
  click('btn-new')
  ok('new project is empty', app.doc.items.length === 0)
  await app.open()
  ok('save/open roundtrip', serializeProject(app.doc) === before && view.meshCount === app.doc.items.length)

  // ---- MVR via the export dialog ----------------------------------------------------------
  const exporting = ctx.ui.exportMvr()
  await tick(100)
  const dialogText = byId('dialog', HTMLDialogElement).textContent ?? ''
  const safetyStart = t('safety.long').split('\n\n')[0]
  ok('export dialog shows safety + unverified', dialogText.includes(safetyStart) && dialogText.includes('⚠') && dialogText.includes(two) && dialogText.includes(buetec.id))
  byId('export-ok', HTMLButtonElement).click()
  ok('MVR exported', (await exporting) !== null)

  const glb = (item: Item, cv: 'A' | 'B'): Promise<Uint8Array> => {
    const ref = geometryRef(item, app.catalogs)
    if (!ref) throw new Error(`no shape for ${displayName(item)}`)
    return partGlb(geometries.get(ref), materialsFor(ref), ref.key, cv)
  }
  const zip = await JSZip.loadAsync(
    await buildMvr(
      app.doc,
      app.catalogs,
      (ref) => partGlb(geometries.get(ref), materialsFor(ref), ref.key, 'B'),
      'smoke',
      (f) => (f === TEST_GDTF_FILE ? gdtfBytes : undefined)
    )
  )
  const xml = (await zip.file('GeneralSceneDescription.xml')?.async('string')) ?? ''
  const shapes = new Set(app.doc.items.filter((i) => !isFixture(i)).map((i) => geometryRef(i, app.catalogs)?.key))
  ok('MVR: 3 trusses', (xml.match(/<Truss /g) ?? []).length === 3)
  ok('MVR: platforms as SceneObject', (xml.match(/<SceneObject /g) ?? []).length === platformCount && xml.includes('<Layer name="Stage"'))
  ok('MVR: fixtures with GDTF and address', (xml.match(/<Fixture /g) ?? []).length === fixtureCount && Object.keys(zip.files).includes(TEST_GDTF_FILE) && xml.includes('<Address break="0">1</Address>') && xml.includes('<Layer name="Front"'))
  ok('MVR: one glb per shape', Object.keys(zip.files).filter((f) => f.endsWith('.glb')).length === shapes.size, [...shapes])
  ok('MVR: position', xml.includes('<Position name="Front truss"') && xml.includes('<Position>'))
  const twoItem = app.doc.items.find((i) => i.type === 'truss' && i.catalogId === two)
  const boundsB = twoItem ? glbBounds(await glb(twoItem, 'B')) : null
  ok('glb B in metres', !!boundsB && Math.abs(boundsB.max[0] - 2) < 1e-6, boundsB)
  const boundsA = twoItem ? glbBounds(await glb(twoItem, 'A')) : null
  ok('glb A in millimetres', !!boundsA && Math.abs(boundsA.max[0] - 2000) < 1e-3, boundsA)
  const someDeck = app.doc.items.find(isPlatform)
  const deckBounds = someDeck ? glbBounds(await glb(someDeck, 'A')) : null
  ok('platform glb: deck top at its height', !!someDeck && !!deckBounds && Math.abs(deckBounds.max[2] - someDeck.height) < 1e-3, deckBounds)

  // ---- parts list ----------------------------------------------------------------
  const bom = buildBom(app.doc, app.catalogs, app.fixtureTypes)
  ok('parts list has platforms', bom.hasPlatforms && bom.rows.some((r) => r.articleNo === 'GEN-CUSTOM'))
  ok('parts list has fixtures with GDTF weight', bom.rows.some((r) => r.articleNo === 'TSpot' && r.qty === fixtureCount && r.unitWeight === 12.5))
  ok('parts list exported', (await app.exportBom()) !== null)

  // picture for the result, with a fixture selected to show its fields
  view.fit()
  app.select(app.doc.items.find(isFixture)?.uuid ?? null)
  await tick(400)

  const failed = Object.entries(checks).filter(([, v]) => v !== true)
  return { ok: failed.length === 0, checks }
}
