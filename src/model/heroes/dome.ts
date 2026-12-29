import { placeItem } from './fittings'
import { domeCourses } from '../envelope'
import { type Carpenter, iron, light, shadowWood, silver, steel, trim, wood, zinc } from '../joinery'
import { crown } from '../layout'
import { add, at, avg, clip, distance, dot, lift, mix, next, normal, scale, sub, unit, up, type P, type UV } from '../math'
import { pointOnWall } from '../openings'
import { roofAt } from '../profile'
import { lot, section, type Design } from '../recipe'
import { rafter, settle } from '../roofSurface'

export const dome:Design={
  version:1,seed:6155,name:'Three red peaks',family:'Domes',sources:['pin-2','pin-3','2415'],
  note:'Six triangles of glass behind three red peaks. The longest boards run from the middle peak to the floor, either side of the bed.',
  lot:{...lot,grade:5,aspect:146,trees:3,ferns:8,stones:3},
  parts:[
    section('a','Geodesic dome',{name:'Bed under the glass',span:4.92,depth:4.68,turn:29,y:.455,
      wall:.19,rise:3.23,cap:.30,bulge:.035,eave:.19,rough:.84,wear:.6,trim:.92,
      foot:'poles',spacing:1.46,room:'bedroom'}),
    section('g','Side room',{name:'Boot room',parent:'a',dock:'left',x:.465,z:1.46,y:-.072,turn:-7,roll:7.3,pitch:-2.4,skew:.076,taper:-.043,
      span:1.91,depth:1.74,wall:1.88,roof:'shed',rise:.23,fall:.36,eave:.418,cover:'boards',rough:.994,
      cladding:'shakes',door:'opening',jamb:-.38,window:'none',foot:'timber',room:'empty',wear:.69}),
  ]
}

// Cut each lap on the triangular face, keeping the joints plumb when
// the triangle points down. The thick butts cast a shadow on the row below.
function shakes(c:Carpenter,a:P,b:P,tip:P,out:P) {
  if(c.r.cover==='rafters')return
  const axis=sub(b,a),run=distance(a,b),end=sub(tip,a),height=distance(tip,mix(a,b,.5))
  const u=dot(end,axis)/(run*run)
  const plane=normal([a,b,tip]),n=dot(plane,out)<0?scale(plane,-1):plane
  const rows=Math.max(1,Math.round(height/.245))
  const count=Math.max(1,Math.round(run/.362))
  const down=tip[1]<a[1]
  for(let j=0;j<rows;j++){
    const lo=j/rows,hi=(j+1)/rows
    const row:UV[]=[[u*lo,lo],[1+(u-1)*lo,lo],[1+(u-1)*hi,hi]]
    if(j<rows-1)row.push([u*hi,hi])
    const joints=count+(j%2)
    let left=Math.min(0,u)
    for(let k=1;k<=joints;k++){
      const right=k===joints?Math.max(1,u):(k+c.hand(.206))/joints
      const face=clip(clip(row,([x])=>x-left),([x])=>right-x)
      left=right
      if(face.length<3)continue
      const lip=.052+c.hand(.024),drop=.046+c.hand(.041),cant=c.hand(.065)
      const stock=face.map(([x,t])=>{
        const toe=Math.abs(t-(down?hi:lo))<1e-7
        const p=add(add(a,axis,x-u*t),end,t)
        const edge=toe?add(p,sub(end,scale(axis,u)),(down?1:-1)*Math.max(.009,drop+cant*(x-.5))/height):p
        return settle(c,add(edge,n,.053+(toe?lip:0)))
      })
      if(!c.broken(avg(stock)))c.slab(stock,scale(n,.082),c.tint(wood,.37),.006)
    }
  }
}

