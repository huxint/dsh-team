import { BROADLEAF_TREES, LAMP_POSTS, POOL, TREES } from './blueprint.ts'
import { PALETTE } from './palette.ts'
import type { Voxels } from './voxels.ts'

function palm(v: Voxels, x: number, z: number, height: number, lean: number): void {
  for (let i = 0; i < 9; i += 1) {
    v.box(x + i * lean / 9, height * (i + 0.5) / 9, z, 0.34 - i * 0.012, height / 9 + 0.035, 0.34 - i * 0.012, i % 2 ? PALETTE.walnut : PALETTE.cedar)
  }
  const top = x + lean
  for (let leaf = 0; leaf < 7; leaf += 1) {
    const angle = leaf * Math.PI * 2 / 7
    for (let segment = 0; segment < 5; segment += 1) {
      const radius = 0.25 + segment * 0.34
      v.tintedBox(
        top + Math.cos(angle) * radius,
        height + 0.2 - segment * segment * 0.053,
        z + Math.sin(angle) * radius,
        0.65 - segment * 0.075,
        0.18,
        0.55 - segment * 0.055,
        (leaf + segment) % 3 === 0 ? PALETTE.leafBright : PALETTE.leaf,
        leaf * 13 + segment,
        0.04,
        { ry: -angle },
      )
    }
  }
  for (const offset of [-0.2, 0.16]) v.box(top + offset, height - 0.22, z + 0.15, 0.28, 0.3, 0.26, PALETTE.walnut)
  v.box(x, 0.045, z, 1.0, 0.09, 0.9, PALETTE.sand)
}

function broadleaf(v: Voxels, x: number, z: number, height: number): void {
  v.box(x, height * 0.35, z, 0.27, height * 0.7, 0.27, PALETTE.walnut)
  for (let layer = 0; layer < 3; layer += 1) {
    for (let branch = 0; branch < 5; branch += 1) {
      const angle = branch * Math.PI * 2 / 5
      const radius = layer === 1 ? 0.7 : 0.35
      v.tintedBox(
        x + Math.cos(angle) * radius,
        height * 0.63 + layer * 0.38,
        z + Math.sin(angle) * radius,
        0.95 - layer * 0.12,
        0.75,
        0.95 - layer * 0.12,
        (branch + layer) % 3 ? PALETTE.leafBright : PALETTE.leaf,
        layer * 17 + branch,
        0.045,
      )
      if (layer === 0 && branch % 2) {
        v.box(x + Math.cos(angle) * 0.8, height * 0.65, z + Math.sin(angle) * 0.8, 0.16, 0.17, 0.16, PALETTE.ochre)
      }
    }
  }
}

function parasol(v: Voxels, x: number, y: number, z: number, paint: string, size = 1): void {
  v.box(x, y + 1.15 * size, z, 0.09, 2.3 * size, 0.09, PALETTE.walnut)
  v.box(x, y + 0.04, z, 0.5, 0.08, 0.5, PALETTE.limestone)
  for (let layer = 0; layer < 4; layer += 1) {
    const width = (2.9 - layer * 0.65) * size
    const top = y + (2.08 + layer * 0.13) * size
    v.box(x, top, z, width, 0.16 * size, width, layer % 2 ? PALETTE.plaster : paint)
  }
  v.box(x, y + 2.65 * size, z, 0.15, 0.17, 0.15, PALETTE.walnut)
}

function lounger(v: Voxels, x: number, z: number, paint: string): void {
  for (const dz of [-0.55, 0.55]) v.box(x, 0.18, z + dz, 0.65, 0.35, 0.1, PALETTE.cedar)
  v.box(x, 0.4, z, 0.78, 0.16, 1.7, PALETTE.plaster)
  v.box(x, 0.5, z - 0.55, 0.76, 0.12, 0.65, paint, { rx: -0.35 })
  v.box(x, 0.51, z + 0.25, 0.58, 0.05, 0.65, paint)
}

function ladder(v: Voxels, x: number, z: number, bottom: number, alongX: boolean): void {
  for (const side of [-0.28, 0.28]) {
    v.box(x + (alongX ? 0 : side), (bottom + 0.6) / 2, z + (alongX ? side : 0), 0.055, 0.6 - bottom, 0.055, PALETTE.plaster)
    v.box(x + (alongX ? 0.2 : side), 0.6, z + (alongX ? side : 0.2), alongX ? 0.44 : 0.055, 0.055, alongX ? 0.055 : 0.44, PALETTE.plaster)
  }
  for (let y = bottom + 0.1; y < 0.15; y += 0.22) {
    v.box(x, y, z, alongX ? 0.09 : 0.6, 0.06, alongX ? 0.6 : 0.09, PALETTE.metal)
  }
}

