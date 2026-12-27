import { clamp, type P } from './math'
import type { Batch, Stage } from './joinery'
import type { Layout } from './layout'
import { axes, ease, type Parameters } from './sequence'

/** Reuse the actual cut stock. Re-running all of the generator's seeded cuts
 * at in-between dimensions changes the number of planks, then all later cuts.
 * Instead bind the vertices to independent spans between construction planes. */
const stride=8
function terrain(p:Parameters,m:number[]) {
  const [sx,,sz]=p.slope
  const d=Math.max(0.2,m[5]-sx*m[4]-sz*m[6])
  return (x:number,z:number)=>Math.max(0.08,((m[1]-sx*m[0]-sz*m[2])*x+
    (m[9]-sx*m[8]-sz*m[10])*z+m[13]-sx*m[12]-sz*m[14])/d)
}
export function bind(layout:Layout,p:Parameters) {
  const frame=layout.active[0],height=terrain(p,frame.matrix.elements)
  return (data:Float32Array,i:number,world:P,main=true)=>{
    const [x,y,z]=frame.toLocal(world)
    // Only the main room changes roof profile. A wing travels with its
    // socket and keeps the length of its own rafters until it folds in.
    const v=clamp(z/p.depth,-0.58,0.58)
    const u=clamp((x/p.span-v*p.skew)/(1+2*p.taper*v),-0.58,0.58)
    const wall=main?clamp(y/p.height):0,roof=main?clamp((y-p.height)/p.rise):0
    const h=height(x,z),k=clamp(-y/h)
    data[i]=u
    data[i+1]=v
    data[i+2]=x-(u*(1+2*v*p.taper)+p.skew*v)*p.span
    data[i+3]=z-v*p.depth
    data[i+4]=y-wall*p.height-roof*p.rise+h*k
    data[i+5]=wall
    data[i+6]=roof
    data[i+7]=k
  }
}

export function warp(p:Parameters) {
  const m=axes(p).elements,h=terrain(p,m)
  return (coords:Float32Array,i:number,out:Float32Array|P,j:number)=>{
    const u=coords[i],v=coords[i+1]
    const x=(u*(1+2*v*p.taper)+p.skew*v)*p.span+coords[i+2]
    const z=v*p.depth+coords[i+3]
    const y=coords[i+4]+coords[i+5]*p.height+coords[i+6]*p.rise-coords[i+7]*h(x,z)
    out[j]=m[0]*x+m[4]*y+m[8]*z+m[12]
    out[j+1]=m[1]*x+m[5]*y+m[9]*z+m[13]
    out[j+2]=m[2]*x+m[6]*y+m[10]*z+m[14]
  }
}
export type Warp=ReturnType<typeof warp>
const stagger:Record<Stage,number>={Footings:-0.09,Floors:-0.067,Structure:-0.04,Cladding:0,Windows:0,Details:0.02,Roof:0.074}

/** The two houses share dimensions during the handover. Transfer the
 * different cuts a few planks at a time from the left end to the right.
 * A wing works as one joint, with a pivot at the wall it attaches to. */
function joint(layout:Layout,p:Parameters,id:string,stage:Stage,point:P) {
  const main=layout.active[0]
  const f=layout.frames.get(id)!
  const wing=main!==f
  const [x,,z]=main.toLocal(wing?f.toWorld([0,0,0]):point)
  const key=clamp(1.42*(x/p.span-0.47*z/p.depth),-1,1)
  const middle=0.5+key*0.207+(wing?0:stagger[stage])
  const anchor=wing?main.toWorld([clamp(x,-0.42*p.span,0.42*p.span),f.region.dock==='above'?p.height:0,clamp(z,-0.42*p.depth,0.42*p.depth)]):point
  return {wing,middle,anchor}
}
export function sizeAt(middle:number,wing:boolean,phase:number,incoming:boolean){
  const d=incoming?phase-middle:middle-phase
  return wing?ease(d,-0.17,0.23):ease(d,-0.119,0.08)
}

