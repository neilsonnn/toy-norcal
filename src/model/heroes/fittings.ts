import type { Carpenter } from '../joinery'
import { rect, type P } from '../math'

// Loose objects on a stoop need their own clearance outside the room.
export function placeItem(c:Carpenter,p:P,size:number,type:string,yaw=0){
  const [x,y,z]=p,r=size*.5
  const footprint=rect(x-r,x+r,z-r,z+r)
  const corners=[y-.012,y+size].flatMap(h=>footprint.map(([u,v]):P=>[u,h,v]))
  if(!c.space.available(c.frame,corners))return
  c.space.reserve(c.frame,corners,type)
  c.prop(p,size,type,yaw)
}
