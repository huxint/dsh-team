import {
  BufferGeometry, Color, Float32BufferAttribute, Group, Matrix4, Mesh, MeshBasicMaterial, Object3D,
  ShaderMaterial, Uniform, Vector3,
} from 'three'
import type { TeamTaskStatus } from '../../contract.ts'
import {
  FLOOR_HEIGHT, LAND, lighthouseAnchor, PLINTH, POOL, POOL_LEVEL, SEA_LEVEL,
} from './blueprint.ts'
import type { Daylight, SkyPalette } from './daylight.ts'
import { PALETTE } from './palette.ts'
import type { WorldSimulation } from './simulation.ts'
import { MovingVoxels, Voxels } from './voxels.ts'

/** Fullscreen clip-space sky gradient backdrop (works cleanly under OrthographicCamera at 1 draw call). */
function createSkyBackdrop(): Mesh<BufferGeometry, ShaderMaterial> {
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))
  const material = new ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: {
      uZenith: new Uniform(new Color('#bdd9e0')),
      uHorizon: new Uniform(new Color('#edf0e5')),
      uGlow: new Uniform(new Color('#ffe7bd')),
      uDusk: new Uniform(0),
      uNight: new Uniform(0),
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = position.xy * 0.5 + 0.5;
        gl_Position = vec4(position.xy, 0.9999, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uZenith;
      uniform vec3 uHorizon;
      uniform vec3 uGlow;
      uniform float uDusk;
      uniform float uNight;
      varying vec2 vUv;
      void main() {
        float h = clamp(vUv.y, 0.0, 1.0);
        float curve = smoothstep(0.0, 0.92, h);
        vec3 col = mix(uHorizon, uZenith, pow(curve, 0.85));
        // Subtle warm coastal horizon band at dusk/dawn and faint zenith depth at night
        float band = exp(-pow((h - 0.36) * 3.1, 2.0));
        col += uGlow * band * (0.05 + uDusk * 0.22) * (1.0 - uNight * 0.7);
        // Gentle radial vignette framing the diorama softly
        vec2 c = vUv - vec2(0.5, 0.48);
        float vig = 1.0 - dot(c, c) * (0.14 + uNight * 0.16);
        col *= clamp(vig, 0.78, 1.0);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  })
  const mesh = new Mesh(geometry, material)
  mesh.name = 'sky-backdrop'
  mesh.frustumCulled = false
  mesh.renderOrder = -1000
  return mesh
}