function lifeRing(v: Voxels, x: number, y: number, z: number, scale: number): void {
  for (let i = 0; i < 8; i += 1) {
    const angle = i * Math.PI / 4
    v.box(x + Math.sin(angle) * scale, y + Math.cos(angle) * scale, z, scale * 0.6, scale * 0.6, 0.13, i % 2 ? PALETTE.plaster : PALETTE.terracotta)
  }
}

/** Builds the sunken turquoise Infinity Pool and poolside deck accessories. */
export function buildPool(v: Voxels): void {
  const cx = (POOL.minX + POOL.maxX) / 2
  const cz = (POOL.minZ + POOL.maxZ) / 2
  v.box(cx, -1.1, cz, 6.5, 0.2, 5.0, '#4ca4a8')
  for (let x = POOL.minX + 0.25; x < POOL.maxX; x += 0.5) {
    for (let z = POOL.minZ + 0.25; z < POOL.maxZ; z += 0.5) {
      v.box(x, -0.99, z, 0.47, 0.02, 0.47, (Math.round(x * 2) + Math.round(z * 2)) % 3 ? '#88d0d1' : '#b2e3df')
    }
  }
  for (const x of [POOL.minX, POOL.maxX]) {
    v.box(x, -0.55, cz, 0.16, 1.0, 5.0, '#8cc9c4')
    v.box(x, 0.035, cz, 0.34, 0.13, 5.4, PALETTE.plaster)
  }
  for (const z of [POOL.minZ, POOL.maxZ]) {
    v.box(cx, -0.55, z, 6.5, 1.0, 0.16, '#8cc9c4')
    v.box(cx, 0.035, z, 6.8, 0.13, 0.34, PALETTE.plaster)
  }
  for (let x = POOL.minX; x < POOL.maxX; x += 0.42) {
    v.box(x + 0.18, 0.105, POOL.minZ, 0.014, 0.01, 0.33, PALETTE.pebble)
    v.box(x + 0.18, 0.105, POOL.maxZ, 0.014, 0.01, 0.33, PALETTE.pebble)
  }
  for (const z of [1.2, 4.8]) {
    v.box(cx, -0.975, z, 4.5, 0.03, 0.08, PALETTE.plaster)
    for (const x of [-6.7, -2.3]) v.box(x, -0.974, z, 0.08, 0.035, 0.65, PALETTE.plaster)
  }
  ladder(v, -1.5, 3.0, -1.05, true)
  for (const z of [1.7, 4.2]) lounger(v, -8.65, z, z < 2 ? PALETTE.coral : PALETTE.teal)
  parasol(v, -8.6, 0, 3.0, PALETTE.terracotta, 0.62)
  // Poolside wooden outdoor shower
  v.box(-8.5, 1.12, -0.55, 0.055, 2.24, 0.055, PALETTE.metal)
  v.box(-8.28, 2.2, -0.55, 0.46, 0.07, 0.08, PALETTE.metal)
  v.box(-8.08, 2.17, -0.55, 0.23, 0.06, 0.23, PALETTE.slate)
  v.box(-8.5, 0.02, -0.55, 0.8, 0.04, 0.8, PALETTE.cedar)
  v.box(-0.72, 0.75, 4.85, 0.08, 1.5, 0.08, PALETTE.cedar)
  lifeRing(v, -0.72, 1.03, 4.89, 0.34)
  for (let i = 0; i < 3; i += 1) {
    v.box(-8.6 + i * 0.12, 0.08, 5.7, 0.09, 0.08, 0.26, i % 2 ? PALETTE.plaster : PALETTE.coral)
  }
  v.box(-2.3, 0.12, 6.1, 1.3, 0.05, 0.55, PALETTE.teal)
  v.box(-2.65, 0.155, 6.1, 0.12, 0.03, 0.54, PALETTE.plaster)
}

