import * as THREE from 'three'

/**
 * Deterministic fast PRNG from seed
 */
export function createPrng(seed: number = 1): () => number {
  let t = (seed >>> 0) || 1
  return () => {
    t ^= t << 13
    t ^= t >>> 17
    t ^= t << 5
    return ((t >>> 0) % 100000) / 100000
  }
}

/**
 * Adjust color luminance by delta (-1 to 1)
 */
export function adjustColorLightness(hexColor: string, delta: number): string {
  const col = new THREE.Color(hexColor)
  const hsl = { h: 0, s: 0, l: 0 }
  col.getHSL(hsl)
  col.setHSL(hsl.h, hsl.s, Math.max(0, Math.min(1, hsl.l + delta)))
  return `#${col.getHexString()}`
}

/**
 * Motor positions for quad X-frame
 */
export function getMotorPositions(wheelbaseCm: number): { x: number; z: number }[] {
  const s = wheelbaseCm / 2 / Math.SQRT2
  return [
    { x: -s, z: -s },
    { x: s, z: -s },
    { x: -s, z: s },
    { x: s, z: s },
  ]
}

/**
 * Propeller chord width calculation
 */
export function calcPropChord(radiusCm: number, blades: number): number {
  return Math.min(2.7, Math.max(0.9, radiusCm * 0.21 * Math.sqrt(2 / Math.max(2, blades))))
}

/**
 * Bounding box calculation from center and half-extents
 */
export function calcBox(
  center: [number, number, number],
  rx: number,
  ry: number,
  rz: number
) {
  return {
    min: [center[0] - rx, center[1] - ry, center[2] - rz] as [number, number, number],
    max: [center[0] + rx, center[1] + ry, center[2] + rz] as [number, number, number],
  }
}

/**
 * Rotated bounding box calculation for tilted camera
 */
export function calcRotatedBox(
  center: [number, number, number],
  rx: number,
  ry: number,
  rz: number,
  angleRad: number
) {
  const c = Math.abs(Math.cos(angleRad))
  const s = Math.abs(Math.sin(angleRad))
  return calcBox(center, rx * c + ry * s, rx * s + ry * c, rz)
}

/**
 * Smooth spline resampler using Catmull-Rom interpolation for wiring/cables
 */
export function resampleSpline(
  points: [number, number, number][],
  samplesPerSegment: number = 8
): [number, number, number][] {
  if (points.length < 2) return points.slice()
  const p = [points[0], ...points, points[points.length - 1]]
  const result: [number, number, number][] = []

  const dist = (a: [number, number, number], b: [number, number, number]) =>
    Math.max(1e-4, Math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2))

  for (let i = 1; i < p.length - 2; i++) {
    const p0 = p[i - 1]
    const p1 = p[i]
    const p2 = p[i + 1]
    const p3 = p[i + 2]

    const d01 = Math.sqrt(dist(p0, p1))
    const d12 = Math.sqrt(dist(p1, p2))
    const d23 = Math.sqrt(dist(p2, p3))

    for (let j = 0; j < samplesPerSegment; j++) {
      const t = j / samplesPerSegment
      // Catmull-Rom cubic interpolation
      const t2 = t * t
      const t3 = t2 * t

      const b0 = -0.5 * t3 + t2 - 0.5 * t
      const b1 = 1.5 * t3 - 2.5 * t2 + 1.0
      const b2 = -1.5 * t3 + 2.0 * t2 + 0.5 * t
      const b3 = 0.5 * t3 - 0.5 * t2

      result.push([
        p0[0] * b0 + p1[0] * b1 + p2[0] * b2 + p3[0] * b3,
        p0[1] * b0 + p1[1] * b1 + p2[1] * b2 + p3[1] * b3,
        p0[2] * b0 + p1[2] * b1 + p2[2] * b2 + p3[2] * b3,
      ])
    }
  }

  result.push(points[points.length - 1])
  return result
}
