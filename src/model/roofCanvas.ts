import type { Carpenter, Output } from './joinery'
import { contains } from './convex'
import { add, clamp, lerp, lift, next, random, sub, tau, unit, type P, type UV } from './math'

type SurfacePoint=(x:number,y:number,z?:number)=>P
type Patch={score:number; draw:()=>void}
const best=new WeakMap<Output,Patch>()

// The eave and ridge can be skew, stepped or cut short. Measure a strip
// directly on the pitched polygon perpendicular to the fascia.
function limits(outline:UV[],x:number){
  let lo=Infinity,hi=-Infinity
  outline.forEach(([a,y],i)=>{
    const [b,z]=next(outline,i)
    if(a===b||x<Math.min(a,b)||x>Math.max(a,b))return
    const h=lerp(y,z,(x-a)/(b-a))
    lo=Math.min(lo,h);hi=Math.max(hi,h)
  })
  return {lo,hi}
}

// Compare exposed strips across the entire house. One salvaged sheet is
// enough, even if the plan contains several little additions.
export function planRoofCanvas(c:Carpenter,outline:UV[],surface:SurfacePoint,left:number,right:number){
  const width=right-left
  if(width<1.6||c.r.roof==='butterfly'||c.r.roof==='dome')return
  const pitch=Math.min(.86,width/2),facet=c.facet
  const cuts=c.space.cutters(c.frame,'Roof',undefined,facet)
  const rng=random(c.seed,'roof canvas')
  const fraction=.68+.16*rng(),phase=tau*rng(),loose=rng()>.5
  const color=.15+.015*rng()
  const slope=unit(sub(c.world(surface(0,0)),c.world(surface(0,1))))
  const exposure=1+.32*slope[0]+.45*slope[2]
  // Span one to three bays. Keep the two upper tacks close to rafters.
  const bays=clamp(Math.round(width*.55/pitch),1,3)
  for(let i=0;i+bays<=width/pitch+.2;i++){
    const start=Math.max(left+.095,left+pitch*i-.045)
    const end=Math.min(right-.095,left+pitch*(i+bays)+.045)
    const span=end-start
    if(span<.7)continue
    const columns=Array.from({length:17},(_,j)=>{
      const u=j/16,x=lerp(start,end,u)
      const {lo,hi}=limits(outline,x)
      const depth=Math.min(2.68,(hi-lo)*fraction)
      return {u,x,lo,depth}
    })
    if(columns.some(v=>v.depth<.45))continue
    let area=0,buried=0
    for(const {x,lo,depth} of columns){
      area+=depth*span/columns.length
      for(const t of [0,.4,.95]){
        const p=surface(x,lo+depth*t,.065)
        if(cuts.some(cell=>contains(cell,p)))buried++
      }
    }
    if(area<.72||buried>columns.length*.58)continue
    const score=area*exposure*(1-buried/(columns.length*2))*(.9+.2*rng())
    if((best.get(c.out)?.score??0)>=score)continue
    best.set(c.out,{score,draw(){
      // Pull the fixed edge tight, sag between rafters and bunch the loose
      // cloth at one side. The last three strips wrap below the fascia.
      const rows=[0,.085,.22,.43,.65,.84,.965,1,1.16,1.55,2].map(t=>columns.map(({u,x,lo,depth})=>{
        const side=loose?u:1-u,d=Math.min(t,1),drop=t-d
        const fold=Math.sin(tau*(u*3.7+.21*d*side)+phase)
        const ripple=.63*fold+.37*Math.sin(tau*(u*6.4-.18*d)+phase)
        const bay=Math.sin(Math.PI*(x-left)/pitch)**2
        const slip=(loose?-1:1)*side**3*(.03*d+.088*drop)
        const y=lo+depth*(1-d)-.06*bay*(1-d)-.104*d**9
        const z=.012-.042*bay+.095*Math.sin(Math.PI*d)+.092*d**8
          +(.012+.048*d)*ripple+.011*Math.cos(phase+u*14+t*9)
        const edge=surface(x+slip,y,z)
        if(!drop)return edge
        const out=unit(sub(edge,surface(x+slip,y+.2,z)))
        const hem=.43-.19*side**4+.072*fold+.05*Math.cos(phase+u*11)
        return lift(add(edge,out,.079*drop+.06*drop*ripple),-hem*drop)
      }))
      const stage=c.stage,previous=c.facet
      c.stage='Roof';c.facet=facet
      c.cloth(rows,[color,0,.985],'roofTarps')
      c.facet=previous;c.stage=stage
    }})
  }
}

// Append after all permanent stock, preserving every original piece index.
export function installRoofCanvas(out:Output){
  best.get(out)?.draw()
  best.delete(out)
}
