import {type Carpenter,iron,steel,zinc,light} from './joinery'
import {edges,wallHeight} from './layout'
import {add,at,avg,axisZ,clamp,cross,dot,lift,mix,norm,rect,scale,sub,unit,up,type P} from './math'
import {roofAt} from './profile'
import {armchair,bench,bunk,cupboard,firewood,keepsakes,kitchen,stove,wovenMat} from './furniture'

type Room=ReturnType<typeof survey>
type Spot={base:P,front:P,points:P[]}
type Hearth=ReturnType<typeof stove>

function survey(c:Carpenter){
  const {r,frame}=c
  const sides=edges(frame.path),center=avg(frame.path)
  const plan=sides.map(e=>({out:e.out,limit:dot(e.mid,e.out)}))
  const distanceToWall=(p:P)=>Math.min(...plan.map(e=>e.limit-dot(p,e.out)))
  function ceiling(p:P){
    if(['dome','hip','folded','pyramid'].includes(r.roof)){
      const t=clamp(Math.max(...plan.map(e=>dot(p,e.out)/Math.max(.01,e.limit))))
      return wallHeight(r)+r.rise*(r.roof==='dome'?Math.sqrt(1-t*t):1-t)
    }
    return roofAt(r,p)
  }
  function test(base:P,front:P,w:number,h:number,d:number):Spot|undefined{
    const right=cross(up,front)
    const corners=rect(-w/2,w/2,-d/2,d/2).map(([x,z])=>add(add(base,right,x),front,z))
    if(!corners.every(p=>distanceToWall(p)>.066+Math.max(0,-r.flare*(base[1]+h))&&ceiling(p)>base[1]+h+.09))return
    const points=[...corners,...corners.map(p=>lift(p,h))]
    if(c.space.available(frame,points))return {base,front,points}
  }
  // Try face centres and either end. On a tank, two short adjacent
  // facets can carry one longer counter if the corners clear the staves.
  const perimeter=sides.slice().sort((a,b)=>b.len-a.len||a.mid[2]-b.mid[2])
  function along(w:number,h:number,d:number,inset=.17){
    for(const e of perimeter){
      const front=scale(e.out,-1)
      const center=add(e.mid,front,d/2+inset)
      const end=Math.max(0,e.len/2-w/2-.18)
      for(const offset of end>.07?[0,end,-end,end*.55,-end*.55]:[0]){
        const spot=test(add(center,e.dir,offset),front,w,h,d)
        if(spot)return spot
      }
    }
  }
  function install(key:string,spot:Spot,fn:(s:ReturnType<typeof bench>)=>void){
    c.space.reserve(frame,spot.points,key)
    c.stream('household/'+key)
    c.stage='Details'
    const put=()=>fn(bench(c,spot.base,spot.front))
    c.out.solid.mark('furnishings',()=>key==='postcards'?c.out.solid.mark('hanging',put):put())
  }
  return {c,center,sides,distanceToWall,ceiling,test,along,install}
}

function fireplace(room:Room){
  const {c,center,test,along,ceiling,install}=room
  const v=c.vent
  let spot:Spot|undefined
  if(v){
    const base=at(v,0),toward=sub(center,base)
    spot=test(base,norm(toward)<.27?axisZ:unit(toward),.714,.91,.784)
  }
  for(const inset of [.21,.42,.63]){
    if(spot)break
    spot=along(.714,.91,.784,inset)
  }
  if(!spot){
    for(const side of room.sides){
      const candidate=test(mix(center,side.mid,.38),scale(side.out,-1),.714,.91,.784)
      if(candidate){spot=candidate;break}
    }
  }
  if(!spot)return
  // The stovepipe jogs to the existing hole. Where there isn't a stack,
  // run a short collar through the roof clear of other rooms.
  const top=ceiling(spot.base)
  const vent=v??at(spot.base,top+.05)
  if(!v&&c.r.roof!=='none'&&c.space.chimney(c.frame,vent,.9)){
    c.stage='Roof'
    c.out.solid.mark('flues',()=>{
      const cap=lift(vent,.73)
      c.tube(lift(vent,-.18),cap,.081,iron,9)
      c.tube(lift(vent,-.097),lift(vent,.263),.179,iron,8,.092)
      c.tube(lift(cap,-.139),cap,.133,steel,9)
      c.tube(lift(cap,.016),lift(cap,.123),.178,steel,9,.05)
    })
    c.out.smoke.push(c.world(lift(vent,.81)))
  }
  let result:Hearth|undefined
  install('hearth',spot,s=>{result=stove(s,vent)})
  return result
}

