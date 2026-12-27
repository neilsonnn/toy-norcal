import {lot,section,type Design} from './recipe'

// The tank, low link and washroom read most clearly in the old rear photograph.
// Keep a single occupied floor and set the short roof vent into the tank cap.
const first:Design={
  version:1,name:'Round cabin',family:'Round houses',seed:561,
  sources:['pin-5','pin-6','tank-rear','tank-deck'],
  note:'Two old tanks share a porch. A plank door opens between the curved walls, under the low tin roof.',
  lot:{...lot,grade:4,aspect:171,trees:3,stones:3,ferns:7},
  parts:[
    section('a','Water tank',{name:'Cistern',x:-1.68,z:.42,y:.51,turn:14,
      span:5.14,depth:5.14,wall:3.54,rise:.87,eave:.36,foot:'stone',
      door:'none',deck:'none',access:'none',fitting:'none',room:'sitting',
      window:'lancet',width:.94,sill:.22,height:.58,other:{right:{window:'none'},back:{window:'pane',height:.28,sill:.55}},
      wear:.86,rough:.88}),
    section('b','Lean-to',{name:'Porch',parent:'a',dock:'right',x:-.18,y:0,z:.14,
      span:1.95,depth:2.36,wall:2.08,skew:-.038,taper:.026,roof:'lean',rise:.48,fall:-.08,
      eave:.31,cover:'standing seam',cladding:'salvaged',room:'empty',door:'plank',jamb:-.42,
      deck:'front',projection:.87,rail:true,fitting:'lantern',window:'pane',width:.87,
      height:.38,sill:.4,other:{left:{window:'none'},right:{window:'none'}}}),
    section('c','Water tank',{name:'Washroom',parent:'b',dock:'right',x:-.18,y:0,z:-.27,
      plan:'octagon',sides:8,span:2.18,depth:2.18,wall:2.04,rise:.52,eave:.22,
      door:'none',deck:'none',access:'none',fitting:'none',room:'empty',foot:'stone',
      window:'pane',width:.76,sill:.36,height:.4,other:{front:{window:'diamond'},left:{window:'none'}},
      rough:.77,wear:.69}),
    section('d','Tall monitor',{name:'Roof vent',parent:'a',dock:'above',x:.93,y:.09,
      span:2.68,depth:1.22,wall:.4,rise:.65,eave:.11,cladding:'staves',cover:'boards',
      window:'none',door:'none',access:'none',room:'empty'}),
  ],
}

const [tank,porch,wash,vent]=first.parts
const second:Design={...first,parts:[
  {...tank,span:5.58,depth:5.58,wall:2.46,rise:.76,eave:.51,height:.55,sill:.29},
  {...porch,span:3.25,depth:2.85,z:.47,rise:.36,eave:.52,projection:1.32,jamb:-.58},
  {...wash,span:2.42,depth:2.42,z:-.46,wall:2.17,rise:.38,eave:.31},
  {...vent,x:1.02,span:2.91,wall:.31,rise:.57},
]}
const third:Design={...first,parts:[
  {...tank,span:5.25,depth:5.25,wall:2.72,rise:.95,eave:.31,height:.62,sill:.19},
  {...porch,span:2.22,depth:2.61,z:.23,rise:.65,eave:.35,projection:.98},
  {...wash,span:3.69,depth:3.69,z:.23,wall:2.84,rise:.86,eave:.34,height:.46,sill:.29},
  {...vent,x:.91,span:2.66,wall:.41,rise:.68},
]}

export const roundStudy={names:['Cistern','Long porch','Twin drums'],poses:[first,second,third]} as const
