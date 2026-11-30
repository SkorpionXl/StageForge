// App controller: holds the document (with undo history), selection and file path
// and turns user actions into core calls. No DOM here except through the callbacks.

import type { StageApi } from '../../core/api'
import { buildBom, bomCsv } from '../../core/bom'
import { findPart, isUnverified, trussSystems, type Catalogs } from '../../core/catalog'
import { freeConnectors, itemConnectors } from '../../core/connectors'
import { History } from '../../core/history'
import { t, type MessageKey, type Notice, type Params } from '../../core/i18n'
import { add, apply, normDeg, orientation, sub, type Vec3 } from '../../core/math'
import {
  addItem,
  displayName,
  EMPTY_SCENE,
  findItem,
  isPlatform,
  isTruss,
  newPlatform,
  newTruss,
  poseOf,
  removeItem,
  resolveTruss,
  updateItem,
  type Item,
  type ItemPatch,
  type PlatformItem,
  type Pose,
  type SceneDoc,
  type TrussItem
} from '../../core/model'
import { buildMvr } from '../../core/mvr'
import {
  besidePlatform,
  footprint,
  heightPresets,
  isCustomSize,
  minHeight,
  resolvePlatform,
  snapPlatform,
  type PlatformSpec
} from '../../core/platform'
import { parseProject, ProjectError, serializeProject } from '../../core/project'
import { attachPose, snapItem } from '../../core/snap'
import { floorAxisHeight, rollStep } from '../../core/truss'
import { partGlb, type GlbConvention } from './gltf'
import { materialsFor, type GeometryCache } from './meshes'

/** Start size of a "custom" platform – a UI default, the user changes it in the inspector. */
const DEFAULT_CUSTOM_MM = 1000

export interface AppHost {
  api: StageApi
  version: string
  confirm(message: string): boolean
}

export interface UnverifiedUse {
  id: string
  count: number
}

export class App {
  readonly history = new History<SceneDoc>(EMPTY_SCENE)
  selected: string | null = null
  filePath: string | null = null
  /** truss system and platform manufacturer shown in the library */
  system: string
  maker: string
  statusText = ''
  /** called after every change; the UI re-renders from the app state */
  onChange: () => void = () => undefined
  private dragStart: Item | null = null

  constructor(
    readonly catalogs: Catalogs,
    private readonly geometries: GeometryCache,
    private readonly host: AppHost
  ) {
    const systems = trussSystems(catalogs)
    this.system = systems.includes('F34') ? 'F34' : (systems[0] ?? '')
    const makers = this.platformMakers()
    this.maker = makers[0] ?? ''
  }

  get doc(): SceneDoc {
    return this.history.current
  }

  get selection(): Item | undefined {
    return findItem(this.doc, this.selected)
  }

  get projectName(): string {
    const name = this.filePath?.split(/[\\/]/).pop()?.replace(/\.json$/i, '')
    return name || t('app.untitled')
  }

  /** Platform manufacturers, generic first. */
  platformMakers(): string[] {
    return Object.keys(this.catalogs.platforms).sort((a, b) =>
      a === 'Generic' ? -1 : b === 'Generic' ? 1 : a.localeCompare(b)
    )
  }

  heightPresets(): number[] {
    return heightPresets(this.catalogs)
  }

  /** World positions of all truss connectors that are not connected. */
  freeEnds(): Vec3[] {
    return freeConnectors(this.doc, this.catalogs).map((c) => c.pos)
  }

  // --- helpers -------------------------------------------------------------------

  private status(key: MessageKey | '', params?: Params): void {
    this.statusText = key ? t(key, params) : ''
  }

  private notices(list: Notice[]): void {
    this.statusText = list.map((n) => t(n.key, n.params)).join(' ')
  }

  private changed(): void {
    if (this.selected && !findItem(this.doc, this.selected)) this.selected = null
    this.onChange()
  }

  private commit(next: SceneDoc): void {
    this.history.commit(next)
    this.changed()
  }

