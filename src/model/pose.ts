import { edges, shaped, type Frame, editablePath, resolve, validPath, type Layout } from './layout'
import { number, update } from './compose'
import { add, bounds, clamp, rad, scale, sub, type P, type UV } from './math'
import { limits, type Design } from './recipe'

/** Offsets are in the socket's parent frame. Invert just the two projected
 * columns, so a move in plan doesn't unseat a wing from a sloping floor. */
export function localDelta(layout:Layout,id:string,dx:number,dz:number) {
  const parent=layout.frames.get(id)!.region.parent
  if(!parent)return {x:dx,z:dz}
  return inFrame(layout.frames.get(parent)!.matrix.elements,dx,dz)
}
function inFrame(e:number[],dx:number,dz:number){
  const determinant=e[0]*e[10]-e[2]*e[8]
  if(Math.abs(determinant)<0.025) {
    return {x:dx*e[0]+dz*e[2],z:dx*e[8]+dz*e[10]}
  }
  return {x:(dx*e[10]-dz*e[8])/determinant,z:(dz*e[0]-dx*e[2])/determinant}
}
const snap=(x:number,step:number)=>number(Math.round(x/step)*step)
export function translatePlan(d:Design,layout:Layout,id:string,dx:number,dz:number,coarse=false) {
  const part=layout.frames.get(id)!.region
  const delta=localDelta(layout,id,dx,dz)
  const shift=(v:number)=>snap(clamp(v,-20,20),coarse?0.25:0.01)
  return update(d,id,{x:shift(part.x+delta.x),z:shift(part.z+delta.z)})
}
export function bearing(layout:Layout,id:string,x:number,z:number) {
  const v=localDelta(layout,id,x,z)
  return Math.atan2(v.x,v.z)/rad
}
export function rotatePlan(d:Design,layout:Layout,id:string,angle:number,coarse=false) {
  const original=layout.frames.get(id)!
  const turn=snap(original.region.turn+angle,coarse?15:1)
  const next=update(d,id,{turn:((turn+540)%360+360)%360-180})
  // The socket moves with the projected width of the rotating wing. Cancel
  // that small translation to keep the center of the handle under the cursor.
  if(!original.region.parent)return next
  const after=resolve(next)
  const [x,,z]=original.toWorld([0,0,0])
  const [u,,v]=after.frames.get(id)!.toWorld([0,0,0])
  return translatePlan(next,after,id,x-u,z-v)
}
/** Each corner offset is a fraction of the original span and depth.
 * A gentle stop at the convexity limit keeps the roof and wall cuts valid. */
export function bendPlan(d:Design,layout:Layout,id:string,index:number,dx:number,dz:number,coarse=false) {
  const f=layout.frames.get(id)!,r=f.region
  if(!shaped(r)||!f.path[index])return d
  const a=f.path[index]
  const delta=inFrame(f.matrix.elements,dx,dz)
  const u=coarse?snap(a[0]+delta.x,0.25)-a[0]:delta.x
  const v=coarse?snap(a[2]+delta.z,0.25)-a[2]:delta.z
  return bendPoints(d,f,[{index,u,v}])
}

/** Translate both jambs along the face normal. Store the stretch in the
 * dimensions so corner offsets only need to describe the remaining skew. */
