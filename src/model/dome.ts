import {domeGrid,domeCourses} from './envelope'
import { type Carpenter, iron, steel, wood } from './joinery'
import { topology } from './geodesic'
import { wallHeight } from './layout'
import { add, avg, cross, dot, lift, mix, next, norm, normal, scale, sub, unit, up, type P } from './math'
import { rafter, roofSurface, settle } from './roofSurface'

/** Four alternating rings. Projected eyebrow triangles replace individual
 * shoulder panels, complete with solid cheeks and their own stepped bargeboards.
 * The proportions follow the Borghi–Stone exterior and its interior frame. */
export function dome(c:Carpenter,base:P[]) {
  const r=c.r,h=wallHeight(r),rise=r.rise
  const n=base.length
  const {center,belt,shoulder,cap,peak}=domeCourses(r,base)
  const front=Math.min(n,Math.max(0,r.skylights))
  const glazed=(i:number)=> (i+Math.floor(front/2)+n)%n<front
  const origin=lift(center,rise*0.21)
  function panel(path:P[],clear=false){
    const out=unit(sub(avg(path),origin))
    const [a,b,p]=path
    if(!clear)roofSurface(c,path,unit(sub(b,a)),0,true,out)
    else if(!c.broken(avg(path))){
      const axis=normal(path)
      const outward=scale(axis,dot(axis,out)<0?-1:1)
      c.pane(path.map(v=>settle(c,add(v,outward,0.032))),outward)
    }
    rafter(c,a,b,0.109,0.159,out)
    rafter(c,b,p,0.088,0.121,out)
    rafter(c,p,a,0.083,0.106,out)
  }
  function hood(a:P,b:P,p:P){
    const mid=mix(a,b,0.5)
    const out=unit([mid[0]-center[0],0,mid[2]])
    const lip=Math.min(r.span,r.depth)*0.065+r.eave*0.79
    const apex=add(lift(mid,p[1]-mid[1]+0.147),out,lip)
    const left=add(a,out,0.084),right=add(b,out,0.084)
    if(!c.broken(mid))c.pane([left,right,apex].map(q=>settle(c,q)),out)
    for(const [side,end] of [[a,left],[b,right]]){
      const cheek=[end,apex,p,side].map(q=>settle(c,q))
      c.slab(cheek,[0,0.096,0],c.tint(wood))
      const x=settle(c,add(end,out,0.062)),y=settle(c,add(apex,out,0.062))
      c.out.solid.mark('rafters',()=>c.beam(x,y,0.185,0.232,c.accent,out,0.022))
      c.beam(add(x,out,0.124),add(y,out,0.124),0.091,0.037,wood,out)
      c.beam(lift(x,0.138),lift(y,0.138),0.096,0.31,c.accent,out)
    }
    rafter(c,left,right,0.118,0.21,out)
  }
  if(r.shell!=='crowned') {
    lattice(c,h,peak)
  } else for(let i=0;i<n;i++){
    const j=(i+1)%n,k=(i+n-1)%n
    c.stream('dome'+i)
    const win=glazed(i)
    const low=win && glazed(j) && r.window!=='lancet'
    panel([base[i],base[j],belt[i]],low && r.window!=='circle')
    panel([belt[k],belt[i],base[i]],(win && i===0) || (win && r.window!=='triangle'))
    if(win && r.cover!=='rafters') hood(belt[k],belt[i],shoulder[i])
    else panel([belt[k],belt[i],shoulder[i]])
    panel([shoulder[i],shoulder[j],belt[i]])
    panel([shoulder[i],shoulder[j],cap[i]])
    panel([cap[k],cap[i],shoulder[i]])
    const a=lift(cap[i],0.116),b=lift(cap[j],0.116)
    const brim=(q:P)=>add(q,unit([q[0],0,q[2]]),0.113)
    if(r.cover!=='rafters'&&!c.broken(a)) c.slab([brim(a),brim(b),peak].map(q=>settle(c,q)),[0,0.087,0],c.tint(wood))
    c.out.solid.mark('rafters',()=>{
      c.beam(settle(c,a),settle(c,b),0.126,0.171,wood)
      c.beam(settle(c,a),settle(c,peak),0.058,0.063,iron)
    })
  }
  if(r.stove){
    const top=settle(c,peak)
    if(!c.space.chimney(c.frame,top,.87))return
    c.vent=top
    c.out.solid.mark('flues',()=>{
      c.tube(lift(top,-0.166),lift(top,0.235),0.34,steel,12,0.164)
      c.tube(lift(top,0.21),lift(top,0.668),0.129,steel,10)
      c.tube(lift(top,0.63),lift(top,0.748),0.18,iron,10)
      c.tube(lift(top,0.78),lift(top,0.858),0.222,steel,10,0.087)
    })
    c.out.smoke.push(c.world(lift(top,0.87)))
  }
}
function lattice(c:Carpenter,wall:number,peak:P) {
  const r=c.r,{points,faces}=topology(r.shell)
  const grid=domeGrid(r,peak)
  const patterns=faces.map((indices,index)=>{
    const poly=indices.map(i=>grid[i])
    const [x,y,z]=avg(indices.map(i=>points[i]))
    const facing=unit([x,y*0.36,z])
    const score=Math.abs(Math.atan2(x,z))+0.97*Math.abs(y-0.55)
    return {index,indices,poly,score,facing}
  })
  const lights=new Set(patterns.slice().sort((a,b)=>a.score-b.score).slice(0,r.skylights).map(f=>f.index))
  const extant=new Set<number>()
  const w=r.shell==='4V'?0.084:0.115
  for(const {index,indices,poly,facing} of patterns) {
    c.stream('facet'+index)
    const n=normal(poly),out=dot(n,facing)<0?scale(n,-1):n
    const horizontal=cross(up,out)
    const edge=norm(horizontal)>0.001?unit(horizontal):unit(sub(poly[1],poly[0]))
    if(r.cover!=='rafters'&&lights.has(index)) {
      if(!c.broken(avg(poly))) {
        const raised=Math.min(0.23,r.eave*0.63)
        const ply=poly.map(v=>settle(c,add(v,out,0.022+raised)))
        c.pane(ply,out)
        if(raised) {
          c.rim(ply,poly.map(v=>settle(c,v)),wood)
          ply.forEach((p,i)=>c.beam(p,next(ply,i),0.084,0.079,c.accent,out))
        }
      }
    } else if(r.cover!=='rafters') roofSurface(c,poly,edge,0,true,out)
    for(let j=0;j<3;j++) {
      const a=indices[j],b=next(indices,j)
      const key=Math.min(a,b)*grid.length+Math.max(a,b)
      if(extant.has(key))continue
      extant.add(key)
      rafter(c,grid[a],grid[b],w,w*1.58,out)
    }
  }
}
