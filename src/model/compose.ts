import { Euler } from 'three'
import { childrenOf, limits, maxRegions, lot, section, type Design, type Dock, type Family, type ModuleName, type Region, type Roof, type Light } from './recipe'
import { clamp, rad, random, type Random } from './math'
import { resolve } from './layout'
import { siteWing, sockets } from './siting'

export const number=(x:number,n=2)=>Number(x.toFixed(n))
export const newSeed=()=>Math.floor(Math.random()*999999999)
function choose<T>(list:readonly T[],r:Random) {return list[Math.floor(r()*list.length)]}
function unique(d:Design) {
  let i=1
  while(d.parts.some(p=>p.id==='r'+i))i++
  return 'r'+i
}
export function update(d:Design,id:string,delta:Partial<Region>) {
  return {...d,parts:d.parts.map(p=>p.id===id?{...p,...delta}:p)}
}
export function append(d:Design,id:string,type:ModuleName,dock:Dock,copy=false) {
  if(d.parts.length>=maxRegions)return d
  const source=d.parts.find(p=>p.id===id)!
  const newID=unique(d), free=dock==='free'
  const visual=resolve(d)
  const [x,,z]=visual.frames.get(id)!.toWorld([0,0,0])
  const part=copy?{...source,name:source.name.slice(0,78)+' copy',id:newID,hidden:false}:section(newID,type)
  const sibling=free?null:id
  const shift=free?clamp(x+(source.span+part.span)*0.5+0.82,-20,20):0
  const y=free?clamp(part.y,0.32,10):dock==='above'&&source.roof!=='none'&&source.roof!=='flat'
    ?number(Math.min(source.rise*0.33,0.71)):0
  const child={...part,dock,parent:sibling,y,x:number(shift),z:free?number(clamp(z,-20,20)):0}
  if(dock==='above') child.foot='none'
  return {...d,parts:[...d.parts,child]}
}
export function attach(d:Design,id:string,parent:string|null,dock:Dock) {
  if(parent && (childrenOf(d.parts,id).has(parent)||!d.parts.some(p=>p.id===parent)))return d
  const site=resolve(d)
  const place=site.frames.get(id)!
  const p=place.region
  if(parent&&dock!=='free'&&!site.frames.get(parent)?.visible)return d
  if(parent===p.parent&&dock===p.dock)return d
  if(!parent||dock==='free') {
    const [x,h,z]=place.toWorld([0,0,0])
    const rotation=new Euler().setFromRotationMatrix(place.matrix,'YXZ')
    return update(d,id,{parent:null,dock:'free',x:number(clamp(x,-20,20)),z:number(clamp(z,-20,20)),
      y:number(clamp(h-site.ground(x,z),0,12)),turn:number(rotation.y/rad),
      pitch:number(clamp(rotation.x/rad,-45,45)),roll:number(clamp(rotation.z/rad,-45,45))})
  }
  return update(d,id,{parent,dock,x:0,y:0,z:0,foot:dock==='above'?'none':p.dock==='above'&&p.foot==='none'?'braced':p.foot})
}
export function removePart(d:Design,id:string) {
  if(d.parts.length===1)return d
  let current=d
  for(const part of d.parts)if(part.parent===id)current=attach(current,part.id,null,'free')
  const parts=current.parts.filter(p=>p.id!==id)
  if(!parts.some(p=>!p.hidden&&!p.parent)){
    const i=parts.findIndex(p=>!p.parent)
    parts[i]={...parts[i],hidden:false}
  }
  return {...d,parts}
}
export function damage(value:number) {
  return {wear:number(clamp(value*1.79)),loss:number(clamp((value-0.38)/0.656)),gaps:number(clamp((value-0.55)/0.56)),sag:number(clamp((value-0.42)/0.72))}
}

