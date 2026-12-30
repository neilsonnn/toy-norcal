import { placeItem } from './fittings'
import {lot,section,type Design} from '../recipe'
import {pavilion,runoff} from '../envelope'
import {crown} from '../layout'
import {settle} from '../roofSurface'
import {add,lift,mix,up,type P} from '../math'
import {type Carpenter,wood,trim,shadowWood,iron,zinc,silver,steel} from '../joinery'

export const tank:Design={
  version:1,seed:6154,name:'The rain collector',family:'Round houses',
  sources:['pin-5','pin-6','tank-deck','tank-rear'],
  note:'The cooper saved the little tank for washing. A chain runs from the door hood to the last open barrel.',
  lot:{...lot,grade:4,trees:3,ferns:5},parts:[
    section('a','Water tank',{name:'Cider tank',span:4.14,depth:4.14,y:.55,turn:19,roll:4.6,pitch:-1.4,wall:4.15,
      cover:'shingle',rise:.87,ridge:-.32,eave:.372,door:'glazed',jamb:0,deck:'stoop',projection:1.04,
      window:'pane',height:.223,sill:.673,width:.98,panes:1,
      other:{
        front:{swing:23},left:{window:'lancet',sill:.18,height:.47,swing:12},
        back:{window:'grid',panes:1,sill:.28,height:.41},right:{sill:.755,height:.16},
      },
      foot:'stone',rough:.98,wear:.79,trim:.91,fitting:'none'}),
    section('b','Water tank',{name:'Bath barrel',plan:'octagon',parent:'a',dock:'right',y:0,x:-.23,z:.22,
      span:1.8,depth:1.8,wall:2.07,rise:.5,ridge:.44,turn:11,roll:-15,pitch:4,flare:.054,foot:'skids',eave:.236,
      deck:'stoop',projection:.52,door:'plank',jamb:0,entry:'front',window:'none',other:{right:{window:'diamond',height:.25,width:.93,sill:.54}},
      fitting:'none',room:'empty',wear:.8,cladding:'staves',passage:'closed'}),
  ],
}

// A second roof pitched around the curve of the drum. Every third
// shingle joint lands on a wooden knee, with a gutter along the low edge.
function rainPorch(c:Carpenter){
  const radius=c.r.span/2
  // A worn-out gutter hangs furthest out over the barrel. The opposite
  // end of the hood was cut back when the bath was added.
  const point=(angle:number,t:number):P=>{
    const end=Math.max(0,-angle*2)
    const r=radius-.02+t*(.98+.26*end-.22*angle)
    return [Math.sin(angle)*r,2.56-t*(.24+.17*end-.05*angle),Math.cos(angle)*r]
  }
  c.stage='Roof'
  const sections=12
  for(let i=0;i<=sections;i++){
    const a=(i-4.5)*.119,b=a+.119
    if(i%3===0)c.out.solid.mark('rafters',()=>{
      c.beam(lift(point(a,0),-.096),lift(point(a,.85),-.096),.099,.114,wood,up,.009)
      c.beam(lift(point(a,0),-.58),lift(point(a,.615),-.105),.084,.102,trim,up)
    })
    if(i===sections)break
    for(const [lo,hi] of [[0,.48],[.456,.84]]){
      const h=lo===0?.036:0
      const lap=[point(a,lo),point(b,lo),point(b,hi+c.hand(.035)),point(a,hi)].map(p=>lift(p,h))
      c.slab(lap,[0,.062,0],c.tint(i%4?wood:shadowWood),.006)
    }
    c.beam(point(a,.87),point(b,.87),.08,.094,zinc,up)
  }
  // The rain chain leads into a worn stave barrel sunk into the soil.
  c.stage='Details'
  const tip=point(-4.5*.119,.87),base=c.drop(tip,-.038)
  const plumb=(h:number)=>c.frame.toLocal(lift(c.world(base),h))
  c.tube(tip,plumb(.53),.019,iron,6)
  for(let i=1;i<10;i++){
    const cup=mix(tip,plumb(.64),i/10)
    c.tube(lift(cup,-.07),cup,.025,zinc,6,.067)
  }
  c.tube(base,plumb(.59),.267,wood,12,.302)
  for(const h of [.16,.46,.6])c.tube(plumb(h-.045),plumb(h),.294+.042*h,iron,12)
  c.tube(plumb(.6),plumb(.61),.26,shadowWood,12)
  // The landing widens beside the door, then turns towards the bathhouse.
  // The short runs of planking land on a dropped rim and three spliced posts.
  const a:P=[.864,-.037,radius],b:P=[.864,-.037,radius+1.04]
  const d:P=[1.64,-.113,1.215],e:P=[2.327,-.184,2.19]
  c.space.landing(c.frame,[a,d,e,b],.12)
  c.stage='Floors'
  c.out.solid.mark('decking',()=>{
    for(let i=0;i<7;i++){
      const u=i/7,v=(i+.945)/7
      c.slab([mix(a,d,u),mix(b,e,u),mix(b,e,v),mix(a,d,v)],[0,.083,0],c.tint(silver),.008)
    }
  })
  c.out.solid.mark('joists',()=>{
    for(const [from,to] of [[a,d],[b,e],[d,e]])c.beam(lift(from,-.139),lift(to,-.139),.137,.166,wood,up)
  })
  c.stage='Footings'
  c.out.solid.mark('piles',()=>{
    for(const p of [d,e]){
      const foot=c.drop(p,-.05),head=lift(p,-.078)
      c.space.support(c.frame,foot,head,.14)
      c.beam(foot,head,.14,.14,wood)
    }
  })
  c.stage='Details'
  c.out.solid.mark('rails',()=>{
    // A forked end post and a splint spliced over the broken lower rail.
    const heel=lift(e,-.203),head=add(e,[.123,.67,.126])
    c.beam(lift(b,-.203),lift(b,.81),.106,.114,wood)
    c.beam(heel,head,.129,.133,wood)
    c.beam(mix(heel,head,.58),mix(lift(b,.79),head,.77),.071,.092,wood)
    c.beam(mix(lift(b,.79),head,-.07),mix(lift(b,.79),head,1.06),.153,.094,trim,up)
    const start=lift(b,.375),stop=mix(heel,head,.59)
    c.beam(start,mix(start,stop,.6),.104,.087,wood,up)
    c.beam(lift(mix(start,stop,.43),-.052),stop,.085,.094,shadowWood,up)
    c.beam(add(mix(start,stop,.36),[.036,-.015,.053]),add(mix(start,stop,.73),[.036,-.048,.053]),.053,.128,silver,up)
  })
  placeItem(c,[1.288,-.037,2.304],.36,'bucket')
  oldBrim(c)
}

