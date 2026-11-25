// Small 3D helpers. Units: mm and degrees. Right-handed, Z up (same as MVR).

export type Vec3 = readonly [number, number, number]

/** 3x3 rotation stored as its columns: where the local X, Y and Z axes end up. */
export type Mat3 = readonly [Vec3, Vec3, Vec3]

export const IDENTITY: Mat3 = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1]
]

/** Rounds away floating point noise and turns -0 into 0. */
export function clean(n: number): number {
  const r = Math.round(n * 1e9) / 1e9
  return r === 0 ? 0 : r
}

export const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const scale = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k]
export const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const dist = (a: Vec3, b: Vec3): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
/** Distance in plan view (X/Y only). */
export const distXY = (a: Vec3, b: Vec3): number => Math.hypot(a[0] - b[0], a[1] - b[1])
export const cleanVec = (a: Vec3): Vec3 => [clean(a[0]), clean(a[1]), clean(a[2])]

/** Angle in whole degrees, 0..359. */
export function normDeg(d: number): number {
  return ((Math.round(d) % 360) + 360) % 360
}

/** Rounds an angle to the nearest multiple of `step` (result 0..359). */
export function snapDeg(d: number, step: number): number {
  return normDeg(Math.round(d / step) * step)
}

function rotation(axis: 'x' | 'y' | 'z', deg: number): Mat3 {
  const a = (deg * Math.PI) / 180
  const c = clean(Math.cos(a))
  const s = clean(Math.sin(a))
  if (axis === 'x') return [[1, 0, 0], [0, c, s], [0, -s, c]]
  if (axis === 'y') return [[c, 0, -s], [0, 1, 0], [s, 0, c]]
  return [[c, s, 0], [-s, c, 0], [0, 0, 1]]
}

export const rotX = (deg: number): Mat3 => rotation('x', deg)
export const rotY = (deg: number): Mat3 => rotation('y', deg)
export const rotZ = (deg: number): Mat3 => rotation('z', deg)

export function apply(m: Mat3, v: Vec3): Vec3 {
  return [
    m[0][0] * v[0] + m[1][0] * v[1] + m[2][0] * v[2],
    m[0][1] * v[0] + m[1][1] * v[1] + m[2][1] * v[2],
    m[0][2] * v[0] + m[1][2] * v[1] + m[2][2] * v[2]
  ]
}

export function mul(a: Mat3, b: Mat3): Mat3 {
  return [apply(a, b[0]), apply(a, b[1]), apply(a, b[2])]
}

/**
 * Orientation of a placed item: Rz(yaw) · Ry(pitch) · Rx(roll).
 * yaw = turn in plan view, pitch = tilt (270 = truss axis points up), roll = around the own axis.
 * The MVR matrix and the 3D view use exactly this order.
 */
export function orientation(yaw: number, pitch: number, roll: number): Mat3 {
  const m = mul(rotZ(yaw), mul(rotY(pitch), rotX(roll)))
  return [cleanVec(m[0]), cleanVec(m[1]), cleanVec(m[2])]
}

/** 3 for identical rotations, smaller the further apart they are. */
export function similarity(a: Mat3, b: Mat3): number {
  return dot(a[0], b[0]) + dot(a[1], b[1]) + dot(a[2], b[2])
}
