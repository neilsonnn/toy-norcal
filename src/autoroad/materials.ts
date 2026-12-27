import { forestCenter, forestSpacing } from './layout'
import {
  Color, DoubleSide, MeshStandardNodeMaterial, RepeatWrapping,
  TextureLoader, SRGBColorSpace, type Node, type ShadowNodeMaterial, type Texture,
} from 'three/webgpu'
import {
  Fn, attribute, float, mix, normalGeometry, normalMap as normalMapNode, normalView, normalWorld,
  positionGeometry, positionLocal, positionViewDirection, reflectVector, texture, uniform, uv, varying, vec2, vec3, vec4,
} from 'three/tsl'
import type { Palette } from './palette'
import type { Canopy } from './canopy'
import leavesURL from './broadleaf.webp'
import needlesURL from './pine.webp'
import leavesNormalURL from './broadleaf-normal.webp'
import needlesNormalURL from './pine-normal.webp'
import gustURL from './gust.webp'

type Value = Node
export type ReflectionProbe = (daylight: Value, strength: Value) => Value

// Nature Shaders uses a smoothed triangle wave for all four octaves.
function wave(phase: Value) {
  const triangle = phase.div(2 * Math.PI).add(0.5).fract().mul(2).sub(1).abs()
  return triangle.mul(triangle).mul(triangle.mul(-2).add(3)).mul(2).sub(1)
}

export const windStrength = 2

// A broad front travels west across the crowns and the plants below them.
export function windPhase(p: Value, time: Value) {
  return p.x.mul(0.52).add(p.z.mul(0.21)).add(time.mul(2.3))
}

// An early leader lengthens first. Side branches spread at different rates
// and lose their upward sweep as the crown fills out. The root stays fixed.
function youngTree(offset: Value, base: Value, weights: Value, growth: Value) {
  const seed = base.x.mul(1.71).add(base.z.mul(2.33)).fract()
  const young = growth.oneMinus().mul(seed.mul(0.36).add(0.78))
  const tip = offset.y.mul(base.w).smoothstep(0, 13)
  const leader = young.mul(tip.mul(0.22).add(0.11)).mul(growth.mul(0.38).oneMinus())
  const limb = weights.x.add(seed).fract()
  const reach = offset.xz.length().mul(base.w).smoothstep(0.24, 3.1)
  const folded = reach.mul(young).mul(limb.mul(0.2).add(0.36)).mul(growth.mul(0.42).add(1))
  // The shoot emerges at ground level. Vertical growth leads the side
  // branches, whose spread and wind load fill in as the trunk gets taller.
  const shoot = growth.mul(growth.oneMinus().mul(0.78).add(1))
  const spread = folded.add(young.mul(0.095)).oneMinus().mul(growth)
  const y = offset.y.mul(leader.oneMinus()).add(offset.xz.length().mul(folded).mul(0.21)).mul(shoot)
  return { point: vec3(offset.x.mul(spread), y, offset.z.mul(spread)), wind: leader.oneMinus().mul(shoot) }
}

// X, Z and W are constant across each leaf card in the tree pack. Reveal
// whole sprays in both the canopy and its shadow, keeping all wood intact.
function leafFill(growth: Value) {
  const w = attribute('_wind', 'vec4')
  const base = attribute('treeBase', 'vec4')
  const bud = w.x.mul(13.17).add(w.z.mul(6.57)).add(w.w.mul(27.31)).add(base.x).sub(base.z).fract()
  const fullness = growth.mul(0.23).add(0.77)
  return varying(w.y.greaterThan(0).select(fullness.step(bud), float(1)))
}

