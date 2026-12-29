import { type Carpenter, iron, light, shadowWood, silver, steel, wood } from './joinery'
import { edges, wallHeight, type Edge } from './layout'
import { pointOnWall, type Entrance } from './openings'
import { roofAt } from './profile'
import { add, axisX, axisZ, bounds, clamp, dot, lerp, lift, mix, scale, sub, up, type P } from './math'

function hanging(c:Carpenter,a:P,b:P,depth:number,count:number,lamps:boolean) {
  const wire=(u:number)=>lift(mix(a,b,u),-depth*4*u*(1-u))
  for(let i=0;i<12;i++) c.tube(wire(i/12),wire((i+1)/12),0.012,iron,4)
  for(let i=0;i<count;i++){
    const p=wire((i+1)/(count+1))
    const v=lift(p,-0.12-c.rand()*(lamps?0.135:0.32))
    c.tube(p,v,0.011,iron,5)
    if(lamps) {
      c.tube(lift(v,-0.127),v,0.069,light,7,0.051)
      c.tube(v,lift(v,0.064),0.164,iron,7,0.044)
    } else c.tube(lift(v,-0.27-c.rand()*0.29),v,0.031,i%2?steel:wood,6)
  }
}
// Bounds are expressed in the room's coordinates. A group (bench + bucket,
// table + mug) moves as a unit, so children cannot be left behind or re-rolled.
function box(lo:P,hi:P,dir=axisX,out=axisZ):P[] {
  const corners:P[]=[]
  for(const y of [lo[1],hi[1]])for(const z of [lo[2],hi[2]])for(const x of [lo[0],hi[0]])
    corners.push([x*dir[0]+z*out[0],y,x*dir[2]+z*out[2]])
  return corners
}
function claim(c:Carpenter,key:string,points:P[]) {
  if(!c.space.available(c.frame,points))return false
  c.space.reserve(c.frame,points,key)
  return true
}

function contents(c:Carpenter) {
  const r=c.r
  if(['open','frame'].includes(r.cladding)||r.wall<0.79||r.loss>0.68||r.room==='empty')return
  c.stream('room')
  const kind=r.room==='auto'?(r.parent?(r.fitting==='clutter'||c.rand()<0.37?'workshop':'bedroom'):r.fitting==='clutter'?'workshop':'sitting'):r.room
  if(r.span<1.8||r.depth<1.82)return
  const all=edges(c.frame.path)
  const fits=(key:string,points:P[])=>points.every(p=>{
    const flare=1+r.flare*clamp(p[1]/wallHeight(r))
    return p[1]<=roofAt(r,p)+0.001&&all.every(e=>dot(p,e.out)<dot(e.a,e.out)*flare-0.09)
  })&&claim(c,key,points)
  // Reserve the stove under its roof penetration before placing loose furniture.
  if(c.vent&&r.span>2.65&&r.depth>2.5){
    const [x,top,z]=c.vent
    const pipe=box([x-0.08,0.73,z-0.08],[x+0.08,top,z+0.08])
    if(top>0.75&&c.space.available(c.frame,pipe)&&fits('stove',box([x-0.25,0,z-0.25],[x+0.25,0.75,z+0.25]))){
      c.space.reserve(c.frame,pipe,'flue')
      c.tube([x,0.05,z],[x,0.742,z],0.241,iron,9)
      c.tube([x,0.73,z],[x,top,z],0.071,iron)
    }
  }
  // Stable anchor order. A passage moving on a distant wall does not
  // mirror the room unless it actually intrudes into a reserved volume.
  const w=Math.min(1.72,r.span*0.62), length=Math.min(1.82,r.depth*0.692)
  for(const [sx,sz] of [[1,-1],[-1,-1],[1,1],[-1,1],[0,-1],[0,1],[0,0]]){
    const x=r.span*0.223*sx,z=r.depth*0.223*sz,cz=sz||-1
    if(kind==='bedroom'){
      const t=z*0.46
      if(!fits(kind,box([x-0.43,0,t-length/2],[x+0.43,0.66,t+length/2])))continue
      c.box([x,0.271,t],0.837,0.42,length,wood)
      c.box([x,0.504,t],0.842,0.122,length,[0.377,0,0.94])
      c.box([x,0.594,t+cz*(length/2-0.225)],0.604,0.122,0.305,light)
    }else if(kind==='workshop'){
      if(sx!==0||!fits(kind,box([-w/2,0,z-0.32],[w/2,1.05,z+0.32])))continue
      c.box([0,0.721,z],w,0.105,0.62,c.accent)
      for(const dir of [-1,1])c.box([dir*w*0.43,0.35,z],0.068,0.739,0.445,wood)
      for(let i=0;i<5;i++)c.box([w*(i*0.091-0.28),0.868,z],0.082,0.214+c.rand()*0.126,0.201,i%2?c.accent:shadowWood)
      c.prop([w*0.341,0.778,z],0.211,'potC')
    }else{
      const chair=z-0.69*cz
      if(!fits(kind,box([x-0.4,0,Math.min(z-0.4,chair-0.19)],[x+0.4,0.76,Math.max(z+0.4,chair+0.19)])))continue
      c.tube([x,0,z],[x,0.502,z],0.075,wood)
      c.tube([x,0.503,z],[x,0.576,z],0.389,c.accent,8)
      c.box([x,0.195,chair],0.284,0.39,0.245,wood)
      c.box([x,0.42,chair],0.46,0.071,0.36,c.accent)
      c.prop([x+0.085,0.582,z],0.157,'mug')
    }
    break
  }
}

