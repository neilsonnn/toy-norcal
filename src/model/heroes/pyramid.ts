import {movingFlight} from '../foundation'
import {lot,section,type Design} from '../recipe'
import {type Carpenter,iron,light,shadowWood,silver,steel,trim,wood,zinc} from '../joinery'
import {add,at,avg,axisX,axisZ,clip,distance,lerp,lift,mix,next,normal,rect,scale,sub,subtract,up,type P,type UV} from '../math'
import {pavilion,runoff} from '../envelope'
import {crown} from '../layout'
import {settle} from '../roofSurface'
import {stockCuts} from '../stock'
import {placeItem} from './fittings'

export const pyramid:Design={
  version:1,seed:6160,name:'The sailmaker',family:'Cabins',sources:['2429'],
  note:'Four redwood hips lean into a crooked tin hat. Someone patched the long side with crate boards. A strip of sailcloth hangs within reach of the book ledge.',
  lot:{...lot,grade:4,aspect:-147,trees:2,ferns:6,stones:3},
  parts:[section('a','Pyramid',{name:'Reading room',span:4.55,depth:4.46,y:.628,turn:-4,
    wall:.396,rise:3.78,ridge:.438,eave:.265,foot:'stone',spacing:1.91,cladding:'open',access:'none',
    room:'empty',skylights:0,stove:true,wear:.78,rough:.92})],
}

// Each pair of jack rafters has its own rake. Distances along the eave
// are fractions of its half span, heights are fractions of the full rise.
const gates=[
  {left:-.487,right:.718,sill:.056,head:.506,rake:.178,l:-.324,r:.38},
  {left:-.943,right:.198,sill:0,head:.513,rake:-.134,l:-.399,r:.232},
  {left:-.192,right:.839,sill:.163,head:.457,rake:.032,l:-.148,r:.478},
  {left:-.85,right:.219,sill:.087,head:.513,rake:-.064,l:-.42,r:.141},
]
function shell(c:Carpenter){
  // The long windward legs land on salvaged outriggers of different
  // lengths. Fit each plane to its own two feet and the shared crown.
  const {ring,center}=pavilion(c.r,runoff(crown(c.r),c.r.eave))
  const extra:P[]=[[-.628,.102,.182],[.038,-.041,-.061],[.144,.082,-.157],[-.411,-.023,.028]]
  return {ring:ring.map((v,i)=>add(v,extra[i])),center:add(center,[0,0,-.231])}
}
function face(c:Carpenter,i:number){
  const {ring,center}=shell(c),a=ring[i],b=next(ring,i),mid=mix(a,b,.5)
  const n=normal([a,b,center]),span=distance(a,b)/2
  const point=(u:number,t:number,d=0)=>settle(c,add(add(mix(mid,center,t),sub(b,mid),u),n,d))
  return {point,n,span}
}

