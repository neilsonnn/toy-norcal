import {Vector3,type OrthographicCamera} from 'three'
import type {Handle} from '../model/direct'
import {slopes,runoff,domeCourses,domeGrid,pavilion} from '../model/envelope'
import {topology} from '../model/geodesic'
import {crown,edges,type Layout} from '../model/layout'
import {at,clamp,lift,mix,next,type P} from '../model/math'
import {divisions,pitched,roofAt} from '../model/profile'
import {ink} from './volumes'

type Feature=Handle & {path:P[];color:string}

// The control cage is the resolved room, independent of individual planks,
// glass, vegetation and trim. Project it in CSS pixels for constant hit radii.
export function features(layout:Layout,camera:OrthographicCamera,w:number,h:number,wire:boolean,only?:string){
  const list:Feature[]=[],v=new Vector3()
  function screen(p:P):P{
    v.fromArray(p).applyMatrix4(camera.matrixWorldInverse)
    const depth=v.z
    v.applyMatrix4(camera.projectionMatrix)
    return [(1+v.x)*w/2,(1-v.y)*h/2,depth]
  }
  layout.active.forEach((f,n)=>{
    const r=f.region,id=r.id
    if(only&&id!==only)return
    const color=ink[n%ink.length]
    const project=(p:P)=>screen(f.toWorld(p))
    const add=(kind:Handle['kind'],index:number,...path:P[])=>list.push({kind,index,path,color,id})
    const rim=crown(r),sloped=pitched(r)||r.roof==='flat'
    const top=rim.map(p=>sloped?at(p,roofAt(r,p)):p)
    const outline=wire?rim:runoff(rim,r.eave)
    const base=f.base.map(screen),upper=top.map(project)
    let outer=upper
    const roof=(path:P[])=>{if(path.length>=3)add('roof',0,...path.map(project))}
    if(sloped){
      const skin=(p:P)=>wire?p:lift(p,.105)
      const {panels,k,profile,one}=slopes(r,outline)
      panels.forEach(poly=>roof(poly.map(skin)))
      if(!one)panels.forEach((poly,i)=>{
        const line=poly.filter(p=>Math.abs(p[k]-profile.point)<1e-5)
        if(line.length===2)add('ridge',i,...line.map(p=>project(skin(p))))
      })
      if(!wire)outer=outline.map(p=>project(skin(at(p,roofAt(r,p)))))
    }else if(r.roof==='dome'){
      const {peak,belt,shoulder,cap}=domeCourses(r,rim)
      if(r.shell==='crowned'){
        let last=rim
        for(const ring of [belt,shoulder,cap]){
          last.forEach((p,i)=>roof([p,next(last,i),next(ring,i),ring[i]]))
          last=ring
        }
        cap.forEach((p,i)=>roof([p,next(cap,i),peak]))
      }else{
        const grid=domeGrid(r,peak)
        topology(r.shell).faces.forEach(face=>roof(face.map(i=>grid[i])))
      }
    }else if(r.roof!=='none'){
      const {ring,peak}=pavilion(r,outline)
      ring.forEach((p,i)=>roof([p,next(ring,i),peak(next(ring,i)),peak(p)]))
      if(!wire)outer=ring.map(project)
    }
    // A closed house hides the floor plane, but its exposed rim and joists
    // are still easy to grab. Use the same action on the top of an open deck.
    const under=f.path.map(p=>project(lift(p,-.33)))
    add('floor',-1,...base)
    for(const e of edges(f.path)){
      const i=e.i
      const wallTop=[next(upper,i)]
      const split=divisions(r,e)
      if(split.length===3){
        const p=mix(rim[i],next(rim,i),split[1]/e.len)
        wallTop.push(project(at(p,roofAt(r,p))))
      }
      if((r.other[e.side]?.cladding??r.cladding)!=='open')add('wall',i,base[i],next(base,i),...wallTop,upper[i])
      add('floor',i,base[i],next(base,i),next(under,i),under[i])
      add('foot',i,base[i])
      add('post',i,base[i],upper[i])
      add('floor',i,base[i],next(base,i))
      add('corner',i,outer[i])
      add('eave',i,outer[i],next(outer,i))
    }
  })
  return list
}

// Barycentric depth stops handles from picking through a nearer room.
function depthAt(path:P[],x:number,y:number){
  const [u,v,z]=path[0]
  for(let i=1;i<path.length-1;i++){
    const b=path[i],c=path[i+1]
    const bx=b[0]-u,by=b[1]-v,cx=c[0]-u,cy=c[1]-v
    const det=bx*cy-by*cx
    if(Math.abs(det)<1e-6)continue
    const s=((x-u)*cy-(y-v)*cx)/det,t=((y-v)*bx-(x-u)*by)/det
    if(s>=0&&t>=0&&s+t<=1)return z+(b[2]-z)*s+(c[2]-z)*t
  }
  return -Infinity
}

export function nearest(list:Feature[],x:number,y:number,radius:number){
  let face:Feature|undefined,depth=-Infinity
  const near:{item:Feature;depth:number;distance:number}[]=[]
  for(const item of list){
    const p=item.path
    if(p.length>2){
      const z=depthAt(p,x,y)
      if(z>depth){depth=z;face=item}
      continue
    }
    const [a,b=a]=p,dx=b[0]-a[0],dy=b[1]-a[1]
    const t=clamp(((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy||1))
    const distance=Math.hypot(x-a[0]-t*dx,y-a[1]-t*dy)
    if(distance<(p.length===1?radius:radius*.68))
      near.push({item,depth:a[2]+t*(b[2]-a[2]),distance})
  }
  const front=near.reduce((z,a)=>Math.max(z,a.depth),depth)
  return near.filter(a=>front-a.depth<.32)
    .sort((a,b)=>a.item.path.length-b.item.path.length||a.distance-b.distance)[0]?.item??face
}

export function paintHandle(ctx:CanvasRenderingContext2D,list:Feature[],target:Handle){
  ctx.save()
  ctx.lineJoin=ctx.lineCap='round'
  ctx.setLineDash([])
  for(const {id,kind,index,color,path} of list){
    // Every floor pick moves the same room. Outline its complete footprint
    // even when the pointer caught just a joist or one exposed edge.
    if(id!==target.id)continue
    if((target.kind==='base'?'floor':target.kind)!==kind)continue
    if((target.kind==='floor'?-1:target.index)!==index)continue
    ctx.beginPath()
    path.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y))
    if(path.length===1)ctx.arc(path[0][0],path[0][1],5,0,Math.PI*2)
    if(path.length>2)ctx.closePath()
    ctx.globalAlpha=path.length>2?.12:1
    ctx.fillStyle=color
    ctx.fill()
    ctx.globalAlpha=.95
    ctx.strokeStyle=path.length===1?'white':color
    ctx.lineWidth=path.length===2?3.5:kind==='floor'?2.4:1.8
    ctx.stroke()
  }
  ctx.restore()
}