const words=['Redwood','Albion','Windward','North fork','Hollow','Madrone','Sorrel','Headland','Alder','Raven','Sequoia','Fog line','Lichen','Moss','Tide','Gully','Mill creek','Juniper','Rain','Marten']
const names:Record<Family,string[]>={
  Cabins:['coop','hut','bunk','cabin','shed'],Compounds:['workshed','kitchen','shack','wash house'],Lookouts:['lookout','studio','hide'],
  'Round houses':['tank','drum','rotunda'],Domes:['dome','shell','observatory'],Ruins:['remains','ruin','frame'],
}
const roofs:Roof[]=['gable','cross','saltbox','lean','hip','shed','monitor','butterfly']
const windows:Light[]=['salvage','salvage','grid','pane','grid','pane','corner','lancet','circle','diamond']
export const starts=['Chicken coop','Cabin','A-frame','Pyramid','Water tank','Octagonal studio','Geodesic dome'] as const
export type Start=typeof starts[number]
export const startsByFamily:Record<Family,readonly Start[]>={
  Cabins:['Chicken coop','Cabin','A-frame','Pyramid'],
  Lookouts:['Chicken coop','Cabin','Octagonal studio'],
  Compounds:starts,
  Domes:['Geodesic dome'],
  'Round houses':['Water tank','Octagonal studio'],
  Ruins:starts,
}
const style:Record<Family,Start[]>={
  // Most starts are one found shed. Save the two tent profiles for the
  // occasional experiment, and keep the full template list in Add.
  Cabins:[...Array<Start>(15).fill('Chicken coop'),...Array<Start>(10).fill('Cabin'),'A-frame','A-frame','Pyramid'],
  Compounds:['Chicken coop','Chicken coop','Cabin','Cabin','Cabin','A-frame'],
  Lookouts:['Chicken coop','Octagonal studio','Octagonal studio','Cabin'],
  'Round houses':['Water tank','Octagonal studio','Water tank'],
  Domes:['Geodesic dome'],
  Ruins:['Octagonal studio','Chicken coop','Chicken coop','Geodesic dome','A-frame','Cabin','Water tank'],
}
/** Start from one found structure. Extend it a room at a time, usually in
 * thinner stock under a lower roof. Buildings with an upper story are rare.
 * The history of construction is independent of the degree of decay. */