// Enclose slanted, flared and ground-mounted fittings along their own wall
// axes. Include all feet on the grade, not just the center at floor level.
function enclosure(e:Edge,points:P[],pad=0) {
  const q=points.map((p):P=>[dot(p,e.dir),p[1],dot(p,e.out)])
  const {min,max}=bounds(q),margin:P=[pad,pad,pad]
  return box(sub(min,margin),add(max,margin),e.dir,e.out)
}
function fitAlongWall(c:Carpenter,d:Entrance,hook:number,stackHeight=1.94,run=.965) {
  const r=c.r,kind=r.fitting
  if(kind==='none')return
  const all=edges(c.frame.path)
  const preferred=kind==='ladder'&&r.plan==='round'&&d.active
    ?(d.edge.i+Math.ceil(all.length/6))%all.length:d.edge.i
  const rank=(e:Edge)=>e.i===preferred?0:e.side==='front'||e.side==='right'?1:2
  for(const e of all.sort((a,b)=>rank(a)-rank(b))){
    const P=pointOnWall(r,e)
    const deck=r.deck==='wrap'||(e.i===d.edge.i&&['front','return'].includes(r.deck))
    const tableAt=(x:number)=>deck?P(x,-0.028,0.453):c.drop(P(x,0,kind==='clutter'?0.745:0.595))
    const width=kind==='trellis'?Math.min(e.len*0.475,2.48):kind==='chimes'?Math.min(0.895,e.len*0.49):
      kind==='cord'?e.len*run:kind==='washline'?e.len:kind==='lantern'?0.42:
      kind==='ladder'?0.74:kind==='bench'?1.53:kind==='clutter'?1.88:1.56
    if(e.len<width&&!(kind==='ladder'&&r.plan==='round'))continue
    const half=width/2
    function volumes(x:number):P[][]{
      const left=x-half,right=x+half
      if(kind==='bench'||kind==='clutter'){
        const base=tableAt(x)
        const clutter=kind==='clutter'
        const v=(s:number,h:number,z:number)=>lift(add(add(base,e.dir,s),e.out,z),h)
        const low=v(clutter?-1.1:-0.77,0,clutter?-0.41:-0.3)
        const high=v(0.77,clutter?1.42:0.53,clutter?0.84:0.3)
        const feet=[low,high,v(0.77,0,-0.3),v(-0.77,0,0.3)]
        return [enclosure(e,deck?feet:[...feet,...feet.map(p=>c.drop(p))],clutter?0.04:0)]
      }
      if(kind==='ladder'){
        const y=roofAt(r,P(x,0))+0.32
        return [enclosure(e,[left,right].flatMap(s=>[P(s,y,r.eave+0.135),c.drop(P(s,0,r.eave+0.73))]),0.043)]
      }
      if(kind==='lantern')return [enclosure(e,[P(x,hook,-0.01),P(x,hook-0.52,0.57),
        P(x-0.21,hook,0.37),P(x+0.21,hook,0.37)],0.04)]
      // Keep the supports separate. An open sash can hit a hanging lamp,
      // but ordinary fixed glass behind the light does not occupy that space.
      if(kind==='cord'||kind==='chimes'){
        const drop=kind==='cord'?0.41+Math.min(width*0.115,0.45):1.09
        const a=P(left,hook,0.465),b=P(right,hook+0.093,0.465)
        return [enclosure(e,[a,b,lift(a,-drop)],kind==='cord'?0.17:0.04),
          ...[a,b].map(p=>enclosure(e,[add(p,e.out,-0.495),add(p,e.out,0.047)],0.04))]
      }
      if(kind==='washline'){
        const foot=c.drop(P(e.len+0.92,0,0.867))
        const anchor=P(0.12,hook,0.35)
        return [enclosure(e,[anchor,foot,lift(foot,2.26),P(e.len,0,1.08)],0.05),
          enclosure(e,[P(0.12,hook,-0.05),anchor],0.05)]
      }
      if(kind==='trellis'){
        const top=hook+0.134
        return [enclosure(e,[left,right].flatMap(s=>[P(s,top,0.81),c.drop(P(s,top,0.81)),P(s,0,0.81)]),0.07),
          enclosure(e,[P(left,top,0),P(right,top,1.09)],0.06)]
      }
      return [enclosure(e,[left,right].flatMap(s=>[P(s,stackHeight,0.098),P(s,stackHeight,1.09),
        c.drop(P(s,0,1.01)),c.drop(P(s,0,0.23))]),0.06)]
    }
    const bias=kind==='clutter'?0.165:0 // the bucket sits beside the left leg
    const inset=Math.min(half,e.len/2)
    const lo=inset+bias,hi=e.len-inset+bias
    const desired=d.active&&e.i===d.edge.i
      ?kind==='lantern'?d.right+0.36:(d.right+e.len)/2
      :e.len/2
    const anchor=clamp(desired+bias,lo,hi)
    const test=(x:number)=>volumes(x).every(points=>c.space.available(c.frame,points))
    let best:number|undefined
    if(test(anchor))best=anchor
    // Keep a consistent side of a moving obstacle even as it crosses
    // the midpoint. Choosing the shorter route every frame flips the group.
    else for(const end of d.active&&e.i===d.edge.i?[hi,lo]:[lo,hi]){
      if(Math.abs(anchor-end)<0.001)continue
      // Slide to the nearest clear spot on this wall before trying another.
      let blocked=anchor
      for(let i=1;i<=4;i++){
        let x=lerp(anchor,end,i/4)
        if(!test(x)){blocked=x;continue}
        for(let j=0;j<7;j++){
          const mid=(x+blocked)/2
          if(test(mid))x=mid
          else blocked=mid
        }
        best=x
        break
      }
      if(best!==undefined)break
    }
    if(best!==undefined){
      volumes(best).forEach((points,i)=>c.space.reserve(c.frame,points,i?kind+':support'+i:kind))
      return {e,x:best,width,deck,tableAt,stackHeight}
    }
  }
}

