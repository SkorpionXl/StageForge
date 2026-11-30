// Three.js view. The scene works in mm with Z up, exactly like MVR,
// so no conversion happens here (only gltf.ts converts, for export).

import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import type { Vec3 } from '../../core/math'
import { geometryRef } from '../../core/geometryRef'
import { placementOf, type SceneDoc } from '../../core/model'
import { HIGHLIGHT, materialsFor, type GeometryCache } from './meshes'

export interface ViewEvents {
  pick(uuid: string | null): void
  dragStart(uuid: string): void
  drag(uuid: string, x: number, y: number): void
  dragEnd(): void
}

const MARKER = new THREE.MeshBasicMaterial({ color: 0x4fc3f7 })
const MARKER_GEOMETRY = new THREE.SphereGeometry(45, 16, 12)

export class View {
  readonly renderer: THREE.WebGLRenderer
  readonly camera: THREE.PerspectiveCamera
  readonly controls: OrbitControls
  private readonly scene = new THREE.Scene()
  private readonly meshes = new Map<string, THREE.Mesh>()
  private readonly markers = new THREE.Group()
  private readonly raycaster = new THREE.Raycaster()
  private drag: { uuid: string; plane: THREE.Plane; offset: THREE.Vector2 } | null = null
  private downAt: { x: number; y: number } | null = null

  constructor(
    private readonly container: HTMLElement,
    private readonly geometries: GeometryCache,
    private readonly events: ViewEvents
  ) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
    this.renderer.setPixelRatio(window.devicePixelRatio)
    container.appendChild(this.renderer.domElement)

    this.scene.background = new THREE.Color(0x15181c)
    this.camera = new THREE.PerspectiveCamera(45, 1, 10, 500000)
    this.camera.up.set(0, 0, 1)
    this.camera.position.set(7000, -9000, 6000)
    this.controls = new OrbitControls(this.camera, this.renderer.domElement)
    this.controls.target.set(1000, 0, 0)
    this.controls.update()

    // floor grid: 1 m cells over 40 m, rotated from XZ into the XY plane
    const grid = new THREE.GridHelper(40000, 40, 0x5a6470, 0x353c45)
    grid.rotation.x = Math.PI / 2
    this.scene.add(grid, new THREE.AxesHelper(1000), this.markers)
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x404040, 1.6))
    const sun = new THREE.DirectionalLight(0xffffff, 1.4)
    sun.position.set(5000, -8000, 12000)
    this.scene.add(sun)

    // capture phase on the container: runs before OrbitControls sees the event
    container.addEventListener('pointerdown', (e) => this.onDown(e), { capture: true })
    container.addEventListener('pointermove', (e) => this.onMove(e))
    container.addEventListener('pointerup', (e) => this.onUp(e))
    new ResizeObserver(() => this.resize()).observe(container)
    this.resize()
    this.renderer.setAnimationLoop(() => this.renderer.render(this.scene, this.camera))
  }

  /** Brings the 3D scene in line with the document. */
  sync(doc: SceneDoc, selected: string | null, freeEnds: Vec3[]): void {
    const alive = new Set<string>()
    for (const item of doc.items) {
      const ref = geometryRef(item, this.geometries.catalogs)
      if (!ref) continue
      alive.add(item.uuid)
      const geometry = this.geometries.get(ref)
      const material = item.uuid === selected ? HIGHLIGHT : materialsFor(ref)
      let mesh = this.meshes.get(item.uuid)
      if (!mesh) {
        mesh = new THREE.Mesh(geometry, material)
        mesh.userData.uuid = item.uuid
        this.meshes.set(item.uuid, mesh)
        this.scene.add(mesh)
      }
      mesh.geometry = geometry
      mesh.material = material
      const p = placementOf(item)
      mesh.position.set(p.x, p.y, p.z)
      // same rotation as the MVR matrix: Rz(yaw) · Ry(pitch) · Rx(roll)
      const r = Math.PI / 180
      mesh.rotation.set(p.roll * r, p.pitch * r, p.yaw * r, 'ZYX')
    }
    for (const [uuid, mesh] of this.meshes) {
      if (!alive.has(uuid)) {
        this.scene.remove(mesh)
        this.meshes.delete(uuid)
      }
    }
    this.markers.clear()
    for (const p of freeEnds) {
      const m = new THREE.Mesh(MARKER_GEOMETRY, MARKER)
      m.position.set(...p)
      this.markers.add(m)
    }
  }

  get meshCount(): number {
    return this.meshes.size
  }

  get markerCount(): number {
    return this.markers.children.length
  }

  /** Moves the camera so that everything is visible. */
  fit(): void {
    const box = new THREE.Box3()
    for (const m of this.meshes.values()) box.expandByObject(m)
    if (box.isEmpty()) box.set(new THREE.Vector3(-2000, -2000, 0), new THREE.Vector3(2000, 2000, 1000))
    const center = box.getCenter(new THREE.Vector3())
    const size = Math.max(box.getSize(new THREE.Vector3()).length(), 3000)
    this.controls.target.copy(center)
    this.camera.position.copy(center).add(new THREE.Vector3(0.6, -0.8, 0.55).multiplyScalar(size))
    this.controls.update()
  }

  /** Screen position (client pixels) of a world point – used by the smoke test. */
  toScreen(p: Vec3): { clientX: number; clientY: number } {
    const v = new THREE.Vector3(...p).project(this.camera)
    const r = this.renderer.domElement.getBoundingClientRect()
    return { clientX: r.left + ((v.x + 1) / 2) * r.width, clientY: r.top + ((1 - v.y) / 2) * r.height }
  }

  private resize(): void {
    const { clientWidth: w, clientHeight: h } = this.container
    this.renderer.setSize(w, h)
    this.camera.aspect = w / Math.max(h, 1)
    this.camera.updateProjectionMatrix()
  }

  private setRay(e: PointerEvent): void {
    const r = this.renderer.domElement.getBoundingClientRect()
    const ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
    this.raycaster.setFromCamera(ndc, this.camera)
  }

  private onDown(e: PointerEvent): void {
    if (e.button !== 0) return
    this.downAt = { x: e.clientX, y: e.clientY }
    this.setRay(e)
    const hit = this.raycaster.intersectObjects([...this.meshes.values()], false)[0]
    if (!hit) return
    const mesh = hit.object
    const uuid = String(mesh.userData.uuid)
    this.events.pick(uuid)
    // drag on a horizontal plane through the grabbed point: that point stays under the cursor
    const p = hit.point
    const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -p.z)
    this.drag = { uuid, plane, offset: new THREE.Vector2(mesh.position.x - p.x, mesh.position.y - p.y) }
    this.controls.enabled = false
    try {
      this.renderer.domElement.setPointerCapture(e.pointerId)
    } catch {
      // synthetic events (smoke test) have no real pointer to capture
    }
    this.events.dragStart(uuid)
  }

  private onMove(e: PointerEvent): void {
    if (!this.drag) return
    this.setRay(e)
    const p = new THREE.Vector3()
    if (!this.raycaster.ray.intersectPlane(this.drag.plane, p)) return
    this.events.drag(this.drag.uuid, p.x + this.drag.offset.x, p.y + this.drag.offset.y)
  }

  private onUp(e: PointerEvent): void {
    if (this.drag) {
      this.drag = null
      this.controls.enabled = true
      this.events.dragEnd()
    } else if (this.downAt && Math.hypot(e.clientX - this.downAt.x, e.clientY - this.downAt.y) < 4) {
      this.events.pick(null) // plain click on empty space
    }
    this.downAt = null
  }
}