export function compose(family:Family,count:number,age:number,seed:number,starter?:Start):Design {
  const r=random(seed,'plan')
  const between=(a:number,b:number)=>number(a+(b-a)*r())
  const tall=family==='Lookouts'
  const target=Math.round(clamp(count,1,7))
  const extra=starter===undefined && random(seed,'upstairs')()<0.05 && family!=='Domes'
  const rootType=starter??(extra?(family==='Round houses'?'Water tank':'Cabin'):choose(style[family],r))
  const coop=rootType==='Chicken coop'
  const main=section('a',rootType,{
    name:coop?'Original coop':rootType==='Cabin'?choose(['Tool shed','First room','Bunk','Store room'],r):rootType,
    y:tall?between(1.47,2.89):between(0.241,coop?0.89:0.61),turn:between(-14,24),
    cover:choose(['patchwork','patchwork','boards','boards','shingle','standing seam'],r),
    fitting:choose(['offcuts','offcuts','clutter','washline','lantern','cord','bench','none','none'],r),
    roll:between(-2.67,2.67),pitch:between(-1.74,1.74),stove:r()<0.55,rough:between(0.64,1),
    trim:between(0.38,0.96),floors:extra?2:1,room:choose(['sitting','sitting','workshop','bedroom'],r),
  })
  if(rootType==='Cabin'||coop){
    Object.assign(main,{roof:coop?choose(['lean','lean','shed','shed','saltbox'],r):choose(roofs,r),
      entry:r()<0.73?'front':'right',span:between(2.39,coop?3.46:4.39),depth:between(2.21,coop?3.85:4.22),wall:between(1.944,2.42),
      window:choose(windows,r),door:choose(['glazed','plank','plank','plank','pair'],r),jamb:between(0.447,0.78)*(r()<0.5?-1:1),
      panes:choose([1,2,2,3,4],r),width:between(0.62,0.921),height:between(0.45,0.67),sill:between(0.214,0.371),
      other:{back:{window:r()<0.65?'none':'pane'},left:{window:choose(['pane','grid','lancet','none'],r),width:between(0.31,0.61)}},
      plan:!coop&&r()<0.38?choose(['clipped','clipped','bay'],r):'rectangle',
      skew:between(-0.178,0.178),taper:between(-0.171,0.18),fall:between(-0.319,0.294),flare:between(-0.065,0.09),
      ridge:between(-0.264,0.281),eave:between(0.178,0.475),
      foot:tall?choose(['braced','poles','splayed'],r):choose(['poles','poles','timber','skids'],r),
      access:tall?'ladder':'steps',deck:tall?'stoop':choose(['stoop','front','none','none','none'],r),
      cladding:choose(['salvaged','salvaged','salvaged','staves','staves','shakes','batten','lap'],r),rise:between(0.463,coop?0.901:1.48)})
    if(main.plan==='rectangle'&&r()<0.572)main.corners=[[between(-0.086,0.089),between(-0.088,0.136)],[0,between(-0.143,0.074)],[0,0],[between(-0.074,0.089),0]]
  }else if(rootType==='Geodesic dome') {
    main.sides=choose([8,10,12],r)
    main.shell=choose(['crowned','crowned','2V','3V','4V'],r)
    main.cover=choose(['shingle','boards','shingle','shingle'],r)
    main.turn=between(21,59)
    main.span=main.depth=between(4.39,5.936)
    main.rise=number(main.span*between(0.436,0.636))
    main.skylights=choose([1,2,3,4],r)
    main.fitting='none'
  }else if(rootType==='Water tank'||rootType==='Octagonal studio'){
    main.span=main.depth=between(3.13,4.57)
    main.wall=between(2.015,2.524)
    main.window=choose(['lancet','grid','pane','ribbon'],r)
    main.foot=main.y>1.2?'splayed':choose(['poles','stone'],r)
    main.roof=choose(['folded','pyramid','pyramid','hip'],r)
    main.cover=choose(['shingle','boards','boards'],r)
    main.width=between(0.75,0.954)
    if(rootType==='Octagonal studio')main.skew=between(-0.124,0.124)
  }else{
    main.skew=between(-0.103,0.107)
    main.ridge=between(-0.207,0.171)
    main.fitting='none'
  }
  // A low shell normally borrows the doorway from its attached shed. When
  // it stands alone, lift the rim onto a ring of hand-cut entrance staves.
  if(target===1&&main.door==='none'){
    const h=between(1.62,1.91)
    main.rise=number(Math.max(main.rise*0.72,main.rise+main.wall-h))
    Object.assign(main,{door:'plank',entry:'front',wall:h,jamb:0,cladding:'staves',window:'none',access:'steps'})
  }
  if((coop||rootType==='Cabin') && age<0.68){
    const stock=random(seed,'window hinge')
    if(stock()<0.38)main.other.front={...main.other.front,swing:number(11+stock()*25)}
  }
  if(target>1&&(coop||rootType==='Cabin')&&random(seed,'borrowed entry')()<0.26){
    // Keep the old opening for a secondhand window. Let the new room
    // carry the entrance, including the mismatched threshold and steps.
    main.door='none'
    main.access='none'
    main.deck='none'
    main.other[main.entry]={window:'salvage',width:between(0.52,0.86),sill:between(0.25,0.42)}
  }
  if(age>0.55) {
    main.roll=number(between(-1,1)*14*age)
    main.pitch=number(between(-1,1)*6*age)
  }
  const parts=[main]
  const sources=coop?['2416','2434']:rootType==='Water tank'?['pin-5','pin-6','2430']:
    rootType==='Geodesic dome'?['pin-2','pin-3','2415']:rootType==='Octagonal studio'?['pin-8','2424','2425']:
      main.wall<1?['2429','2434']:['2418','2422','2419']
  if(target>1)sources.push('2423','2417')
  if(age>0.64)sources.push('2432')
  const description={'Chicken coop':'chicken coop',Cabin:'tool shed','A-frame':'A-frame',Pyramid:'pyramid',
    'Water tank':'water tank','Octagonal studio':'octagonal studio','Geodesic dome':'geodesic dome'}[rootType]
  const site:Design={version:1,name:choose(words,r)+' '+choose(names[family],r),seed,parts,family,
    note:'The first room is '+(/^[aeiou]/i.test(description)?'an ':'a ')+description+'.'+(target>1?' Later additions follow the original floor, each with its own siding and pitch.':''),sources,
    lot:{...lot,trees:Math.floor(between(2,4.8)),grade:between(1,tall?17:10),aspect:between(115,180),stones:Math.floor(between(2,5)),ferns:Math.floor(between(5,10))}}
  if(target>1&&main.deck==='return')main.deck='front'
  const loose=family==='Compounds'||r()<0.36
  for(let i=1;i<target;i++) {
    const id=String.fromCharCode(97+i)
    const vestibule=main.door==='none'&&i===1
    parts.push(nextRoom(site,id,r,loose,vestibule,main,sockets(parts)))
  }
  for(const p of parts)Object.assign(p,damage(clamp(age+between(-0.065,0.065)*Math.min(1,age*6))))
  return site
}

