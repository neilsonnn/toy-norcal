import { type Carpenter, type Flight, silver, wood, iron } from './joinery'
import { add, avg, clamp, clip, distance, dot, lift, mix, next, scale, sub, unit, up, type P, type UV } from './math'
import { edges, wallPoint, type Edge } from './layout'
import type { Entrance } from './openings'
import {stockCuts} from './stock'
import { stairRun } from './access'

function leg(c:Carpenter,top:P,thickness:number) {
  const r=c.r
  if(c.out.solid.adaptive)c.out.solid.bearings.push(c.world(top))
  let foot=c.drop(top,-0.045)
  if(r.foot==='poles')foot=c.drop(add(foot,[c.hand(0.17),0,c.hand(0.17)]),-0.045)
  const height=distance(foot,top)
  if(r.foot==='splayed'){
    const dir=unit([top[0],0,top[2]])
    foot=c.drop(add(foot,dir,height*(0.18+c.jitter(0.18))),-0.045)
  }
  // Even the low skids sit on short wooden posts. Only timber extends
  // when the moving hillside falls away from a bearing.
  const rise=top[1]-foot[1]
  const h=clamp(rise*.32,.10,.145+c.rand()*.085)
  const w=thickness+.19+c.rand()*.09
  c.stone(foot,[w,h,w*.93],'Rock_Square_l_10',c.rand()*2)
  if(!c.broken(top,r.gaps*0.75)) {
    c.space.support(c.frame,foot,top,thickness)
    c.out.solid.mark('piles',()=>{
      const base=mix(foot,top,Math.min(.45,h*.59/Math.max(.01,rise)))
      // Bury a short end on tight uphill corners so both anchors survive.
      base[1]=Math.min(base[1],top[1]-.13)
      if(r.foot==='poles'&&c.rand()<0.55)c.tube(base,top,0.087+c.hand(0.024),c.tint(wood),6,0.075)
      else c.beam(base,top,thickness,thickness*0.95,c.tint(wood),[0,0,1],0.019)
      if(height>1.47) {
        const point=mix(base,top,0.89)
        c.beam(point,mix(point,top,0.18),thickness+0.015,thickness+0.015,iron)
      }
    })
  }
  return foot
}
function pilings(c:Carpenter) {
  const r=c.r,path=c.frame.path
  if(r.foot==='none'||r.dock==='above') return
  c.stage='Footings'
  const tops:P[]=[]
  if(r.foot==='splayed' && path.length>=8){
    path.forEach((p,i)=>{if(i%2===1)tops.push(p)})
  } else if(path.length>8){
    const n=Math.max(5,Math.ceil((r.span+r.depth)*1.5/r.spacing))
    for(let i=0;i<n;i++) tops.push(path[Math.floor(i*path.length/n)])
  } else {
    for(const e of edges(path)){
      const n=Math.max(1,Math.ceil(e.len/r.spacing))
      for(let i=0;i<n;i++)tops.push(mix(e.a,e.b,i/n))
    }
  }
  const t=tops.map(p=>lift(scale(p,r.foot==='splayed'?1.018:0.956),-0.061))
  const bottom=t.map((p,i)=>{
    c.stream('leg'+i)
    return leg(c,p,(r.foot==='poles'?0.138:0.195)+c.jitter(0.035))
  })
  t.forEach((p,i)=>{
    c.stream('brace'+i)
    const q=next(t,i),a=bottom[i],b=next(bottom,i)
    const dir=unit(sub(q,p))
    const first=add(p,dir,-0.159),last=add(q,dir,0.159)
    if(!c.broken(p,r.gaps*0.6))c.out.solid.mark('joists',()=>c.beam(lift(first,-0.15),lift(last,-0.15),0.214,0.205,wood,up,0.015))
    const high=Math.max(distance(p,a),distance(q,b))
    if(r.foot==='poles') {
      if(high>0.65&&i%2===0&&!c.broken(p,r.gaps))
        c.out.solid.mark('braces',()=>c.beam(mix(a,p,0.18),lift(q,-0.181),0.107,0.069,c.tint(wood)))
      return
    }
    if(high<0.9||r.foot==='stone'||r.foot==='skids'||distance(p,q)<0.63)return
    if(c.broken(q,r.gaps))return
    c.out.solid.mark('braces',()=>{
      if(r.foot==='braced'||r.foot==='splayed'){
        if(i%2===0||r.foot==='braced') c.beam(mix(a,p,0.22),lift(q,-0.17),0.112,0.124,wood)
        if(i%2===1||r.foot==='braced'&&high>1.56)c.beam(mix(b,q,0.18),lift(p,-0.162),0.103,0.136,c.accent)
      } else {
        c.beam(mix(a,p,0.58),mix(p,q,0.37),0.123,0.136,wood)
      }
    })
  })
}
export function floors(c:Carpenter){
  c.stream('stilts')
  pilings(c)
  c.stage='Floors'
  const r=c.r
  for(let i=0;i<r.floors;i++){
    c.stream('floor'+i)
    const h=r.wall*i
    const path=c.frame.path.map(p=>wallPoint(r,p,h))
    const front=Math.max(...path.map(p=>p[2])),back=Math.min(...path.map(p=>p[2]))
    const seams=stockCuts(front-back,.37,()=>0)
    const outline=path.map(p=>[p[0],p[2]] as UV)
    for(let j=0;j<seams.length-1;j++) {
      c.stream('floor'+i+'/'+j)
      const a=back+seams[j],b=back+seams[j+1]
      const cuts=clip(clip(outline,p=>p[1]-a),p=>b-p[1]-0.01)
      if(cuts.length<3)continue
      const row=cuts.map(([x,z]):P=>[x,h+c.jitter(0.014),z])
      if(c.broken(avg(row),r.gaps*0.89))continue
      c.slab(row,[0,0.122,0],c.tint(r.cladding==='open'?silver:wood),0.009)
    }
    const left=Math.min(...path.map(p=>p[0])),right=Math.max(...path.map(p=>p[0]))
    const w=right-left
    const inset=Math.min(.064,w*.035)
    const joists=stockCuts(w-2*inset,1.04,()=>0,.18)
    for(const [j,offset] of joists.entries()) {
      c.stream('joist'+i+'/'+j)
      const x=left+inset+offset
      const slice=clip(clip(outline,p=>p[0]-x),p=>x+0.04-p[0])
      if(!slice.length)continue
      const z=slice.map(p=>p[1])
      const tip=r.foot==='splayed'?0.457:r.plan==='round'?0.023:0.185
      const a:P=[x,h-0.158,Math.min(...z)-tip],b:P=[x,h-0.158,Math.max(...z)+tip+c.jitter(0.075)]
      if(!c.broken(b,r.gaps*0.58)) c.out.solid.mark('joists',()=>c.beam(a,b,0.124,0.177,wood,up,0.013))
    }
    if(r.cladding==='open'&&r.rail){
      for(const e of edges(path))if(e.side==='right'||e.side==='left')rail(c,e.a,e.b)
    }
  }
}
function rail(c:Carpenter,a:P,b:P,h=0.85) {
  const n=Math.max(1,Math.ceil(distance(a,b)/1.23))
  if(distance(a,b)<0.215)return
  c.out.solid.mark('rails',()=>{
    for(let j=0;j<=n;j++){
      const p=mix(a,b,j/n)
      if(c.broken(p,c.r.gaps))continue
      c.beam(lift(p,-0.093),lift(p,h+0.044),0.096,0.088,c.accent)
    }
    c.out.solid.mark('braces',()=>{
      for(const y of [0.34,h]) {
        if(!c.broken(mix(a,b,0.5),c.r.gaps)) c.beam(lift(a,y),lift(b,y+c.jitter(0.058)),0.089,y===h?0.104:0.061,y===h?silver:wood,up)
      }
    })
  })
}
// Record the threshold and the direction across the boards separately.
// A handmade stair can descend diagonally along the face of a house.
export function movingFlight(c:Carpenter,top:P,direction:P,side:P,style:Flight['style'],kind:Flight['kind']='steps'){
  const batch=c.out.solid
  if(!batch.adaptive)return false
  const landing=c.world(top)
  const [x,,z]=sub(c.world(add(top,direction)),landing)
  const across=unit(sub(c.world(add(top,side)),landing))
  for(const t of [-.52,0,.52])batch.bearings.push(add(landing,across,t))
  batch.flights.push({id:c.r.id,landing,out:unit([x,0,z]),across,kind,style})
  return true
}