// A second run of shakes laps under the leaking side of the old roof.
// Several split tails are sistered down past the rim. Two salvaged sheets
// with turned-up seams bridge the gap where the shingles ran out.
function oldBrim(c:Carpenter){
  c.stage='Roof'
  const {center,ring}=pavilion(c.r,runoff(crown(c.r),c.r.eave))
  const reach=[.025,.17,.48,.68,.59,.43,.26,.092,.01]
  const start=13
  const station=(i:number,t:number):P=>{
    const p=ring[(start+i)%ring.length]
    const extension=reach[i]
    const lip:P=[
      p[0]*(1+extension*.4),
      p[1]-.05-extension*.38,
      p[2]*(1+extension*.4),
    ]
    return settle(c,mix(mix(p,center,.085),lip,t))
  }
  for(let i=0;i<reach.length;i++){
    const tail=station(i,1.08+c.hand(.065))
    c.out.solid.mark('rafters',()=>{
      c.beam(lift(station(i,0),-.095),lift(tail,-.101),.1,.132,c.tint(wood),up,.011)
    })
    if(i===reach.length-1)break
    const tin=i===3||i===4
    const count=tin?1:3
    for(let j=0;j<count;j++){
      const edge=(u:number,t:number)=>mix(station(i,t),station(i+1,t),u)
      const from=j/count,to=(j+1)/count,length=1+c.hand(.067)
      c.slab([edge(from,0),edge(to,0),edge(to,length),edge(from,length)],
        [0,tin?.031:.065,0],c.tint(tin?zinc:j===1?trim:wood))
      if(tin)c.beam(edge(from,0),edge(from,length),.037,.079,iron,up)
    }
    c.beam(lift(station(i,1),-.082),lift(station(i+1,1),-.082),.086,.088,shadowWood,up)
  }

  // The old one-sided roof vent got a longer, crooked cap. Tracing the
  // actual roof seam keeps even the shortest boards seated on the slope.
  const at=(t:number)=>settle(c,mix(center,ring[5],t))
  const ridge=(t:number)=>lift(at(t),.674-.586*t)
  for(let i=0;i<11;i++){
    const t=.079*i
    const seat=lift(at(t),-.074),cap=ridge(t)
    c.beam(seat,cap,.238,.476+c.hand(.036),c.tint(i%4?wood:trim))
  }
  c.beam(ridge(-.091),ridge(.49),.691,.078,zinc,up)
  c.beam(lift(ridge(.441),-.065),lift(ridge(.926),-.065),.605,.071,iron,up)
  const mouth=add(ridge(0),[-.128,-.319,0])
  c.box(mouth,.092,.602,.459,shadowWood)
  for(let i=0;i<4;i++)c.box(add(mouth,[-.065,i*.094-.115,0]),.168,.042,.5,silver)
}

function bathVent(c:Carpenter){
  c.stage='Roof'
  const p:P=[c.r.ridge*c.r.span*.325,c.r.wall+c.r.rise,0]
  c.tube(lift(p,-.104),lift(p,.197),.168,zinc,8)
  c.tube(lift(p,.19),lift(p,.28),.122,shadowWood,8)
  c.tube(lift(p,.257),lift(p,.56),.232,steel,8,.016)
  c.tube(lift(p,.55),lift(p,.598),.036,iron,6)
  // A small louvred panel beside the wash-house door.
  c.stage='Windows'
  const [a,b]=c.frame.path.slice(1,3)
  for(let i=0;i<6;i++){
    const h=.69+.067*i
    c.beam(add(lift(mix(a,b,.15),h),[.064,0,.064]),add(lift(mix(a,b,.85),h),[.064,0,.064]),.124,.052,c.tint(wood),up)
  }
}

export function finishRound(c:Carpenter){
  c.stream('round fittings')
  if(c.r.id==='a')rainPorch(c)
  if(c.r.id==='b')bathVent(c)
}