function exterior(c:Carpenter,d:Entrance){
  c.stream('finish')
  const r=c.r,hook=Math.max(0.31,Math.min(3.28,wallHeight(r))-0.197)
  // Shorter scraps can tuck under a sill if full lengths have nowhere to lean.
  const fit=fitAlongWall(c,d,hook)??(r.fitting==='offcuts'?fitAlongWall(c,d,hook,0.39):
    r.fitting==='cord'?fitAlongWall(c,d,hook,undefined,.64):undefined)
  if(!fit)return
  const {e,x,width,deck,tableAt,stackHeight}=fit,P=pointOnWall(r,e)
  if(r.fitting==='offcuts'||r.fitting==='washline') {
    const stacked=(s:number,z:number)=>P(s,0,z)
    if(r.fitting==='offcuts'){
      const n=3+Math.floor(c.rand()*4)
      for(let i=0;i<n;i++){
        const s=x+(i-n*0.5)*0.163
        const p=stacked(s,0.32+c.rand()*0.531)
        c.beam(c.drop(p),P(s+c.hand(0.31),stackHeight*(0.34+c.rand()*0.65),0.098),
          0.103+c.rand()*0.17,0.044+c.rand()*0.061,c.tint(i%4?wood:silver),e.out,0.012)
      }
      c.prop(c.drop(stacked(x-0.54,0.765)),0.427,'bucket')
    }else{
      const a=P(0.12,hook,0.35)
      const low=c.drop(P(e.len+0.92,0,0.867))
      const b=lift(low,2.12)
      c.beam(low,lift(b,0.14),0.069,0.081,wood)
      c.beam(P(0.12,hook,-0.05),a,0.045,0.05,wood)
      const cord=(s:number)=>lift(mix(a,b,s),-0.672*s*(1-s))
      for(let i=0;i<10;i++)c.tube(cord(i/10),cord((i+1)/10),0.009,iron,4)
      for(let i=0;i<3;i++){
        const s=0.16+i*0.224
        const v=cord(s),q=cord(s+0.132)
        const drape=-0.35-c.rand()*0.29
        const panel=[v,q,add(lift(q,drape-0.06),e.out,0.18),add(lift(v,drape),e.out,0.05)]
        c.slab(panel,scale(e.out,0.017),i===0?light:i===1?silver:shadowWood)
      }
    }
  }
  if(r.fitting==='cord'||r.fitting==='chimes'){
    const a=P(x-width/2,hook,0.465),b=P(x+width/2,hook+0.093,0.465)
    for(const pt of [a,b])c.beam(add(pt,e.out,-0.495),add(pt,e.out,0.047),0.056,0.071,wood)
    hanging(c,a,b,r.fitting==='chimes'?0.074:Math.min(width*0.115,0.45),r.fitting==='chimes'?5:3,r.fitting==='cord')
  }
  if(r.fitting==='lantern'){
    const q=P(x,hook,0.37)
    c.beam(add(q,e.out,-0.38),add(q,e.out,0.044),0.063,0.067,iron)
    c.tube(lift(q,-0.209),q,0.018,iron)
    c.tube(lift(q,-0.46),lift(q,-0.21),0.104,light,6,0.086)
    c.tube(lift(q,-0.204),lift(q,-0.101),0.192,iron,6,0.045)
    c.tube(lift(q,-0.511),lift(q,-0.45),0.071,iron,6,0.118)
  }
  if(r.fitting==='trellis'){
    const left=x-width/2,top=hook+0.134
    for(const t of [left,left+width]){
      const a=P(t,top,0.81)
      c.beam(c.drop(a),a,0.083,0.111,wood)
    }
    for(let j=-8;j<=8;j++){
      for(const dir of [-1,1]){
        const k=j*0.455
        const a=Math.max(0,k),b=Math.min(width,k+top)
        if(b-a<0.081)continue
        c.beam(P(left+(dir>0?a:width-a),a-k,0.81+dir*0.026),P(left+(dir>0?b:width-b),b-k,0.81+dir*0.026),0.044,0.039,c.accent,e.out)
      }
    }
    for(let i=0;i<7;i++){
      const t=left+width*i/6
      c.beam(P(t,top,0),P(t,top,1.089),0.073,0.096,c.accent,up)
    }
  }
  if(r.fitting==='ladder'){
    const y=roofAt(r,P(x,0))+0.32
    const a=P(x,y,r.eave+0.135),b=c.drop(P(x,0,r.eave+0.73))
    for(const sign of [-1,1])c.beam(add(a,e.dir,sign*0.291),add(b,e.dir,sign*0.291),0.067,0.072,c.accent,e.out)
    const count=Math.min(55,Math.ceil((y-b[1])/0.298))
    for(let i=0;i<count;i++){
      const p=mix(a,b,(i+0.8)/count)
      c.beam(add(p,e.dir,-0.325),add(p,e.dir,0.325),0.049,0.061,silver,e.out)
    }
  }
  if(r.fitting==='bench'||r.fitting==='clutter'){
    const base=tableAt(x)
    const pos=(s:number,y:number,z:number)=>lift(add(add(base,e.dir,s),e.out,z),y)
    const high=r.fitting==='bench'?0.464:0.746
    for(const side of [-0.53,0.53])for(const z of [-0.186,0.186]){
      const a=pos(side,high,z)
      c.beam(deck?pos(side,0,z):c.drop(a),a,0.079,0.082,wood)
    }
    for(let j=-1;j<=1;j++)c.beam(pos(-0.73,high,j*0.195),pos(0.721,high,j*0.195),0.182,0.073,c.tint(silver),up)
    if(r.fitting==='clutter'){
      c.prop(pos(0.36,high+0.033,0),0.256,'potC')
      c.prop(pos(0.052,high+0.034,0.083),0.178,'mug')
      c.prop(pos(-0.873,0,0),0.387,'bucket')
      for(let i=0;i<3;i++) {
        const p=pos(-0.32+i*0.262,0,0.55+c.rand()*0.23)
        c.beam(deck?p:c.drop(p),pos(-0.25+i*0.262,0.92+c.rand()*0.42,-0.369),0.162,0.069,c.tint(wood),e.out)
      }
    }
  }
}

export function finish(c:Carpenter,d:Entrance){
  c.stage='Details'
  const r=c.r
  if(!c.timelapse)contents(c)
  exterior(c,d)
  // Leave a few boards where a wall has fallen. Each end meets the terrain.
  if(r.loss>0.41||r.gaps>0.36) {
    for(const f of edges(c.frame.path)) {
      c.stream('fallen'+f.i)
      const n=Math.floor((r.loss+r.gaps)*f.len*0.61+c.rand())
      for(let i=0;i<n;i++) {
        c.stream('fallen'+f.i+':'+i)
        const start=add(mix(f.a,f.b,c.rand()),f.out,0.04+c.rand()*1.69)
        const end=add(add(start,f.dir,c.rand()*2.91-1.42),f.out,0.49+c.rand()*1.23)
        const height=c.rand()*0.084
        const a=c.drop(start,0.056+height),b=c.drop(end,0.046),w=0.142+c.rand()*0.174
        if(claim(c,'fallen:'+f.i+':'+i,enclosure(f,[a,b],w/2)))c.beam(a,b,w,0.079,c.tint(wood),up,0.007)
      }
    }
  }
}
