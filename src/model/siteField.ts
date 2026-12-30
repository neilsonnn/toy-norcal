import type {Placement} from '../autoroad/layout'
import {Triangle,Vector3} from 'three'
import type {Building} from './generate'
import {forestCycle} from './forestCycle'
import {stepPitch,walks} from './access'
import {blocks,chips,clearing,canopy} from './clearing'
import {resolve,type Layout} from './layout'
import {Carpenter,output,wood,shadowWood,type Rock} from './joinery'
import {add,clamp,random,sub,tau,unit} from './math'
import type {Design} from './recipe'

// Distance to the union of the individual room footprints, so the field
// leaves open pockets in L plans, courtyards and gaps between outbuildings.
export function occupancy(layout:Layout){
  const rooms=layout.active.map(f=>f.base.map(([x,,z],i)=>{
    const [a,,b]=f.base[(i+1)%f.base.length]
    const u=a-x,v=b-z
    return {x,z,u,v,len:Math.max(1e-9,u*u+v*v)}
  }))
  const paths=walks(layout)
  const dist2=(x:number,z:number,e:typeof paths[number])=>{
    const dx=x-e.x,dz=z-e.z,k=clamp((dx*e.u+dz*e.v)/e.len)
    return (dx-e.u*k)**2+(dz-e.v*k)**2
  }
  function distance(x:number,z:number){
    let best=Infinity
    for(const room of rooms){
      let positive=false,negative=false
      for(const e of room){
        const cross=(z-e.z)*e.u-(x-e.x)*e.v
        positive ||= cross>0
        negative ||= cross<0
        best=Math.min(best,dist2(x,z,e))
      }
      if(!positive||!negative)return 0
    }
    return Math.sqrt(best)
  }
  function accessible(x:number,z:number,buffer:number){
    return paths.every(p=>dist2(x,z,p)>buffer*buffer)
  }
  return {distance,accessible}
}

const trunkRadius=.22

// The floor plan misses projecting porches, hand-built landings and eaves.
// Test a trunk against the actual stock in plan, preserving gaps between
// boards and wings. The same unmoving stock serves every age of the house.
function blockedRoots(solid:Building['solid'],roots:{x:number,z:number}[],ground?:Layout['ground']){
  const p=solid.position,tri=new Triangle(),root=new Vector3(),near=new Vector3()
  return roots.map(({x,z})=>{
    // Adaptive runs are drawn as instances outside the solid triangle batch.
    // Keep the full stair footprint clear even while only the posts are up.
    if(ground)for(const {landing:[a,h,b],out:[u,,v],kind,style} of solid.flights){
      const {run,drop}=stepPitch(kind,style)
      const slope=ground(u,v)-ground(0,0)
      const reach=clamp((h-ground(a,b))/Math.max(.01,drop/run+slope),0,72*run)
      const t=clamp((x-a)*u+(z-b)*v,0,reach)
      const width=kind==='ladder'?.46:style==='wide'?.79:style==='suspended'?.49:.67
      if(Math.hypot(x-a-t*u,z-b-t*v)<width+trunkRadius)return true
    }
    root.set(x,0,z)
    for(let j=0;j<p.length;j+=9){
      const ax=p[j],bx=p[j+3],cx=p[j+6]
      if(x<Math.min(ax,bx,cx)-trunkRadius||x>Math.max(ax,bx,cx)+trunkRadius)continue
      const az=p[j+2],bz=p[j+5],cz=p[j+8]
      if(z<Math.min(az,bz,cz)-trunkRadius||z>Math.max(az,bz,cz)+trunkRadius)continue
      tri.a.set(ax,0,az)
      tri.b.set(bx,0,bz)
      tri.c.set(cx,0,cz)
      if(tri.closestPointToPoint(root,near).distanceToSquared(root)<=trunkRadius**2)return true
    }
    return false
  })
}

