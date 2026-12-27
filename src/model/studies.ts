import {independent} from './independent'
import {clamp,lerp} from './math'
import {channels,originalRooms,threeRooms} from './rooms'
import type {Design,Region} from './recipe'
import {coopStudy} from './studyCoop'
import {roundStudy} from './studyRound'
import {domeStudy} from './studyDome'

type Three<T>=readonly [T,T,T]
type Source={names:Three<string>;poses:Three<Design>}
function study(slot:number,slug:string,label:string,{poses,names}:Source){
  // Resolve the construction sockets once, at the authored stops. Between
  // them every part follows its own straight line in site coordinates.
  const frames=poses.map(independent)
  return {slot,slug,label,names,frames}
}
export const studies=[
  study(-1,'coop','Coop',coopStudy),
  study(-2,'round','Round',roundStudy),
  study(-3,'dome','Geodesic',domeStudy)
]
export type Study=typeof studies[number]
export const studyFor=(slot:number)=>studies.find(s=>s.slot===slot)
export const hill=independent(originalRooms)

export function progress(phase:number){
  const t=((phase%2)+2)%2
  return t<=1?t:2-t
}

function interpolate(a:Region,b:Region,t:number){
  if(t===0)return a
  if(t===1)return b
  const p={...a}
  for(const k of channels)if(a[k]!==b[k])p[k]=lerp(a[k],b[k],t)
  return p
}

export function silhouette(study:Study,t:number):Design{
  const x=clamp(t)*2,i=x<1?0:1
  const a=study.frames[i],b=study.frames[i+1]
  if(x===i)return a
  if(x===2)return b
  return {...a,parts:a.parts.map((p,j)=>interpolate(p,b.parts[j],x-i))}
}

export function liveDesign(slot:number,base:Design,t:number):Design{
  const s=studyFor(slot)
  const first=s?.frames[0]??hill
  const sample=s?silhouette(s,t):independent(threeRooms(t).design)
  if(base===first)return sample
  const parts=base.parts.map(p=>{
    const initial=first.parts.find(q=>q.id===p.id)
    const pose=sample.parts.find(q=>q.id===p.id)
    if(!initial||!pose)return p
    const next={...p}
    for(const key of channels)if(p[key]===initial[key])next[key]=pose[key]
    return next
  })
  const lot=!s&&base.lot.grade===first.lot.grade?{...base.lot,grade:sample.lot.grade}:base.lot
  return {...base,lot,parts}
}