function nextRoom(site:Design,id:string,r:Random,loose:boolean,vestibule:boolean,main:Region,
  options:ReturnType<typeof sockets>,preferred?:string){
  const between=(a:number,b:number)=>number(a+(b-a)*r())
  const type:ModuleName=vestibule?'Side room':choose(['Lean-to','Lean-to','Lean-to','Window bay','Side room','Porch','Side room','Window bay','Porch','Chicken coop'],r)
  const shallow=type==='Window bay'||type==='Porch'
  const wing=section(id,type,{y:0,span:between(shallow?1.61:1.416,shallow?2.836:2.372),depth:shallow?between(1.21,1.732):between(1.782,2.713),
    rise:between(0.281,0.75),wall:between(vestibule?1.983:1.72,2.125),floors:1,foot:main.y>1.1?'braced':'poles',
    access:'none',entry:'front',deck:'none',door:'none',eave:between(0.13,0.344),stove:false,
    rough:between(0.64,1),skew:between(-0.126,0.144),taper:between(-0.131,0.169),roll:between(-2.7,2.7),
    fall:between(-0.191,0.217),cover:choose(['boards','boards','patchwork','standing seam'],r),
    fitting:choose(['bench','none','none','offcuts','none','cord'],r)})
  if(type!=='Porch') {
    wing.window=choose(['salvage','pane','grid','grid','corner','pane','lancet'],r)
    wing.width=between(0.532,0.901)
    wing.panes=choose([1,2,3,4],r)
    wing.cladding=choose(['salvaged','salvaged','staves','lap','batten'],r)
    wing.other={back:{window:'none'}}
  }
  if(vestibule)Object.assign(wing,{door:'plank',access:'steps',deck:'none',fitting:'lantern',jamb:0,rail:false})

  const proposals=options.flatMap(({parent,dock})=>{
    const lateral=dock==='left'||dock==='right'
    const sign=dock==='left'||dock==='back'?1:-1
    const priority=(parent===main?0:loose?0.3:0.94)+(dock==='back'?0.22:0)
      +(preferred ? (preferred===parent.id?0:1.45)+(dock==='front'||dock==='right'?0:0.43) : 0)
      +(main.roof==='dome'&&parent===main&&dock==='front'?4.8:0)
      +(vestibule&&dock!==(main.roof==='dome'?'left':'front')?1.72:0)
    return [0,1,2].map((pass)=>{
      const shift=between(-0.36,0.36)*(lateral?parent.depth:parent.span)*0.54
      const turn=pass===2?0:between(-1,1)*(loose?32:18)
      const depth=sign*(parent.roof==='pyramid'&&parent.wall<1?0.62:0.19+Math.abs(turn)*0.006)
      const part={...wing,parent:parent.id,dock,turn:number(turn),x:number(lateral?depth:shift),z:number(lateral?shift:depth)}
      if(shallow&&lateral) {
        part.turn=number((dock==='left'?-90:90)+turn)
        part.depth=Math.min(wing.depth,1.79)
      }
      if(type==='Lean-to'||vestibule){
        part.roof=lateral?'shed':'lean'
        if(dock==='left'||dock==='back') {
          part.turn=number((part.turn+360)%360-180)
          part.entry='back'
        }
      }
      if(vestibule)part.entry=lateral?'right':'front'
      return {part,priority:priority+r()+(pass===2?0.33:0)}
    })
  })
  const result=siteWing(site,proposals)
  const kind=random(site.seed,id+' use')
  if(vestibule)result.name='Entry shed'
  else if(type==='Window bay')result.name=choose(['Sink bay','Bed nook','Sun window','Reading bay'],kind)
  else if(type==='Side room')result.name=choose(['Wash room','Cook shed','Pantry','Bunk room'],kind)
  else if(type==='Porch')result.name=choose(['Woodshed','Covered step','Porch'],kind)
  else if(type==='Lean-to')result.name=choose(['Lean-to','Potting shed','Tool shed','Wood store'],kind)
  if(site.parts.some(p=>p.name===result.name))result.name+=' '+(site.parts.length+1)
  if(result.name==='Bed nook'||result.name==='Bunk room')result.room='bedroom'
  if(result.name==='Potting shed'||result.name==='Cook shed')result.room='workshop'
  if(!vestibule&&type!=='Porch'&&type!=='Window bay'&&kind()<0.62) {
    // The saved frame belongs to a specific wall. Give a second side
    // a different, smaller sash and leave the back for a stove or bench.
    const window=choose(['salvage','lancet','pane','grid'] as const,kind)
    result.other={...result.other,right:{window,width:number(0.35+kind()*0.39),sill:number(0.284+kind()*0.137),
      height:number(0.361+kind()*0.145),swing:kind()<0.31?number(10+kind()*27):0,offset:number(kind()*1.6-0.8),panes:kind()<0.5?1:2}}
  }
  return result
}

