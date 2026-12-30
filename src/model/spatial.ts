import {bounds,dot,add,lift,rect,scale,sub,normal,norm,next,distance,type P} from './math'
import {edges,closestEdge,wallPoint,crown,wallHeight,type Frame,type Edge,type Layout} from './layout'
import {cell,intersect,overlaps,skin,type Cell,type Box} from './convex'
import {enclosure} from './envelope'
import type {Entrance} from './openings'
import type {Passage} from './passages'
import type {Stage} from './joinery'

type Volume=Box & {id:string;key:string;kind:'window'|'door'|'passage'|'prop';points:P[];solid?:Cell;wallT?:number}
const whole=<T>(v:T|undefined):v is T=>v!==undefined
function toLocal(c:Cell,f:Frame):Cell{
  const origin=f.toWorld([0,0,0])
  const points=c.points.map(f.toLocal)
  const planes=c.planes.map(({n,d})=>({n:f.toLocal(add(origin,n)),d:d-dot(n,origin)}))
  return {...bounds(points),points,planes}
}
function wallStrip(r:Frame['region'],e:Edge,left:number,right:number,bottom:number,top:number) {
  return rect(left,right,bottom,top).map(([s,h])=>wallPoint(r,add(e.a,e.dir,s),h))
}
function sweep(path:P[],dir:P,inside:number,outside:number) {
  return [...path.map(p=>add(p,dir,-inside)),...path.map(p=>add(p,dir,outside))]
}
function room(frame:Frame) {
  const r=frame.region
  const open=r.cladding==='frame'||r.cladding==='open'
  const {cells,facets}=enclosure(frame)
  const body=open?[]:cells.map(pts=>cell(pts.map(frame.toWorld))).filter(whole)
  // Only the thin overlap of two eaves is a roof-to-roof joint. Never
  // project a tall overhang all the way down onto an unrelated lower roof.
  const apron=r.cover==='rafters'?[]:facets.map(poly=>{
    const world=poly.map(frame.toWorld)
    if(Math.abs(normal(world)[1])<.035)return
    return cell([...world,...world.map(p=>lift(p,-.25))])
  }).filter(whole)
  const peak=Math.max(...body.map(c=>c.max[1]),...apron.map(c=>c.max[1]))
  return {frame,body,apron,peak,stops:[] as Cell[]}
}
type Room=ReturnType<typeof room>
type Peer={neighbor:Room;body:Cell[];apron:Cell[];stops:Cell[];trim:Cell[];prior:boolean;partition?:number}

// A lower pitch can enter a wall and then emerge through the *other*
// pitch further in. Make the first wall it hits the end of the run.
// Test the finite wall segment: an overhang crossing another overhang,
// a true valley or an isolated upper storey isn't a wall joint.
function wallStop(wing:Room,host:Room){
  if(!wing.apron.length||!host.body.length||wing.peak+.06>=host.peak)return
  const frame=host.frame,r=frame.region
  if(r.roof==='dome'||r.roof==='none')return
  const rim=crown(r),contour=edges(rim)
  const vertical=sub(frame.toWorld([0,1,0]),frame.toWorld([0,0,0]))
  const atRim=(p:P)=>{
    const height=Math.min(1,Math.max(0,p[1]/wallHeight(r)))
    return scale(p,(1+r.flare)/(1+r.flare*height))
  }
  for(const panel of wing.apron){
    const face=panel.points.slice(0,panel.points.length/2)
    for(const body of host.body){
      if(!overlaps(panel,body))continue
      const cut=intersect([face],body)[0]
      if(!cut)continue
      const local=cut.map(frame.toLocal)
      const touches=local.some((a,k)=>{
        const b=next(local,k)
        if(distance(a,b)<.09||Math.min(a[1],b[1])<0)return false
        // An edge exactly at the eaves belongs to both pitches, so
        // their intersection still needs its original valley flashing.
        if(body.planes.some(({n,d})=>dot(n,vertical)>.32&&
          [cut[k],next(cut,k)].every(p=>Math.abs(dot(p,n)-d)<1e-5)))return false
        return contour.some(edge=>[a,b].every(p=>Math.abs(dot(sub(atRim(p),edge.a),edge.out))<.04))
      })
      if(!touches)continue
      // At the eave the flare ends. Continue that outline vertically in
      // the receiving room's own frame, including its pitch and roll.
      return cell([...frame.path.map(p=>lift(p,-.27)),...rim,
        ...rim.map(p=>lift(p,Math.abs(r.rise)+Math.abs(r.fall)+1))].map(frame.toWorld))
    }
  }
}

