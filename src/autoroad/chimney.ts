import {
  AdditiveBlending, InstancedBufferGeometry, Mesh, MeshBasicNodeMaterial, PlaneGeometry, Vector3, type Matrix4, type Node, type Object3D,
} from 'three/webgpu'
import {
  cameraProjectionMatrix, cameraWorldMatrix, float, instanceIndex, modelViewMatrix, positionGeometry, uv, varying, vec3, vec4,
} from 'three/tsl'
import type { SiteClock } from './groundcover'
import { windPhase } from './materials'

// A single draw of wisps carried away from the chimney. Each keeps the
// wind phase at its release and spreads as it rises above the roof.
export function chimneySmoke(flue: Mesh, placement: Matrix4, time: SiteClock) {
  const tip = new Vector3(0, flue.geometry.boundingBox!.max.y - 0.015, 0).applyMatrix4(placement)
  return smokeAt(flue, tip, time)
}

export function smokeAt(flue: Object3D, tip: Vector3, time: SiteClock, fadeAt?: (y:Node)=>Node) {
  const quad = new PlaneGeometry()
  const geometry = new InstancedBufferGeometry()
  geometry.setIndex(quad.index)
  geometry.setAttribute('position', quad.attributes.position)
  geometry.setAttribute('uv', quad.attributes.uv)
  const lifetime = 1.2
  geometry.instanceCount = Math.round(lifetime * 10)
  const material = new MeshBasicNodeMaterial({
    fog: false, color: 0xffffff, blending: AdditiveBlending, premultipliedAlpha: true, transparent: true, depthWrite: false,
  })
  const clock = float(time)
  const t = float(instanceIndex).div(geometry.instanceCount).add(clock.div(lifetime)).fract()
  const phase = windPhase(vec3(tip), clock.sub(t.mul(lifetime)))
  // Let the plume clear the flue before the wind carries it across the roof.
  const wind = t.smoothstep(0, .42)
  const drift = t.mul(t).mul(1.58).add(t.mul(2.55))
  const offset = vec3(
    drift.mul(-0.34).add(phase.sin().mul(t).mul(0.39)).mul(wind),
    t.mul(phase.mul(1.42).sin().mul(0.31).add(2.65)),
    drift.add(phase.cos().mul(t).mul(0.36)).mul(wind),
  ).mul(lifetime / 2.85)
  const diameter = t.mul(phase.mul(2.4).cos().mul(0.34).add(1.64)).add(0.4).mul(0.7)
  const center = modelViewMatrix.mul(vec4(offset, 1))
  const vertex = center.add(vec4(positionGeometry.xy.mul(diameter), 0, 0))
  material.vertexNode = cameraProjectionMatrix.mul(vertex)
  // A connected white core at the flue that breaks up as it travels.
  const density = varying(t.smoothstep(0, 0.032).mul(t.oneMinus().pow(1.42)).mul(0.093))
  material.opacityNode = uv().sub(0.5).length().smoothstep(0.28, 0.34).oneMinus().mul(density)
  if (fadeAt) {
    // An additive billboard should contribute less white as it fades,
    // without adding any of the background color to the scene.
    const height = varying(cameraWorldMatrix.mul(vertex).y)
    material.opacityNode = material.opacityNode.mul(fadeAt(height).oneMinus())
  }
  const smoke = new Mesh(geometry, material)
  smoke.position.copy(tip)
  smoke.frustumCulled = false
  flue.add(smoke)
  return () => { geometry.dispose(); quad.dispose(); material.dispose(); smoke.removeFromParent() }
}
