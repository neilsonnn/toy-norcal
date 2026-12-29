import {
  type Color, CubeCamera, CubeTexture, DirectionalLight, HemisphereLight, PointLight, ImageLoader, Mesh, Scene, SRGBColorSpace, WebGLCubeRenderTarget,
  Vector2, type BufferGeometry, type Group, type Node, type OrthographicCamera, type WebGPURenderer,
} from 'three/webgpu'
import { attribute, cubeTexture, float, positionWorld, reflectVector, vec3 } from 'three/tsl'
import type { Placement } from './layout'
import forestUrl from './forest-cube.png'

// One packed assembly can contain a wooden frame and multiple panes.
// Draw solid timber in the opaque pass and the glass over the lit room.
export function separatePanes(geometry: BufferGeometry) {
  const weight = geometry.getAttribute('_glass')
  const index = geometry.getIndex()!
  const wood: number[] = [], panes: number[] = []
  for (let i = 0; i < index.count; i += 3) {
    const first = index.getX(i)
    const target = weight.getX(first) > 0 ? panes : wood
    target.push(first, index.getX(i + 1), index.getX(i + 2))
  }
  geometry.clearGroups()
  geometry.setIndex(wood.concat(panes))
  if (wood.length) geometry.addGroup(0, wood.length, 0)
  geometry.addGroup(wood.length, panes.length, 1)
}

// The parallax sphere encloses the outermost pane. Keep it independent
// of the clearing so moving the forest back reduces its scale in the glass.
export const forestRadius = 8.5
const clearingRadius = 15

// The house is up on stilts. Stagger the trees down the slope so the
// downhill windows catch moving crowns as well as the trunks behind them.
export function reflectedGrove() {
  const sectors: Placement[][] = []
  let seed = 371
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  for (let i = 0; i < 8; i++) {
    const trees: Placement[] = []
    for (let row = 0; row < 3; row++) {
      const count = row + 1
      for (let j = 0; j < count; j++) {
        // Leave gaps between crowns, with a few trunks visible through
        // the corner glass from the downhill camera.
        const angle = Math.PI / 3 + (i + (j + 0.15 + 0.7 * random()) / count) * Math.PI / 4
        const radius = clearingRadius + 7.2 * row + random() * 2.8
        const pine = random() < 0.38
        const name = pine ? 'Pine_B_M1' : row === 0 ? 'Broadleaf_XL1' : 'Broadleaf_L1'
        const size = pine ? 1 : (13.8 + 1.9 * random()) / (row === 0 ? 19.41 : 18.13)
        const tall = row === 2 && j === i % 3
        trees.push({
          name, x: Math.sin(angle) * radius, z: Math.cos(angle) * radius,
          y: -12.6 + 4.7 * row - 2.4 * random(), yaw: 2 * Math.PI * random(),
          scale: size * (0.83 + 0.21 * row + 0.32 * random() + (tall ? 0.57 : 0)),
        })
      }
    }
    sectors.push(trees)
  }
  // A second stand behind the clearing. Keep its roots downhill so the
  // glass sees both long trunks and the wind moving through the needles.
  for (let i = 0; i < sectors.length; i++) {
    for (let j = 0; j < 4; j++) {
      const angle = (i + (j + 0.18 + 0.64 * random()) / 4) * Math.PI / 4
      const radius = 19 + (j % 2) * 10 + 6 * random()
      sectors[i].push({
        name: 'Pine_B_XL1', x: Math.sin(angle) * radius, z: Math.cos(angle) * radius,
        y: -24.5 + 7.5 * random(), yaw: 2 * Math.PI * random(), scale: 0.79 + 0.34 * random(),
      })
    }
  }
  return sectors
}

// A 90° cube face spans two radii at the glass projection sphere.
// Match its center (the lowest sampling density) to the physical pixels
// per metre in the orthographic view. Round up to avoid resize churn.
export function reflectionFaceSize(camera: OrthographicCamera, bufferHeight: number) {
  const pixelsPerMetre = bufferHeight * camera.zoom / (camera.top - camera.bottom)
  return Math.max(1, Math.ceil(2 * forestRadius * pixelsPerMetre / 64)) * 64
}

