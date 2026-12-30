import {canopy} from './clearing'
import {bearing,ease} from './sequence'
import {clamp,lerp} from './math'
import {faces,facadeSettings,type Design,type Face,type Region,type Facade} from './recipe'
import {footprint,wallHeight} from './layout'
import {crest} from './profile'
import {batches,morphBatch,morphSeconds,throughTurn} from './houseStudies'

// Each pairing starts with the house whose joinery we want to keep. The
// optional indices match rooms in the second design to the first one's rooms.
// Missing rooms slide into the common core along their own attachment.
type Pair={name:string;ids:[number,number];match?:number[]}
export const pairs:Pair[]=[
  {name:'The last stripe',ids:[54,6]},
  {name:'The rain collector',ids:[57,5]},
  {name:'The sailmaker',ids:[58,12]},
  {name:'Three red peaks',ids:[53,3]},
  {name:'The tape room',ids:[51,35]},
  {name:'The breakfast hatch',ids:[55,9]},
  {name:'Gulch house',ids:[25,29]},
  {name:'Orbital workshop',ids:[40,47]},
  {name:'Seed exchange',ids:[52,7]},
  {name:'One more chapter',ids:[56,26]},
  {name:'Double tank',ids:[5,32]},
  {name:'Downhill shelter',ids:[8,14]},
  {name:'End wall',ids:[43,20]},
  {name:'The old coop',ids:[1,23]},
  {name:'Cut corners',ids:[10,19]},
  {name:'The back step',ids:[24,14]},
  {name:'Fallen ridge',ids:[48,22]},
  {name:'After the rains',ids:[50,4]},
  {name:'The dairy',ids:[34,17]},
  {name:'Twin drums',ids:[33,32]},
  {name:'Round window',ids:[2,23],match:[0,-1,1]},
  {name:'Salvage kitchen',ids:[13,1]},
  {name:'Upper atmosphere',ids:[42,39]},
  {name:'Binary',ids:[41,38]},
  {name:'Folding fan',ids:[36,35]},
  {name:'The seam',ids:[30,48],match:[0,-1,1]},
  {name:'Oyster shed',ids:[28,31]},
  {name:'Book shed',ids:[16,29]},
  {name:'Old Timey',ids:[15,49],match:[0,-1,-1]},
  {name:'Rain collector',ids:[11,7]},
]
// The map at a destination matches the *surviving* rooms from the previous
// leg. Keep the drum on the round tank and the stair wing on the cross roof.
type Run={name:string;ids:number[];match?:Record<number,number[]>}
export const longRuns:Run[]=[
  {name:'Ridge line',ids:[45,7,8,14,52]},
  {name:'Water towers',ids:[32,5,33],match:{33:[0,2,1]}},
  {name:'Dome workshop',ids:[47,53,40]},
  {name:'Dairy yard',ids:[17,37,43,20,34]},
  {name:'Folded lanterns',ids:[35,51,4,50]},
  {name:'Peaked roofs',ids:[12,18,58,46]},
  {name:'Double sheds',ids:[23,26,21,27,44]},
  {name:'Crossing ridges',ids:[22,48,30],match:{30:[0,2]}},
  {name:'Porch light',ids:[26,56,23,2],match:{2:[0,2]}},
]
export const studies=[...pairs,...batches,...longRuns]
export const longStart=studies.length-longRuns.length
// Each study has a unique lead design. Keep its existing kit, room map
// and duration when moving it into the opening reel.
const favorites=[7,54,34,16,15,11,14,1,10]
// Fixed roots behind the swept rooflines of all nine studies. The two
// outer trunks frame the clearing, with a gap behind the chimney.
export const batchGrove=[
  {x:-4.21,z:.58,yaw:1.72,...canopy(true,4.45)},
  {x:-4.72,z:-2.94,yaw:4.35,...canopy(false,5.21)},
  {x:-.57,z:-5.37,yaw:2.26,...canopy(true,4.54)},
  {x:2.03,z:-4.2,yaw:.54,...canopy(true,6.42)},
]
// The domes and the lantern walkway reach farther left. Set the near tree
// back once for the entire long sequence, including the transitions.
export const longGrove=batchGrove.map((tree,i)=>i?tree:{...tree,x:-4.44,z:-1.06})
export const favoriteCount=favorites.length
export const studyOrder=[
  ...favorites.map(id=>studies.findIndex(g=>g.ids[0]===id)),
  ...studies.map((_,i)=>i).filter(i=>!favorites.includes(studies[i].ids[0])),
]