function water(
  rectangles: readonly (readonly [number, number, number, number])[],
  level: number,
  pool: boolean,
  west: number,
): Mesh<BufferGeometry, ShaderMaterial> {
  const positions: number[] = []
  for (const [x1, x2, z1, z2] of rectangles) {
    positions.push(x1, level, z1, x1, level, z2, x2, level, z2, x1, level, z1, x2, level, z2, x2, level, z1)
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.computeVertexNormals()
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      time: new Uniform(0),
      daylight: new Uniform(1),
      dusk: new Uniform(0),
      pool: new Uniform(pool ? 1 : 0),
      landBounds: new Uniform([west, LAND.maxX, LAND.minZ, LAND.maxZ]),
    },
    vertexShader: `
      varying vec3 world;
      void main() {
        world = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float time;
      uniform float daylight;
      uniform float dusk;
      uniform float pool;
      uniform vec4 landBounds;
      varying vec3 world;
      void main() {
        vec2 p = world.xz;
        float swell = sin(p.x * 1.6 + p.y * 1.15 + time * 0.78) * sin(p.y * 2.0 - time * 0.58);
        float caustic = pow(max(0.0, sin(p.x * 5.6 + sin(p.y * 2.8 + time)) * sin(p.y * 4.8 - time * 0.68)), 10.0);
        float glint = pow(max(0.0, sin(p.x * 3.1 + p.y * 4.1 + time) * sin(p.x * 1.4 - p.y * 2.1 - time * 0.5)), 24.0);

        // Signed distance outside island coast for shallows color & animated foam rim
        float dx = max(max(landBounds.x - p.x, 0.0), p.x - landBounds.y);
        float dz = max(max(landBounds.z - p.y, 0.0), p.y - landBounds.w);
        float shoreDist = length(vec2(dx, dz));
        float shallow = (1.0 - pool) * exp(-shoreDist * 0.68);
        float foamWave = sin(shoreDist * 7.5 - time * 1.9 + sin(p.x * 1.8 + p.y * 1.4) * 1.4);
        float foam = (1.0 - pool) * smoothstep(0.92, 0.05, shoreDist) * smoothstep(0.32, 0.85, foamWave) * 0.28;

        vec3 deepSea = mix(vec3(0.14, 0.48, 0.57), vec3(0.27, 0.67, 0.69), shallow);
        vec3 poolCol = vec3(0.24, 0.70, 0.74);
        vec3 base = mix(deepSea, poolCol, pool);

        vec3 c = base + swell * 0.032 + caustic * 0.14 + glint * 0.22 + vec3(foam);
        // Warm golden dusk reflection across water surface
        c = mix(c, c + vec3(0.24, 0.12, 0.05) * (0.28 + glint * 0.8), dusk * 0.55);
        c *= mix(vec3(0.26, 0.42, 0.66), vec3(1.0), daylight);
        gl_FragColor = vec4(c, mix(0.88, 0.70, pool));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  })
  const mesh = new Mesh(geometry, material)
  mesh.name = pool ? 'pool-water' : 'sea-water'
  mesh.renderOrder = 3
  return mesh
}

const BOARD_COLUMNS: readonly { status: TeamTaskStatus; x: number; color: string }[] = [
  { status: 'pending', x: -6.18, color: PALETTE.pending },
  { status: 'in_progress', x: -4.5, color: PALETTE.active },
  { status: 'completed', x: -2.82, color: PALETTE.completed },
]

export class Environment {
  readonly group = new Group()
  readonly skyBackdrop = createSkyBackdrop()
  sea = water(
    [
      [PLINTH.minX + 0.08, LAND.minX, PLINTH.minZ + 0.08, PLINTH.maxZ - 0.08],
      [LAND.maxX, PLINTH.maxX - 0.08, PLINTH.minZ + 0.08, PLINTH.maxZ - 0.08],
      [LAND.minX, LAND.maxX, PLINTH.minZ + 0.08, LAND.minZ],
      [LAND.minX, LAND.maxX, LAND.maxZ, PLINTH.maxZ - 0.08],
    ],
    SEA_LEVEL,
    false,
    LAND.minX,
  )
  readonly pool = water([[POOL.minX + 0.08, POOL.maxX - 0.08, POOL.minZ + 0.08, POOL.maxZ - 0.08]], POOL_LEVEL, true, LAND.minX)
  readonly moving = new MovingVoxels(1400, 'island-life')
  readonly glass = new MovingVoxels(24, 'lift-glass', new MeshBasicMaterial({ color: PALETTE.glass, transparent: true, opacity: 0.2, depthWrite: false }))
  readonly beacon = new MovingVoxels(24, 'lighthouse-beacon', new MeshBasicMaterial({ color: '#ffeaad', transparent: true, opacity: 0.22, depthWrite: false }))
  readonly sky = new MovingVoxels(320, 'sky', new MeshBasicMaterial())
  private readonly boat = new Object3D()
  private readonly frame = new Matrix4()
  private oceanMinX = PLINTH.minX
  private west = LAND.minX

  constructor() {
    const windows = new Voxels()
    for (const x of [7.3, 8.7]) windows.box(x, 2.2, -2, 0.04, 4.3, 1.42, PALETTE.glass)
    windows.box(8, 2.2, -2.7, 1.42, 4.3, 0.04, PALETTE.glass)
    const glazing = windows.build('lift-windows', new MeshBasicMaterial({ transparent: true, opacity: 0.14, depthWrite: false }))
    glazing.castShadow = false
    glazing.receiveShadow = false
    this.glass.mesh.castShadow = false
    this.glass.mesh.renderOrder = 4
    this.beacon.mesh.castShadow = false
    this.beacon.mesh.receiveShadow = false
    this.beacon.mesh.renderOrder = 5
    this.sky.mesh.castShadow = false
    this.sky.mesh.receiveShadow = false
    this.group.add(this.skyBackdrop, this.sea, this.pool, this.moving.mesh, this.glass.mesh, this.beacon.mesh, this.sky.mesh, glazing)
  }

  setBounds(minX: number, west = LAND.minX): void {
    this.west = west
    if (minX === this.oceanMinX) return
    this.oceanMinX = minX
    this.sea.removeFromParent()
    this.sea.geometry.dispose()
    this.sea.material.dispose()
    this.sea = water(
      [
        [minX + 0.08, LAND.minX, PLINTH.minZ + 0.08, PLINTH.maxZ - 0.08],
        [LAND.maxX, PLINTH.maxX - 0.08, PLINTH.minZ + 0.08, PLINTH.maxZ - 0.08],
        [LAND.minX, LAND.maxX, PLINTH.minZ + 0.08, LAND.minZ],
        [LAND.minX, LAND.maxX, LAND.maxZ, PLINTH.maxZ - 0.08],
      ],
      SEA_LEVEL,
      false,
      west,
    )
    this.group.add(this.sea)
  }

  update(simulation: WorldSimulation, light: Daylight, skyPalette: SkyPalette, cutaway: boolean): void {
    const time = simulation.seconds

    // Sync sky gradient uniforms
    this.skyBackdrop.material.uniforms.uZenith!.value.copy(skyPalette.zenith)
    this.skyBackdrop.material.uniforms.uHorizon!.value.copy(skyPalette.horizon)
    this.skyBackdrop.material.uniforms.uDusk!.value = light.dusk
    this.skyBackdrop.material.uniforms.uNight!.value = light.night ? 1 : 0

    // Sync water shaders
    for (const surface of [this.sea, this.pool]) {
      surface.material.uniforms.time!.value = time
      surface.material.uniforms.daylight!.value = light.light
      surface.material.uniforms.dusk!.value = light.dusk
    }

    const v = this.moving
    v.begin()

    // 1. Live 3D Shared Task Board Wall cards (synced to native `agentTeam.tasks`)
    this.drawTaskWall(v, simulation, time)

    // 2. Live Working Desk monitor activity & hovering work sparks
    this.drawWorkingDesks(v, simulation, time)

    // 3. 3D Message Courier arcs in flight between sender and recipient
    this.drawCouriers(v, simulation)

    // 4. Sweeping luminous Tideline Lighthouse beacon (rendered in translucent glow pass)
    this.drawLighthouseBeacon(light, time)

    // 5. Panoramic Glass Elevator cab & doors
    const lift = simulation.elevator
    v.box(undefined, 8, lift.y - 0.065, -2, 1.34, 0.13, 1.34, '#5e928f')
    v.box(undefined, 8, lift.y + 1.13, -2, 1.34, 0.1, 1.34, '#e0ede0')
    v.box(undefined, 8, lift.y + 0.62, -2.64, 1.25, 1.18, 0.055, '#8cb8ad')
    v.box(undefined, 8, lift.y + 0.58, -2.58, 1.2, 0.035, 0.07, PALETTE.limestone)
    v.box(undefined, 8, (lift.y + 1.2 + 4.45) / 2, -2.5, 0.025, Math.max(0.01, 4.45 - lift.y - 1.2), 0.025, PALETTE.slateSoft)
    this.glass.begin()
    for (const y of [0, FLOOR_HEIGHT]) {
      const open = Math.abs(lift.y - y) < 0.05 ? lift.doors : 0
      for (const side of [-1, 1]) {
        const x = 8 + side * (0.33 + open * 0.57)
        this.glass.box(undefined, x, y + 0.55, -1.285, 0.64, 1.08, 0.06, PALETTE.glass)
        v.box(undefined, x + side * 0.3, y + 0.55, -1.275, 0.035, 1.08, 0.065, '#5e908a')
      }
    }
    this.glass.end()

    // 6. Resident activity props (basketball, watering drops, swim ripples)
    for (const actor of simulation.residents.values()) {
      if (actor.motion === 'play') {
        const bounce = (time * 1.3 + actor.phase) % 1
        const height = 0.19 + 1.84 * bounce * (1 - bounce)
        v.box(undefined, actor.position.x - 0.43, actor.position.y + height, actor.position.z - 0.12, 0.24, 0.24, 0.24, '#d18850', 0, time * 2)
        v.box(undefined, actor.position.x - 0.43, actor.position.y + height + 0.125, actor.position.z - 0.12, 0.035, 0.012, 0.245, PALETTE.walnut, 0, time * 2)
      }
      if (actor.motion === 'garden') {
        for (let drop = 0; drop < 5; drop += 1) {
          const age = (time * 4 + drop / 5) % 1
          v.box(undefined, actor.position.x - 0.65 - age * 0.3, 0.72 - age * age * 0.23, actor.position.z + 0.27 + Math.sin(drop) * 0.025, 0.03, 0.04, 0.03, '#9ad9d6')
        }
      }
      if (actor.motion !== 'pool' && actor.motion !== 'sea' && actor.motion !== 'swim') continue
      for (let i = 0; i < 7; i += 1) {
        const angle = i * Math.PI * 2 / 7
        const spread = 0.32 + (time * 0.55 + i * 0.09) % 0.75
        v.box(undefined, actor.position.x + Math.sin(angle) * spread, actor.position.y + 0.018, actor.position.z + Math.cos(angle) * spread,
          0.1, 0.018, 0.06, PALETTE.foam, 0, angle)
      }
    }

    // 7. Treadmill belts (hidden during 1F cutaway)
    let lanes = 0
    for (const actor of simulation.residents.values()) {
      if (actor.motion === 'run') lanes |= actor.destination.id === 'run-0' ? 1 : actor.destination.id === 'run-1' ? 2 : 0
    }
    if (!cutaway) {
      for (let lane = 0; lane < 2; lane += 1) {
        const running = (lanes & (1 << lane)) !== 0
        for (let i = 0; i < 8; i += 1) {
          const shift = running ? time * 1.3 : 0
          v.box(undefined, 4 + lane * 2, FLOOR_HEIGHT + 0.24, -5.08 + (i * 0.2 + shift) % 1.55, 0.78, 0.018, 0.025, '#829390')
        }
      }
    }

    // 8. Coastal shoreline foam wavelets
    for (let i = 0; i < 34; i += 1) {
      const x = -9 + i * 0.77
      if (x > 4.5 && x < 6.5) continue
      v.box(undefined, x, SEA_LEVEL + 0.022, 7.45 + Math.sin(time * 0.58 + i * 0.32) * 0.09, 0.42 + Math.sin(time + i) * 0.1, 0.02, 0.036, PALETTE.foam)
    }

    // 9. Bobbing coastal sailboat
    this.boat.position.set(2.9, SEA_LEVEL + 0.04 + Math.sin(time * 0.7) * 0.035, 8.75)
    this.boat.rotation.set(0, -0.24, Math.sin(time * 0.75) * 0.025)
    this.boat.updateMatrix()
    this.frame.copy(this.boat.matrix)
    v.box(this.frame, 0, 0, 0, 0.7, 0.19, 1.5, PALETTE.terracotta)
    v.box(this.frame, 0, 0.12, 0, 0.9, 0.13, 1.8, PALETTE.plaster)
    v.box(this.frame, 0, 0.21, 0, 0.61, 0.09, 1.32, PALETTE.teal)
    for (const z of [-0.45, 0.35]) v.box(this.frame, 0, 0.27, z, 0.68, 0.09, 0.2, PALETTE.oak)
    v.box(this.frame, 0, 1.02, -0.2, 0.065, 1.6, 0.065, PALETTE.cedar)
    for (let i = 0; i < 7; i += 1) {
      v.box(this.frame, 0.04, 0.62 + i * 0.15, -0.22 + (7 - i) * 0.052, 0.045, 0.15, (7 - i) * 0.104, i < 2 ? PALETTE.terracotta : PALETTE.plaster)
    }

    // 10. Soaring seagulls
    for (let i = 0; i < 3; i += 1) {
      const angle = time * 0.12 + i * 2.3
      const x = Math.sin(angle) * (8 + i * 1.5)
      const z = -5 + Math.cos(angle) * 5
      const y = 6.2 + Math.sin(time * 0.4 + i) * 0.18 + i * 0.4
      v.box(undefined, x, y, z, 0.12, 0.1, 0.28, PALETTE.plaster, 0, -angle)
      for (const side of [-1, 1]) {
        v.box(undefined, x + side * 0.22, y + Math.sin(time * 4 + i) * 0.05, z, 0.34, 0.045, 0.14, PALETTE.plaster, 0, -angle, side * Math.sin(time * 4 + i) * 0.18)
      }
    }

    // 11. BBQ smoke & Campfire flames
    for (let i = 0; i < 5; i += 1) {
      const age = (time * 0.4 + i * 0.2) % 1
      v.box(undefined, 10.6 + age * 0.3, 1.05 + age * 1.45, 5.01 + Math.sin(age * 3) * 0.1, 0.11 + age * 0.1, 0.11 + age * 0.1, 0.11 + age * 0.1, light.night ? '#5c7275' : '#cdd2c2')
    }
    if (light.light < 0.6 || simulation.occupancy('camp') > 0) {
      for (let i = 0; i < 6; i += 1) {
        const angle = i * Math.PI / 3
        const height = 0.22 + (Math.sin(time * 6 + i * 3) + 1) * 0.12
        v.box(undefined, 13.3 + Math.sin(angle) * 0.15, 0.32 + height / 2, 5.18 + Math.cos(angle) * 0.15, 0.12, height, 0.12, i % 2 ? '#efae50' : '#d67448')
      }
    }
    v.end()

    // Celestial sky voxels (cleanly elevated high-arc sun/moon, layered drifting clouds, twinkling stars)
    this.drawSky(light, time)
  }

  private drawTaskWall(v: MovingVoxels, simulation: WorldSimulation, time: number): void {
    const faceZ = -9.285
    for (const column of BOARD_COLUMNS) {
      const colTasks = simulation.tasks.filter(task => task.status === column.status).slice(0, 4)
      for (let row = 0; row < colTasks.length; row += 1) {
        const task = colTasks[row]!
        const y = 2.24 - row * 0.3
        const pulse = column.status === 'in_progress' && time > 0 ? Math.sin(time * 3.4 + row * 1.3) * 0.012 : 0
        const blocked = task.status === 'pending' && !task.ready
        const hasWarning = task.writeScopeWarnings.length > 0
        // Card body
        v.box(undefined, column.x, y, faceZ + pulse, 1.36, 0.23, 0.04, PALETTE.plaster)
        // Vivid status stripe on left edge
        v.box(undefined, column.x - 0.55, y, faceZ + 0.014 + pulse, 0.22, 0.23, 0.036, column.color)
        // Crisp stylized miniature text lines
        v.box(undefined, column.x + 0.02, y + 0.042, faceZ + 0.025 + pulse, 0.72, 0.035, 0.014, PALETTE.slateSoft)
        v.box(undefined, column.x - 0.1, y - 0.042, faceZ + 0.025 + pulse, 0.48, 0.028, 0.014, PALETTE.metal)
        // Coral alert diamond for blocked dependencies or overlapping write scopes
        if (blocked || hasWarning) {
          v.box(undefined, column.x + 0.55, y, faceZ + 0.028 + pulse, 0.11, 0.11, 0.028, PALETTE.alert, 0, 0, Math.PI / 4)
        }
      }
    }
  }

  private drawWorkingDesks(v: MovingVoxels, simulation: WorldSimulation, time: number): void {
    for (const actor of simulation.residents.values()) {
      if (!actor.member.running || actor.motion !== 'work') continue
      const { x, z } = actor.destination.position
      const isLeader = actor.member.seat < 0 || actor.member.mode === 'leader'
      const glow = isLeader ? PALETTE.ochre : PALETTE.active
      const bob = time > 0 ? Math.sin(time * 3.2 + actor.phase) * 0.055 : 0
      const spin = time * 1.4 + actor.phase

      // Live glowing code bars on the active desk monitor
      if (isLeader) {
        for (const side of [-0.42, 0.42]) {
          for (let line = 0; line < 3; line += 1) {
            const w = 0.24 + ((line + Math.floor(time * 2)) % 3) * 0.09
            v.box(undefined, x + side, 1.5 - line * 0.09, z - 0.916, w, 0.032, 0.014, line === 0 ? PALETTE.lantern : '#b6f1e6', 0, -side * 0.26)
          }
        }
      } else {
        for (let line = 0; line < 3; line += 1) {
          const w = 0.26 + ((line + Math.floor(time * 2 + actor.phase)) % 3) * 0.11
          v.box(undefined, x - 0.08, 1.54 - line * 0.095, z - 0.922, w, 0.036, 0.016, line === 0 ? '#d8fff4' : glow)
        }
      }

      // Subtle floating status crystal cleanly hovering over the active workstation
      v.box(undefined, x, 1.98 + bob, z - 0.98, 0.13, 0.13, 0.13, glow, 0.65, spin, 0.65)
    }
  }

  private drawCouriers(v: MovingVoxels, simulation: WorldSimulation): void {
    for (const courier of simulation.couriers) {
      const p = Math.min(1, Math.max(0, courier.elapsed / courier.duration))
      const span = Math.hypot(courier.to.x - courier.from.x, courier.to.z - courier.from.z)
      const arc = Math.max(2.1, Math.min(5.2, span * 0.34))
      const sample = (t: number): [number, number, number] => [
        courier.from.x + (courier.to.x - courier.from.x) * t,
        courier.from.y + (courier.to.y - courier.from.y) * t + Math.sin(t * Math.PI) * arc,
        courier.from.z + (courier.to.z - courier.from.z) * t,
      ]
      const [x, y, z] = sample(p)
      const [nx, ny, nz] = sample(Math.min(1, p + 0.04))
      const yaw = Math.atan2(nx - x, nz - z)
      const pitch = -Math.atan2(ny - y, Math.hypot(nx - x, nz - z) || 1)
      // Glowing voxel courier envelope / paper-plane
      v.box(undefined, x, y, z, 0.28, 0.07, 0.36, PALETTE.plaster, pitch, yaw)
      v.box(undefined, x, y + 0.045, z, 0.2, 0.04, 0.22, courier.color, pitch, yaw)
      // Trailing sparkle motes along the parabola
      for (let trail = 1; trail <= 3; trail += 1) {
        const tp = p - trail * 0.055
        if (tp < 0) continue
        const [tx, ty, tz] = sample(tp)
        const s = 0.11 - trail * 0.022
        v.box(undefined, tx, ty, tz, s, s, s, trail === 1 ? PALETTE.lantern : courier.color, 0.5, tp * 8, 0.5)
      }
    }
  }

  private drawLighthouseBeacon(light: Daylight, time: number): void {
    this.beacon.begin()
    if (light.light < 0.72) {
      const { x, z } = lighthouseAnchor(this.west)
      const lanternY = 3.08
      const sweep = time * 0.65 + 0.9
      const strength = 1 - light.light / 0.72
      // Soft glowing halo around lantern room + tapered translucent coastal light cones
      this.beacon.box(undefined, x, lanternY, z, 0.96, 0.84, 0.96, PALETTE.beacon)
      for (const dir of [-1, 1]) {
        const angle = sweep + (dir < 0 ? Math.PI : 0)
        for (let seg = 1; seg <= 4; seg += 1) {
          const dist = 0.45 + seg * 0.85
          const spread = (0.24 + seg * 0.2) * (0.7 + strength * 0.35)
          this.beacon.box(
            undefined,
            x + Math.sin(angle) * dist,
            lanternY - seg * 0.06,
            z + Math.cos(angle) * dist,
            spread,
            spread * 0.62,
            0.96,
            seg <= 2 ? PALETTE.beacon : PALETTE.lantern,
            0,
            angle,
          )
        }
      }
    }
    this.beacon.end()
  }

  private drawSky(light: Daylight, time: number): void {
    this.sky.begin()
    const celestial = (position: Vector3, moon: boolean): void => {
      if (position.y < -0.5) return
      const size = moon ? 0.22 : 0.25
      const cx = position.x * 0.42 + 7.2
      const cy = 5.4 + Math.min(1, Math.max(0, position.y / 21)) * 2.1
      const cz = -12.6
      for (let x = -2; x <= 2; x += 1) {
        for (let y = -2; y <= 2; y += 1) {
          for (let z = -2; z <= 2; z += 1) {
            if (x * x + y * y + z * z > 5) continue
            const paint = moon
              ? (z >= 1 && (x + y) % 3 === 0 ? '#cdd9d2' : '#f2f0d6')
              : (y > 0 ? '#ffe5a3' : '#f5c77a')
            this.sky.box(undefined, cx + x * size, cy + y * size, cz + z * size, size, size, size, paint)
          }
        }
      }
    }
    celestial(light.sun, false)
    celestial(light.moon, true)

    // Crisp twinkling night stars
    if (light.light < 0.45) {
      for (let i = 0; i < 56; i += 1) {
        const sx = Math.sin(i * 127.1) * 26 + 3
        const sy = 6.2 + (Math.sin(i * 311.7) * 0.5 + 0.5) * 14
        const sz = -17 - (i % 5)
        const twinkle = time > 0 ? 0.8 + Math.sin(time * 2.4 + i * 1.7) * 0.25 : 1
        const size = (0.04 + (i % 3) * 0.016) * twinkle
        this.sky.box(undefined, sx, sy, sz, size, size, size, i % 4 === 0 ? '#ffe9be' : '#cbe6ee')
      }
    }

    // Layered softly drifting coastal clouds
    const cloudColor = light.night ? '#2c4760' : light.dusk > 0.35 ? '#f5d9c6' : '#fbfaf2'
    const cloudShadow = light.night ? '#233b52' : light.dusk > 0.35 ? '#e8bfa9' : '#ebeae0'
    for (let cloud = 0; cloud < 5; cloud += 1) {
      const baseX = -13 + cloud * 7.8 + Math.sin(time * 0.018 + cloud * 1.4) * 0.8
      const baseY = 7.8 + (cloud % 3) * 0.75
      const baseZ = -11.8 - (cloud % 3) * 2.2
      for (let puff = 0; puff < 4; puff += 1) {
        const py = baseY + (puff === 1 || puff === 2 ? 0.22 : 0)
        this.sky.box(undefined, baseX + puff * 0.62, py, baseZ, 1.05, 0.46 + (puff % 2) * 0.18, 0.75, puff === 0 ? cloudShadow : cloudColor)
      }
    }
    this.sky.end()
  }
}
