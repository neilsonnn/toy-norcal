import type { Passage } from './passages'
import type { Region } from './recipe'
import { subtractStock, type Cell, type Shell } from './convex'
import { Spatial } from './spatial'
import type { Edge, Frame, Layout } from './layout'
import { add, avg, axisX, axisZ, bounds, clamp, cross, dot, hash, lerp, lift, next, norm, normal, random, scale, sub, tau, unit, up, type P, type Random } from './math'

/** Linear albedo, metallic, roughness. Same palette as the AutoRoad carving kit. */
export type Surface = [number,number,number]
export const wood:Surface=[0.132,0,0.89]
export const trim:Surface=[0.192,0,0.89]
export const silver:Surface=[0.232,0,0.93]
export const shadowWood:Surface=[0.076,0,0.94]
export const iron:Surface=[0.156,0.58,0.38]
export const steel:Surface=[0.58,0.91,0.32]
export const zinc:Surface=[0.22,0.48,0.46]
export const glass:Surface=[0.018,0,0.062]
export const light:Surface=[0.56,0,0.4]
export const stain=(s:Surface,k:number):Surface=>[s[0]*k,s[1],s[2]]
export const stages = ['Footings','Floors','Structure','Cladding','Windows','Details','Roof'] as const
export type Stage = typeof stages[number]
export type Flight={
  id:string,landing:P,out:P,across:P,kind:'steps'|'ladder'|'ramp'
  style:'plain'|'wide'|'dogleg'|'suspended'
}

// A weathered finish alone (including the Worn preset) still has working
// windows. Once boards or posts start failing, the whole room loses its glass.
export const dilapidated=(r:Pick<Region,'loss'|'gaps'>)=>r.loss>=.12||r.gaps>=.1

/** Nonindexed, flat shaded stock. Append triangles directly to typed arrays.
 * Every part and stage has a contiguous draw range. No Three object per board. */
