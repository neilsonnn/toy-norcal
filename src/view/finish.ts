import {BufferAttribute,type BufferGeometry} from 'three/webgpu'
import type {Batch} from '../model/joinery'

// Scale only the color loss from weathering, independent of physical decay.
export const decayDarkening=.75

// Fresh redwood darkens quickly, then more slowly toward its old finish.
export function woodWear(age:number){
  return (age+.52*(1-age)*(1-Math.exp(-20*age)))**.82
}

// Bare timber is the default. Only canvas and glowing coals need overrides.
export function setFinish(geometry:BufferGeometry,batch:Batch){
  const finish=new Float32Array(geometry.getAttribute('position').count)
  writeFinish(finish,batch)
  geometry.setAttribute('_finish',new BufferAttribute(finish,1))
}
export function writeFinish(finish:Float32Array,batch:Batch){
  let start=0
  batch.ends.forEach((end,i)=>{
    if(batch.embers.has(i))finish.fill(5,start,end)
    else if(batch.tarps.has(i)||batch.roofTarps.has(i))finish.fill(1,start,end)
    start=end
  })
}