// Ambient wind, gusts, leaf turbulence and trunk bending from the two
// Grasslands tree shaders. Positions have already been baked into world space.
function treeMotion(time: Value, noise: Texture, breeze: Value, growth?: Value) {
  return Fn(() => {
    const p = positionLocal
    const base = attribute('treeBase', 'vec4')
    const pivot = base.xyz
    const weights = attribute('_wind', 'vec4')
    const local = p.sub(pivot)
    const sapling = growth && youngTree(local, base, weights, growth)
    const offset = sapling ? sapling.point : local
    const phase = weights.x
    const flutter = weights.y
    const variation = pivot.x.mul(pivot.z.negate()).mul(10).fract().mul(0.3).oneMinus()
    const height = weights.w.mul(variation).mul(sapling ? sapling.wind : 1)
    const trunk = weights.z.mul(2).add(offset.y.mul(base.w).saturate().mul(0.3)).saturate()
    // Stronger westward wind for the outdoor dioramas.
    const speed = 0.5, strength = 0.10, turbulence = 0.10
    const clock = time.mul(speed)
    const freq = windPhase(pivot, time)
    const bands = vec4(1, 0.5, 0.25, 0.125)
    const sine = wave(bands.mul(freq.add(phase.mul(3))))
    const slow = sine.w.abs().add(0.5)
    const horizontal = sine.x.mul(sine.z).mul(1.5).add(slow).add(1)
    const ambient = vec3(horizontal.negate(), sine.y.mul(sine.z).add(slow), 0)
    const gustUV = pivot.xz.mul(vec2(0.02, -0.02)).add(vec2(clock.mul(0.12), 0))
    const leafUV = gustUV.add(phase.mul(0.05)).add(offset.xz.mul(vec2(0.0075, -0.0075)).mul(flutter))
    const patch = texture(noise, leafUV, 1).r
    const gust = patch.mul(strength)
    const gustFactor = patch.smoothstep(0, 1).mul(0.55).add(0.85)
    const f = pivot.x.add(pivot.y).sub(pivot.z).mul(2.5).add(clock.mul(7))
      .add(phase).sub(offset.x.mul(flutter)).mul(1.65)
    const harmonic = wave(vec3(1, 2, 4).mul(f)).add(1)
    const t = mix(harmonic.xy, harmonic.yz, gust)
    const shiver = vec3(t.x, t.x.add(t.y).mul(0.3), t.y).mul(normalGeometry)
      .mul(flutter).mul(turbulence * 0.45).mul(gustFactor)
    const wind = ambient.mul(0.3 * strength).add(vec3(gust.mul(-1.5), 0, 0)).add(shiver)
    const moved = offset.add(wind.mul(height).mul(4).mul(breeze))
    const branch = moved.mul(offset.length().div(moved.length().max(0.00001)))

    const sway = wave(bands.mul(freq).mul(0.75)).add(strength).mul(trunk)
    const gustBend = texture(noise, gustUV, 1).r.mul(trunk).mul(sway.w)
    const drift = time.mul(0.125).sin().add(1).mul(0.5 * strength)
    // Keep a downwind lean between gusts. The trunk weight pins the roots.
    const pressure = trunk.mul(0.92).add(sway.x.mul(0.44)).add(sway.y.mul(drift)).add(gustBend.mul(0.42))
    const angle = pressure.mul(strength * 0.21).mul(breeze)
    return pivot.add(vec3(
      branch.x.mul(angle.cos()).sub(branch.y.mul(angle.sin())),
      branch.y.mul(angle.cos()).add(branch.x.mul(angle.sin())), branch.z,
    ))
  })()
}

// Project the three ambient bands of Autoroad's gradient onto diffuse normals.
// These are the first three bands of the clamped-cosine convolution.
const ambient = Fn(() => {
  const sky = 0, equator = 0.1509434, ground = 0.75
  const y = normalWorld.y
  const second = y.mul(y).mul(1.5).sub(0.5)
  return float(equator).add(y.mul((sky - ground) / 3))
    .add(second.mul(0.15625).add(0.5).mul((sky + ground) / 2 - equator)).mul(0.5)
})

export const groveStone = { gray: new Color().setScalar(0.5754717).convertSRGBToLinear().r, roughness: 0.5 }
const groundGray = new Color().setScalar(0.748).convertSRGBToLinear().r

// Approximate the sky probe separately from the three diffuse bands. Use
// Sky.mat's exposure and tint in monochrome, then the URP dielectric
// environment BRDF and Autoroad's 0.5 reflection intensity.
export function indirectDaylight(gray: Value, roughness: Value, metal: Value = float(0), reflect?: ReflectionProbe) {
  const ground = new Color(0.369, 0.349, 0.341).convertSRGBToLinear()
  const groundLuma = ground.r * 0.2126 + ground.g * 0.7152 + ground.b * 0.0722
  const sky = new Color().setScalar(0.5).convertSRGBToLinear()
  const blur = roughness.max(0.01)
  const upper = reflectVector.y.smoothstep(blur.negate(), blur)
  const daylight = mix(float(groundLuma), float(sky.r), upper).mul(1.3)
  const fresnel = normalView.dot(positionViewDirection).saturate().oneMinus().pow(4)
  const strength = fresnel.mul(blur.oneMinus()).add(mix(float(0.04), gray, metal)).div(blur.pow(4).add(1)).mul(0.5)
  const specular = daylight.mul(strength)
  const diffuse = ambient().mul(gray).mul(metal.oneMinus()).mul(0.96)
  return vec3(diffuse.add(reflect ? reflect(specular, strength) : specular))
}

