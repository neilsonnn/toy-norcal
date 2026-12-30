import { Carpenter, shadowWood, wood, type Surface } from './joinery'
import { edges, wallHeight, type Edge } from './layout'
import { openings, sharedPostCuts, withFacade, pointOnWall, type Entrance, type Hole } from './openings'
import { axisOf, crest, divisions, wallTop } from './profile'
import { stockCuts } from './stock'
import { add, avg, clamp, clip, lerp, mix, random, scale, subtract, unit, type UV } from './math'

function board(c:Carpenter,e:Edge,holes:Hole[],path:UV[],vertical:boolean,layer:number,lap:boolean,stock?:Surface) {
  if(path.length<3) return
  const P=pointOnWall(c.r,e)
  let x=Infinity,y=Infinity,a=-Infinity,b=-Infinity
  for(const [s,h] of path){x=Math.min(s,x);a=Math.max(s,a);y=Math.min(h,y);b=Math.max(h,b)}
  if(a-x<0.009||b-y<0.008) return
  let pieces=[path]
  for (const h of holes) {
    if(a<=h.min||x>=h.max||b<=h.bottom||y>=h.top) continue
    pieces=pieces.flatMap(piece=>subtract(piece,h.path))
  }
  const k=c.jitter(0.026),m=c.jitter(0.035)
  const surface=stock??c.tint(c.r.cladding==='batten'&&layer%4===1?c.accent:wood,0.32)
  const cutSeed=c.rand()*0x100000000
  for(const piece of pieces){
    if(piece.length<3) continue
    c.rand=random(cutSeed)
    const points=piece.map(([s,h])=>{
      const t=(h-y)/(b-y)
      return P(s,h,0.036+k+(lap?0.062*(1-t):0)+m*((s-x)/(a-x)-0.5))
    })
    const center=avg(points)
    if(c.broken(center))continue
    if(c.r.loss>0.23 && c.rand()<c.r.loss*0.19) {
      const drift=c.rand()*0.25
      for(const p of points) {
        const factor=clamp((p[1]-y)/(b-y))
        p[1]-=drift*factor
        p[0]+=drift*(1-factor)*e.out[0]
        p[2]+=drift*(1-factor)*e.out[2]
      }
    }
    if(c.out.solid.repairSites)c.repairSite(cutSeed+'/'+pieces.indexOf(piece),points,e.out)
    c.slab(points,scale(e.out,0.094),surface,(b-y>0.17&&a-x>0.18&&vertical)?0.009:0)
    if(vertical && c.r.cladding==='batten' && piece.length===4 && b-y>0.32 && a-x>0.19) {
      const start=points[1],end=points[2]
      c.beam(add(start,e.out,0.024),add(end,e.out,0.024),0.049,0.061,c.accent,e.out)
    }
  }
}

/** Cut weatherboards in the local length/height plane. This also trims each
 * course to the exact two sides of a ridge and any window revealed by it. */