// Test each board against the same nominal roof surface. A rafter 10cm
// below the finish then ends at the same valley as the shakes above it.
// Coplanar roof overlap goes to the first room in construction order.
function valley(volume:Cell,facet:P[],up:P,prior:boolean):Cell|undefined{
  const axis=normal(facet),slope=dot(axis,up)
  if(Math.abs(slope)<.035)return volume
  const h=dot(axis,facet[0])
  const planes=[]
  for(const {n,d} of volume.planes){
    const rise=dot(n,up)
    if(Math.abs(rise)<1e-6){planes.push({n,d});continue}
    const dir=add(n,axis,-rise/slope),length=norm(dir),limit=d-h*rise/slope
    if(length<1e-6){
      if(limit< -1e-6||(Math.abs(limit)<1e-6&&rise>0&&!prior))return
    }else planes.push({n:scale(dir,1/length),d:limit/length})
  }
  // The projected cut passes right through the stock, including its top lip.
  const offset:P=[.48,.48,.48]
  return {...volume,planes,min:sub(volume.min,offset),max:add(volume.max,offset)}
}

// The portion removed from an intersecting roof can no longer cut a
// hole into the receiving roof. Split its cutter into outside half-spaces.
function exclude(c:Cell,stop:Cell):Cell[]{
  if(!overlaps(c,stop))return [c]
  const pieces:Cell[]=[]
  for(const {n,d} of stop.planes){
    if(c.points.every(p=>dot(p,n)<d-1e-6))continue
    pieces.push({...c,planes:[{n:scale(n,-1),d:-d},...c.planes]})
  }
  return pieces
}

/** A fresh spatial plan is derived from the recipe at every evaluation.
 * The wall, roof and detail passes share it. Nothing is serialized. */
