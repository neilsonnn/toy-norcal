import { Float32BufferAttribute, Group, Mesh, Vector3 } from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Model } from './catalog'
import type { Placement } from './layout'
import type { makeMaterials } from './materials'

const vertical = new Vector3(0, 1, 0)
type Materials = Awaited<ReturnType<typeof makeMaterials>>

// Bake the layout into three batches. The tree pivot and inverse scale keep
// the original per-branch animation in object space within each batch.
export function landscapeParts(layout: Placement[], models: Model[], angle: number) {
  const batches = { pine: [], broadleaf: [], stone: [] } as Record<'pine' | 'broadleaf' | 'stone', Model['geometry'][]>
  for (const item of layout) {
    const model = models.find(m => m.name === item.name)
    if (!model) throw new Error('Unknown Autoroad model ' + item.name)
    const g = model.geometry.clone()
    const base = new Vector3(item.x, item.y ?? 0, item.z).applyAxisAngle(vertical, angle)
    if (model.family === 'Trees') {
      const data = new Float32Array(g.getAttribute('position').count * 4)
      for (let i = 0; i < data.length; i += 4) data.set([base.x, base.y, base.z, 1 / item.scale], i)
      g.setAttribute('treeBase', new Float32BufferAttribute(data, 4))
      batches[model.name.startsWith('Pine') ? 'pine' : 'broadleaf'].push(g)
    } else {
      const center = g.boundingBox!.getCenter(new Vector3())
      g.translate(-center.x, 0, -center.z)
      batches.stone.push(g)
    }
    g.scale(item.scale, item.scale, item.scale)
    g.rotateY(angle + item.yaw)
    g.translate(base.x, base.y, base.z)
  }
  return batches
}

export function landscape(layout: Placement[], models: Model[], materials: Materials, angle = -0.54) {
  const group = new Group()
  const batches = landscapeParts(layout, models, angle)
  for (const key of ['pine', 'broadleaf', 'stone'] as const) {
    if (!batches[key].length) continue
    const mesh = new Mesh(mergeGeometries(batches[key]), materials[key])
    mesh.castShadow = mesh.receiveShadow = true
    group.add(mesh)
    batches[key].forEach(g => g.dispose())
  }
  return group
}
