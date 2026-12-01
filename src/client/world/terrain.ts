import { LAND, lighthouseAnchor, PLINTH, SEA_LEVEL } from './blueprint.ts'
import { PALETTE } from './palette.ts'
import type { Voxels } from './voxels.ts'

/**
 * Builds the sculpted marine diorama plinth, stratified reef shelves,
 * scalloped sandstone shoreline, grass meadows, stepping-stone paths,
 * and the iconic northwest headland lighthouse.
 */
export function buildTerrain(v: Voxels, waterSides: Voxels, lamps: Voxels, west: number): void {
  const minX = Math.min(PLINTH.minX, west - 1.7)
  const width = PLINTH.maxX - minX
  const depth = PLINTH.maxZ - PLINTH.minZ
  const centerX = (PLINTH.maxX + minX) / 2
  const centerZ = (PLINTH.maxZ + PLINTH.minZ) / 2

  // Museum-grade dark-slate architectural diorama base (no raised baking-pan walls!)
  v.box(centerX, -2.06, centerZ, width - 0.16, 0.22, depth - 0.16, PALETTE.slate)
  v.box(centerX, -1.92, centerZ, width, 0.08, depth, PALETTE.slateSoft)

  // Deep ocean seabed plate + coastal shelf gradient
  v.box(centerX, -1.78, centerZ, width - 0.06, 0.22, depth - 0.06, '#235969')
  v.box(centerX, -1.62, centerZ, width - 1.0, 0.14, depth - 1.0, '#2e7280')

  // Translucent ocean water cutaway walls framing the marine volume cleanly up to SEA_LEVEL
  const wallH = SEA_LEVEL - (-1.86)
  const wallY = (-1.86 + SEA_LEVEL) / 2
  for (const side of [-1, 1]) {
    waterSides.box(centerX + side * (width / 2 - 0.04), wallY, centerZ, 0.06, wallH, depth - 0.06, '#398b9b')
    waterSides.box(centerX, wallY, centerZ + side * (depth / 2 - 0.04), width - 0.06, wallH, 0.06, '#398b9b')
  }

  // Stepped turquoise underwater reef terraces around the island mass
  const landMinX = Math.min(LAND.minX, west)
  const landCenterX = (LAND.maxX + landMinX) / 2
  const landWidth = LAND.maxX - landMinX
  const landCenterZ = (LAND.maxZ + LAND.minZ) / 2
  const landDepth = LAND.maxZ - LAND.minZ
  v.box(landCenterX, -1.48, landCenterZ, landWidth + 2.1, 0.24, landDepth + 2.1, PALETTE.reef)
  v.box(landCenterX, -1.24, landCenterZ, landWidth + 1.15, 0.26, landDepth + 1.15, PALETTE.shallows)

  // Stratified sandstone & limestone island land mass (leaving pool basin hollowed out)
  const groundParts: readonly (readonly [number, number, number, number])[] = [
    [-9.5, -7.75, -10, 7],
    [-7.75, -1.25, -10, 0.5],
    [-7.75, -1.25, 5.5, 7],
    [-1.25, 17.5, -10, 7],
    ...(west < -9.5 ? [[west, -9.5, -10, 0.6] as const] : []),
  ]
  for (const [x1, x2, z1, z2] of groundParts) {
    const cx = (x1 + x2) / 2
    const cz = (z1 + z2) / 2
    const w = x2 - x1
    const d = z2 - z1
    v.box(cx, -0.96, cz, w, 0.56, d, PALETTE.cliff)
    v.box(cx, -0.44, cz, w, 0.52, d, PALETTE.sand)
    v.box(cx, -0.09, cz, w, 0.14, d, PALETTE.travertine)
    v.box(cx, -0.025, cz, w, 0.05, d, PALETTE.limestone)
  }

  // Organic scalloped south shoreline with sandstone ledges & coastal tide boulders
  for (let i = 0; i < 37; i += 1) {
    const x = -9.6 + i * 0.75
    const bulge = 0.36 + Math.sin(i * 1.45) * 0.22 + Math.cos(i * 0.65) * 0.1
    v.tintedBox(x, -0.32, 7.0 + bulge / 2, 0.78, 0.52, bulge + 0.16, i % 4 === 0 ? PALETTE.sandstone : PALETTE.sand, i * 3 + 1, 0.04)
    v.tintedBox(x, -0.68, 7.12 + bulge * 0.7, 0.68, 0.34, bulge + 0.32, PALETTE.sandWet, i * 5 + 2, 0.04)
    if (i % 3 === 0) v.tintedBox(x, -0.48, 7.3 + bulge, 0.46, 0.32, 0.54, PALETTE.cliff, i * 7 + 3, 0.05)
  }
  // West, east, and north scalloped coastal rock rims
  for (let i = 0; i < 26; i += 1) {
    const z = -9.7 + i * 0.66
    const wShift = 0.42 + (i % 3) * 0.14
    const eShift = 0.4 + (i % 4) * 0.1
    v.tintedBox(-9.55, -0.36, z, wShift, 0.58, 0.72, i % 3 ? PALETTE.sand : PALETTE.sandstone, i * 11, 0.04)
    v.tintedBox(17.6, -0.35, z, eShift, 0.54, 0.72, i % 4 ? PALETTE.sand : PALETTE.sandstone, i * 13, 0.04)
  }
  for (let i = 0; i < 35; i += 1) {
    const x = -9.2 + i * 0.78
    const nBulge = 0.34 + Math.sin(i * 1.1) * 0.14
    v.tintedBox(x, -0.4, -10.05 - nBulge / 2, 0.82, 0.54, nBulge + 0.14, i % 4 === 0 ? PALETTE.cliff : PALETTE.sandstone, i * 17, 0.04)
  }

  // Lush coastal meadows with tactile color patches
  v.box(4.5, 0.02, 4.9, 8.7, 0.04, 3.2, PALETTE.meadow)
  v.box(8.9, 0.02, -3.2, 0.6, 0.04, 6.6, PALETTE.meadow)
  v.box(-8.75, 0.02, -4.4, 1.15, 0.04, 4.6, PALETTE.meadowBright)
  v.box(13.5, 0.015, -1.5, 8.0, 0.03, 16.8, PALETTE.meadow)
  v.box(0.0, 0.015, -8.5, 18.8, 0.03, 2.9, PALETTE.meadowBright)

  // Subtle sunlit grass tufts & coastal blossoms
  for (let i = 0; i < 42; i += 1) {
    const x = 0.35 + (i * 1.71 % 8.4)
    const z = 4.05 + (i * 1.37 % 2.45)
    v.tintedBox(x, 0.055, z, 0.15, 0.055, 0.1, i % 3 ? PALETTE.meadowBright : PALETTE.clover, i * 19, 0.05)
  }

  // Warm travertine stepping-stone promenades
  for (let i = 0; i < 13; i += 1) {
    v.tintedBox(0, 0.035, -5.8 + i * 0.95, 1.15, 0.07, 0.76, PALETTE.travertine, i * 23, 0.035)
  }
  for (let i = 0; i < 9; i += 1) {
    v.tintedBox(0.7 + i * 0.94, 0.035, 0.4, 0.78, 0.07, 1.15, PALETTE.travertine, i * 29, 0.035)
  }

  // Iconic northwest rocky headland + Tideline Lighthouse
  buildLighthouse(v, waterSides, lamps, west)
}

