// Reads what StageForge needs from a GDTF file (DIN SPEC 15800, GDTF 1.2):
// name, manufacturer, weight, DMX modes with their channel count, and a placeholder box.
//
// GDTF facts used here (checked against the spec, not assumed):
// - a .gdtf file is a ZIP with description.xml
// - devices are drawn HANGING: origin = centre of the base plate, Z up, the body hangs below (−Z)
// - Matrix = 4 rows of 4 floats, translation in the 4th column, metres
// - DMX channel "Offset" = relative addresses ("1,2" for 16 bit, "None" = no address);
//   channels of a geometry that is instanced by GeometryReference get the reference's
//   <Break DMXOffset> added (absolute = offset + DMXOffset − 1)
// - DMXAddress may also be written as "Universe.Address"

import JSZip from 'jszip'
import type { Vec3 } from './math'
import { at, child, childrenOf, parseXml, type XmlNode } from './xml'

export interface Bounds {
  min: Vec3
  max: Vec3
}

export interface GdtfMode {
  name: string
  /** highest relative DMX address per GDTF DMX break (break 1 is the one that gets patched) */
  footprints: Record<number, number>
  /** channels of break 1 (or of the first break if there is no break 1) */
  footprint: number
  /** placeholder box in mm, hanging: top at z = 0 (the hang point), body below */
  bounds: Bounds
  /** true if the GDTF had no usable models and the box is a schematic default */
  schematic: boolean
}

export interface FixtureType {
  /** file name of the GDTF, used as key and as file name inside the MVR */
  key: string
  fixtureTypeId: string
  manufacturer: string
  name: string
  longName: string
  shortName: string
  /** kg from PhysicalDescriptions/Properties/Weight, null if missing */
  weightKg: number | null
  modes: GdtfMode[]
}

/** Fixture types by key (GDTF file name). */
export type FixtureTypes = Record<string, FixtureType>

export class GdtfError extends Error {
  constructor(
    readonly fileName: string,
    message: string
  ) {
    super(`${fileName}: ${message}`)
    this.name = 'GdtfError'
  }
}

/** Default placeholder (mm) when a GDTF has no models. Schematic, visual only. */
const SCHEMATIC_BOUNDS: Bounds = { min: [-150, -150, -300], max: [150, 150, 0] }

const num = (v: string | undefined, fallback = 0): number => {
  const n = Number(v)
  return v !== undefined && v !== '' && Number.isFinite(n) ? n : fallback
}

/** DMXAddress: integer or "Universe.Address". */
export function parseDmxAddress(v: string | undefined, fallback = 1): number {
  if (!v) return fallback
  const m = /^(\d+)\.(\d+)$/.exec(v.trim())
  if (m) return (Number(m[1]) - 1) * 512 + Number(m[2])
  return num(v, fallback)
}

type Mat4 = number[] // 16 values, row-major

const IDENTITY4: Mat4 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]

/** "{a,b,c,d}{e,f,g,h}{i,j,k,l}{m,n,o,p}" → row-major 4x4; identity if unreadable. */
export function parseMatrix(text: string | undefined): Mat4 {
  if (!text) return IDENTITY4
  const rows = [...text.matchAll(/\{([^}]*)\}/g)].map((m) => m[1].split(',').map(Number))
  if (rows.length === 4 && rows.every((r) => r.length === 4 && r.every(Number.isFinite))) return rows.flat()
  // 3x3 rotation + offset row (MVR style) – tolerated for old files
  if (rows.length === 4 && rows.every((r) => r.length === 3 && r.every(Number.isFinite))) {
    const [u, v, w, o] = rows
    return [u[0], v[0], w[0], o[0], u[1], v[1], w[1], o[1], u[2], v[2], w[2], o[2], 0, 0, 0, 1]
  }
  return IDENTITY4
}

function mul4(a: Mat4, b: Mat4): Mat4 {
  const out = new Array<number>(16).fill(0)
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      let s = 0
      for (let k = 0; k < 4; k++) s += a[r * 4 + k] * b[k * 4 + c]
      out[r * 4 + c] = s
    }
  }
  return out
}

