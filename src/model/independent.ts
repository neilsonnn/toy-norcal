import {Euler} from 'three'
import {resolve} from './layout'
import {clamp,rad} from './math'
import {limits,type Design,type Region} from './recipe'

/** Resolve all sockets at once, before removing any links. Even the original
 * root can have acquired lift from an uphill extension, and a free room's
 * floor lift is measured from the ground at its own world position. */
export function independent(d:Design):Design{
  if(d.parts.every(r=>!r.parent&&r.dock==='free'))return d
  const site=resolve(d)
  const parts=d.parts.map((r):Region=>{
    const f=site.frames.get(r.id)!
    const [x,h,z]=f.toWorld([0,0,0])
    const lift=h-site.ground(x,z)
    const y=Math.abs(lift-r.y)<1e-10?r.y:clamp(lift,...limits.y)
    if(!r.parent&&r.dock==='free')return y===r.y?r:{...r,y}
    const rotation=new Euler().setFromRotationMatrix(f.matrix,'YXZ')
    return {...r,parent:null,dock:'free',hidden:!f.visible,
      x:clamp(x,...limits.x),y,z:clamp(z,...limits.z),
      turn:clamp(rotation.y/rad,...limits.turn),
      pitch:clamp(rotation.x/rad,...limits.pitch),roll:clamp(rotation.z/rad,...limits.roll),
      foot:r.dock==='above'?'none':r.foot}
  })
  return {...d,parts}
}
