import { BufferAttribute, Vector3, type BufferGeometry } from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Model } from './catalog'
import { groveStone } from './materials'

// Retain the rock pack's dimensions and facets. Match the bottom pivot
// and surface attributes of the adventure props before batching.
export function stonePart(source: BufferGeometry) {
  const g = source.toNonIndexed()
  g.computeBoundingBox()
  const { min, max } = g.boundingBox!
  g.translate(-(min.x + max.x) / 2, -min.y, -(min.z + max.z) / 2)
  g.computeVertexNormals()
  const count = g.attributes.position.count
  g.setIndex(Array.from({ length: count }, (_, i) => i))
  const surface = new BufferAttribute(new Float32Array(count * 3), 3)
  // Keep Grove's stone value, with a broad, subdued highlight on worn faces.
  for (let i = 0; i < count; i++) surface.setXYZ(i, groveStone.gray, 0, 0.87)
  g.setAttribute('_surface', surface)
  return g
}

export function levelBuilder(kit: Map<string, BufferGeometry>, models: readonly Model[]) {
  const parts: BufferGeometry[] = []
  const stones = new Map<string, BufferGeometry>()
  function part(name: string) {
    const source = kit.get(name) ?? stones.get(name)
    if (source) return source.clone()
    const rock = models.find(m => m.family !== 'Trees' && m.name === name)
    if (!rock) throw new Error('Missing adventure mesh ' + name)
    const stone = stonePart(rock.geometry)
    stones.set(name, stone)
    return stone.clone()
  }
  function prop(name: string, x: number, y: number, z: number, scale: number, yaw = 0, lean = 0) {
    parts.push(part(name).scale(scale, scale, scale).rotateZ(lean).rotateY(yaw).translate(x, y, z))
  }
  // Fit an existing piece to the opening or course it belongs to. Rotations
  // pivot around the middle of the bottom face, in local coordinates.
  function fit(name: string, x: number, y: number, z: number, width: number, height: number, depth: number,
    yaw = 0, lean = 0, pitch = 0, brightness = 1) {
    const g = part(name)
    if (!g.boundingBox) g.computeBoundingBox()
    const size = g.boundingBox!.getSize(new Vector3())
    if (brightness !== 1) {
      const surface = g.attributes._surface
      for (let i = 0; i < surface.count; i++) surface.setX(i, Math.min(1, surface.getX(i) * brightness))
    }
    g.scale(width / size.x, height / size.y, depth / size.z)
    parts.push(g.rotateX(pitch).rotateZ(lean).rotateY(yaw).translate(x, y, z))
  }
  function finish() {
    const geometry = mergeGeometries(parts)
    parts.forEach(g => g.dispose())
    stones.forEach(g => g.dispose())
    parts.length = 0
    return geometry
  }
  return { prop, fit, parts, finish }
}

export type LevelBuilder = Pick<ReturnType<typeof levelBuilder>, 'fit' | 'prop'>