// The first trees in the wind have charred bark and sparse crowns.
// Only the leaves emit light, including on those smaller trees.
function burningTree(gray: Value, alpha: Value, noise: Texture, clock: Value) {
  const p = varying(positionGeometry)
  const base = varying(attribute('treeBase', 'vec4'))
  const leaf = attribute('_wind', 'vec4').y.greaterThan(0).select(1, 0)
  const st = vec2(p.x.add(p.z.mul(0.61)), p.y.sub(p.z.mul(0.23)))
  const grain = texture(noise, st.mul(vec2(0.46, 0.16)).add(uv().mul(0.21)))
  const column = base.x.sub(forestCenter).div(forestSpacing)
  const burnt = column.greaterThan(1).select(1, 0)
  const emberTime = clock.mul(0.22)
  const wave = p.x.mul(0.82).add(emberTime.mul(3.6)).sub(p.y.mul(0.64)).sin()
  const stage = column.add(p.x.sub(base.x).mul(0.11)).add(grain.r.sub(0.5).mul(0.73))
  const fresh = stage.smoothstep(-2.34, -0.86)
  const blaze = fresh.mul(stage.smoothstep(0.16, 1.27).oneMinus())
  const coals = fresh.mul(column.smoothstep(1.12, 1.8).mul(-0.3).add(1))
  const char = stage.smoothstep(-1.65, 0.98)

  // A ragged, glowing edge eats through individual leaf cards. The shadow
  // pass follows the same fluttering cutout as the visible canopy.
  const margin = alpha.oneMinus().add(grain.g.mul(0.63))
  const loss = stage.min(0.7).add(margin).add(burnt.mul(0.18)).smoothstep(0.45, 1.76)
  const opacity = alpha.mul(leaf.mul(loss).oneMinus())
  const barkChar = burnt.mul(grain.r.mul(0.12).add(0.83))
  const bark = gray.mul(1.38).add(0.035).min(1).mul(barkChar.oneMinus())
  const albedo = mix(bark, gray.mul(char.mul(0.98).oneMinus()), leaf)

  const drift = st.mul(vec2(0.28, 0.105)).add(vec2(emberTime.mul(0.17), emberTime.mul(-0.47)))
  const lick = mix(grain.rgb, texture(noise, drift.add(grain.rg.mul(0.086))).rgb, 0.38)
  const hot = lick.r.mul(0.62).add(lick.b.mul(0.24)).add(grain.g.mul(0.33))
    .add(leaf.mul(margin).mul(0.19)).add(wave.mul(0.05))
  const split = grain.b.add(gray.mul(0.4)).sub(0.54).abs().smoothstep(0.008, 0.085).oneMinus()
  const ember = split.mul(lick.g.mul(0.82).add(0.28)).mul(coals)
  const flame = hot.smoothstep(0.47, 0.91).mul(blaze)
  const rim = loss.smoothstep(0.2, 0.5).mul(leaf).mul(coals)
  const tongues = hot.smoothstep(0.67, 0.98).mul(coals).mul(0.79)
  const heat = ember.mul(0.67).add(flame.max(tongues)).add(rim.mul(0.6))
  const intensity = heat.pow(2).mul(4.6).mul(leaf)
  const emission = vec3(intensity.mul(0.3).add(intensity.smoothstep(1.4, 5.2).mul(0.36)))
  return { albedo, opacity, emission }
}

