import { CanvasTexture, Color, MeshLambertMaterial, NearestFilter, SRGBColorSpace } from 'three'

/** Cohesive coastal-atelier diorama palette (Tideline Atelier). */
export const PALETTE = {
  // Architecture & stonework
  plaster: '#fff9ee',
  limestone: '#f3ebda',
  travertine: '#e6d8be',
  pebble: '#d5c6ab',
  sand: '#e5ca9a',
  sandWet: '#cfae7e',
  sandstone: '#c29f79',
  cliff: '#998067',
  slate: '#2c3f48',
  slateSoft: '#495f67',
  ink: '#2d424a',
  metal: '#8b9f9b',

  // Timber & warm accents
  oak: '#d8ad7c',
  cedar: '#b97e51',
  walnut: '#71513c',
  terracotta: '#d46b57',
  coral: '#df8570',
  blush: '#f1c2ad',
  ochre: '#e5b25b',

  // Botanicals & turf
  meadow: '#84a96c',
  meadowBright: '#9ec07e',
  clover: '#b7ca88',
  leaf: '#3e7b5e',
  leafBright: '#659e6a',
  soil: '#87654d',

  // Water & coastal glass
  teal: '#47989b',
  tealDeep: '#286c79',
  reef: '#4fa5a6',
  shallows: '#8fd2cc',
  foam: '#eaf7f1',
  azure: '#7cb5c8',
  glass: '#c8e9df',

  // Live team collaboration & night lamps
  pending: '#efb24f',
  active: '#4ec6b6',
  completed: '#72ca96',
  alert: '#e46c5f',
  lantern: '#ffe5a3',
  beacon: '#ffd77a',
} as const

const tintCache = new Map<string, string>()

/** Deterministically nudges a hex color slightly for organic surface richness. */
export function tint(hex: string, seed: number, spread = 0.045): string {
  const bucket = Math.round((Math.sin(seed * 12.9898 + 78.233) * 43758.5453 % 1) * 16)
  const key = `${hex}:${bucket}:${spread}`
  const cached = tintCache.get(key)
  if (cached !== undefined) return cached
  const delta = (bucket / 16 - 0.5) * 2 * spread
  const color = new Color(hex)
  color.offsetHSL(delta * 0.12, delta * 0.18, delta)
  const out = `#${color.getHexString()}`
  tintCache.set(key, out)
  return out
}

/**
 * Generates a subtle 64x64 procedural voxel edge-bevel + mineral grain texture.
 * Attached to an instanced `MeshLambertMaterial`, it gives every block tactile
 * miniature craftsmanship at zero additional draw calls.
 */
function createVoxelTexture(): CanvasTexture | undefined {
  if (typeof document === 'undefined') return undefined
  if (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent)) return undefined
  const canvas = document.createElement('canvas')
  canvas.width = 64
  canvas.height = 64
  let ctx: CanvasRenderingContext2D | null = null
  try {
    ctx = canvas.getContext('2d')
  } catch {
    return undefined
  }
  if (!ctx) return undefined

  // Warm neutral base (multiplies cleanly with per-instance vertex colors)
  ctx.fillStyle = '#fcfbf8'
  ctx.fillRect(0, 0, 64, 64)

  // Very subtle inner mineral speckle
  for (let y = 0; y < 64; y += 2) {
    for (let x = 0; x < 64; x += 2) {
      const hash = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
      const frac = hash - Math.floor(hash)
      const lum = Math.round(249 + (frac - 0.5) * 8)
      ctx.fillStyle = `rgb(${lum},${lum},${lum - 1})`
      ctx.fillRect(x, y, 2, 2)
    }
  }

  // Crisp subtle recessed border bevel
  ctx.strokeStyle = 'rgba(42, 62, 70, 0.085)'
  ctx.lineWidth = 2
  ctx.strokeRect(1, 1, 62, 62)

  // Soft sunlit inner rim along top and left edges
  ctx.fillStyle = 'rgba(255, 255, 250, 0.22)'
  ctx.fillRect(2, 2, 60, 2)
  ctx.fillRect(2, 2, 2, 60)

  // Gentle shadow lip on bottom and right edges
  ctx.fillStyle = 'rgba(38, 56, 64, 0.06)'
  ctx.fillRect(2, 60, 60, 2)
  ctx.fillRect(60, 2, 2, 60)

  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.magFilter = NearestFilter
  texture.needsUpdate = true
  return texture
}

/** Creates a matte diorama material with the procedural voxel bevel texture. */
export function createVoxelMaterial(): MeshLambertMaterial {
  const map = createVoxelTexture()
  return new MeshLambertMaterial(map ? { map } : {})
}
