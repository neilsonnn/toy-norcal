export type P = [number, number, number]
export type UV = [number, number]
export const rad = Math.PI / 180
export const tau = Math.PI * 2
export const up: P = [0, 1, 0]
export const axisZ: P = [0, 0, 1]
export const axisX: P = [1, 0, 0]
export const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x))
export const lerp = (a: number, b: number, t: number) => a + t * (b - a)
export const add = (a: P, b: P, s = 1): P => [a[0] + b[0]*s, a[1] + b[1]*s, a[2] + b[2]*s]
export const sub = (a: P, b: P): P => [a[0]-b[0], a[1]-b[1], a[2]-b[2]]
export const scale = (a: P, s: number): P => [a[0]*s, a[1]*s, a[2]*s]
export const norm = (a: P) => Math.hypot(a[0], a[1], a[2])
export const distance = (a: P, b: P) => norm(sub(a,b))
export const unit = (a: P) => scale(a, 1/(norm(a) || 1))
export const dot = (a: P, b: P) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
export const cross = (a: P,b: P): P => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]]
export const mix = (a: P, b: P, t: number): P => [lerp(a[0],b[0],t),lerp(a[1],b[1],t),lerp(a[2],b[2],t)]
export const avg = (path: P[]) => scale(path.reduce<P>((a,b)=>add(a,b),[0,0,0]),1/path.length)
export const next = <T,>(path: T[], i: number) => path[(i+1)%path.length]
export const lift = (a: P,y: number): P => [a[0],a[1]+y,a[2]]
export const at = (a: P,y: number): P => [a[0],y,a[2]]
export const polar = (r: number,a: number,h=0): P => [Math.sin(a)*r,h,Math.cos(a)*r]
export const blend = (a: UV,b: UV,f: number): UV => [lerp(a[0],b[0],f),lerp(a[1],b[1],f)]
export const rect = (a: number,b: number,c: number,d: number): UV[] => [[a,c],[b,c],[b,d],[a,d]]
export function normal(path: P[]) {
  for(let i=2;i<path.length;i++){
    const n=cross(sub(path[i-1],path[0]),sub(path[i],path[0]))
    if(dot(n,n)>1e-12) return unit(n)
  }
  return up
}

export function hash(seed:number, key:string) {
  let h = (seed ^ 2166136261) >>> 0
  for (let n=0;n<key.length;n++) h = Math.imul(h ^ key.charCodeAt(n), 16777619)
  h = Math.imul(h ^ (h >>> 16), 0x21f0aaad)
  h = Math.imul(h ^ (h >>> 15), 0x735a2d97)
  return (h ^ (h >>> 15)) >>> 0
}
export function random(seed:number, stream='') {
  let n=hash(seed,stream)
  return () => {
    n=(n+0x6d2b79f5)|0
    let t=Math.imul(n^(n>>>15),1|n)
    t^=t+Math.imul(t^(t>>>7),61|t)
    return ((t^(t>>>14))>>>0)/4294967296
  }
}
export type Random = ReturnType<typeof random>

/** Clip to a half plane. Keep the positive side, including the boundary. */
export function clip(poly: UV[], test:(p:UV)=>number) {
  const result: UV[]=[]
  for(let i=0;i<poly.length;i++){
    const a=poly[i], b=next(poly,i)
    const u=test(a),v=test(b)
    if (u>=0) result.push(a)
    if ((u<0 && v>0) || (u>0 && v<0)) result.push(blend(a,b,u/(u-v)))
  }
  return result
}
/** Convex apertures can be subtracted without generating triangle soup
 * across the whole wall. Each discarded inside fragment is cut again. */
export function subtract(poly: UV[], hole: UV[]): UV[][] {
  const result: UV[][]=[]
  if(hole.length<3) return [poly]
  for (let i=0; i<hole.length; i++) {
    const [x,y]=hole[i], [u,v]=next(hole,i)
    const outside=([a,b]:UV)=>(a-x)*(v-y)-(b-y)*(u-x)
    const off=clip(poly,outside)
    if(off.length>=3) result.push(off)
    poly=clip(poly,p=>-outside(p))
    if(poly.length<3) break
  }
  return result
}
export function bounds(points: P[]) {
  const min: P=[Infinity,Infinity,Infinity], max: P=[-Infinity,-Infinity,-Infinity]
  for(const p of points) for(let i=0;i<3;i++){
    min[i]=Math.min(min[i],p[i])
    max[i]=Math.max(max[i],p[i])
  }
  return {min,max,center:mix(min,max,0.5),size:sub(max,min)}
}

export function validPath(path:P[],minEdge=0.265,minArea=0.009){
  for(let i=0;i<path.length;i++) {
    const a=path[i],b=next(path,i)
    const d=sub(b,a)
    if(norm(d)<minEdge)return false
    // Every other corner must stay inside each edge's half-plane.
    for(let j=0;j<path.length;j++){
      if(j===i||j===(i+1)%path.length)continue
      if(dot(sub(path[j],a),cross(d,up))>=-minArea)return false
    }
  }
  return true
}