// Only the windows see this scene. Use the gallery's tree batches so both
// groves share the leaf atlases, branch shader, clock and wind uniforms.
export function makeGlassProbe(house: Group, landscape: (trees: Placement[]) => Group,
  lights: {sun: DirectionalLight; fill: HemisphereLight; stove: PointLight; background: Color}, maxFace = 4096) {
  const target = new WebGLCubeRenderTarget(1, { generateMipmaps: false })
  const buffer = new Vector2()
  const probe = new CubeCamera(0.1, 60, target)
  const woods = new Scene()
  woods.background = lights.background
  // Separate light objects keep the main scene intact. Never copy the
  // sun's shadow settings into the six faces of the reflection probe.
  const sun = new DirectionalLight()
  const fill = new HemisphereLight()
  const stove = new PointLight()
  woods.add(sun, sun.target, fill, stove)
  const sectors = reflectedGrove().map(landscape)
  woods.add(...sectors)
  woods.traverse(child => {
    if (child instanceof Mesh) child.castShadow = child.receiveShadow = false
  })

  function capture(renderer: WebGPURenderer, camera: OrthographicCamera) {
    const size = Math.min(maxFace, reflectionFaceSize(camera, renderer.getDrawingBufferSize(buffer).height))
    if (size !== target.width) {
      target.setSize(size, size)
      // CubeTexture stores dimensions on the faces. Three's generic
      // RenderTarget.setSize only updates the outer image array.
      for (const face of target.texture.images) face.width = face.height = size
    }
    sun.color.copy(lights.sun.color)
    sun.intensity = lights.sun.intensity
    sun.position.subVectors(lights.sun.position, lights.sun.target.position)
    fill.color.copy(lights.fill.color)
    fill.groundColor.copy(lights.fill.groundColor)
    fill.intensity = lights.fill.intensity
    fill.position.copy(lights.fill.position)
    stove.color.copy(lights.stove.color)
    stove.intensity = lights.stove.intensity
    stove.distance = lights.stove.distance
    stove.decay = lights.stove.decay
    lights.stove.getWorldPosition(stove.position)
    for (const sector of sectors) sector.rotation.copy(house.rotation)
    probe.update(renderer, woods)
  }
  function dispose() {
    for (const sector of sectors) sector.traverse(child => {
      if (child instanceof Mesh) child.geometry.dispose()
    })
    target.dispose()
  }
  function trees(visible:boolean){
    for(const sector of sectors)sector.visible=visible
  }
  return { reflection: forestReflection(target.texture), sky: target.texture, capture, trees, dispose }
}

// Calvino's ForestSkybox is a horizontal cross. Decode the single source
// once and feed +X, -X, +Y, -Y, +Z, -Z to the GPU in Three's order.
export async function loadForestProbe() {
  const image = await new ImageLoader().loadAsync(forestUrl)
  const side = image.width / 4
  const tiles = [[2,1], [0,1], [1,0], [1,2], [1,1], [3,1]]
  const faces = await Promise.all(tiles.map(([x,z]) => createImageBitmap(image, x*side, z*side, side, side)))
  const cube = new CubeTexture()
  // Three also accepts ImageBitmap faces directly in its texture source.
  Object.assign(cube, { images: faces })
  cube.colorSpace = SRGBColorSpace
  cube.needsUpdate = true
  cube.addEventListener('dispose', () => faces.forEach(face => face.close()))
  return cube
}

export type ReflectionProbe = (strength: Node) => Node

// With an orthographic camera all the view rays on a flat pane are parallel.
// Intersect them with the parallax sphere so the different points on a
// window see different parts of the canopy as the viewer orbits the house.
export function forestReflection(cube: CubeTexture, preview = false): ReflectionProbe {
  const p = preview ? vec3(0, 4, 0) : positionWorld
  const b = p.dot(reflectVector)
  const distance = b.mul(b).add(forestRadius ** 2).sub(p.dot(p)).max(0).sqrt().sub(b)
  const ray = p.add(reflectVector.mul(distance))
  // Preserve the original static forest for the comparison URL.
  // The live trees use world-space directions and the full-resolution face.
  const live = cube.isRenderTargetTexture
  const yaw = 198 * Math.PI / 180, c = Math.cos(yaw), s = Math.sin(yaw)
  const uvw = live ? ray : vec3(ray.x.mul(c).add(ray.z.mul(s)), ray.y, ray.z.mul(c).sub(ray.x.mul(s)))
  const forest = cubeTexture(cube, uvw, float(live ? 0 : 2.35)).rgb
  const gray = forest.dot(vec3(0.2126, 0.7152, 0.0722))
  // Live trees already use the viewer's palette. Compress their luminance
  // once so the green foliage and redwood keep their hue through the glass.
  const radiance = live ? forest.mul(29) : vec3(gray.mul(103).div(gray.mul(6).add(1)))
  const glass = attribute('_glass', 'float')
  return strength => {
    const light = radiance.mul(strength)
    // Preserve the gaps in the canopy even at a glancing angle.
    const brightness = light.dot(vec3(0.2126, 0.7152, 0.0722))
    return light.div(brightness.add(1)).mul(glass)
  }
}
