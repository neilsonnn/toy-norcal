import {avg,clamp,random,type P} from './math'
import type {Frame} from './layout'

type Shift={drop:number;x:number;z:number}
type Shape={corners:Shift[];center:Shift}

// Allow for the 122 mm plank and its uneven cut.
export const floorClearance=.14

// The weak side of the footing is stable across replays. Each corner
// gives way a few times, with different amounts of load between slips.
export function cornerLoads(frame:Frame,seed:number,limit:number,ground:(x:number,z:number)=>number){
  const {path,base,region}=frame,mid=avg(base),rng=random(seed,'supports/'+region.id)
  const weak=Math.floor(rng()*path.length)
  const bearing=(p:P)=>Math.atan2(p[2]-mid[2],p[0]-mid[0])
  const axis=bearing(base[weak])
  return base.map((p,i)=>{
    const angle=bearing(p),soft=.5+.5*Math.cos(angle-axis)
    const drop=limit*(i===weak?1:.07+.76*soft*(.64+.36*rng()))
    const lean=Math.min(.068,.031*region.wall*region.floors)*(.24+.76*soft)
    const shift=angle+(rng()-.5)*1.6+(rng()<.32?Math.PI:0)
    const height=p[1]-ground(p[0],p[2])
    return {drop,height,x:lean*Math.cos(shift),z:lean*Math.sin(shift),
      steps:4+Math.floor(4*rng()),phase:i===weak?.91:rng()*.83,rate:.8+.54*rng()}
  })
}

// A room fails from its weakest bearing towards the far edge. Use the
// same four bands for corner motion, pieces of floor and timbers above.
export function fallDirection(frame:Frame,loads:ReturnType<typeof cornerLoads>){
  const weak=loads.reduce((best,l,i)=>l.drop>loads[best].drop?i:best,0)
  const [x,,z]=frame.base[weak],[cx,,cz]=avg(frame.base)
  const len=Math.max(.001,Math.hypot(x-cx,z-cz))
  const dx=(x-cx)/len,dz=(z-cz)/len
  const span=Math.max(.001,...frame.base.map(([u,,v])=>(x-u)*dx+(z-v)*dz))
  return {x,z,dx,dz,span}
}
type Fall=ReturnType<typeof fallDirection>
export function fallBand(f:Fall,x:number,z:number){
  return Math.floor(3.999*clamp(((f.x-x)*f.dx+(f.z-z)*f.dz)/f.span))
}
export function settlementAt(loads:ReturnType<typeof cornerLoads>,settle:number,failure:number,step=0,
  fall?:Fall&{extent:number;bands:number[]}):Shape{
  const center={drop:0,x:0,z:0}
  const corners=loads.map(({drop,height,x,z,steps,phase,rate},i)=>{
    const slip=Math.floor(phase+steps*Math.pow(settle,rate))/steps
    // The lower ends disappear into the soil. A much smaller additional
    // lean at the eave keeps the walls standing even on the soft side.
    drop*=.42+.58*failure
    x*=1+.42*failure
    z*=1+.42*failure
    drop*=slip;x*=slip;z*=slip
    if(fall&&step&&fall.bands[i]<fall.extent){
      // Tilt the still-connected edge before it splits away. On steep
      // sites the downhill corner has farther to drop than its neighbours.
      const turn=clamp((step-fall.bands[i])/3)
      drop+=turn*clamp(height-.16,.26,1.12)
      const lean=turn*turn*Math.min(.84,fall.span*.22)
      x+=fall.dx*lean
      z+=fall.dz*lean
    }
    // Stop each bearing separately, before interpolating the shared
    // supports for the floor, walls and roof. Steep lots still settle downhill.
    drop=Math.min(drop,Math.max(0,height-floorClearance))
    center.drop+=drop/loads.length
    center.x+=x/loads.length
    center.z+=z/loads.length
    return {drop,x,z}
  })
  return {corners,center}
}

// Interpolate in a fan from the centroid to the actual wall edges. Reverse
// authored wall flare so every point up one stud uses the same supports.
// Beyond the eaves hold the edge weights rather than extrapolating the tilt.
export function supportField(frame:Frame){
  const {path,region:r}=frame,[cx,,cz]=avg(path)
  const sectors=path.map(([x,,z],i)=>{
    const [u,,v]=path[(i+1)%path.length]
    const det=(x-cx)*(v-cz)-(z-cz)*(u-cx)
    return {ax:(v-cz)/det,az:(cx-u)/det,bx:(cz-z)/det,bz:(x-cx)/det}
  })
  return (u:number,h:number,v:number)=>{
    const height=clamp(h/(r.wall*r.floors)),scale=1+r.flare*height
    const x=u/scale-cx,z=v/scale-cz
    for(let i=0;i<sectors.length;i++){
      const s=sectors[i],a=x*s.ax+z*s.az,b=x*s.bx+z*s.bz
      if(a>=-1e-7&&b>=-1e-7){
        const n=Math.max(1,a+b)
        return {i,a:a/n,b:b/n,height}
      }
    }
    return {i:0,a:0,b:0,height}
  }
}

// Instanced stones, props and the authored ruin use the same support
// weights as the timber mesh. Ground-level objects never inherit the lean.
export function displaced(frame:Frame,field:ReturnType<typeof supportField>,room:Shape,p:P,foot=false):P{
  const [x,y,z]=frame.toLocal(p)
  const {i,a,b,height}=field(x,foot?0:y,z),c=1-a-b
  const left=room.corners[i],right=room.corners[(i+1)%room.corners.length],mid=room.center
  return [
    p[0]+height*(a*left.x+b*right.x+c*mid.x),
    p[1]-(a*left.drop+b*right.drop+c*mid.drop),
    p[2]+height*(a*left.z+b*right.z+c*mid.z)
  ]
}
