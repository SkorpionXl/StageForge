import JSZip from 'jszip'
import type * as THREE from 'three'
import { sceneXml, type SymdefInfo } from '../../shared/mvr'
import type { PlacedPart } from '../../shared/placement'
import { partGlb, type GlbConvention } from './gltf'

// Fixed so that a re-export hits the same layer in the console.
const LAYER_UUID = '6F0C3C1E-6B1A-4E4B-9C55-5A3C1D2E7B10'

export async function buildMvr(
  parts: PlacedPart[],
  geometryFor: (catalogId: string) => THREE.BufferGeometry,
  convention: GlbConvention
): Promise<Uint8Array> {
  if (parts.length === 0) throw new Error('nothing to export')
  const symdefs = new Map<string, SymdefInfo>()
  for (const id of new Set(parts.map((p) => p.catalogId))) {
    symdefs.set(id, { uuid: crypto.randomUUID(), name: id, file: `${id}.glb` })
  }
  const zip = new JSZip()
  zip.file('GeneralSceneDescription.xml', sceneXml(parts, symdefs, LAYER_UUID))
  for (const [id, s] of symdefs) zip.file(s.file, await partGlb(geometryFor(id), id, convention))
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' })
}
