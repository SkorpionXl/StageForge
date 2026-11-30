// Three.js geometry for catalogue parts, built from the plain data in core/truss.ts and
// core/platform.ts. Local coordinates in mm, Z up – the same geometry is shown and exported.

import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Catalogs } from '../../core/catalog'
import type { GeometryRef } from '../../core/geometryRef'
import { resolveTruss } from '../../core/model'
import { platformBoxes, resolvePlatform, type Box } from '../../core/platform'
import { straightTubes, type Tube } from '../../core/truss'

export const ALUMINIUM = new THREE.MeshStandardMaterial({ color: 0xc9cdd2, metalness: 0.5, roughness: 0.45 })
export const HIGHLIGHT = new THREE.MeshStandardMaterial({ color: 0xf5b942, metalness: 0.3, roughness: 0.5 })
const DECK = new THREE.MeshStandardMaterial({ color: 0x3d3833, metalness: 0.05, roughness: 0.85 })
const FRAME = new THREE.MeshStandardMaterial({ color: 0x8e949b, metalness: 0.45, roughness: 0.5 })

/** Material slots of platform meshes; the geometry groups point into this list. */
const PLATFORM_MATERIALS: THREE.Material[] = [DECK, FRAME, ALUMINIUM]
const SLOT: Record<Box['role'], number> = { deck: 0, frame: 1, leg: 2 }

export function materialsFor(ref: GeometryRef): THREE.Material | THREE.Material[] {
  return ref.kind === 'platform' ? PLATFORM_MATERIALS : ALUMINIUM
}

function tubeGeometry(t: Tube): THREE.BufferGeometry {
  const a = new THREE.Vector3(...t.start)
  const b = new THREE.Vector3(...t.end)
  const axis = b.clone().sub(a)
  const g = new THREE.CylinderGeometry(t.diameter / 2, t.diameter / 2, axis.length(), 12)
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.normalize())
  g.applyMatrix4(new THREE.Matrix4().compose(a.add(b).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1)))
  return g
}

function boxGeometry(b: Box): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2])
  g.translate((b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2, (b.min[2] + b.max[2]) / 2)
  return g
}

/** One merged geometry per shape (see core/geometryRef.ts), built on first use. */
export class GeometryCache {
  private cache = new Map<string, THREE.BufferGeometry>()

  constructor(readonly catalogs: Catalogs) {}

  get(ref: GeometryRef): THREE.BufferGeometry {
    const hit = this.cache.get(ref.key)
    if (hit) return hit
    const built = ref.kind === 'truss' ? this.truss(ref.catalogId) : this.platform(ref)
    this.cache.set(ref.key, built)
    return built
  }

  private truss(catalogId: string): THREE.BufferGeometry {
    const r = resolveTruss({ catalogId }, this.catalogs)
    if (!r) throw new Error(`unknown part ${catalogId}`)
    const merged = mergeGeometries(straightTubes(r.catalog.profile, r.length).map(tubeGeometry))
    if (!merged) throw new Error(`could not build geometry for ${catalogId}`)
    return merged
  }

  private platform(ref: Extract<GeometryRef, { kind: 'platform' }>): THREE.BufferGeometry {
    const r = resolvePlatform(ref, this.catalogs)
    if (!r) throw new Error(`unknown platform ${ref.catalogId}`)
    const boxes = platformBoxes(r.spec, ref.width, ref.depth, ref.height)
    // one group per box, then each group gets the material slot of its role
    const merged = mergeGeometries(boxes.map(boxGeometry), true)
    if (!merged) throw new Error(`could not build geometry for ${ref.key}`)
    merged.groups.forEach((g, i) => {
      g.materialIndex = SLOT[boxes[i].role]
    })
    return merged
  }
}
