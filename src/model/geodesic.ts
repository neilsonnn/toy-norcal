import { add, bounds, polar, scale, sub, tau, unit, up, type P } from './math'
import type { Dome } from './recipe'

type Topology = { points:P[], faces:[number,number,number][], rim:number[] }
const mesh=new Map<Dome,Topology>()

/** Class I geodesic. Split a pole-up icosahedron on a triangular barycentric
 * lattice and project the joints to its circumsphere. Odd frequencies use the
 * first complete course below the equator, levelled to a common plate.
 * The wall and roof generators consume the same perimeter, including at 3V. */
export function topology(style:Dome) {
  const cache=mesh.get(style)
  if(cache)return cache
  const n=style==='4V'?4:style==='3V'?3:2
  const h=1/Math.sqrt(5)
  const upper=(i:number)=>polar(2*h,i*tau/5,h)
  const lower=(i:number)=>polar(2*h,(i+0.5)*tau/5,-h)
  const points:P[]=[],faces:Topology['faces']=[],rim:number[]=[]
  const registry=new Map<string,number>()
  const threshold=n%2?-h/n:0
  const level=n%2?-0.18:0
  const joint=(p:P)=>{
    if(p[1]<threshold-1e-7)return -1
    const key=p.map(v=>Math.round(v*1e6)).join('/')
    const existing=registry.get(key)
    if(existing!==undefined)return existing
    const i=points.length
    registry.set(key,i)
    const q=unit(p)
    if(Math.abs(p[1]-threshold)<1e-7) {
      rim.push(i)
      const r=Math.sqrt(1-level*level)/Math.hypot(q[0],q[2])
      points.push([q[0]*r,0,q[2]*r])
    } else points.push([q[0],(q[1]-level)/(1-level),q[2]])
    return i
  }
  function split(a:P,b:P,c:P) {
    const x=scale(sub(b,a),1/n),y=scale(sub(c,a),1/n)
    const vertex=(i:number,j:number)=>joint(add(add(a,x,i),y,j))
    const triangle=(i:number,j:number,k:number)=>{if(i>=0&&j>=0&&k>=0)faces.push([i,j,k])}
    for(let i=0;i<n;i++)for(let j=0;j<n-i;j++){
      const v=vertex(i+1,j),w=vertex(i,j+1)
      triangle(vertex(i,j),v,w)
      if(i+j<n-1)triangle(w,v,vertex(i+1,j+1))
    }
  }
  for(let i=0;i<5;i++) {
    split(up,upper(i),upper(i+1))
    split(upper(i),lower(i),upper(i+1))
    split(upper(i),lower(i-1),lower(i))
  }
  const angle=(i:number)=>Math.atan2(points[i][0],points[i][2])
  rim.sort((a,b)=>angle(a)-angle(b))
  const f=rim.findIndex(i=>angle(i)>1e-7)
  rim.push(...rim.splice(0,f-1))
  const turn=-(angle(rim[0])+angle(rim[1]))/2
  const rotated=points.map(([x,y,z])=>polar(Math.hypot(x,z),Math.atan2(x,z)+turn,y))
  const {center,size}=bounds(rim.map(i=>rotated[i]))
  const data:Topology={points:rotated.map(([x,y,z])=>[(x-center[0])/size[0],y,(z-center[2])/size[2]]),faces,rim}
  mesh.set(style,data)
  return data
}
