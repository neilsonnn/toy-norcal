import type {gridCamera} from './engine'

// Store a world-space crop so it survives a panel resize and can be loaded
// in a separate high-resolution recorder with the same portrait aspect.
export function frameCover({camera,controls}:ReturnType<typeof gridCamera>,signal:AbortSignal,recenter:()=>void){
  controls.enablePan=true
  controls.zoomToCursor=true
  const key='norcal:hero:frame:v2'
  let frame=new URLSearchParams(location.hash.slice(1)).get('frame')
  // Bring the previous live crop onto the new pivot once. Explicit links
  // with their own framing and all subsequent manual pans stay exact.
  let reanchor=false
  try{
    const saved=localStorage.getItem(key)
    const previous=saved?null:localStorage.getItem('norcal:hero:frame')
    frame??=saved??previous
    reanchor=!!previous&&frame===previous
  }catch{}
  const values=frame?.split(',').map(Number)
  if(values?.length===7&&values.every(Number.isFinite)&&values[6]>0){
    camera.position.fromArray(values)
    controls.target.fromArray(values,3)
    camera.zoom=Math.min(controls.maxZoom,Math.max(controls.minZoom,(camera.right-camera.left)/values[6]))
    camera.updateProjectionMatrix()
    if(reanchor)recenter()
    else controls.update()
  }
  let timer=0
  function save(){
    clearTimeout(timer)
    const width=(camera.right-camera.left)/camera.zoom
    const crop=[...camera.position.toArray(),...controls.target.toArray(),width]
      .map(n=>+n.toFixed(6)).join(',')
    if(location.hash!=='#frame='+crop)history.replaceState(history.state,'','#frame='+crop)
    try{localStorage.setItem(key,crop)}catch{}
  }
  function changed(){
    clearTimeout(timer)
    timer=window.setTimeout(save,120)
  }
  controls.addEventListener('change',changed)
  window.addEventListener('pagehide',save,{signal})
  signal.addEventListener('abort',()=>{
    clearTimeout(timer)
    controls.removeEventListener('change',changed)
  },{once:true})
  if(values)changed()
}