// The outer point of the hood, the head of the glass and the node of the
// dome are three separate joints. Return the cheeks all the way to the node.
function peakWindow(c:Carpenter,i:number,a:P,b:P,node:P){
  const out=unit(at(mix(a,b,.5),0)),along=unit(at(sub(b,a),0))
  // These were cut to the salvaged panes. The last hood falls well
  // short of the other two and its ridge kicks out to the right.
  const mid=mix(a,b,[.439,.532,.58][i])
  const head=add(at(mid,node[1]+[.148,.27,-.042][i]),out,[-.08,-.03,.042][i])
  const tip=add(add(lift(head,[.276,.452,.254][i]),along,[-.104,.044,.101][i]),
    out,c.r.eave+[.307,.419,.183][i])
  const q=(p:P)=>settle(c,p)
  c.stage='Windows'
  if(!c.broken(head))c.pane([a,b,head].map(q),out)
  c.stage='Roof'
  for(const p of [a,b]){
    const toe=add(p,out,.126+c.hand(.042))
    const cheek=[p,tip,node]
    const side=normal(cheek)
    const n=side[1]<0?scale(side,-1):side
    const delta=scale(n,.073)
    // Overhanging bargeboards shade a vertical sash. The cheeks above
    // the opening are solid timber, including the taper behind each eave.
    if(!c.broken(avg(cheek))){
      c.slab([p,node,head].map(q),delta,shadowWood)
      c.slab([p,head,tip].map(q),delta,wood)
      c.slab([p,toe,tip].map(q),delta,trim)
      shakes(c,tip,node,p,n)
    }
    rafter(c,p,head,.074,.123,out)
    c.out.solid.mark('rafters',()=>{
      c.beam(q(p),q(tip),.147,.206,shadowWood,out,.012)
      const w=(p===a?[.137,.179,.126]:[.175,.146,.161])[i]
      c.casing(true,()=>c.beam(q(toe),q(add(tip,out,.111)),w,.101,c.tint(trim),out,.009))
      c.beam(q(add(toe,n,.103)),q(add(add(tip,out,.105),n,.103)),.203,.045,silver,n)
    })
  }
  rafter(c,node,tip,.099,.142,up)
}

// A bent scrap of roofing follows a leaky joint down from the stove
// collar. Fold each wing onto its own roof plane and lap the two offcuts.
function valleyTin(c:Carpenter,high:P,low:P,left:P,right:P){
  const edge=unit(sub(low,high)),mid=mix(low,high,.5)
  const wing=(p:P)=>{
    const axis=normal([high,low,p]),n=axis[1]<0?scale(axis,-1):axis
    const v=sub(p,mid)
    return {n,run:unit(add(v,edge,-dot(edge,v)))}
  }
  const a=wing(left),b=wing(right),fold=scale(add(a.n,b.n),1/(1+dot(a.n,b.n)))
  for(const [lo,hi,l,r,depth] of [[.45,1.071,.215,.128,.114],[.047,.581,.146,.273,.151]]){
    const joint=(t:number)=>settle(c,add(mix(high,low,t),fold,depth))
    if(c.broken(joint(lo)))continue
    for(const side of [a,b]){
      const w=side===a?l:r
      const v=add(joint(lo+.035),side.run,w*.74),u=add(joint(hi-.063),side.run,w)
      c.slab([joint(lo),v,u,joint(hi)],scale(side.n,.041),zinc,.004)
      const tack=mix(u,v,.219)
      c.tube(tack,add(tack,side.n,.023),.025,steel,6)
    }
    c.beam(joint(lo),joint(hi),.041,.047,steel,fold)
  }
}

