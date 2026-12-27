import { closestEdge, edges, type Edge, type Frame, type Layout } from './layout'
import { add, dot, lerp, sub, type P } from './math'
import { entrance } from './openings'
import { wallTop } from './profile'
import type { Spatial } from './spatial'

export type Passage={edge:number;left:number;right:number;high:number;peer?:[P,P]}
type Span=[number,number]

/** Clip a length interval on the parent edge against a linear restriction
 * expressed on the matching child edge. A loose angle can still have a
 * traversable central portion even when the corners project well beyond it. */
function trim([lo,hi]:Span,f:(x:number)=>number,min:number,max:number):Span {
  const start=f(lo),end=f(hi)
  if(Math.max(start,end)<min||Math.min(start,end)>max)return [0,0]
  if(Math.abs(end-start)<1e-6)return [lo,hi]
  const u=lerp(lo,hi,(min-start)/(end-start)),v=lerp(lo,hi,(max-start)/(end-start))
  return [Math.max(lo,Math.min(u,v)),Math.min(hi,Math.max(u,v))]
}
function link(parent:Frame,child:Frame,side:Edge,other:Edge){
  const a=parent.toLocal(child.toWorld(other.a)),b=parent.toLocal(child.toWorld(other.b))
  const begin=dot(sub(a,side.a),side.dir),end=dot(sub(b,side.a),side.dir)
  if(begin-end<other.len*0.59)return
  const t=(x:number)=>(x-begin)/(end-begin)
  const y=(x:number)=>lerp(a[1],b[1],t(x))
  const z0=dot(sub(a,side.a),side.out),z1=dot(sub(b,side.a),side.out)
  const gap=(x:number)=>lerp(z0,z1,t(x))
  const margin=0.115
  let run:Span=[Math.max(margin,end+margin),Math.min(side.len-margin,begin-margin)]
  if(run[1]-run[0]<0.56)return
  run=trim(run,gap,-0.87,0.13)
  run=trim(run,y,-0.32,0.32)
  if(run[1]-run[0]<0.56)return
  const avoid=(frame:Frame,edge:Edge,convert:(n:number)=>number)=>{
    const door=frame.entry??entrance(frame.region,edges(frame.path))
    if(!door.active||door.edge.i!==edge.i||door.y!==0)return
    const a=convert(door.left),b=convert(door.right)
    const l=Math.min(a,b)-0.15,h=Math.max(a,b)+0.15
    if(l>=run[1]||h<=run[0])return
    if(l-run[0]>run[1]-h)run[1]=l
    else run[0]=h
  }
  avoid(parent,side,n=>n)
  avoid(child,other,n=>lerp(begin,end,n/other.len))
  const length=run[1]-run[0]
  if(length<0.56)return
  const center=(run[1]+run[0])/2
  const w=Math.min(length,child.region.passage==='wide'?4.62:child.region.plan==='bay'?1.95:1.09)
  const l=center-w/2,r=center+w/2,u=t(r)*other.len,v=t(l)*other.len
  const high=Math.min(2.14,wallTop(parent.region,side,l)-0.153,wallTop(parent.region,side,r)-0.153,
    wallTop(child.region,other,u)-0.153+y(r),wallTop(child.region,other,v)-0.153+y(l))
  if(high<1.53 || high-y(center)<1.53)return
  const peer=(x:number):P=>add(add(add(side.a,side.dir,x),side.out,gap(x)),[0,y(x),0])
  const main:Passage={edge:side.i,left:l,right:r,high,peer:[peer(l),peer(r)]}
  const wing:Passage={edge:other.i,left:u,right:v,high:high-y(center)}
  return {main,wing,score:w-0.21*Math.abs(gap(center))-0.13*Math.abs(center-side.len/2)}
}

// Project the other floor onto each outward wall normal. An exposed gap
// on either footprint separates the rooms. The least buried wall is the
// shared partition, even for a turned or tapered addition.
function contact(host:Frame,other:Frame) {
  const floor=other.base.map(host.toLocal)
  if(floor.every(p=>p[1]>.32)||floor.every(p=>p[1]<-.32))return
  let wall:Edge|undefined,best=-Infinity
  for(const edge of edges(host.path)){
    const depths=floor.map(p=>dot(sub(p,edge.a),edge.out))
    const gap=Math.min(...depths)
    if(gap>1e-6)return
    // A room buried inside the footprint is not a neighbouring room.
    if(gap>best&&depths.reduce((s,v)=>s+v,0)>0){
      wall=edge
      best=gap
    }
  }
  return wall
}

export function connections(layout:Layout,space?:Spatial) {
  const cuts=new Map<string,Passage[]>()
  const clashes=(f:Frame,p:Passage)=>cuts.get(f.region.id)?.some(q=>
    q.edge===p.edge&&q.right>p.left-.1&&q.left<p.right+.1)
  const put=(f:Frame,p:Passage)=>{
    const id=f.region.id
    if(!cuts.has(id))cuts.set(id,[])
    cuts.get(id)!.push(p)
  }
  function connect(parent:Frame,child:Frame,wall:Edge) {
    let best:ReturnType<typeof link>
    for(const edge of edges(child.path)){
      const pair=link(parent,child,wall,edge)
      if(!pair||best&&pair.score<best.score)continue
      if(clashes(parent,pair.main)||clashes(child,pair.wing))continue
      best=pair
    }
    if(best){
      put(parent,best.main)
      put(child,best.wing)
    }
  }
  const rooms=layout.active.filter(f=>!['open','frame'].includes(f.region.cladding))
  // Authored links take precedence. A linked room never acquires an
  // accidental second connection when its neighbour passes close by.
  for(const child of rooms){
    const r=child.region
    if(!r.parent||r.dock==='free'||r.dock==='above'||r.passage==='closed')continue
    const parent=layout.frames.get(r.parent)!
    if(rooms.includes(parent))connect(parent,child,closestEdge(edges(parent.path),r.dock))
  }
  const free=rooms.filter(f=>f.region.dock==='free')
  for(let i=0;i<free.length;i++)for(let j=i+1;j<free.length;j++){
    const a=free[i],b=free[j]
    const wall=contact(a,b)
    if(!wall||!contact(b,a))continue
    space?.keepPartition(a,b,wall.i)
    if(a.region.passage!=='closed'&&b.region.passage!=='closed')connect(a,b,wall)
  }
  return cuts
}
