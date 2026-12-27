import type { Carpenter } from './joinery'
import { wallPoint, type Edge } from './layout'
import type { Light } from './recipe'
import { add, bounds, clamp, distance, dot, lerp, mix, rect, sub, unit, type P } from './math'
import { intersect, overlaps, skin } from './convex'

export type Sash={
  c:Carpenter; edge:Edge; slot:string; kind:Light; swing:number
  left:number; right:number; bottom:number; top:number
  joinL?:boolean; joinR?:boolean; resized?:boolean
  clearL?:boolean; clearR?:boolean
  post?:{a:P;b:P;width:number}
}

function local(s:Sash,x:number,y:number,depth=.025){
  return add(wallPoint(s.c.r,add(s.edge.a,s.edge.dir,x),y),s.edge.out,depth)
}
const world=(s:Sash,x:number,y:number)=>s.c.world(local(s,x,y))
const direction=(s:Sash)=>unit(sub(s.c.world(s.edge.b),s.c.world(s.edge.a)))
const up=(s:Sash)=>sub(s.c.world([0,1,0]),s.c.world([0,0,0]))

// Check the new timber along the wall, including the part between the old
// end of the sash and the proposed joint. Never extend across an entrance.
function blocked(s:Sash,x:number,y:number) {
  const edge=s.edge.i,a=Math.min(x,y)-.09,b=Math.max(x,y)+.09
  const d=s.c.frame.entry
  if(d?.active&&d.edge.i===edge&&s.bottom<d.h&&s.top>d.y&&a<d.right&&b>d.left)return true
  return s.c.passages.some(p=>p.edge===edge&&s.bottom<p.high&&a<p.right&&b>p.left)
}

// A third wing can lie between two plausible endpoints. Test only the
// new strip, not the entire previously clipped facade.
function covered(a:Sash,b:Sash,from:number,to:number){
  if(to-from<.001)return false
  const path=rect(from,to,a.bottom,a.top)
  const sweep=[-.09,.17].flatMap(z=>path.map(([x,h])=>a.c.world(local(a,x,h,z))))
  const box=bounds(sweep)
  for(const room of a.c.space.rooms){
    if(room.frame===a.c.frame||room.frame===b.c.frame)continue
    if(room.body.some(cell=>overlaps(box,cell)&&intersect(skin(sweep),cell).length))return true
  }
  return false
}

function match(a:Sash,b:Sash){
  if(a.c===b.c)return
  const p=world(a,a.right,a.bottom),q=world(b,b.left,b.bottom)
  if(distance(p,q)>1.42)return
  const v=up(a)
  if(dot(v,up(b))<.998)return
  const u=direction(a),w=direction(b),angle=dot(u,w)
  const flat=angle>.98
  if(!flat&&Math.abs(angle)>.34)return
  // Intersect the glazing planes in plan. On a straight wall choose the
  // middle of the two meeting wall ends, including the docking overlap.
  let x:number,y:number
  if(flat){
    const end=world(a,a.edge.len,a.bottom),start=world(b,0,b.bottom)
    const gap=dot(sub(start,end),u)
    if(gap>.025||gap<-.44)return
    const seam=mix(end,start,.5)
    x=clamp(a.right+dot(sub(seam,p),u),0,a.edge.len)
    y=clamp(b.left+dot(sub(seam,q),w),0,b.edge.len)
  }else{
    const d=sub(q,p),along=dot(d,u),across=dot(d,w)
    x=a.right+(along-angle*across)/(1-angle*angle)
    y=b.left-(across-angle*along)/(1-angle*angle)
    if(x>a.edge.len+.04||y<-.04)return
    x=Math.min(x,a.edge.len);y=Math.max(0,y)
  }
  const da=x-a.right,db=b.left-y
  if(da<-.025||db<-.025||blocked(a,a.right,x)||blocked(b,b.left,y))return
  const reach=(s:Sash)=>Math.min(s.kind==='corner'?.99:.61,s.edge.len*.4)
  const A=world(a,x,a.bottom),B=world(b,y,b.bottom)
  const C=world(a,x,a.top),D=world(b,y,b.top)
  const low=dot(sub(B,A),v),high=dot(sub(D,C),v)
  const depth=Math.max(distance(add(A,v,low),B),distance(add(C,v,high),D))
  // A small approach range eases the two casings into alignment before
  // replacing them with one post. A tall clerestory stays independent.
  const margin=Math.min(reach(a)-da,reach(b)-db,.31-Math.abs(low),a.right-a.left-.135,b.right-b.left-.135,
    Math.min(.58,.39*Math.min(a.top-a.bottom,b.top-b.bottom))-Math.abs(high),(.085-depth)*6)
  if(margin<=0||covered(a,b,a.right,x)||covered(b,a,y,b.left))return
  const t=clamp(margin/.125)
  const strength=t*t*(3-2*t)
  return {a,b,x,y,flat,low,high,strength,cost:da+db+Math.abs(high)+depth*3}
}

