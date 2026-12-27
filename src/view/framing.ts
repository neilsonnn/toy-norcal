import { Mesh, Vector3, type Group } from 'three/webgpu'
import type { Building } from '../model/generate'

/** Measure the projected vertices including a weighted shadow extent. A tilted
 * studio, a long compound and a high tower need different orthographic gates. */
export function framing(b:Building,grove:Group|undefined,az:number,el:number,sun:Vector3,shared?:Float32Array,orbit=false) {
  const right=new Vector3(Math.cos(az),0,-Math.sin(az))
  const from=new Vector3().setFromSphericalCoords(1,Math.PI/2-el,az)
  const up=new Vector3().crossVectors(from,right)
  let l=Infinity,r=-Infinity,t=-Infinity,base=Infinity
  const [dx,,dz]=b.layout.gradient
  const f=Math.max(0.19,sun.y-sun.x*dx-sun.z*dz)
  const center=shared?new Vector3():new Vector3(...b.layout.box.center)
  const sin=Math.sin(el),cos=Math.cos(el)
  // For an orbit, measure the entire sweep at once. Even long eaves keep
  // their padding and the lens never pumps as the camera rounds a corner.
  function project(x:number,y:number,z:number){
    if(orbit){
      const radius=Math.sqrt((x-center.x)**2+(z-center.z)**2)
      r=Math.max(r,radius);l=-r
      t=Math.max(t,y*cos+radius*sin)
      base=Math.min(base,y*cos-radius*sin)
    }else{
      const u=x*right.x+z*right.z,v=x*up.x+y*up.y+z*up.z
      l=Math.min(l,u);r=Math.max(r,u);t=Math.max(t,v);base=Math.min(base,v)
    }
  }
  function sample(data:ArrayLike<number>) {
    for(let i=0;i<data.length;i+=3){
      const x=data[i],y=data[i+1],z=data[i+2]
      project(x,y,z)
      const h=y-dx*x-dz*z
      if(h>0) {
        const d=h/f,sx=x-sun.x*d,sy=y-sun.y*d,sz=z-sun.z*d
        project(sx,sy,sz)
      }
    }
  }
  if(shared)sample(shared)
  else {sample(b.solid.position);sample(b.panes.position)}
  const focusX=(l+r)/2,focusY=(base+t)/2
  grove?.traverse(o=>{if(o instanceof Mesh)sample(o.geometry.attributes.position.array)})
  const x=(l+r)*0.4+focusX*0.2
  const y=(t+base)*0.4+focusY*0.2
  const target=orbit?new Vector3(center.x,y/cos,center.z):center.clone().addScaledVector(right,x-center.dot(right)).addScaledVector(up,y-center.dot(up))
  return {target,from,width:Math.max(4,2*Math.max(r-x,x-l))+1.9,height:Math.max(3.4,2*Math.max(t-y,y-base))+1.45}
}