function stoveCap(c:Carpenter,cap:P[],peak:P) {
  c.stage='Roof'
  const top=lift(peak,.13)
  const brim=cap.map(p=>add(lift(p,.158),unit(at(p,0)),.127))
  for(const [i,a] of cap.entries()){
    const b=next(cap,i),s=brim[i],t=next(brim,i)
    c.stream('brim'+i)
    rafter(c,a,b,.104,.172,up)
    rafter(c,s,t,.107,.14,up)
    rafter(c,s,top,.081,.117,up)
    if(c.r.cover!=='rafters'&&!c.broken(a)){
      const n=unit(at(mix(a,b,.5),0))
      c.slab([a,b,t,s].map(q=>settle(c,q)),scale(n,.07),shadowWood)
    }
    shakes(c,s,t,top,up)
  }
  if(!c.r.stove)return
  const base=settle(c,mix(top,brim[0],.43))
  if(!c.space.chimney(c.frame,base,1.025))return
  const v=(h:number)=>lift(base,h)
  c.vent=base
  c.out.solid.mark('flues',()=>{
    c.tube(v(-.106),v(.285),.255,steel,10,.119)
    c.tube(v(.241),v(.307),.151,zinc,10,.128)
    c.tube(v(.292),v(.834),.099,steel,12)
    c.tube(v(.8),v(.836),.154,steel,12)
    c.tube(v(.832),v(.946),.083,iron,8)
    c.tube(v(.927),v(1.003),.17,zinc,12,.071)
  })
  c.out.smoke.push(c.world(v(1.025)))
}

export function roofDome(c:Carpenter):boolean {
  const r=c.r
  if(r.id!=='a'||r.roof!=='dome'||r.shell!=='crowned'||c.frame.path.length!==10)return false
  const base=crown(r)
  const {belt,shoulder,cap,peak}=domeCourses(r,base)
  // Share the miscut joints between all the adjoining roof panels.
  // The low right-hand shoulder pulls the shingles down with it.
  c.stream('odd timbers')
  for(const [i,p] of belt.entries()){
    const radial=unit(at(p,0)),across:P=[radial[2],0,-radial[0]]
    belt[i]=add(add(lift(p,[.101,-.082,-.135][i]??c.hand(.083)),radial,c.hand(.063)),across,c.hand(.086))
    const h=[-.019,.053,-.118][i]??c.hand(.10)
    shoulder[i]=add(add(lift(shoulder[i],h),radial,c.hand(.096)),across,c.hand(.071))
  }
  const closed=r.cover!=='rafters'
  c.stage='Roof'
  for(let i=0;i<base.length;i++){
    c.stream('split cedar'+i)
    const k=(i+base.length-1)%base.length
    const a=base[i],b=next(base,i),l=belt[k],p=belt[i],s=shoulder[i],t=next(shoulder,i)
    const out=unit(at(a,0))
    const lower=(left:P,right:P,end:P,glazed:boolean)=>{
      if(glazed&&closed){
        c.stage='Windows'
        if(!c.broken(avg([left,right,end])))c.pane([left,right,end].map(v=>settle(c,v)),out)
        c.stage='Roof'
      }else shakes(c,left,right,end,out)
    }
    lower(a,b,p,i===0||i===1)
    lower(l,p,a,i===1)
    if(i<=2&&closed)peakWindow(c,i,l,p,s)
    else shakes(c,l,p,s,out)
    shakes(c,s,t,p,out)
    shakes(c,s,t,cap[i],up)
    shakes(c,cap[k],cap[i],s,up)

    // Each structural member belongs to one vertex, even where six
    // facets meet. The bare inner V sits behind the red outer A.
    for(const [v,w] of [[a,b],[a,l],[a,p],[l,p],[l,s],[p,s],[s,t],[s,cap[k]],[s,cap[i]]])
      rafter(c,v,w,.096,.137,out)
    if(closed&&(i===0||i===2)){
      const foot=add(lift(a,i===0?-.151:-.073),out,.137),joint=add(i===0?p:l,unit(at(base[1],0)),.126)
      c.out.solid.mark('rafters',()=>{
        c.beam(settle(c,foot),settle(c,joint),.151,.191,shadowWood,out,.012)
        c.casing(true,()=>c.beam(settle(c,add(foot,out,.106)),settle(c,add(joint,out,.091)),
          i===0?.171:.113,.057,trim,out,.007))
      })
    }
  }
  if(closed)valleyTin(c,cap[0],shoulder[0],cap[9],shoulder[1])
  stoveCap(c,cap,peak)
  return true
}