function pitch(c:Carpenter,i:number){
  const {point:p,n,span}=face(c,i)
  const {left,right,l,r,head,rake,sill}=gates[i]
  // A tilted header meets each hip and each jamb at a different height.
  const height=(u:number)=>head+rake*u
  const a=(head-1)/(1-rake),b=(1-head)/(1+rake)
  const heelL=lerp(left,l,sill/height(l)),heelR=lerp(right,r,sill/height(r))
  const top=.892
  // The hips and the two feet at each opening bear on the projecting
  // ends of the floor beams. Keep the threshold clear between them.
  c.stage='Footings'
  c.stream('outriggers'+i)
  c.out.solid.mark('joists',()=>{
    for(const u of [-1,left,right]){
      const foot=p(u,0)
      const tail=at(scale(foot,1.032),foot[1]-.166)
      c.beam(at(scale(foot,.71),-.158),tail,.176,.193,c.tint(wood),up,.013)
    }
  })
  c.stage='Roof'
  c.stream('hip'+i)
  const rib=(x:number,y:number,a:number,b:number,w=.122,d=.153,offset=-.05,guide=n)=>{
    const start=p(x,y,offset),end=p(a,b,offset)
    if(c.broken(mix(start,end,.5),c.r.gaps*.72))return
    c.out.solid.mark('rafters',()=>c.beam(start,end,w,d,c.tint(trim),guide,.011))
  }
  // The four main legs continue right up through the collar. A narrower
  // sacrificial strip is spiked over each joint between the roofs.
  rib(-1.019,-.019,-.054,.946,.183,.203,0,up)
  c.out.solid.mark('rafters',()=>{
    const strip=(t:number)=>lift(p(t-1,t),.146)
    c.casing(true,()=>c.beam(strip(-.018),strip(.893),.11,.076,silver,up,.009))
  })
  rib(left,0,l,height(l))
  rib(right,0,r,height(r))
  rib(a,height(a),b,height(b),.16,.188,-.048)
  if(sill)rib(heelL,sill,heelR,sill,.122,.169,-.05)
  if(i===0){
    // The header came up short. A second plank cheeks the high end,
    // still carrying a pair of square washers and an untrimmed tail.
    c.out.solid.mark('rafters',()=>{
      c.beam(p(-.051,height(-.051),.116),p(b+.113,height(b+.113),.116),.141,.077,silver,n,.012)
      for(const x of [.032,b-.04])c.tube(p(x,height(x),.149),p(x,height(x),.186),.044,iron,4)
    })
  }
  rib(top-1,top,1-top,top,.109,.143,-.031)
  // High air vents are left open, with the same reveals as the tall cuts.
  const vent=i===0?rect(-.081,.079,.617,.829):i===1?rect(-.223,-.064,.589,.706):undefined
  if(vent)for(let j=0;j<4;j++){
    const [x,y]=vent[j],[a,b]=next(vent,j)
    rib(x,y,a,b,.061,.136,.041)
  }
  if(c.r.cover==='rafters')return
  const holes:UV[][]=vent?[vent]:[]
  if(i===1&&c.r.stove)holes.push(rect(.092,.211,.649,.771))

  // Lay out parallel planks on the slope. Clip each before beveling, so
  // the cut ends stay visible and no wood spans an opening.
  function run(poly:UV[],key:string,toe:number,pitch:number){
    c.stream('saw'+i+key)
    const xs=poly.map(([x])=>x),x0=Math.min(...xs)
    const joints=stockCuts((Math.max(...xs)-x0)*span,pitch,()=>c.hand(.29),.08)
    for(let j=1;j<joints.length;j++){
      c.stream('reed'+i+key+j)
      const x=x0+joints[j-1]/span,z=x0+(joints[j]-.011)/span
      const cut=clip(clip(poly,([u])=>u-x),([u])=>z-u)
      if(cut.length<3)continue
      let pieces=[cut]
      for(const slot of holes){
        if(x<slot[1][0]&&z>slot[0][0]&&Math.min(...cut.map(q=>q[1]))<slot[2][1]&&Math.max(...cut.map(q=>q[1]))>slot[0][1])
          pieces=pieces.flatMap(part=>subtract(part,slot))
      }
      const k=c.rand(),stock=c.tint(k<.11?shadowWood:k>.8?silver:i===1?trim:wood,.338)
      const fall=c.hand(toe)+(j%5===0?toe*.96:0),d=.064+c.hand(.021),warp=c.hand(.023)
      const skew=c.hand(.024),lip=c.hand(.017)
      for(const part of pieces){
        const pts=part.map(([u,t])=>{
          const f=(u-x)/(z-x)
          const cut=t===0?-fall+f*skew:key==='upper'&&Math.abs(t-height(u))<.0001?t+lip:t
          return p(u,cut,d+warp*f)
        })
        if(pts.length>=3&&!c.broken(avg(pts)))c.slab(pts,scale(n,.069),stock,.006)
      }
    }
  }
  run([[-1,0],[left,0],[l,height(l)],[a,height(a)]],'left',.057,.163)
  run([[right,0],[1,0],[b,height(b)],[r,height(r)]],'right',.046,.193)
  if(sill)run([[left,0],[right,0],[heelR,sill],[heelL,sill]],'sill',.031,.238)
  run([[a,height(a)],[b,height(b)],[1-top,top],[top-1,top]],'upper',0,.156)
  if(i===0){
    // Short lengths run across the grain of the weatherboards. Each
    // catches both cleats, but the old nail ends were left on.
    const near=(t:number)=>t-.938
    const far=(t:number)=>lerp(left,l,t/height(l))-.062
    for(const x of [near,far])c.beam(p(x(.068),.068,.103),p(x(.349),.349,.103),.089,.085,shadowWood,n,.009)
    const cuts=[.105,.153,.181,.237,.282,.317]
    for(let j=1;j<cuts.length;j++){
      const t=cuts[j-1],h=cuts[j]
      const tail=near(t)-[0,.028,.057,.097,.033,.051][j],end=far(h)+.041+c.hand(.027)
      const board=[p(tail,t,.212),p(end,t-.016,.212),p(end+.01,h-.011,.166),p(tail+.014,h+.004,.166)]
      if(c.broken(avg(board)))continue
      c.slab(board,scale(n,.053),c.tint(j===3?wood:silver,.19),.008)
      const y=(t+h)/2-.005
      for(const x of [near(y),far(y)])c.tube(p(x,y,.153),p(x,y,.212),.018,iron,5)
    }
  }
}

