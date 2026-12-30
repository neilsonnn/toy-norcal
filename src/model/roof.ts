import {runoff,slopes,pavilion} from './envelope'
import { type Carpenter, iron, steel, wood } from './joinery'
import { crown, wallHeight } from './layout'
import { axisOf, roofAt } from './profile'
import { add, at, axisX, lift, mix, next, norm, sub, unit, up, type P } from './math'
import { rafter, roofSurface, settle } from './roofSurface'
import { dome } from './dome'

function cap(c:Carpenter,base:P[],outside:P[]){
  const r=c.r, wall=wallHeight(r)
  const {fold,center,half,peak,ring}=pavilion(r,outside)
  const lights=Array.from({length:r.skylights},(_,i)=>Math.floor(ring.length*i/r.skylights))
  for(let i=0;i<ring.length;i++){
    const a=ring[i],b=next(ring,i)
    const p=peak(a),q=peak(b)
    const axis=unit(sub(b,a))
    c.stream('cap'+i)
    const bevel=fold?0.226:0.028
    const ta=mix(p,a,bevel),tb=mix(q,b,bevel)
    const roof=[a,b,tb,ta]
    if(fold){
      const out=unit([a[0]+b[0],0,a[2]+b[2]])
      const ha=add(mix(a,ta,0.205),out,-0.038),hb=add(mix(b,tb,0.205),out,-0.038)
      const start=at(ha,wall-0.031),end=at(hb,wall-0.031)
      if(r.window!=='none') c.pane([start,end,hb,ha].map(v=>settle(c,v)),out)
      if(!c.broken(ta)){
        c.pane([ta,tb,center].map(v=>settle(c,v)),up)
        rafter(c,ta,tb,0.074,0.085)
      }
    }
    roofSurface(c,roof,axis,fold?0:lights.filter(j=>j===i).length,ring.length>=8)
    rafter(c,lift(a,-0.026),lift(b,-0.026),0.14,0.172)
    rafter(c,a,p,0.13,0.14)
    if(half>0 && norm(sub(q,p))>0.01)rafter(c,p,q,0.142,0.185)
    if(!fold && !half && !c.broken(ta)) c.slab([ta,tb,center].map(v=>settle(c,lift(v,0.11))),[0,0.091,0],c.accent)
    if(base.length<=8&&r.eave>0.61){
      c.out.solid.mark('rafters',()=>c.beam(lift(base[i],-0.55),settle(c,lift(mix(a,p,0.045),-0.054)),0.101,0.103,wood,axis))
    }
  }
  if(fold) c.tube(settle(c,lift(center,-0.161)),settle(c,lift(center,0.133)),0.201,iron,8,0.09)
  return {ring,peak}
}
function pitched(c:Carpenter,path:P[]) {
  const r=c.r,{k,axis,profile,one,panels}=slopes(r,path)
  const ridge:P[][]=[]
  panels.forEach((points,i)=>{
    if(points.length<3)return
    const split=points.filter(p=>Math.abs(p[k]-profile.point)<0.0001)
    ridge.push(split)
    c.facet=points
    c.stream('slope'+i)
    const lights=one?r.skylights:i===0?Math.floor(r.skylights/2):Math.ceil(r.skylights/2)
    roofSurface(c,points,axis,lights)
    points.forEach((p,j)=>{
      const q=next(points,j)
      if(!one&&split.includes(q)&&split.includes(p))return
      rafter(c,lift(p,-0.021),lift(q,-0.021),0.128,0.171)
      if(!['rafters','patchwork','boards'].includes(r.cover) && r.loss<0.45) {
        const a=settle(c,lift(p,0.084)),b=settle(c,lift(q,0.084))
        c.beam(a,b,0.162,0.054,c.accent,up,0.009)
      }
    })
  })
  c.facet=undefined
  if(!one && ridge[0]?.length===2){
    const [a,b]=ridge[0]
    rafter(c,lift(a,0.07),lift(b,0.07),0.218,0.18)
    const to=settle(c,lift(a,0.185)),from=settle(c,lift(b,0.185))
    if(!c.broken(a))c.beam(to,from,0.238,0.072,c.accent,up,0.012)
    if(r.roof==='monitor') {
      const width=norm(sub(b,a))
      const shift=r.rise*0.44
      const u=mix(a,b,0.083),v=mix(a,b,0.917)
      const run=Math.max(1,Math.ceil(width/0.86))
      for(let i=0;i<run;i++){
        const p=mix(u,v,i/run),q=mix(u,v,(i+1)/run)
        const poly=[lift(p,-shift),lift(q,-shift),q,p].map(p=>settle(c,p))
        if(!c.broken(p)) c.pane(poly,axisX)
        const post=()=>c.beam(poly[0],poly[3],0.063,0.09,c.accent,axisX)
        if(i===0)c.out.solid.mark('rafters',post)
        else c.muntins(post)
        if(i===run-1)c.out.solid.mark('rafters',()=>c.beam(poly[1],poly[2],0.063,0.09,c.accent,axisX))
      }
      rafter(c,lift(a,-shift+0.061),lift(b,-shift+0.061),0.145,0.14)
    }
  }
}
function flueBase(c:Carpenter,moving:boolean,radial?:ReturnType<typeof cap>):P {
  const r=c.r
  if(moving&&radial){
    // Follow one rear facet as the peak shifts. Stay below the roof lantern.
    const {ring,peak}=radial
    const i=Math.floor(ring.length/2),a=ring[i],b=next(ring,i)
    return settle(c,mix(mix(peak(a),peak(b),.5),mix(a,b,.5),.56))
  }
  // Keep the flue near the end wall, clear of the roof-light strip.
  const seat=moving&&r.movingFlue
  const p:P=seat?[r.span*seat[0],0,r.depth*seat[1]]:r.skylights>0
    ? axisOf(r)===0?[-r.span*0.119,0,-r.depth*0.391]:[-r.span*0.392,0,-r.depth*0.109]
    : [-r.span*0.21,0,-r.depth*0.17]
  return settle(c,at(p,radial?wallHeight(r)+r.rise*0.61:roofAt(r,p)))
}
export function placeFlue(c:Carpenter,base:P){
  if(!c.space.chimney(c.frame,base,1.24))return
  c.vent=base
  const high=lift(base,1.086)
  const lower=at(base,Math.max(0.08,base[1]-0.68))
  c.out.solid.mark('flues',()=>{
    c.tube(lower,high,0.083,steel,10)
    c.tube(lift(base,-0.11),lift(base,0.33),0.218,iron,8,0.124)
    c.tube(lift(high,-0.11),high,0.143,iron,10)
    c.tube(lift(high,0.022),lift(high,0.155),0.186,steel,10,0.081)
  })
  c.out.smoke.push(c.world(lift(high,0.08)))
}
export function raiseRoof(c:Carpenter,moving=false) {
  const r=c.r
  if(r.roof==='none') return
  c.stage='Roof'
  const top=crown(r),rim=runoff(top,r.eave)
  if(r.roof==='dome') dome(c,top)
  else {
    const radial=['hip','pyramid','folded'].includes(r.roof)?cap(c,top,rim):undefined
    if(!radial)pitched(c,rim)
    if(r.stove)placeFlue(c,flueBase(c,moving,radial))
  }
}
