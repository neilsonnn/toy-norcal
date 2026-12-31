import { closestEdge, edges, wallHeight, wallPoint, type Edge } from './layout'
import { facadeSettings, type Facade, type Region } from './recipe'
import { snapWindows, type Sash } from './windowSnap'
import { divisions, wallTop } from './profile'
import type { Spatial } from './spatial'
import type { Frame } from './layout'
import { Carpenter, type Surface, iron, silver, steel, trim, wood } from './joinery'
import { add, clamp, clip, cross, dot, rad, random, sub, lerp, lift, mix, next, rect, scale, tau, type P, type UV } from './math'

export function facade(r:Region,e:Edge):Facade {
  return facadeSettings(r,e.side)
}

// Window planning captures its trim for a later draw. Give both passes the
// same local finish without changing the source region or leaking into the roof.
export function withFacade(c:Carpenter,e:Edge,draw:()=>void){
  const region=c.r,accent=c.accent,settings=region.other[e.side]
  if(!settings)return draw()
  c.r={...region,...settings}
  if(settings.trim!==undefined)c.accent=[lerp(wood[0],trim[0],settings.trim),0,wood[2]]
  try{draw()}finally{c.r=region;c.accent=accent}
}
export const pointOnWall = (r:Region,e:Edge) => (s:number,y:number,d=0):P =>
  add(wallPoint(r,mix(e.a,e.b,s/e.len),y),e.out,d)
export function entrance(r:Region,es:Edge[]) {
  const edge=closestEdge(es,r.entry)
  const w=Math.min(edge.len*0.85,r.door==='pair'?1.58:0.94)*(r.doorScale??1)
  const center=edge.len/2+r.jamb*(edge.len-w-0.08)/2
  const left=center-w/2,right=center+w/2
  const y=r.deck==='balcony'&&r.floors>1?r.wall:0
  const h=Math.min(y+2.13,wallTop(r,edge,left)-0.089,wallTop(r,edge,right)-0.089)
  return {edge,left,right,center,h,y,active:r.door!=='none' && h-y>1.34 && facade(r,edge).cladding!=='open'}
}
export type Entrance=ReturnType<typeof entrance>
/** Keep the requested door and steps together. When an addition blocks the
 * landing, move along the same facade. A buried facade has no outside stairs. */
