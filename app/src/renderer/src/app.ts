// App controller: holds the document (with undo history), selection, file path and the loaded
// fixture types, and turns user actions into core calls. No DOM here except through callbacks.

import type { BinaryFile, StageApi } from '../../core/api'
import { buildBom, bomCsv } from '../../core/bom'
import { findPart, isUnverified, trussSystems, type Catalogs } from '../../core/catalog'
import { freeConnectors, itemConnectors } from '../../core/connectors'
import { hangSpot, spotAlongTruss } from '../../core/fixture'
import { gdtfKey, readGdtf, type FixtureType, type FixtureTypes } from '../../core/gdtf'
import { History } from '../../core/history'
import { t, type MessageKey, type Notice, type Params } from '../../core/i18n'
import { add, apply, normDeg, orientation, sub, type Vec3 } from '../../core/math'
import {
  addItem,
  displayName,
  EMPTY_SCENE,
  findItem,
  isFixture,
  isPlatform,
  isTruss,
  newFixture,
  newPlatform,
  newTruss,
  poseOf,
  removeItem,
  resolveTruss,
  updateItem,
  type FixtureItem,
  type Item,
  type ItemPatch,
  type PlatformItem,
  type Pose,
  type SceneDoc,
  type TrussItem
} from '../../core/model'
import { buildMvr, MissingGdtfError } from '../../core/mvr'
import { footprintOf, nextFixtureId, nextFreeAddress, patchProblems, problemNotice, type PatchProblem } from '../../core/patch'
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
import { parseProject, projectGdtfFiles, ProjectError, serializeProject } from '../../core/project'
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
  /** fixture types from loaded GDTF files (by key = file name) and their content */
  fixtureTypes: FixtureTypes = {}
  private gdtf: Record<string, Uint8Array> = {}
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
    this.maker = this.platformMakers()[0] ?? ''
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

  fixtureTypeList(): FixtureType[] {
    return Object.values(this.fixtureTypes).sort(
      (a, b) => a.manufacturer.localeCompare(b.manufacturer) || a.name.localeCompare(b.name)
    )
  }

  /** World positions of all truss connectors that are not connected. */
  freeEnds(): Vec3[] {
    return freeConnectors(this.doc, this.catalogs).map((c) => c.pos)
  }

  patchProblems(): PatchProblem[] {
    return patchProblems(this.doc, this.fixtureTypes)
  }

  /** Texts of all patch problems, or only of those that involve `uuid`. */
  patchTexts(uuid?: string): string[] {
    return this.patchProblems()
      .filter((p) => !uuid || p.uuids.includes(uuid))
      .map((p) => {
        const n = problemNotice(p, this.doc)
        return t(n.key, n.params)
      })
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
      if (isFixture(i)) return [i.y - 500]
      const r = resolvePlatform(i, this.catalogs)
      return r ? [footprint(i, r.width, r.depth).minY] : []
    })
    return ys.length ? Math.min(...ys) : null
  }

  // --- selection, library ---------------------------------------------------------------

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

  /** Reads GDTF files into the library. Returns how many could be read. */
  async addFixtureTypes(files: BinaryFile[]): Promise<number> {
    let loaded = 0
    const failed: Notice[] = []
    for (const f of files) {
      const key = gdtfKey(f.file)
      try {
        this.fixtureTypes = { ...this.fixtureTypes, [key]: await readGdtf(f.data, key) }
        this.gdtf = { ...this.gdtf, [key]: f.data }
        loaded++
      } catch (e) {
        failed.push({ key: 'status.gdtfFailed', params: { file: f.file, message: e instanceof Error ? e.message : String(e) } })
      }
    }
    this.geometries.setFixtureTypes(this.fixtureTypes)
    if (failed.length) this.notices(failed)
    else this.status('status.gdtfLoaded', { count: loaded })
    this.changed()
    return loaded
  }

  async loadGdtf(): Promise<number> {
    const files = await this.host.api.openGdtf()
    return files.length ? this.addFixtureTypes(files) : 0
  }

  // --- insert ------------------------------------------------------------------

  /** Inserts a catalogue part next to the selection where that fits. */
  insert(catalogId: string): Item | null {
    const found = findPart(this.catalogs, catalogId)
    if (!found) return null
    return found.catalog.category === 'truss' ? this.insertTruss(catalogId) : this.insertPlatform(catalogId)
  }

  private placeFree<T extends Item>(item: T, halfDepth: number): T {
    const front = this.frontY()
    return { ...item, x: 0, y: front === null ? 0 : front - 1000 - halfDepth }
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
      item = this.placeFree(item, 0)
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
      item = this.placeFree(item, footprint({ x: 0, y: 0, yaw: item.yaw }, r.width, r.depth).maxY)
    }
    this.selected = item.uuid
    this.status(key, params)
    this.commit(addItem(this.doc, item))
    return item
  }

  /** The truss a fixture hangs on, if any. */
  private trussOf(f: FixtureItem): TrussItem | undefined {
    if (f.mount !== 'hanging') return undefined
    const spot = hangSpot(f.x, f.y, this.doc, this.catalogs, 1)
    const truss = spot && Math.abs(spot.z - f.z) < 1 ? findItem(this.doc, spot.trussUuid) : undefined
    return truss && isTruss(truss) ? truss : undefined
  }

  /**
   * Inserts a fixture: under the selected truss, next to the selected fixture (on its truss),
   * or standing on the floor. Gets the next fixture ID and the next free address.
   */
  insertFixture(typeKey: string): FixtureItem | null {
    const type = this.fixtureTypes[typeKey]
    const mode = type?.modes[0]
    if (!type || !mode) return null
    const anchor = this.selection
    const width = mode.bounds.max[0] - mode.bounds.min[0]
    const spacing = Math.max(width, 300) + 100
    const truss = anchor && isTruss(anchor) ? anchor : anchor && isFixture(anchor) ? this.trussOf(anchor) : undefined
    const hung = truss ? spotAlongTruss(truss, this.doc, this.catalogs, spacing) : null

    let key: MessageKey = 'status.inserted'
    let params: Params = { id: type.name }
    let place: Pick<FixtureItem, 'x' | 'y' | 'z' | 'mount'>
    if (truss && hung) {
      place = { x: hung.x, y: hung.y, z: hung.z, mount: 'hanging' }
      key = 'status.hung'
      params = { id: type.name, target: displayName(truss) }
    } else if (anchor && isFixture(anchor) && !truss) {
      place = { x: anchor.x + spacing, y: anchor.y, z: anchor.z, mount: anchor.mount }
    } else {
      if (truss) key = 'status.noRoom'
      else if (anchor) key = 'status.separate'
      const free = this.placeFree(newFixture(type.key, mode.name), 0)
      place = { x: free.x, y: free.y, z: 0, mount: 'standing' }
    }
    const from = anchor && isFixture(anchor) && anchor.address !== null ? { universe: anchor.universe, address: anchor.address } : undefined
    const patch = nextFreeAddress(this.doc, this.fixtureTypes, mode.footprint, from)
    const item = newFixture(type.key, mode.name, {
      name: type.name,
      fixtureId: nextFixtureId(this.doc),
      universe: patch.universe,
      address: patch.address,
      yaw: anchor && isFixture(anchor) ? anchor.yaw : 0,
      ...place
    })
    this.selected = item.uuid
    this.status(key, params)
    this.commit(addItem(this.doc, item))
    return item
  }

  // --- drag ------------------------------------------------------------------

  beginDrag(uuid: string): void {
    this.dragStart = findItem(this.history.committed, uuid) ?? null
  }

  /** Moves the dragged item to (x, y) and snaps it; a preview until endDrag(). */
  dragTo(uuid: string, x: number, y: number): void {
    const start = this.dragStart
    if (!start || start.uuid !== uuid) return
    const base = this.history.committed
    const rx = Math.round(x)
    const ry = Math.round(y)
    let targetUuid: string | null = null
    let next: SceneDoc
    if (isTruss(start)) {
      const moved: TrussItem = { ...start, x: rx, y: ry }
      const snap = snapItem(moved, base, this.catalogs)
      const pose: Pose = snap ? snap.pose : poseOf(moved)
      targetUuid = snap?.targetUuid ?? null
      next = updateItem(base, uuid, pose)
    } else if (isPlatform(start)) {
      const snap = snapPlatform({ ...start, x: rx, y: ry }, base, this.catalogs)
      targetUuid = snap?.targetUuid ?? null
      next = updateItem(base, uuid, snap ? { x: snap.x, y: snap.y } : { x: rx, y: ry })
    } else {
      const spot = hangSpot(rx, ry, base, this.catalogs)
      targetUuid = spot?.trussUuid ?? null
      next = updateItem(base, uuid, spot ? { x: spot.x, y: spot.y, z: spot.z, mount: 'hanging' } : { x: rx, y: ry })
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
    if (isFixture(item) && 'mount' in patch && patch.mount && patch.mount !== item.mount) {
      if (patch.mount === 'standing') p = { ...patch, z: 0 }
      else {
        const spot = hangSpot(item.x, item.y, this.doc, this.catalogs)
        if (spot) p = { ...patch, x: spot.x, y: spot.y, z: spot.z }
      }
    }
    this.commit(updateItem(this.doc, item.uuid, p))
  }

  /** Patches the selected fixture to the next free address in its universe. */
  nextFreeAddress(): void {
    const item = this.selection
    if (!item || !isFixture(item)) return
    const size = footprintOf(item, this.fixtureTypes) ?? 1
    const spot = nextFreeAddress(this.doc, this.fixtureTypes, size, { universe: item.universe, address: 1 }, [item.uuid])
    this.commit(updateItem(this.doc, item.uuid, spot))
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

  /** Turn in plan view by 90° (platforms and fixtures turn around their centre / hang point). */
  turn(): void {
    const item = this.selection
    if (item && !isTruss(item)) this.commit(updateItem(this.doc, item.uuid, { yaw: normDeg(item.yaw + 90) }))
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
      const warnings: Notice[] = []
      for (const g of projectGdtfFiles(file.text)) {
        try {
          this.fixtureTypes = { ...this.fixtureTypes, [g.file]: await readGdtf(g.bytes, g.file) }
          this.gdtf = { ...this.gdtf, [g.file]: g.bytes }
        } catch (e) {
          warnings.push({ key: 'status.gdtfFailed', params: { file: g.file, message: e instanceof Error ? e.message : String(e) } })
        }
      }
      this.geometries.setFixtureTypes(this.fixtureTypes)
      const parsed = parseProject(file.text, this.catalogs, this.fixtureTypes)
      warnings.push(...parsed.warnings)
      this.history.reset(parsed.doc)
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
    const path = await this.host.api.saveProject(serializeProject(saved, this.gdtf), saveAs ? null : this.filePath)
    if (path) {
      this.filePath = path
      if (this.history.committed === saved) this.history.markSaved()
      this.status('status.saved', { path })
    }
    this.changed()
    return path
  }

  /** Catalogue parts that use unverified data, with how often they are used. */
  unverifiedUses(): UnverifiedUse[] {
    const counts = new Map<string, number>()
    for (const item of this.doc.items) {
      if (item.type === 'fixture') continue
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
    let data: Uint8Array
    try {
      data = await buildMvr(
        this.doc,
        this.catalogs,
        (ref) => partGlb(this.geometries.get(ref), materialsFor(ref), ref.key, convention),
        this.host.version,
        (file) => this.gdtf[file]
      )
    } catch (e) {
      if (!(e instanceof MissingGdtfError)) throw e
      this.status('status.missingGdtf', { files: e.files.join(', ') })
      this.changed()
      return null
    }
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
    const bom = buildBom(this.doc, this.catalogs, this.fixtureTypes)
    const csv = bomCsv(bom, this.projectName, new Date().toISOString().slice(0, 10))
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
