export const profiles = {
  low: { pixelRatio: 1, reflectionScale: 0, shadowSize: 0, lod: 0 },
  balanced: { pixelRatio: 1.25, reflectionScale: 0.25, shadowSize: 512, lod: 1 },
  high: { pixelRatio: 1.5, reflectionScale: 0.5, shadowSize: 1024, lod: 2 },
  ultra: { pixelRatio: 2, reflectionScale: 0.75, shadowSize: 2048, lod: 3 },
} as const
export type Quality = keyof typeof profiles

export function renderScale(width: number, height: number, dpr: number, quality: Quality) {
  return Math.min(
    dpr,
    profiles[quality].pixelRatio,
    Math.sqrt(4_194_304 / Math.max(width * height, 1)),
  )
}
