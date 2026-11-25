import JSZip from 'jszip'
import { Vector3 } from 'three'
import type * as THREE from 'three'
import type { StageApi } from '../../shared/api'
import { findPart, parseCatalog, straights, type TrussCatalog } from '../../shared/catalog'
import { direction, endPoints, normDeg, type PlacedPart } from '../../shared/placement'
import { parseProject, serializeProject } from '../../shared/project'
import { snap } from '../../shared/snap'
import { buildMvr } from './exportMvr'
import type { GlbConvention } from './gltf'
import { trussGeometry, View } from './scene'
import './style.css'

declare global {
  interface Window {
    api: StageApi
    __smoke?: () => Promise<unknown>
  }
}

const CATALOG = 'global_truss_f34'
const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T

let catalog: TrussCatalog
let view: View
let parts: PlacedPart[] = []
let selected: string | null = null
const geometries = new Map<string, THREE.BufferGeometry>()

function geometryFor(catalogId: string): THREE.BufferGeometry {
  let g = geometries.get(catalogId)
  if (!g) {
    const p = findPart(catalog, catalogId)
    if (!p?.length_mm) throw new Error(`unknown part ${catalogId}`)
    g = trussGeometry(catalog.profile, p.length_mm)
    geometries.set(catalogId, g)
  }
  return g
}

const byId = (uuid: string | null): PlacedPart | undefined => parts.find((p) => p.uuid === uuid)
const status = (msg: string): void => void ($('status').textContent = msg)

// --- view sync -------------------------------------------------------------------

function refresh(p: PlacedPart): void {
  view.upsert(p, geometryFor(p.catalogId), p.uuid === selected)
}

function refreshAll(): void {
  view.clear()
  parts.forEach(refresh)
  showSelection()
}

function select(uuid: string | null): void {
  const old = byId(selected)
  selected = uuid
  if (old) refresh(old)
  const now = byId(uuid)
  if (now) refresh(now)
  showSelection()
}

function showSelection(): void {
  const p = byId(selected)
  $('selection').hidden = !p
  if (!p) return
  const cp = findPart(catalog, p.catalogId)!
  const weight = cp.weight_kg == null ? 'Gewicht unbekannt' : `${cp.weight_kg} kg`
  $('sel-info').innerHTML =
    `<b>${p.catalogId}</b> · ${p.length / 1000} m · ${weight}<br>` +
    `Drehung ${p.yaw}° · Rollen ${p.roll}°` +
    (cp.verified ? '' : '<br><span class="unverified">⚠ Daten unverifiziert</span>')
  $<HTMLInputElement>('sel-height').value = String(Math.round(p.z))
}

// --- actions ---------------------------------------------------------------------

function insert(catalogId: string): PlacedPart {
  const cp = findPart(catalog, catalogId)!
  const anchor = byId(selected)
  const p: PlacedPart = {
    uuid: crypto.randomUUID(),
    catalogId,
    length: cp.length_mm!,
    x: 0,
    y: -parts.length * 600,
    z: catalog.profile.outer_mm / 2, // standing on the floor
    yaw: 0,
    roll: 0
  }
  if (anchor) {
    // continue from the end of the selected part
    const { end } = endPoints(anchor)
    Object.assign(p, { x: end[0], y: end[1], z: anchor.z, yaw: anchor.yaw })
  }
  parts.push(p)
  select(p.uuid)
  status(`${catalogId} eingefügt`)
  return p
}

function moveTo(uuid: string, x: number, y: number): void {
  const p = byId(uuid)
  if (!p) return
  Object.assign(p, { x, y })
  const s = snap(p, parts)
  if (s) Object.assign(p, { x: s.x, y: s.y, z: s.z, yaw: s.yaw })
  status(s ? `eingerastet an ${byId(s.targetUuid)?.catalogId}` : '')
  refresh(p)
  showSelection()
}

