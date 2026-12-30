import { type Carpenter, iron, shadowWood, wood, zinc } from './joinery'
import { add, avg, clamp, clip, cross, dot, lerp, lift, mix, next, norm, normal, random, rect, scale, sub, subtract, unit, up, type P, type UV } from './math'
import { stockCuts } from './stock'
import { planRoofCanvas } from './roofCanvas'

export function sagProfile(x:number,y:number,z:number,span:number,depth:number,scar:number) {
  const a=x/span,b=z/depth
  const k=0.5+0.5*Math.sin(a*4+b*2.7+scar)
  return (0.12+1.02*k*k+0.057*Math.sin(b*9))*clamp((y+0.22)/0.9)
}
export function settle(c:Carpenter,p:P) {
  return lift(p,-c.r.sag*sagProfile(...p,c.r.span,c.r.depth,c.scar))
}
export function rafter(c:Carpenter,a:P,b:P,width=0.111,height=0.148,guide:P=up) {
  const mid=mix(a,b,0.5)
  if(c.broken(mid,c.r.gaps*0.81))return
  const n=c.r.sag>0.08?Math.max(1,Math.round(norm(sub(a,b))/1.48)):1
  c.out.solid.mark('rafters',()=>{
    for(let j=0;j<n;j++){
      const p=settle(c,mix(a,b,j/n)),q=settle(c,mix(a,b,(j+1)/n))
      c.beam(p,q,width,height,c.tint(wood,0.14),guide,0.011)
    }
  })
}
function positive(path:UV[]) {
  let area=0
  path.forEach(([x,y],i)=>{const [a,b]=next(path,i);area+=x*b-y*a})
  return area<0?path.reverse():path
}
const clipTo = (poly:UV[], outline:UV[]) => {
  for(let i=0;i<outline.length && poly.length>=3;i++) {
    const [x,y]=outline[i],[u,v]=next(outline,i)
    poly=clip(poly,([s,h])=>(u-x)*(h-y)-(v-y)*(s-x))
  }
  return poly
}
/** Work in the actual inclined plane. Horizontal courses on a facet and the
 * vertical staves on a butterfly roof share the same polygon clipper. */