function galley(room:Room){
  for(const inset of [.17,.36,.57,.77])for(const w of [1.46,1.18,.987])for(const high of [true,false]){
    const spot=room.along(w,high?1.681:1.068,.652,inset)
    if(!spot)continue
    room.install('galley',spot,s=>kitchen(s,w,high))
    return spot.base
  }
}
function reading(room:Room){
  for(const inset of [.213,.382,.593,.092,.744]){
    const spot=room.along(.798,.975,.818,inset)
    if(!spot)continue
    room.install('armchair',spot,armchair)
    return spot.base
  }
}
function sleep(room:Room){
  for(const w of [1.91,1.72]){
    const spot=room.along(w,.632,.954)
    if(spot){room.install('bunk',spot,s=>bunk(s,w));return}
  }
}
function books(room:Room){
  for(const w of [.926,.582]){
    const spot=room.along(w,1.046,.315)
    if(spot){room.install('bookcase',spot,s=>cupboard(s,w,.812));return}
  }
}

function tend(room:Room,hearth?:Hearth){
  const {c,sides,center,ceiling}=room
  if(c.seed%3!==0){
    const wood=room.along(.581,.428,.451)
    if(wood)room.install('wood box',wood,firewood)
  }
  if(c.seed%4!==3&&c.r.wall>1.83&&Math.abs(c.r.flare)<.08){
    for(const edge of sides){
      const front=scale(edge.out,-1)
      const wall=add(edge.mid,front,-dot(edge.mid,edge.out)*c.r.flare*1.46/wallHeight(c.r))
      const clear=room.test(lift(add(wall,front,.182),1.221),front,.704,.421,.083)
      if(clear){
        room.install('postcards',clear,keepsakes)
        break
      }
    }
  }
  if(c.seed%3!==2&&c.r.roof!=='dome')return
  const top=ceiling(center)
  if(top<2.34||c.r.roof==='pyramid')return
  const away=hearth?unit(sub(center,at(c.frame.toLocal(hearth.p),0))):axisZ
  const suspension=add(center,away,.404)
  const start=at(suspension,ceiling(suspension)+.028)
  const lamp=at(suspension,Math.min(2.16,start[1]-.39))
  if(lamp[1]<1.82)return
  c.stage='Details'
  c.out.solid.mark('furnishings',()=>c.out.solid.mark('hanging',()=>{
    c.tube(start,lamp,.011,iron,6)
    c.tube(lamp,lift(lamp,-.12),.049,iron,8,.062)
    c.tube(lift(lamp,-.236),lift(lamp,-.102),.219,zinc,10,.046)
    c.tube(lift(lamp,-.245),lift(lamp,-.222),.229,iron,10)
    c.tube(lift(lamp,-.287),lift(lamp,-.236),.048,light,9,.065)
  }))
}

export function furnish(carpenters:Carpenter[],moving=false){
  // A roof over posts is still outdoors. The low-walled pyramid is
  // enclosed by the roof itself. Exterior fittings are placed separately.
  const rooms=carpenters.filter(({r})=>r.roof!=='none'&&r.cladding!=='frame'&&
    (r.cladding!=='open'||r.roof==='pyramid'))
    .map(survey).filter(room=>room.ceiling(room.center)>1.23)
  const area=(r:Room)=>r.c.r.span*r.c.r.depth
  rooms.sort((a,b)=>(moving?Number(!!b.c.vent)-Number(!!a.c.vent):0)||area(b)-area(a))
  const main=rooms[0]
  if(!main)return
  const {c}=main
  // With a fixed stack, furniture clearances can only move the stove
  // inside. Never drill a second hole when a room crosses the roof.
  const hearth=!moving||c.vent?fireplace(main):undefined
  const kitchen=galley(main)
  const chair=reading(main)
  books(main)
  tend(main,hearth)
  if(c.r.room==='bedroom'&&c.r.roof!=='dome')sleep(main)
  c.stage='Details'
  const size=Math.min(.74+.25*c.rand(),main.distanceToWall(main.center)*.79)
  const angle=c.hand(.147)+(c.seed%3===1?Math.PI/2:0)
  if(size>.39&&c.seed%7!==0)c.out.solid.mark('furnishings',()=>wovenMat(bench(c,main.center,[Math.sin(angle),0,Math.cos(angle)]),size))
  for(const room of rooms.slice(1)){
    const {r}=room.c
    if(r.room==='empty'||area(room)<3||r.foot==='none')continue
    if(r.room==='bedroom'||r.room==='auto')sleep(room)
    if(!kitchen&&r.room!=='bedroom')galley(room)
    if(!chair||r.room==='sitting')reading(room)
    books(room)
  }
  return {id:c.r.id,hearth}
}
