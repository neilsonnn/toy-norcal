import { DoubleSide, FrontSide, MeshStandardNodeMaterial,type Node } from 'three/webgpu'
import { attribute, float, mix, normalView, positionViewDirection, positionWorld, vec3, vec4 } from 'three/tsl'
import { indirectDaylight, type ReflectionProbe } from './materials'
import type { Basin } from './layout'
import type { Palette } from './palette'

export function propMaterial(instanced = false, lake?: Basin, reflect?: ReflectionProbe, palette?:Palette) {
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
    const through = attribute('_glass', 'float').mul(0.36).mul(grazing.oneMinus())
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
  // Canvas and galvanized work stay neutral. As the paint weathers
  // back to the wood value the redwood shows through the old coat.
  let tint:Node=vec3(1)
  if(palette){
    const finish=attribute('_finish','float')
    const paint=finish.greaterThan(3.5).select(vec3(.196,.331,.452),
      finish.greaterThan(2.5).select(vec3(.52,.16,.142),vec3(1,.985,.94)))
    const coat=gray.smoothstep(.245,.74).mul(finish.greaterThan(1.5).select(1,0))
    const trim=mix(vec3(1),paint,float(palette.amount))
    const natural=mix(palette.redwood,trim,coat)
    tint=surface.y.greaterThan(.01).or(finish.equal(1)).or(roughness.lessThan(.75)).select(vec3(1),natural)
  }
  material.colorNode = vec3(gray).mul(tint)
  material.metalnessNode = surface.y
  material.roughnessNode = roughness
  material.emissiveNode = indirectDaylight(gray, roughness, surface.y, reflect).mul(tint)
  return material
}