  /** Front-most Y of everything in plan view (or null when empty). */
  private frontY(): number | null {
    const ys = this.doc.items.flatMap((i) => {
      if (isTruss(i)) return itemConnectors(i, this.catalogs).map((c) => c.pos[1])
      const r = resolvePlatform(i, this.catalogs)
      return r ? [footprint(i, r.width, r.depth).minY] : []
    })
    return ys.length ? Math.min(...ys) : null
  }

  // --- selection, insert, drag --------------------------------------------------------

  select(uuid: string | null): void {
    this.selected = uuid
    this.changed()
  }

  setSystem(system: string): void {
    if (this.catalogs.trusses[system]) this.system = system
    this.changed()
  }

  setMaker(maker: string): void {
    if (this.catalogs.platforms[maker]) this.maker = maker
    this.changed()
  }

  /** Inserts a catalogue part next to the selection where that fits. */
  insert(catalogId: string): Item | null {
    const found = findPart(this.catalogs, catalogId)
    if (!found) return null
    return found.catalog.category === 'truss' ? this.insertTruss(catalogId) : this.insertPlatform(catalogId)
  }

  /** With a truss selected the new truss is attached to its free end. */
  private insertTruss(catalogId: string): TrussItem | null {
    const r = resolveTruss({ catalogId }, this.catalogs)
    if (!r) return null
    let item = newTruss(catalogId, { z: floorAxisHeight(r.catalog.profile, 0) })
    const anchor = this.selection
    let key: MessageKey = 'status.inserted'
    let params: Params = { id: catalogId }
    const attached = anchor && isTruss(anchor) ? attachPose(item, anchor, this.doc, this.catalogs) : null
    if (anchor && attached) {
      item = { ...item, ...attached.pose }
      key = 'status.attached'
      params = { id: catalogId, target: displayName(anchor) }
    } else {
      if (anchor && isTruss(anchor)) {
        const a = resolveTruss(anchor, this.catalogs)
        key = a && a.catalog.system !== r.catalog.system ? 'status.otherSystem' : 'status.noFreeEnd'
      } else if (anchor) key = 'status.separate'
      const front = this.frontY()
      item = { ...item, x: 0, y: front === null ? 0 : front - 1000 }
    }
    this.selected = item.uuid
    this.status(key, params)
    this.commit(addItem(this.doc, item))
    return item
  }

  private defaultHeight(spec: PlatformSpec): number {
    const presets = this.heightPresets()
    // middle preset as a start value (80 cm with the generic catalogue)
    return Math.max(presets[Math.floor(presets.length / 2)] ?? 0, minHeight(spec))
  }

  /** With a platform selected the new platform is placed right next to it, same height and turn. */
  private insertPlatform(catalogId: string): PlatformItem | null {
    const found = findPart(this.catalogs, catalogId)
    if (!found) return null
    const anchor = this.selection
    const anchorPlatform = anchor && isPlatform(anchor) ? anchor : undefined
    const anchorSize = anchorPlatform ? resolvePlatform(anchorPlatform, this.catalogs) : undefined
    const custom = isCustomSize(found.part)
    let item = newPlatform(catalogId, {
      yaw: anchorPlatform?.yaw ?? 0,
      width: custom ? (anchorSize?.width ?? DEFAULT_CUSTOM_MM) : null,
      depth: custom ? (anchorSize?.depth ?? DEFAULT_CUSTOM_MM) : null
    })
    const r = resolvePlatform(item, this.catalogs)
    if (!r) return null
    item = { ...item, height: Math.max(anchorPlatform?.height ?? this.defaultHeight(r.spec), minHeight(r.spec)) }

    let key: MessageKey = 'status.inserted'
    let params: Params = { id: catalogId }
    const spot = anchorPlatform ? besidePlatform(item, anchorPlatform, this.doc, this.catalogs) : null
    if (anchorPlatform && spot) {
      item = { ...item, ...spot }
      key = 'status.beside'
      params = { id: catalogId, target: displayName(anchorPlatform) }
    } else {
      if (anchorPlatform) key = 'status.noRoom'
      else if (anchor) key = 'status.separate'
      const front = this.frontY()
      const half = footprint({ x: 0, y: 0, yaw: item.yaw }, r.width, r.depth).maxY
      item = { ...item, x: 0, y: front === null ? 0 : front - 1000 - half }
    }
    this.selected = item.uuid
    this.status(key, params)
    this.commit(addItem(this.doc, item))
    return item
  }

