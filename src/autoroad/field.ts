import {
  HalfFloatType, MeshBasicNodeMaterial, QuadMesh, RenderTarget, StorageTexture,
  type Node, type Texture, type WebGPURenderer,
} from 'three/webgpu'
import { Fn, instanceIndex, int, ivec2, textureStore, uv, vec2 } from 'three/tsl'

type Value = Node

// Two half-float buffers stay on the GPU. Each step reads the previous state
// and writes a separate surface, so every cell sees the same instant in time.
export function createField(
  renderer: WebGPURenderer, width: number, height: number,
  update: (source: Texture, cell: Value, first: boolean) => Value,
) {
  function buffer() {
    if ('isWebGPUBackend' in renderer.backend) {
      const texture = new StorageTexture(width, height)
      texture.type = HalfFloatType
      return { texture, target: null, dispose: () => texture.dispose() }
    }
    const target = new RenderTarget(width, height, { type: HalfFloatType, depthBuffer: false })
    return { texture: target.texture, target, dispose: () => target.dispose() }
  }
  const a = buffer(), b = buffer()
  function pass(source: typeof a, dest: typeof a, first: boolean) {
    if (dest.target) {
      // WebGL 2 runs the same update in a full-screen fragment pass.
      const material = new MeshBasicNodeMaterial()
      material.fragmentNode = Fn(() => update(source.texture, ivec2(uv().mul(vec2(width, height))), first))()
      const quad = new QuadMesh(material)
      return { run() {
        renderer.setRenderTarget(dest.target)
        quad.render(renderer)
        renderer.setRenderTarget(null)
      }, dispose() { material.dispose() } }
    }
    const kernel = Fn(() => {
      const id = int(instanceIndex)
      const cell = ivec2(id.mod(int(width)), id.div(int(width)))
      textureStore(dest.texture, cell, update(source.texture, cell, first))
    })().compute(width * height)
    return { run(count?: number) { renderer.compute(kernel, count) }, dispose() { kernel.dispose() } }
  }
  const first = pass(a, b, true), second = pass(b, a, false)
  // After the second pass, b still holds the previous simulation substep.
  return { texture: a.texture, previous: b.texture,
    step(count?: number) { first.run(count); second.run(count) },
    dispose() { first.dispose(); second.dispose(); a.dispose(); b.dispose() },
  }
}