export class Batch {
  count=0
  // Bits name the three outside edges opposite a, b and c. Fan spokes
  // are render-only and must never show in the construction drawing.
  edgeMask:Uint8Array
  position:Float32Array
  normal:Float32Array
  surface:Float32Array
  ranges:{id:string;stage:Stage;start:number;count:number}[]=[]
  /** Vertex boundaries in cutting order. Retain whole planks when animating
   * between unlike roofs, without storing a separate mesh for every piece. */
  ends:number[]=[]
  // Piece indices in ends, shared by the editor and the decay sequence.
  // Only needed when recutting a living house. A board keeps its identity
  // across changes in plank count, triangulation and clipping.
  roofKeys?:Map<number,string>
  repairSites?:{source:number;key:string;face:P[]}[]
  readonly furnishings=new Set<number>()
  readonly furnitureGroups:{first:number,end:number}[]=[]
  readonly rigid=new Map<number,number>()
  readonly hanging=new Set<number>()
  // A stove or kettle can tip over, but its handles and doors go with it.
  bind(emit:()=>void){
    this.endPiece()
    const first=this.ends.length
    emit()
    this.endPiece()
    if(this.ends.length>first)this.rigid.set(first,this.ends.length)
  }
  readonly embers=new Set<number>()
  readonly muntins=new Set<number>()
  readonly painted=new Set<number>()
  readonly tarps=new Set<number>()
  readonly roofTarps=new Set<number>()
  readonly flues=new Set<number>()
  readonly braces=new Set<number>()
  readonly rafters=new Set<number>()
  readonly plates=new Set<number>()
  readonly uprights=new Set<number>()
  readonly piles=new Set<number>()
  readonly joists=new Set<number>()
  readonly decking=new Set<number>()
  readonly stringers=new Set<number>()
  readonly treads=new Set<number>()
  adaptive=false
  readonly bearings:P[]=[]
  readonly flights:Flight[]=[]
  readonly stairRuns:{start:number,end:number,top:P,foot:P}[]=[]
  readonly rails=new Set<number>()
  readonly infill=new Set<number>()
  mark(tag:'furnishings'|'hanging'|'embers'|'muntins'|'painted'|'tarps'|'roofTarps'|'flues'|'braces'|'rafters'|'plates'|'uprights'|
    'piles'|'joists'|'decking'|'stringers'|'treads'|'rails'|'infill',emit:()=>void){
    this.endPiece()
    const start=this.ends.length
    emit()
    this.endPiece()
    if(tag==='furnishings'&&this.ends.length>start)this.furnitureGroups.push({first:start,end:this.ends.length})
    for(let i=start;i<this.ends.length;i++)this[tag].add(i)
  }
  endPiece(){if(this.count&&this.ends.at(-1)!==this.count)this.ends.push(this.count)}
  constructor(size=4096) {
    this.edgeMask=new Uint8Array(Math.ceil(size/3))
    this.position=new Float32Array(size*3)
    this.normal=new Float32Array(size*3)
    this.surface=new Float32Array(size*3)
  }
  reserve(n:number) {
    if(n<=this.position.length) return
    const masks=new Uint8Array(this.edgeMask.length*2)
    masks.set(this.edgeMask)
    this.edgeMask=masks
    for(const key of ['position','normal','surface'] as const){
      const a=new Float32Array(this[key].length*2)
      a.set(this[key])
      this[key]=a
    }
  }
  triangle(id:string,stage:Stage,a:P,b:P,c:P,s:Surface,k:number,edges=7) {
    const ba=sub(b,a), ca=sub(c,a), n=cross(ba,ca)
    const len2=dot(n,n)
    if(len2<1e-14) return
    const factor=1/Math.sqrt(len2)
    this.reserve((this.count+3)*3)
    let range=this.ranges[this.ranges.length-1]
    if(!range || range.id!==id || range.stage!==stage) {
      if(range)this.endPiece()
      range={id,stage,start:this.count,count:0}
      this.ranges.push(range)
    }
    this.edgeMask[this.count/3]=edges
    range.count+=3
    const p=this.position,h=this.normal,u=this.surface
    for(let i=0;i<3;i++){
      const at=this.count++*3,pt=i===0?a:i===1?b:c
      p[at]=pt[0];p[at+1]=pt[1];p[at+2]=pt[2]
      h[at]=n[0]*factor;h[at+1]=n[1]*factor;h[at+2]=n[2]*factor
      u[at]=s[0]*k;u[at+1]=s[1];u[at+2]=s[2]
    }
  }
  finish(){
    this.endPiece()
    this.edgeMask=this.edgeMask.subarray(0,this.count/3)
    this.position=this.position.subarray(0,this.count*3)
    this.normal=this.normal.subarray(0,this.count*3)
    this.surface=this.surface.subarray(0,this.count*3)
    return this
  }
}
export type Rock = {p:P; size:P; yaw:number; type:string; id:string}
export type Prop = {p:P; scale:number; yaw:number; type:string; id:string; tilt?:number; tone?:number}
export function output(){
  return {solid:new Batch(16384),panes:new Batch(512),rocks:[] as Rock[],props:[] as Prop[],smoke:[] as P[],pieces:0}
}
export type Output=ReturnType<typeof output>

/** Short deterministic random streams isolate neighbours on edits. All coordinates
 * here are local to one section except explicitly anchored ground objects. */