export function fitEntry(frame:Frame,space:Spatial):Entrance {
  const r=frame.region,door=entrance(r,edges(frame.path))
  if(!door.active)return door
  const {edge,left,right,y}=door
  const reach=(r.deck==='none'?0:r.projection)+(r.access==='none'?.29:.75)
  const runs=space.wallBands(frame,edge,y-.05,door.h,reach)
  if(!runs.some(([a,b])=>b>left-.13&&a<right+.13))return door
  let start=.087,best:Entrance|undefined,cost=Infinity
  // A narrow connector can borrow a few centimetres from the leaf itself.
  // Keep both jambs clear and prefer a full-width door nearby.
  for(const [end,next] of [...runs,[edge.len,edge.len]]){
    const width=Math.min(right-left,end-.087-start)
    if(width>=Math.min(right-left,r.door==='pair'?1.04:.60)){
      const l=clamp(door.center-width/2,start,end-.087-width),u=l+width
      const h=Math.min(y+2.13,wallTop(r,edge,l)-.089,wallTop(r,edge,u)-.089)
      const score=Math.abs((l+u)/2-door.center)+2*(right-left-width)
      if(h-y>1.34&&score<cost){
        cost=score
        best={...door,left:l,right:u,center:l+width/2,h}
      }
    }
    start=next+.087
  }
  return best??{...door,active:false}
}
export interface Hole {path:UV[]; min:number;max:number;bottom:number;top:number}
export function hole(path:UV[]):Hole {
  const xs=path.map(p=>p[0]), ys=path.map(p=>p[1])
  return {path,min:Math.min(...xs),max:Math.max(...xs),bottom:Math.min(...ys),top:Math.max(...ys)}
}
function outer(c:Carpenter,e:Edge,h:Hole,d:Entrance) {
  const r=c.r, mapping=pointOnWall(r,e)
  const P=(s:number,h:number,z=0)=>mapping(s,h+d.y,z)
  const x=d.left,w=d.right-d.left, high=d.h-d.y
  const pair=r.door==='pair',glazed=r.door==='glazed'||pair
  const sill=glazed?high*0.32:high*0.73, head=high-0.17
  const gap=glazed?Math.min(.104,w*(pair?.2:.4)):w*0.32
  c.stage='Windows'
  c.out.solid.mark('uprights',()=>{
    for(const side of [h.min,h.max])c.beam(P(side,0,0.042),P(side,high+0.045,0.042),0.115,0.174,c.accent,e.out,0.011)
  })
  c.beam(P(x-0.136,high,0.075),P(x+w+0.136,high,0.075),0.145,0.235,c.accent,e.out,0.018)
  c.beam(P(x-0.09,0.035,0.066),P(x+w+0.09,0.035,0.066),0.08,0.29,silver,e.out)
  if(r.door==='opening'||c.broken(P(d.center,0.75),r.loss*0.82)) return
  for(let j=0;j<(pair?2:1);j++){
    const a=x+w*j/2,b=pair?a+w/2:x+w
    const lo=a+gap,hi=b-gap
    const planks=pair?3:4
    for(let i=0;i<planks;i++){
      const l=lerp(a,b,i/planks),u=lerp(a,b,(i+1)/planks)
      const color=c.tint(wood)
      for(const [k,t] of [[0.02,sill],[head,high]])
        c.slab(rect(l+0.006,u-0.004,k,t).map(([s,y])=>P(s,y,0.005)),scale(e.out,0.062),color)
    }
    for(const [l,u] of [[a,lo],[hi,b]]) c.slab(rect(l,u,sill,head).map(([s,y])=>P(s,y,0.005)),scale(e.out,0.062),c.accent)
    if(!c.broken(P(lo,sill),r.loss)) c.pane(rect(lo,hi,sill,head).map(([s,y])=>P(s,y,0.002)),e.out)
    for(const t of [sill,head]) c.beam(P(lo-0.035,t,0.02),P(hi+0.035,t,0.02),0.051,0.076,c.accent,e.out)
    if(pair)c.muntins(()=>c.beam(P(lo,(sill+head)/2,0.02),P(hi,(sill+head)/2,0.02),0.038,0.045,c.accent,e.out))
    const knob=j?a+0.075:b-0.096
    c.tube(P(knob,0.96,0.022),P(knob,0.96,0.117),0.033,steel,6,0.052)
  }
}
// An old drop cloth has two tacks at the head, a little slack between
// them, and deeper folds where one corner of the hem has come loose.
function drape(s:Sash,key:string,head:(x:number)=>number){
  const {c,edge,left,right,top,bottom}=s
  const wall=pointOnWall(c.r,edge),rng=random(c.seed,'canvas/'+key)
  const w=right-left,h=top-bottom,slack=Math.min(.14,w*.082,h*.18)
  const loose=rng()>.5,phase=tau*rng(),folds=2+rng()*1.4
  const rows=[0,.12,.36,.72,1].map(t=>Array.from({length:11},(_,i)=>{
    const u=i/10,side=loose?u:1-u
    const wave=Math.cos(tau*u*folds+phase+t*side)
    const drop=slack*4*u*(1-u)
    const x=lerp(left,right,u)+(loose?-1:1)*Math.min(w*.13,.18)*side*t*t
    const y=lerp(head(x)+.014-drop,top-h*(.93-.29*side**4-.053*wave),t)
    const z=lerp(s.swing?.094:.14,.164,t)+Math.sin(Math.PI*t)*.029+wave*(.004+.038*t)
    return wall(x,y,z)
  }))
  c.cloth(rows,[.15+.015*rng(),0,.98])
}