/** Keep everything already drawn. Take a single new room from the same
 * grammar, look for a clear wall, and prefer the selected section. */
export function extend(site:Design,preferred:string,seed:number) {
  if(site.parts.length>=maxRegions)return site
  const frames=resolve(site).active
  const visible=frames.map(f=>f.region)
  const main=visible.find(p=>!p.parent)!
  const options=sockets(visible)
  if(!options.length)return site
  const r=random(seed,'addition')
  const wing=nextRoom(site,unique(site),r,true,!visible.some(p=>p.door!=='none'),main,options,preferred)
  const old=visible.find(p=>p.id===wing.parent)!
  // Salvage has its own history, even when the extension is freshly built.
  wing.wear=number(clamp(old.wear*(0.47+r()*0.41)+r()*0.17))
  wing.loss=number(clamp(old.loss*(0.17+0.47*r())))
  wing.gaps=number(clamp(wing.loss*0.36))
  wing.sag=number(clamp(wing.loss*0.58))
  wing.trim=number(clamp(old.trim+(r()-0.28)*0.44))
  const sources=[...new Set([...site.sources,'2416','2422','2423'])].slice(0,15)
  return {...site,parts:[...site.parts,wing],sources}
}
/** Preserve connection choices and architecture while redrawing independent
 * finish, width, light, pitch and weather parameters using a new seed. */
export function variation(d:Design,seed:number):Design {
  const rand=random(seed,'variation')
  const parts=d.parts.map(p=>{
    const q={...p}
    for(const key of ['span','depth','wall','rise','eave','width','trim','wear'] as const){
      const [min,max]=limits[key]
      q[key]=number(clamp(p[key]*(0.87+rand()*0.26),min,max))
    }
    if(q.plan==='round')q.depth=q.span
    if(q.roof!=='dome'&&q.plan!=='round'&&q.plan!=='custom'){
      q.skew=number(clamp(q.skew+rand()*0.13-0.065,-0.36,0.36))
      q.taper=number(clamp(q.taper+rand()*0.12-0.06,-0.33,0.33))
      q.fall=number(clamp(q.fall+rand()*0.26-0.13,-1.3,1.3))
    }
    if(q.window!=='none'&&q.roof!=='dome'&&rand()<0.54)q.window=choose(windows,rand)
    if(roofs.includes(q.roof)&&q.wall>2&&rand()<0.42)q.roof=choose(roofs,rand)
    if(q.cladding!=='frame'&&q.cladding!=='open'&&rand()<0.5)q.cladding=choose(['salvaged','salvaged','staves','lap','batten','shakes'],rand)
    if(q.roof!=='dome')q.turn=number(clamp(q.turn+(rand()-0.5)*17,-180,180))
    return q
  })
  return {...d,seed,parts,lot:{...d.lot,grade:number(clamp(d.lot.grade+(rand()-0.5)*12,0,38))}}
}