export async function makeMaterials(forestTime?: Value, palette?: Palette) {
  const loader = new TextureLoader()
  const maps = await Promise.all([leavesURL, needlesURL, leavesNormalURL, needlesNormalURL, gustURL]
    .map(url => loader.loadAsync(url)))
  for (const map of maps) map.wrapS = map.wrapT = RepeatWrapping
  const [leaves, needles, leavesNormal, needlesNormal, gust] = maps
  for (const map of [leaves, needles, gust]) map.colorSpace = SRGBColorSpace

  const elapsed = uniform(0), breeze = uniform(1)
  // Each root has its own growth rate and birth time in playback seconds.
  // Even the quickest crown takes more than a dozen houses to open.
  const base = attribute('treeBase', 'vec4')
  const span = base.x.mul(2.37).add(base.z.mul(1.39)).fract().mul(30).add(42)
  const maturity = forestTime?.sub(attribute('treeBirth', 'float')).div(span).saturate()
  function tree(atlas: Texture, normalMap: Texture, canopy?: Canopy) {
    const material = new MeshStandardNodeMaterial({ roughness: 0.83, side: DoubleSide, normalMap, alphaTest: 0.5 })
    material.normalScale.setScalar(0.55)
    const coords = canopy ? canopy.leafUV() : uv()
    if (canopy) material.normalNode = normalMapNode(texture(normalMap, coords), vec2(0.55))
    const texel = texture(atlas, coords)
    const gray = texel.rgb.dot(vec3(0.2126, 0.7152, 0.0722))
    const { albedo, opacity, emission } = canopy
      ? burningTree(gray, texel.a, canopy.noise, float(elapsed))
      : { albedo: gray, opacity: maturity ? texel.a.mul(leafFill(maturity)) : texel.a, emission: vec3(0) }
    const tone=palette&&!canopy
      ? attribute('_wind','vec4').y.greaterThan(0).select(palette.foliage,palette.redwood)
      : vec3(1)
    const diffuse=vec3(albedo).mul(tone)
    material.colorNode = vec4(diffuse, opacity)
    material.castShadowNode = vec4(0, 0, 0, opacity)
    material.positionNode = canopy
      ? canopy.pose(positionLocal, attribute('treeBase', 'vec4'), attribute('joints', 'vec4'))
      : treeMotion(float(elapsed), gust, float(breeze).mul(windStrength), maturity)
    Object.assign(material, { emissiveNode: diffuse.mul(ambient()).add(emission) })
    return material
  }
  function solid(gray: number, roughness: number) {
    const color = new Color().setScalar(gray)
    const surface = new MeshStandardNodeMaterial({ color, flatShading: true, roughness })
    surface.emissiveNode = indirectDaylight(float(color.r), float(roughness))
    return surface
  }
  const surfaces = {
    broadleaf: tree(leaves, leavesNormal), pine: tree(needles, needlesNormal),
    stone: solid(groveStone.gray, groveStone.roughness), ground: solid(groundGray, 0.95),
  }
  // High branches outside the clearing shelter one another. Give only
  // their shadows a slower, smaller sway, leaving the live grove alone.
  const pineShade = surfaces.pine.clone()
  pineShade.positionNode = treeMotion(float(elapsed).mul(0.43), gust, float(1.25))
  function underSmoke(canopy: Canopy, sunlight: Value, groundShadow: Value, catcher?: ShadowNodeMaterial) {
    const broadleaf = tree(leaves, leavesNormal, canopy)
    const pine = tree(needles, needlesNormal, canopy)
    const ground = catcher?.clone() ?? solid(groundGray, 0.95)
    // Use a single receiver for both silhouettes. The smaller transmitted
    // light wins, so overlapping shadows never darken the ground twice.
    Object.assign(ground, { receivedShadowNode: (light: Value) => light.min(groundShadow.oneMinus()) })
    // Keep the ordinary daylight on bark. Only the canopy gets extra smoke shading.
    const canopyLight = attribute('_wind', 'vec4').y.greaterThan(0).select(sunlight, float(1))
    for (const material of [broadleaf, pine]) {
      Object.assign(material, { receivedShadowNode: (shadow: Value) => shadow.mul(canopyLight) })
    }
    return { broadleaf, pine, ground, dispose() { broadleaf.dispose(); pine.dispose(); ground.dispose() } }
  }
  return { ...surfaces, pineShade, elapsed, breeze, underSmoke, dispose() {
    pineShade.dispose()
    for (const material of Object.values(surfaces)) material.dispose()
    for (const map of maps) map.dispose()
  } }
}