// Start with one aperture per requested sash. Covering a portion of a sash
// must not re-center its grid (or move it across a newly opened passage).
function windowUnit(c:Carpenter,e:Edge,queue:Planned[],f:Facade,slot:string,a:number,b:number,lo:number,hi:number,wrapA=false,wrapB=false) {
  const wall=pointOnWall(c.r,e)
  const shape=f.window,w=b-a,h=hi-lo
  if(w<0.22||h<0.175||shape==='none') return
  const key=c.r.id+'/'+e.i+'/'+slot
  const paint=random(c.seed,'paint/'+key)()<.36
  c.stream('window/'+key)
  const center=(a+b)/2,mid=(lo+hi)/2
  let uv=rect(a,b,lo,hi)
  if(shape==='circle'||shape==='diamond') {
    const count=shape==='circle'?20:4
    const rx=Math.min(w/2,h*(shape==='circle'?0.55:0.62))
    const ry=Math.min(h/2,rx*(shape==='circle'?1.23:1.44))
    uv=Array.from({length:count},(_,i):UV=>[center+rx*Math.cos(tau*i/count),mid+ry*Math.sin(tau*i/count)])
  } else if(shape==='triangle') uv=[[a,lo],[b,lo],[center,hi]]
  else if(shape==='salvage'){
    uv[2][1]-=h*(0.007+c.rand()*0.058)
  }
  const original=hole(uv)
  // A genuine top hinge, like the odd casements propped out in IMG_2422.
  // The opening and its fixed frame stay in the wall. The second frame,
  // its muntins, and the glass rotate as one part about the header.
  const swing=['pane','grid','salvage','lancet'].includes(shape)?f.swing:0
  const pivot=wall(center,hi,0.08)
  const sin=Math.sin(-swing*rad),cos=Math.cos(-swing*rad)
  const P=(s:number,y:number,z=0)=>{
    const p=wall(s,y,z)
    if(!swing)return p
    const q=sub(p,pivot),ax=e.dir
    return add(add(add(pivot,q,cos),cross(ax,q),sin),ax,dot(ax,q)*(1-cos))
  }
  const see=([s,y]:UV)=>P(s,y,0.025)
  const jamb=(u:UV,v:UV,w=0.049,d=0.11,z=0.067,s=c.accent)=>{
    c.beam(P(...u,z),P(...v,z),w,d,s,e.out,Math.min(w*0.09,0.009))
  }
  // Sweep the outside of a top-hinged light, including its sill. Work in
  // host-wall coordinates so a sloping site or turned room needs no special case.
  const reach=0.22+Math.abs(sin)*h
  const blocked=[...c.space.wallBands(c.frame,e,original.bottom-0.05,original.top+0.05,reach,0.11)]
  for(const j of c.passages)if(j.edge===e.i && j.high+0.1>original.bottom)blocked.push([j.left,j.right])
  blocked.sort((a,b)=>a[0]-b[0])
  const n=shape==='pane'||shape==='lancet'?1:f.panes
  const bars=Array.from({length:n-1},(_,i)=>lerp(a,b,(i+1)/n)+(shape==='salvage'?c.jitter(Math.min(0.081,w/n*0.3)):0))
  const topAt=(x:number)=>shape==='salvage'?lerp(hi,uv[2][1],(x-a)/w):hi
  c.stream('damage/'+key)
  const lost=c.broken(P(center,mid),c.r.loss*1.12)
  const margin=0.154 // room for both the return jamb and the projecting sill
  let cursor=original.min
  for(const [left,right] of blocked){
    plan(cursor,Math.min(left-margin,original.max))
    cursor=Math.max(cursor,right+margin)
    if(cursor>=original.max)break
  }
  plan(cursor,original.max)

  function plan(left:number,right:number) {
    if(right-left<0.135)return
    let cut=uv
    if(left>original.min)cut=clip(cut,([x])=>x-left)
    if(right<original.max)cut=clip(cut,([x])=>right-x)
    if(cut.length<3)return
    const aperture=hole(cut)
    if(aperture.top-aperture.bottom<0.12)return
    const sash:Sash={c,edge:e,slot,kind:shape,swing,left,right,bottom:lo,top:hi}
    const accent=c.accent
    queue.push({sash,draw(holes){
      const originalAccent=c.accent
      c.accent=accent
      c.stage='Windows'
      glaze(holes,sash,cut)
      c.accent=originalAccent
    }})
  }

  function glaze(holes:Hole[],sash:Sash,profile:UV[]) {
    const {left,right,bottom:lo,top:hi}=sash
    const h=hi-lo
    const cut=sash.resized?rect(left,right,lo,hi):profile
    holes.push(hole(sash.clearL||sash.clearR?rect(sash.clearL?-0.055:left,sash.clearR?e.len+0.055:right,lo,hi):cut))
    const post=sash.post
    if(post)c.out.solid.mark('uprights',()=>c.casing(paint,()=>c.beam(post.a,post.b,post.width,0.158,c.accent,e.out,0.008)))
    if(draped.has(sash))drape(sash,key,sash.resized?()=>hi:topAt)
    c.space.window(c.frame,e,cut.map(([x,y])=>wall(x,y)),key,reach)
    c.stream('frame/'+key)
    if(swing){
      const frame=cut.map(([s,y])=>wall(s,y,0.036))
      c.casing(paint,()=>frame.forEach((a,i)=>{
        if((i===1&&sash.joinR)||(i===3&&sash.joinL))return
        c.beam(a,next(frame,i),0.069,0.114,wood,e.out)
      }))
      c.muntins(()=>{
        for(const s of [left,right])c.beam(wall(s,lo+h*0.14,0.068),P(s,lo+0.092,0.065),0.041,0.053,c.accent,e.dir)
      })
    }
    if(!lost)c.pane(cut.map(see),e.out)
    if(shape==='circle'||shape==='diamond') {
      // Keep the curved frame on its original radius, with a straight return
      // on either side where a neighbouring wall cuts through the ring.
      const inside=cut.map(p=>P(...p,0.121))
      const outside=cut.map(([x,y])=>{
        const edge=left>original.min&&Math.abs(x-left)<1e-6?left-0.091:
          right<original.max&&Math.abs(x-right)<1e-6?right+0.091:x+(x-center)*0.091/(center-original.min)
        return P(edge,y+(y-mid)*0.091/(mid-original.bottom),0.129)
      })
      c.casing(paint,()=>{
        c.rim(inside,outside,c.accent)
        c.rim(outside,outside.map(p=>add(p,e.out,-0.179)),wood)
        c.rim(inside,inside.map(p=>add(p,e.out,-0.15)),c.accent)
      })
      c.muntins(()=>{
        if(f.panes>1&&left<center&&center<right)jamb([center,original.bottom],[center,original.top],0.037,0.055)
        if(f.panes>=3)jamb([left,mid],[right,mid],0.037,0.055)
        if(f.panes>=5 && shape==='circle') {
          for(const dir of [-1,1]){
            const y=(mid-original.bottom)*0.78
            const x=center+dir*(center-original.min)*0.62
            if(left<x&&x<right)jamb([x,mid-y],[x,mid+y],0.031,0.052)
          }
        }
      })
      return
    }
    const openL=!swing&&sash.joinL||wrapA&&left===a,openR=!swing&&sash.joinR||wrapB&&right===b
    const perimeter=()=>cut.forEach((v,i)=>{
      const u=next(cut,i)
      if((openL&&v[0]===left&&u[0]===left)||(openR&&v[0]===right&&u[0]===right))return
      if(v[1]===lo&&u[1]===lo){
        jamb([left-(openL?0:0.092),lo],[right+(openR?0:0.092),lo],0.089,0.246,0.092)
      } else jamb(v,u,v[1]>lo&&u[1]>lo?0.091:0.075,0.15,0.067)
    })
    if(swing)c.muntins(perimeter)
    else c.casing(paint,perimeter)
    c.muntins(()=>{
      if(shape==='triangle'){
        if(f.panes>1&&left<center&&center<right)jamb([center,lo],[center,hi],0.05,0.08)
        return
      }
      bars.forEach((x,i)=>{
        if(x>left+0.057&&x<right-0.057)jamb([x,lo],[x,shape==='salvage'?topAt(x):hi],Math.min((i+1)%3?0.038:0.064,w/n*0.21),0.084)
      })
      if(shape==='grid'||shape==='salvage'||shape==='lancet'||(shape==='corner'&&f.panes>=4)){
        const count=shape==='grid'?clamp(Math.round(h/0.54),2,4):2
        for(let i=1;i<count;i++) {
          const y=lerp(lo,hi,shape==='salvage'||shape==='lancet'?0.69:i/count)
          jamb([left,y],[right,y],0.036,0.069)
        }
      }
    })
  }
}

