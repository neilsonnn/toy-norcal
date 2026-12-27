import type { View } from './catalog'

// Direction to the Autoroad daylight source, shared with projected fire and smoke shadows.
export const sunDirection = [0.17101007, 0.8660254, 0.4698463] as const

export type Placement = {
  name: string
  x: number
  z: number
  scale: number
  yaw: number
  y?: number
}

const number = (n: number) => String(n).padStart(2, '0')
const tree = (name: string, x: number, z: number, scale: number, yaw: number): Placement =>
  ({ name, x, z, scale, yaw })
const square = (id: number, x: number, z: number, scale: number, yaw: number, group = false): Placement =>
  ({ name: (group ? 'Rocks' : 'Rock') + '_Square_l_' + number(id), x, z, scale, yaw })
const block = (id: number, x: number, z: number, scale: number, yaw: number, sink = 0): Placement =>
  ({ name: 'Rock_Block_m_' + number(id), x, z, scale, yaw, y: -sink })
const chips = (id: number, x: number, z: number, scale: number, yaw: number): Placement =>
  ({ name: 'Rock_Blocks_s_' + number(id), x, z, scale, yaw })

export const poolRadius = 1.56
export const waterY = 1.12
export type Basin = { radius: number; height: number; islandRadius?: number; openSky?: boolean }
export const wellPool: Basin = { radius: poolRadius, height: waterY }
export const pondPool: Basin = { radius: 13.9, height: 0.16, openSky: true }
export const keepPool: Basin = { radius: 14.7, height: 0.13, islandRadius: 3.48, openSky: true }
export const sluicePool: Basin = { radius: 12.65, height: 0.16, openSky: true }
export const innPool: Basin = { radius: 9.6, height: 0.16, openSky: true }
export const cavePool: Basin = { radius: 4.8, height: 0.48 }
export const lakePool: Basin = { radius: 9.7, height: 0.48, islandRadius: 2.36 }

export function outdoorPool(view: View, version: number) {
  if (view === 'Lake') return version % 2 ? keepPool : pondPool
  if (view === 'House') return innPool
  if (view === 'Sluice') return sluicePool
}

export const siteRotation = 0.62

// In local site coordinates, measured clockwise from +z. Broad inlets and
// smaller spits share a contour with the wave boundary and pebble placement.
export function shoreRadius(basin: Basin, angle: number) {
  if (basin === sluicePool) {
    // Intersect each ray with the straight throat, flared retaining
    // walls and the round ends of the two pools.
    const x = Math.abs(Math.sin(angle)), z = Math.cos(angle)
    const spread = z > 0 ? 0.38 : 0.34
    const throat = 1.99 / Math.max(0.001, x)
    const flare = (1.99 - 3.1 * spread) / Math.max(0.001, x - Math.abs(z) * spread)
    const end = 1 / Math.hypot(x / (z > 0 ? 6.36 : 5.4), z / (z > 0 ? 12.12 : 10.88))
    const shore = end * (1 + 0.021 * Math.sin(9 * angle + 0.7) + 0.009 * Math.cos(23 * angle))
    return Math.min(shore, Math.max(throat, flare))
  }
  const a = angle + (basin.islandRadius ? 0.71 : basin === innPool ? -0.52 : 0)
  return basin.radius * (0.931 + 0.031 * Math.sin(3 * a) + 0.018 * Math.sin(5 * a + 1.5)
    + 0.011 * Math.cos(11 * a - 0.55) + 0.005 * Math.sin(23 * a))
}

// Signed radial offset from the still waterline. The beach slopes down
// through the water so the surface can advance and retreat over it.
export function shoreHeight(basin: Basin, angle: number, offset: number) {
  if (offset < 0) return basin.height + offset * (0.32 - offset * 0.24)
  if (offset < 0.28) return basin.height + offset * 0.19
  const width = shoreWidth(angle)
  return (basin.height + 0.0532) * Math.max(0, (width - offset) / (width - 0.28))
}

export function shoreWidth(angle: number) {
  return 1.14 + 0.26 * Math.sin(angle * 6 + 0.8) + 0.14 * Math.cos(angle * 13) + 0.06 * Math.sin(angle * 29)
}

// Leave the foreground open. Stagger the trees to one side of the water.
export const oasis: Placement[] = [
  tree('Broadleaf_M1', -3.39, -1.78, 0.365, 1.37),
  tree('Broadleaf_M2', -4.04, -0.21, 0.204, -1.17),
  tree('Broadleaf_M1', 2.55, -2.67, 0.267, -0.72),
  square(10, -3.4, -0.92, 0.48, 0.91),
  block(4, -3.13, 0.04, 0.52, -0.32, 0.14),
]
export const spring = [
  tree('Broadleaf_M2', 2.14, -2.12, 0.375, -0.39),
  block(8, 2.29, -0.93, 0.61, 0.37, 0.13),
  block(14, 2.73, -1.16, 0.35, 0.88, 0.02),
]
export const sweep = [
  tree('Broadleaf_M1', -3.83, -1.91, 0.374, -0.47),
  tree('Broadleaf_M2', -2.42, -2.86, 0.221, 1.23),
  square(10, -2.94, -1.25, 0.5, -0.13),
  block(5, -3.27, -0.69, 0.42, 0.25, 0.05),
]

// The three rows share the full fire line. Stagger the trunks so the
// front crowns leave openings onto the burning trees behind them.
export const forestCenter = 0.125, forestRowSpacing = 3.6, forestSpacing = 3.35
// Back to front. One XL broadleaf behind the fire, with Grove's
// medium pines at the back and down the charred right edge.
const groveMix = [
  'Pine_B_M1', 'Broadleaf_M1', 'Broadleaf_XL1', 'Pine_B_M1',
  'Broadleaf_M2', 'Broadleaf_L1', 'Broadleaf_M1', 'Pine_B_M1',
  'Pine_B_M1', 'Broadleaf_M1', 'Broadleaf_M2', 'Pine_B_M1',
] as const

export const forest = groveMix.map((name, index) => {
  const row = Math.floor(index / 4), column = index % 4
  // Preserve the placement seeds of the four surviving trees per row.
  const seed = row * 5 + column
  const size = 0.74 - 0.085 * row + Math.sin(seed * 4.9) * 0.09
  return tree(name,
    forestCenter + (column - 1.5) * forestSpacing + (row - 1) * 0.72 + Math.sin(seed * 1.6) * 0.32,
    (row - 1) * forestRowSpacing + Math.cos(seed * 2.3) * 0.51,
    column === 3 ? size * 0.72 : size, seed * 2.4)
})