function approach(c:Carpenter,top:P,e:Edge,kind:typeof c.r.access) {
  if(kind==='none'||movingFlight(c,top,e.out,e.dir,'plain',kind))return
  c.stream('approach')
  const ladder=kind==='ladder'
  const half=ladder?0.335:0.548
  const len=stairRun(c.layout,c.frame,top,e,kind)
  if(!len)return
  const end=c.drop(add(top,e.out,len),0.04)
  const batch=c.out.solid
  const run={start:batch.count,end:0,top:c.world(top),foot:c.world(end)}
  batch.stairRuns.push(run)
  const height=run.top[1]-run.foot[1]
  const count=clamp(Math.ceil(height/(ladder?0.29:0.204)),1,48)
  if(count<=3&&!ladder&&kind==='steps'&&!c.r.rail){
    for(let i=0;i<count;i++){
      const center=mix(top,end,(i+0.54)/count)
      const w=0.575+c.hand(0.101)
      const a=add(center,e.dir,-w),b=add(center,e.dir,w)
      c.out.solid.mark('treads',()=>c.beam(lift(a,c.hand(0.028)),lift(b,c.hand(0.028)),Math.max(0.221,len/count+0.072),0.118,c.tint(silver),up,0.017))
      for(const edge of [a,b]){
        const p=mix(edge,center,0.174)
        if(distance(c.drop(p),p)>0.089)c.out.solid.mark('stringers',()=>c.beam(c.drop(p),lift(p,-0.027),0.156,0.193,wood,e.out))
      }
    }
    run.end=batch.count
    return
  }
  for(const dir of [-1,1]){
    const u=add(top,e.dir,half*dir),v=add(end,e.dir,half*dir)
    c.out.solid.mark('stringers',()=>c.beam(lift(u,ladder?0.29:-0.12),lift(v,-0.059),0.103,ladder?0.089:0.159,wood,e.dir,0.008))
    if(!ladder&&c.r.rail&&count>3)rail(c,u,v,0.79)
  }
  c.out.solid.mark('treads',()=>{
    for(let j=0;j<count;j++) {
      const p=mix(top,end,(j+0.51)/count)
      if(c.broken(p,c.r.gaps*0.55))continue
      if(kind==='ramp'){
        const a=mix(top,end,j/count),b=mix(top,end,(j+0.96)/count)
        c.slab([add(a,e.dir,-half),add(a,e.dir,half),add(b,e.dir,half),add(b,e.dir,-half)],[0,0.066,0],c.tint(silver))
      }else {
        const dir=ladder?e.out:up
        c.beam(add(p,e.dir,-half-0.053),add(p,e.dir,half+0.053),ladder?0.059:len/count+0.026,ladder?0.068:0.084,c.tint(silver),dir,0.008)
      }
    }
  })
  run.end=batch.count
}
export function porch(c:Carpenter,d:Entrance) {
  c.stage='Details'
  c.stream('deck')
  const r=c.r
  const es=edges(c.frame.path),e=d.edge
  const balcony=r.deck==='balcony'
  const y=balcony?Math.max(0.73,r.wall-0.038):-0.037
  const center=d.active?d.center:e.len/2
  let landing=lift(add(e.a,e.dir,center),y)
  const use=r.deck!=='none'
  if(use){
    const outer=c.frame.path.map((p,i)=>{
      const a=es[i].out,b=es[(i+es.length-1)%es.length].out
      return add(p,add(a,b),r.projection/Math.max(0.57,1+dot(a,b)))
    })
    const n=es.length
    const run=(i:number)=>{
      const distance=(i-e.i+n)%n
      return r.deck==='wrap'||i===e.i||(r.deck==='return'&&distance<=Math.ceil(n/4))||
        (r.deck!=='stoop' && n>8 && (distance<=Math.floor(n/9)||distance>=n-Math.floor(n/9)))
    }
    for(const edge of es){
      if(!run(edge.i)) continue
      const i=edge.i,j=(i+1)%n
      const front=i===e.i,step=r.deck==='stoop'
      const a=lift(step?add(e.a,e.dir,center-0.871):edge.a,y)
      const b=lift(step?add(e.a,e.dir,center+0.871):edge.b,y)
      const cornerLeft=run((i+n-1)%n)||n>6
      const cornerRight=run(j)||n>6
      const m=step||!cornerLeft?add(a,edge.out,r.projection):lift(outer[i],y)
      const q=step||!cornerRight?add(b,edge.out,r.projection):lift(outer[j],y)
      c.stream('deck'+i)
      const seams=stockCuts(r.projection,.28,()=>0)
      for(let k=0;k<seams.length-1;k++){
        c.stream('deck'+i+'/'+k)
        const s=seams[k]/r.projection,t=(seams[k+1]-.009)/r.projection
        const panel=[mix(a,m,s),mix(a,m,t),mix(b,q,t),mix(b,q,s)]
        if(!c.broken(avg(panel),r.gaps))c.out.solid.mark('decking',()=>c.slab(panel,[0,0.083,0],c.tint(silver),0.009))
      }
      if(!balcony&&r.dock!=='above')c.space.landing(c.frame,[a,b,q,m],.12)
      c.stream('deckFrame'+i)
      c.out.solid.mark('joists',()=>c.beam(lift(m,-0.132),lift(q,-0.132),0.145,0.194,c.accent,up,0.011))
      for(const [p,top] of [[m,a],[q,b]]){
        const cantilever=balcony||r.dock==='above'
        c.out.solid.mark('joists',()=>{
          c.beam(lift(top,-0.116),lift(p,-0.118),0.125,0.163,wood,up,0.012)
          if(cantilever)c.out.solid.mark('braces',()=>c.beam(lift(top,-0.89),lift(p,-0.148),0.113,0.139,wood))
        })
        if(!cantilever&&(p===m||!run(j)))leg(c,lift(p,-0.075),0.147)
      }
      if(front) {
        landing=add(landing,e.out,r.projection)
        if(r.rail&&r.access!=='none'){
          if(distance(m,landing)>0.825)rail(c,m,add(landing,e.dir,-0.595))
          if(distance(q,landing)>0.825)rail(c,add(landing,e.dir,0.595),q)
        }
      }
      if(r.rail){
        if(!front||r.access==='none') rail(c,m,q)
        if(!run((i+n-1)%n))rail(c,a,m)
        if(!run(j))rail(c,q,b)
      }
    }
  }
  if(d.active||r.door==='none'&&use||r.cladding==='frame')approach(c,landing,e,r.access)
}