// A trio is longer than a pair. Keep the fractional remainder when a
// frame spans a cut, including when the reel wraps to the first house.
export function favoriteAt(loops:readonly {seconds:number}[],index:number,elapsed:number){
  const duration=loops.slice(0,favoriteCount).reduce((total,loop)=>total+loop.seconds,0)
  let time=elapsed%duration
  while(time>=loops[index].seconds){
    time-=loops[index].seconds
    index=(index+1)%favoriteCount
  }
  return {index,time}
}
export const pairSeconds=morphSeconds
const dims=['x','y','z','span','depth','wall','skew','taper','fall','flare',
  'bulge','cap','rise','ridge','eave','projection','rough','trim','spacing'] as const
const singlePitch=(r:Region)=>r.roof==='lean'||r.roof==='shed'||r.roof==='flat'

// The tower is already turned almost 90 degrees. Change basis on its
// companion so the two long walls meet without spinning the cabin around.
function quarterTurn(r:Region):Region{
  const shift=(side:Face)=>faces[(faces.indexOf(side)+3)%4]
  const other:Region['other']={}
  for(const side of faces)other[shift(side)]=r.other[side]
  return {...r,turn:r.turn+90,span:r.depth,depth:r.span,pitch:-r.roll,roll:r.pitch,
    roof:'shed',rise:-r.rise,wall:r.wall+r.rise,entry:shift(r.entry),other}
}

// Re-express a mono-pitch as the same plane in the other room's axes.
// Rise is measured over the flared span, fall over the unflared one.
function samePitch(a:Region,b:Region):Region{
  if(!singlePitch(a)||!singlePitch(b))return b
  const roof=a.roof==='flat'?'shed':a.roof
  if(b.roof===roof)return b
  if(b.roof==='flat')return {...b,roof,rise:0}
  const rise=-b.fall*(1+b.flare),fall=-b.rise/(1+b.flare)
  const next={...b,roof,rise,fall}
  const datum=(p:Region)=>{
    const {center,half}=crest(p)
    return p.rise*(.5+center/(2*half))
  }
  next.wall+=(datum(b)-datum(next))/b.floors
  return next
}

// Keep a sixth short wall on the irregular huts as the footprint
// straightens. A slight outward bow keeps the two edges non-collinear.
function splitEdge(points:[number,number][],i:number){
  const [x,z]=points[i],[a,b]=points[(i+1)%points.length]
  points.splice(i+1,0,[(x+a)/2+(z-b)*.018,(z+b)/2+(a-x)*.018])
}
function normalized(r:Region){
  return footprint(r).map(([x,,z]):[number,number]=>[x/r.span,z/r.depth])
}

// Window shape is discrete. Close a sash into its own sill before replacing
// it. A pane that survives the change keeps moving, including its swing.
function sash(a:Facade,b:Facade,t:number,delay:number):Partial<Facade>{
  const match=a.window===b.window
  const change=.44+delay
  const q=t<change?a:b
  const amount=match?1:t<change?1-ease(t,change-.32,change):ease(t,change,change+.32)
  const height=lerp(a.height,b.height,t)
  return {window:amount<.025?'none':q.window,width:lerp(a.width,b.width,t)*Math.sqrt(amount),
    height:height*amount,sill:lerp(a.sill,b.sill,t)+height*(1-amount)*.33,
    panes:q.panes,offset:lerp(a.offset,b.offset,t),swing:lerp(a.swing,b.swing,t)*amount}
}

