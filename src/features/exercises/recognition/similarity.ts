/** A small, transient description of the centered machine. No trained model. */
export const SIDE = 24
const AREA = SIDE * SIDE
export interface Features {
  light: Float32Array
  red: Float32Array
  blue: Float32Array
}

/** Discard very flat frames where accidental matches are likely. */
export function describe(rgba: Uint8ClampedArray): Features | null {
  if (rgba.length !== AREA * 4) return null
  const light = new Float32Array(AREA)
  const red = new Float32Array(AREA)
  const blue = new Float32Array(AREA)
  let edges = 0
  for (let i = 0; i < AREA; i++) {
    const r = rgba[i * 4],
      g = rgba[i * 4 + 1],
      b = rgba[i * 4 + 2]
    light[i] = 0.299 * r + 0.587 * g + 0.114 * b
    red[i] = r - g
    blue[i] = b - g
    if (i >= SIDE && i % SIDE !== 0) {
      edges += Math.abs(light[i] - light[i - 1]) + Math.abs(light[i] - light[i - SIDE])
    }
  }
  return edges < AREA * 12 ? null : { light, red, blue }
}

/**
 * Normalized cross-correlation tolerates brightness changes. Allow a small
 * camera shift, but penalize differences in color and larger displacements.
 * Scores are only for ranking, never shown as probabilities.
 */
export function similarity(a: Features, b: Features) {
  let best = 0
  const n = (SIDE - 4) ** 2
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      let totalA = 0,
        totalB = 0,
        squareA = 0,
        squareB = 0,
        product = 0,
        color = 0
      for (let y = 2; y < SIDE - 2; y++) {
        for (let x = 2; x < SIDE - 2; x++) {
          const i = y * SIDE + x,
            j = i + dy * SIDE + dx
          const v = a.light[i],
            w = b.light[j]
          totalA += v
          totalB += w
          squareA += v * v
          squareB += w * w
          product += v * w
          color += Math.abs(a.red[i] - b.red[j]) + Math.abs(a.blue[i] - b.blue[j])
        }
      }
      const spreadA = squareA - (totalA * totalA) / n
      const spreadB = squareB - (totalB * totalB) / n
      if (Math.min(spreadA, spreadB) < n * 64) continue
      const correlation = (product - (totalA * totalB) / n) / Math.sqrt(spreadA * spreadB)
      const score = correlation - color / (n * 360) - 0.01 * (Math.abs(dx) + Math.abs(dy))
      best = Math.max(score, best)
    }
  }
  return best
}