  beginDrag(uuid: string): void {
    this.dragStart = findItem(this.history.committed, uuid) ?? null
  }

  /** Moves the dragged item to (x, y) and snaps it; a preview until endDrag(). */
  dragTo(uuid: string, x: number, y: number): void {
    const start = this.dragStart
    if (!start || start.uuid !== uuid) return
    const base = this.history.committed
    let targetUuid: string | null = null
    let next: SceneDoc
    if (isTruss(start)) {
      const moved: TrussItem = { ...start, x: Math.round(x), y: Math.round(y) }
      const snap = snapItem(moved, base, this.catalogs)
      const pose: Pose = snap ? snap.pose : poseOf(moved)
      targetUuid = snap?.targetUuid ?? null
      next = updateItem(base, uuid, pose)
    } else {
      const moved: PlatformItem = { ...start, x: Math.round(x), y: Math.round(y) }
      const snap = snapPlatform(moved, base, this.catalogs)
      targetUuid = snap?.targetUuid ?? null
      next = updateItem(base, uuid, snap ? { x: snap.x, y: snap.y } : { x: moved.x, y: moved.y })
    }
    const target = findItem(base, targetUuid)
    this.status(target ? 'status.snapped' : '', target ? { target: displayName(target) } : undefined)
    this.history.preview(next)
    this.changed()
  }

  endDrag(): void {
    if (!this.dragStart) return
    this.dragStart = null
    this.commit(this.history.current)
  }

  // --- editing the selection ---------------------------------------------------------------

  setField(patch: ItemPatch): void {
    const item = this.selection
    if (!item) return
    let p = patch
    if (isPlatform(item) && 'height' in patch && typeof patch.height === 'number') {
      const r = resolvePlatform(item, this.catalogs)
      const min = r ? minHeight(r.spec) : 0
      if (patch.height < min) {
        p = { ...patch, height: min }
        this.status('status.minHeight', { mm: min })
      }
    }
    this.commit(updateItem(this.doc, item.uuid, p))
  }

  /** Changes the angles of a truss and keeps its middle in place (and above the floor). */
  private reorient(change: (i: TrussItem) => Pick<Pose, 'yaw' | 'pitch' | 'roll'>): void {
    const item = this.selection
    const r = item && isTruss(item) ? resolveTruss(item, this.catalogs) : undefined
    if (!item || !isTruss(item) || !r) return
    const half: Vec3 = [r.length / 2, 0, 0]
    const center = add([item.x, item.y, item.z], apply(orientation(item.yaw, item.pitch, item.roll), half))
    const angles = change(item)
    const rot = orientation(angles.yaw, angles.pitch, angles.roll)
    let origin = sub(center, apply(rot, half))
    const lowest = Math.min(origin[2], add(origin, apply(rot, [r.length, 0, 0]))[2])
    if (lowest < 0) origin = [origin[0], origin[1], origin[2] - lowest]
    this.commit(
      updateItem(this.doc, item.uuid, {
        ...angles,
        x: Math.round(origin[0]),
        y: Math.round(origin[1]),
        z: Math.round(origin[2])
      })
    )
  }

  /** Turn in plan view by 90° (platforms turn around their centre). */
  turn(): void {
    const item = this.selection
    if (item && isPlatform(item)) this.commit(updateItem(this.doc, item.uuid, { yaw: normDeg(item.yaw + 90) }))
    else this.reorient((i) => ({ yaw: normDeg(i.yaw + 90), pitch: i.pitch, roll: i.roll }))
  }

