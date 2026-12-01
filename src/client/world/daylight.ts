import { Color, MathUtils, Vector3 } from 'three'

export interface Daylight {
  readonly sun: Vector3
  readonly moon: Vector3
  readonly light: number
  readonly dusk: number
  readonly night: boolean
  readonly altitude: number
}

export interface SkyPalette {
  readonly zenith: Color
  readonly horizon: Color
  readonly fog: Color
  readonly sunColor: Color
  readonly hemiSky: Color
  readonly hemiGround: Color
}

export function daylight(hour: number): Daylight {
  const angle = (hour - 6) / 24 * Math.PI * 2
  const altitude = Math.sin(angle)
  const sun = new Vector3(-Math.cos(angle) * 20, altitude * 21, -13)
  const moon = new Vector3(-sun.x, -sun.y, -13)
  const light = MathUtils.smoothstep(altitude, -0.15, 0.45)
  const dusk = Math.max(0, 1 - Math.abs(altitude) / 0.45)
  return { sun, moon, light, dusk, night: altitude < -0.12, altitude }
}

const ZENITH_DAY = new Color('#bdd9e0')
const ZENITH_DUSK = new Color('#7f8da6')
const ZENITH_NIGHT = new Color('#0e2038')

const HORIZON_DAY = new Color('#edf0e5')
const HORIZON_DUSK = new Color('#f2bd98')
const HORIZON_NIGHT = new Color('#1d3852')

const SUN_DAY = new Color('#fff3dc')
const SUN_DUSK = new Color('#ffc382')
const MOON_LIGHT = new Color('#9fc5f2')

const HEMI_SKY_DAY = new Color('#dfeef0')
const HEMI_SKY_DUSK = new Color('#f2d0b4')
const HEMI_SKY_NIGHT = new Color('#7299c2')

const HEMI_GROUND_DAY = new Color('#b5a387')
const HEMI_GROUND_DUSK = new Color('#967c6a')
const HEMI_GROUND_NIGHT = new Color('#243849')

/** Backwards-compatible midpoint sky/fog backdrop color. */
export function skyColor(light: number, dusk: number, target = new Color()): Color {
  return target.copy(HORIZON_NIGHT).lerp(HORIZON_DAY, light).lerp(HORIZON_DUSK, dusk * 0.58)
}

/** Computes harmonized zenith/horizon/fog and lighting tints for the current solar phase. */
export function sampleSky(d: Daylight, out: SkyPalette): SkyPalette {
  out.zenith.copy(ZENITH_NIGHT).lerp(ZENITH_DAY, d.light).lerp(ZENITH_DUSK, d.dusk * 0.55)
  out.horizon.copy(HORIZON_NIGHT).lerp(HORIZON_DAY, d.light).lerp(HORIZON_DUSK, d.dusk * 0.72)
  out.fog.copy(out.horizon).lerp(out.zenith, 0.25)
  if (d.night) {
    out.sunColor.copy(MOON_LIGHT)
  } else {
    out.sunColor.copy(SUN_DAY).lerp(SUN_DUSK, Math.min(1, d.dusk * 1.15))
  }
  out.hemiSky.copy(HEMI_SKY_NIGHT).lerp(HEMI_SKY_DAY, d.light).lerp(HEMI_SKY_DUSK, d.dusk * 0.45)
  out.hemiGround.copy(HEMI_GROUND_NIGHT).lerp(HEMI_GROUND_DAY, d.light).lerp(HEMI_GROUND_DUSK, d.dusk * 0.4)
  return out
}