const cell=1.68
// Rock groups are sampled on an infinite, jittered world grid. The cell
// determines every asset and transform. No house coordinate enters the RNG.
function patch(seed:number,i:number,j:number){
  const rnd=random(seed,'rubble/'+i+'/'+j)
  // Stagger the five density bands so sparse lots still get a few clumps.
  const band=((2*i+j+seed)%5+5)%5
  const priority=(band+rnd())*3
  const x=(i+rnd())*cell,z=(j+rnd())*cell
  const scale=.45+.7*rnd()**1.45,count=Math.round(5+8*rnd())
  const rocks=Array.from({length:count},(_,n)=>{
    const a=tau*rnd(),r=n===0?0:(.18+1.08*rnd())*scale
    const s=n===0?scale:n<=2?scale*(.22+.36*rnd()):.095+.21*rnd()
    const h=s*(.33+.32*rnd()),yaw=tau*rnd()
    const type=n<=2?'Rock_Block_m_'+blocks[Math.floor(rnd()*blocks.length)]:chips[Math.floor(rnd()*chips.length)]
    const rock:Rock={id:'',type,p:[x+r*Math.cos(a),-h*.264,z+r*Math.sin(a)],size:[s,h,s*(.61+.32*rnd())],yaw}
    return {rock,near:.045+s*.46,far:1.56+.94*rnd()}
  })
  return {priority,rocks}
}

// Reserve dormant slots once. A late seek, a reverse scrub and a replay
// all uncover the same saplings and the same clumps of ground cover.
function overgrowth(design:Design,layout:Layout,garden:ReturnType<typeof clearing>){
  const rnd=random(design.seed,'abandoned lot'),site=occupancy(layout)
  const {min,size,center}=layout.box
  const roots:number[]=[],cover:number[]=[]
  let tall=0
  const across=(x:number,z:number)=>.809*(x-center[0])-.588*(z-center[2])
  const silhouette=layout.active.flatMap(f=>f.base.map(([x,,z])=>across(x,z)))
  const left=Math.min(...silhouette),right=Math.max(...silhouette)
  // A broad, uneven belt around the clearing. The nearest stems are
  // shorter, leaving room to see the building through the stand.
  for(let attempt=0;attempt<900&&roots.length<12;attempt++){
    const x=min[0]-4.25+(size[0]+8.5)*rnd(),z=min[2]-4.25+(size[2]+8.5)*rnd()
    const depth=.588*(x-center[0])+.809*(z-center[2]),side=across(x,z)
    if(depth>0&&side>left-.45&&side<right+.45)continue
    const distance=site.distance(x,z)
    if(distance<.91||distance>4.25||!site.accessible(x,z,1.15))continue
    if(garden.trees.some(t=>Math.hypot(x-t.x,z-t.z)<1.35))continue
    const pine=design.lot.species==='pines'||design.lot.species==='mixed'&&rnd()<.53
    const big=pine&&depth<0&&distance>2.55&&tall<3&&rnd()<.56
    if(big)tall++
    const height=big?6.6+1.7*rnd():(pine?4.4:3.65+.64*rnd())+rnd()*(depth<0?2.8:1.2)
    roots.push(garden.trees.length)
    garden.trees.push({x,z,y:layout.ground(x,z)-.06,yaw:tau*rnd(),...canopy(pine,height)})
  }

  // Let the steps and the spaces under the eaves go to grass in patches.
  let ferns=2+Math.floor(3*rnd())
  const clump=(x:number,z:number)=>{
    const start=.02+.72*rnd()
    for(let i=0;i<6;i++){
      const a=tau*rnd(),r=.76*rnd()**.75,u=x+r*Math.cos(a),v=z+r*Math.sin(a)
      const name=i===0&&ferns>0?'fern':i%3===0?'tuft':'grass'
      if(site.distance(u,v)<(name==='fern'?.14:.035))continue
      if(name==='fern')ferns--
      garden.plants.push({name,x:u,z:v,y:layout.ground(u,v)-.022,size:.56+.68*rnd(),yaw:tau*rnd()})
      cover.push(start+.19*r+.1*rnd())
    }
  }
  for(const p of walks(layout))clump(p.x+.85*p.u,p.z+.85*p.v)
  const patches=Math.min(9,Math.ceil(3+size[0]+size[2]))
  for(let i=0,n=0;i<patches*25&&n<patches;i++){
    const x=min[0]-1.2+(size[0]+2.4)*rnd(),z=min[2]-1.2+(size[2]+2.4)*rnd()
    const d=site.distance(x,z)
    if(d<.16||d>1.2)continue
    clump(x,z)
    n++
  }
  return {cover}
}