function cap(c:Carpenter){
  const {ring,center}=shell(c)
  const brim=ring.map((a,i)=>settle(c,lift(mix(a,center,[.851,.88,.869,.883][i]),.133)))
  const tip=settle(c,add(center,[.064,.115,-.027]))
  for(const [i,a] of brim.entries()){
    const b=next(brim,i),tri=[a,b,tip]
    c.slab(tri,scale(normal(tri),.037),c.tint(zinc,.14))
    c.tube(a,tip,.018,steel,5)
    c.beam(a,b,.062,.083,iron,up)
    c.beam(lift(a,-.052),lift(b,-.052),.079,.026,steel,up)
  }
}

function flue(c:Carpenter) {
  const {point:p,n}=face(c,1)
  const base=p(.151,.71),outlet=lift(base,1.13)
  if(!c.space.chimney(c.frame,base,1.13))return
  c.vent=base
  c.out.solid.mark('flues',()=>{
    c.slab(rect(.064,.237,.633,.784).map(([u,t])=>p(u,t,.098)),scale(n,.041),zinc)
    c.tube(lift(base,-.153),lift(base,.47),.206,steel,12,.109)
    c.tube(lift(base,.386),lift(base,.448),.144,zinc,12)
    c.tube(lift(base,.395),lift(outlet,-.171),.088,steel,12)
    c.tube(lift(outlet,-.226),lift(outlet,-.179),.13,zinc,10)
    c.tube(lift(outlet,-.192),lift(outlet,-.049),.076,iron,10)
    c.tube(lift(outlet,-.065),outlet,.173,steel,12,.071)
  })
  c.out.smoke.push(c.world(outlet))
}

export function raisePyramid(c:Carpenter):boolean{
  if(c.r.id!=='a'||c.r.roof!=='pyramid'||c.frame.path.length!==4)return false
  for(let i=0;i<4;i++)pitch(c,i)
  if(c.r.cover!=='rafters')cap(c)
  if(c.r.stove)flue(c)
  return true
}

// The hammock is cut from a sail. Three lengths of cord gather each
// spreader to a single eye on the exposed jack rafter.
function sail(c:Carpenter){
  const {point:p}=face(c,0),{left,right,l,r,head,rake}=gates[0]
  const hitch=(a:number,b:number,t:number)=>p(lerp(a,b,t/(head+rake*b)),t)
  const a=hitch(left,l,.332),b=hitch(right,r,.303)
  const edge=(t:number,s:number)=>{
    const bow=4*t*(1-t)
    return add(mix(a,b,.111+.778*t),[0,-.267-.689*bow+.151*s*s*bow,.351*s-.083*bow])
  }
  const rows=Array.from({length:17},(_,j)=>Array.from({length:7},(_,i)=>edge(j/16,i/3-1)))
  c.space.reserve(c.frame,[0,1.47].flatMap(y=>[at(edge(0,-1),y),at(edge(0,1),y),at(edge(1,1),y),at(edge(1,-1),y)]),'hammock')
  // Hang it with the furnishings, before the weathering tarps arrive.
  c.cloth(rows,light,'infill')
  for(const s of [-1,1])for(let j=0;j<16;j++)
    c.tube(edge(j/16,s),edge((j+1)/16,s),.014,trim,5)
  for(const t of [0,1]){
    const h=t?b:a
    c.tube(edge(t,-1.08),edge(t,1.08),.032,wood)
    for(const s of [-1,0,1])c.tube(h,edge(t,s),.018,silver,5)
    c.tube(lift(h,-.055),lift(h,.043),.089,iron,8)
  }
}

