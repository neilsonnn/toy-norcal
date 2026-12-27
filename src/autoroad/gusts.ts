import { Vector2, type Node, type Texture } from 'three/webgpu'
import { texture, uniform, vec2, vec3 } from 'three/tsl'

type Value = Node

// Shared by the canopy, smoke and flying particles.
export const baseWind = 1.25
const upwind = 35
const speed = 26
const turbulenceRate = 0.4
const gustRate = 0.6
const microgustStrength = 1.2
const offstage = new Vector2(-90, -90)

export function makeGusts(noise: Texture) {
  // Scroll the wind field independently of the fast-moving particles.
  const time = uniform(0), turbulenceTime = uniform(0)
  const fronts = uniform(new Vector2(18, offstage.y))
  let next = 1, delay = 2.1, cycle = 0
  function gust() {
    // A rapid second tap queues a crest until the older one has swept
    // past the trees. Replacing a visible crest would jerk the branches.
    const remaining = fronts.value.getComponent(next) + 37
    if (remaining > 0) {
      delay = remaining / speed
      return
    }
    fronts.value.setComponent(next, upwind)
    next = 1 - next
    delay = 2.4 + Math.sin(++cycle * 4.79) * 0.84
  }
  function tick(dt: number) {
    time.value += dt
    turbulenceTime.value = time.value * turbulenceRate
    const gustStep = dt * gustRate
    fronts.value.subScalar(speed * gustStep).max(offstage)
    delay -= gustStep
    if (delay <= 0) gust()
  }

  function broadAt(x: Value, z: Value) {
    // Three oblique waves travel west at different rates. The largest
    // spans the whole grove and bends the paths of the smaller eddies.
    const swell = x.mul(0.065).add(z.mul(0.078)).add(turbulenceTime.mul(1.7)).sin()
    const eddy = x.mul(0.097).sub(z.mul(0.115)).add(turbulenceTime.mul(3.43)).add(swell.mul(1.12)).sin()
    const roll = x.mul(0.159).add(z.mul(0.15)).add(turbulenceTime.mul(4.87)).add(eddy.mul(0.81)).sin()
    const drift = swell.mul(0.14).add(eddy.mul(0.09)).add(0.25)

    // A 24 m core with a 7 m ramp on either side gives a quick hit,
    // about a second at high speed and a quick release at each tree.
    const phase = x.add(z.mul(0.46)).add(swell.mul(2.4)).add(eddy.mul(1.38))
    const distance = vec2(phase).sub(fronts)
    const edge = distance.abs().smoothstep(12, 19)
    const envelope = edge.x.mul(edge.y).oneMinus()
    const strength = envelope.mul(eddy.mul(0.05).add(roll.mul(0.025)).add(0.925))
    const surge = drift.add(drift.oneMinus().mul(strength))
    // Steepen the middle of the wave while keeping motion at the peaks.
    const wave = eddy.mul(0.66).add(roll.mul(0.34))
    const contrast = wave.smoothstep(-0.76, 0.76).mul(1.6).sub(0.8).add(wave.mul(0.2))
    const turbulence = contrast.mul(surge.mul(0.57).add(0.48))
    const tail = distance.sub(16).abs().smoothstep(0, 13)
    const recoil = tail.x.mul(tail.y).oneMinus().mul(envelope.oneMinus())
    return vec3(surge.add(1), turbulence, recoil)
  }
  function at(x: Value, z: Value) {
    // Two smaller currents travel west at different speeds even between
    // gusts. Filter the fine octaves so nearby twigs catch a coherent burst.
    const p = vec2(x, z)
    const sweep = texture(noise, p.add(time.mul(vec2(18.6, 3.1))).mul(0.041), 3.2).rg.sub(0.5)
    const curl = texture(noise, p.add(time.mul(vec2(13.2, -4.3))).mul(0.069).add(sweep.mul(0.14)), 3.5).rg.sub(0.5)
    const rush = sweep.x.add(curl.y.mul(0.55)).smoothstep(-0.35, 0.49)
    const lift = sweep.y.mul(1.08).add(curl.x.mul(0.86))
    // The fast layer can only increase downwind speed. Lift is signed.
    const microgust = vec3(rush.mul(rush).mul(0.56), lift, 0)
    return broadAt(x, z).add(microgust.mul(microgustStrength))
  }
  function bend(base: Value, offset: Value, front: Value) {
    const crown = offset.y.mul(base.w).smoothstep(0, 11)
    const ripple = turbulenceTime.mul(3.8).add(base.x.mul(0.28)).add(base.z.mul(0.31)).sin()
    const rotation = front.x.sub(1).mul(0.4).add(0.177).mul(baseWind).sub(front.z.mul(0.092))
    return vec2(rotation.add(ripple.mul(0.021)).add(front.y.mul(0.067)), front.y.mul(0.83)).mul(crown)
  }
  return { fronts, time, turbulenceTime, at, broadAt, bend, tick, gust }
}
export type Gusts = ReturnType<typeof makeGusts>