// Leftovers belong to the clearing, not the house. New floors can cover
// them naturally and expose the same offcuts again when the frame falls.
function remnants(layout:Layout,seed:number){
  const rnd=random(seed,'worksite scraps'),out=output(),f=layout.active[0]
  const c=new Carpenter(out,layout,f,seed)
  c.stage='Details'
  const {ground,gradient:[dx,,dz],box:{center:[cx,,cz],size}}=layout
  const up=unit([-dx,1,-dz])
  const guide=sub(f.toLocal(up),f.toLocal([0,0,0]))
  const stones:Rock[]=[]
  // Two loose pairs near the edges and a few shorter cuts in the old
  // footprint. Seat both ends on the actual slope, even on steep lots.
  const start=tau*rnd()
  for(let i=0;i<5;i++){
    const a=start+i*2.4,range=i<2?.12+.16*rnd():.53+.16*rnd()
    const x=cx+Math.cos(a)*size[0]*range,z=cz+Math.sin(a)*size[2]*range
    const yaw=tau*rnd()
    for(let j=0;j<(i===1||i===3?2:1);j++){
      const turn=yaw+j*(rnd()-.5)*.44,half=.31+.44*rnd()-.13*j
      const height=.068+.044*rnd()
      const end=(t:number)=>{
        const u=x+Math.cos(turn)*t-.31*j*Math.sin(yaw)
        const v=z+Math.sin(turn)*t+.31*j*Math.cos(yaw)
        return f.toLocal(add([u,ground(u,v),v],up,height*.44))
      }
      c.beam(end(-half),end(half),.115+.11*rnd(),height,rnd()<.53?shadowWood:wood,guide,.012)
    }
    for(let j=0;j<3;j++){
      const angle=yaw+.65*(rnd()-.5),r=.78+.47*rnd()
      const width=j===0?.24+.04*rnd():.105+.085*rnd(),h=width*(.46+.22*rnd())
      const type=j===0?'Rock_Block_m_'+blocks[Math.floor(rnd()*blocks.length)]:chips[Math.floor(rnd()*chips.length)]
      stones.push({type,id:'',size:[width,h,width*.78],yaw:tau*rnd(),p:[x+r*Math.cos(angle),-.22*h,z+r*Math.sin(angle)]})
    }
  }
  return {timber:out.solid.finish(),stones}
}