export function stock(batch:Batch,layout:Layout,p:Parameters) {
  const encode=bind(layout,p)
  const coords=new Float32Array(batch.count*stride)
  const position=new Float32Array(batch.position.length)
  const normal=new Float32Array(position.length)
  const {ranges,ends}=batch
  const cuts:{first:number;last:number;wing:boolean;middle:number;pin:Float32Array}[]=[]
  let j=0
  for(const range of ranges) {
    let first=range.start
    const limit=range.start+range.count
    while(first<limit){
      while(ends[j]<=first)j++
      const last=Math.min(limit,ends[j]??limit)
      let x=0,y=0,z=0
      for(let v=first;v<last;v++){
        const i=v*3
        const point:P=[batch.position[i],batch.position[i+1],batch.position[i+2]]
        x+=point[0];y+=point[1];z+=point[2]
        encode(coords,v*stride,point,range.id===layout.active[0].region.id)
      }
      const n=last-first
      const {wing,middle,anchor}=joint(layout,p,range.id,range.stage,[x/n,y/n,z/n])
      const pin=new Float32Array(stride)
      encode(pin,0,anchor,!wing)
      cuts.push({first,last,wing,middle,pin})
      first=last
    }
  }
  function apply(move:Warp,phase:number,incoming:boolean) {
    if(incoming?phase===1:phase===0){
      position.set(batch.position)
      normal.set(batch.normal)
      return
    }
    const anchor:P=[0,0,0]
    for(const {first,last,middle,wing,pin} of cuts){
      const k=sizeAt(middle,wing,phase,incoming)
      if(k===0) {
        position.fill(0,first*3,last*3)
        continue
      }
      for(let v=first;v<last;v++)move(coords,v*stride,position,3*v)
      if(k<1){
        move(pin,0,anchor,0)
        for(let i=3*first;i<3*last;i+=3) {
          position[i]=anchor[0]+(position[i]-anchor[0])*k
          position[i+1]=anchor[1]+(position[i+1]-anchor[1])*k
          position[i+2]=anchor[2]+(position[i+2]-anchor[2])*k
        }
      }
    }
    flatNormals(position,normal)
  }
  return {position,normal,apply}
}

/** A deformed gable and a tilted pane both need the *new* normal for
 * accurate shadows and forest reflections. Faces are non-indexed. */
function flatNormals(a:Float32Array,n:Float32Array){
  for(let i=0;i<a.length;i+=9){
    const bx=a[i+3]-a[i],by=a[i+4]-a[i+1],bz=a[i+5]-a[i+2]
    const cx=a[i+6]-a[i],cy=a[i+7]-a[i+1],cz=a[i+8]-a[i+2]
    const x=by*cz-bz*cy,y=bz*cx-bx*cz,z=bx*cy-by*cx
    const len=x*x+y*y+z*z
    if(len<1e-19)continue
    const f=1/Math.sqrt(len)
    n[i]=n[i+3]=n[i+6]=x*f
    n[i+1]=n[i+4]=n[i+7]=y*f
    n[i+2]=n[i+5]=n[i+8]=z*f
  }
}

export function tether(layout:Layout,p:Parameters,id:string,stage:Stage,point:P){
  const {wing,middle,anchor}=joint(layout,p,id,stage,point)
  const coords=new Float32Array(2*stride)
  const encode=bind(layout,p)
  encode(coords,0,point,!wing)
  encode(coords,stride,anchor,!wing)
  return (move:Warp,phase:number,incoming:boolean)=>{
    const k=sizeAt(middle,wing,phase,incoming)
    const at:P=[0,0,0],pivot:P=[0,0,0]
    move(coords,0,at,0)
    if(k<1&&wing) {
      move(coords,stride,pivot,0)
      for(let a=0;a<3;a++)at[a]=pivot[a]+(at[a]-pivot[a])*k
    }
    return {at,k}
  }
}