export class Carpenter {
  r:Region
  wall?:Edge
  facet?:P[]
  private lastCut?:{stage:Stage;wall?:Edge;facet?:P[];cells:Cell[]}
  private lightIndex=0
  roofGlass=true
  detailPose?:(p:P)=>P
  vent?:P
  stage:Stage='Structure'
  passages:Passage[]=[]
  rand:Random
  seed:number
  accent:Surface
  scar:number
  constructor(public out:Output, public layout:Layout, public frame:Frame, seed:number, public space=new Spatial(layout), public timelapse=false) {
    this.r=frame.region
    this.seed=hash(seed,this.r.id)
    this.rand=random(this.seed)
    this.accent=[lerp(wood[0],trim[0],this.r.trim),0,0.89]
    this.scar=this.rand()*tau
  }
  private run=''
  // A roof course can gain a cut as its span changes. Address each board by
  // room, facet and course, independently of the output triangle offsets.
  private roofPart=''
  private roofCounts?:Map<string,number>
  roofPiece(label:string){this.roofPart=label}
  stream(label:string){this.run=label;this.rand=random(this.seed,label)}
  repairSite(key:string,points:P[],out:P){
    const batch=this.out.solid
    if(!batch.repairSites||points.length!==4)return
    const face=points.map(p=>this.world(p))
    if(dot(normal(points),out)<0)face.reverse()
    batch.repairSites.push({source:batch.ends.length,key:this.r.id+'/'+this.run+'/'+key,face})
  }
  jitter(amplitude:number){return (this.rand()-0.5)*2*amplitude*(0.82*this.r.rough+0.36*this.r.wear)}
  hand(amplitude:number){return (this.rand()-0.5)*2*amplitude*this.r.rough}
  tint(s:Surface,amount=0.2){return stain(s,1+this.jitter(amount))}
  /** Damage is a continuous patch across neighbouring planks, not independent
   * holes in every wall. Exposed cladding fails before the main structure. */
  broken(p:P,loss=this.r.loss) {
    if(loss<=0) return false
    const [x,y,z]=p
    const noise=0.5+0.19*Math.sin(x*1.04+y*0.46+this.scar)+0.16*Math.cos(z*1.37-x*0.32+y*1.27+this.scar*3.1)
      +0.075*Math.sin(2.1*z-1.73*x+1.42*y)+0.31*(this.rand()-0.5)
    return noise<loss*0.96
  }
  world(p:P) {return this.frame.toWorld(p)}
  drop(p:P,offset=0){
    const [x,,z]=this.world(p)
    return this.frame.toLocal([x,this.layout.ground(x,z)+offset,z])
  }
  stone(p:P,size:P,name:string,yaw:number){
    this.out.rocks.push({p:this.world(p),size,type:name,yaw,id:this.r.id})
  }
  prop(p:P,size:number,type:string,yaw=0){
    const m=this.frame.matrix.elements
    this.out.props.push({p:this.world(this.detailPose?.(p)??p),scale:size,type,yaw:yaw+Math.atan2(m[8],m[10]),id:this.r.id})
  }
  private cuts(){
    if(this.layout.active.length===1)return []
    const {wall,stage,facet,lastCut}=this
    if(lastCut&&lastCut.wall===wall&&lastCut.stage===stage&&lastCut.facet===facet)return lastCut.cells
    const cells=this.space.cutters(this.frame,stage,wall,facet)
    this.lastCut={wall,stage,facet,cells}
    return cells
  }
  private face(path:P[],s:Surface=wood) {
    if(path.length<3) return
    if(this.detailPose)path=path.map(this.detailPose)
    const shiny=s===glass
    const batch=shiny?this.out.panes:this.out.solid
    // Extra darkening at the splash line and below a run of roof drips.
    let k=1
    if(!shiny && s[1]===0 && this.r.wear>0) {
      const [x,h,z]=path[0]
      const splash=clamp(1-h/1.14)
      const streak=0.5+0.27*Math.sin(4*x+0.43*h+this.scar)+0.23*Math.sin(3*z-0.27*h)
      k=1-this.r.wear*(0.095*streak+splash*(0.09+0.12*streak))
    }
    const a=this.world(path[0])
    let b=this.world(path[1])
    for(let i=2;i<path.length;i++) {
      const c=this.world(path[i])
      batch.triangle(this.r.id,this.stage,a,b,c,s,k,1|(i===path.length-1?2:0)|(i===2?4:0))
      b=c
    }
  }
  muntins(emit:()=>void){
    if(!dilapidated(this.r))this.out.solid.mark('muntins',emit)
  }
  casing(painted:boolean,emit:()=>void){
    if(!painted){emit();this.out.solid.endPiece();return}
    // Keep the casing tag for repair scheduling, but leave the wood bare.
    this.out.solid.mark('painted',emit)
  }
  /** A two-sided sheet. Clip each fold like any other stock and keep the
   * whole sheet together so it arrives in a single step. */
  cloth(rows:P[][],surface:Surface,tag:'tarps'|'roofTarps'|'infill'='tarps'){
    const cuts=this.cuts()
    this.out.solid.mark(tag,()=>{
      for(let i=1;i<rows.length;i++)for(let j=1;j<rows[i].length;j++){
        const a=rows[i-1][j-1],b=rows[i][j-1],c=rows[i][j],d=rows[i-1][j]
        if(!cuts.length){this.face([a,b,c,d],surface);continue}
        for(const tri of [[a,b,c],[a,c,d]]){
          for(const part of subtractStock([tri],bounds(tri),cuts,false))for(const face of part)this.face(face,surface)
        }
      }
    })
  }
  /** Glass is one outward-facing sheet, including on the opposite wall. */
  pane(path:P[],out:P){
    if(path.length<3||dilapidated(this.r)||(!this.roofGlass&&this.stage==='Roof'))return
    const pane=dot(normal(path),out)<0?[...path].reverse():path
    const cuts=this.cuts(),key='light/'+this.lightIndex++
    const pieces=cuts.length?subtractStock([pane],bounds(pane),cuts,false):[[pane]]
    for(const piece of pieces)for(const polygon of piece){
      this.face(polygon,glass)
      if(this.stage==='Roof')this.space.roofLight(this.frame,polygon,key)
    }
    this.out.panes.endPiece()
  }
  private band(first:P[],second:P[]) {
    return first.map((p,i)=>[p,second[i],next(second,i),next(first,i)])
  }
  rim(first:P[],second:P[],s:Surface) {
    const cuts=this.cuts()
    for(const face of this.band(first,second)){
      if(!cuts.length)this.face(face,s)
      else for(const part of subtractStock([face],bounds(face),cuts,false))for(const p of part)this.face(p,s)
    }
  }
  private stock(first:P[],last:P[],s:Surface,lip?:P[]){
    const cuts=this.cuts()
    const faces:Shell=[first,...this.band(first,lip??last)]
    if(lip)faces.push(...this.band(lip,last))
    faces.push(last.slice().reverse())
    const parts=cuts.length?subtractStock(faces,bounds(faces.flat()),cuts):[faces]
    if(!parts.length)return
    const batch=this.out.solid
    const start=batch.count
    for(const part of parts)for(const face of part)this.face(face,s)
    batch.endPiece()
    if(batch.roofKeys&&this.stage==='Roof'&&batch.count>start){
      const counts=this.roofCounts??=new Map()
      const key=this.r.id+'/'+this.run+'/'+(this.roofPart||'frame')
      const i=counts.get(key)??0
      counts.set(key,i+1)
      batch.roofKeys.set(batch.ends.length-1,key+'/'+i)
    }
    this.out.pieces++
  }
  slab(points:P[],delta:P,s:Surface=wood,bevel=0) {
    if(points.length<3) return
    const path=dot(normal(points),delta)>=0?points:[...points].reverse()
    const low=path.map(p=>sub(p,delta))
    if(bevel>0){
      const center=avg(path),n=unit(delta)
      const inner=path.map(p=>add(p,unit(sub(center,p)),bevel*(1+this.jitter(.25))))
      const lip=path.map(p=>add(p,n,-bevel))
      this.stock(inner,low,s,lip)
    } else this.stock(path,low,s)
  }
  /** A subtly tapered, adzed rectangular beam, optionally with cut arrises.
   * The guide vector is the depth direction, projected normal to the axis. */
  beam(a:P,b:P,w:number,d=w,s:Surface=wood,guide:P=axisZ,bevel=0) {
    const v=sub(b,a), len=norm(v)
    if(len<1e-4 || w<1e-4 || d<1e-4) return
    const dir=scale(v,1/len)
    if(Math.abs(dot(dir,guide))>0.995) guide=Math.abs(dir[1])>0.92?axisX:up
    const x=unit(cross(dir,guide)),y=cross(x,dir)
    const wide=w*0.5, deep=d*0.5
    const t=Math.min(bevel,wide*0.5,deep*0.5)
    const section=t>0 ? [[-wide+t,-deep],[wide,-deep],[wide,deep-t],[wide-t,deep],[-wide,deep],[-wide,-deep+t]]
      : [[-wide,-deep],[wide,-deep],[wide,deep],[-wide,deep]]
    const top:P[]=[],bottom:P[]=[]
    const k=1+this.jitter(0.063)
    for(const [u,v] of section) {
      const p=add(scale(x,u),y,v)
      top.push(add(a,p))
      bottom.push(add(b,p,k))
    }
    this.stock(top,bottom,s)
  }
  tube(a:P,b:P,r:number,s:Surface,n=8,r2=r) {
    const dir=unit(sub(b,a))
    const x=unit(cross(dir,Math.abs(dir[1])>0.9?axisZ:up)), y=cross(x,dir)
    const ring=Array.from({length:n},(_,i)=>add(scale(x,Math.cos(tau*i/n)),y,Math.sin(tau*i/n)))
    const start=ring.map(v=>add(a,v,r)),end=ring.map(v=>add(b,v,r2))
    this.stock(start,end,s)
  }
  box(center:P,w:number,h:number,d:number,s:Surface=wood) {
    this.beam(lift(center,-h/2),lift(center,h/2),w,d,s)
  }
}
