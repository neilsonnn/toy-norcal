import {
  AdditiveBlending, BoxGeometry, BufferAttribute, Mesh, MeshBasicNodeMaterial, MeshStandardNodeMaterial, ShadowNodeMaterial,
  type Color, type Material, type Scene,
} from 'three/webgpu'
import {attribute,dFdx,dFdy,output,uniform,uv,vec3,vec4} from 'three/tsl'

// Barycentric coordinates at each original triangle corner. For an internal
// diagonal the opposite coordinate stays at one across the whole triangle.
// The animation edits only the index list and positions, never these labels.
export function writeFaceCoordinates(masks:Uint8Array,values:Uint8Array){
  for(let i=0;i<masks.length;i++){
    const mask=masks[i]
    for(let v=0;v<3;v++){
      const base=i*12+v*4
      for(let edge=0;edge<3;edge++)
        values[base+edge]=edge===v||!(mask&(1<<edge))?255:0
    }
  }
}
export function faceCoordinates(masks:Uint8Array){
  const values=new Uint8Array(masks.length*12)
  writeFaceCoordinates(masks,values)
  return new BufferAttribute(values,4,true)
}

export function makeBreakdown(background:Color,mode:'lit'|'paper'|'lines'='lit'){
  const linesOnly=mode==='lines'
  const paper=mode==='paper'?uniform(background):undefined
  const density=uniform(1)
  const edge=attribute('_faceEdge','vec4').xyz
  // Convert distances to screen pixels after all wind, slope and collapse
  // deformation. Half a stroke on either side gives one CSS pixel per seam.
  function stroke(coords:typeof edge){
    const dx=dFdx(coords),dy=dFdy(coords)
    const px=coords.div(dx.mul(dx).add(dy.mul(dy)).sqrt().max(.000001))
    const aa=density.mul(.5)
    return px.smoothstep(aa.sub(.5),aa.add(.5))
  }
  const sides=stroke(edge)
  const ink=vec3(sides.x.min(sides.y).min(sides.z))
  // Stair timbers are instanced unit boxes with one UV square per face.
  const unit=stroke(vec3(uv(),1)),reverse=stroke(vec3(uv().oneMinus(),1))
  const boxInk=vec3(unit.x.min(unit.y).min(reverse.x).min(reverse.y))
  // Cache the three combinations separately so switching never edits the
  // real materials or drops their deformation and shadow bindings.
  const variants=Array.from({length:3},()=>new Map<Material,MeshStandardNodeMaterial|ShadowNodeMaterial|MeshBasicNodeMaterial>())
  const originals=new Map<Mesh,Material>()
  function render(scene:Scene,ratio:number,draw:()=>void,wire=true,clay=false){
    if(!wire&&!clay){draw();return}
    // A fine stroke in the supersampled grid AO pass, independent of display density.
    density.value=linesOnly?.625:paper?1.25:ratio
    const cache=variants[clay?(wire?2:1):0]
    try{
      scene.traverseVisible(mesh=>{
        if(!(mesh instanceof Mesh)||mesh.userData.masthead||Array.isArray(mesh.material))return
        const base=mesh.material
        // Keep the real ground shadow catcher and depth plane in both modes.
        if(!base.colorWrite||base instanceof ShadowNodeMaterial)return
        if(paper&&base.blending===AdditiveBlending)return
        const g=mesh.geometry,masks=g.userData.edgeMask
        const line=wire&&(masks?ink:g instanceof BoxGeometry?boxInk:null)
        if(!clay&&!line)return
        if(line&&masks&&!g.hasAttribute('_faceEdge'))g.setAttribute('_faceEdge',faceCoordinates(masks))
        let variant=cache.get(base)
        if(!variant){
          if(linesOnly&&line){
            // Transparent interiors still write depth so the far side of the
            // cabin does not show through the near wall.
            variant=new MeshBasicNodeMaterial({side:base.side,fog:false})
            variant.positionNode=base.positionNode??null
            variant.fragmentNode=vec4(0,0,0,line.x.oneMinus())
          }else if(clay){
            if(paper){
              // Use the same shadow mask as the ground. Opaque geometry
              // still writes normals and depth for the contact shading pass.
              variant=new ShadowNodeMaterial({side:base.side,fog:false,transparent:false})
              variant.outputNode=vec4(vec3(paper).mul(output.a.oneMinus()),1)
            }else{
              variant=new MeshStandardNodeMaterial({
                roughness:1,metalness:0,side:base.side,fog:false,
              })
              // Share the live ground color so cached materials follow every
              // change of paper. The sun, fill and AO still model the form.
              variant.color=background
            }
            variant.positionNode=base.positionNode??null
            if(base.blending===AdditiveBlending)variant.visible=false
            else if(!masks&&base.alphaTest&&base.colorNode){
              // Preserve the cutout of each leaf in the beauty and shadow passes.
              variant.opacityNode=base.colorNode.a
              variant.alphaTest=base.alphaTest
              variant.castShadowNode=base.castShadowNode
            }
          }else{
            variant=base.clone()
            variant!.fog=base.fog
          }
          if(line&&!linesOnly){
            const color=variant!.outputNode??output
            variant!.outputNode=vec4(color.rgb.mul(line),color.a)
          }
          cache.set(base,variant!)
          base.addEventListener('dispose',()=>{cache.delete(base);variant!.dispose()})
        }else if(!clay&&!linesOnly&&variant.fog!==base.fog){
          variant.fog=base.fog
          variant.needsUpdate=true
        }
        originals.set(mesh,base)
        mesh.material=variant
      })
      draw()
    }finally{
      for(const [mesh,original] of originals)mesh.material=original
      originals.clear()
    }
  }
  return {render,dispose(){
    for(const cache of variants){
      for(const material of cache.values())material.dispose()
      cache.clear()
    }
  }}
}
