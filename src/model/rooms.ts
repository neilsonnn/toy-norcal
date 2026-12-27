import {authored as library} from './library'
import {section,lot,type Design} from './recipe'
export const sliders=[
  ['dome','Dome slide',-1.85,1.85],['wing','Workshop slide',-1.9,1.9],
  ['width','Workshop width',1.75,4.1],['wall','Wall height',2.17,3.45],
  ['roof','Clerestory rise',.78,2.15],['workshop','Workshop height',1.7,6],['sash','Window width',.22,.96],['grade','Hill grade',1,18]
] as const
export type RoomPins=Partial<Record<typeof sliders[number][0],number>>

// Animate the inputs of a single graph. No replacement templates or seed
// changes, and the saved frame is a regular version 1 document.
export function threeRooms(t:number,pins:RoomPins={}){
  const a=t*2*Math.PI,p=Math.cos(a),q=Math.sin(a),v=Math.sin(2*a+.64)
  const values={dome:1.4*p+.22*v,wing:-.61-.75*Math.cos(2*a)+1.41*q,width:2.78-.36*v,wall:2.83+.16*q,
    roof:1.49+.18*v,workshop:2.03+1.72*(1-p),sash:.78+.11*q,grade:8-4*v,...pins}
  const main=section('m','Cabin',{name:'Clerestory',span:3.78,depth:4.1,y:.71,wall:values.wall,roof:'monitor',
    rise:values.roof,ridge:-.1+.21*p,cover:'boards',cladding:'staves',window:'corner',panes:3,width:.88,
    height:.64,sill:.23,door:'plank',jamb:-.75,access:'steps',stove:true,eave:.31,skew:.018})
  const dome=section('d','Geodesic dome',{name:'Shingled dome',parent:'m',dock:'left',y:0,x:.02,z:values.dome,
    span:4.4,depth:4.4,wall:1.78,rise:1.78-.14*q,bulge:.036,stove:false,turn:18})
  const wing=section('r','Side room',{name:'Workshop',parent:'m',dock:'right',y:0,x:-.09,z:values.wing,
    span:values.width,depth:3.15,roof:'flat',rise:.08,wall:values.workshop,cover:'boards',eave:.19,cladding:'salvaged',
    window:'corner',sill:.22,height:.64,panes:3,width:values.sash,foot:'braced',turn:3*q,
    fitting:'bench',room:'workshop'})
  const design:Design={version:1,name:'Three rooms on a hill',family:'Compounds',note:'Sliding additions around a clerestory.',
    sources:['2415','2419','2426'],seed:2416,parts:[main,dome,wing],lot:{...lot,trees:2,stones:5,ferns:7,grade:values.grade}}
  return {design,values}
}
export const originalRooms=threeRooms(0).design
export const originalCoop=library[0]

// One slow expansion and one pass along the shared wall. Keep the existing
// skew, posts, grade, roof pitches and salvaged sashes throughout the cycle.
function coopAt(t:number):Design {
  const a=(t%1)*Math.PI*2
  const stretch=(1-Math.cos(a))/2, slide=Math.sin(a)
  const [coop,shed]=originalCoop.parts
  return {...originalCoop,parts:[
    {...coop,span:coop.span+.28*stretch,depth:coop.depth-.15*stretch,
      taper:coop.taper-.08*stretch,wall:coop.wall+.04*stretch},
    {...shed,z:shed.z+.48*slide,x:shed.x+.07*stretch,
      span:shed.span+.20*stretch,wall:shed.wall+.07*stretch},
  ]}
}
// Only continuous inputs vary. Discrete choices like cut patterns and the
// number of panes belong to the construction of the study.
export const channels=['x','y','z','turn','roll','pitch','span','depth','skew','taper','wall','flare',
  'rise','ridge','bulge','cap','fall','eave','sill','width','height','offset','swing','jamb',
  'projection','spacing','trim','rough','wear','sag','loss','gaps'] as const

// Only untouched controls follow the motion. The notebook stores the
// editable recipe and the clock is applied purely at display/export time.
export function movingRooms(base:Design,t:number):Design{
  const coop=base.parts.some(p=>p.id==='a'||p.id==='b')
  const original=coop?originalCoop:originalRooms
  const sample=coop?coopAt(t):threeRooms(t).design
  const parts=base.parts.map(part=>{
    const initial=original.parts.find(p=>p.id===part.id)
    const moving=sample.parts.find(p=>p.id===part.id)
    if(!initial||!moving)return part
    const result={...part}
    for(const key of channels)if(part[key]===initial[key])result[key]=moving[key]
    return result
  })
  const site=!coop&&base.lot.grade===originalRooms.lot.grade?{...base.lot,grade:sample.lot.grade}:base.lot
  return {...base,parts,lot:site}
}

export function editRooms(base:Design,visible:Design,edited:Design):Design{
  const parts=edited.parts.map(part=>{
    const old=base.parts.find(p=>p.id===part.id)
    const shown=visible.parts.find(p=>p.id===part.id)
    if(!old||!shown)return part
    if(part===shown)return old
    const result={...part}
    for(const key of channels)if(part[key]===shown[key])result[key]=old[key]
    return result
  })
  const site=edited.lot.grade===visible.lot.grade?{...edited.lot,grade:base.lot.grade}:edited.lot
  return {...edited,parts,lot:site}
}