function rotateYaw(): void {
  const p = byId(selected)
  if (!p) return
  // rotate around the middle of the part
  const [dx, dy] = direction(p)
  const cx = p.x + (dx * p.length) / 2
  const cy = p.y + (dy * p.length) / 2
  p.yaw = normDeg(p.yaw + 90)
  const [nx, ny] = direction(p)
  p.x = cx - (nx * p.length) / 2
  p.y = cy - (ny * p.length) / 2
  refresh(p)
  showSelection()
}

function roll(): void {
  const p = byId(selected)
  if (!p) return
  p.roll = normDeg(p.roll + 90)
  refresh(p)
  showSelection()
}

function remove(): void {
  if (!selected) return
  parts = parts.filter((p) => p.uuid !== selected)
  view.remove(selected)
  select(null)
}

function setHeight(z: number): void {
  const p = byId(selected)
  if (!p || !Number.isFinite(z)) return
  p.z = z
  refresh(p)
}

async function save(): Promise<string | null> {
  const path = await window.api.saveProject(serializeProject(parts))
  if (path) status(`Gespeichert: ${path}`)
  return path
}

async function open(): Promise<boolean> {
  const file = await window.api.openProject()
  if (!file) return false
  const { parts: loaded, warnings } = parseProject(file.text, catalog)
  parts = loaded
  selected = null
  refreshAll()
  status(warnings.length ? warnings.join('; ') : `Geöffnet: ${file.path}`)
  return true
}

async function exportMvr(): Promise<string | null> {
  if (!parts.length) {
    status('Nichts zu exportieren')
    return null
  }
  const convention = $<HTMLSelectElement>('glb-convention').value as GlbConvention
  const data = await buildMvr(parts, geometryFor, convention)
  const path = await window.api.saveMvr(data)
  if (!path) return null
  const unverified = parts.filter((p) => !findPart(catalog, p.catalogId)?.verified).length
  status(
    `MVR exportiert (${convention}): ${path}` +
      (unverified ? ` · Hinweis: ${unverified} Teile mit unverifizierten Katalogdaten` : '')
  )
  return path
}

// --- UI ----------------------------------------------------------------------------

function buildPartList(): void {
  $('catalog-title').textContent = `${catalog.manufacturer} ${catalog.system}`
  const list = $('parts')
  for (const cp of straights(catalog)) {
    const b = document.createElement('button')
    b.className = 'part-btn'
    const w = cp.weight_kg == null ? '? kg' : `${cp.weight_kg} kg`
    b.innerHTML = `<span>${(cp.length_mm! / 1000).toFixed(2)} m · ${cp.id}</span><span class="w">${w}${cp.verified ? '' : ' <span class="unverified" title="unverifiziert">⚠</span>'}</span>`
    b.onclick = () => insert(cp.id)
    list.appendChild(b)
  }
}

function bindUi(): void {
  $('btn-yaw').onclick = rotateYaw
  $('btn-roll').onclick = roll
  $('btn-delete').onclick = remove
  $('btn-save').onclick = () => void save()
  $('btn-open').onclick = () => void open().catch((e) => status(`Fehler: ${e.message}`))
  $('btn-mvr').onclick = () => void exportMvr().catch((e) => status(`Fehler: ${e.message}`))
  $<HTMLInputElement>('sel-height').onchange = (e) => setHeight(Number((e.target as HTMLInputElement).value))
  window.addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return
    if (e.key === 'r' || e.key === 'R') rotateYaw()
    else if (e.key === 't' || e.key === 'T') roll()
    else if (e.key === 'Delete' || e.key === 'Backspace') remove()
    else if (e.key === 'Escape') select(null)
  })
}

async function init(): Promise<void> {
  catalog = parseCatalog(await window.api.loadCatalog(CATALOG))
  view = new View($('viewport'), {
    select,
    drag: moveTo,
    dragEnd: () => undefined
  })
  buildPartList()
  bindUi()
}

// --- scripted check, run by `npm run smoke` -------------------------------------------