function buildLighthouse(v: Voxels, glass: Voxels, lamps: Voxels, west: number): void {
  const { x, z } = lighthouseAnchor(west)

  // Layered reef & basalt headland rock outcrop
  v.box(x, -1.25, z, 2.55, 0.85, 2.45, PALETTE.reef)
  v.box(x + 0.06, -0.7, z + 0.05, 2.05, 0.72, 1.95, PALETTE.cliff)
  v.box(x - 0.04, -0.18, z - 0.04, 1.65, 0.44, 1.6, PALETTE.sandstone)
  v.box(x, 0.12, z, 1.32, 0.24, 1.32, PALETTE.travertine)
  // Surrounding sea-worn boulders
  v.box(x - 0.78, -0.45, z + 0.55, 0.55, 0.48, 0.48, PALETTE.cliff)
  v.box(x + 0.72, -0.52, z - 0.62, 0.48, 0.36, 0.56, PALETTE.sandstone)
  v.box(x + 0.58, -0.48, z + 0.72, 0.44, 0.34, 0.42, PALETTE.cliff)

  // Stepped coral-and-cream striped miniature coastal lighthouse tower (balanced silhouette!)
  const bands: readonly { h: number; w: number; color: string }[] = [
    { h: 0.62, w: 1.04, color: PALETTE.plaster },
    { h: 0.58, w: 0.94, color: PALETTE.terracotta },
    { h: 0.56, w: 0.85, color: PALETTE.plaster },
    { h: 0.54, w: 0.76, color: PALETTE.terracotta },
  ]
  let cursorY = 0.24
  for (const band of bands) {
    v.box(x, cursorY + band.h / 2, z, band.w, band.h, band.w, band.color)
    cursorY += band.h
  }

  // Timber entry door facing the studio + tiny recessed porthole
  v.box(x, 0.54, z + 0.53, 0.34, 0.58, 0.06, PALETTE.tealDeep)
  v.box(x, 0.85, z + 0.54, 0.4, 0.065, 0.08, PALETTE.limestone)
  v.box(x, 1.72, z + 0.44, 0.18, 0.2, 0.05, PALETTE.slate)
  v.box(x + 0.4, 2.24, z, 0.05, 0.18, 0.16, PALETTE.slate)

  // Observation gallery deck + dark-slate railing
  v.box(x, cursorY + 0.07, z, 1.06, 0.14, 1.06, PALETTE.slate)
  v.box(x, cursorY + 0.16, z, 1.12, 0.05, 1.12, PALETTE.limestone)
  for (const sx of [-0.5, 0.5]) {
    for (const sz of [-0.5, 0.5]) {
      v.box(x + sx, cursorY + 0.32, z + sz, 0.06, 0.3, 0.06, PALETTE.slate)
    }
  }
  for (const side of [-0.5, 0.5]) {
    v.box(x + side, cursorY + 0.45, z, 0.05, 0.05, 1.04, PALETTE.slate)
    v.box(x, cursorY + 0.45, z + side, 1.04, 0.05, 0.05, PALETTE.slate)
  }

  // Lantern room glass + glowing warm beacon core
  const lanternY = cursorY + 0.54
  glass.box(x, lanternY, z, 0.66, 0.68, 0.66, '#f7f1d4')
  lamps.box(x, lanternY, z, 0.38, 0.42, 0.38, PALETTE.beacon)
  for (const sx of [-0.33, 0.33]) {
    for (const sz of [-0.33, 0.33]) {
      v.box(x + sx, lanternY, z + sz, 0.055, 0.7, 0.055, PALETTE.slate)
    }
  }

  // Peaked coastal-teal copper cupola dome + brass finial
  const roofBase = cursorY + 0.9
  v.box(x, roofBase + 0.06, z, 0.84, 0.12, 0.84, PALETTE.tealDeep)
  v.box(x, roofBase + 0.21, z, 0.6, 0.18, 0.6, PALETTE.teal)
  v.box(x, roofBase + 0.38, z, 0.34, 0.16, 0.34, PALETTE.tealDeep)
  v.box(x, roofBase + 0.56, z, 0.08, 0.26, 0.08, PALETTE.ochre)
}
