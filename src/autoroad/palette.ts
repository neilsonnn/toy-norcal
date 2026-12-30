import {float,mix,uniform,vec3} from 'three/tsl'

// Linear multipliers preserve the original value variation, roughness and light.
export function makePalette(){
  const amount=uniform(1)
  // A little more red in both bark and cut stock, at the same luminance.
  const redwood=mix(vec3(1),vec3(.752,.514,.438),float(amount))
  // Exposure affects leaf color and fill together, without touching bark.
  const foliageExposure=uniform(1)
  const foliage=mix(vec3(1),vec3(.82,1.055,.711),float(amount)).mul(foliageExposure)
  return {amount,redwood,foliage,foliageExposure,groundFill:uniform(.22)}
}
export type Palette=ReturnType<typeof makePalette>