/** Builds the Ocean Pier, swim-bay buoys, and south seaside lounge. */
export function buildBeach(v: Voxels): void {
  for (let i = 0; i < 13; i += 1) {
    v.tintedBox(5.5, -0.06, 6.4 + i * 0.245, 1.5, 0.12, 0.225, i % 3 ? PALETTE.oak : PALETTE.cedar, i * 5, 0.03)
  }
  for (const x of [4.87, 6.13]) {
    for (const z of [7.1, 8.7, 9.4]) v.box(x, -0.6, z, 0.13, 1.3, 0.13, PALETTE.walnut)
    for (const z of [7.15, 9.25]) v.box(x, 0.32, z, 0.15, 0.56, 0.15, PALETTE.cedar)
  }
  ladder(v, 6.2, 9.0, -1.1, true)
  lifeRing(v, 4.84, 0.45, 8.2, 0.25)

  // Seaside sofa & coffee table
  v.box(4.75, 0.24, 3.48, 4.2, 0.45, 0.74, PALETTE.cedar)
  v.box(4.75, 0.52, 3.53, 4.12, 0.13, 0.83, PALETTE.plaster)
  v.box(4.75, 0.88, 3.09, 4.15, 0.65, 0.2, PALETTE.teal)
  for (const x of [2.7, 6.8]) v.box(x, 0.7, 3.5, 0.16, 0.6, 0.85, PALETTE.walnut)
  for (const x of [3.45, 5.9]) v.box(x, 0.9, 3.26, 0.48, 0.44, 0.19, PALETTE.blush)
  parasol(v, 7.2, 0, 4.25, PALETTE.teal, 0.92)
  v.box(4.6, 0.32, 4.83, 0.12, 0.6, 0.12, PALETTE.walnut)
  v.box(4.6, 0.62, 4.83, 1.45, 0.12, 0.7, PALETTE.limestone)
  for (const x of [4.2, 5.0]) v.box(x, 0.77, 4.8, 0.16, 0.23, 0.16, PALETTE.coral)

  // Striped beach towel & surfboard rack
  v.box(2.8, 0.1, 5.55, 1.1, 0.06, 1.45, '#dc9b84')
  for (let stripe = 0; stripe < 4; stripe += 1) {
    v.box(2.8, 0.136, 5.08 + stripe * 0.3, 1.08, 0.012, 0.085, PALETTE.limestone)
  }
  for (let i = 0; i < 3; i += 1) {
    v.box(7.8 + i * 0.31, 0.8, 5.85, 0.25, 1.65, 0.1, [PALETTE.terracotta, PALETTE.plaster, PALETTE.teal][i]!, { rz: -0.14 })
    v.box(7.8 + i * 0.31, 0.8, 5.92, 0.08, 1.35, 0.04, PALETTE.oak, { rz: -0.14 })
  }
  for (const x of [7.4, 8.8]) v.box(x, 0.42, 5.75, 0.13, 0.8, 0.13, PALETTE.walnut)
  v.box(8.1, 0.65, 5.73, 1.5, 0.1, 0.1, PALETTE.walnut)

  // Open-water swim bay buoys & float lines
  for (const [x, z] of [[7.3, 7.65], [9.3, 7.65], [11.3, 7.65], [11.3, 9.9], [9.3, 10.25], [7.3, 10.25]] as const) {
    v.box(x, -0.65, z, 0.19, 0.23, 0.19, PALETTE.terracotta)
    v.box(x, -0.49, z, 0.08, 0.12, 0.08, PALETTE.plaster)
  }
  for (let i = 0; i < 17; i += 1) {
    v.box(7.3 + i * 0.25, -0.63, 7.65, 0.2, 0.035, 0.035, PALETTE.limestone)
    v.box(7.3 + i * 0.25, -0.63, 10.25, 0.2, 0.035, 0.035, PALETTE.limestone)
  }
}