function nook(c:Carpenter){
  c.stage='Structure'
  // Salvaged sashes turn the corner of the sleeping alcove.
  c.space.reserve(c.frame,[0,2.14].flatMap(y=>rect(-1.11,.23,-1.64,.6).map(([x,z]):P=>[x,y,z])),'sleeping cubby')
  const back:P=[.196,0,-1.075],corner:P=[.196,0,.312],end:P=[-1.105,0,.312]
  for(const a of [back,corner,end])c.out.solid.mark('uprights',()=>c.beam(a,lift(a,2.14),.103,.109,wood))
  for(const [a,b,n] of [[back,corner,axisX],[corner,end,axisZ]]){
    c.stage='Cladding'
    for(let j=0;j<3;j++)c.beam(lift(a,.086+j*.167),lift(b,.086+j*.167),.162,.072,c.tint(wood),n,.007)
    c.stage='Windows'
    for(const y of [.529,2.07])c.beam(lift(a,y),lift(b,y),.122,.138,trim,n)
    c.pane([lift(a,.53),lift(b,.53),lift(b,2.06),lift(a,2.06)],n)
    c.muntins(()=>{
      const m=mix(a,b,.664)
      c.beam(lift(m,.53),lift(m,2.06),.058,.082,silver,n)
      c.beam(lift(a,1.683),lift(b,1.683),.049,.086,silver,n)
    })
  }
  c.stage='Details'
  c.out.solid.mark('furnishings',()=>{
    c.box([-.621,.168,-.775],.867,.319,1.851,shadowWood)
    c.box([-.621,.359,-.775],.898,.128,1.886,silver)
    c.box([-.636,.496,-1.454],.628,.157,.367,light)
    for(const x of [-1.102,.097])
      c.beam([x,.106,.32],[x,.397,.565],.062,.062,trim)
    c.box([-.472,.418,.464],1.42,.087,.319,silver)
    for(let j=0;j<7;j++){
      const h=.235+c.hand(.073)
      c.box([-.962+j*.071,.461+h/2,.484],.064,h,.151,j%2?light:trim)
    }
    placeItem(c,[-.218,.462,.462],.152,'mug')
    // The bunk ledge doubles as a wash stand on the narrow side of the tent.
    if(c.timelapse){
      const bowl:P=[.054,.464,.46]
      c.tube(bowl,lift(bowl,.085),.083,light,9,.138)
      c.tube(lift(bowl,.084),lift(bowl,.089),.118,zinc,9)
      c.tube([.162,.46,.365],[.162,.72,.365],.017,steel,7)
      c.tube([.162,.708,.365],[.052,.708,.46],.014,steel,7)
    }
  })
  if(!c.timelapse&&c.vent)c.out.solid.mark('flues',()=>{
    const v=c.vent!
    c.tube(at(v,.021),at(v,.075),.317,zinc)
    c.tube(at(v,.064),at(v,.712),.221,iron,10)
    c.tube(at(v,.69),at(v,.745),.251,steel,10)
    c.tube(at(v,.727),v,.074,iron)
  })
}

function steps(c:Carpenter){
  const start:P=[c.r.span/2-.049,-.079,.644]
  if(movingFlight(c,start,axisX,axisZ,'wide'))return
  const end=c.drop(add(start,axisX,.976),.032)
  const count=Math.max(2,Math.ceil((start[1]-end[1])/.173))
  for(const side of [-.45,.45])c.out.solid.mark('stringers',()=>{
    c.beam(add(lift(start,-.051),axisZ,side),add(lift(end,-.067),axisZ,side),.125,.128,wood,up)
  })
  c.out.solid.mark('treads',()=>{
    for(let i=0;i<count;i++){
      const p=mix(start,end,(i+.51)/count)
      c.beam(add(p,axisZ,-.649),add(p,axisZ,.741+c.hand(.138)),1.031/count,.096,c.tint(silver),up,.01)
    }
  })
}

// A lamp on a short peg marks the walk-in side after dark. The peg
// projects past the leaning jamb so the lantern can hang plumb.
function porchLight(c:Carpenter){
  const {point:p}=face(c,1),g=gates[1],r=g.r,head=g.head+g.rake*r
  const base=p(r,head),hook=add(base,axisX,.623)
  c.beam(add(base,axisX,-.108),add(hook,axisX,.096),.074,.092,wood,up,.007)
  c.beam(p(lerp(r,g.right,.069/head),head-.069),add(hook,axisX,-.158),.049,.064,trim,up)
  const drop=(h:number)=>lift(hook,-h)
  c.tube(drop(-.064),drop(.127),.019,iron)
  c.tube(drop(.12),drop(.212),.032,zinc,8,.161)
  c.tube(drop(.195),drop(.436),.081,light,8,.102)
  c.tube(drop(.42),drop(.485),.117,iron,8,.101)
  for(const s of [-1,1])c.tube(add(drop(.19),axisZ,.107*s),add(drop(.45),axisZ,.114*s),.011,iron,5)
}

export function finishPyramid(c:Carpenter){
  if(c.r.id!=='a'||c.r.roof!=='pyramid'||c.frame.path.length!==4)return
  c.stream('the afternoon book')
  nook(c)
  c.stage='Details'
  steps(c)
  porchLight(c)
  sail(c)
}