function transform(m: Mat4, p: Vec3): Vec3 {
  return [
    m[0] * p[0] + m[1] * p[1] + m[2] * p[2] + m[3],
    m[4] * p[0] + m[5] * p[1] + m[6] * p[2] + m[7],
    m[8] * p[0] + m[9] * p[1] + m[10] * p[2] + m[11]
  ]
}

interface Context {
  top: Map<string, XmlNode>
  models: Map<string, Vec3>
  /** geometry name → name of the top-level geometry that contains it */
  owner: Map<string, string>
}

function collectNames(node: XmlNode, into: string[]): string[] {
  if (node.attrs.Name) into.push(node.attrs.Name)
  for (const c of node.children) collectNames(c, into)
  return into
}

/** Placeholder box of the geometry tree under `root` (model boxes centred on their geometry). */
function treeBounds(root: XmlNode | undefined, ctx: Context): { bounds: Bounds; schematic: boolean } {
  const lo: [number, number, number] = [Infinity, Infinity, Infinity]
  const hi: [number, number, number] = [-Infinity, -Infinity, -Infinity]
  const visit = (node: XmlNode, parent: Mat4, depth: number): void => {
    if (depth > 12) return
    const world = mul4(parent, parseMatrix(node.attrs.Position))
    let modelName: string | undefined = node.attrs.Model
    if (node.tag === 'GeometryReference') {
      const ref = ctx.top.get(node.attrs.Geometry ?? '')
      modelName = modelName || ref?.attrs.Model
      for (const c of ref?.children ?? []) if (c.attrs.Name) visit(c, world, depth + 1)
    }
    const size = modelName ? ctx.models.get(modelName) : undefined
    if (size) {
      for (const sx of [-0.5, 0.5]) {
        for (const sy of [-0.5, 0.5]) {
          for (const sz of [-0.5, 0.5]) {
            const p = transform(world, [sx * size[0], sy * size[1], sz * size[2]])
            for (let i = 0; i < 3; i++) {
              lo[i] = Math.min(lo[i], p[i])
              hi[i] = Math.max(hi[i], p[i])
            }
          }
        }
      }
    }
    for (const c of node.children) if (c.attrs.Name) visit(c, world, depth + 1)
  }
  if (root) visit(root, IDENTITY4, 0)
  if (!lo.every(Number.isFinite) || hi[2] - lo[2] <= 0) return { bounds: SCHEMATIC_BOUNDS, schematic: true }
  // metres → mm; the device hangs from its base plate, so nothing is above the hang point
  const mm = (v: number): number => Math.round(v * 10000) / 10
  const shift = hi[2]
  return {
    bounds: { min: [mm(lo[0]), mm(lo[1]), mm(lo[2] - shift)], max: [mm(hi[0]), mm(hi[1]), 0] },
    schematic: false
  }
}

function readMode(m: XmlNode, ctx: Context): GdtfMode {
  const rootName = m.attrs.Geometry ?? ''
  const root = ctx.top.get(rootName)
  const refsByTarget = new Map<string, XmlNode[]>()
  const walk = (n: XmlNode): void => {
    if (n.tag === 'GeometryReference') {
      const target = n.attrs.Geometry ?? ''
      refsByTarget.set(target, [...(refsByTarget.get(target) ?? []), n])
    }
    for (const c of n.children) walk(c)
  }
  if (root) walk(root)

  const footprints: Record<number, number> = {}
  const raise = (brk: number, value: number): void => {
    footprints[brk] = Math.max(footprints[brk] ?? 0, value)
  }
  for (const ch of childrenOf(child(m, 'DMXChannels'), 'DMXChannel')) {
    const offsetText = ch.attrs.Offset ?? 'None'
    if (offsetText === 'None' || offsetText === '') continue
    const offsets = offsetText.split(',').map(Number).filter(Number.isFinite)
    if (!offsets.length) continue
    const highest = Math.max(...offsets)
    const breakText = ch.attrs.DMXBreak ?? '1'
    const target = ctx.owner.get(ch.attrs.Geometry ?? '') ?? ch.attrs.Geometry ?? ''
    const instances = target !== rootName ? (refsByTarget.get(target) ?? []) : []
    if (!instances.length) {
      raise(breakText === 'Overwrite' ? 1 : num(breakText, 1), highest)
      continue
    }
    for (const ref of instances) {
      for (const b of childrenOf(ref, 'Break')) {
        const brk = num(b.attrs.DMXBreak, 1)
        if (breakText !== 'Overwrite' && brk !== num(breakText, 1)) continue
        raise(brk, highest + parseDmxAddress(b.attrs.DMXOffset, 1) - 1)
      }
    }
  }
  const breaks = Object.keys(footprints).map(Number).sort((a, b) => a - b)
  const footprint = footprints[1] ?? (breaks.length ? footprints[breaks[0]] : 0)
  const { bounds, schematic } = treeBounds(root, ctx)
  return { name: m.attrs.Name ?? '', footprints, footprint, bounds, schematic }
}

