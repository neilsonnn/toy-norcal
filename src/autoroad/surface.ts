import { DoubleSide, FrontSide, MeshStandardNodeMaterial,type Node } from 'three/webgpu'
import { attribute, float, mix, normalView, positionViewDirection, positionWorld, vec3, vec4 } from 'three/tsl'
import type { ReflectionProbe } from './forestGlass'
import type { Basin } from './layout'
import type { Palette } from './palette'

export function propMaterial(instanced = false, lake?: Basin, reflect?: ReflectionProbe, palette?:Palette, transmission:Node|number=0.36) {
  const surface = attribute('_surface', 'vec3')
  const material = new MeshStandardNodeMaterial({ side: DoubleSide })
  if (reflect) {
    material.side = FrontSide
    material.transparent = true
    material.depthWrite = false
    material.alphaTest = 0.001
    // The glass passes daylight into the room. Keep some transmission
    // head-on, increasingly reflect the forest at grazing angles.
    const grazing = normalView.dot(positionViewDirection).saturate().oneMinus().pow(5)
    const through = attribute('_glass', 'float').mul(transmission).mul(grazing.oneMinus())
    material.opacityNode = through.oneMinus()
    material.castShadowNode = vec4(0)
  }
  let gray = instanced ? surface.x.mul(attribute('stoneTone', 'float')) : surface.x
  let roughness = surface.z
  if (lake) {
    // Leave a damp band above the waterline on the walls and pilings.
    // Taper it off before reaching the loose stones on dry land.
    const inside = positionWorld.xz.length().smoothstep(lake.radius * 0.81, lake.radius * 0.92).oneMinus()
    const wet = positionWorld.y.sub(lake.height).smoothstep(0.025, 0.22).oneMinus().mul(inside)
    gray = gray.mul(wet.mul(0.27).oneMinus())
    roughness = roughness.mul(wet.mul(0.32).oneMinus())
  }
  // Keep canvas neutral at the same luminance scale as the redwood.
  let tint:Node=vec3(1)
  if(palette){
    const finish=attribute('_finish','float')
    const canvas=vec3(palette.redwood.dot(vec3(.2126,.7152,.0722)))
    const natural=finish.equal(1).select(canvas,palette.redwood)
    tint=surface.y.greaterThan(.01).or(finish.equal(5)).or(roughness.lessThan(.75)).select(vec3(1),natural)
  }
  material.colorNode = vec3(gray).mul(tint)
  material.metalnessNode = surface.y
  material.roughnessNode = roughness
  if (reflect) {
    // Only the captured forest contributes a reflection between direct lights.
    const blur = roughness.max(0.01)
    const fresnel = normalView.dot(positionViewDirection).saturate().oneMinus().pow(4)
    const strength = fresnel.mul(blur.oneMinus()).add(mix(float(0.04), gray, surface.y)).div(blur.pow(4).add(1)).mul(0.5)
    material.emissiveNode = reflect(strength).mul(tint)
  }
  return material
}