export function siteField(reference:Design,design:Design,smallTrees:boolean,allowRegrowth=false,fixedTrees?:readonly Placement[],maxTreeHeight?:number){
  const {trees,species,ferns}=design.lot
  // Keep the original site's silhouette and seed. The current door, roof,
  // grade or room bounds must never be able to displace a planted root.
  const original=resolve(reference)
  const baseline=clearing({...reference,seed:design.seed,lot:{...reference.lot,trees,species,ferns,stones:0}},original)
  const scraps=allowRegrowth?remnants(resolve({...reference,lot:design.lot}),design.seed):undefined
  const planted=baseline.trees
  const rnd=random(design.seed,'vacated lots')
  // A few roots lie under the original building and can emerge when a room moves.
  const gaps=Math.min(Math.ceil(trees/2),original.active.length)
  for(let i=0;i<gaps;i++){
    const base=original.active[i].base
    const x=base.reduce((s,p)=>s+p[0],0)/base.length,z=base.reduce((s,p)=>s+p[2],0)/base.length
    // Prefer the more open side of this room, within the old floor line.
    const candidates=base.map(p=>{
      const u=x+(p[0]-x)*.72,v=z+(p[2]-z)*.72
      const gap=Math.min(...planted.map(t=>Math.hypot(u-t.x,v-t.z)))
      return {u,v,gap,score:gap+.25*rnd()}
    })
    const {u,v,gap}=candidates.sort((a,b)=>b.score-a.score)[0]
    if(gap<1.8)continue
    planted.push({...planted[i],x:u,z:v,yaw:rnd()*tau,scale:planted[i].scale*.81})
  }
  // Younger trees fill the future floor and its fringe. Keep them inside
  // the existing silhouette, in the same mesh slots even when hidden.
  const forest=random(design.seed,'young forest')
  const {min,size}=original.box,site=occupancy(original)
  // Leave the near corner open in the default isometric view, so the new
  // trunks stay behind the existing foreground even on a raised floor.
  const front=Math.max(...original.active.flatMap(f=>f.base.map(([x,,z])=>x+z)))
  const count=trees?Math.min(13,3+Math.ceil(Math.sqrt(size[0]*size[2]))):0
  for(let i=0,n=0;i<32*count&&n<count;i++){
    const x=min[0]-.52+(size[0]+1.04)*forest(),z=min[2]-.52+(size[2]+1.04)*forest()
    if(x+z>front-.6||site.distance(x,z)>.52||planted.some(t=>Math.hypot(x-t.x,z-t.z)<1.16))continue
    const source=planted[n++%trees]
    planted.push({...source,x,z,yaw:tau*forest(),scale:source.scale*(.48+.24*forest())})
  }
  const cuts=planted.map(()=>forest())
  const firstPlant=baseline.plants.length
  const growth=allowRegrowth?overgrowth(design,original,baseline):undefined
  // Keep the seeded ground cover, but replace the pool of rotating tree slots
  // with a single row's permanent planting plan.
  if(fixedTrees)planted.splice(0,planted.length,...fixedTrees.map(t=>({...t})))
  if(smallTrees)for(const t of planted)t.scale*=.62
  // Leave the planting positions and sequence intact when framing a low, wide panel.
  if(maxTreeHeight!==undefined)for(const t of planted){
    t.scale=Math.min(t.scale,canopy(t.name.startsWith('Pine'),maxTreeHeight).scale)
  }
  const cache=new Map<string,ReturnType<typeof patch>>()
  let treeMask:boolean[]=[],plantMask:boolean[]=[]
  let shown=new Set<Rock>()
  let gradeX=NaN,gradeZ=NaN
  let garden=baseline,stoneDensity=NaN
  let clearingSite=false
  const cycle=allowRegrowth&&!fixedTrees?forestCycle(planted,design.seed):undefined
  let stock:Building['solid']|undefined,blocked:boolean[]=[]
  function sample(house:Layout|Building,density:number,clearingProgress=1,regrowth=0,removal=0){
    const layout='layout' in house?house.layout:house
    const solid='solid' in house?house.solid:undefined
    if(solid!==stock){
      stock=solid
      blocked=solid?blockedRoots(solid,planted,fixedTrees?layout.ground:undefined):[]
    }
    const {distance,accessible}=occupancy(layout)
    const [dx,,dz]=layout.gradient,H=layout.ground
    const sloped=gradeX!==dx||gradeZ!==dz
    // Keep editing hysteresis out of the scrubber, including the first
    // settled frame. Cutting the same time twice must leave the same lot.
    const first=allowRegrowth||Number.isNaN(gradeX)||clearingSite||clearingProgress<1
    clearingSite=clearingProgress<1
    const grown=clearingSite?0:clamp(regrowth)
    const standing=(inside:boolean,order:number)=>clearingProgress<(inside?.035+.125*order:.17+.77*order)
    gradeX=dx;gradeZ=dz
    let changed=sloped
    // Once visible, an object may stay a little closer to the edge than
    // the gap needed for it to appear. Every switch is fully on or off.
    treeMask=planted.map(({x,z,name},i)=>{
      const pad=!first&&treeMask[i]===false?.2:0,d=distance(x,z)
      // Each playback lot keeps its own root history. Once a building
      // takes that spot, neither clearance nor a smaller cabin brings it back.
      // Interactive edits below still hide and reveal trees reversibly.
      const claimed=d===0||blocked[i]===true
      const show=fixedTrees ? !claimed&&d>trunkRadius :
        growth ? treeMask[i]!==false&&!claimed&&d>trunkRadius :
        standing(claimed,cuts[i])||!claimed&&d>(name.startsWith('Pine')?.63:.86)+pad&&accessible(x,z,1.13+pad)
      if(show!==treeMask[i])changed=true
      return show
    })
    // Thin both the clearing and regrowth in planting order, before visibility
    // tests, so a change of footprint never swaps the retained ferns.
    let fernIndex=0
    plantMask=baseline.plants.map(({x,z,name,yaw},i)=>{
      if(name==='fern'&&fernIndex++%2===1)return false
      const pad=!first&&plantMask[i]===false?.09:0,d=distance(x,z)
      const show=growth&&i>=firstPlant ? grown*(1-removal)>=growth.cover[i-firstPlant]&&d>=(name==='fern'?.14:.035) :
        standing(d===0,yaw/tau)||d>(name==='fern'?.21:.07)+pad&&accessible(x,z,(name==='fern'?.86:.56)+pad)
      if(show!==plantMask[i])changed=true
      return show
    })
    // During playback the pebble bed depends only on the original site,
    // density and grade. Changes in vegetation do not move any stones.
    if(growth&&!sloped&&density===stoneDensity)return {garden,treeMask,plantMask,changed}
    stoneDensity=density
    const next=new Set<Rock>()
    if(density){
      for(const rock of scraps?.stones??[])next.add(rock)
      // A patch can extend 1.45 m beyond its cell. Keep that much extra
      // search margin beyond the widest visible band, even across cells.
      // For playback, plant a permanent pebble bed in the original lot.
      // Changing house outlines shouldn't spawn a new ring of boulders.
      const {min,max}=growth?original.box:layout.box
      for(let i=Math.floor((min[0]-4.2)/cell);i<=Math.floor((max[0]+4.2)/cell);i++){
        for(let j=Math.floor((min[2]-4.2)/cell);j<=Math.floor((max[2]+4.2)/cell);j++){
          const key=i+'/'+j
          let group=cache.get(key)
          if(!group){group=patch(design.seed,i,j);cache.set(key,group)}
          const permanent=group.priority<density
          if(!permanent&&(growth||!clearingSite))continue
          for(const {rock,near,far} of group.rocks){
            if(growth&&rock.size[0]>.28)continue
            const [x,,z]=rock.p,d=growth?site.distance(x,z):distance(x,z)
            const was=shown.has(rock),pad=first||was?0:.105
            // Use the very same patch for the old and cleared ground. The
            // seeded yaw doubles as a stable ordering within each clump.
            const extra=!growth&&clearingSite&&d<1.16&&standing(d<near,rock.yaw/tau)
            const clearPath=growth||accessible(x,z,.69+.59*rock.size[0]+pad)
            if(!extra&&(!permanent||d<near+pad||d>far-pad||!clearPath))continue
            next.add(rock)
            if(!was)changed=true
          }
        }
      }
    }
    if(next.size!==shown.size)changed=true
    if(changed){
      shown=next
      const stones=Array.from(next,rock=>{
        const [x,y,z]=rock.p
        return {...rock,p:[x,H(x,z)+y,z] as Rock['p']}
      })
      garden={
        trees:sloped?planted.map(t=>({...t,y:H(t.x,t.z)-.06})):garden.trees,
        plants:sloped?baseline.plants.map(p=>({...p,y:H(p.x,p.z)-.022})):garden.plants,
        stones,
      }
    }
    return {garden,treeMask,plantMask,changed}
  }
  return {sample,forest:cycle,timber:scraps?.timber}
}
