// MVR 1.6 export (DIN SPEC 15801): trusses, stage platforms and fixtures.
// - trusses → <Truss> in the layer "Truss", platforms → <SceneObject> in the layer "Stage",
//   fixtures → <Fixture> in the layer named on the fixture
// - each truss/platform shape (see geometryRef.ts) is stored once as <Symdef> + .glb;
//   fixtures carry no geometry, the console takes it from the GDTF file in the archive
// - UUIDs of items stay fixed (from the project); UUIDs of layers, symdefs, symbols and
//   positions are derived from names, so a re-export into the console hits the same objects
// The .glb files come from outside (renderer, Three.js) – see gltf.ts for the axis convention.

import JSZip from 'jszip'
import type { Catalogs } from './catalog'
import { geometryRef, type GeometryRef } from './geometryRef'
import { clean, orientation, type Vec3 } from './math'
import { displayName, placementOf, type FixtureItem, type Item, type Pose, type SceneDoc } from './model'
import { UNIVERSE_SIZE } from './patch'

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

/** Absolute DMX address as MVR writes it: (universe − 1) · 512 + address. */
export const absoluteAddress = (universe: number, address: number): number => (universe - 1) * UNIVERSE_SIZE + address

export interface MvrScene {
  xml: string
  /** truss and platform shapes that need a .glb in the archive */
  geometries: GeometryRef[]
  /** GDTF files (fixture type keys) that must be in the archive */
  gdtf: string[]
}

const positionOf = (item: Item): string => (item.type === 'platform' ? '' : item.position.trim())

function objectNode(tag: 'Truss' | 'SceneObject', item: Item, ref: GeometryRef): string {
  const position = positionOf(item)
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

function fixtureNode(f: FixtureItem): string {
  const position = positionOf(f)
  return [
    `          <Fixture name="${esc(displayName(f))}" uuid="${f.uuid.toUpperCase()}">`,
    `            <Matrix>${matrixText(placementOf(f))}</Matrix>`,
    `            <GDTFSpec>${esc(f.fixtureType)}</GDTFSpec>`,
    `            <GDTFMode>${esc(f.mode)}</GDTFMode>`,
    ...(position ? [`            <Position>${stableUuid('position', position)}</Position>`] : []),
    `            <FixtureID>${f.fixtureId}</FixtureID>`,
    `            <FixtureIDNumeric>${f.fixtureId}</FixtureIDNumeric>`,
    `            <UnitNumber>0</UnitNumber>`,
    ...(f.address === null
      ? []
      : [
          `            <Addresses>`,
          `              <Address break="0">${absoluteAddress(f.universe, f.address)}</Address>`,
          `            </Addresses>`
        ]),
    `          </Fixture>`
  ].join('\n')
}

function layerNodes(layers: Map<string, string[]>): string[] {
  return [...layers].flatMap(([name, nodes]) => [
    `      <Layer name="${esc(name)}" uuid="${stableUuid('layer', name)}">`,
    `        <ChildList>`,
    ...nodes,
    `        </ChildList>`,
    `      </Layer>`
  ])
}

export function sceneXml(doc: SceneDoc, catalogs: Catalogs, providerVersion: string): MvrScene {
  const layers = new Map<string, string[]>()
  const add = (layer: string, node: string): void => {
    layers.set(layer, [...(layers.get(layer) ?? []), node])
  }
  const shapes = new Map<string, GeometryRef>()
  const gdtf = new Set<string>()
  const positions = new Set<string>()

  for (const item of doc.items) {
    const ref = geometryRef(item, catalogs)
    if (!ref) continue
    if (positionOf(item)) positions.add(positionOf(item))
    if (item.type === 'fixture') {
      gdtf.add(item.fixtureType)
      add(item.layer.trim() || 'Lighting', fixtureNode(item))
    } else {
      shapes.set(ref.key, ref)
      add(item.type === 'truss' ? 'Truss' : 'Stage', objectNode(item.type === 'truss' ? 'Truss' : 'SceneObject', item, ref))
    }
  }
  const geometries = [...shapes.values()].sort((a, b) => a.key.localeCompare(b.key))
  const aux = [
    ...geometries.map(
      (g) => `      <Symdef name="${esc(g.key)}" uuid="${stableUuid('symdef', g.key)}">
        <ChildList>
          <Geometry3D fileName="${esc(glbFileName(g))}"/>
        </ChildList>
      </Symdef>`
    ),
    ...[...positions].sort().map((name) => `      <Position name="${esc(name)}" uuid="${stableUuid('position', name)}"/>`)
  ]

  const xml = `<?xml version="1.0" encoding="UTF-8" standalone="no" ?>
<GeneralSceneDescription verMajor="1" verMinor="6" provider="${MVR_PROVIDER}" providerVersion="${esc(providerVersion)}">
  <Scene>
    <AUXData>
${aux.join('\n')}
    </AUXData>
    <Layers>
${layerNodes(layers).join('\n')}
    </Layers>
  </Scene>
</GeneralSceneDescription>
`
  return { xml, geometries, gdtf: [...gdtf].sort() }
}

/** A GDTF file needed for the export is not available. */
export class MissingGdtfError extends Error {
  constructor(readonly files: string[]) {
    super(`missing GDTF: ${files.join(', ')}`)
    this.name = 'MissingGdtfError'
  }
}

/**
 * Builds the .mvr archive. `glbFor` returns the binary glTF of one shape,
 * `gdtfFor` the content of a GDTF file (or undefined if it is not loaded).
 */
export async function buildMvr(
  doc: SceneDoc,
  catalogs: Catalogs,
  glbFor: (ref: GeometryRef) => Promise<Uint8Array>,
  providerVersion: string,
  gdtfFor: (file: string) => Uint8Array | undefined = () => undefined
): Promise<Uint8Array> {
  const { xml, geometries, gdtf } = sceneXml(doc, catalogs, providerVersion)
  const missing = gdtf.filter((f) => !gdtfFor(f))
  if (missing.length) throw new MissingGdtfError(missing)
  const zip = new JSZip()
  zip.file('GeneralSceneDescription.xml', xml)
  for (const g of geometries) zip.file(glbFileName(g), await glbFor(g))
  for (const f of gdtf) {
    const bytes = gdtfFor(f)
    if (bytes) zip.file(f, bytes)
  }
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' })
}