export function roofSurface(c:Carpenter,path:P[],axis:P,lights=0,small=false,outward?:P) {
  if(path.length<3) return
  // Consume exactly one draw from the facet's own stream. Clipping, shifting
  // a skylight, or exposing new courses can't reseed neighbouring facets.
  const source=c.rand, seed=source()*0x100000000
  const stream=(key:string)=>{
    c.rand=random(seed,key)
    if(c.out.solid.roofKeys)c.roofPiece(key)
  }
  try {
    sheathe(c,path,axis,lights,small,outward,stream)
  } finally {
    c.roofPiece('')
    c.rand=source
  }
}
function sheathe(c:Carpenter,path:P[],axis:P,lights:number,small:boolean,outward:P|undefined,stream:(key:string)=>void) {
  const r=c.r,origin=path[0]
  const nn=normal(path)
  const n=dot(nn,outward??up)<0?scale(nn,-1):nn
  let across=unit(sub(axis,scale(n,dot(axis,n))))
  if(norm(across)<0.1) across=unit(sub(path[1],path[0]))
  let slope=unit(cross(n,across))
  if(slope[1]<-1e-7){slope=scale(slope,-1);across=scale(across,-1)}
  const uv=(p:P):UV=>[dot(sub(p,origin),across),dot(sub(p,origin),slope)]
  const surface=(x:number,y:number,z=0)=>settle(c,add(add(add(origin,across,x),slope,y),n,z))
  const outline=positive(path.map(uv))
  const xs=outline.map(p=>p[0]),ys=outline.map(p=>p[1])
  const left=Math.min(...xs),right=Math.max(...xs),base=Math.min(...ys),high=Math.max(...ys)
  const w=right-left,h=high-base
  if(w<0.01||h<0.01)return
  const cuts:UV[][]=[]
  // Only skylights are local roof cuts. The shared room solids trim stacked
  // additions as well, without a phantom hole beneath a detached upper room.
  const split=(poly:UV[])=> {
    let polys=[poly]
    // Don't split an unrelated board along the infinite extension of a
    // skylight jamb. Such cuts introduce spurious end grain and bevels.
    for(const cut of cuts)polys=polys.flatMap(p=>clipTo(p,cut).length<3?[p]:subtract(p,cut))
    return polys
  }
  const outside=(q:UV)=>cuts.some(cut=>cut.every(([x,y],i)=>{
    const [u,v]=next(cut,i)
    return (u-x)*(q[1]-y)-(v-y)*(q[0]-x)>=0
  }))
  if(!small) {
    const pitch=Math.min(0.86,w/2)
    for(let i=1;i*pitch<w-0.11;i++) {
      stream('rafter'+i)
      const x=left+i*pitch
      const line=clipTo(rect(x-0.041,x+0.041,base-0.078,high+0.031),outline)
      if(line.length<3)continue
      const xx=line.map(p=>p[1]),a=Math.min(...xx),b=Math.max(...xx)
      const pieces=split(rect(x-0.041,x+0.041,a-0.104,b))
      for(const part of pieces) {
        const values=part.map(p=>p[1]),start=Math.min(...values),end=Math.max(...values)
        if(end-start<0.053||outside([x,(start+end)*0.5]))continue
        if(c.broken(surface(x,start),r.gaps*0.77))continue
        const tail=r.cover==='patchwork'?-0.083+c.hand(0.148):0
        c.out.solid.mark('infill',()=>c.out.solid.mark('rafters',()=>{
          c.beam(surface(x,start+tail,-0.094),surface(x,end,-0.094),0.089,0.145,wood,n,0.01)
        }))
      }
    }
  }
  if(r.cover==='rafters')return
  if(c.timelapse&&!small)planRoofCanvas(c,outline,surface,left,right)
  for(let i=0;i<lights;i++){
    stream('sky'+i)
    const center=lerp(left,right,(i+1)/(lights+1))
    const dx=Math.min(0.473,w/(lights+1)*0.283)
    const cut=clipTo(rect(center-dx,center+dx,base+h*0.38,base+h*0.806),outline)
    if(cut.length<3)continue
    for(const part of split(cut)){
      if(part.length<3)continue
      const pane=part.map(([x,y])=>surface(x,y,0.067))
      if(!c.broken(avg(pane)))c.pane(pane,n)
      pane.forEach((p,k)=>c.beam(p,next(pane,k),0.084,0.124,c.accent,n))
    }
    cuts.push(cut)
  }
  const mixed=r.cover==='patchwork'
  const metal=r.cover==='standing seam', courses=r.cover==='shingle'
  const pitch=courses?(small?0.34:0.46):metal?0.56:mixed?0.498:0.359
  stream('stock')
  const joints=stockCuts(courses?h:w,pitch,()=>c.jitter(metal?0.11:0.28))
  for(let i=0;i<joints.length-1;i++){
    const y0=courses?base+joints[i]:base,y1=courses?base+joints[i+1]:high
    stream('course'+i)
    const bands=courses?stockCuts(w,(small?1.46:1.91)*(0.78+0.34*c.rand()),()=>c.jitter(0.235)):[joints[i],joints[i+1]]
    for(let j=0;j<bands.length-1;j++){
      const a=left+bands[j],b=left+bands[j+1]
      const low=y0-(courses?0.032:0),top=y1+0.022
      const piece=clipTo(rect(a,b-(j===bands.length-2?0:0.006),low,top),outline)
      if(piece.length<3)continue
      const key='skin'+i+'/'+j
      stream(key)
      const replacement=mixed?c.rand():0.5
      const skin=c.tint(metal?zinc:replacement>0.84?c.accent:replacement<0.13?shadowWood:wood,metal?0.087:mixed?0.333:0.256)
      const offset=c.jitter(0.039),wobble=c.jitter(0.071)
      const check=mixed||r.cover==='boards'
      const loCut=check?c.hand(0.124)-0.047:0,hiCut=check?c.hand(0.092)+0.038:0
      // Sample the original stock's four corners. Newly clipped vertices
      // inherit the same warp even when the polygon's first vertex changes.
      const warp=(amount:number)=>{
        const a=c.jitter(amount),b=c.jitter(amount),d=c.jitter(amount),e=c.jitter(amount)
        return (u:number,v:number)=>lerp(lerp(a,b,u),lerp(d,e,u),v)
      }
      const bend=warp(metal?0.004:0.018)
      const twist=warp(metal?0.009:check?0.052:0.033)
      const ragged=warp(metal?0.041:mixed?0.183:0.094)
      for(const poly of split(piece)) {
        if(poly.length<3)continue
        stream(key+'/cut')
        const points=poly.map(([x,y])=>{
          const u=clamp((x-a)/(b-a)),t=clamp((y-low)/(top-low))
          const lip=courses?0.082*(1-t):metal?0.024:0.045
          const toe=clamp(1-(y-low)/0.09),head=clamp(1-(top-y)/0.09)
          const shift=clamp((top-low)/0.25)*(toe*(loCut+ragged(u,t))+head*(hiCut+(mixed?0.48:0.33)*ragged(u,t)))
          return surface(x+bend(u,t),y+shift,lip+offset+wobble*(t-0.5)+(check?0.091:0.052)+twist(u,t))
        })
        const center=avg(points)
        if(c.broken(center,Math.min(1,r.loss*1.11)))continue
        // Keep repairs off the clipped edge boards. Register the four
        // bearing corners before nicking the plank's edge.
        if(!metal&&i>0&&i<joints.length-2&&c.out.solid.repairSites)c.repairSite(key,points,n)
        // Pick the same side of a plank every time. "Longest edge" can
        // alternate every frame as two near-equal sides exchange order.
        if(!metal&&c.rand()<r.rough*0.86){
          const along=courses?0:1,across=1-along
          const length=courses?b-a:top-low
          const target=(courses?a:low)+length*(0.35+c.rand()*0.31)
          const edge=courses?Math.max(low,base):a
          for(let k=0;k<poly.length;k++){
            const p=poly[k],q=next(poly,k)
            if(Math.abs(p[across]-edge)>1e-5||Math.abs(q[across]-edge)>1e-5)continue
            const distance=Math.min(Math.abs(target-p[along]),Math.abs(target-q[along]))
            if((target-p[along])*(target-q[along])>=0)continue
            const fade=clamp((length-1.06)/0.24)*clamp((distance-0.035)/0.16)
            if(!fade)continue
            const t=(target-p[along])/(q[along]-p[along])
            const mid=mix(points[k],next(points,k),t)
            points.splice(k+1,0,add(add(mid,n,fade*c.jitter(0.053)),unit(sub(mid,center)),fade*0.033))
            break
          }
        }
        c.slab(points,scale(n,metal?0.046:courses?0.129:0.119),skin,metal?0.005:0.017)
        if(metal && b<right-0.01){
          const line=poly.filter(v=>Math.abs(v[0]-b)<0.008)
          if(line.length>=2)c.beam(surface(...line[0],0.114),surface(...line[1],0.114),0.03,0.09,iron,n)
        }
      }
    }
  }
  if(mixed&&!small&&w>1.03&&h>0.88) {
    // A short patch of scavenged roof tin fastened over the leaking edge.
    stream('tin')
    const side=c.rand()<0.5?-1:1
    const width=Math.min(w*0.66,0.71+c.rand()*1.02)
    const start=side<0?left-0.04:right-width+0.04
    const end=start+width
    const bottom=base-0.06,top=base+h*(0.38+c.rand()*0.59)
    const shift=c.hand(0.12)
    const metal=c.rand()<0.71
    const cut=clipTo([[start,bottom],[end,bottom],[end+shift,top],[start+shift,top+0.026]],outline)
    const stock=metal?c.tint(zinc,0.174):c.tint(shadowWood,0.167)
    for(const panel of split(cut)) {
      if(panel.length<3)continue
      const plate=panel.map(([x,y])=>surface(x,y,0.203+0.031*(top-y)/(top-bottom)))
      if(c.broken(avg(plate)))continue
      c.slab(plate,scale(n,0.053),stock,0.007)
      if(metal) {
        for(let x=start+0.078;x<end;x+=0.151){
          const path=clipTo([[x,bottom],[x+0.026,bottom],[x+shift+0.026,top],[x+shift,top]],panel)
          if(path.length>2)c.slab(path.map(([x,y])=>surface(x,y,0.24+0.031*(top-y)/(top-bottom))),scale(n,0.035),stock)
        }
      }
    }
    stream('patch-board')
    const y=base+h*(0.15+c.rand()*0.59)
    const x0=side<0?end-0.14:left+0.14
    const x1=side<0?right-0.12:start+0.11
    const off=c.hand(0.34)
    const run=clipTo([[x0,y],[x1,y+off],[x1,y+off+0.118],[x0,y+0.127]],outline)
    if(x1-x0>0.71&&c.rand()<0.71)for(const patch of split(run)){
      if(patch.length<3)continue
      const board=patch.map(([x,y])=>surface(x,y,0.265))
      if(!c.broken(avg(board)))c.slab(board,scale(n,0.108),c.tint(wood),0.011)
    }
  }
}
