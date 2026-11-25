// A placed truss part and its geometry in world coordinates (mm, Z up).

import type { Vec3 } from './truss'

export interface PlacedPart {
  uuid: string
  catalogId: string
  length: number // mm, from catalogue
  x: number // start of the truss axis
  y: number
  z: number // height of the truss axis
  yaw: number // degrees around Z, multiple of 90
  roll: number // degrees around the truss axis, multiple of 90
}

export const normDeg = (d: number): number => ((Math.round(d) % 360) + 360) % 360

/** Unit direction of the truss axis in plan view. */
export function direction(p: Pick<PlacedPart, 'yaw'>): [number, number] {
  const a = (p.yaw * Math.PI) / 180
  return [round(Math.cos(a)), round(Math.sin(a))]
}

export function endPoints(p: PlacedPart): { start: Vec3; end: Vec3 } {
  const [dx, dy] = direction(p)
  return {
    start: [p.x, p.y, p.z],
    end: [p.x + dx * p.length, p.y + dy * p.length, p.z]
  }
}

/**
 * MVR matrix rows u, v, w, o: local X/Y/Z axes in world and the origin (mm).
 * Rotation = Rz(yaw) * Rx(roll).
 */
export function mvrMatrix(p: PlacedPart): [Vec3, Vec3, Vec3, Vec3] {
  const y = (p.yaw * Math.PI) / 180
  const r = (p.roll * Math.PI) / 180
  const cy = Math.cos(y), sy = Math.sin(y), cr = Math.cos(r), sr = Math.sin(r)
  const u: Vec3 = [cy, sy, 0]
  const v: Vec3 = [-sy * cr, cy * cr, sr]
  const w: Vec3 = [sy * sr, -cy * sr, cr]
  return [u.map(round) as Vec3, v.map(round) as Vec3, w.map(round) as Vec3, [p.x, p.y, p.z]]
}

function round(n: number): number {
  const r = Math.round(n * 1e9) / 1e9
  return Object.is(r, -0) ? 0 : r
}