// The front wall is a timber frame. Fit the salvaged sashes between its
// actual posts and door, leaving the glass entirely below the roof line.
function glazedGable(c:Carpenter,door:Entrance){
  const {edge,left,right}=door
  const P=pointOnWall(c.r,edge),run=edge.len
  const ivory:Surface=[.56,0,.70],ash:Surface=[.32,0,.73]
  const rail=(a:number,b:number,y:number,w:number,s=trim)=>c.beam(P(a,y,.067),P(b,y,.067),w,.104,c.tint(s),edge.out,.006)
  c.stream('salvaged greenhouse')
  c.stage='Structure'
  rail(-.04,run+.04,door.h,.128)
  for(const [l,r,paint] of [[.06,left-.055,false],[right+.055,run-.06,true]] as const){
    const sill=paint?.455:.306,stile=paint?wood:ash
    const split=lerp(l,r,paint?.59:.39)
    c.stage='Cladding'
    for(let i=0;i<6;i++){
      const a=lerp(l,r,i/6),b=lerp(l,r,(i+1)/6),low=-.064+c.hand(.061),d=.071+c.hand(.021)
      c.slab([P(a,low,d),P(b-.009,low+c.hand(.032),d),P(b-.009,sill,d),P(a,sill,d)],
        scale(edge.out,.105),c.tint(wood,.35),.006)
    }
    c.stage='Windows'
    rail(l-.051,r+.05,sill,.11)
    c.casing(paint,()=>{
      for(const x of [l,split,r]){
        c.beam(P(x,sill,.082),P(x,door.h,.082),x===split?.112:.073,.094,c.tint(stile),edge.out,.008)
      }
      for(const [a,b] of [[l,split],[split,r]]){
        const top=door.h-.042,wide=b-a>.82
        c.pane([P(a,sill,.035),P(b,sill,.035),P(b,top,.035),P(a,top,.035)],edge.out)
        c.muntins(()=>{
          if(wide){
            const x=(a+b)*.5
            c.beam(P(x,sill,.056),P(x,top,.056),.036,.055,stile)
          }
          for(const t of wide?[.328,.665]:[.56,.792])rail(a,b,lerp(sill,top,t),.039,stile)
        })
      }
    })
  }

  // Worn white strips face the old door, preserving the original knob.
  for(const x of [left+.085,right-.085])
    c.beam(P(x,.065,.03),P(x,door.h-.089,.03),.079,.06,c.tint(ivory))
  for(const h of [.124,door.h*.32,door.h-.17])rail(left+.05,right-.05,h,.086,ivory)
  c.muntins(()=>{
    for(const t of [1/3,2/3])rail(left+.07,right-.07,lerp(door.h*.32,door.h-.17,t),.045,ivory)
  })

  // A six-light top-hung vent lets the day's heat escape. Keep the
  // triangular side lights and the small pane above the hinge fixed.
  // Cut each jamb against the same elevation of the unequal rafters.
  // This keeps the six-light sash level when the ridge moves off centre.
  const cuts=divisions(c.r,edge)
  if(cuts.length!==3)return
  const ridge=cuts[1],y=door.h+.05
  const peak=wallTop(c.r,edge,ridge)-.085,head=peak-.604
  if(head<=y+.06)return
  const jamb=(x:number)=>lerp(ridge,x,(peak-head)/(peak-wallTop(c.r,edge,x)+.085))
  const a=jamb(0),b=jamb(run)
  const pane=(...points:P[])=>c.pane(points,edge.out)
  const joint=a*.604,h=wallTop(c.r,edge,joint)-.088,foot=joint-.131
  pane(P(.04,y),P(foot,y),P(joint,h))
  pane(P(foot,y),P(a,y),P(a,head),P(joint,h))
  c.beam(P(foot,y,.044),P(joint,h+.052,.044),.074,.089,trim,edge.out,.008)
  pane(P(b,head),P(b,y),P(run-.04,y))
  pane(P(a,head),P(b,head),P(ridge,peak))
  for(const x of [a,b])c.beam(P(x,y,.043),P(x,head+.05,.043),.097,.146,wood)
  rail(a,b,head,.076)
  const angle=.47
  const vent=(u:number,t:number)=>{
    const d=(head-y)*t
    return P(lerp(a+.044,b-.044,u),head-d*Math.cos(angle),.11+d*Math.sin(angle))
  }
  pane(vent(0,1),vent(1,1),vent(1,0),vent(0,0))
  for(const u of [0,1]){
    c.beam(vent(u,0),vent(u,1),.066,.062,ivory)
    c.beam(P(lerp(a,b,u),y+.15,.08),vent(u,.91),.033,.042,iron)
  }
  for(const t of [0,1])c.beam(vent(0,t),vent(1,t),.068,.074,c.tint(ivory))
  c.muntins(()=>{
    for(const u of [1/3,2/3])c.beam(vent(u,0),vent(u,1),.041,.044,ivory)
    c.beam(vent(0,.5),vent(1,.5),.043,.046,ivory)
  })
}

