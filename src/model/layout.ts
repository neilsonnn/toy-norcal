import { Euler, Matrix4 } from 'three'
import type {Entrance} from './openings'
import { topology } from './geodesic'
import type { Design, Face, Lot, Region } from './recipe'
import { faces } from './recipe'
import { validPath, add, bounds, clamp, cross, dot, mix, next, norm, rad, scale, sub, tau, unit, up, type P } from './math'

export const wallHeight = (r: Region) => r.wall*r.floors
export const gradeVector = (l: Lot): P => {
  const slope=Math.tan(l.grade*rad)
  return [slope*Math.sin(l.aspect*rad),0,slope*Math.cos(l.aspect*rad)]
}
function originalPath(r: Region): P[] {
  if(r.roof==='dome' && r.shell!=='crowned') {
    const {points,rim}=topology(r.shell)
    return rim.map(i=>[points[i][0]*r.span,0,points[i][2]*r.depth])
  }
  if(r.plan==='custom'&&r.corners.length>=3)return r.corners.map(([u,v]):P=>[u*r.span,0,v*r.depth])
  const x=r.span/2, z=r.depth/2
  if(r.plan==='rectangle') return [[-x,0,z],[x,0,z],[x,0,-z],[-x,0,-z]]
  if(r.plan==='clipped') {
    return [[-x,0,z],[x*0.24,0,z],[x,0,z*0.195],[x,0,-z],[-x,0,-z]]
  }
  if(r.plan==='bay') {
    const cut=Math.min(x*0.382,z*0.95)
    return [[-x+cut,0,z],[x-cut,0,z],[x,0,z-cut],[x,0,-z],[-x,0,-z],[-x,0,z-cut]]
  }
  const n=r.plan==='round'?20:r.plan==='octagon'?8:r.sides
  const path=Array.from({length:n},(_,i):P=>[Math.sin((i-0.5)*tau/n),0,Math.cos((i-0.5)*tau/n)])
  const {size,center}=bounds(path)
  return path.map(([u,,v])=>[(u-center[0])*r.span/size[0],0,(v-center[2])*r.depth/size[2]])
}
export const shaped=(r:Region)=>r.roof!=='dome'&&r.plan!=='round'
export function editablePath(r:Region) {
  const base=originalPath(r)
  if(r.plan==='custom'||!shaped(r)||!r.skew&&!r.taper)return base
  return base.map(([x,,z]):P=>[x*(1+r.taper*z*2/r.depth)+r.skew*z*r.span/r.depth,0,z])
}
export {validPath}
export function footprint(r:Region):P[]{
  const base=editablePath(r)
  if(r.plan==='custom'||!shaped(r)||!r.corners.length)return base
  const path=base.map(([x,,z],i):P=>[x+(r.corners[i]?.[0]??0)*r.span,0,z+(r.corners[i]?.[1]??0)*r.depth])
  return validPath(path)?path:base
}
export function wallPoint(r:Region,p:P,h:number):P {
  const s=1+r.flare*clamp(h/wallHeight(r))
  return [p[0]*s,h,p[2]*s]
}
export const sideName = (out:P):Face => faces[(Math.round(Math.atan2(out[0],out[2])*4/tau)+4)%4]
export function edges(path:P[]) {
  return path.map((a,i)=>{
    const b=next(path,i), dir=unit(sub(b,a)), out=cross(dir,up)
    const len=norm(sub(b,a))
    return {a,b,dir,out,len,i,side:sideName(out), mid:mix(a,b,0.5)}
  })
}
export type Edge=ReturnType<typeof edges>[number]
export function closestEdge(list:Edge[],side:Face) {
  const preferred:P = side==='front'?[0,0,1]:side==='back'?[0,0,-1]:side==='left'?[-1,0,0]:[1,0,0]
  return list.reduce((a,b)=>dot(b.out,preferred)>dot(a.out,preferred)+0.0001?b:a)
}
export function transform(m:Matrix4,p:P):P {
  const [x,y,z]=p,e=m.elements
  return [e[0]*x+e[4]*y+e[8]*z+e[12],e[1]*x+e[5]*y+e[9]*z+e[13],e[2]*x+e[6]*y+e[10]*z+e[14]]
}
export interface Frame {
  region: Region
  entry?:Entrance
  matrix: Matrix4
  inverse: Matrix4
  path: P[]
  base: P[]
  root: string
  visible: boolean
  toWorld: (p:P)=>P
  toLocal: (p:P)=>P
}
export type Layout = ReturnType<typeof resolve>