// A wrapped light has a second leaf on the return wall. Carry any change
// in sill or head along that leaf too, preserving the original corner.
function align(panels:Sash[],s:Sash,lo:number,hi:number){
  for(const p of panels) {
    if(p!==s){
      if(p.c!==s.c||s.kind!=='corner'||p.kind!=='corner'||p.slot!==s.slot)continue
      const across=(a:Sash,b:Sash)=>a.right===a.edge.len&&b.left===0&&
        (a.edge.i+1)%s.c.frame.path.length===b.edge.i
      if(!across(p,s)&&!across(s,p))continue
    }
    p.bottom=lo;p.top=hi;p.resized=true
  }
}

// Salvaged pairs may have an operable leaf. Only the fixed casing is
// shared in that case, so the moving sash still rotates on its own hinge.
function pair(a:Sash,b:Sash) {
  const gap=b.left-a.right
  if(gap<=0||gap>.14||a.edge.i!==b.edge.i||a.c!==b.c||a.slot.replace('/left','/right')!==b.slot)return
  const x=(a.right+b.left)*.5
  const low=Math.min(a.bottom,b.bottom),high=Math.max(a.top,b.top)
  a.post={a:local(a,x,low,.06),b:local(a,x,high,.06),width:gap+.047}
  a.joinR=b.joinL=true
}

export function snapWindows(panels:Sash[]){
  const fixed=panels.filter(p=>!p.swing&&['corner','pane','grid','ribbon'].includes(p.kind)&&!p.slot.endsWith('/left')&&!p.slot.endsWith('/right'))
  const pairs=[]
  for(const a of panels)if(a.slot.endsWith('/left'))for(const b of panels)pair(a,b)
  for(const a of fixed)for(const b of fixed){
    const joint=match(a,b)
    if(joint)pairs.push(joint)
  }
  for(const {a,b,x,y,flat,low,high,strength:t} of pairs.sort((l,r)=>l.cost-r.cost)) {
    if(a.resized||b.resized)continue
    // Use the overlap of the requested heights. Never lift a window head
    // into a shorter neighbour's roof or cut below an existing sill.
    align(panels,a,a.bottom+Math.max(0,low)*t,a.top+Math.min(0,high)*t)
    align(panels,b,b.bottom-Math.min(0,low)*t,b.top-Math.max(0,high)*t)
    a.right=lerp(a.right,x,t);b.left=lerp(b.left,y,t)
    if(t<1)continue
    a.joinR=b.joinL=true
    a.clearR=flat||a.edge.len-x<.05
    b.clearL=flat||y<.05
    const center=(u:number,v:number)=>a.c.frame.toLocal(mix(world(a,x,u),world(b,y,v),.5))
    a.post={a:center(a.bottom,b.bottom),b:center(a.top,b.top),width:.106}
  }
}