/** Builds the Coastal Half-Court basketball park on the east shore. */
export function buildCourt(v: Voxels): void {
  v.box(13.5, 0.024, 0.45, 6.1, 0.04, 5.65, '#6e9a92')
  v.box(13.1, 0.049, -0.78, 2.8, 0.016, 2.85, '#cc8c74')
  for (const x of [10.55, 16.42]) v.box(x, 0.057, 0.45, 0.06, 0.016, 5.6, PALETTE.limestone)
  for (const z of [-2.25, 3.13]) v.box(13.5, 0.057, z, 5.9, 0.016, 0.06, PALETTE.limestone)
  for (const x of [11.7, 14.5]) v.box(x, 0.061, -0.78, 0.055, 0.016, 2.85, PALETTE.limestone)
  v.box(13.1, 0.061, 0.64, 2.8, 0.016, 0.055, PALETTE.limestone)
  for (let segment = 0; segment < 20; segment += 1) {
    const angle = segment / 19 * Math.PI
    v.box(13.1 + Math.cos(angle) * 2.4, 0.062, -1.8 + Math.sin(angle) * 2.4, 0.16, 0.015, 0.045, PALETTE.limestone, { ry: -angle + Math.PI / 2 })
  }
  for (const x of [10.43, 16.58]) {
    for (let z = -2.4; z < 3.5; z += 0.74) v.box(x, 0.72, z, 0.055, 1.44, 0.055, PALETTE.teal)
    for (const y of [0.45, 1.35]) v.box(x, y, 0.5, 0.035, 0.035, 5.8, '#9eb7a6')
  }
  for (let x = 10.45; x < 16.6; x += 0.73) v.box(x, 0.72, -2.4, 0.055, 1.44, 0.055, PALETTE.teal)
  v.box(13.5, 1.35, -2.4, 6.1, 0.035, 0.035, '#9eb7a6')
  for (const [left, right] of [[10.43, 11.6], [14.9, 16.58]] as const) v.railing(left, 3.32, right, 3.32, 0)
  v.box(13.1, 1.06, -2.04, 0.11, 2.12, 0.11, PALETTE.slate)
  v.box(13.1, 2.15, -1.94, 1.22, 0.83, 0.09, PALETTE.plaster)
  for (const x of [12.87, 13.33]) v.box(x, 2.1, -1.883, 0.025, 0.3, 0.02, PALETTE.terracotta)
  for (const y of [1.95, 2.25]) v.box(13.1, y, -1.883, 0.49, 0.025, 0.02, PALETTE.terracotta)
  for (const z of [-1.85, -1.46]) v.box(13.1, 1.94, z, 0.45, 0.045, 0.045, PALETTE.terracotta)
  for (const x of [12.87, 13.33]) v.box(x, 1.94, -1.655, 0.045, 0.045, 0.43, PALETTE.terracotta)
  for (const side of [-1, 1]) {
    for (const end of [-1, 1]) {
      v.box(13.1 + side * 0.16, 1.81, -1.65 + end * 0.15, 0.025, 0.24, 0.025, PALETTE.plaster)
    }
  }
  for (const x of [10.8, 15.85]) {
    v.box(x, 0.045, 2.75, 0.24, 0.09, 0.24, PALETTE.terracotta)
    v.box(x, 0.19, 2.75, 0.1, 0.23, 0.1, PALETTE.ochre)
  }
  v.box(15.65, 0.06, 3.65, 0.75, 0.08, 0.4, PALETTE.azure)
  v.box(15.65, 0.18, 3.65, 0.14, 0.2, 0.14, PALETTE.plaster)
}

