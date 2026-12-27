import {Matrix4, Vector3, type Camera} from 'three'
import {crown} from '../model/layout'
import {pitched} from '../model/profile'
import {domeCourses,slopes,pavilion} from '../model/envelope'
import type {P} from '../model/math'
import type {Building} from '../model/generate'

export const layers=['Off','Rooms','Windows','Props','Access'] as const
export type Layer=typeof layers[number]
export const ink=['#4f77fb','#fb6741','#0cad91','#be59d9','#d69515','#117da5']
/** Draw from the actual solver points after each camera update. Keeping
 * this in a separate canvas leaves glTF, PNG and glass captures clean. */
export function drawVolumes(el:HTMLCanvasElement,camera:Camera,b:Building,layer:Layer){
  const g=el.getContext('2d')!
  const w=el.clientWidth,h=el.clientHeight,d=devicePixelRatio
  if(el.width!==Math.round(w*d)||el.height!==Math.round(h*d)){el.width=Math.round(w*d);el.height=Math.round(h*d)}
  g.setTransform(d,0,0,d,0,0)
  g.clearRect(0,0,w,h)
  if(layer==='Off')return
  const matrix=new Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
  const q=new Vector3()
  const project=(p:P):[number,number]=>{
    q.fromArray(p).applyMatrix4(matrix)
    return [(1+q.x)*w/2,(1-q.y)*h/2]
  }
  g.lineJoin='round';g.lineCap='round'
  function line(path:P[],width:number,alpha:number,loop=false,fill=0,dash=false){
    g.beginPath()
    path.forEach((p,i)=>i?g.lineTo(...project(p)):g.moveTo(...project(p)))
    if(loop)g.closePath()
    if(fill){g.globalAlpha=fill;g.fill()}
    g.setLineDash(dash?[3,4]:[]);g.globalAlpha=alpha;g.lineWidth=width;g.stroke()
  }
  const top=Math.abs(camera.matrixWorld.elements[9])>.99
  b.layout.active.forEach((f,i)=>{
    const color=ink[i%ink.length]
    g.strokeStyle=g.fillStyle=color
    const r=f.region
    if(layer!=='Rooms'){
      for(const v of b.space.volumes){
        if(v.id!==r.id||!(layer==='Access'?v.kind==='door'||v.kind==='passage':layer==='Props'?v.kind==='prop':v.kind==='window'))continue
        const half=v.points.length/2
        const ring=(k:number)=>v.kind==='prop'&&v.key!=='chimney'?[0,1,3,2].map(j=>v.points[k+j]):v.points.slice(k,k+half)
        const a=ring(0),outer=ring(half)
        line(a,1.1,.66,true)
        for(let j=0;j<a.length;j++)line([a[j],outer[j]],1,.55)
        line(outer,1.85,1,true,.18)
      }
      return
    }
    if(!top){
      const rim=crown(r),draw=(p:P[])=>line(p.map(f.toWorld),1.2,.88,true)
      const facets=pitched(r)||r.roof==='flat'?slopes(r,rim).panels:[]
      const corners=facets.flat()
      if(facets.length)facets.forEach(draw)
      else draw(rim)
      for(const [j,p] of rim.entries()) {
        const end=corners.find(v=>Math.abs(v[0]-p[0])+Math.abs(v[2]-p[2])<1e-5)??p
        line([f.base[j],f.toWorld(end)],1.2,.78,false,0,true)
      }
      if(r.roof==='dome'){
        const {belt,cap,shoulder,peak}=domeCourses(r,rim)
        for(let j=0;j<rim.length;j+=Math.ceil(rim.length/5)){
          const p=rim[j],profile=r.shell==='crowned'?[p,belt[j],shoulder[j],cap[j],peak]:[p,peak]
          line(profile.map(f.toWorld),1.1,.75)
        }
      }else if(!facets.length&&r.roof!=='none'){
        const {peak}=pavilion(r,rim)
        for(const p of rim)line([f.toWorld(p),f.toWorld(peak(p))],1.1,.76)
      }
    }
    line(f.base,2.1,1,true,top?.21:.105)
    for(const p of f.base){
      g.beginPath();g.arc(...project(p),2.5,0,Math.PI*2)
      g.fillStyle='#fff';g.fill();g.lineWidth=1.5;g.stroke()
    }
  })
}
