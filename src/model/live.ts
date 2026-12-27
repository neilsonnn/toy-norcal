import {library} from './library'
import {lerp} from './math'
import type {Design,Region} from './recipe'

// One site, five construction rules. Every sample is an ordinary, editable
// input to generate(). There are no cached meshes or blended vertex buffers.
export const examples=[
  [6,'Lean-to'],[7,'Greenhouse'],[8,'A-frame'],[38,'Dome'],[35,'Octagon'],
] as const
export const controls=[
  ['span','Width',2,6],['depth','Depth',2,6],['wall','Wall height',0.3,3.5],
  ['rise','Roof rise',0.2,4.5],['eave','Eaves',0.08,1],['y','Floor lift',0.25,1.8],
] as const
export type Pins=Partial<Record<typeof controls[number][0],number>>
const types=examples.map(([n])=>library[n-1])
export const site=types[3]
export function liveDesign(position:number,pins:Pins={}){
  const n=types.length,x=(position%n+n)%n,i=Math.floor(x),j=(i+1)%n,t=x-i
  const index=t<0.5?i:j
  const a=types[i].parts[0],b=types[j].parts[0],source=types[index]
  const r:Region={...source.parts[0],turn:0,pitch:0,roll:0}
  for(const key of ['span','depth','wall','rise','eave','y','skew','taper','flare','fall','ridge','width','height','sill'] as const)
    r[key]=lerp(a[key],b[key],t)
  const design:Design={...source,lot:site.lot,parts:[{...r,...pins}]}
  return {design,index}
}
