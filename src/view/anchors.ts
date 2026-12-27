import type {OrthographicCamera} from 'three'
import type {Handle} from '../model/direct'
import {edges,type Layout} from '../model/layout'
import {features} from './handles'

export function anchors(layout:Layout,camera:OrthographicCamera,w:number,h:number,selected?:Handle){
  const list=features(layout,camera,w,h,false)
  const rooms=layout.active.map(f=>{
    const id=f.region.id
    const faces=list.filter(p=>p.id===id)
    const points=faces.flatMap(p=>p.path)
    const left=Math.min(...points.map(p=>p[0])),right=Math.max(...points.map(p=>p[0]))
    const top=Math.min(...points.map(p=>p[1])),bottom=Math.max(...points.map(p=>p[1]))
    const walls=edges(f.path).map(e=>e.side)
    const match=selected?.id===id?faces.filter(p=>p.kind===selected.kind&&
      (p.index===selected.index||p.kind==='floor'&&p.index===-1)).flatMap(p=>p.path):[]
    const x=match.length?match.reduce((t,p)=>t+p[0],0)/match.length:(left+right)/2
    const y=match.length?match.reduce((t,p)=>t+p[1],0)/match.length:top+.19*(bottom-top)
    return {id,walls,left,right,top,bottom,x,y}
  })
  return {rooms,w,h}
}
export type Anchors=ReturnType<typeof anchors>
