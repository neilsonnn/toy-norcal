import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Group, Mesh, type Material, Vector3 } from 'three/webgpu'
import { clearing } from '../model/clearing'
import { generate } from '../model/generate'
import { type Batch } from '../model/joinery'
import { lerp, rad, scale } from '../model/math'
import { stock, tether, warp, type Warp } from '../model/morph'
import { ease, interpolate, loop, parameters, playhead, type Parameters, type Playhead } from '../model/sequence'
import type { Design } from '../model/recipe'
import type { Placement } from '../autoroad/layout'
import {setFinish} from './finish'
import { framing } from './framing'
import type { installers } from './meshes'

type Kit=ReturnType<typeof installers>
type Resources={
  installer:Kit
  grove:(trees:Placement[])=>Group
  timber:Material
  glass:Material
}
export type Sample=Playhead & {params:Parameters}
export function sunVector(light:number){
  return new Vector3(0.5*Math.sin(light*rad),Math.sqrt(0.75),0.5*Math.cos(light*rad))
}

function prepare(doc:Design,resources:Resources){
  const {installer,grove,timber,glass}=resources
  const b=generate(doc)
  const p=parameters(doc,b.layout)
  const group=new Group()
  const garden=new Group()
  const original=clearing(doc,b.layout)
  const trees=new Group()
  const crowns=original.trees.map(t=>{
    const g=grove([t])
    trees.add(g)
    return {g,t}
  })
  const ground=installer.plant({...original,trees:[]})
  garden.add(trees,ground.group)
  const objects=installer.objects()
  group.add(garden,objects.group)
  const supports=b.rocks.map(r=>({r,tie:tether(b.layout,p,r.id,'Footings',r.p)}))
  const fixtures=b.props.map(r=>({r,tie:tether(b.layout,p,r.id,'Details',r.p)}))
  const flue=b.smoke.length?tether(b.layout,p,b.layout.active[0].region.id,'Roof',b.smoke[0]):null
  function materialize(batch:Batch,pane:boolean) {
    const geometry=new BufferGeometry()
    const bound=stock(batch,b.layout,p)
    const pos=new BufferAttribute(bound.position,3).setUsage(DynamicDrawUsage)
    const nor=new BufferAttribute(bound.normal,3).setUsage(DynamicDrawUsage)
    geometry.setAttribute('position',pos)
    geometry.setAttribute('normal',nor)
    geometry.setAttribute('_surface',new BufferAttribute(batch.surface,3))
    if(pane)geometry.setAttribute('_glass',new BufferAttribute(new Float32Array(batch.count).fill(1),1))
    if(!pane)setFinish(geometry,batch,doc.seed)
    const m=new Mesh(geometry,pane?glass:timber)
    m.castShadow=!pane
    m.receiveShadow=true
    m.frustumCulled=false
    m.visible=!!batch.count
    group.add(m)
    return {
      move(deform:Warp,phase:number,incoming:boolean){
        bound.apply(deform,phase,incoming)
        pos.needsUpdate=nor.needsUpdate=true
      },
      dispose(){geometry.dispose()}
    }
  }
  const pieces=materialize(b.solid,false)
  const panes=materialize(b.panes,true)
  const frames=new Map<string,ReturnType<typeof framing>>()
  function box(land:boolean,az:number,el:number){
    const key=[land,az,el].join('/')
    if(!frames.has(key))frames.set(key,framing(b,land?trees:undefined,az*rad,el*rad,sunVector(p.light)))
    return frames.get(key)!
  }
  let last=-1,lastSide=false
  function move(sample:Sample,deform:Warp,incoming:boolean,land:boolean) {
    const {phase,params:q}=sample
    const fraction=incoming?phase:1-phase
    group.visible=fraction>0
    if(!group.visible)return
    const smoke=flue?.(deform,phase,incoming)
    if(last===fraction&&(lastSide===incoming||fraction===1)&&garden.visible===land)return smoke
    last=fraction
    lastSide=incoming
    pieces.move(deform,phase,incoming)
    panes.move(deform,phase,incoming)
    const rocks=supports.map(({r,tie})=>{
      const {at,k}=tie(deform,phase,incoming)
      return {...r,p:at,size:scale(r.size,k)}
    })
    const props=fixtures.map(({r,tie})=>{
      const {at,k}=tie(deform,phase,incoming)
      return {...r,p:at,scale:r.scale*k}
    })
    objects.update(rocks.filter(r=>r.size[0]>0.0001),props.filter(r=>r.scale>0.0001))
    garden.visible=land
    if(!land)return smoke
    const dy=(x:number,z:number)=>x*(q.slope[0]-p.slope[0])+z*(q.slope[2]-p.slope[2])
    // Scale about each root, leaving the wind shader's authored tree pivots
    // untouched. No new material, asset fetch or random planting per frame.
    for(const {g,t} of crowns) {
      const side=Math.tanh((t.x-0.34*t.z)/4)*(incoming?1:-1)*0.117
      const k=ease(fraction,0.136+side,0.818+side)
      g.visible=k>0
      g.scale.setScalar(k)
      g.position.set(t.x*(1-k),(t.y??0)*(1-k)+dy(t.x,t.z),t.z*(1-k))
    }
    const cover=ease(fraction,0.17,0.82)
    ground.group.visible=cover>0
    if(cover>0)ground.update({
      trees:[],
      stones:original.stones.map(r=>({...r,p:[r.p[0],r.p[1]+dy(r.p[0],r.p[2]),r.p[2]],size:scale(r.size,cover)})),
      plants:original.plants.map(r=>({...r,y:r.y+dy(r.x,r.z),size:r.size*cover}))
    })
    return smoke
  }
  group.visible=false
  const radius=Math.max(13,Math.max(...b.layout.box.size)*0.84+9)
  return {
    group,box,p,move,radius,center:new Vector3(...b.layout.box.center),glazed:!!b.panes.count,
    dispose(){
      group.removeFromParent()
      pieces.dispose();panes.dispose();objects.dispose();ground.dispose()
      trees.traverse(o=>{if(o instanceof Mesh)o.geometry.dispose()})
    }
  }
}

