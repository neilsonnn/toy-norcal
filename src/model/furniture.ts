import {type Carpenter,type Surface,iron,steel,wood,light,zinc,silver,shadowWood,trim} from './joinery'
import {add,at,cross,lift,mix,up,type P} from './math'

const enamel:Surface=[.67,.05,.36],wool:Surface=[.42,0,.735],canvas:Surface=[.75,0,.74]
const charcoal:Surface=[.032,.39,.61],ash:Surface=[.21,.04,.72]

// Every piece is assembled in a wall-aligned frame. The positive Z edge
// faces into the room, even on a diagonal wall or a polygonal tank.
export function bench(c:Carpenter,base:P,front:P){
  const across=cross(up,front)
  const point=(x:number,y:number,z:number)=>lift(add(add(base,across,x),front,z),y)
  function board(x:number,y:number,z:number,w:number,h:number,d:number,s:Surface=wood,b=.005){
    c.beam(point(x-w/2,y,z),point(x+w/2,y,z),d,h,s,up,b)
  }
  function pot(x:number,y:number,z:number,r:number,h:number,s:Surface){
    c.out.solid.bind(()=>{
      const a=point(x,y,z)
      c.tube(a,lift(a,h*.75),r*.69,s,9,r)
      c.tube(lift(a,h*.74),lift(a,h),r,s,9,r*.79)
      c.tube(lift(a,h-.014),lift(a,h+.006),r*.91,s,9)
      c.tube(lift(a,h+.005),lift(a,h+.008),r*.69,shadowWood,9)
    })
  }
  function kettle(x:number,y:number,z:number,s=iron){
    c.out.solid.bind(()=>{
      const p=point(x,y,z)
      pot(x,y,z,.091,.124,s)
      c.tube(lift(p,.118),lift(p,.14),.079,zinc,9,.052)
      c.tube(lift(p,.14),lift(p,.16),.019,charcoal)
      c.tube(point(x+.063,y+.042,z),point(x+.154,y+.145,z),.031,s,7,.014)
      for(let j=0;j<8;j++){
        const hook=(i:number)=>point(x+.086*Math.cos(i*Math.PI/8),y+.105+.139*Math.sin(i*Math.PI/8),z)
        c.tube(hook(j),hook(j+1),.009,charcoal,5)
      }
    })
  }
  function books(x:number,y:number,z:number,n:number){
    for(let j=0;j<n;j++){
      const h=.21+c.hand(.052),w=.051+c.hand(.014),p=point(x+.057*j,y,z)
      const s=[silver,canvas,shadowWood,ash,trim][(j+c.seed)%5]
      c.beam(p,add(lift(p,h),across,j===n-1?.069:c.hand(.013)),w,.146,s,front,.004)
      c.beam(add(p,front,.075),add(lift(p,.021),front,.075),w,.009,wool,front)
    }
  }
  return {c,base,front,across,point,board,pot,kettle,books}
}
type Shop=ReturnType<typeof bench>

