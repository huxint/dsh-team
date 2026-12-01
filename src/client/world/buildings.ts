import { appearance } from './appearance.ts'
import { FLOOR_HEIGHT, LAND, STAIR_COUNT, TASK_WALL, type Station } from './blueprint.ts'
import { PALETTE } from './palette.ts'
import type { Voxels } from './voxels.ts'

/**
 * Builds the open-air Collaboration Studio:
 * - Zero dense overhead pergola slats obstructing the camera's view of working agents!
 * - Prominent north architectural Kanban Task Board Wall synced live with `agentTeam.tasks`.
 * - Distinct Leader Command Hub (seat 0) + crisp modern teammate workstations.
 * - Automatic west wing extension for large teams (up to 64+ agents).
 */
export function buildStudio(v: Voxels, lamps: Voxels, stations: readonly Station[], west: number): void {
  // Warm oak & travertine studio deck
  v.box(-4.5, -0.04, -5.0, 9.1, 0.1, 8.8, PALETTE.oak)
  for (let x = -8.95; x <= -0.05; x += 0.3) {
    v.box(x, 0.012, -5.0, 0.018, 0.014, 8.75, '#bc9269')
  }
  // Low stone edge curb framing the studio terrace cleanly
  v.box(-4.5, 0.03, -0.62, 9.1, 0.06, 0.16, PALETTE.limestone)

  // Airy studio north colonnade & festoon string lights (100% open sky over desks, zero walkway obstructions!)
  for (const x of [-8.95, -0.18]) {
    v.box(x, 1.58, -9.52, 0.22, 3.16, 0.24, PALETTE.plaster)
    v.box(x, 0.14, -9.52, 0.32, 0.28, 0.32, PALETTE.travertine)
    v.box(x, 3.22, -9.52, 0.3, 0.1, 0.32, PALETTE.cedar)
  }
  v.box(-4.56, 3.1, -9.52, 8.95, 0.16, 0.2, PALETTE.plaster)
  v.box(-4.56, 3.22, -9.52, 9.05, 0.08, 0.28, PALETTE.cedar)
  // Draped festoon light cable from north-east studio pillar across to the clubhouse balcony corner
  for (let i = 0; i < 10; i += 1) {
    const t = i / 9
    const fx = -0.18 + (2.35 - (-0.18)) * t
    const fz = -9.52 + (-6.1 - (-9.52)) * t
    const fy = 3.05 - Math.sin(t * Math.PI) * 0.28
    v.box(fx, fy + 0.03, fz, 0.03, 0.025, 0.48, PALETTE.walnut, { ry: Math.atan2(2.53, 3.42) })
    lamps.box(fx, fy - 0.06, fz, 0.09, 0.11, 0.09, PALETTE.lantern)
  }
  // Draped warm festoon string across the north studio eave over the Task Wall
  for (let i = 0; i < 12; i += 1) {
    const t = (i + 0.5) / 12
    const fx = -8.6 + t * 8.1
    const fy = 3.02 - Math.sin(t * Math.PI) * 0.16
    lamps.box(fx, fy - 0.05, -9.28, 0.085, 0.1, 0.085, PALETTE.lantern)
  }

  // Grand Architectural 3D Task Board Wall (north edge of studio, facing +Z directly at camera)
  const wallCenterX = (TASK_WALL.minX + TASK_WALL.maxX) / 2
  const wallZ = -9.52
  // Warm limestone architectural backing wall + cedar coping
  v.box(wallCenterX, 1.48, wallZ, 7.2, 2.96, 0.26, PALETTE.plaster)
  v.box(wallCenterX, 0.34, wallZ + 0.04, 7.32, 0.68, 0.32, PALETTE.travertine)
  v.box(wallCenterX, 2.98, wallZ, 7.36, 0.12, 0.34, PALETTE.cedar)

  // Kanban board recess frame (x: -7.15..-1.85, y: 0.92..2.72)
  const boardCenterX = -4.5
  v.box(boardCenterX, 1.82, wallZ + 0.16, 5.45, 1.82, 0.08, PALETTE.cedar)
  v.box(boardCenterX, 1.82, wallZ + 0.19, 5.2, 1.62, 0.05, PALETTE.slate)
  // Three crisp Kanban column headers (Pending = amber, In Progress = teal, Completed = mint)
  const colHeaders: readonly [number, string][] = [
    [-6.18, PALETTE.pending],
    [-4.5, PALETTE.active],
    [-2.82, PALETTE.completed],
  ]
  for (const [cx, color] of colHeaders) {
    v.box(cx, 2.51, wallZ + 0.225, 1.5, 0.15, 0.035, color)
    // Subtle dark column tray groove
    v.box(cx, 1.72, wallZ + 0.218, 1.52, 1.32, 0.02, '#354b54')
  }
  // Vertical column dividers
  for (const dx of [-5.34, -3.66]) {
    v.box(dx, 1.82, wallZ + 0.225, 0.045, 1.56, 0.03, PALETTE.slateSoft)
  }
  // Three miniature warm gallery uplights along the top of the Task Board Wall
  for (const lx of [-6.18, -4.5, -2.82]) {
    v.box(lx, 2.86, wallZ + 0.26, 0.28, 0.08, 0.26, PALETTE.ink)
    lamps.box(lx, 2.8, wallZ + 0.32, 0.2, 0.05, 0.14, PALETTE.lantern)
  }

  // Planters nestled safely inside the north Task Wall obstacle flanks
  v.planter(-8.22, 0.02, -9.52, 0.72)
  v.planter(-0.48, 0.02, -9.52, 0.72)

  // Workstations (Index 0 is the Leader Command Hub with dual monitors & warm gold trim)
  for (let i = 0; i < stations.length; i += 1) {
    const station = stations[i]!
    const { x, z } = station.position
    const isLeader = i === 0
    const clothes = appearance(i - 1)

    // Sleek architectural desk legs
    for (const side of [-0.88, 0.88]) {
      for (const depth of [-1.04, -0.49]) {
        v.box(x + side, 0.46, z + depth, 0.085, 0.78, 0.085, isLeader ? PALETTE.slate : PALETTE.plaster)
      }
    }
    // Crossbar & tabletop
    v.box(x, 0.28, z - 0.96, 1.72, 0.06, 0.06, isLeader ? PALETTE.slateSoft : PALETTE.travertine)
    v.box(x, 0.91, z - 0.8, 2.06, 0.13, 0.8, isLeader ? PALETTE.plaster : PALETTE.limestone)
    if (isLeader) {
      // Gold/cedar bevel inlay along the Leader Command Desk front rim
      v.box(x, 0.91, z - 0.395, 2.06, 0.08, 0.03, PALETTE.ochre)
      // Dual curved-feel command monitors
      for (const side of [-0.42, 0.42]) {
        v.box(x + side, 1.07, z - 0.98, 0.16, 0.2, 0.12, PALETTE.slate)
        v.box(x + side, 1.42, z - 0.98, 0.74, 0.56, 0.08, PALETTE.slate, { ry: -side * 0.26 })
        v.box(x + side, 1.42, z - 0.932, 0.64, 0.45, 0.022, side < 0 ? '#5fa8ab' : '#6f9ec0', { ry: -side * 0.26 })
      }
      // Brass command desk lamp on the right corner
      v.box(x + 0.86, 1.02, z - 0.86, 0.16, 0.06, 0.16, PALETTE.ochre)
      v.box(x + 0.86, 1.24, z - 0.88, 0.045, 0.42, 0.045, PALETTE.ochre)
      v.box(x + 0.82, 1.46, z - 0.84, 0.2, 0.1, 0.18, PALETTE.terracotta, { rz: 0.2 })
      lamps.box(x + 0.8, 1.39, z - 0.82, 0.1, 0.06, 0.1, PALETTE.lantern)
    } else {
      // Single clean studio display
      v.box(x, 1.07, z - 0.97, 0.22, 0.2, 0.14, PALETTE.slate)
      v.box(x, 1.42, z - 1.0, 0.86, 0.58, 0.085, PALETTE.slate)
      v.box(x, 1.43, z - 0.946, 0.75, 0.47, 0.024, i % 3 === 0 ? '#6ca8ae' : i % 3 === 1 ? '#7d9db5' : '#b7a690')
      for (let line = 0; line < 4; line += 1) {
        v.box(x - 0.14 + (line % 2) * 0.04, 1.56 - line * 0.09, z - 0.928, 0.3 + (line % 2) * 0.12, 0.032, 0.015, line % 2 ? '#e3ead0' : '#a8ddd2')
      }
    }

    // Keyboard, mouse, personal mug & notebook
    v.box(x - 0.05, 0.995, z - 0.53, 0.58, 0.032, 0.2, PALETTE.slate)
    v.box(x + 0.42, 1.005, z - 0.52, 0.11, 0.05, 0.16, PALETTE.plaster)
    v.box(x - 0.78, 1.08, z - 0.66, 0.15, 0.19, 0.15, clothes.shirt)
    v.box(x - 0.78, 1.185, z - 0.66, 0.1, 0.015, 0.1, PALETTE.walnut)
    if (!isLeader) {
      v.box(x + 0.78, 1.02, z - 0.9, 0.22, 0.07, 0.26, i % 2 ? PALETTE.coral : PALETTE.teal)
    }

    // Ergonomic studio chair
    v.box(x, 0.31, z + 0.06, 0.12, 0.44, 0.12, PALETTE.slate)
    v.box(x, 0.49, z + 0.03, 0.65, 0.12, 0.6, clothes.shirt)
    v.box(x, 0.83, z + 0.3, 0.64, isLeader ? 0.68 : 0.58, 0.13, clothes.shirt)
    if (isLeader) v.box(x, 1.19, z + 0.3, 0.54, 0.08, 0.12, PALETTE.ochre)
    for (const dx of [-0.23, 0.23]) {
      v.box(x + dx, 0.115, z + 0.04, 0.12, 0.12, 0.52, PALETTE.slate)
    }
  }

  // West wing deck extension when >9 agents join the team
  if (west < LAND.minX) {
    v.box((west - 9.5) / 2, -0.04, -4.5, -9.5 - west, 0.1, 10.7, PALETTE.oak)
    for (let x = west + 0.3; x < -9.5; x += 0.35) {
      v.box(x, 0.012, -4.5, 0.014, 0.014, 10.65, PALETTE.cedar)
    }
    v.railing(west + 0.1, -9.6, -9.6, -9.6, 0)
  }
}

