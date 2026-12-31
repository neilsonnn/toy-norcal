import { placeItem } from './fittings'
import { type Carpenter, shadowWood, silver, trim, wood } from '../joinery'
import { add, lift, up, type P } from '../math'
import { lot, section, type Design } from '../recipe'
import { pointOnWall } from '../openings'

export const garden:Design={
  version:1,name:'Seed exchange',family:'Cabins',seed:6157,sources:['2426','2427','2422'],
  note:'The roof runs long over the sleeping nook. Four mismatched sashes lean out over a screen door and a row of seedlings. An old six-light window vents the crooked peak.',
  lot:{...lot,grade:4,trees:2,stones:3,ferns:8},
  parts:[
    section('b','Cabin',{name:'The glass end',turn:12,span:4.26,depth:3.33,wall:2.14,rise:1.87,
      roof:'gable',ridge:.383,fall:.119,flare:.176,roll:-2.78,pitch:-1.6,
      cover:'patchwork',eave:.235,cladding:'staves',foot:'skids',y:.33,spacing:4.46,
      door:'glazed',jamb:-.08,window:'grid',width:.84,height:.69,sill:.21,panes:6,room:'workshop',rough:.98,
      other:{front:{cladding:'frame',window:'greenhouse'},left:{window:'salvage',width:.52,sill:.35,height:.47},
        back:{cladding:'salvaged',window:'circle',width:.33,height:.55}}}),
    section('a','Lean-to',{name:'Sleeping alcove',dock:'left',parent:'b',x:.26,z:-.24,y:0,turn:-13,span:1.84,
      depth:2.42,roof:'lean',rise:.97,fall:.18,roll:3.15,flare:-.062,wall:1.86,cladding:'shakes',window:'pane',foot:'stone',
      other:{front:{swing:32},left:{window:'grid',panes:2}},room:'bedroom',fitting:'none',stove:true}),
  ]
}

export function finishGarden(c:Carpenter){
  const door=c.frame.entry!
  if(!door.active||c.r.other.front?.window!=='greenhouse')return
  const P=pointOnWall(c.r,door.edge),run=door.edge.len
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
