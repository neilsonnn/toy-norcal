import {Vector3} from 'three'
import {ConvexHull} from 'three/addons/math/ConvexHull.js'
import {avg,bounds,cross,dot,mix,norm,normal,sub,unit,up,axisX,type P} from './math'

// The inside of a cell is n·p <= d for all planes. Room cells are small,
// immutable and shared by the cutters for every piece of stock in a section.
export type Plane={n:P;d:number}
export type Box=Pick<ReturnType<typeof bounds>,'min'|'max'>
export type Cell=Box & {planes:Plane[];points:P[]}
export type Shell=P[][]
const eps=1e-7
export const overlaps=(a:Box,b:Box)=>
  a.min[0]<b.max[0]+eps&&a.max[0]>b.min[0]-eps&&
  a.min[1]<b.max[1]+eps&&a.max[1]>b.min[1]-eps&&
  a.min[2]<b.max[2]+eps&&a.max[2]>b.min[2]-eps

function planesOf(hull:ConvexHull){
  const planes:Plane[]=[]
  for(const f of hull.faces){
    const n=f.normal.toArray() as P,d=f.constant
    if(f.area<1e-10||!Number.isFinite(d)||planes.some(p=>Math.abs(d-p.d)<eps&&dot(n,p.n)>1-1e-11))continue
    planes.push({n,d})
  }
  return planes
}
function hullOf(points:P[]){
  // A disappearing sash or an exactly tangential ridge can be planar.
  const a=points[0]
  if(points.length<4)return
  const b=points.find(x=>norm(sub(x,a))>eps)
  if(!b)return
  const c=points.find(x=>norm(cross(sub(x,a),sub(b,a)))>eps)
  if(!c)return
  const n=normal([a,b,c])
  if(!points.some(x=>Math.abs(dot(n,sub(x,a)))>eps))return
  return new ConvexHull().setFromPoints(points.map(p=>new Vector3(...p)))
}
export function cell(points:P[]):Cell|undefined{
  const hull=hullOf(points)
  if(!hull)return
  const planes=planesOf(hull)
  return planes.length>=4?{...bounds(points),points,planes}:undefined
}
export function contains(c:Cell,p:P,margin=0){
  return c.planes.every(({n,d})=>dot(p,n)<=d+margin)
}
export function skin(points:P[]):Shell{
  const hull=hullOf(points)
  return hull?hull.faces.map(f=>[0,1,2].map(i=>f.getEdge(i).head().point.toArray() as P)):[]
}

// Bisect a closed board with a plane. The two cut ends get opposite caps,
// so a bevel or rafter no longer ends with a view through its missing face.
function bisect(faces:Shell,{n,d}:Plane,seal:boolean){
  const outside:Shell=[],inside:Shell=[],cuts:P[]=[]
  for(const poly of faces){
    const front:P[]=[],back:P[]=[]
    let a=poly[poly.length-1],da=dot(a,n)-d
    for(const b of poly){
      const db=dot(b,n)-d
      if((da<-eps&&db>eps)||(da>eps&&db<-eps)){
        const q=mix(a,b,da/(da-db))
        front.push(q);back.push(q);cuts.push(q)
      }
      if(db>=-eps)front.push(b)
      if(db<=eps)back.push(b)
      if(Math.abs(db)<=eps)cuts.push(b)
      a=b;da=db
    }
    if(front.length>=3)outside.push(front)
    if(back.length>=3)inside.push(back)
  }
  if(seal&&cuts.length>=3) {
    const ring=cuts.filter((a,i)=>!cuts.slice(0,i).some(b=>Math.abs(a[0]-b[0])+Math.abs(a[1]-b[1])+Math.abs(a[2]-b[2])<eps))
    if(ring.length>=3){
      const center=avg(ring),x=unit(cross(n,Math.abs(n[1])<.9?up:axisX)),y=cross(n,x)
      const angle=(p:P)=>Math.atan2(dot(sub(p,center),y),dot(sub(p,center),x))
      ring.sort((a,b)=>angle(a)-angle(b))
      inside.push(ring);outside.push(ring.slice().reverse())
    }
  }
  return {inside,outside}
}
function side(faces:Shell,{n,d}:Plane){
  let lo=Infinity,hi=-Infinity
  for(const face of faces)for(const p of face){
    const v=dot(p,n)-d
    if(v<lo)lo=v
    if(v>hi)hi=v
    if(lo<-eps&&hi>eps)return 0
  }
  return lo>=-eps&&hi>eps?1:-1
}
export function intersect(faces:Shell,volume:Cell){
  for(const plane of volume.planes){
    const where=side(faces,plane)
    if(where>0)return []
    if(!where)faces=bisect(faces,plane,true).inside
    if(!faces.length)break
  }
  return faces
}
// Keep unsplit originals when a later plane proves the solids disjoint.
// The initial point test avoids fragmenting a roof at every dome facet.
function difference(faces:Shell,volume:Cell,seal:boolean):Shell[]{
  let rest=faces
  const slices:Shell[]=[]
  for(const plane of volume.planes){
    const where=side(faces,plane)
    if(where>0)return [faces]
    if(where<0)continue
    if(rest!==faces){
      const next=side(rest,plane)
      if(next>0)return [faces]
      if(next<0)continue
    }
    const {inside,outside}=bisect(rest,plane,seal)
    if(!inside.length)return [faces]
    if(outside.length)slices.push(outside)
    rest=inside
  }
  return slices
}
export function subtractStock(faces:Shell,box:Box,cells:Cell[],seal=true){
  let parts=[faces]
  for(const c of cells){
    if(!overlaps(box,c))continue
    parts=parts.flatMap(part=>difference(part,c,seal))
    if(!parts.length)break
  }
  return parts
}