window.__smoke = async () => {
  await ready
  const checks: Record<string, unknown> = {}
  const ok = (name: string, cond: boolean, info?: unknown): void => {
    checks[name] = cond ? true : { failed: info ?? true }
  }
  const s = straights(catalog)
  const long = s[s.length - 1]
  const mid = s[Math.floor(s.length / 2)]

  parts = []
  selected = null
  refreshAll()
  const a = insert(long.id)
  const b = insert(mid.id) // attached to the end of a
  ok('insert attaches to selected end', b.x === long.length_mm && b.y === a.y && b.yaw === 0, b)

  setHeight(5000)
  ok('height set', b.z === 5000)
  select(null)
  const c = insert(long.id)
  // drop c near the free end of b, pointing the wrong way: must snap in line
  const bEnd = endPoints(b).end
  c.yaw = 90
  moveTo(c.uuid, bEnd[0] + 100, bEnd[1] - 60)
  ok('snap within 150 mm', c.x === bEnd[0] && c.y === bEnd[1] && c.z === b.z && c.yaw === 0, c)
  moveTo(c.uuid, bEnd[0] + 400, bEnd[1])
  ok('no snap beyond 150 mm', c.x === bEnd[0] + 400, c)

  select(c.uuid)
  rotateYaw()
  ok('rotate 90', c.yaw === 90)
  roll()
  ok('roll 90', c.roll === 90)
  const d = insert(mid.id)
  select(d.uuid)
  remove()
  ok('delete', !byId(d.uuid) && view.count === 3)

  const before = serializeProject(parts)
  await save()
  parts = []
  refreshAll()
  await open()
  ok('save/open roundtrip', serializeProject(parts) === before && view.count === 3)

  const path = await exportMvr()
  const zip = await JSZip.loadAsync(await buildMvr(parts, geometryFor, 'B'))
  const xml = await zip.file('GeneralSceneDescription.xml')!.async('string')
  ok('mvr written', !!path)
  ok('mvr has 3 trusses', (xml.match(/<Truss /g) ?? []).length === 3)
  ok('mvr has one glb per part type', Object.keys(zip.files).filter((f) => f.endsWith('.glb')).length === 2)

  // frame the rig for the screenshot
  select(null)
  view.controls.target.set(3000, 0, 2500)
  view.camera.position.set(9000, -9000, 7000)
  view.controls.update()
  await new Promise((r) => setTimeout(r, 300))

  // real pointer path: press on part a, move 1 m along X, release
  const canvas = view.renderer.domElement
  const rect = canvas.getBoundingClientRect()
  const screen = (x: number, y: number, z: number) => {
    const v = new Vector3(x, y, z).project(view.camera)
    return { clientX: rect.left + ((v.x + 1) / 2) * rect.width, clientY: rect.top + ((1 - v.y) / 2) * rect.height }
  }
  const pointer = (type: string, at: { clientX: number; clientY: number }, target: EventTarget) =>
    target.dispatchEvent(new PointerEvent(type, { ...at, button: 0, pointerId: 1, bubbles: true }))
  const a2 = byId(a.uuid)! // parts were reloaded from the project file above
  const ax = a2.x
  const grab = screen(a2.x + a2.length / 2, a2.y, a2.z)
  const drop = screen(a2.x + a2.length / 2 + 1000, a2.y, a2.z)
  pointer('pointerdown', grab, canvas)
  ok('pointer selects part', selected === a2.uuid, selected)
  pointer('pointermove', drop, canvas)
  pointer('pointerup', drop, canvas)
  ok('pointer drag moves part 1 m', Math.abs(a2.x - (ax + 1000)) < 1, { from: ax, to: a2.x })
  select(null)
  await new Promise((r) => setTimeout(r, 300))

  const failed = Object.entries(checks).filter(([, v]) => v !== true)
  return { ok: failed.length === 0, checks }
}

const ready = init().catch((e) => status(`Start fehlgeschlagen: ${e.message}`))