/** Builds the Reading Nook, Campfire Cove, palms, garden paths, and path lanterns. */
export function buildGardenAndCove(v: Voxels, lamps: Voxels): void {
  // Garden stone pathways
  for (let i = 0; i < 16; i += 1) v.tintedBox(9.8, 0.04, -8.9 + i * 0.88, 0.9, 0.08, 0.72, PALETTE.travertine, i * 3, 0.03)
  for (let i = 0; i < 9; i += 1) v.tintedBox(9.9 + i * 0.86, 0.04, -3.25, 0.74, 0.08, 0.85, PALETTE.pebble, i * 5, 0.03)
  for (let i = 0; i < 8; i += 1) v.tintedBox(9.9 + i * 0.86, 0.04, 3.8, 0.72, 0.08, 0.74, PALETTE.pebble, i * 7, 0.03)

  // Reading Nook under twin broadleaf trees
  for (const tree of BROADLEAF_TREES) broadleaf(v, tree.x, tree.z, tree.height)
  v.box(5.3, 0.52, -8.5, 3.1, 0.16, 0.73, PALETTE.limestone)
  v.box(5.3, 0.92, -8.88, 3.1, 0.71, 0.14, PALETTE.teal)
  for (const x of [3.85, 6.75]) v.box(x, 0.29, -8.53, 0.14, 0.58, 0.63, PALETTE.walnut)
  v.box(5.3, 1.22, -9.48, 3.2, 2.44, 0.3, PALETTE.walnut)
  for (let row = 0; row < 4; row += 1) {
    v.box(5.3, 0.43 + row * 0.52, -9.2, 3.2, 0.08, 0.56, PALETTE.oak)
    for (let book = 0; book < 14; book += 1) {
      v.box(
        3.86 + book * 0.22,
        0.69 + row * 0.52,
        -9.13,
        0.12 + (book % 2) * 0.04,
        0.3 + (book % 3) * 0.045,
        0.25,
        [PALETTE.terracotta, PALETTE.teal, PALETTE.limestone, PALETTE.ochre][book % 4]!,
      )
    }
  }
  v.box(7.1, 0.35, -7.9, 0.1, 0.7, 0.1, PALETTE.walnut)
  v.box(7.1, 0.74, -7.9, 0.65, 0.08, 0.65, PALETTE.limestone)
  v.box(7.1, 0.87, -7.9, 0.14, 0.18, 0.14, PALETTE.coral)

  // Campfire Cove
  v.box(13.4, 0.012, 5.35, 6.95, 0.024, 3.1, '#bdb38a')
  for (let i = 0; i < 12; i += 1) {
    const angle = i * Math.PI / 6
    v.box(13.3 + Math.cos(angle) * 0.56, 0.17, 5.18 + Math.sin(angle) * 0.48, 0.27, 0.29, 0.24, i % 3 ? '#9f9982' : '#c0ba9f', { ry: angle })
  }
  for (const angle of [-0.6, 0.6]) v.box(13.3, 0.2, 5.18, 0.18, 0.17, 0.78, PALETTE.walnut, { ry: angle })
  for (const [x, angle] of [[12.0, Math.PI * 0.75], [14.6, -Math.PI * 0.75]] as const) {
    v.box(x, 0.5, 6.0, 0.72, 0.12, 0.65, PALETTE.coral, { ry: angle })
    v.box(x - Math.sin(angle) * 0.3, 0.9, 6.0 - Math.cos(angle) * 0.3, 0.7, 0.75, 0.12, PALETTE.limestone, { ry: angle })
    for (const side of [-0.25, 0.25]) v.box(x + side, 0.25, 6.0, 0.06, 0.5, 0.6, PALETTE.walnut)
  }
  // A-frame canvas shelter
  for (let layer = 0; layer < 7; layer += 1) {
    const width = 1.8 - layer * 0.235
    v.box(16.4, 0.12 + layer * 0.24, 5.3, width, 0.245, 2.45, layer % 3 === 0 ? '#c9945d' : '#dfb67d')
  }
  v.box(16.4, 0.65, 6.54, 0.69, 1.06, 0.025, PALETTE.walnut)
  v.box(16.4, 0.08, 6.65, 0.8, 0.08, 0.3, PALETTE.limestone)
  for (const x of [15.42, 17.35]) {
    v.box(x, 0.08, 6.5, 0.07, 0.16, 0.07, PALETTE.metal)
    v.box((x + 16.4) / 2, 0.6, 6.5, 0.025, 1.48, 0.025, PALETTE.plaster, { rz: x < 16 ? -0.7 : 0.7 })
  }
  // BBQ grill, cooler & picnic blanket
  v.box(10.6, 0.61, 5.02, 0.9, 0.43, 0.8, PALETTE.slate)
  for (const x of [10.25, 10.95]) v.box(x, 0.26, 5.02, 0.085, 0.52, 0.65, PALETTE.metal)
  for (let bar = 0; bar < 7; bar += 1) v.box(10.24 + bar * 0.12, 0.845, 5.02, 0.035, 0.035, 0.75, PALETTE.metal)
  for (let food = 0; food < 3; food += 1) v.box(10.34 + food * 0.25, 0.9, 5.01, 0.14, 0.08, 0.4, '#c78c62')
  v.box(10.1, 0.75, 5.6, 0.03, 0.5, 0.11, PALETTE.metal, { rz: -0.3 })
  v.box(11.15, 0.22, 5.8, 0.47, 0.44, 0.6, PALETTE.teal)
  v.box(11.15, 0.47, 5.8, 0.51, 0.08, 0.64, PALETTE.plaster)
  v.box(14.9, 0.1, 4.12, 1.1, 0.05, 0.6, PALETTE.blush)
  v.box(15.17, 0.17, 4.12, 0.26, 0.12, 0.57, PALETTE.limestone)

  // Coastal wildflowers & scattered accent planters
  for (let i = 0; i < 13; i += 1) {
    const x = 9.8 + (i * 0.61 % 7.2)
    const z = i % 2 ? 6.8 : -9.7
    v.box(x, 0.1, z, 0.25, 0.17, 0.2, PALETTE.clover)
    if (i % 3) v.box(x, 0.28, z, 0.13, 0.19, 0.12, PALETTE.leafBright)
  }
  for (const [x, z] of [[-0.7, 5.8], [8.8, 1.6], [8.8, 2.6]] as const) v.planter(x, 0, z, 0.66)

  // Swaying coastal palms
  for (const tree of TREES) palm(v, tree.x, tree.z, tree.height, tree.lean)

  // Warm coastal path lanterns
  for (const post of LAMP_POSTS) {
    v.box(post.x, 0.56, post.z, 0.065, 1.1, 0.065, PALETTE.slate)
    v.box(post.x, 1.2, post.z, 0.34, 0.3, 0.34, PALETTE.slate)
    lamps.box(post.x, 1.2, post.z + 0.01, 0.26, 0.21, 0.35, PALETTE.lantern)
    v.box(post.x, 1.38, post.z, 0.42, 0.07, 0.42, PALETTE.slate)
  }
}
