import {number,update} from './compose'
import {edges,shaped,type Layout} from './layout'
import {add,clamp,dot,scale,sub,unit,type P} from './math'
import {bendPlan,bendPoints,pinFloor,pushWall,translatePlan} from './pose'
import {axisOf,crest} from './profile'
import {limits,type Design} from './recipe'

export type Handle={id:string;kind:'floor'|'roof'|'wall'|'post'|'foot'|'eave'|'base'|'corner'|'ridge';index:number}
const bound=(key:keyof typeof limits,x:number)=>number(clamp(x,limits[key][0],limits[key][1]),4)

// A drag always starts from the unmodified recipe and world transform.
// Re-evaluating from the last rendered frame would accumulate snap errors.
export function dragDesign(d:Design,layout:Layout,handle:Handle,delta:P,vertical:boolean){
  const {id,kind,index}=handle,f=layout.frames.get(id)
  if(!f)return d
  const r=f.region,[x,y,z]=delta
  // Faces have fixed meanings regardless of the initial drag direction.
  if(kind==='roof')return y?update(d,id,{wall:bound('wall',r.wall+y/r.floors)}):d
  if(kind==='floor')return x||z?translatePlan(d,layout,id,x,z):d
  if(kind==='wall'||kind==='post'||kind==='base')vertical=false
  if(vertical?!y:!x&&!z)return d
  const local=sub(f.toLocal(delta),f.toLocal([0,0,0]))
  const axis=axisOf(r)
  if(kind==='ridge')return update(d,id,vertical?
    {rise:bound('rise',r.rise+(r.roof==='butterfly'?-y:y))}:
    {ridge:bound('ridge',r.ridge+local[axis]/crest(r).half)})
  const e=edges(f.path)[index]
  if(!e)return d
  if(vertical){
    const wall=(h:number)=>bound('wall',r.wall+h/r.floors)
    if(kind==='foot'){
      const height=wall(-y)
      return update(d,id,{wall:height,y:bound('y',r.y+(r.wall-height)*r.floors)})
    }
    // A shed is a plane. Lift the grabbed end, keeping the opposite
    // end fixed. For a corner, distribute the tilt across both axes.
    if((kind==='eave'||kind==='corner')&&(r.roof==='shed'||r.roof==='lean')){
      const across=axis===0?2:0,span=axis===0?r.depth:r.span
      const p=kind==='corner'?e.a:e.mid,profile=crest(r)
      const u=(p[axis]*(1+r.flare)-profile.center)/profile.half
      const v=2*p[across]*(1+r.flare)/span
      const gain=y/Math.max(.2,u*u+v*v)
      const rise=bound('rise',r.rise-gain*u),fall=bound('fall',r.fall+gain*v)
      const tilt=(r.rise-rise)*u+(fall-r.fall)*v
      return update(d,id,{rise,fall,wall:wall(y-(rise-r.rise+tilt)/2)})
    }
    return update(d,id,{wall:wall(y)})
  }
  const push=dot(local,e.out)
  if(kind==='eave'){
    return update(d,id,{flare:bound('flare',r.flare+push/Math.max(.5,dot(e.mid,e.out)))})
  }
  if(!shaped(r)){
    const factor=1+dot(local,unit(e.mid))/Math.max(.5,dot(e.mid,e.out))
    return pinFloor(update(d,id,{span:bound('span',r.span*factor),depth:bound('depth',r.depth*factor)}),f)
  }
  if(kind==='wall')return pushWall(d,f,index,push)
  if(kind==='corner'||kind==='foot'||kind==='post'){
    const factor=kind==='corner'?1+r.flare:1
    return bendPlan(d,layout,id,index,x/factor,z/factor)
  }
  // A modified drag along the sill spreads or pinches both endpoints.
  const tangent=dot(local,e.dir)
  return bendPoints(d,f,[0,1].map(i=>{
    const [u,,v]=add(scale(e.out,push),e.dir,i?tangent:-tangent)
    return {index:(index+i)%f.path.length,u,v}
  }))
}
