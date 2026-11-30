// MVR 1.6 export (DIN SPEC 15801): trusses and stage platforms.
// - every truss is a <Truss> in the layer "Truss", every platform a <SceneObject> in the layer "Stage"
// - each shape (see geometryRef.ts) is stored once as <Symdef> + .glb, items refer to it via <Symbol>
// - UUIDs of items stay fixed (from the project); UUIDs of layers, symdefs, symbols and positions
//   are derived from names, so a re-export into the console hits the same objects
// The .glb files come from outside (renderer, Three.js) – see gltf.ts for the axis convention.

import JSZip from 'jszip'
import type { Catalogs } from './catalog'
import { geometryRef, type GeometryRef } from './geometryRef'
import { clean, orientation, type Vec3 } from './math'
import { displayName, placementOf, type Item, type Pose, type SceneDoc } from './model'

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
export function matrixText(pose: Pose): string {
  const [u, v, w] = orientation(pose.yaw, pose.pitch, pose.roll)
  return vec(u) + vec(v) + vec(w) + vec([pose.x, pose.y, pose.z])
}

export const glbFileName = (ref: GeometryRef): string => `${ref.key}.glb`

export interface MvrScene {
  xml: string
  /** shapes that need a .glb in the archive */
  geometries: GeometryRef[]
}

function objectNode(tag: 'Truss' | 'SceneObject', item: Item, ref: GeometryRef): string {
  const position = item.type === 'truss' ? item.position.trim() : ''
  return [
    `          <${tag} name="${esc(displayName(item))}" uuid="${item.uuid.toUpperCase()}">`,
    `            <Matrix>${matrixText(placementOf(item))}</Matrix>`,
    ...(position ? [`            <Position>${stableUuid('position', position)}</Position>`] : []),
    `            <Geometries>`,
    `              <Symbol uuid="${stableUuid('symbol', item.uuid)}" symdef="${stableUuid('symdef', ref.key)}"/>`,
    `            </Geometries>`,
    `            <FixtureID>0</FixtureID>`,
    `            <FixtureIDNumeric>0</FixtureIDNumeric>`,
    `          </${tag}>`
  ].join('\n')
}

function layer(name: string, nodes: string[]): string[] {
  if (!nodes.length) return []
  return [
    `      <Layer name="${esc(name)}" uuid="${stableUuid('layer', name)}">`,
    `        <ChildList>`,
    ...nodes,
    `        </ChildList>`,
    `      </Layer>`
  ]
}

export function sceneXml(doc: SceneDoc, catalogs: Catalogs, providerVersion: string): MvrScene {
  const placed = doc.items.flatMap((item) => {
    const ref = geometryRef(item, catalogs)
    return ref ? [{ item, ref }] : []
  })
  const byKey = new Map(placed.map((p) => [p.ref.key, p.ref]))
  const geometries = [...byKey.values()].sort((a, b) => a.key.localeCompare(b.key))
  const positions = [
    ...new Set(placed.map(({ item }) => (item.type === 'truss' ? item.position.trim() : '')).filter(Boolean))
  ].sort()

  const aux = [
    ...geometries.map(
      (g) => `      <Symdef name="${esc(g.key)}" uuid="${stableUuid('symdef', g.key)}">
        <ChildList>
          <Geometry3D fileName="${esc(glbFileName(g))}"/>
        </ChildList>
      </Symdef>`
    ),
    ...positions.map((name) => `      <Position name="${esc(name)}" uuid="${stableUuid('position', name)}"/>`)
  ]
  const trusses = placed.filter((p) => p.item.type === 'truss').map((p) => objectNode('Truss', p.item, p.ref))
  const platforms = placed.filter((p) => p.item.type === 'platform').map((p) => objectNode('SceneObject', p.item, p.ref))

  const xml = `<?xml version="1.0" encoding="UTF-8" standalone="no" ?>
<GeneralSceneDescription verMajor="1" verMinor="6" provider="${MVR_PROVIDER}" providerVersion="${esc(providerVersion)}">
  <Scene>
    <AUXData>
${aux.join('\n')}
    </AUXData>
    <Layers>
${[...layer('Truss', trusses), ...layer('Stage', platforms)].join('\n')}
    </Layers>
  </Scene>
</GeneralSceneDescription>
`
  return { xml, geometries }
}

/** Builds the .mvr archive. `glbFor` must return the binary glTF of one shape. */
export async function buildMvr(
  doc: SceneDoc,
  catalogs: Catalogs,
  glbFor: (ref: GeometryRef) => Promise<Uint8Array>,
  providerVersion: string
): Promise<Uint8Array> {
  const { xml, geometries } = sceneXml(doc, catalogs, providerVersion)
  const zip = new JSZip()
  zip.file('GeneralSceneDescription.xml', xml)
  for (const g of geometries) zip.file(glbFileName(g), await glbFor(g))
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' })
}
