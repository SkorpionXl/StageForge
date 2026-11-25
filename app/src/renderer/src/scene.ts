// Three.js view. The scene works in mm with Z up, exactly like MVR,
// so no conversion is needed anywhere except in gltf.ts.

import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { TrussProfile } from '../../shared/catalog'
import type { PlacedPart } from '../../shared/placement'
import { straightTubes, type Tube } from '../../shared/truss'

export const ALUMINIUM = new THREE.MeshStandardMaterial({ color: 0xc9cdd2, metalness: 0.5, roughness: 0.45 })
const HIGHLIGHT = new THREE.MeshStandardMaterial({ color: 0xf5b942, metalness: 0.3, roughness: 0.5 })

function tubeGeometry(t: Tube): THREE.BufferGeometry {
  const a = new THREE.Vector3(...t.start)
  const b = new THREE.Vector3(...t.end)
  const axis = b.clone().sub(a)
  const g = new THREE.CylinderGeometry(t.diameter / 2, t.diameter / 2, axis.length(), 12)
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.normalize())
  g.applyMatrix4(new THREE.Matrix4().compose(a.add(b).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1)))
  return g
}

/** One merged geometry for a straight truss, local mm / Z up, along +X. */
export function trussGeometry(profile: TrussProfile, length: number): THREE.BufferGeometry {
  const merged = mergeGeometries(straightTubes(profile, length).map(tubeGeometry))
  if (!merged) throw new Error('could not build truss geometry')
  return merged
}

export interface ViewEvents {
  select(uuid: string | null): void
  drag(uuid: string, x: number, y: number): void
  dragEnd(uuid: string): void
}

export class View {
  readonly renderer: THREE.WebGLRenderer
  readonly scene = new THREE.Scene()
  readonly camera: THREE.PerspectiveCamera
  readonly controls: OrbitControls
  private meshes = new Map<string, THREE.Mesh>()
  private raycaster = new THREE.Raycaster()
  private drag: { uuid: string; plane: THREE.Plane; offset: THREE.Vector2 } | null = null
  private downAt: { x: number; y: number } | null = null

  constructor(private container: HTMLElement, private events: ViewEvents) {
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

    // floor grid: 1 m cells over 30 m, rotated from XZ into the XY plane
    const grid = new THREE.GridHelper(30000, 30, 0x5a6470, 0x353c45)
    grid.rotation.x = Math.PI / 2
    this.scene.add(grid)
    this.scene.add(new THREE.AxesHelper(1000))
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

  upsert(p: PlacedPart, geometry: THREE.BufferGeometry, selected: boolean): void {
    let mesh = this.meshes.get(p.uuid)
    if (!mesh) {
      mesh = new THREE.Mesh(geometry, ALUMINIUM)
      mesh.userData.uuid = p.uuid
      this.meshes.set(p.uuid, mesh)
      this.scene.add(mesh)
    }
    mesh.geometry = geometry
    mesh.material = selected ? HIGHLIGHT : ALUMINIUM
    mesh.position.set(p.x, p.y, p.z)
    // same rotation as the MVR matrix: Rz(yaw) * Rx(roll)
    mesh.rotation.set((p.roll * Math.PI) / 180, 0, (p.yaw * Math.PI) / 180, 'ZYX')
  }

  remove(uuid: string): void {
    const mesh = this.meshes.get(uuid)
    if (mesh) this.scene.remove(mesh)
    this.meshes.delete(uuid)
  }

  clear(): void {
    for (const uuid of [...this.meshes.keys()]) this.remove(uuid)
  }

  get count(): number {
    return this.meshes.size
  }

  private resize(): void {
    const { clientWidth: w, clientHeight: h } = this.container
    this.renderer.setSize(w, h)
    this.camera.aspect = w / Math.max(h, 1)
    this.camera.updateProjectionMatrix()
  }

  private ray(e: PointerEvent): void {
    const r = this.renderer.domElement.getBoundingClientRect()
    const ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
    this.raycaster.setFromCamera(ndc, this.camera)
  }

  private onDown(e: PointerEvent): void {
    if (e.button !== 0) return
    this.downAt = { x: e.clientX, y: e.clientY }
    this.ray(e)
    const hit = this.raycaster.intersectObjects([...this.meshes.values()], false)[0]
    if (!hit) return
    const mesh = hit.object as THREE.Mesh
    const uuid = mesh.userData.uuid as string
    this.events.select(uuid)
    // drag on a horizontal plane at the part's height
    const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -mesh.position.z)
    const p = new THREE.Vector3()
    if (!this.raycaster.ray.intersectPlane(plane, p)) return
    this.drag = { uuid, plane, offset: new THREE.Vector2(mesh.position.x - p.x, mesh.position.y - p.y) }
    this.controls.enabled = false
    try {
      this.renderer.domElement.setPointerCapture(e.pointerId)
    } catch {
      // synthetic events (smoke test) have no real pointer
    }
  }

  private onMove(e: PointerEvent): void {
    if (!this.drag) return
    this.ray(e)
    const p = new THREE.Vector3()
    if (!this.raycaster.ray.intersectPlane(this.drag.plane, p)) return
    this.events.drag(this.drag.uuid, p.x + this.drag.offset.x, p.y + this.drag.offset.y)
  }

  private onUp(e: PointerEvent): void {
    if (this.drag) {
      const uuid = this.drag.uuid
      this.drag = null
      this.controls.enabled = true
      this.events.dragEnd(uuid)
    } else if (this.downAt && Math.hypot(e.clientX - this.downAt.x, e.clientY - this.downAt.y) < 4) {
      this.events.select(null) // plain click on empty space
    }
    this.downAt = null
  }
}