export function stove({c,point:p,board,kettle,front,base}:Shop,vent:P){
  // Cast-iron firebox on short legs, set on two slate slabs.
  for(const x of [-.173,.173])board(x,.026,.039,.341,.052,.708,ash,.009)
  c.out.solid.bind(()=>{
    for(const x of [-.194,.194])for(const z of [-.152,.152]){
      c.tube(p(x,.051,z),p(x*.88,.205,z*.87),.029,iron,6,.043)
    }
    board(0,.179,0,.49,.057,.406,iron)
    if(c.seed%3===1){
      c.tube(p(0,.167,0),p(0,.627,0),.226,charcoal,10,.201)
      for(const h of [.216,.58])c.tube(p(0,h,0),p(0,h+.026,0),h<.4?.24:.221,zinc,10)
      c.tube(p(0,.616,0),p(0,.662,0),.253,iron,10)
    }else{
      board(0,.405,0,.459,.44,.387,charcoal,.023)
      board(0,.639,0,.523,.044,.436,iron,.012)
    }
    board(0,.46,.19,.384,.26,.04,iron,.014)
    board(0,.46,.216,.33,.196,.019,charcoal)
    c.out.solid.mark('embers',()=>{
      board(0,.449,.229,.278,.143,.012,[.21,.2,.52])
      for(let i=0;i<10;i++){
        const x=-.121+.027*i,h=.053+c.hand(.027)
        c.tube(p(x,.384,.238),p(x+c.hand(.014),.407+h,.237),.019,light,5,.002)
      }
    })
    for(let i=-2;i<=2;i++)board(.052*i,.45,.255,.009,.164,.013,iron)
    for(let i=-1;i<=1;i++)c.beam(p(i*.081-.053,.407,.248),p(i*.081+.056,.429+c.hand(.015),.248),.019,.012,charcoal,front)
    board(0,.267,.202,.357,.075,.042,zinc)
    for(let j=-3;j<=3;j++)board(j*.04,.269,.228,.018,.044,.018,charcoal)
    c.tube(p(.164,.46,.202),p(.164,.46,.29),.017,steel)
    c.tube(p(.164,.46,.29),p(.256,.474,.29),.025,wood)
  })
  if(c.seed%3===0){
    c.tube(p(-.054,.662,.061),p(-.054,.717,.061),.085,iron,10,.117)
    c.tube(p(-.054,.715,.061),p(-.054,.72,.061),.1,charcoal,10)
    c.beam(p(-.146,.699,.061),p(-.324,.749,.061),.028,.024,iron)
  }else if(c.seed%3===1)kettle(-.081,.661,.019,zinc)
  else kettle(-.081,.661,.019,enamel)
  const joint=p(.051,.67,-.093)
  const elbow=at(joint,Math.min(vent[1]-.14,1.26))
  const neck=at(vent,Math.min(vent[1]-.022,elbow[1]+.386))
  // The interior pipe comes loose as the chimney breaks. The firebox stays.
  c.out.solid.mark('hanging',()=>{
    for(const [a,b] of [[joint,elbow],[elbow,neck],[neck,vent]]){
      c.tube(a,b,.071,charcoal,10)
      c.tube(a,mix(a,b,.106),.079,iron,10)
    }
    c.tube(lift(joint,-.037),lift(joint,.069),.098,zinc,10)
  })
  return {id:c.r.id,p:c.world(p(0,.483,.377)),face:c.world(add(base,front,.19))}
}

// A short run of cupboards made from boards of unequal width, a deep
// enamel sink and a shelf of mismatched preserves. No wall units over glass.
export function kitchen({c,board,point:p,pot,kettle,books,front}:Shop,w:number,shelf:boolean){
  const end=w/2-.048,bowl=-w*.207
  for(const x of [-end,end,0])for(const z of [-.198,.207])
    c.beam(p(x+c.hand(.014),0,z),p(x,.819,z),.068,.071,wood,front,.006)
  board(0,.105,0,w-.042,.066,.477,shadowWood)
  board(0,.431,-.183,w-.056,.664,.066,shadowWood)
  board(0,.413,.027,w-.087,.044,.404,silver)
  for(let i=0;i<4;i++){
    const x=-(i+.5)*(w/2-.03)/4
    board(x,.421,.222,w/8-.012,.573+c.hand(.023),.039,c.tint(wood))
  }
  board(-end*.49,.205,.256,w*.49,.04,.043,trim)
  board(-end*.49,.641,.256,w*.49,.047,.045,trim)
  c.tube(p(-.09,.553,.257),p(-.09,.553,.319),.025,iron,8,.032)
  for(let i=0;i<3;i++)board(0,.771,(i-1)*.18,w+.036,.073,.18,c.tint(trim))
  // The sink sits proud of the cabinet edge.
  board(bowl,.812,.015,.407,.022,.333,enamel,.009)
  board(bowl,.828,.016,.347,.027,.263,zinc)
  for(const s of [-1,1]){
    board(bowl+s*.194,.84,.015,.032,.062,.32,enamel)
    board(bowl,.84,.015+s*.149,.399,.062,.03,enamel)
  }
  c.tube(p(bowl,.786,-.191),p(bowl,1.03,-.191),.022,steel)
  c.tube(p(bowl,1.02,-.191),p(bowl,1.02,-.036),.018,steel)
  c.tube(p(bowl,1.03,-.036),p(bowl,.965,-.036),.022,steel)
  for(const s of [-1,1])c.tube(p(bowl+s*.087,.807,-.19),p(bowl+s*.087,.883,-.19),.026,iron)
  // Keep a little prep space beside the sink.
  const cut=w*.264
  board(cut,.83,.085,.344,.041,.219,trim,.013)
  if(c.seed%3===0)kettle(cut,.854,.081,zinc)
  else {
    pot(cut-.052,.853,.103,.067,.096,canvas)
    for(let i=-1;i<=1;i++)c.tube(p(cut+.072,.866,.102+i*.039),p(cut+.163,.866,.102+i*.039),.01,steel,6)
  }
  pot(.093,.809,-.126,.063,.118,enamel)
  books(.066,.139,.102,Math.min(5,Math.floor((end-.067)/.057)))
  for(let j=0;j<3;j++)pot(.124,.455+j*.036,.087,.103,.068,j===1?ash:enamel)
  if(!shelf)return
  const top=1.36+c.hand(.076)
  for(const x of [-end*.82,end*.82]){
    c.beam(p(x,.807,-.225),p(x,top+.24,-.21),.047,.054,trim)
    c.beam(p(x,top-.22,-.21),p(x,top,-.024),.042,.039,wood)
  }
  board(0,top,-.142,w-.01,.054,.245,silver)
  for(let j=0;j<Math.floor((w-.06)/.164);j++){
    if(j===2||j===4&&c.seed%2===1)continue
    const x=.092-end+j*.164,h=.112+c.rand()*.148
    pot(x,top+.027,-.133,.064,h,j%3===1?enamel:j%3===2?ash:iron)
    if(j%3===1)c.tube(p(x,top+h*.31,-.133),p(x,top+h*.61,-.133),.065,trim,9)
    if(j%3!==2)c.tube(p(x,top+h+.031,-.133),p(x,top+h+.052,-.133),.058,wood)
  }
}