/** Keep only the neighbours of the playhead in GPU memory. A seek binds
 * directly to its new pair; it never simulates all the designs in between. */
export function sequence(docs:readonly Design[],resources:Resources) {
  const group=new Group()
  const cache=new Map<number,ReturnType<typeof prepare>>()
  let current=0
  function get(index:number){
    let slot=cache.get(index)
    if(!slot) {
      slot=prepare(docs[index],resources)
      group.add(slot.group)
      cache.set(index,slot)
    }
    return slot
  }
  function seek(position:number,land:boolean,az:number,el:number) {
    const cursor=playhead(position,docs.length),{from,to,t}=cursor
    current=from
    for(const [i,item] of cache) {
      item.group.visible=false
      if(i!==from&&i!==to&&i!==loop(from-1,docs.length)&&i!==loop(to+1,docs.length)){
        cache.delete(i)
        item.dispose()
      }
    }
    const a=get(from),b=get(to)
    const params=interpolate(a.p,b.p,t)
    const sample={...cursor,params}
    const deform=warp(params)
    const sa=a.move(sample,deform,false,land),sb=b.move(sample,deform,true,land)
    const smoke=sa&&sa.k>(sb?.k??0)?sa:sb
    const A=a.box(land,az,el),B=b.box(land,az,el)
    const box={
      from:A.from,target:A.target.clone().lerp(B.target,t),
      width:lerp(A.width,B.width,t),height:lerp(A.height,B.height,t),
    }
    return {sample,smoke,box,glazed:(a.glazed&&t<1)||(b.glazed&&t>0),
      radius:lerp(a.radius,b.radius,t),center:a.center.clone().lerp(b.center,t)}
  }
  return {
    group,seek,
    warm(){get(loop(current+2,docs.length))},
    dispose(){for(const item of cache.values())item.dispose();cache.clear();group.removeFromParent()}
  }
}
