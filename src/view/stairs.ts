import {BoxGeometry,BufferAttribute,DynamicDrawUsage,InstancedBufferAttribute,InstancedMesh,Matrix4,Vector3} from 'three/webgpu'
import type {Palette} from '../autoroad/palette'
import {propMaterial} from '../autoroad/surface'
import type {Building} from '../model/generate'
import {decayDarkening,woodWear} from './finish'
import {buildAt,type LifeState,type Plan} from '../model/lifetime'
import {clamp,random,type P} from '../model/math'
import {displaced,fallBand,supportField} from '../model/settlement'

const limit=72

// Find the first terrain crossing, including a ridge partway down a run.
export function stairContact(gap:(t:number)=>number){
  if(gap(0)<=0)return 0
  for(let t=.5;t<=limit;t+=.5){
    if(gap(t)>0)continue
    let lo=t-.5,hi=t
    for(let i=0;i<8;i++){
      const mid=(lo+hi)*.5
      if(gap(mid)>0)lo=mid
      else hi=mid
    }
    return (lo+hi)*.5
  }
  return limit
}

export function adaptiveStairs(b:Building,plan:Plan,palette:Palette){
  const flights=b.solid.flights.map(flight=>{
    const {id}=flight
    const room=plan.rooms.findIndex(r=>r.id===id),frame=b.layout.frames.get(id)!
    const field=supportField(frame),{rail,rough,deck}=frame.region
    const noise=random(plan.seed,'treads/'+id)
    const cuts=Array.from({length:limit},()=>({
      width:.052+(noise()-.5)*.109*rough,
      dip:(noise()-.5)*.024*rough,
      tone:.95+.33*noise(),lost:.66+.62*noise(),
    }))
    return {...flight,room,frame,field,rail,upper:deck==='balcony',cuts}
  })
  // One draw for the whole site, including the sloping rails and supports.
  const capacity=flights.reduce((n,{style})=>n+(style==='suspended'?6*limit+10:limit+2*Math.ceil(limit/5)+12),1)
  const geometry=new BoxGeometry()
  const vertices=geometry.attributes.position.count
  const surface=new Float32Array(vertices*3)
  for(let i=0;i<vertices;i++)surface.set([.165,0,.89],i*3)
  geometry.setAttribute('_surface',new BufferAttribute(surface,3))
  geometry.setAttribute('_finish',new BufferAttribute(new Float32Array(vertices),1))
  const tone=new InstancedBufferAttribute(new Float32Array(capacity),1).setUsage(DynamicDrawUsage)
  geometry.setAttribute('stoneTone',tone)
  const material=propMaterial(true,undefined,undefined,palette)
  const group=new InstancedMesh(geometry,material,capacity)
  group.name='Porch stairs'
  group.instanceMatrix.setUsage(DynamicDrawUsage)
  group.castShadow=group.receiveShadow=true
  group.frustumCulled=false
  group.count=0
  const matrix=new Matrix4(),x=new Vector3(),y=new Vector3(),z=new Vector3()
  function beam(a:P,b:P,h:number,w:number,value:number){
    x.set(b[0]-a[0],b[1]-a[1],b[2]-a[2])
    if(x.lengthSq()<1e-7)return
    z.set(-x.z,0,x.x)
    if(z.lengthSq()<1e-8)z.set(0,0,1)
    z.setLength(w)
    y.crossVectors(z,x).setLength(h)
    matrix.makeBasis(x,y,z).setPosition(a[0]+x.x*.5,a[1]+x.y*.5,a[2]+x.z*.5)
    tone.setX(group.count,value)
    group.setMatrixAt(group.count++,matrix)
  }
  function update(state:LifeState,height:(x:number,z:number)=>number,rise:number){
    group.count=0
    for(const {room,frame,field,rail,upper,landing,out,across,kind,style,cuts} of flights){
      const life=state.rooms[room],{built,decay,fall}=life
      if(built<(upper?buildAt.frame:buildAt.Floors)||state.removal>=.5)continue
      const band=fall&&fallBand(fall,landing[0],landing[2])
      if(fall&&band!==undefined&&band<fall.extent&&life.step>=band+5)continue
      const [cx,cy,cz]=displaced(frame,field,life,landing,true)
      const ladder=kind==='ladder',ramp=kind==='ramp'
      const rope=style==='suspended',wide=style==='wide',dogleg=style==='dogleg'
      const run=ladder?.062:ramp?.255:dogleg?.31:rope?.216:.258
      const drop=ladder?.289:ramp?.114:wide?.173:.198
      const [dx,,dz]=out,[ux,uy,uz]=across,side=ladder?.332:rope?.4:.493
      const stain=1-decayDarkening*.77*woodWear(decay)
      const soil=(x:number,z:number)=>b.layout.ground(x,z)+height(x,z)-rise
      function at(t:number,s:number,lift=0):P{
        // The first step follows the lean of the porch, then levels out.
        return [cx+dx*run*t+ux*s,cy-drop*t+lift+uy*s*clamp(1-t/3),cz+dz*run*t+uz*s]
      }
      function contact(s:number){
        return stairContact(t=>{
          const y=cy-drop*t+uy*s*clamp(1-t/3)
          return y-soil(cx+dx*run*t+ux*s,cz+dz*run*t+uz*s)
        })
      }
      // The walking line sets the step count. Each side meets its own
      // patch of soil, with a short vertical foot on the downhill side.
      const length=contact(0)
      if(length<.12)continue
      const count=Math.max(1,Math.min(limit,Math.floor(length+.5)))
      const sag=(t:number)=>rope?4*clamp(t/length)*(1-clamp(t/length))*Math.min(1,length/4):0
      for(const s of [-side,side]){
        const reach=Math.min(length,contact(s))
        const foot=at(reach,s)
        foot[1]=soil(foot[0],foot[2])-.045
        if(rope){
          const line=(t:number,rail=false)=>at(t,s,rail?.835-.205*sag(t):-.116*sag(t))
          const hand=decay<.89
          for(let i=0;i<count;i++){
            const t=length*i/count,u=length*(i+1)/count
            beam(line(t),line(u),.056,.056,.5*stain)
            if(hand){
              beam(line(t,true),line(u,true),.038,.038,stain)
              if(i%2===1)beam(line(t),line(t,true),.024,.024,.49*stain)
            }
          }
          if(hand)beam(at(0,s,-.16),at(0,s,.95),.088,.088,stain)
          const [x,,z]=line(length)
          beam([x,soil(x,z)-.08,z],at(length,s,hand?.95:.04),.088,.088,stain)
          continue
        }
        const end=at(reach,s,ladder?0:-.08)
        beam(at(-.18,s,ladder?.22:-.097),end,ladder?.084:.168,.102,.8*stain)
        if(end[1]>foot[1]+.04)beam(foot,end,.11,.11,stain)
        const hasRail=dogleg?s<0:style==='plain'&&rail
        if(!hasRail||ladder||reach<2||built<(upper?buildAt.infill:buildAt.Structure)||decay>.83)continue
        const last=reach-.32,h=Math.min(.8,(reach-2)*.7)
        for(let t=0;t<last-1;t+=5)beam(at(t,s,-.1),at(t,s,h),.089,.092,stain)
        beam(at(last,s,-.1),at(last,s,h),.089,.092,stain)
        beam(at(0,s,h),at(last,s,h),.089,.11,stain)
      }
      if(built<(upper?buildAt.infill:buildAt.posts))continue
      const n=ramp?Math.ceil(length):count
      for(let i=0;i<n;i++){
        const cut=cuts[i]
        if(cut.lost<decay)continue
        const w=side+cut.width+(wide?.13:rope?.04:0)
        if(ramp)beam(at(i,0),at(Math.min(length,i+.98),0),.078,w*2,cut.tone*stain)
        else{
          const t=Math.min(i+.61,length),h=rope?.041-.116*sag(t):0
          beam(at(t,-w,h+cut.dip),at(t,w+(wide?.09:0),h-cut.dip),
            ladder?.058:.081,ladder?.088:run+.044,cut.tone*stain)
        }
      }
    }
    group.visible=group.count>0
    if(group.visible)group.instanceMatrix.needsUpdate=tone.needsUpdate=true
  }
  return {group,update,dispose(){
    group.removeFromParent()
    group.dispose()
    geometry.dispose()
    material.dispose()
  }}
}
