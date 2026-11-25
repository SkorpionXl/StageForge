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
  newTruss,
  poseOf,
  removeItem,
  resolveTruss,
  updateItem,
  type ItemPatch,
  type Pose,
  type SceneDoc,
  type TrussItem
} from '../../core/model'
import { buildMvr } from '../../core/mvr'
import { parseProject, ProjectError, serializeProject } from '../../core/project'
import { attachPose, snapItem } from '../../core/snap'
import { floorAxisHeight, rollStep } from '../../core/truss'
import { partGlb, type GlbConvention } from './gltf'
import type { GeometryCache } from './meshes'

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
  system: string
  statusText = ''
  /** called after every change; the UI re-renders from the app state */
  onChange: () => void = () => undefined
  private dragStart: TrussItem | null = null

  constructor(
    readonly catalogs: Catalogs,
    private readonly geometries: GeometryCache,
    private readonly host: AppHost
  ) {
    const systems = trussSystems(catalogs)
    this.system = systems.includes('F34') ? 'F34' : (systems[0] ?? '')
  }

  get doc(): SceneDoc {
    return this.history.current
  }

  get selection(): TrussItem | undefined {
    return findItem(this.doc, this.selected)
  }

  get projectName(): string {
    const name = this.filePath?.split(/[\\/]/).pop()?.replace(/\.json$/i, '')
    return name || t('app.untitled')
  }

  /** World positions of all connectors that are not connected. */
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

  // --- selection, insert, drag --------------------------------------------------------

  select(uuid: string | null): void {
    this.selected = uuid
    this.changed()
  }

  setSystem(system: string): void {
    if (this.catalogs.trusses[system]) this.system = system
    this.changed()
  }

  /** Inserts a part; with a truss selected it is attached to that truss's free end. */
  insert(catalogId: string): TrussItem | null {
    const r = resolveTruss({ catalogId }, this.catalogs)
    if (!r) return null
    let item = newTruss(catalogId, { z: floorAxisHeight(r.catalog.profile, 0) })
    const anchor = this.selection
    let key: MessageKey = 'status.inserted'
    let params: Params = { id: catalogId }
    const attached = anchor ? attachPose(item, anchor, this.doc, this.catalogs) : null
    if (anchor && attached) {
      item = { ...item, ...attached.pose }
      key = 'status.attached'
      params = { id: catalogId, target: displayName(anchor) }
    } else {
      if (anchor) {
        const a = resolveTruss(anchor, this.catalogs)
        key = a && a.catalog.system !== r.catalog.system ? 'status.otherSystem' : 'status.noFreeEnd'
      }
      item = { ...item, ...this.freeSpot() }
    }
    this.selected = item.uuid
    this.status(key, params)
    this.commit(addItem(this.doc, item))
    return item
  }

  /** A free spot: 1 m in front (−Y) of everything that exists. */
  private freeSpot(): { x: number; y: number } {
    const ys = this.doc.items.flatMap((i) => itemConnectors(i, this.catalogs).map((c) => c.pos[1]))
    return { x: 0, y: ys.length ? Math.min(...ys) - 1000 : 0 }
  }

  beginDrag(uuid: string): void {
    this.dragStart = findItem(this.history.committed, uuid) ?? null
  }

  /** Moves the dragged part to (x, y) and snaps it; a preview until endDrag(). */
  dragTo(uuid: string, x: number, y: number): void {
    const start = this.dragStart
    if (!start || start.uuid !== uuid) return
    const base = this.history.committed
    const moved: TrussItem = { ...start, x: Math.round(x), y: Math.round(y) }
    const snap = snapItem(moved, base, this.catalogs)
    const pose: Pose = snap ? snap.pose : poseOf(moved)
    const target = snap ? findItem(base, snap.targetUuid) : undefined
    this.status(target ? 'status.snapped' : '', target ? { target: displayName(target) } : undefined)
    this.history.preview(updateItem(base, uuid, pose))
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
    if (item) this.commit(updateItem(this.doc, item.uuid, patch))
  }

  /** Changes the angles and keeps the middle of the part in place (and above the floor). */
  private reorient(change: (i: TrussItem) => Pick<Pose, 'yaw' | 'pitch' | 'roll'>): void {
    const item = this.selection
    const r = item && resolveTruss(item, this.catalogs)
    if (!item || !r) return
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

  turn(): void {
    this.reorient((i) => ({ yaw: normDeg(i.yaw + 90), pitch: i.pitch, roll: i.roll }))
  }

  /** 0° → 270° (axis up) → 180° → 90° → 0° */
  tilt(): void {
    this.reorient((i) => ({ yaw: i.yaw, pitch: normDeg(i.pitch + 270), roll: i.roll }))
  }

  roll(): void {
    const step = this.rollStepOfSelection()
    this.reorient((i) => ({ yaw: i.yaw, pitch: i.pitch, roll: normDeg(i.roll + step) }))
  }

  rollStepOfSelection(): number {
    const r = this.selection && resolveTruss(this.selection, this.catalogs)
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
      (id) => partGlb(this.geometries.get(id), id, convention),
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
