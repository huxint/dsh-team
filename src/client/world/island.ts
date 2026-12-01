import { Group, MeshBasicMaterial } from 'three'
import { LAND, PLINTH, type Station } from './blueprint.ts'
import { buildClubhouse, buildGreenhouse, buildStudio } from './buildings.ts'
import { createVoxelMaterial, PALETTE } from './palette.ts'
import { buildBeach, buildCourt, buildGardenAndCove, buildPool } from './scenery.ts'
import { buildTerrain } from './terrain.ts'
import { Voxels } from './voxels.ts'

export interface Island {
  readonly group: Group
  readonly upper: Group
  readonly desks: Group
  readonly lights: Group
  readonly maxX: number
  readonly minX: number
  readonly west: number
}

/**
 * Orchestrates Tideline Atelier's static voxel diorama from the single-source-of-truth blueprint.
 * Shares one tactile voxel material across terrain, studio, and terrace so draw calls stay low
 * and `disposeObjects(island.group)` cleanly releases every GPU resource exactly once.
 */
export function createIsland(stations: readonly Station[]): Island {
  const group = new Group()
  group.name = 'tideline-island'
  const upper = new Group()
  upper.name = 'terrace'
  const desks = new Group()
  desks.name = 'workstations'
  const lights = new Group()
  lights.name = 'island-lights'

  const ground = new Voxels()
  const deck = new Voxels()
  const work = new Voxels()
  const glazing = new Voxels()
  const lamps = new Voxels()

  const workstations = stations.filter(station => station.activity === 'work')
  const west = Math.min(LAND.minX, ...workstations.map(station => station.position.x - 1.6))

  buildTerrain(ground, glazing, lamps, west)
  buildPool(ground)
  buildClubhouse(ground, deck, lamps)
  buildBeach(ground)
  buildCourt(ground)
  buildGreenhouse(ground, glazing)
  buildStudio(work, lamps, workstations, west)
  buildGardenAndCove(ground, lamps)

  const sharedMaterial = createVoxelMaterial()
  const lampMaterial = new MeshBasicMaterial({ color: PALETTE.lantern })
  const glassMaterial = new MeshBasicMaterial({ transparent: true, opacity: 0.22, depthWrite: false })

  lights.add(lamps.build('lanterns', lampMaterial))
  group.add(ground.build('island-voxels', sharedMaterial), upper, desks, lights)

  const glassMesh = glazing.build('island-glazing', glassMaterial)
  glassMesh.castShadow = false
  glassMesh.receiveShadow = false
  glassMesh.renderOrder = 2
  group.add(glassMesh)

  upper.add(deck.build('terrace-voxels', sharedMaterial))
  desks.add(work.build('desk-voxels', sharedMaterial))

  return {
    group,
    upper,
    desks,
    lights,
    minX: Math.min(PLINTH.minX, west - 1.7),
    maxX: PLINTH.maxX,
    west,
  }
}