function screenDoor(c:Carpenter){
  const d=c.frame.entry!
  if(!d.active||c.r.door!=='opening')return
  c.stage='Windows'
  const P=pointOnWall(c.r,d.edge),{left:a,right:b,h}=d,n=d.edge.out
  const low=.365,high=h-.166
  const bar=(y:number,w:number)=>c.beam(P(a,y),P(b,y),w,.073,c.tint(shadowWood),n,.007)
  bar(low/2,low)
  bar(h-.081,.16)
  for(const x of [a+.057,b-.057])c.beam(P(x,low),P(x,high),.11,.071,shadowWood,n)
  c.pane([P(a+.064,low),P(b-.064,low),P(b-.064,high),P(a+.064,high)],n)
  bar(h-.466,.054)
  c.tube(P(b-.113,.903,.043),P(b-.113,.903,.14),.027,steel,7,.046)
  c.casing(true,()=>c.beam(P(a-.024,.054,.149),P(a-.024,h,.149),.076,.048,trim,n))
  // A crooked push bar crosses the screen. A pole with a split-off
  // knee props up the drooping corner under the overhang.
  c.beam(P(a+.034,.912,.061),P(b-.167,1.033,.061),.078,.063,silver,n,.009)
  c.stage='Structure'
  const e=c.r.eave
  const lip=(x:number)=>{const p=P(x,0,e-.061);return at(p,roofAt(c.r,p)-.09)}
  const top=lip(-.193),foot=c.drop(P(-.395,0,e+.126),-.07)
  c.out.solid.mark('uprights',()=>c.tube(foot,top,.089,wood,7,.066))
  const joint=mix(foot,top,.715)
  c.out.solid.mark('braces',()=>{
    c.beam(joint,lip(a+.144),.088,.096,trim,n,.011)
    c.beam(joint,P(0,h-.126,.04),.093,.097,shadowWood,n)
    c.tube(mix(foot,top,.678),mix(foot,top,.718),.091,iron,8)
  })
  c.stage='Roof'
  c.out.solid.mark('rafters',()=>c.beam(lip(-e+.01),lip(b+.41),.092,.131,trim,up,.012))
  c.stage='Details'
  placeItem(c,c.drop(P(b+.337,0,.365)),.38,'bucket')
}

export function finishDome(c:Carpenter) {
  c.stream('stove room')
  if(c.r.id==='g')screenDoor(c)
  if(c.r.id!=='a'||!c.vent||c.r.wall>=.79)return
  c.stage='Details'
  const v=c.vent
  if(!c.timelapse)c.out.solid.mark('flues',()=>{
    c.tube(at(v,.045),at(v,.69),.217,iron,9)
    c.tube(at(v,.66),at(v,.724),.252,zinc,9)
    c.tube(at(v,.72),v,.076,iron,9)
  })
  // Bed across the front chord. The pillows sit just behind the low V.
  const aim=unit(at(c.frame.path[1],0)),along:P=[aim[2],0,-aim[0]]
  const p=(x:number,h:number,z:number)=>add(add([0,h,0],along,x),aim,z)
  c.space.reserve(c.frame,[0,.62].flatMap(h=>[p(-.96,h,.72),p(.96,h,.72),p(.96,h,1.892),p(-.96,h,1.892)]),'window bed')
  const bunk=(x:number,w:number,h:number,z:number,thick:number,depth:number,s=wood)=>
    c.beam(p(x-w/2,h,z),p(x+w/2,h,z),depth,thick,s,up,.017)
  c.out.solid.mark('furnishings',()=>{
    bunk(0,1.87,.19,1.304,.333,1.13)
    bunk(0,1.83,.418,1.304,.132,1.149,silver)
    if(c.timelapse){
      bunk(0,1.827,.491,1.094,.043,.69,light)
      for(const x of [-.563,.563])bunk(x,.109,.516,1.094,.015,.688,[.19,0,.73])
      bunk(.107,1.319,.54,.892,.064,.269,silver)
      bunk(.107,1.319,.414,.747,.27,.043,silver)
    }
    for(const x of [-.395,.398])bunk(x,.643,.543,1.623,.132,.342,light)
  })
}