/** Reads description.xml (as text). Throws GdtfError for files that are not usable. */
export function parseGdtfDescription(xml: string, key: string): FixtureType {
  let nodes: XmlNode[]
  try {
    nodes = parseXml(xml)
  } catch (e) {
    throw new GdtfError(key, `description.xml is not valid XML (${e instanceof Error ? e.message : String(e)})`)
  }
  const ft = child(nodes.find((n) => n.tag === 'GDTF'), 'FixtureType')
  if (!ft) throw new GdtfError(key, 'no <FixtureType> in description.xml')

  const models = new Map<string, Vec3>()
  for (const m of childrenOf(child(ft, 'Models'), 'Model')) {
    if (m.attrs.Name) models.set(m.attrs.Name, [num(m.attrs.Length), num(m.attrs.Width), num(m.attrs.Height)])
  }
  const top = new Map<string, XmlNode>()
  const owner = new Map<string, string>()
  for (const g of child(ft, 'Geometries')?.children ?? []) {
    const name = g.attrs.Name
    if (!name) continue
    top.set(name, g)
    for (const n of collectNames(g, [])) if (!owner.has(n)) owner.set(n, name)
  }
  const ctx: Context = { top, models, owner }
  const modes = childrenOf(child(ft, 'DMXModes'), 'DMXMode').map((m) => readMode(m, ctx))
  if (!modes.length) throw new GdtfError(key, 'no DMX modes')

  const weight = at(ft, 'PhysicalDescriptions', 'Properties', 'Weight')?.attrs.Value
  const weightKg = weight !== undefined && Number.isFinite(Number(weight)) && Number(weight) > 0 ? Number(weight) : null
  return {
    key,
    fixtureTypeId: ft.attrs.FixtureTypeID ?? '',
    manufacturer: ft.attrs.Manufacturer ?? '',
    name: ft.attrs.Name ?? key,
    longName: ft.attrs.LongName ?? '',
    shortName: ft.attrs.ShortName ?? '',
    weightKg,
    modes
  }
}

/** Reads a .gdtf archive. */
export async function readGdtf(bytes: Uint8Array, key: string): Promise<FixtureType> {
  let zip: JSZip
  try {
    zip = await JSZip.loadAsync(bytes)
  } catch {
    throw new GdtfError(key, 'not a GDTF file (no ZIP archive)')
  }
  const desc = zip.file('description.xml')
  if (!desc) throw new GdtfError(key, 'description.xml is missing')
  return parseGdtfDescription(await desc.async('string'), key)
}

/** Key of a fixture type: the GDTF file name without folders and without characters
 *  that FAT/NTFS do not allow (it becomes a file name inside the MVR). */
export function gdtfKey(fileName: string): string {
  const base = fileName.split(/[\\/]/).pop() ?? fileName
  const safe = base.replace(/[\\/:*?"<>|]/g, '_').trim() || 'fixture'
  return /\.gdtf$/i.test(safe) ? safe : `${safe}.gdtf`
}

export const findMode = (type: FixtureType | undefined, name: string): GdtfMode | undefined =>
  type?.modes.find((m) => m.name === name)
