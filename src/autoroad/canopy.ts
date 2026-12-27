import {
  DataTexture, Float32BufferAttribute, FloatType, RGBAFormat,
  type BufferGeometry, type Node, type Texture, type WebGPURenderer,
} from 'three/webgpu'
import { attribute, float, ivec2, mix, texture, textureLoad, uv, varying, vec2, vec3, vec4 } from 'three/tsl'
import { createField } from './field'
import { baseWind, type Gusts } from './gusts'

type Value = Node

// The Grasslands meshes share a phase across a limb's bark and all its leaf
// cards. Cards on a single twig also share both branch weights. Bind those
// levels once. Skip vertices outside the index buffer.
export function bindCanopy(trees: BufferGeometry, minJoints = 0) {
  const { treeBase, position, _wind } = trees.attributes
  const active = new Uint8Array(position.count)
  for (const i of trees.index!.array) active[i] = 1
  const bindings = new Float32BufferAttribute(new Float32Array(position.count * 4), 4)
  const joints: { x: number, z: number, weight: number, phase: number, scale: number }[] = []
  const ids = new Map<string, number>()
  function joint(i: number, phase: number, twig = false) {
    let key = treeBase.getX(i) + '/' + treeBase.getZ(i) + '/' + phase
    if (twig) key += '/' + _wind.getZ(i) + '/' + _wind.getW(i)
    const existing = ids.get(key)
    if (existing !== undefined) return existing
    const id = joints.length
    ids.set(key, id)
    // The fourth component is inverse tree scale on wood and zero on twigs.
    joints.push(twig
      ? { x: 0, z: 0, weight: 0, phase: phase + _wind.getZ(i) + _wind.getW(i), scale: 0 }
      : { x: treeBase.getX(i), z: treeBase.getZ(i), weight: 1, phase, scale: treeBase.getW(i) })
    return id
  }
  for (let i = 0; i < position.count; i++) {
    if (!active[i]) continue
    const trunk = joint(i, 0)
    const limb = joint(i, _wind.getX(i))
    const flex = _wind.getW(i)
    const tip = _wind.getY(i)
    // The flutter channel identifies foliage on both atlases, whose bark UVs differ.
    const twig = tip > 0 ? joint(i, _wind.getX(i), true) : limb
    // Three indices and two 8-bit weights fit into a single vec4, shared
    // with the particle launch records.
    bindings.setXYZW(i, trunk, limb, twig, packFlex(flex, tip))
    if (twig !== limb) {
      joints[twig].x += position.getX(i)
      joints[twig].z += position.getZ(i)
      joints[twig].weight++
    }
    if (trunk !== limb) {
      // Drive a branch with the wind at its outer twigs, away from the trunk.
      const branch = joints[limb]
      const weight = Math.min(1, flex * 2.75) ** 2
      branch.x += position.getX(i) * weight
      branch.z += position.getZ(i) * weight
      branch.weight += weight
    }
  }
  trees.setAttribute('joints', bindings)
  const width = Math.ceil(Math.max(joints.length, minJoints) / 64) * 64
  const data = new Float32Array(width * 4)
  joints.forEach(({ x, z, weight, phase, scale }, i) => data.set([x / weight, phase, z / weight, scale], i * 4))
  return { width, data, count: joints.length }
}

export function packFlex(branch: number, tip: number) {
  const branchByte = Math.round(Math.min(1, branch * 2.75) * 255)
  const tipByte = Math.round(Math.min(1, tip * 1.22) * 255)
  return branchByte * 256 + tipByte
}