/**
 * Builds the two-story Harbor Café & Sky Fitness Pavilion:
 * - Ground floor: fluted terracotta/cedar café bar, espresso station, striped coastal awning, stairs, elevator frame.
 * - Second floor (`upper`, hidden in 1F cutaway): sunlit fitness deck, treadmills, yoga mat, weights, brass observatory telescope.
 */
export function buildClubhouse(v: Voxels, upper: Voxels, lamps: Voxels): void {
  const y = FLOOR_HEIGHT
  v.box(5.5, -0.045, -3.2, 6.3, 0.11, 5.5, PALETTE.oak)
  for (const x of [2.35, 7.12, 8.65]) {
    for (const z of [-6.1, -0.65]) {
      v.box(x, y / 2, z, 0.2, y, 0.2, PALETTE.plaster)
    }
  }

  // Harbor Café back wall & shelves
  v.box(5.1, 1.25, -5.9, 5.5, 2.5, 0.15, PALETTE.teal)
  v.box(5.1, 2.56, -5.9, 5.6, 0.15, 0.19, PALETTE.limestone)
  v.box(5.1, 0.65, -4.15, 3.8, 1.2, 1.5, PALETTE.terracotta)
  v.box(5.1, 1.3, -4.15, 3.96, 0.13, 1.66, PALETTE.plaster)
  for (let x = 3.35; x < 7; x += 0.28) {
    v.box(x, 0.65, -3.39, 0.09, 1.04, 0.05, PALETTE.blush)
  }
  for (const x of [3.7, 5.1, 6.5]) {
    v.box(x, 1.79, -5.65, 0.95, 0.8, 0.18, PALETTE.walnut)
    for (let row = 0; row < 3; row += 1) {
      v.box(x, 1.46 + row * 0.28, -5.52, 1.0, 0.05, 0.46, PALETTE.oak)
      for (let jar = 0; jar < 3; jar += 1) {
        v.box(x - 0.28 + jar * 0.28, 1.58 + row * 0.28, -5.45, 0.15, 0.19, 0.16, [PALETTE.limestone, PALETTE.coral, PALETTE.clover][(row + jar) % 3]!)
      }
    }
  }
  // Espresso machine & pastries
  v.box(6.2, 1.6, -4.35, 0.53, 0.48, 0.5, PALETTE.slate)
  v.box(6.2, 1.6, -4.09, 0.35, 0.19, 0.04, PALETTE.metal)
  v.box(6.2, 1.4, -3.96, 0.17, 0.2, 0.16, PALETTE.plaster)
  for (let i = 0; i < 4; i += 1) {
    v.box(3.8 + i * 0.24, 1.43, -3.9, 0.2, 0.13 + (i % 2) * 0.04, 0.23, i % 2 ? '#c5aa62' : PALETTE.ochre)
  }
  // Striped coastal awning + warm cafe pendant lamps underneath
  for (let i = 0; i < 14; i += 1) {
    v.box(3.3 + i * 0.285, 2.28, -3.65, 0.285, 0.1, 1.16, i % 2 ? PALETTE.plaster : PALETTE.teal, { rx: 0.1 })
  }
  for (const lx of [4.1, 5.1, 6.1]) {
    lamps.box(lx, 2.12, -3.55, 0.12, 0.12, 0.12, PALETTE.lantern)
  }
  v.planter(2.75, 0.08, -1.5, 0.68)

  // 2F Sky Fitness Terrace floor (leaves elevator shaft at [7.25..8.75] x [-2.75..-1.25] open!)
  for (const [x1, x2, z1, z2] of [[2.25, 7.25, -6.25, -0.5], [7.25, 8.75, -6.25, -2.75], [7.25, 8.75, -1.25, -0.5]] as const) {
    upper.box((x1 + x2) / 2, y - 0.13, (z1 + z2) / 2, x2 - x1, 0.26, z2 - z1, PALETTE.limestone)
  }
  for (let x = 2.4; x <= 7.1; x += 0.3) {
    upper.box(x, y + 0.013, -3.4, 0.018, 0.026, 5.45, PALETTE.travertine)
  }
  upper.railing(2.3, -0.57, 8.7, -0.57, y)
  upper.railing(8.65, -2.9, 8.65, -6.15, y)
  upper.railing(2.35, -6.15, 8.65, -6.15, y)
  upper.railing(2.35, -4.65, 2.35, -0.57, y)

  // Treadmills
  for (const x of [4, 6]) {
    upper.box(x, y + 0.11, -4.3, 1.18, 0.22, 1.85, PALETTE.slate)
    upper.box(x, y + 0.225, -4.3, 0.82, 0.015, 1.62, PALETTE.slateSoft)
    for (const side of [-0.52, 0.52]) {
      upper.box(x + side, y + 0.64, -4.98, 0.09, 1.1, 0.09, PALETTE.metal)
      upper.box(x + side, y + 0.95, -4.63, 0.09, 0.07, 0.8, PALETTE.slate)
    }
    upper.box(x, y + 1.21, -5.0, 1.12, 0.29, 0.22, PALETTE.slate, { rx: -0.18 })
    upper.box(x, y + 1.25, -4.86, 0.39, 0.15, 0.025, PALETTE.active)
    upper.box(x + 0.38, y + 1.24, -4.855, 0.085, 0.08, 0.035, PALETTE.coral)
  }
  // Dumbbell rack, yoga mat & brass observatory telescope at northwest lookout corner
  upper.box(7.0, y + 0.07, -5.5, 0.7, 0.12, 1.1, PALETTE.teal)
  for (const z of [-5.85, -5.45]) {
    upper.box(7.0, y + 0.25, z, 0.55, 0.09, 0.09, PALETTE.metal)
    for (const side of [-0.25, 0.25]) upper.box(7.0 + side, y + 0.25, z, 0.14, 0.27, 0.27, PALETTE.slate)
  }
  upper.box(3.2, y + 0.03, -1.7, 0.65, 0.04, 1.15, PALETTE.blush)
  upper.box(3.2, y + 0.06, -2.1, 0.6, 0.06, 0.23, PALETTE.coral)

  // Brass observatory telescope overlooking the harbor & lighthouse
  upper.box(2.55, y + 0.42, -5.78, 0.06, 0.84, 0.06, PALETTE.walnut, { rz: 0.14 })
  upper.box(2.68, y + 0.42, -5.65, 0.06, 0.84, 0.06, PALETTE.walnut, { rx: -0.14 })
  upper.box(2.52, y + 0.42, -5.62, 0.06, 0.84, 0.06, PALETTE.walnut, { rz: -0.14 })
  upper.box(2.6, y + 0.92, -5.72, 0.54, 0.15, 0.15, PALETTE.ochre, { ry: 0.45, rz: 0.22 })
  upper.box(2.4, y + 0.98, -5.82, 0.2, 0.2, 0.2, PALETTE.slate, { ry: 0.45, rz: 0.22 })

  upper.planter(8.15, y, -5.65, 0.8)
  upper.planter(2.85, y, -0.9, 0.65)

  // 16-riser architectural staircase (matches `stairHeight(z)` exactly)
  for (let step = 0; step < STAIR_COUNT; step += 1) {
    const height = (step + 1) * y / STAIR_COUNT
    const depth = 5.5 / STAIR_COUNT
    const z = -0.5 - (step + 0.5) * depth
    v.box(1.5, height / 2, z, 1.35, height, depth, PALETTE.limestone)
    v.box(1.5, height + 0.01, z + depth * 0.33, 1.34, 0.025, 0.04, PALETTE.oak)
    if (step % 3 === 0) {
      for (const side of [-0.67, 0.67]) v.box(1.5 + side, height + 0.44, z, 0.055, 0.88, 0.055, PALETTE.plaster)
    }
  }
  v.box(1.75, y - 0.13, -5.95, 1.6, 0.26, 0.65, PALETTE.limestone)
  for (const side of [-0.67, 0.67]) {
    v.box(1.5 + side, y / 2 + 0.94, -3.25, 0.065, 0.065, Math.hypot(5.5, y), PALETTE.cedar, { rx: Math.atan2(y, 5.5) })
  }

  // Panoramic elevator steel shaft frame
  for (const x of [7.25, 8.75]) {
    for (const z of [-2.75, -1.25]) v.box(x, 2.25, z, 0.1, 4.5, 0.1, PALETTE.teal)
    v.box(x, 4.49, -2.0, 0.16, 0.14, 1.6, PALETTE.teal)
  }
  v.box(8.0, 4.49, -2.0, 1.6, 0.15, 1.6, PALETTE.teal)
  for (const level of [0, y]) {
    v.box(8.0, level + 1.18, -1.24, 1.6, 0.12, 0.13, PALETTE.teal)
    v.box(7.35, level + 0.68, -1.14, 0.18, 0.25, 0.07, PALETTE.slate)
    v.box(7.35, level + 0.7, -1.095, 0.07, 0.06, 0.02, PALETTE.lantern)
  }
}