/** Resolve a directed acyclic graph. Each socket is in its parent's coordinates.
 * The far edge of a rotated extension meets the chosen parent face. Tilting a
 * studio rotates the occupied floor, leaving the post feet pinned to grade. */
export function resolve(d:Design) {
  const gradient=gradeVector(d.lot)
  const ground=(x:number,z:number)=>x*gradient[0]+z*gradient[2]
  const frames=new Map<string,Frame>(), waiting=new Set<string>()
  function evaluate(r:Region):Frame {
    if(frames.has(r.id)) return frames.get(r.id)!
    if(waiting.has(r.id)) throw Error('Circular connection.')
    waiting.add(r.id)
    const ancestor=r.parent && r.dock!=='free'?d.parts.find(p=>p.id===r.parent):null
    const parent=ancestor?evaluate(ancestor):undefined
    const path=footprint(r), matrix=new Matrix4().makeRotationFromEuler(new Euler(r.pitch*rad,r.turn*rad,r.roll*rad,'YXZ'))
    let pos:P=[r.x, r.y, r.z]
    if(parent){
      if(r.dock==='above') pos[1]+=wallHeight(parent.region)
      else if(r.dock!=='free') {
        const socket=closestEdge(edges(parent.path),r.dock)
        const end=-Math.min(...path.map(p=>dot(transform(matrix,p),socket.out)))
        const reach=dot(socket.mid,socket.out)+end
        pos=add(pos,socket.out,reach-0.14)
      }
      matrix.setPosition(...pos).premultiply(parent.matrix)
    } else {
      pos[1]+=ground(pos[0],pos[2])
      matrix.setPosition(...pos)
    }
    const inverse=new Matrix4()
    const frame:Frame={region:r,path,matrix,inverse,root:parent?.root??r.id,visible:!r.hidden&&(parent?.visible??true),
      toWorld:p=>transform(matrix,p), toLocal:p=>transform(inverse,p),base:[]}
    frames.set(r.id,frame)
    waiting.delete(r.id)
    return frame
  }
  for(const r of d.parts) evaluate(r)
  const active=[...frames.values()].filter(f=>f.visible)
  if(!active.length) throw Error('Show a root section first.')
  // Raise connected assemblies together when an uphill corner would be buried.
  const lifts=new Map<string,number>()
  for(const f of active){
    for(const p of f.path) {
      const [x,y,z]=f.toWorld(p)
      lifts.set(f.root,Math.max(lifts.get(f.root)??0,ground(x,z)+0.21-y))
    }
  }
  for(const f of frames.values()){
    f.matrix.elements[13]+=lifts.get(f.root)??0
    f.inverse.copy(f.matrix).invert()
    f.base=f.path.map(f.toWorld)
  }
  const box=bounds(active.flatMap(f=>f.base))
  return { frames, active, ground, gradient, box }
}
export function inside(f:Frame,p:P,pad=0) {
  const q=f.toLocal(p)
  return edges(f.path).every(e=>dot(sub(q,e.a),e.out)<pad)
}
export function crown(r:Region) {
  return footprint(r).map(p=>wallPoint(r,p,wallHeight(r)))
}
export function project(path:P[],dx:number,dz:number) {
  return path.map(p=>add(scale(p,1),[dx,0,dz]))
}