function sharedRoom(from:Region,to:Region,heroShell:boolean){
  const a=samePitch(from,from),b=samePitch(a,to)
  // Both tank designs have a high main cylinder. Keep its total height
  // continuous even where the drawing calls it two separate storeys.
  const profile=normalized(a),target=normalized(b)
  if(profile.length===6&&a.plan==='custom'&&target.length===4){
    splitEdge(target,2)
    splitEdge(target,1)
  }else if(profile.length===6&&target.length===5)splitEdge(target,4)
  const custom=a.plan==='custom'||a.plan!==b.plan
  const facades=faces.map(side=>[facadeSettings(a,side),facadeSettings(b,side)])
  const movesDoor=a.entry!==b.entry||a.door==='none'||b.door==='none'
  return (t:number):Region=>{
    const r={...a}
    for(const key of dims)r[key]=lerp(a[key],b[key],t)
    const q=t<.5?a:b
    r.floors=q.floors
    r.wall=lerp(wallHeight(a),wallHeight(b),t)/r.floors
    // Both roofs have the same two leaves. Hinge through a single
    // horizontal ridge before turning a valley into a peak.
    if(a.roof==='butterfly'&&b.roof==='gable'){
      const slope=lerp(-a.rise,b.rise,t)
      r.roof=slope<0?'butterfly':'gable'
      r.rise=Math.abs(slope)
    }
    for(const key of ['turn','pitch','roll'] as const)r[key]=bearing(a[key],b[key],t)
    if(custom&&profile.length===target.length){
      r.plan='custom'
      r.corners=profile.map(([x,z],j)=>[lerp(x,target[j][0],t),lerp(z,target[j][1],t)])
    }else if(a.plan==='bay'&&b.plan==='rectangle'){
      // Slide the two clipped corners toward the square corner. Leave
      // a short return so each of the six original walls keeps its ID.
      const dx=Math.min(.191,.475*r.depth/r.span)
      const dz=dx*r.span/r.depth
      const u=lerp(dx,.035,t),v=lerp(dz,.035,t)
      r.plan='custom'
      r.corners=[[-.5+u,.5],[.5-u,.5],[.5,.5-v],[.5,-.5],[-.5,-.5],[-.5,.5-v]]
    }else if(!custom&&(a.corners.length||b.corners.length)){
      r.corners=profile.map((_,i)=>[lerp(a.corners[i]?.[0]??0,b.corners[i]?.[0]??0,t),lerp(a.corners[i]?.[1]??0,b.corners[i]?.[1]??0,t)])
    }
    r.other={}
    for(const [i,side] of faces.entries()){
      const [first,second]=facades[i]
      const cladding=heroShell?first.cladding:(q.other[side]?.cladding??a.cladding)
      r.other[side]={...sash(first,second,t,i*.038),cladding}
    }
    Object.assign(r,sash(a,b,t,0))
    const amount=movesDoor?1-ease(t,.14,.46)+ease(t,.54,.86):1
    r.entry=q.entry
    r.door=amount<.08?'none':q.door
    r.doorScale=amount
    r.jamb=movesDoor?q.jamb:lerp(a.jamb,b.jamb,t)
    const reach=a.deck===b.deck?1:1-ease(t,.09,.48)+ease(t,.52,.91)
    r.deck=reach<.09?'none':q.deck
    r.projection*=reach
    r.rail=q.rail&&reach>.6
    r.access=amount<.5?'none':q.access
    r.fitting=t<.24?a.fitting:t>.76?b.fitting:'none'
    r.stove=q.stove
    return r
  }
}