function clad(c:Carpenter,e:Edge,holes:Hole[]) {
  const r=c.r,div=divisions(r,e),height=wallHeight(r)
  const vertical=r.cladding==='staves'||r.cladding==='batten'
  const shake=r.cladding==='shakes'
  const strip=r.plan==='round'&&r.cladding==='staves'
  const breaks=div.slice(0,-1).map((x,i)=>{
    const right=div[i+1],top=(x+right)/2
    const high=mix(e.a,e.b,top/e.len)[axisOf(r)]*(1+r.flare)<crest(r).point
    const a=wallTop(r,e,x,high),b=wallTop(r,e,right,high)
    return {x,right,a,b,h:(s:number)=>lerp(a,b,(s-x)/(right-x))}
  })
  const h=Math.max(...breaks.flatMap(s=>[s.a,s.b]))+0.03
  const stream=(key:string)=>c.stream('clad'+e.i+':'+key)
  const trim=(poly:UV[],row:number,upper:number,stock?:Surface,hand=false)=>{
    // Splitting a plank at the ridge or an aperture must not advance the
    // stream used for the next plank, or recolour the second half.
    const source=c.rand, seed=source()*0x100000000
    for(const segment of breaks) {
      let result=poly
      if(breaks.length>1) {
        result=clip(result,([s])=>s-segment.x)
        result=clip(result,([s])=>segment.right-s)
      }
      if(upper>Math.min(segment.a,segment.b)-0.06)result=clip(result,([x,y])=>segment.h(x)+0.021-y)
      c.rand=random(seed)
      board(c,e,holes,result,vertical||hand,row,(!vertical&&!hand)||strip,stock)
    }
    c.rand=source
  }
  if(r.cladding==='salvaged') {
    // Start from an arbitrary bundle of boards. The joint lines are shared so
    // the wall stays closed even with pronounced variations in the timber.
    const low=-0.063
    const tilt=c.hand(0.149)
    const top=h+0.08
    const P=pointOnWall(r,e)
    const cut=(a:number,b:number)=>a+c.hand(b)
    const end=c.rand()
    const patched=end<0.65
    const heightAt=(s:number)=>patched?Math.min(0.72,height*0.55)+tilt*(s/e.len-0.5):low
    const cuts=stockCuts(e.len,0.333,()=>c.hand(0.32))
    const n=cuts.length-1
    const joints:UV[]=cuts.map((x,i)=>{
      if(i===0)return [-0.043,-0.017]
      if(i===n)return [e.len+0.034,e.len+0.031]
      stream('lean'+i)
      return [x,Math.min(e.len-0.015,x+cut(tilt*0.71,0.037))]
    })
    const boardAt=(i:number,h:number)=>lerp(joints[i][0],joints[i][1],h/top)
    for(let i=0;i<n;i++) {
      stream('salvage'+i)
      const x=joints[i][0],u=joints[i+1][0]
      const a=heightAt(x)+c.hand(patched?0.023:0.099)
      const b=heightAt(u)+c.hand(patched?0.021:0.091)
      const tone=c.rand()
      const stock=c.tint(tone<0.09?shadowWood:tone>0.87?c.accent:wood,0.36)
      const joint=i%4===2&&c.rand()<0.84?cut(1.69,0.35):top
      const seam=joint<top-0.04?joint:top
      trim([[boardAt(i,a),a],[boardAt(i+1,b)-0.009,b],[boardAt(i+1,seam)-0.006,seam],[boardAt(i,seam),seam+0.023]],i,seam+0.023,stock,true)
      if(seam<top)trim([[boardAt(i,seam),seam],[boardAt(i+1,seam),seam],[joints[i+1][1],top],[joints[i][1],top]],i,top,c.tint(c.accent),true)
      stream('batten'+i)
      if(i>0&&c.rand()<0.23&&r.loss<0.31) {
        const bottom=Math.max(a,0),high=Math.min(top-0.1,wallTop(r,e,x)-0.054)
        if(high>bottom+0.37&&!holes.some(v=>x>v.min-0.08&&x<v.max+0.08))
          c.beam(P(boardAt(i,bottom),bottom,0.093),P(boardAt(i,high),high,0.105),0.064,0.069,c.tint(c.accent),e.out,0.011)
      }
    }
    if(patched) {
      // A second lot of siding under the sills, laid on the bias or horizontally.
      stream('patch')
      const slope=end<0.34?c.hand(0.118):(c.rand()<0.5?-1:1)*cut(0.74,0.21)
      const upper=0.85+Math.max(0,-slope*e.len)
      const step=0.184+c.rand()*0.143
      const old=c.rand()<0.44?shadowWood:wood
      for(let i=Math.floor(-Math.max(0,slope*e.len)/step);i*step-0.17<upper;i++){
        stream('patch'+i)
        const start=-0.17+i*step
        const slab:UV[]=[[-0.026,start],[e.len+0.035,start+slope*e.len],[e.len+0.036,start+step+slope*e.len+0.018],[-0.026,start+step+0.031]]
        const path=clip(clip(slab,p=>heightAt(p[0])+0.021-p[1]),p=>p[1]-low)
        if(path.length>=3)trim(path,1,0.9,c.tint(old,0.36))
      }
      stream('patch-rail')
      if(!holes.some(v=>v.bottom<0.8&&v.top>0.65)&&!c.broken(e.mid))c.beam(P(-0.064,heightAt(0),0.085),P(e.len+0.031,heightAt(e.len),0.087),0.097,0.124,wood,e.out,0.012)
    }
    return
  }
  if(vertical) {
    const pitch=strip?0.292:r.cladding==='batten'?0.47:0.339
    const rows=strip?stockCuts(h,0.98,()=>0):Array.from({length:r.floors+1},(_,i)=>i===r.floors?h:r.wall*i)
    for(let level=0;level<rows.length-1;level++){
      stream('staves'+level)
      const y0=rows[level]-0.041,y1=rows[level+1]
      const joints=stockCuts(e.len,pitch,()=>c.jitter(0.235))
      let from=-0.027
      for(let i=0;i<joints.length-1;i++){
        stream('stave'+level+'/'+i)
        const end=i===joints.length-2?e.len+0.023:joints[i+1]
        const bite=c.jitter(0.073)
        const path:UV[]=[[from,y0+bite],[end-0.009,y0+bite+c.jitter(0.043)],[end-0.009,y1+0.014],[from,y1+0.014]]
        trim(path,i,y1+0.014)
        from=end
      }
      if(strip) {
        const P=pointOnWall(r,e)
        const h=y0+0.084
        let x=-0.018
        // A hoop runs up to the jamb on either side, never through a light.
        for(const cut of [...holes.filter(v=>v.bottom<h&&v.top>h).sort((a,b)=>a.min-b.min),{min:e.len+0.023,max:e.len+0.023}]){
          if(cut.min-x>0.036)c.beam(P(x,h,0.108),P(cut.min,h,0.108),0.031,0.041,wood,e.out)
          x=Math.max(x,cut.max)
        }
      }
    }
    return
  }
  const rows=stockCuts(h,shake?0.332:0.311,()=>c.jitter(0.196))
  let low=-0.067
  for(let i=0;i<rows.length-1;i++){
    stream('course'+i)
    const top=rows[i+1]
    let x=-0.028-c.rand()*0.028
    const slope=c.jitter(0.053),overhang=0.021+c.rand()*0.039
    const joints=stockCuts(e.len,(shake?0.529:2.15)*(0.83+c.rand()*0.34),()=>c.jitter(0.29))
    for(let j=0;j<joints.length-1;j++){
      stream('course'+i+'/'+j)
      const end=j===joints.length-2?e.len+overhang:joints[j+1]
      const gap=shake?0.011:0.005
      const cut=low+c.jitter(shake?0.077:0.034)
      const ys=(s:number)=>cut+slope*(s/e.len-0.5)
      const path:UV[]=[[x,ys(x)],[end-gap,ys(end)+c.jitter(0.033)],[end-gap,top+0.014],[x,top+0.02]]
      trim(path,i,top+0.02)
      x=end
    }
    low=top-0.033
  }
}

