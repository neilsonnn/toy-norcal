import {BufferAttribute,type BufferGeometry} from 'three/webgpu'
import type {Batch} from '../model/joinery'
import {hash} from '../model/math'

// Scale only the color loss from weathering, independent of physical decay.
export const decayDarkening=.75

// Unpainted boards, including later repairs, default to wood. Choose a
// single trim paint per room so the sill, jambs and header stay together.
export function setFinish(geometry:BufferGeometry,batch:Batch,seed:number){
  const finish=new Float32Array(geometry.getAttribute('position').count)
  let start=0,range=0
  batch.ends.forEach((end,i)=>{
    while(start>=batch.ranges[range].start+batch.ranges[range].count)range++
    if(batch.embers.has(i))finish.fill(5,start,end)
    else if(batch.tarps.has(i)||batch.roofTarps.has(i))finish.fill(1,start,end)
    else if(batch.painted.has(i)){
      const paint=hash(seed,'paint tin/'+batch.ranges[range].id)%5
      finish.fill(paint<2?2:paint<4?3:4,start,end)
    }
    start=end
  })
  geometry.setAttribute('_finish',new BufferAttribute(finish,1))
}