/** Builds the translucent Glass Botanical Conservatory (Greenhouse) in the northeast quadrant. */
export function buildGreenhouse(v: Voxels, glass: Voxels): void {
  v.box(13.8, -0.04, -6.55, 5.9, 0.09, 5.0, PALETTE.oak)
  for (const x of [11.12, 16.47]) {
    for (const z of [-8.84, -6.5, -4.2]) v.box(x, 1.2, z, 0.085, 2.4, 0.085, PALETTE.plaster)
    v.box(x, 2.4, -6.52, 0.12, 0.12, 4.8, PALETTE.plaster)
    glass.box(x, 1.22, -6.52, 0.035, 2.2, 4.5, PALETTE.glass)
  }
  for (const z of [-8.84, -4.2]) {
    v.box(13.8, 3.0, z, 5.58, 0.1, 0.1, PALETTE.plaster)
    v.box(13.8, 2.4, z, 5.5, 0.1, 0.1, PALETTE.plaster)
  }
  for (let x = 11.2; x <= 16.5; x += 1.07) {
    v.box(x, 2.73, -6.52, 0.055, 0.06, 4.7, PALETTE.travertine)
    for (const z of [-8.85, -4.2]) v.box(x, 2.69, z, 0.055, 0.61, 0.065, PALETTE.plaster)
  }
  glass.box(13.8, 2.75, -6.55, 5.35, 0.025, 4.6, '#d9f0e4')
  glass.box(13.8, 1.2, -8.85, 5.35, 2.3, 0.03, PALETTE.glass)

  for (const x of [12.25, 15.3]) {
    v.box(x, 0.22, -6.7, 1.5, 0.44, 3.3, PALETTE.cedar)
    v.box(x, 0.45, -6.7, 1.35, 0.055, 3.15, PALETTE.soil)
    for (let row = 0; row < 6; row += 1) {
      for (const offset of [-0.34, 0.34]) {
        const z = -7.98 + row * 0.5
        v.tintedBox(x + offset, 0.56, z, 0.36, 0.18, 0.3, PALETTE.leaf, row * 7 + (offset > 0 ? 1 : 2), 0.04)
        v.tintedBox(x + offset, 0.71, z, 0.24, 0.18, 0.23, PALETTE.leafBright, row * 11, 0.04)
        if (row % 2 === 0) {
          v.box(x + offset + 0.13, 0.67, z + 0.08, 0.14, 0.12, 0.12, x < 13 ? PALETTE.terracotta : PALETTE.ochre)
        }
      }
    }
  }
  v.box(15.75, 0.11, -4.45, 0.65, 0.2, 0.48, PALETTE.walnut)
  for (let i = 0; i < 4; i += 1) {
    v.box(15.53 + i * 0.15, 0.28, -4.45, 0.12, 0.2, 0.13, i % 2 ? PALETTE.coral : PALETTE.leafBright)
  }
  v.box(11.46, 0.15, -4.55, 0.32, 0.3, 0.32, PALETTE.teal)
  v.box(11.36, 0.8, -4.53, 0.07, 1.3, 0.07, PALETTE.walnut, { rz: -0.15 })
  v.box(11.28, 0.19, -4.53, 0.22, 0.3, 0.055, PALETTE.metal, { rz: -0.15 })
}