function cornerPost(c:Carpenter,all:Edge[],e:Edge) {
  const r=c.r,P=pointOnWall(r,e),h=wallHeight(r)
  const pier=r.cladding==='frame'?0.158:0.111
  const wraps=r.cladding!=='frame'&&r.window==='corner'
  const above=wallTop(r,e,0)
  const bisector=unit(add(e.out,all[(e.i+all.length-1)%all.length].out))
  const margin=wraps?0.036:-0.039
  c.stage='Structure'
  const post=!c.broken(P(0,h/2),r.gaps*0.71)
  if(post){
    const color=wraps?c.accent:c.tint(wood)
    let start=-0.102
    for(const [lo,hi] of [...sharedPostCuts(c,e),[above+0.069,above+0.069]]){
      if(lo-start>.008)c.out.solid.mark('uprights',()=>c.beam(add(P(0,start),bisector,margin),add(P(0,lo),bisector,margin),
        wraps?0.059:pier,wraps?0.096:pier,color,bisector,0.013))
      start=Math.max(start,hi)
    }
  }
  return post
}
function frameWall(c:Carpenter,all:Edge[],e:Edge,holes:Hole[]) {
  const r=c.r,P=pointOnWall(r,e)
  const pier=r.cladding==='frame'?0.158:0.111
  const post=cornerPost(c,all,e)
  const div=divisions(r,e)
  for(let i=1;i<div.length;i++) {
    const x=div[i-1],b=div[i],high=mix(e.a,e.b,(x+b)/(2*e.len))[axisOf(r)]*(1+r.flare)<crest(r).point
    const start=P(x,wallTop(r,e,x,high)-0.048,-0.025),end=P(b,wallTop(r,e,b,high)-0.048,-0.025)
    if(!c.broken(mix(start,end,0.5),r.gaps*0.54))
      c.out.solid.mark('plates',()=>c.beam(start,end,0.129,0.153,wood,e.out,0.009))
  }
  for(let k=0;k<r.floors;k++){
    c.stream('rail'+e.i+'/'+k)
    const y=k*r.wall
    if(!c.broken(P(e.len*0.5,y),r.gaps*0.5))c.beam(P(-0.066,y-0.082),P(e.len+0.066,y-0.082),0.19,0.183,wood,e.out,0.012)
    if(r.cladding==='frame'&&r.wall>1.9&&e.len>1.82){
      const y1=Math.min(wallTop(r,e,0),wallTop(r,e,e.len),y+r.wall)
      for(const side of [0,e.len]) {
        if(r.gaps>0.2&&(side!==0||!post))continue
        const sign=side===0?1:-1
        c.out.solid.mark('braces',()=>c.beam(P(side,y1-0.79),P(side+sign*0.63,y1-0.051),0.084,0.116,wood,e.out))
      }
    }
    if(r.cladding!=='frame' && r.loss<0.165)continue
    const pitch=r.cladding==='frame'?r.spacing:1.22
    for(let j=1;j*pitch<e.len-0.14;j++){
      c.stream('stud'+e.i+'/'+k+'/'+j)
      const x=j*pitch
      const top=k===r.floors-1?wallTop(r,e,x):y+r.wall
      if(c.broken(P(x,y+0.5),r.gaps))continue
      const cuts=holes.filter(v=>v.min<x+0.064&&v.max>x-0.064&&v.bottom<top&&v.top>y).sort((a,b)=>a.bottom-b.bottom)
      let start=y
      for(const cut of [...cuts,{bottom:top,top}]) {
        if(cut.bottom-start>0.082)c.beam(P(x,start,-0.081),P(x,cut.bottom,-0.081),pier,0.13,wood,e.out,0.007)
        start=Math.max(start,cut.top)
      }
    }
  }
}
export function raiseWalls(c:Carpenter,d:Entrance) {
  const room=c.r,es=edges(c.frame.path)
  for(const e of es)withFacade(c,e,()=>{
    if(c.r.cladding==='open')return
    c.wall=e
    c.stream('sash'+e.i)
    const holes=openings(c,es,e,d)
    c.stream('frame'+e.i)
    frameWall(c,es,e,holes)
    if(c.r.cladding!=='frame'){
      c.stage='Cladding'
      c.stream('clad'+e.i)
      clad(c,e,holes)
    }
    // Normally the next wall supplies this post. Keep the free end of
    // the last closed wall supported where it meets an open side.
    const next=es[(e.i+1)%es.length]
    if((room.other[next.side]?.cladding??room.cladding)==='open'){
      c.stream('end post'+e.i)
      cornerPost(c,es,next)
    }
  })
  c.wall=undefined
}