export function openings(c:Carpenter,all:Edge[],e:Edge,d:Entrance) {
  const r=c.r,holes:Hole[]=[]
  const hasDoor=d.active&&d.edge.i===e.i
  if(hasDoor) {
    const cut=hole(rect(d.left,d.right,d.y-0.02,d.h))
    holes.push(cut)
    outer(c,e,cut,d)
    // The sash belongs to the wall even when the enclosing room takes on
    // another design's seed and ID during a morph.
    if(r.cladding==='frame'&&r.window==='greenhouse')glazedGable(c,d)
  }
  if(r.cladding==='frame'||r.cladding==='open') return holes
  const joints=c.passages.filter(p=>p.edge===e.i)
  for(const {left,right,high,peer} of joints) {
    holes.push(hole(rect(left,right,-0.08,high)))
    c.stage='Structure'
    const P=pointOnWall(r,e)
    c.out.solid.mark('uprights',()=>{
      for(const s of [left,right])c.beam(P(s,0),P(s,high),0.095,0.132,wood,e.out)
    })
    c.beam(P(left-0.061,high),P(right+0.061,high),0.118,0.139,c.accent,e.out)
    if(peer)c.slab([P(left,0.032),P(right,0.032),lift(peer[1],0.032),lift(peer[0],0.032)],[0,0.082,0],silver)
  }
  const byEdge=planned.get(c)
  for(const panel of byEdge?.get(e.i)??[])panel.draw(holes)
  // Stop the end grain of the perpendicular partition behind the shared post.
  for(const {sash:s} of byEdge?.get((e.i+all.length-1)%all.length)??[])
    if(s.clearR)holes.push(hole(rect(-.06,.12,s.bottom,s.top)))
  for(const {sash:s} of byEdge?.get((e.i+1)%all.length)??[])
    if(s.clearL)holes.push(hole(rect(e.len-.12,e.len+.06,s.bottom,s.top)))
  return holes
}

