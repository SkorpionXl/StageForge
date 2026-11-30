// The ONLY place where geometry leaves the mm / Z-up convention (CLAUDE.md rule 4).
// Spike S1 decides which variant grandMA3 expects; until then both are offered:
//   A: vertices as in the scene – millimetres, Z up (MVR convention)
//   B: glTF standard – metres, Y up:  (x, y, z) -> (x, z, -y) * 0.001

import * as THREE from 'three'
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js'

export type GlbConvention = 'A' | 'B'

export function conventionMatrix(c: GlbConvention): THREE.Matrix4 {
  if (c === 'A') return new THREE.Matrix4()
  const rotate = new THREE.Matrix4().makeRotationX(-Math.PI / 2)
  const scale = new THREE.Matrix4().makeScale(0.001, 0.001, 0.001)
  return scale.multiply(rotate)
}

/** Binary glTF of one shape with the vertices baked into the chosen convention. */
export async function partGlb(
  geometry: THREE.BufferGeometry,
  material: THREE.Material | THREE.Material[],
  name: string,
  c: GlbConvention
): Promise<Uint8Array> {
  const g = geometry.clone()
  g.applyMatrix4(conventionMatrix(c))
  const mesh = new THREE.Mesh(g, material)
  mesh.name = name
  const result = await new GLTFExporter().parseAsync(mesh, { binary: true })
  g.dispose()
  if (!(result instanceof ArrayBuffer)) throw new Error('GLTFExporter did not return binary data')
  return new Uint8Array(result)
}
