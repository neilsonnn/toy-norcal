import type {Placement} from '../autoroad/layout'
import {walks} from './access'
import {enclosure,runoff} from './envelope'
import {gradeVector,resolve,wallHeight,type Layout} from './layout'
import {restored} from './lifetime'
import {add,at,lift,unit,type P} from './math'
import {axisOf,roofAt} from './profile'
import {lot,section,type Design,type Lot} from './recipe'

export type SharedSite=ReturnType<typeof sharedSite>&{
  fixedTrees?:readonly Placement[]
  fixedFrame?:{y:number;width:number;height:number}
}

type SiteSettings=Lot&{seed:number;width:number;depth:number}
export const sharedSiteSettings:SiteSettings={
  ...lot,seed:2416,width:4.5,depth:4,grade:3,aspect:158,trees:4,ferns:10,
}

// Carry each assembly onto the new grade in one rigid translation. Separate
// roots store their height above the original slope, not a shared elevation.
// Preserve the lowest clearance so downhill extensions stay joined on the lot.
function place(doc:Design,site:Lot):Design{
  const source=resolve(doc),[cx,,cz]=source.box.center
  const [dx,,dz]=gradeVector(site)
  const ground=(x:number,z:number)=>dx*x+dz*z
  let before=Infinity,after=Infinity
  for(const f of source.active)for(const [x,y,z] of f.base){
    before=Math.min(before,y-source.ground(x,z))
    after=Math.min(after,y-ground(x-cx,z-cz))
  }
  const placed=structuredClone(doc)
  placed.lot={...site}
  for(const r of placed.parts){
    if(r.parent&&r.dock!=='free')continue
    const origin=source.frames.get(r.id)!.toWorld([0,0,0])
    r.x-=cx
    r.z-=cz
    r.y=origin[1]+before-after-ground(r.x,r.z)
  }
  return placed
}

// Use the same roof outlines as the cutters and the same approach runs
// as the planting field. No planks, panes or renderer objects are built.
function collect(layout:Layout,out:number[]){
  const pad=([x,y,z]:P,r:number,h:number)=>{
    for(const dx of [-r,r])for(const dz of [-r,r]){
      out.push(x+dx,y-h,z+dz,x+dx,y+h,z+dz)
    }
  }
  for(const f of layout.active){
    const r=f.region,{cells,facets}=enclosure(f)
    for(const poly of [...cells,...facets])for(const p of poly)pad(f.toWorld(p),.23,.3)
    if(r.roof==='dome'&&r.shell==='crowned'){
      const hood=Math.min(r.span,r.depth)*.065+r.eave*.79
      for(const p of f.path.slice(0,r.skylights)){
        const tip=add(at(p,wallHeight(r)+r.rise*.73),unit(p),hood)
        pad(f.toWorld(tip),.36,.37)
      }
    }
    if(r.stove&&r.roof!=='none'){
      const p:P=r.skylights>0
        ?axisOf(r)===0?[-r.span*.119,0,-r.depth*.391]:[-r.span*.392,0,-r.depth*.109]
        :[-r.span*.21,0,-r.depth*.17]
      const h=wallHeight(r)
      const top:P=r.roof==='dome'?[r.ridge*r.span*.26,h+r.rise+.87,0]:
        at(p,1.25+(['hip','pyramid','folded'].includes(r.roof)?h+r.rise*.61:roofAt(r,p)))
      pad(f.toWorld(top),.2,.12)
    }
    const balcony=r.deck==='balcony'?Math.max(.73,r.wall-.038):0
    const rim=r.deck==='none'?f.path:runoff(f.path,r.projection)
    for(const p of rim){
      const [x,y,z]=f.toWorld(lift(p,balcony))
      const ground=layout.ground(x,z)
      const spread=r.foot==='splayed'?Math.max(0,y-ground)*.25:0
      pad([x,ground,z],.35+spread,.28)
      pad([x,y,z],.25,r.rail?.98:.4)
    }
  }
  for(const {x,z,u,v} of walks(layout))pad([x+u,layout.ground(x+u,z+v)+.32,z+v],.69,.65)
}

export function sharedSite(docs:readonly Design[],overrides:Partial<SiteSettings>={}){
  const {seed,width,depth,...site}={...sharedSiteSettings,...overrides}
  const reference:Design={
    version:1,name:'Clearing',family:'Cabins',note:'',sources:[],seed,lot:site,
    parts:[section('lot','Cabin',{span:width,depth,door:'none',access:'none',window:'none',roof:'none'})]
  }
  const placements=new Map<Design,Design>()
  const points:number[]=[]
  for(const doc of docs){
    const placed=place(doc,site)
    placements.set(doc,placed)
    collect(resolve(restored(placed)),points)
  }
  if(!points.length)collect(resolve(reference),points)
  return {placements,reference,bounds:new Float32Array(points)}
}