type Planned={sash:Sash;draw:(holes:Hole[])=>void}
const planned=new WeakMap<Carpenter,Map<number,Planned[]>>()
const draped=new WeakSet<Sash>()

// Resolve both ends together before cutting siding or emitting either jamb.
// The queue belongs to this evaluation; it never changes the editor recipe.
export function planWindows(rooms:{c:Carpenter;door:Entrance}[]){
  const panels:Sash[]=[]
  for(const {c,door} of rooms){
    const all=edges(c.frame.path),byEdge=new Map<number,Planned[]>(),rand=c.rand
    planned.set(c,byEdge)
    for(const e of all){
      const queue:Planned[]=[]
      withFacade(c,e,()=>{
        if(c.r.cladding!=='open'&&c.r.cladding!=='frame')requestWindows(c,all,e,door,queue)
      })
      byEdge.set(e.i,queue)
      for(const {sash} of queue)panels.push(sash)
    }
    c.rand=rand
  }
  snapWindows(panels)
  // One nailed cloth at most per badly damaged room. Pick from the actual
  // surviving openings, so a narrow sliver at a joint never gets a sheet.
  for(const {c} of rooms){
    if(!c.timelapse&&c.r.loss<.54&&c.r.gaps<.4)continue
    let best:Sash|undefined,score=0
    for(const s of panels){
      if(s.c!==c||s.right-s.left<.47||s.top-s.bottom<.44||['triangle','circle','diamond'].includes(s.kind))continue
      const rank=random(c.seed,'tarp/'+s.edge.i+'/'+s.slot)()+(s.edge.side==='front'?.53:0)
      if(rank>score){best=s;score=rank}
    }
    if(best)draped.add(best)
  }
}
export function sharedPostCuts(c:Carpenter,e:Edge){
  const cuts:[number,number][]=[]
  const prev=(e.i+c.frame.path.length-1)%c.frame.path.length
  const wall=planned.get(c)
  for(const i of [prev,e.i])for(const {sash:s} of wall?.get(i)??[]){
    if(i===prev?s.clearR:s.clearL)cuts.push([s.bottom-.02,s.top+.02])
  }
  return cuts.sort((a,b)=>a[0]-b[0])
}
function requestWindows(c:Carpenter,all:Edge[],e:Edge,d:Entrance,queue:Planned[]){
  const r=c.r,f=facade(r,e),a=0.137,b=e.len-0.137
  const hasDoor=d.active&&d.edge.i===e.i
  const primary=closestEdge(all,e.side).i===e.i
  const many=all.length>8
  const breaks=divisions(r,e)
  const shortGable=r.wall<1.6 && breaks.length===3 && ['gable','cross','saltbox'].includes(r.roof)
  const blank=(r.plan==='bay' && !primary && ['circle','diamond'].includes(f.window)) || (many && !primary && f.window!=='ribbon' && e.i%5!==2) ||
    (all.length===8 && e.i%2===1 && f.window==='lancet')
  if(!blank && !shortGable && r.wall>0.55 && f.window!=='none') {
    for(let i=0;i<r.floors;i++){
      const slot='storey/'+i
      c.stream('sash'+e.i+(i===0?'':'/'+slot))
      const entry=i*r.wall===d.y && hasDoor && (i+f.sill)*r.wall<d.h+0.12
      let left=a,right=b
      if(entry){
        if(d.center<e.len/2)left=d.right+0.215
        else right=d.left-0.215
      }
      if(right-left<0.36) continue
      const high=(i+1)*r.wall-0.132, base=i*r.wall
      const ribbon=f.window==='ribbon'
      const lo=base+Math.min(r.wall*(ribbon?Math.max(f.sill,0.58):f.sill),r.wall-0.42)
      const hi=Math.min(high,lo+r.wall*(ribbon?Math.min(f.height,0.33):f.height))
      const corner=f.window==='corner'&&!many
      const isLeft=(e.side==='right'||e.side==='left')
      const run=(right-left)*f.width
      let w=f.window==='lancet'?Math.min(run,0.69):run
      if(entry) w=Math.min(right-left,w*1.18)
      const x=(left+right)/2+(right-left-w)*f.offset/2
      if(corner && !(entry && (isLeft?left!==a:right!==b))) {
        windowUnit(c,e,queue,f,slot,isLeft?0:e.len-w,isLeft?w:e.len,lo,hi,isLeft,!isLeft)
      } else if(f.window==='lancet' && right-left>2.83) {
        const count=clamp(Math.round((right-left)/1.4),2,5)
        for(let j=0;j<count;j++){
          const s=lerp(left,right,(j+0.5)/count)
          windowUnit(c,e,queue,f,slot+'/'+j,s-w/2,s+w/2,lo,hi)
        }
      } else if(f.window==='salvage'&&w>1.25) {
        const split=x-w*(0.082+c.hand(0.1))
        const swap=c.rand()<0.51,h=hi-lo
        const original=c.accent
        c.accent=c.rand()<0.69?silver:wood
        const leftSill=lo+h*(0.075+c.rand()*0.193),rightHead=hi-h*(0.035+c.rand()*0.121)
        windowUnit(c,e,queue,{...f,window:swap?'grid':'pane',panes:2},slot+'/left',x-w/2,split-0.057,leftSill,hi)
        c.accent=original
        windowUnit(c,e,queue,{...f,swing:0,window:swap?'pane':'salvage',panes:Math.min(3,f.panes)},slot+'/right',split+0.066,x+w/2,lo,rightHead)
      } else windowUnit(c,e,queue,f,slot,x-w/2,x+w/2,Math.max(base+0.11,lo),hi)
    }
  }
  // Extra lights occupy actual gable space above the ceiling. In an A-frame
  // they are the primary glazing. A lateral offset follows an off-centre ridge.
  if(breaks.length===3 && ['gable','cross','saltbox'].includes(r.roof) && r.rise>1.12 && f.window!=='none'
    && (shortGable || ['circle','diamond','triangle','grid','salvage'].includes(f.window))) {
    const low=Math.max(wallHeight(r)+0.17,hasDoor?d.h+0.18:0)
    const high=wallTop(r,e,breaks[1])-0.29
    const frac=clamp((high-low)/r.rise)
    const x=breaks[1]
    if(high-low>0.4) {
      const circular=f.window==='circle'||f.window==='diamond'
      const fraction=circular?0.43:0.94
      const half=Math.min(x,e.len-x)*frac*fraction
      const middle=circular?low+(high-low)*0.55:high
      windowUnit(c,e,queue,{...f,window:circular?f.window:'triangle'},'gable',x-half,x+half,low,middle)
    }
  }
}
