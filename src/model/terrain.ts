import {Quaternion,Vector3} from 'three'
import {rad,tau,type P} from './math'
import type {Layout} from './layout'

export type TerrainSettings={terrain:boolean,speed:number,intensity:number}

// Swing from one side of the site to the other over 2.5 house lifetimes.
// Keep the phase continuous when the playback or grade speed changes.
export function rollingGrade(){
  let phase=0,previous=0
  return (time:number,{terrain,speed,intensity}:TerrainSettings)=>{
    if(terrain)phase+=(time-previous)*tau/5*speed
    previous=time
    const gain=terrain?Math.tan(intensity*rad):0
    const bearing=(36+18*Math.sin(.41*phase))*rad
    const slope=gain*Math.sin(phase),depth=.19*gain*Math.sin(phase*.69)
    const x=Math.cos(bearing),z=Math.sin(bearing)
    // Two different periods keep the whole site's lift out of sync with its tilt.
    const height=terrain&&intensity>0?Math.min(1,intensity/28)*(.105*Math.sin(.78*phase)+.055*Math.sin(1.93*phase)):0
    return {dx:slope*x+depth*z,dz:-slope*z+depth*x,height}
  }
}

// On a plane, the highest ground relative to a floor is at a corner.
// Include the outside porch supports so the stair landing stays clear too.
export function groundLevel(layout:Layout,landings:readonly P[]=[]){
  const seats=layout.active.flatMap(f=>f.base).concat(landings).map(([x,y,z])=>{
    const clearance=y-layout.ground(x,z)
    return {x,z,slack:Math.max(0,clearance-.34),limit:Math.max(0,clearance-.18)}
  })
  return (dx:number,dz:number,height=0)=>{
    // Allow the grade to rise and fall even on a steep slope. Preserve at
    // least 18 cm under the floor, or the original gap for lower seats.
    let y=height
    for(const {x,z,slack,limit} of seats)y=Math.min(y,Math.min(slack+height,limit)-x*dx-z*dz)
    return y
  }
}

// The house takes a quarter of the changing grade, capped at 30°. The forest
// stays in world space, while stairs and posts are built in house space.
export function terrainPose(layout:Layout,landings:readonly P[]=[]){
  const level=groundLevel(layout,landings)
  const [gx,,gz]=layout.gradient
  const up=new Vector3(0,1,0),normal=new Vector3()
  const rotation=new Quaternion(),inverse=new Quaternion()
  return (dx:number,dz:number,height:number)=>{
    const follow=Math.min(.25,Math.tan(30*rad)/Math.max(1e-6,Math.hypot(dx,dz)))
    rotation.setFromUnitVectors(up,normal.set(-dx*follow,1,-dz*follow).normalize())
    // Let the base yield downhill with the lean, by at most about 10 cm.
    const shiftX=.2*normal.x,shiftZ=.2*normal.z
    const swell=.1*(Math.max(0,height)/.16)**2
    const originY=swell-(gx+dx)*shiftX-(gz+dz)*shiftZ

    // Rotate the plane equation into the house's frame. Its vertical
    // coefficient converts local clearances back to world heights.
    normal.set(-gx-dx,1,-gz-dz).applyQuaternion(inverse.copy(rotation).invert())
    const localX=-normal.x/normal.y-gx,localZ=-normal.z/normal.y-gz
    const localY=level(localX,localZ,(height-originY)/normal.y)
    // Measure uphill pressure before rotation so leaning into the hill
    // doesn't cancel its upward push. Lift both planes to preserve contact.
    const push=.2*Math.tanh(Math.max(0,-level(dx,dz)))
    const worldY=originY+localY*normal.y+push
    return {rotation,shiftX,shiftZ,lift:swell+push,localX,localZ,localY,worldY}
  }
}
