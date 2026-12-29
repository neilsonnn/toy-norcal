import { placeItem } from './fittings'
import { type Carpenter, type Surface, iron, shadowWood, silver, trim, wood } from '../joinery'
import { add, axisZ, lerp, lift, up, type P } from '../math'
import { lot, section, type Design } from '../recipe'
import { pointOnWall } from '../openings'
import { divisions, wallTop } from '../profile'

export const garden:Design={
  version:1,name:'Seed exchange',family:'Cabins',seed:6157,sources:['2426','2427','2422'],
  note:'The roof runs long over the sleeping nook. Four mismatched sashes lean out over a screen door and a row of seedlings. An old six-light window vents the crooked peak.',
  lot:{...lot,grade:4,trees:2,stones:3,ferns:8},
  parts:[
    section('b','Cabin',{name:'The glass end',turn:12,span:4.26,depth:3.33,wall:2.14,rise:1.87,
      roof:'gable',ridge:.383,fall:.119,flare:.176,roll:-2.78,pitch:-1.6,
      cover:'patchwork',eave:.235,cladding:'staves',foot:'skids',y:.33,spacing:4.46,
      door:'glazed',jamb:-.08,window:'grid',width:.84,height:.69,sill:.21,panes:6,room:'workshop',rough:.98,
      other:{front:{cladding:'frame',window:'none'},left:{window:'salvage',width:.52,sill:.35,height:.47},
        back:{cladding:'salvaged',window:'circle',width:.33,height:.55}}}),
    section('a','Lean-to',{name:'Sleeping alcove',dock:'left',parent:'b',x:.26,z:-.24,y:0,turn:-13,span:1.84,
      depth:2.42,roof:'lean',rise:.97,fall:.18,roll:3.15,flare:-.062,wall:1.86,cladding:'shakes',window:'pane',foot:'stone',
      other:{front:{swing:32},left:{window:'grid',panes:2}},room:'bedroom',fitting:'none',stove:true}),
  ]
}

