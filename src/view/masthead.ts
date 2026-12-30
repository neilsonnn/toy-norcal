import {CanvasTexture,Mesh,MeshBasicNodeMaterial,NearestFilter,PlaneGeometry,type Node} from 'three/webgpu'
import {mrt,positionGeometry,texture,vec4} from 'three/tsl'

// A screen-space strip under the shadow catcher. The type stays fixed when
// the camera turns and never enters the reflection probe or the depth buffer.
export function masthead(paper:Node){
  const sheet=document.createElement('canvas')
  sheet.width=sheet.height=1
  const ctx=sheet.getContext('2d')!
  // Canvas already antialiases the glyphs. Preserve that coverage one
  // texel per drawing-buffer pixel, without mipmaps or a second blur.
  function makeMask(){
    const mask=new CanvasTexture(sheet)
    mask.generateMipmaps=false
    mask.minFilter=mask.magFilter=NearestFilter
    return mask
  }
  const coverage=texture(makeMask())
  const material=new MeshBasicNodeMaterial({fog:false,depthTest:false,depthWrite:false})
  // The paper receives the shadow continuously across the glyphs. Carry
  // only their coverage to the print pass so the type can't act like a flame.
  material.colorNode=paper
  material.mrtNode=mrt({lettering:vec4(coverage.a,0,0,1)})
  const p=positionGeometry
  material.vertexNode=vec4(p.x,p.y,1,1)
  const mesh=new Mesh(new PlaneGeometry(2,2),material)
  mesh.frustumCulled=false
  mesh.renderOrder=-10
  mesh.name='Handmade Utopia'
  mesh.userData.masthead=true
  let previous:string|undefined
  function drawWide(){
    const lines=['Handmade','Utopia']
    ctx.font='900 256px "Arial Black", "Helvetica Neue", Arial, sans-serif'
    ctx.letterSpacing='-18px'
    const metrics=lines.map(text=>ctx.measureText(text))
    const leading=metrics[0].actualBoundingBoxDescent+metrics[1].actualBoundingBoxAscent+16
    const textHeight=metrics[0].actualBoundingBoxAscent+leading+metrics[1].actualBoundingBoxDescent
    const textWidth=Math.max(...metrics.map(m=>m.actualBoundingBoxLeft+m.actualBoundingBoxRight))
    const scale=Math.min(sheet.width*.985*(63/64)/textWidth,sheet.height*.94/(textHeight+12))
    ctx.translate(sheet.width/2,sheet.height/2)
    ctx.scale(scale,scale)
    for(const [i,text] of lines.entries()){
      const x=metrics[i].actualBoundingBoxLeft-textWidth/2
      const y=metrics[0].actualBoundingBoxAscent-textHeight/2+i*leading
      ctx.fillText(text,x,y)
    }
  }
  function resize(width:number,height:number,format:string){
    if(!width||!height)return
    if(sheet.width!==width||sheet.height!==height){
      coverage.value.dispose()
      sheet.width=width
      sheet.height=height
      coverage.value=makeMask()
    }else if(previous===format)return
    ctx.clearRect(0,0,width,height)
    ctx.save()
    if(format==='wide')drawWide()
    else drawBook(ctx,format==='square',format==='hero')
    ctx.restore()
    coverage.value.needsUpdate=true
    previous=format
  }
  return {mesh,resize,
    dispose(){mesh.geometry.dispose();material.dispose();coverage.value.dispose()}}
}

function drawBook(ctx:CanvasRenderingContext2D,square:boolean,hero=false){
  const sheet=ctx.canvas
  const height=square?386:518
  ctx.scale(sheet.width/386,sheet.height/height)
  function line(text:string,x:number,y:number,font:number,width:number){
    ctx.save()
    ctx.font='900 '+font+'px "Arial Black", "Helvetica Neue", Arial, sans-serif'
    ctx.translate(x,y)
    ctx.scale(width/ctx.measureText(text).width,1)
    ctx.fillText(text,0,0)
    ctx.restore()
  }
  if(hero)line('Handmade Utopia',101,67,27,252)
  else line('Handmade Utopia',91,square?152:204,18,168)
  line('Back-to-the-Land Architecture',33,height-33,12,211)
  line('in Northern California',33,height-19,12,151)
  ctx.translate(46,24)
  ctx.rotate(Math.PI/2)
  ctx.font='400 11px Georgia, "Times New Roman", serif'
  ctx.fillText('David Jacob Kramer &',0,0)
  ctx.fillText('Michael Schmelling',0,13)
}

// The unprinted grid panels share one transparent type layer in CSS.
// No paper quad or repeated texture upload in their 3D passes.
export function gridLettering(width:number,height:number){
  const sheet=document.createElement('canvas')
  sheet.width=width
  sheet.height=height
  const ctx=sheet.getContext('2d')!
  ctx.fillStyle='#f0aa62'
  drawBook(ctx,true)
  return 'url("'+sheet.toDataURL()+'")'
}