export function armchair({c,board,point:p,front}:Shop){
  // One bent arm and an old striped throw over a deep, raked back.
  const upholstery=c.seed%2?ash:wool
  for(const s of [-1,1]){
    c.beam(p(.318*s,.015,.296),p(.298*s,.572,.234),.071,.068,c.tint(wood),front,.009)
    c.beam(p(.318*s,0,-.268),p(.31*s,.903,-.326),.072,.079,trim,front,.009)
    c.beam(p(.321*s,.579,-.32),p(.316*s,.552,.292+c.hand(.031)),.113,.062,trim,up,.016)
    board(.308*s,.385,-.004,.041,.262,.534,wood)
  }
  for(const y of [.241,.295])board(0,y,0,.667,.051,.636,c.tint(wood))
  board(0,.369,.049,.597,.148,.523,upholstery,.057)
  const fold=(x:number,y:number,z=0)=>p(x,y,-.152-.252*(y-.367)+z)
  c.beam(fold(0,.365),fold(.012,.928),.578,.157,upholstery,front,.052)
  const stripe=c.seed%3===0?1:-1
  if(c.seed%3===0){
    for(let j=0;j<3;j++){
      const x=j*.017
      board(x,.46+.047*j,.112,.217,.044,.161,j%2?shadowWood:silver)
      board(x,.46+.047*j,.119,.211,.027,.165,canvas)
    }
    return
  }
  for(const [i,w] of [.031,.055,.025,.027,.064].entries()){
    const x=(i*.048+.026)*stripe
    c.beam(fold(x,.655+c.hand(.04),.09),fold(x,.947,.072),w,.016,i%2?canvas:shadowWood,front)
    c.beam(fold(x,.947,.072),fold(x,.947,-.088),w,.022,i%2?canvas:shadowWood,up)
  }
}

export function cupboard({c,point:p,board,books,pot}:Shop,w:number,h:number){
  const half=w/2
  for(const s of [-1,1])c.beam(p(s*(half-.047),0,0),p(s*(half-.047)+.026,h,0),.063,.247,c.tint(wood))
  for(let i=0;i<3;i++){
    const y=.092+i*(h-.132)/2
    board(0,y,0,w,.048,.263,c.tint(trim))
    if(i===2)pot(.018,y+.025,.031,.076,.149,enamel)
    else if(i===0||c.seed%2===0)books(-half+.131,y+.024,.012,Math.max(2,Math.floor((w-.254)/.058)))
    else for(const x of [-.156,.117])pot(x,y+.026,.011,.085,.114,x<0?ash:iron)
  }
}