  /** Trusses only: 0° → 270° (axis up) → 180° → 90° → 0° */
  tilt(): void {
    this.reorient((i) => ({ yaw: i.yaw, pitch: normDeg(i.pitch + 270), roll: i.roll }))
  }

  /** Trusses only. */
  roll(): void {
    const step = this.rollStepOfSelection()
    this.reorient((i) => ({ yaw: i.yaw, pitch: i.pitch, roll: normDeg(i.roll + step) }))
  }

  rollStepOfSelection(): number {
    const item = this.selection
    const r = item && isTruss(item) ? resolveTruss(item, this.catalogs) : undefined
    return r ? rollStep(r.catalog.profile) : 90
  }

  remove(): void {
    const item = this.selection
    if (!item) return
    this.status('status.deleted', { id: displayName(item) })
    this.selected = null
    this.commit(removeItem(this.doc, item.uuid))
  }

  undo(): void {
    this.status(this.history.undo() ? 'status.undo' : 'status.nothingToUndo')
    this.changed()
  }

  redo(): void {
    this.status(this.history.redo() ? 'status.redo' : 'status.nothingToRedo')
    this.changed()
  }

  // --- files -------------------------------------------------------------------

  private mayDiscard(): boolean {
    return !this.history.dirty || this.host.confirm(t('status.discard'))
  }

  newProject(): void {
    if (!this.mayDiscard()) return
    this.history.reset(EMPTY_SCENE)
    this.filePath = null
    this.selected = null
    this.status('status.new')
    this.changed()
  }

  async open(): Promise<boolean> {
    if (!this.mayDiscard()) return false
    const file = await this.host.api.openProject()
    if (!file) return false
    try {
      const { doc, warnings } = parseProject(file.text, this.catalogs)
      this.history.reset(doc)
      this.filePath = file.path
      this.selected = null
      if (warnings.length) this.notices(warnings)
      else this.status('status.opened', { path: file.path })
    } catch (e) {
      if (!(e instanceof ProjectError)) throw e
      this.notices([e.notice])
    }
    this.changed()
    return true
  }

  async save(saveAs = false): Promise<string | null> {
    const saved = this.history.committed
    const path = await this.host.api.saveProject(serializeProject(saved), saveAs ? null : this.filePath)
    if (path) {
      this.filePath = path
      if (this.history.committed === saved) this.history.markSaved()
      this.status('status.saved', { path })
    }
    this.changed()
    return path
  }

  /** Parts that use unverified catalogue data, with how often they are used. */
  unverifiedUses(): UnverifiedUse[] {
    const counts = new Map<string, number>()
    for (const item of this.doc.items) {
      const found = findPart(this.catalogs, item.catalogId)
      if (found && isUnverified(found.part)) counts.set(item.catalogId, (counts.get(item.catalogId) ?? 0) + 1)
    }
    return [...counts].map(([id, count]) => ({ id, count })).sort((a, b) => a.id.localeCompare(b.id))
  }

  async exportMvr(convention: GlbConvention): Promise<string | null> {
    if (!this.doc.items.length) {
      this.status('status.nothingToExport')
      this.changed()
      return null
    }
    const data = await buildMvr(
      this.doc,
      this.catalogs,
      (ref) => partGlb(this.geometries.get(ref), materialsFor(ref), ref.key, convention),
      this.host.version
    )
    const path = await this.host.api.saveMvr(data, `${this.projectName}.mvr`)
    if (path) this.status('status.exported', { path })
    this.changed()
    return path
  }

  async exportBom(): Promise<string | null> {
    if (!this.doc.items.length) {
      this.status('status.nothingToExport')
      this.changed()
      return null
    }
    const csv = bomCsv(buildBom(this.doc, this.catalogs), this.projectName, new Date().toISOString().slice(0, 10))
    const path = await this.host.api.saveCsv(csv, `${this.projectName}.csv`)
    if (path) this.status('status.bomSaved', { path })
    this.changed()
    return path
  }

  error(e: unknown): void {
    this.status('status.error', { message: e instanceof Error ? e.message : String(e) })
    this.changed()
  }
}
