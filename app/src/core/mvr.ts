// MVR 1.6 export (DIN SPEC 15801), trusses only for now.
// - every truss is a <Truss> with its placement matrix
// - the same catalogue part is stored once as <Symdef> + one .glb, trusses refer to it via <Symbol>
// - UUIDs of items stay fixed (from the project); UUIDs of layers, symdefs, symbols and positions
//   are derived from names, so a re-export into the console hits the same objects
// The .glb files come from outside (renderer, Three.js) – see gltf.ts for the axis convention.

import JSZip from 'jszip'
import type { Catalogs } from './catalog'
import { clean, orientation, type Vec3 } from './math'
import { displayName, resolveTruss, type SceneDoc, type TrussItem } from './model'

export const MVR_PROVIDER = 'StageForge'

/** Name-based UUID (RFC 9562 version 8, FNV-1a hash). Same input = same UUID. */
export function stableUuid(kind: string, name: string): string {
  const bytes = new TextEncoder().encode(`${kind}\u0000${name}`)
  const hash = (offset: bigint): string => {
    let h = offset
    for (const b of bytes) h = BigInt.asUintN(64, (h ^ BigInt(b)) * 0x100000001b3n)
    return h.toString(16).padStart(16, '0')
  }
  const hex = (hash(0xcbf29ce484222325n) + hash(0x84222325cbf29ce4n)).split('')
  hex[12] = '8' // version 8 = custom
  hex[16] = ((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16) // RFC variant
  const s = hex.join('')
  return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20)}`.toUpperCase()
}

const esc = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const vec = (v: Vec3): string => `{${v.map((n) => String(clean(n))).join(',')}}`

/** MVR matrix: rows u, v, w (local axes in world) and o (origin, mm). */
export function matrixText(item: TrussItem): string {
  const [u, v, w] = orientation(item.yaw, item.pitch, item.roll)
  return vec(u) + vec(v) + vec(w) + vec([item.x, item.y, item.z])
}

export const glbFileName = (catalogId: string): string => `${catalogId}.glb`

export interface MvrScene {
  xml: string
  /** catalogue ids that need a .glb in the archive */
  geometries: string[]
}

export function sceneXml(doc: SceneDoc, catalogs: Catalogs, providerVersion: string): MvrScene {
  const trusses = doc.items.filter((i) => resolveTruss(i, catalogs))
  const geometries = [...new Set(trusses.map((i) => i.catalogId))].sort()
  const positions = [...new Set(trusses.map((i) => i.position.trim()).filter(Boolean))].sort()

  const symdefs = geometries.map(
    (id) => `      <Symdef name="${esc(id)}" uuid="${stableUuid('symdef', id)}">
        <ChildList>
          <Geometry3D fileName="${esc(glbFileName(id))}"/>
        </ChildList>
      </Symdef>`
  )
  const positionNodes = positions.map(
    (name) => `      <Position name="${esc(name)}" uuid="${stableUuid('position', name)}"/>`
  )
  const trussNodes = trusses.map((i) => {
    const position = i.position.trim()
    return [
      `          <Truss name="${esc(displayName(i))}" uuid="${i.uuid.toUpperCase()}">`,
      `            <Matrix>${matrixText(i)}</Matrix>`,
      ...(position ? [`            <Position>${stableUuid('position', position)}</Position>`] : []),
      `            <Geometries>`,
      `              <Symbol uuid="${stableUuid('symbol', i.uuid)}" symdef="${stableUuid('symdef', i.catalogId)}"/>`,
      `            </Geometries>`,
      `            <FixtureID>0</FixtureID>`,
      `            <FixtureIDNumeric>0</FixtureIDNumeric>`,
      `          </Truss>`
    ].join('\n')
  })

  const xml = `<?xml version="1.0" encoding="UTF-8" standalone="no" ?>
<GeneralSceneDescription verMajor="1" verMinor="6" provider="${MVR_PROVIDER}" providerVersion="${esc(providerVersion)}">
  <Scene>
    <AUXData>
${[...symdefs, ...positionNodes].join('\n')}
    </AUXData>
    <Layers>
      <Layer name="Truss" uuid="${stableUuid('layer', 'Truss')}">
        <ChildList>
${trussNodes.join('\n')}
        </ChildList>
      </Layer>
    </Layers>
  </Scene>
</GeneralSceneDescription>
`
  return { xml, geometries }
}

/** Builds the .mvr archive. `glbFor` must return the binary glTF of one catalogue part. */
export async function buildMvr(
  doc: SceneDoc,
  catalogs: Catalogs,
  glbFor: (catalogId: string) => Promise<Uint8Array>,
  providerVersion: string
): Promise<Uint8Array> {
  const { xml, geometries } = sceneXml(doc, catalogs, providerVersion)
  const zip = new JSZip()
  zip.file('GeneralSceneDescription.xml', xml)
  for (const id of geometries) zip.file(glbFileName(id), await glbFor(id))
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' })
}
