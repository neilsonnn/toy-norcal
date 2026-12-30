import {bounds,cross,dot,mix,scale,sub,type P} from '../model/math'
import type {Plane} from '../model/convex'

// Orthographic screen coordinates, with z increasing towards the eye.
// Each triangle hides a prism extending away from the camera. Cut only
// the lengths of wire inside it, so a nearer wing can cover part of a line.
export function hiddenLines(){
  const prisms:{min:P;max:P;planes:Plane[]}[]=[]
  function face(points:P[]){
    for(let j=2;j<points.length;j++){
      const a=points[0],b=points[j-1],c=points[j]
      const normal=cross(sub(b,a),sub(c,a))
      if(Math.abs(normal[2])<1e-6)continue
      const side=(p:P,q:P)=>{
        const s=Math.sign(normal[2])
        const n:P=[s*(q[1]-p[1]),s*(p[0]-q[0]),0]
        return {n,d:dot(p,n)+1e-7}
      }
      // Keep coplanar outlines and openings on the visible side.
      const n=scale(normal,1/normal[2])
      const {min,max}=bounds([a,b,c])
      prisms.push({min,max,planes:[side(a,b),side(b,c),side(c,a),{n,d:dot(n,a)-.001}]})
    }
  }
  function visible(a:P,b:P,draw:(start:P,end:P)=>void){
    const left=Math.min(a[0],b[0]),right=Math.max(a[0],b[0])
    const top=Math.min(a[1],b[1]),bottom=Math.max(a[1],b[1]),far=Math.min(a[2],b[2])
    const cuts:[number,number][]=[]
    faceLoop:for(const {min,max,planes} of prisms){
      if(max[2]<=far||max[0]<left||min[0]>right||max[1]<top||min[1]>bottom)continue
      let from=0,to=1
      for(const {n,d} of planes){
        const u=dot(a,n)-d,v=dot(b,n)-d
        if(u>0&&v>0)continue faceLoop
        if(u>0)from=Math.max(from,u/(u-v))
        if(v>0)to=Math.min(to,u/(u-v))
        if(to<=from)continue faceLoop
      }
      if(from===0&&to===1)return
      cuts.push([from,to])
    }
    let t=0
    for(const [from,to] of cuts.sort((u,v)=>u[0]-v[0])){
      if(from>t+1e-6)draw(t===0?a:mix(a,b,t),mix(a,b,from))
      t=Math.max(t,to)
    }
    if(t<1-1e-6)draw(t===0?a:mix(a,b,t),b)
  }
  return {face,visible}
}
