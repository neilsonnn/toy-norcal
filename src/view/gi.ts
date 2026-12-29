import {
  AdditiveBlending, Mesh, PerspectiveCamera, PostProcessing, UnsignedByteType, Vector2,
  type Material, type Node, type OrthographicCamera, type Scene, type TextureNode, type WebGPURenderer,
} from 'three/webgpu'
import { diffuseColor, float, Fn, mrt, normalView, output, pass, sample, uniform, uv, vec2, vec4 } from 'three/tsl'
import { ao } from 'three/addons/tsl/display/GTAONode.js'
import { ssgi } from 'three/addons/tsl/display/SSGINode.js'

// r181 exposes both of these methods on SSGINode, but omits them in @types.
type Bounce=ReturnType<typeof ssgi>&{
  setSize(width:number,height:number):void
  getTextureNode():TextureNode
}

export type LightingMode='ao'|'gi'|'off'
export function makeGI(renderer:WebGPURenderer,scene:Scene,camera:OrthographicCamera,mobile:boolean,paper:Node,fade:Node,paperWeight:Node){
  const source=pass(scene,camera,{samples:0})
  // Additive smoke should leave the underlying buffers alone. The shadow
  // catcher still supplies a normal and depth, even on unshadowed paper.
  const solid=uniform(1).onObjectUpdate(({material})=>material?.blending===AdditiveBlending?0:1)
  const fades=uniform(1).onObjectUpdate(({material})=>material&&'fog' in material&&material.fog===false?0:1)
  const buffers=mrt({
    output,
    normals:vec4(normalView.mul(.5).add(.5),1).mul(solid),
    albedo:vec4(diffuseColor.rgb.mul(fade.mul(fades).oneMinus()),paperWeight.mul(fades).oneMinus()).mul(solid),
  })
  source.setMRT(buffers)
  const beauty=source.getTextureNode(),depth=source.getTextureNode('depth')
  const normals=source.getTextureNode('normals'),albedo=source.getTextureNode('albedo')
  normals.value.type=albedo.value.type=UnsignedByteType
  const normal=sample(coord=>normals.sample(coord).rgb.mul(2).sub(1))

  // The add-on reads a perspective FOV for its world-space radius. Use
  // screen-space sampling and the actual orthographic inverse for positions.
  // This camera only carries uniforms, it never draws or changes the framing.
  const projection=new PerspectiveCamera(45,1,camera.near,camera.far)
  projection.projectionMatrix=camera.projectionMatrix
  projection.projectionMatrixInverse=camera.projectionMatrixInverse
  const gi=ssgi(beauty,depth,normal,projection) as Bounce
  gi.useScreenSpaceSampling.value=true
  gi.useTemporalFiltering=false
  gi.sliceCount.value=mobile?2:3
  gi.stepCount.value=mobile?6:8
  gi.thickness.value=.38
  gi.backfaceLighting.value=.12
  gi.giIntensity.value=5
  gi.aoIntensity.value=.8

  // Bound the ray budget on high-DPI displays. Only trace indirect light
  // at reduced resolution. The house, shadows and reflections stay native.
  const texel=uniform(new Vector2())
  const resize=gi.setSize.bind(gi)
  gi.setSize=(w,h)=>{
    const ratio=Math.min(.65,Math.sqrt((mobile?240000:920000)/(w*h)))
    const width=Math.max(1,Math.round(w*ratio)),height=Math.max(1,Math.round(h*ratio))
    texel.value.set(1/width,1/height)
    resize(width,height)
  }

  // Filter light and occlusion together using nearby, coplanar samples.
  // No history buffer to ghost when a roof drops or a new design arrives.
  const occ=ao(depth,normal,camera)
  occ.radius.value=.58
  occ.thickness.value=.42
  occ.samples.value=mobile?8:16
  occ.distanceExponent.value=1.5
  const center=uv()
  const beautyAt=beauty.sample(center)
  const linear=(z:Node)=>z.mul(camera.far-camera.near)
  const filter=(bounce:TextureNode,step:Node)=>Fn(()=>{
    const z=linear(depth.sample(center).r).toVar(),n=normal.sample(center).normalize().toVar()
    const sum=bounce.sample(center).toVar(),total=float(1).toVar()
    for(const [x,y] of [[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[1,1],[-1,1],[1,-1]]){
      const at=center.add(vec2(x,y).mul(step)).toVar()
      const depthGap=linear(depth.sample(at).r).sub(z).abs()
      const facing=n.dot(normal.sample(at)).saturate()
      const weight=facing.mul(facing).mul(depthGap.smoothstep(.045,.28).oneMinus()).mul(x*y ? .55 : 1).toVar()
      sum.addAssign(bounce.sample(at).mul(weight))
      total.addAssign(weight)
    }
    return sum.div(total)
  })()
  const shade=filter(occ.getTextureNode(),vec2(1).div(occ.resolution)).r
  // Keep the paper portion of a faded surface free of occlusion and
  // indirect light. Albedo alpha excludes only the top (paper) fade.
  const surface=albedo.sample(center)
  const lit=beautyAt.rgb.sub(paper.mul(surface.a.oneMinus()))
  const ambient=beautyAt.rgb.sub(lit.mul(shade.oneMinus()).mul(.64))
  const filtered=filter(gi.getTextureNode(),texel)
  const indirect=filtered.rgb.mul(surface.rgb)
  const shaded=beautyAt.rgb.sub(lit.mul(filtered.a.oneMinus()).mul(.78)).add(indirect.mul(beautyAt.a))
  const outputFor=(rgb:Node)=>new PostProcessing(renderer,vec4(rgb,beautyAt.a))
  const plain={ao:outputFor(ambient),gi:outputFor(shaded)}
  const keyed=new WeakSet<Material>()
  function render(mode:Exclude<LightingMode,'off'>){
    // Tree materials also draw into the single-output forest cube. Separate
    // the three-output shader in the renderer's program cache.
    scene.traverseVisible(child=>{
      if(!(child instanceof Mesh))return
      for(const material of Array.isArray(child.material)?child.material:[child.material]){
        if(keyed.has(material))continue
        const key=material.customProgramCacheKey.bind(material)
        material.customProgramCacheKey=()=>key()+(renderer.getMRT()===buffers?'|indirect':'')
        keyed.add(material)
      }
    })
    const {width,height}=renderer.domElement
    const area=Math.max(1,width*height)
    if(mode==='ao')occ.resolutionScale=Math.min(.85,Math.sqrt((mobile?360000:1400000)/area))
    // Screen-space radius in r181 is specified in 32nds of the image width.
    if(mode==='gi')gi.radius.value=Math.min(6,Math.max(.5,32*1.65*camera.zoom/(camera.right-camera.left)))
    plain[mode].render()
  }
  return {render,dispose(){
    for(const effect of Object.values(plain))effect.dispose()
    occ.dispose();gi.dispose();source.dispose()
  }}
}