export class Spatial {
  readonly volumes:Volume[]=[]
  // Keep pile envelopes separate from the clearance/collision solver.
  readonly supports:{id:string;foot:P[];head:P[]}[]=[]
  support(f:Frame,foot:P,head:P,width:number){
    const w=width/2
    const ring=(p:P)=>rect(-w,w,-w,w).map(([x,z])=>f.toWorld(add(p,[x,0,z])))
    this.supports.push({id:f.region.id,foot:ring(foot),head:ring(head)})
  }
  landing(f:Frame,top:P[],depth:number){
    this.supports.push({id:f.region.id,foot:top.map(p=>f.toWorld(lift(p,-depth))),head:top.map(f.toWorld)})
  }
  readonly rooms:Room[]
  private peers=new Map<Frame,Peer[]>()
  constructor(layout:Layout){
    this.rooms=layout.active.map(room)
    const ends=this.rooms.map(wing=>this.rooms.map(host=>wing===host?undefined:wallStop(wing,host)))
    this.rooms.forEach((room,i)=>{room.stops=ends[i].filter(whole)})
    this.rooms.forEach(({frame},i)=>{
      const peers:Peer[]=[]
      this.rooms.forEach((neighbor,j)=>{
        if(i===j)return
        const r=neighbor.frame.region
        const body=neighbor.body.map(c=>toLocal(c,frame))
        const dock=r.dock
        const partition=r.parent===frame.region.id&&dock!=='above'&&dock!=='free'
          ?closestEdge(edges(frame.path),dock).i:undefined
        const apron=neighbor.apron.map(c=>toLocal(c,frame))
        const stop=ends[i][j]
        const stops=stop?[toLocal(stop,frame)]:[]
        const trim=neighbor.stops.map(c=>toLocal(c,frame))
        peers.push({neighbor,body,apron,stops,trim,prior:j<i,partition})
      })
      this.peers.set(frame,peers)
    })
  }
  keepPartition(host:Frame,other:Frame,edge:number){
    const peer=this.peers.get(host)?.find(p=>p.neighbor.frame===other)
    if(peer)peer.partition=edge
  }
  private mark(f:Frame,points:P[],key:string,kind:Volume['kind'],wallT?:number){
    const world=points.map(f.toWorld)
    this.volumes.push({id:f.region.id,key,kind,points:world,wallT,...bounds(world)})
  }
  private opening(f:Frame,path:P[],out:P,inside:number,outside:number,key:string,kind:'door'|'window'){
    // Retain the wall plane within the swept volume for the plan drawing.
    this.mark(f,sweep(path,out,inside,outside),key,kind,inside/(inside+outside))
  }
  window(f:Frame,e:Edge,path:P[],key:string,depth=.21){
    this.opening(f,path,e.out,.135,depth,key,'window')
  }
  roofLight(f:Frame,path:P[],key:string){
    this.opening(f,path,normal(path),.1,.1,key,'window')
  }
  traffic(f:Frame,d:Entrance,passages:Passage[]){
    const es=edges(f.path)
    if(d.active){
      const strip=wallStrip(f.region,d.edge,d.left-.07,d.right+.07,d.y-.1,d.h+.08)
      const outside=1.05+(f.region.deck==='none'?0:f.region.projection)
      this.opening(f,strip,d.edge.out,.65,outside,'entry','door')
    }
    for(const [i,p] of passages.entries()){
      const e=es[p.edge],strip=wallStrip(f.region,e,p.left-.04,p.right+.04,-.04,p.high)
      this.mark(f,sweep(strip,e.out,.47,.23),'passage'+i,'passage')
    }
  }
  reserve(f:Frame,corners:P[],key:string){this.mark(f,corners,key,'prop')}
  chimney(f:Frame,base:P,height:number){
    const path=rect(-.21,.21,-.21,.21).map(([x,z])=>add(base,[x,.02,z]))
    const points=[...path,...path.map(p=>lift(p,height))]
    const world=points.map(f.toWorld),box=bounds(world)
    let shell:P[][]|undefined
    for(const peer of this.rooms){
      if(peer.frame===f)continue
      for(const c of [...peer.body,...peer.apron])
        if(overlaps(c,box)&&intersect(shell??=skin(world),c).length)return false
    }
    this.mark(f,points,'chimney','prop')
    return true
  }
  available(f:Frame,corners:P[]){
    const points=corners.map(f.toWorld),box=bounds(points)
    let shape:P[][]|undefined
    const hits=(c:Cell)=>overlaps(c,box)&&intersect(shape??=skin(points),c).length>0
    for(const other of this.rooms)if(other.frame!==f&&(other.body.some(hits)||other.apron.some(hits)))return false
    for(const v of this.volumes){
      if(!overlaps(box,v))continue
      const c=v.solid??=cell(v.points)
      if(c&&hits(c))return false
    }
    return true
  }
  // Project only the common solid onto the host wall, including a casement's
  // outward travel. A room below the sill or above the header leaves it alone.
  wallBands(f:Frame,e:Edge,bottom:number,top:number,reach:number,inset=.09):[number,number][]{
    const nearby=this.peers.get(f)!
    if(!nearby.length)return []
    const path=wallStrip(f.region,e,0,e.len,bottom,top)
    const points=sweep(path,e.out,inset,reach),box=bounds(points)
    const runs:[number,number][]=[]
    let shape:P[][]|undefined
    for(const {body} of nearby)for(const solid of body) {
      if(!overlaps(box,solid))continue
      const common=intersect(shape??=skin(points),solid)
      if(!common.length)continue
      let a=Infinity,b=-Infinity
      for(const poly of common)for(const p of poly){
        const z=Math.max(0,Math.min(1,p[1]/(f.region.wall*f.region.floors)))
        const t=dot(sub(scale(p,1/(1+z*f.region.flare)),e.a),e.dir)
        a=Math.min(a,t);b=Math.max(b,t)
      }
      if(b-a>1e-5)runs.push([Math.max(0,a),Math.min(e.len,b)])
    }
    const spans:[number,number][]=[]
    for(const [a,b] of runs.sort((a,b)=>a[0]-b[0])){
      const last=spans.at(-1)
      if(last&&a<=last[1]+.001)last[1]=Math.max(last[1],b)
      else spans.push([a,b])
    }
    return spans
  }
  cutters(f:Frame,stage:Stage,wall?:Edge,facet?:P[]){
    const cuts:Cell[]=[]
    for(const {body,apron,stops,trim,neighbor,prior,partition} of this.peers.get(f)!){
      // Give a shared floor to the first section. The partition on the host
      // carries its doorway, header and lining; remove the redundant wing skin.
      if(stage==='Floors'&&!prior)continue
      if(wall&&partition===wall.i)continue
      if(f.region.dock==='above'&&f.region.parent===neighbor.frame.region.id&&stage==='Floors')continue
      if(stage==='Roof'&&stops.length)cuts.push(...stops)
      if(stage==='Roof'&&facet){
        const m=f.matrix.elements,up:P=[m[1],m[5],m[9]]
        const shields=trim.map(s=>valley(s,facet,up,true)).filter(whole)
        for(const solid of [...body,...apron]){
          const cut=valley(solid,facet,up,prior)
          if(!cut)continue
          if(!shields.length){cuts.push(cut);continue}
          let pieces=[cut]
          for(const stop of shields)pieces=pieces.flatMap(part=>exclude(part,stop))
          cuts.push(...pieces)
        }
      }else cuts.push(...body)
    }
    return cuts
  }
}
