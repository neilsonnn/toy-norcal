import {
  DoubleSide, Float32BufferAttribute, InstancedBufferAttribute, InstancedMesh, MeshStandardNodeMaterial, Object3D,
  SRGBColorSpace, TextureLoader, type Group,
} from 'three/webgpu'
import { attribute, float, positionLocal, texture, vec3, vec4 } from 'three/tsl'
import type {Palette} from './palette'
import { loadKit } from './catalog'
import { windPhase, windStrength, type makeMaterials } from './materials'
import partsUrl from './sites.bin?url'
import fernUrl from './fern.webp'
import grassUrl from './grass.webp'

export type SiteClock = Awaited<ReturnType<typeof makeMaterials>>['elapsed']
export type GroundPlant = { name: 'fern' | 'grass' | 'tuft'; x: number; z: number; y: number; size: number; yaw: number }
export type SiteAssets = Awaited<ReturnType<typeof loadSiteAssets>>

// Kept separate from the article's opening model pack. Reuse textures
// between the alternate sites without retaining the previous layout.
export async function loadSiteAssets(signal: AbortSignal) {
  const loader = new TextureLoader()
  const [parts, fern, grass] = await Promise.all([
    loadKit(signal, partsUrl), loader.loadAsync(fernUrl), loader.loadAsync(grassUrl),
  ])
  for (const image of [fern, grass]) image.colorSpace = SRGBColorSpace
  return { parts, fern, grass, dispose() {
    parts.forEach(g => g.dispose())
    for (const image of [fern, grass]) image.dispose()
  } }
}

// The three original card meshes retain their Unity UVs. Pin the roots,
// let the tips follow a travelling gust, and use the same cutout in shadow.
export function undergrowth(group: Group, plants: GroundPlant[], assets: SiteAssets, time: SiteClock, palette?:Palette) {
  const placement = new Object3D()
  const batches: InstancedMesh[] = []
  for (const name of ['fern', 'grass', 'tuft'] as const) {
    const instances = plants.filter(p => p.name === name)
    if (!instances.length) continue
    const g = assets.parts.get(name)!.clone()
    g.computeBoundingBox()
    const height = g.boundingBox!.max.y
    const p = g.getAttribute('position')
    const flex = new Float32Array(p.count)
    for (let i = 0; i < p.count; i++) flex[i] = Math.pow(Math.max(0, p.getY(i) / height), 1.6)
    g.setAttribute('tip', new Float32BufferAttribute(flex, 1))
    const sizes = Float32Array.from(instances, plant => plant.size)
    g.setAttribute('plantSize', new InstancedBufferAttribute(sizes, 1))
    const material = new MeshStandardNodeMaterial({
      fog: false, side: DoubleSide, roughness: 0.89, alphaTest: name === 'fern' ? 0.36 : 0.46,
    })
    const texel = texture(name === 'fern' ? assets.fern : assets.grass)
    const gray = texel.rgb.dot(vec3(0.2126, 0.7152, 0.0722)).mul(0.68).add(0.042)
    const leaves=vec3(gray).mul(palette?.foliage??vec3(1)).mul(name==='fern' ? .56 : 1)
    material.colorNode = vec4(leaves, texel.a)
    if(palette)material.emissiveNode = leaves.mul(palette.groundFill)
    material.castShadowNode = vec4(0, 0, 0, texel.a)
    const tip = attribute('tip', 'float')
    const front = windPhase(positionLocal, float(time))
    const ripple = front.mul(2.65).sub(positionLocal.z.mul(1.43)).sin()
    const bend = front.sin().mul(0.41).add(ripple.mul(0.24)).add(0.68)
      .mul(tip).mul(attribute('plantSize', 'float')).mul(windStrength * (name === 'fern' ? 0.077 : 0.34))
    material.positionNode = positionLocal.add(vec3(bend.negate(), bend.mul(-0.21), bend.mul(0.26)))
    const mesh = new InstancedMesh(g, material, instances.length)
    mesh.name = name
    instances.forEach(({ x, z, y, size, yaw }, index) => {
      placement.position.set(x, y - 0.026, z)
      placement.rotation.y = yaw
      placement.scale.set(size, size * (name === 'fern' ? 1 : 0.73), size)
      placement.updateMatrix()
      mesh.setMatrixAt(index, placement.matrix)
    })
    mesh.receiveShadow = mesh.castShadow = true
    group.add(mesh)
    batches.push(mesh)
  }
  return () => {
    for (const mesh of batches) {
      mesh.geometry.dispose()
      if (!Array.isArray(mesh.material)) mesh.material.dispose()
    }
  }
}