// Move the attached room through the host wall. Most of the travel is
// horizontal. A roof lantern instead descends vertically into the room.
function retract(r:Region,host:Region,root:Region,amount:number):Region{
  const k=1-amount,lantern=r.foot==='none'&&r.y>host.y+1
  const other:Region['other']={}
  for(const face of faces)other[face]={...r.other[face],window:amount<.43?'none':facadeSettings(r,face).window,
    width:facadeSettings(r,face).width*ease(amount,.42,.86)}
  return {...r,other,
    x:root.x+(r.x-host.x)*(lantern?1:amount),
    z:root.z+(r.z-host.z)*(lantern?1:amount),
    y:root.y+(r.y-host.y)*amount+(lantern?.15*k:0),
    span:r.span*(1-.42*k),depth:r.depth*(1-.42*k),eave:r.eave*amount,
    rise:r.rise*(1-.84*k),wall:lerp(Math.min(.8,r.wall),r.wall,amount),
    fitting:amount<.86?'none':r.fitting,room:amount<.8?'empty':r.room,
    deck:amount<.35?'none':r.deck,projection:r.projection*ease(amount,.3,.93),
    access:amount<.76?'none':r.access,stove:r.stove&&amount>.76,
    door:amount<.61?'none':r.door,doorScale:ease(amount,.56,.93),
    foot:amount<.32?'none':r.foot,passage:amount<.45?'closed':r.passage}
}

export function morphPair(pair:Pair,a:Design,b:Design){
  const [first]=pair.ids
  const core=a.parts[0],target=b.parts[0]
  const joins=pair.match??a.parts.map((_,i)=>i<b.parts.length?i:-1)
  const retained=[51,53,58].includes(first)
  const matched=a.parts.map((r,i)=>{
    const end=b.parts[joins[i]]
    if(!end)return
    return sharedRoom(r,first===54?quarterTurn(end):end,retained)
  })
  const extras=b.parts.filter((_,j)=>!joins.includes(j)).map(room=>
    a.parts.some(old=>old.id===room.id)?{...room,id:'new-'+room.id}:room)
  function pose(t:number):Design{
    if(t<=0)return a
    const root=matched[0]!(t)
    const change=first===55?.4:first===56?.37:.5
    const parts=[root]
    for(let i=1;i<a.parts.length;i++){
      const move=matched[i]
      if(move)parts.push(move(t))
      else {
        const room=a.parts[i],amount=1-ease(t,.04+(i-1)*.14,.78+(i-1)*.12)
        if(amount>.045)parts.push(retract(room,core,root,amount))
      }
    }
    for(const r of extras){
      const amount=ease(t,.16,.96)
      if(amount>.045)parts.push(retract(r,target,root,amount))
    }
    // Custom folded, pyramid and dome carpentry follows its own frame.
    // Release independent hero fittings before their landing disappears.
    if(!retained&&first>=51){
      for(const r of parts)r.detailReach=1-ease(t,.05,change)
    }
    return {...a,name:!retained&&t>=change?b.name:a.name,parts}
  }
  const seconds=pairSeconds
  const sample=(time:number,continuous=false)=>{
    const phase=clamp(time/seconds)
    return pose(continuous?throughTurn(phase):.5-.5*Math.cos(phase*Math.PI))
  }
  // The tilted bridge swings beyond both end poses during retraction.
  const stops=[a,pose(1)]
  if(first===50)stops.push(pose(.5))
  return {sample,seconds,stops}
}

// Keep each cut as the literal start of the next morph. Restarting from the
// catalogue here would switch seed, roof kit and board layout at every join.
function chain(run:Run,house:(n:number)=>Design){
  const first=run.ids[0],stops=[house(first)]
  const legs=run.ids.slice(1).map(id=>{
    const pair=morphPair({name:run.name,ids:[first,id],match:run.match?.[id]},stops.at(-1)!,house(id))
    stops.push(pair.stops[1])
    return pair
  })
  const seconds=legs.length*pairSeconds
  function sample(time:number,continuous=false){
    if(time<=0)return stops[0]
    if(time>=seconds)return stops.at(-1)!
    const phase=time/pairSeconds,index=Math.min(legs.length-1,Math.floor(phase))
    return legs[index].sample((phase-index)*pairSeconds,continuous)
  }
  return {seconds,stops,sample}
}

export function makeStudy(index:number,house:(n:number)=>Design){
  if(index>=longStart)return chain(longRuns[index-longStart],house)
  const group=studies[index]
  if(index<pairs.length)return morphPair(pairs[index],house(group.ids[0]),house(group.ids[1]))
  return morphBatch(group.ids.map(house))
}