export function makeCanopy(renderer: WebGPURenderer, trees: BufferGeometry, gusts: Gusts, noise: Texture,
  step: Value, start: Value, treeCount: number) {
  // XL1 has 17 wood joints and 218 twigs. Reserve enough for a full grove,
  // but only dispatch the joints used by the current selection on WebGPU.
  const { width, data, count } = bindCanopy(trees, treeCount * 235)
  const activeJoints = count
  const anchors = new DataTexture(data, width, 1, RGBAFormat, FloatType)
  anchors.needsUpdate = true
  // RG stores deflection, BA velocity. The damped springs retain momentum
  // after a front has passed. A trunk responds more slowly than a thin limb.
  const springs = createField(renderer, width, 1, (source, cell) => {
    const old = textureLoad(source, cell)
    const base = vec4(textureLoad(anchors, cell))
    const limb = base.y.greaterThan(0).select(1, 0)
    const twig = base.w.equal(0).select(1, 0)
    // Amplify only the canopy response so the smoke keeps its rolling shape.
    const front = gusts.at(base.x, base.z).mul(vec3(1, 2.65, 1))
    const tilt = gusts.bend(base, vec3(0, 12, 0), front)
    const stiffness = base.y.mul(17.35).fract()
    const windUV = base.xz.add(vec2(gusts.turbulenceTime.mul(17 * baseWind), gusts.turbulenceTime.mul(3.3)))
      .mul(twig.mul(0.011).add(0.009))
    // Filter out the fine detail before increasing contrast so entire
    // branches catch the same strong patch without high-frequency chatter.
    const eddy = texture(noise, windUV.add(base.y.mul(0.047)), 3.25).rg.smoothstep(0.18, 0.82).sub(0.5)
    const speed = front.x.mul(baseWind)
    const force = eddy.mul(2.2).add(vec2(speed.sub(1.18).mul(1.4), front.y.mul(0.78)))
    const branch = force.mul(stiffness.mul(-0.41).add(0.84))
    const rigidity = mix(mix(float(3.0), float(2.94), limb), float(1.33), twig)
    const wood = mix(tilt, branch, limb).div(rigidity)

    // A twig gives only a few centimetres. The rapid motion happens
    // inside the foliage texture, independently of the wood springs.
    const target = mix(wood, branch.mul(0.045), twig)
    // Exact underdamped step for a fixed target. Limbs swing past the
    // crest, with more damping on heavy trunks and fast leaf clusters.
    const frequency = mix(float(8.5), stiffness.mul(6).add(13), limb).add(twig.mul(9)).mul(rigidity.sqrt())
    const ratio = mix(float(0.63), float(0.5), limb).add(twig.mul(0.08))
    const drag = frequency.mul(ratio)
    const oscillation = frequency.mul(ratio.mul(ratio).oneMinus().sqrt())
    const phase = oscillation.mul(step)
    const decay = drag.mul(step).negate().exp()
    const c = phase.cos().mul(decay), s = phase.sin().mul(decay).div(oscillation)
    const delta = old.rg.sub(target)
    const deflection = target.add(delta.mul(c.add(drag.mul(s)))).add(old.ba.mul(s))
    const velocity = old.ba.mul(c.sub(drag.mul(s))).sub(delta.mul(frequency.mul(frequency).mul(s)))
    return mix(vec4(deflection, velocity), vec4(target, 0, 0), start)
  })

  // The shadow pass and the sparks use the same pose as the visible trees.
  function pose(point: Value, base: Value, joints: Value) {
    const trunk = textureLoad(springs.texture, ivec2(joints.x, 0)).rg
    const limb = textureLoad(springs.texture, ivec2(joints.y, 0)).rg
    const twig = textureLoad(springs.texture, ivec2(joints.z, 0)).rg
    const tip = joints.w.mod(256).div(255)
    const weight = joints.w.div(256).floor().div(255)
    const offset = point.sub(base.xyz)
    const crown = point.y.sub(base.y).mul(base.w).smoothstep(1, 11)
    const angle = trunk.x.mul(crown)
    const lean = vec3(
      offset.x.mul(angle.cos()).sub(offset.y.mul(angle.sin())),
      offset.y.mul(angle.cos()).add(offset.x.mul(angle.sin())),
      offset.z.add(trunk.y.mul(crown)),
    )
    // Hold the branch close to its attachment and concentrate the bend at the tip.
    const flex = weight.mul(weight.mul(0.76).add(0.36))
    const reach = vec3(limb.x.negate(), limb.y, limb.x.mul(0.32).add(limb.y.mul(0.42))).mul(flex)
    const moved = lean.add(reach)
    const give = vec3(twig.x.negate(), twig.y, 0).mul(tip.smoothstep(0.02, 0.8))
    return base.xyz.add(moved.mul(offset.length().div(moved.length().max(0.00001)))).add(give)
  }

  // A single card contains many painted leaves. Vary the direction of
  // flutter across the card at leaf scale. Keep bark and stem UVs fixed.
  function leafUV() {
    const seed = attribute('joints', 'vec4').z.mul(0.618034).fract()
    const flex = attribute('_wind', 'vec4').y.smoothstep(0.025, 0.45)
    const beat = gusts.time.mul(baseWind).mul(seed.mul(5).add(13)).add(seed.mul(41))
    const shake = varying(vec2(beat.sin(), beat.mul(1.31).cos()).mul(flex))
    const pattern = uv().mul(vec2(8, 4.5)).add(varying(seed))
    const local = texture(noise, pattern, 3.25).rg.sub(0.5)
    const flutter = vec2(
      local.x.mul(shake.x).add(local.y.mul(shake.y)),
      local.y.mul(shake.x).sub(local.x.mul(shake.y)),
    )
    return uv().add(flutter.mul(vec2(0.012, 0.009)))
  }

  return {
    pose, noise, leafUV, tick() { springs.step(activeJoints) },
    dispose() { springs.dispose(); anchors.dispose() },
  }
}
export type Canopy = ReturnType<typeof makeCanopy>
