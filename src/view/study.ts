import type {OrthographicCamera} from 'three/webgpu'
import {clamp} from '../model/math'

// Keep the old 9:16 composition as a framing guide inside the full page.
// Each row used to show 10.4 world units from top to bottom.
const rowUnits=10.4
export function studyFrame(width:number,height:number){
  const rowHeight=Math.min(height,width*16/9)/3
  return {rowHeight,zoom:rowHeight/rowUnits}
}

// OrbitControls drives the centered AO camera. Shift the other projections
// in screen pixels so zoom enlarges the houses around fixed row centers.
export function studyCameras(center:OrthographicCamera){
  const color=center.clone(),volumes=center.clone()
  function sync(roof:number,trees:boolean){
    const w=center.right-center.left,h=center.top-center.bottom
    const {rowHeight}=studyFrame(w,h)
    const gap=rowHeight*(trees?1:clamp((roof+1.55)/rowUnits,.61,1))
    place(color,w,h,gap)
    place(volumes,w,h,-gap)
  }
  function place(view:OrthographicCamera,w:number,h:number,y:number){
    view.position.copy(center.position)
    view.quaternion.copy(center.quaternion)
    view.left=center.left
    view.right=center.right
    view.top=center.top
    view.bottom=center.bottom
    view.zoom=center.zoom
    view.setViewOffset(w,h,0,y,w,h)
    view.updateMatrixWorld()
  }
  return {color,volumes,sync}
}
