// Three.js geometry for catalogue parts, built from the tube lists in core/truss.ts.
// Local coordinates in mm, Z up – the same geometry is shown and exported.

import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Catalogs } from '../../core/catalog'
import { resolveTruss } from '../../core/model'
import { straightTubes, type Tube } from '../../core/truss'

export const ALUMINIUM = new THREE.MeshStandardMaterial({ color: 0xc9cdd2, metalness: 0.5, roughness: 0.45 })
export const HIGHLIGHT = new THREE.MeshStandardMaterial({ color: 0xf5b942, metalness: 0.3, roughness: 0.5 })

function tubeGeometry(t: Tube): THREE.BufferGeometry {
  const a = new THREE.Vector3(...t.start)
  const b = new THREE.Vector3(...t.end)
  const axis = b.clone().sub(a)
  const g = new THREE.CylinderGeometry(t.diameter / 2, t.diameter / 2, axis.length(), 12)
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.normalize())
  g.applyMatrix4(new THREE.Matrix4().compose(a.add(b).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1)))
  return g
}

/** One merged geometry per catalogue part, built on first use. */
export class GeometryCache {
  private cache = new Map<string, THREE.BufferGeometry>()

  constructor(private readonly catalogs: Catalogs) {}

  get(catalogId: string): THREE.BufferGeometry {
    const hit = this.cache.get(catalogId)
    if (hit) return hit
    const r = resolveTruss({ catalogId }, this.catalogs)
    if (!r) throw new Error(`unknown part ${catalogId}`)
    const merged = mergeGeometries(straightTubes(r.catalog.profile, r.length).map(tubeGeometry))
    if (!merged) throw new Error(`could not build geometry for ${catalogId}`)
    this.cache.set(catalogId, merged)
    return merged
  }
}
