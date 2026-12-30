import type {OrthographicCamera} from 'three/webgpu'
import {clamp,rad} from '../model/math'
import type {Building} from '../model/generate'

export const studyOrbit=[28.092413,15.739205] as const

// Measure once in the opening orientation. Keep this crop steady during
// a drag, so turning the house doesn't cause a second zoom.
function houseBounds(b:Building){
  const az=studyOrbit[0]*rad,el=studyOrbit[1]*rad
  const ca=Math.cos(az),sa=Math.sin(az),ce=Math.cos(el),se=Math.sin(el)
  let left=Infinity,right=-Infinity,top=-Infinity,bottom=Infinity
  const project=(x:number,y:number,z:number)=>{
    const u=x*ca-z*sa,v=y*ce-(x*sa+z*ca)*se
    left=Math.min(left,u);right=Math.max(right,u)
    bottom=Math.min(bottom,v);top=Math.max(top,v)
  }
  const p=b.solid.position
  for(let i=0;i<p.length;i+=3)project(p[i],p[i+1],p[i+2])
  for(const {landing:[x,,z],out:[dx,,dz]} of b.solid.flights)
    project(x+dx,b.layout.ground(x+dx,z+dz),z+dz)
  if(b.smoke.length){
    const [x,y,z]=b.smoke[0]
    project(x,y+.93,z)
  }
  return {x:(left+right)/2,y:(top+bottom)/2-3*ce,width:right-left,height:top-bottom}
}

// Keep the old 9:16 composition as a framing guide inside the full page.
// Each row used to show 10.4 world units from top to bottom.
const rowUnits=10.4
export function studyFrame(width:number,height:number){
  const rowHeight=Math.min(height,width*16/9)/3
  return {rowHeight,zoom:rowHeight/rowUnits}
}

// OrbitControls drives the centered AO camera. Shift the other projections
// in screen pixels so zoom enlarges the houses around fixed row centers.
export function studyCameras(center:OrthographicCamera,paired=false){
  const color=center.clone(),volumes=center.clone()
  let box:ReturnType<typeof houseBounds>|undefined
  function frameHouse(b:Building){
    if(paired)box=houseBounds(b)
  }
  function sync(roof:number,trees:boolean){
    const w=center.right-center.left,h=center.top-center.bottom
    const {rowHeight,zoom}=studyFrame(w,h)
    if(box){
      const row=h/2
      const fit=trees?row/rowUnits:Math.min(w*.88/(box.width+.24),row*.865/(box.height+.14))
      const scale=fit*center.zoom/zoom
      const x=trees?0:box.x*scale,y=trees?0:-box.y*scale
      const offset=trees?row/2:Math.min(row/2,(box.height*fit+row*.10)/2)
      place(color,w,h,y+offset,x,scale)
      place(volumes,w,h,y-offset,x,scale)
      return
    }
    const gap=rowHeight*(trees?1:clamp((roof+1.55)/rowUnits,.61,1))
    place(color,w,h,gap)
    place(volumes,w,h,-gap)
  }
  function place(view:OrthographicCamera,w:number,h:number,y:number,x=0,scale=center.zoom){
    view.position.copy(center.position)
    view.quaternion.copy(center.quaternion)
    view.left=center.left
    view.right=center.right
    view.top=center.top
    view.bottom=center.bottom
    view.zoom=scale
    view.setViewOffset(w,h,x,y,w,h)
    view.updateMatrixWorld()
  }
  return {color,volumes,ao:paired?volumes:center,paired,trees:false,frameHouse,sync}
}
