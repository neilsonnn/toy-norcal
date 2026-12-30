import {intersect,overlaps,type Cell,type Plane} from './convex'
import {iron,steel,zinc,type Carpenter} from './joinery'
import {add,distance,dot,mix,next,scale,sub,unit,up,type P} from './math'
import {settle} from './roofSurface'

type Seam={kind:'wall'|'lap'|'valley';rooms:[string,string];a:P;b:P}
const top=(cell:Cell)=>cell.planes.find(p=>p.n[1]>.035)!
const offset=(p:P,{n,d}:Plane)=>dot(n,p)-d

// Trim to visible runs. A third roof can cover only the middle of a valley.
// Probe just outside the cut to reject internal edges between adjacent cells.
export function visibleRoofRuns(a:P,b:P,out:P,blockers:{cell:Cell;ownsFlush:boolean}[]){
  let spans=[[0,1]]
  const start=add(a,out,1e-5),end=add(b,out,1e-5)
  for(const {cell,ownsFlush} of blockers){
    const tolerance=ownsFlush?-1e-6:1e-6
    let lo=0,hi=1
    for(const plane of cell.planes){
      const s=offset(start,plane)+tolerance,t=offset(end,plane)+tolerance
      if(s>=0&&t>=0){hi=0;break}
      if(s>=0)lo=Math.max(lo,s/(s-t))
      if(t>=0)hi=Math.min(hi,s/(s-t))
    }
    if(lo<hi)spans=spans.flatMap(([u,v])=>{
      if(v<=lo||hi<=u)return [[u,v]]
      const rest=[]
      if(u<lo)rest.push([u,lo])
      if(hi<v)rest.push([hi,v])
      return rest
    })
  }
  return spans.map(([u,v])=>[mix(a,b,u),mix(a,b,v)])
}

// Bend a zinc apron onto each bearing plane and close its upstand with a
// rolled edge. The lower flange beds into the shakes below their high lips.
function flash(c:Carpenter,{kind,a,b}:Seam,roof:P,face:P,upper?:Plane){
  c.stage='Roof'
  c.stream('flashing')
  const local=c.frame.toLocal
  const v=(n:P)=>sub(local(add(a,n)),local(a))
  const p=settle(c,local(a)),q=settle(c,local(b))
  const flange=(n:P,out:P)=>{
    const side=unit(add(out,n,-dot(n,out)))
    const shift=v(add(scale(n,.109),side,.083))
    c.beam(add(p,shift),add(q,shift),.21,.158,zinc,v(n),.009)
  }
  flange(roof,face)
  if(kind==='valley'){
    flange(face,roof)
    const lip=v(scale(unit(add(roof,face)),.19))
    c.tube(add(p,lip),add(q,lip),.035,steel)
  }else{
    const inset=v(scale(face,kind==='wall'?.09:.043)),rise=v(up)
    const high=(s:P,t:P)=>add(add(s,inset),rise,upper ? .205-offset(t,upper)/upper.n[1] : .315)
    const h=high(p,a),k=high(q,b)
    c.slab([add(p,inset),add(q,inset),k,h],v(scale(face,.065)),iron)
    c.tube(h,k,.033,steel)
  }
}

/** Reuse the exact solids that trim the rafters and roof skin. Only a new
 * cut in a receiving roof needs flashing. Its original eaves stay bare. */
export function joinRoofs(rooms:{c:Carpenter}[]){
  const seams:Seam[]=[]
  if(rooms.length<2)return seams
  const solids=rooms[0].c.space.rooms
  for(const [i,{c}] of rooms.entries())for(const panel of solids[i].apron){
    const polygon=panel.points.slice(0,panel.points.length/2),roof=top(panel)
    const flush=(f:Plane)=>polygon.every(p=>Math.abs(offset(p,f))<1e-6)
    const neighbors=solids.flatMap((peer,j)=>j===i?[]:[...peer.apron,...peer.body]
      .filter(cell=>overlaps(panel,cell)).map(cell=>{
        const upper=peer.apron.includes(cell)?top(cell):undefined
        return {cell,peer,j,upper,ownsFlush:j<i&&!!upper&&flush(upper)}
      }))
    for(const {cell,peer,j,upper} of neighbors){
      // Construction order owns a flush overlap, as in Spatial.cutters.
      if(upper&&j>i&&flush(upper))continue
      // A collapsed roof no longer supports intact metal across its gaps.
      if(Math.max(c.r.sag,peer.frame.region.sag)>.18)continue
      const cut=intersect([polygon],cell)[0]
      if(!cut)continue
      const wallUp=sub(peer.frame.toWorld(up),peer.frame.toWorld([0,0,0]))
      for(const [k,a] of cut.entries()){
        const b=next(cut,k)
        if(distance(a,b)<.09)continue
        const face=cell.planes.find(f=>Math.abs(offset(a,f))<1e-6&&Math.abs(offset(b,f))<1e-6
          &&polygon.some(p=>offset(p,f)>.0001))
        if(!face)continue
        const kind=!upper?'wall':face===upper?'valley':'lap'
        if(kind==='wall'){
          // No upstand where a flush or intersecting roof already caps the wall.
          if(Math.abs(dot(face.n,wallUp))>.32||cell.planes.some(f=>
            dot(f.n,wallUp)>.32&&Math.abs(offset(a,f))<1e-6&&Math.abs(offset(b,f))<1e-6))continue
        }
        if(kind==='lap'&&face.n[1]<-.035)continue
        if(kind==='valley'&&j<i)continue
        const out=unit(add(face.n,roof.n,-dot(roof.n,face.n)))
        const stops=[...solids[i].stops,...peer.stops].map(cell=>({cell,ownsFlush:false}))
        for(const [start,end] of visibleRoofRuns(a,b,out,[...neighbors,...stops])){
          if(distance(start,end)<.09)continue
          const seam:Seam={kind,rooms:[c.r.id,peer.frame.region.id],a:start,b:end}
          seams.push(seam)
          flash(c,seam,roof.n,face.n,upper)
        }
      }
    }
  }
  return seams
}