export function bunk({board,point:p,c}:Shop,w:number){
  for(const x of [-1,1])for(const z of [-1,1])board(x*(w/2-.086),.113,.302*z,.084,.229,.083,wood)
  board(0,.238,0,w,.144,.81,c.tint(wood),.013)
  board(0,.369,0,w-.033,.163,.795,canvas,.036)
  board(w*.351,.507,-.013,.331,.127,.594,light,.049)
  board(-w*.125,.464,.041,w*.642,.074,.799,wool,.019)
  board(-w*.125,.353,.434,w*.642,.255,.035,wool)
  for(const d of [-.33,-.27,.157])c.beam(p(d,.513,-.364),p(d+.027,.512,.45),.034,.009,shadowWood,up)
}

export function wovenMat({c,board,point:p}:Shop,w:number){
  const len=w*(c.seed%2===0?1.45:1.2)
  const cloth=c.seed%3===2?shadowWood:ash
  board(0,.018,0,len,.016,w,cloth)
  if(c.seed%4===0){
    for(let j=-1;j<=1;j++){
      const x=j*.262*w
      const diamond=(r:number,h:number,s:Surface)=>c.slab([p(x-r,h,0),p(x,h,r*1.61),p(x+r,h,0),p(x,h,-r*1.61)],[0,.007,0],s)
      diamond(.11*w,.031,canvas)
      diamond(.074*w,.033,cloth)
    }
  }else if(c.seed%4===1){
    for(let j=-2;j<=2;j++)board(j*.12,.032,0,.027,.007,w,j%2?trim:wool,0)
  }
  for(const sign of [-1,1]){
    for(let j=0;j<4;j++)board(sign*(len/2-.04-j*.044),.029,0,j===1?.042:.02,.008,w,j%2?canvas:shadowWood,0)
    for(let k=0;k<17;k++){
      const z=w*((k+.5)/17-.5)
      c.beam(p(sign*len/2,.022,z),p(sign*(len/2+.056+c.hand(.027)),.019,z+c.hand(.014)),.018,.012,wool,up)
    }
  }
}

// The pinboard, little hanging shade and folded blankets are drawn from
// the dome bedroom. Offcuts on a batten hold odd-sized prints and letters.
export function keepsakes({c,board,point:p,front}:Shop){
  for(const side of [-1,1])board(.264*side,.189,-.036,.047,.356,.121,wood)
  board(0,.179,.015,.68,.382,.037,trim,.012)
  for(let j=0;j<5;j++){
    const x=(j%3-1)*.179+(j>=3?.095:0),h=j<3?.246:.096
    const w=.138+c.hand(.024),tilt=c.hand(.206)
    const card=(u:number,v:number,t:number)=>p(x+u-v*tilt,h+v+u*tilt,.038+t)
    c.beam(card(-w/2,0,0),card(w/2,0,0),.117,.007,canvas,front)
    if(j%2===0)c.beam(card(-w*.415,.01,.005),card(w*.415,.01,.005),.077,.004,j===0?iron:ash,front)
    else for(let i=0;i<3;i++)c.beam(card(-w*.36,.028-i*.019,.005),card(w*(.18+c.hand(.13)),.028-i*.019,.005),.005,.003,ash,front)
    c.tube(card(.004,.052,0),card(.004,.052,.015),.007,iron,5)
  }
}

export function firewood({c,board,point:p}:Shop){
  board(0,.045,0,.557,.072,.352,wood)
  for(const s of [-1,1])board(.258*s,.196,0,.044,.321,.347,c.tint(trim))
  for(let row=0;row<3;row++)for(let j=0;j<4-row;j++){
    const x=(j-(3-row)/2)*.111,h=.134+row*.094
    const a=p(x+c.hand(.016),h,-.163),b=p(x,h+c.hand(.008),.176+c.hand(.037))
    c.tube(a,b,.057,c.tint(shadowWood),7,.061)
    c.tube(mix(a,b,.996),mix(a,b,1.012),.047,c.tint(silver),7)
  }
}
