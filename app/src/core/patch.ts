// DMX patch: address ranges of fixtures, conflicts and the next free address (SPEC 4.3).
// Only DMX break 1 is patched (multi-break modes are rare and flagged).

import { findMode, type FixtureTypes } from './gdtf'
import type { Notice } from './i18n'
import { displayName, findItem, isFixture, type FixtureItem, type SceneDoc } from './model'

export const UNIVERSE_SIZE = 512

export function footprintOf(item: FixtureItem, types: FixtureTypes): number | null {
  const mode = findMode(types[item.fixtureType], item.mode)
  return mode ? mode.footprint : null
}

export interface PatchRange {
  uuid: string
  universe: number
  first: number
  last: number
}

export function patchRange(item: FixtureItem, types: FixtureTypes): PatchRange | null {
  const footprint = footprintOf(item, types)
  if (item.address === null || footprint === null || footprint < 1) return null
  return { uuid: item.uuid, universe: item.universe, first: item.address, last: item.address + footprint - 1 }
}

export type PatchProblem =
  | { kind: 'overlap'; uuids: [string, string]; universe: number; from: number; to: number }
  | { kind: 'overflow'; uuids: [string]; universe: number; last: number }
  | { kind: 'duplicateId'; uuids: string[]; fixtureId: number }
  | { kind: 'unknownMode'; uuids: [string] }
  | { kind: 'multiBreak'; uuids: [string] }

export function patchProblems(doc: SceneDoc, types: FixtureTypes): PatchProblem[] {
  const fixtures = doc.items.filter(isFixture)
  const problems: PatchProblem[] = []
  const ranges: PatchRange[] = []
  for (const f of fixtures) {
    const mode = findMode(types[f.fixtureType], f.mode)
    if (!mode) {
      problems.push({ kind: 'unknownMode', uuids: [f.uuid] })
      continue
    }
    if (Object.keys(mode.footprints).length > 1) problems.push({ kind: 'multiBreak', uuids: [f.uuid] })
    const r = patchRange(f, types)
    if (!r) continue
    if (r.last > UNIVERSE_SIZE) problems.push({ kind: 'overflow', uuids: [f.uuid], universe: r.universe, last: r.last })
    ranges.push(r)
  }
  ranges.sort((a, b) => a.universe - b.universe || a.first - b.first)
  for (let i = 0; i < ranges.length; i++) {
    for (let j = i + 1; j < ranges.length && ranges[j].universe === ranges[i].universe; j++) {
      const a = ranges[i]
      const b = ranges[j]
      if (b.first > a.last) break
      problems.push({
        kind: 'overlap',
        uuids: [a.uuid, b.uuid],
        universe: a.universe,
        from: b.first,
        to: Math.min(a.last, b.last)
      })
    }
  }
  const byId = new Map<number, string[]>()
  for (const f of fixtures) byId.set(f.fixtureId, [...(byId.get(f.fixtureId) ?? []), f.uuid])
  for (const [fixtureId, uuids] of byId) if (uuids.length > 1) problems.push({ kind: 'duplicateId', uuids, fixtureId })
  return problems
}

/** Text for the UI. */
export function problemNotice(p: PatchProblem, doc: SceneDoc): Notice {
  const name = (uuid: string): string => {
    const item = findItem(doc, uuid)
    return item ? displayName(item) : '?'
  }
  switch (p.kind) {
    case 'overlap':
      return { key: 'patch.overlap', params: { a: name(p.uuids[0]), b: name(p.uuids[1]), universe: p.universe, from: p.from, to: p.to } }
    case 'overflow':
      return { key: 'patch.overflow', params: { name: name(p.uuids[0]), universe: p.universe, last: p.last } }
    case 'duplicateId':
      return { key: 'patch.duplicateId', params: { id: p.fixtureId, count: p.uuids.length } }
    case 'unknownMode':
      return { key: 'patch.unknownMode', params: { name: name(p.uuids[0]) } }
    case 'multiBreak':
      return { key: 'patch.multiBreak', params: { name: name(p.uuids[0]) } }
  }
}

/**
 * First free block of `footprint` addresses, starting at `from` (first fit, never across
 * a universe border). Fixtures in `ignore` do not count as taken.
 */
export function nextFreeAddress(
  doc: SceneDoc,
  types: FixtureTypes,
  footprint: number,
  from: { universe: number; address: number } = { universe: 1, address: 1 },
  ignore: string[] = []
): { universe: number; address: number } {
  const size = Math.max(1, footprint)
  if (size > UNIVERSE_SIZE) return { universe: from.universe, address: 1 }
  const taken = doc.items
    .filter(isFixture)
    .filter((f) => !ignore.includes(f.uuid))
    .map((f) => patchRange(f, types))
    .filter((r): r is PatchRange => r !== null)
  for (let universe = Math.max(1, from.universe); universe < from.universe + 1000; universe++) {
    let address = universe === from.universe ? Math.max(1, from.address) : 1
    const here = taken.filter((r) => r.universe === universe).sort((a, b) => a.first - b.first)
    for (const r of here) {
      if (r.last < address) continue
      if (r.first >= address + size) break
      address = r.last + 1
    }
    if (address + size - 1 <= UNIVERSE_SIZE) return { universe, address }
  }
  return { universe: from.universe, address: 1 }
}

export function nextFixtureId(doc: SceneDoc): number {
  return Math.max(0, ...doc.items.filter(isFixture).map((f) => f.fixtureId)) + 1
}

/** "1.001–1.024" style text for an address range. */
export function rangeText(r: PatchRange): string {
  const pad = (n: number): string => String(n).padStart(3, '0')
  return `${r.universe}.${pad(r.first)}–${r.universe}.${pad(r.last)}`
}