export function pushWall(d:Design,f:Frame,index:number,push:number):Design {
  const r=f.region,e=edges(f.path)[index]
  if(!shaped(r)||!e||!Number.isFinite(push)||!push)return d
  const before=bounds(f.path),end=(index+1)%f.path.length
  // Live channels use exact equality to tell a still-moving value from a pin.
  const adjust=(v:number,delta:number)=>Math.abs(delta)<1e-6?v:number(v+delta,7)
  function solve(amount:number){
    const path=f.path.slice()
    path[index]=add(e.a,e.out,amount)
    path[end]=add(e.b,e.out,amount)
    if(!validPath(path))return
    const box=bounds(path)
    // Use changes in the bounds: skew and taper can make the measured
    // footprint wider than the nominal span even before dragging.
    const growth=sub(box.size,before.size)
    let shift=sub(box.center,before.center)
    // On a raked four-wall plan the sideways part of the pull is shear.
    // Keep the other pair of walls at their nominal spacing.
    if(r.plan==='rectangle'){
      growth[0]=index%2?Math.abs(e.out[0])*amount:0
      growth[2]=index%2?0:Math.abs(e.out[2])*amount
      shift=scale(e.out,amount/2)
    }
    const span=adjust(r.span,growth[0]),depth=adjust(r.depth,growth[2])
    if(span<limits.span[0]||span>limits.span[1]||depth<limits.depth[0]||depth>limits.depth[1])return
    const room={...r,span,depth}
    let base=editablePath(room)
    const encode=()=>path.map(([x,,z],i):UV=>[
      number((x-shift[0]-(room.plan==='custom'?0:base[i][0]))/span,7),
      number((z-shift[2]-(room.plan==='custom'?0:base[i][2]))/depth,7),
    ])
    room.corners=encode()
    if(room.plan!=='custom'&&room.corners.some(([x,z])=>Math.max(Math.abs(x),Math.abs(z))>.4)){
      // A highly edited outline may no longer fit the named template.
      if(path.length>10)return
      room.plan='custom'
      room.skew=room.taper=0
      shift=box.center
      room.corners=encode()
    }
    if(room.plan==='custom'){
      if(room.corners.some(([x,z])=>Math.max(Math.abs(x),Math.abs(z))>1.5))return
      base=editablePath(room)
      if(!validPath(base))return
    }else{
      if(!validPath(base.map(([x,,z],i):P=>[x+room.corners[i][0]*span,0,z+room.corners[i][1]*depth])))return
      if(room.corners.every(([x,z])=>!x&&!z))room.corners=[]
    }
    // A dock also moves as the wing's projected width changes. Measure
    // that shift before solving for the new origin in the parent frame.
    const next=resolve(update(d,r.id,room))
    const [x,,z]=f.toWorld(shift),[u,,v]=next.frames.get(r.id)!.toWorld([0,0,0])
    const delta=localDelta(next,r.id,x-u,z-v)
    room.x=adjust(r.x,delta.x)
    room.z=adjust(r.z,delta.z)
    if(room.x<limits.x[0]||room.x>limits.x[1]||room.z<limits.z[0]||room.z>limits.z[1])return
    return update(d,r.id,room)
  }
  const full=solve(push)
  if(full)return full
  let lo=0,hi=push,closest=d
  for(let j=0;j<28&&Math.abs(hi-lo)>1e-6;j++){
    const k=(lo+hi)/2,fit=solve(k)
    if(fit){lo=k;closest=fit}
    else hi=k
  }
  return closest
}

// Solve all the dragged points together. Stopping each end of a moving
// wall independently would rotate it when one end hits a constraint.
export function bendPoints(d:Design,f:Frame,edits:{index:number;u:number;v:number}[]) {
  const r=f.region, custom=r.plan==='custom',limit=custom?1.5:.4
  if(!shaped(r))return d
  const base=editablePath(r)
  const corners=f.path.map((_,i):[number,number]=>r.corners[i]??[0,0])
  const trial=f.path.slice()
  let lo=0,hi=1
  const solve=(t:number)=>{
    for(const {index:i,u,v} of edits){
      const [x,,z]=f.path[i],a=custom?0:base[i][0],b=custom?0:base[i][2]
      const X=number((x+u*t-a)/r.span,4),Z=number((z+v*t-b)/r.depth,4)
      if(Math.max(Math.abs(X),Math.abs(Z))>limit)return false
      corners[i]=[X,Z]
      trial[i]=[a+X*r.span,0,b+Z*r.depth]
    }
    return validPath(trial)
  }
  if(solve(1))lo=1
  else for(let j=0;j<14;j++){
    const k=(hi+lo)/2
    if(solve(k))lo=k
    else hi=k
  }
  if(!lo||!solve(lo))return d
  return pinFloor(update(d,r.id,{corners}),f)
}

export function pinFloor(shifted:Design,f:Frame) {
  const {parent,id}=f.region
  if(!parent)return shifted
  const next=resolve(shifted)
  const [x,,z]=f.toWorld([0,0,0]),[nx,,nz]=next.frames.get(id)!.toWorld([0,0,0])
  if(Math.hypot(x-nx,z-nz)<1e-6)return shifted
  return translatePlan(shifted,next,id,x-nx,z-nz)
}
/** Once a wall is split, store its actual outline in units of width/depth.
 * Resizing the room preserves every angle. New kinks protrude just enough
 * for two walls and their roof cuts to distinguish them in plan. */
export function reshape(d:Design,layout:Layout,id:string,index:number,remove=false) {
  const f=layout.frames.get(id)!,r=f.region
  const path=f.path.slice()
  if(!shaped(r)||!path[index]||path.length>10)return d
  if(remove){
    if(path.length<=3)return d
    path.splice(index,1)
    if(!validPath(path))return d
  }else{
    if(path.length>=10)return d
    const e=edges(path)[index]
    const bulge=Math.min(Math.min(r.span,r.depth)*0.164,e.len*0.18,0.52)
    path.splice(index+1,0,e.mid)
    for(let k=0;k<10;k++){
      path[index+1]=add(e.mid,e.out,bulge*0.69**k)
      if(validPath(path))break
    }
    if(!validPath(path))return d
  }
  const corners=path.map(([x,,z]):[number,number]=>[x/r.span,z/r.depth])
  if(corners.some(([x,z])=>Math.max(Math.abs(x),Math.abs(z))>1.5))return d
  return pinFloor(update(d,id,{corners,plan:'custom',skew:0,taper:0}),f)
}