// The front wall is a timber frame. Fit the salvaged sashes between its
// actual posts and door, leaving the glass entirely below the roof line.
function seedHouse(c:Carpenter){
  const door=c.frame.entry!
  if(!door.active)return
  const {edge,left,right}=door
  const P=pointOnWall(c.r,edge),run=edge.len
  const ivory:Surface=[.56,0,.70],ash:Surface=[.32,0,.73]
  const rail=(a:number,b:number,y:number,w:number,s=trim)=>c.beam(P(a,y,.067),P(b,y,.067),w,.104,c.tint(s),axisZ,.006)
  c.stream('salvaged greenhouse')
  c.stage='Structure'
  rail(-.04,run+.04,door.h,.128)
  for(const [l,r,paint] of [[.06,left-.055,false],[right+.055,run-.06,true]] as const){
    const sill=paint?.455:.306,stile=paint?wood:ash
    const split=lerp(l,r,paint?.59:.39)
    c.stage='Cladding'
    for(let i=0;i<6;i++){
      const a=lerp(l,r,i/6),b=lerp(l,r,(i+1)/6),low=-.064+c.hand(.061),d=.071+c.hand(.021)
      c.slab([P(a,low,d),P(b-.009,low+c.hand(.032),d),P(b-.009,sill,d),P(a,sill,d)],
        [0,0,.105],c.tint(wood,.35),.006)
    }
    c.stage='Windows'
    rail(l-.051,r+.05,sill,.11)
    c.casing(paint,()=>{
      for(const x of [l,split,r]){
        c.beam(P(x,sill,.082),P(x,door.h,.082),x===split?.112:.073,.094,c.tint(stile),axisZ,.008)
      }
      for(const [a,b] of [[l,split],[split,r]]){
        const top=door.h-.042,wide=b-a>.82
        c.pane([P(a,sill,.035),P(b,sill,.035),P(b,top,.035),P(a,top,.035)],axisZ)
        c.muntins(()=>{
          if(wide){
            const x=(a+b)*.5
            c.beam(P(x,sill,.056),P(x,top,.056),.036,.055,stile)
          }
          for(const t of wide?[.328,.665]:[.56,.792])rail(a,b,lerp(sill,top,t),.039,stile)
        })
      }
    })
  }

  // Worn white strips face the old door, preserving the original knob.
  for(const x of [left+.085,right-.085])
    c.beam(P(x,.065,.03),P(x,door.h-.089,.03),.079,.06,c.tint(ivory))
  for(const h of [.124,door.h*.32,door.h-.17])rail(left+.05,right-.05,h,.086,ivory)
  c.muntins(()=>{
    for(const t of [1/3,2/3])rail(left+.07,right-.07,lerp(door.h*.32,door.h-.17,t),.045,ivory)
  })

  // A six-light top-hung vent lets the day's heat escape. Keep the
  // triangular side lights and the small pane above the hinge fixed.
  // Cut each jamb against the same elevation of the unequal rafters.
  // This keeps the six-light sash level when the ridge moves off centre.
  const ridge=divisions(c.r,edge)[1],y=door.h+.05
  const peak=wallTop(c.r,edge,ridge)-.085,head=peak-.604
  const jamb=(x:number)=>lerp(ridge,x,(peak-head)/(peak-wallTop(c.r,edge,x)+.085))
  const a=jamb(0),b=jamb(run)
  const pane=(...points:P[])=>c.pane(points,axisZ)
  const joint=a*.604,h=wallTop(c.r,edge,joint)-.088,foot=joint-.131
  pane(P(.04,y),P(foot,y),P(joint,h))
  pane(P(foot,y),P(a,y),P(a,head),P(joint,h))
  c.beam(P(foot,y,.044),P(joint,h+.052,.044),.074,.089,trim,axisZ,.008)
  pane(P(b,head),P(b,y),P(run-.04,y))
  pane(P(a,head),P(b,head),P(ridge,peak))
  for(const x of [a,b])c.beam(P(x,y,.043),P(x,head+.05,.043),.097,.146,wood)
  rail(a,b,head,.076)
  const angle=.47
  const vent=(u:number,t:number)=>{
    const d=(head-y)*t
    return P(lerp(a+.044,b-.044,u),head-d*Math.cos(angle),.11+d*Math.sin(angle))
  }
  pane(vent(0,1),vent(1,1),vent(1,0),vent(0,0))
  for(const u of [0,1]){
    c.beam(vent(u,0),vent(u,1),.066,.062,ivory)
    c.beam(P(lerp(a,b,u),y+.15,.08),vent(u,.91),.033,.042,iron)
  }
  for(const t of [0,1])c.beam(vent(0,t),vent(1,t),.068,.074,c.tint(ivory))
  c.muntins(()=>{
    for(const u of [1/3,2/3])c.beam(vent(u,0),vent(u,1),.041,.044,ivory)
    c.beam(vent(0,.5),vent(1,.5),.043,.046,ivory)
  })

  // Two offcuts in the old window sill form the potting shelf.
  c.stage='Structure'
  const z=P(run,.401)[2]
  for(const x of [.87,1.87]){
    const top:P=[x,.401,z+.515]
    c.beam(c.drop(top,-.035),top,.086,.092,wood)
    c.beam([x,.376,z],top,.088,.106,trim,up)
  }
  for(const dz of [.207,.452])c.box([1.36,.449,z+dz],1.426,.066,.23,c.tint(silver))
  c.stage='Details'
  // Empty the nursery with the greenhouse. The rim, soil and shoots
  // leave together with the glass instead of failing as loose lumber.
  c.muntins(()=>{
    for(const [i,x] of [.897,1.282,1.568,1.833].entries()){
      const h=[.292,.18,.167,.215][i]
      const p:P=[x,.481,z+.31+c.hand(.06)]
      c.tube(p,lift(p,h),h*.36,trim,8,h*.56)
      c.tube(lift(p,h-.048),lift(p,h),h*.63,silver,8)
      c.tube(lift(p,h),lift(p,h+.006),h*.49,shadowWood,8)
      if(i===0||i===3){
        const shoot=lift(p,h+.13)
        c.beam(lift(p,h),shoot,.022,.022,shadowWood)
        for(const dx of [-1,1]){
          const mid=add(shoot,[dx*.083,.058,0])
          c.slab([shoot,add(mid,[0,0,-.056]),add(mid,[dx*.069,.044,0]),add(mid,[0,0,.056])],
            [0,.017,0],shadowWood)
        }
      }else c.beam(lift(p,h),add(lift(p,h+.19),[.049,0,-.034]),.048,.017,silver)
    }
  })
  placeItem(c,c.drop([-.98,0,z+.42]),.45,'bucket',.4)
}

export function finishGarden(c:Carpenter){
  if(c.r.id==='b')seedHouse(c)
}
