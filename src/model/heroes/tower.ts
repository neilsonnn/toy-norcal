import {movingFlight} from '../foundation'
import { lot, section, type Design } from '../recipe'
import { type Carpenter, type Surface, wood, trim, shadowWood, silver, iron, light } from '../joinery'
import { type P, axisX, axisZ, up, add, lift, mix, lerp, scale } from '../math'
import { roofAt } from '../profile'

export const tower:Design={
  version:1,seed:6153,name:'The last stripe',family:'Lookouts',sources:['2438','2433','2432'],
  note:'The weaver propped up one edge of the roof with a forked alder. A striped blanket dries beneath it on a hazel rod.',
  lot:{...lot,grade:6,aspect:167,trees:3,stones:3,ferns:6},
  parts:[section('a','Cabin',{
    name:'Weaving room',span:3.16,depth:2.43,turn:85,pitch:7.4,roll:-3.8,y:1.08,
    wall:3.08,rise:2.01,fall:-.31,roof:'shed',cover:'boards',eave:.39,
    cladding:'salvaged',window:'pane',width:.33,height:.49,sill:.29,foot:'braced',
    door:'glazed',entry:'left',jamb:-.69,access:'none',room:'workshop',rough:.92,wear:.72,
    other:{left:{cladding:'frame',window:'none'},front:{cladding:'open',window:'none'},
      back:{window:'grid',panes:2,width:.4,height:.55},right:{window:'ribbon',panes:3}}
  })]
}

// Look uphill from the door, then turn the corner. Both banks of glass
// meet the same post. The taller lights follow the rake of the roof.
function lights(c:Carpenter,side:boolean){
  const {span,depth}=c.r,door=c.frame.entry!
  const len=side?span:depth,n:P=side?axisZ:[-1,0,0]
  const p=(s:number,h:number,d=0):P=>side?[s-span/2,h,depth/2+d]:[-span/2-d,h,s-depth/2]
  const top=(s:number)=>roofAt(c.r,p(s,0))-.083
  const rail=(a:number,b:number,y:number,w:number,s:Surface=wood)=>
    c.beam(p(a,y,.04),p(b,y,.04),w,.173,c.tint(s),n,.01)
  const seam=2.326,sill=.846,cut=side?len*.493:len-.045
  const start=side ? .025 : door.right+.02
  const post=(x:number,y:number,h:number,w=.115,s:Surface=wood)=>
    c.beam(p(x,y,.031),p(x,h,.047),w,.147,c.tint(s),n,.009)
  c.stage='Structure'
  rail(-.076,len+.077,seam,.194)
  if(side){
    rail(-.08,len+.087,-.081,.164)
    c.out.solid.mark('plates',()=>c.beam(p(0,top(0)),p(len,top(len)),.14,.16,wood,n))
    c.out.solid.mark('uprights',()=>post(cut,-.13,top(cut),.145))
  }
  c.stage='Cladding'
  // A piece of the old wall, then the wide strips cut from packing cases.
  const boards=(a:number,b:number,low:number,high:(u:number)=>number,count:number)=>{
    for(let i=0;i<count;i++){
      const x=lerp(a,b,i/count),u=lerp(a,b,(i+1)/count)-.007,d=.044+c.hand(.02)
      c.slab([p(x,low+c.hand(.033),d),p(u,low,d),p(u,high(u),d+.012),p(x,high(x),d+.018)],
        scale(n,.092),c.tint(i===1?trim:wood,.39),.007)
    }
  }
  if(side){
    boards(cut,len,-.08,top,6)
    for(const x of [cut+.269,len-.27])post(x,-.041,top(x),.048,trim)
  }else{
    boards(0,door.left,-.06,()=>seam,1)
    boards(door.left,door.right,door.h,()=>seam,4)
  }
  // Round the bottom corners of the split shakes with two axe cuts.
  for(let row=0;row<3;row++){
    const m=side?6:5
    for(let j=0;j<m;j++){
      const a=lerp(start,cut,j/m),b=lerp(start,cut,(j+1)/m)-.008
      const h=row*.277-.065+c.hand(.037),d=.09+row*.015+c.hand(.009)
      c.slab([p(a,h+.05,d),p(a+.048,h,d),p(b-.031,h+.006,d),p(b,h+.049,d),
        p(b,h+.39,d-.053),p(a,h+.39,d-.053)],scale(n,.074),c.tint(wood,.48))
    }
  }
  const transom=side?1.953:1.875
  boards(start,cut,transom,()=>seam,side?5:4)
  c.stage='Windows'
  rail(start-.067,cut+.044,sill,.111,silver)
  rail(start-.04,cut+.04,transom,.104)
  const lower=lerp(start,cut,side ? .37 : .61)
  c.pane([p(start,sill),p(cut,sill),p(cut,transom),p(start,transom)],n)
  c.muntins(()=>post(lower,sill,transom,.059,trim))

  // The tall casements came from three separate houses. Fit a short
  // piece over each head and batten the joints to the next frame.
  const casements=side?[[.066,.437,2.52,.14],[.626,.892,2.796,.22]]:
    [[.082,.287,2.694,.34],[.407,.55,2.94,.72],[.67,.951,2.449,.266]]
  let edge=0
  for(const [i,[l,r,bottom,gap]] of casements.entries()){
    const x=cut*l,u=cut*r,head=Math.min(top(x),top(u))-gap
    c.stage='Cladding'
    boards(edge,x,seam,top,1)
    if(i>0){
      const mid=(x+edge)/2
      c.beam(p(mid,seam,.089),p(mid+c.hand(.04),top(mid),.106),.064,.068,c.tint(trim),n)
    }
    boards(x,u,seam,()=>bottom,2)
    boards(x,u,head,top,2)
    edge=u
    c.stage='Windows'
    c.casing(i===1,()=>{
      for(const s of [x,u])post(s,bottom-.045,head+.054,.083,trim)
      rail(x-.087,u+.059,bottom,.104,silver)
      rail(x-.058,u+.055,head,.077,trim)
    })
    // One top-hinged pantry sash tips out above the steps.
    if(!side&&i===0){
      const sash=(s:number,t:number)=>{
        const h=(head-bottom)*t
        return p(s,head-h*Math.cos(.249),.094+h*Math.sin(.249))
      }
      c.pane([sash(x,1),sash(u,1),sash(u,0),sash(x,0)],n)
      c.muntins(()=>{
        for(const s of [x,u]){
          c.beam(sash(s,0),sash(s,1),.071,.074,c.tint(trim),n)
          c.beam(p(s,bottom+.16,.064),sash(s,.86),.032,.031,iron)
        }
        for(let j=0;j<=5;j++)c.beam(sash(x,j/5),sash(u,j/5),(j===0||j===5) ? .076 : .039,.062,silver,n)
      })
    }else{
      c.pane([p(x,bottom),p(u,bottom),p(u,head),p(x,head)],n)
      if(side&&i===1)c.muntins(()=>{
        for(let j=1;j<5;j++)rail(x,u,lerp(bottom,head,j/5),.037,silver)
      })
    }
  }
  c.stage='Cladding'
  boards(edge,cut,seam,top,1)
}

// Joists from the sleeping shelf run through the wall. The extra length
// holds a drying pole clear of the shingles, under the eave.
function shelf(c:Carpenter){
  const w=c.r.depth/2,x=c.r.span/2,y=2.283
  const a=.14,b=x-.098,z=w+.489
  c.stage='Floors'
  for(const u of [a,b])c.out.solid.mark('joists',()=>c.beam([u,y,-w-.12],[u,y,z+.175+c.hand(.06)],.126,.175,wood,up,.013))
  for(let j=0;j<6;j++){
    const u=lerp(a-.087,b+.061,(j+.5)/6)
    c.beam([u,y+.12,-w],[u,y+.12,w],(b-a+.13)/6,.081,c.tint(trim),up)
  }
  c.stage='Details'
  c.space.reserve(c.frame,[0,y+.42].flatMap(h=>[
    [a-.5,h,w-.98],[a+.041,h,w-.98],[a+.041,h,w-.32],[a-.5,h,w-.32]] as P[]),'loft ladder')
  for(const u of [w-.92,w-.4])c.beam([a-.43,0,u],[a-.039,y+.42,u],.074,.069,wood)
  for(let j=1;j<=8;j++){
    const t=j/8,m=lerp(a-.43,a-.039,t*y/(y+.42))
    c.tube([m,y*t,w-.976],[m,y*t,w-.333],.034,silver,7)
  }
  c.muntins(()=>{
    c.box([.792,y+.219,0],.893,.121,1.893,silver)
    c.box([.814,y+.343,-.719],.621,.124,.313,light)
    const pole=y+.125
    c.tube([a-.15,pole,z],[b+.152,pole,z],.044,trim,7,.035)
    for(const u of [a,b])c.tube([u-.039,pole,z],[u+.039,pole,z],.054,iron,8)
    // The wool rolls over the pole. The free edge hangs a little longer
    // at one corner, and the knotted fringe follows the same creases.
    const fold=(u:number,t:number):P=>{
      const wave=Math.sin(16*u+1.6*t)+.46*Math.sin(29*u-1.1*t)
      return [lerp(a+.103,b-.109,u)+.049*t,pole+.055-t*(1.41+.18*u+.039*wave),
        z+.063+.208*t+.054*wave*t]
    }
    // Keep the pale wool below the shader's redwood tint threshold.
    const wool:Surface=[.89,0,.74]
    const rows=[0,.069,.107,.67,.698,.731,.84,.884,.912,1]
    for(let i=0;i<15;i++){
      const u=i/15,v=(i+1)/15
      c.slab([fold(u,0),fold(v,0),[fold(v,0)[0],pole+.05,z-.06],[fold(u,0)[0],pole+.05,z-.06]],[0,.024,0],wool)
      for(let j=1;j<rows.length;j++){
        const lo=rows[j-1],hi=rows[j]
        c.slab([fold(u,lo),fold(v,lo),fold(v,hi),fold(u,hi)],[0,0,.019],j%2?wool:shadowWood)
      }
      const hem=fold((u+v)/2,1)
      c.tube(hem,add(hem,[.016,-.119+c.hand(.036),.018]),.019,wool,5,.012)
    }
  })
}

function stoop(c:Carpenter){
  const x=-c.r.span/2,z=-c.r.depth/2
  const lip=x-1.218
  c.space.landing(c.frame,[[x,-.062,z-.26],[lip,-.062,z-.26],[lip,-.062,.426],[x,-.062,.426]],.15)
  c.stage='Details'
  c.out.solid.mark('piles',()=>{
    for(const u of [z-.115,.29]){
      const p:P=[lip+.117,-.172,u]
      const foot=c.drop(add(p,[-.12,0,c.hand(.16)]),-.115)
      c.space.support(c.frame,foot,p,.17)
      c.tube(foot,p,.085,wood,7,.069)
    }
  })
  c.out.solid.mark('joists',()=>{
    for(const u of [z-.115,.29])c.beam([x+.52,-.17,u],[lip-.139,-.17,u],.12,.169,wood,up)
  })
  c.out.solid.mark('decking',()=>{
    for(let i=0;i<6;i++){
      const u=x-.107-.204*i
      c.beam([u,-.062,z-.26+c.hand(.025)],[u,-.062,.426-.023*i],.195,.083,c.tint(silver),up,.008)
    }
  })
  // The stairs dogleg downhill along the face of the tower.
  const head:P=[x-.631,-.073,z-.21]
  c.out.solid.mark('rails',()=>{
    const corner:P=[lip+.106,.786,.261]
    c.tube(lift(corner,-.983),lift(corner,.143),.064,wood,7,.051)
    c.beam(add(lift(head,.805),axisX,-.48),corner,.083,.078,trim,up,.011)
    for(const h of [.386,.793])c.beam([lip+.064,h,.256],[x,h+.043,.219],.088,.075,wood,up)
  })
  if(movingFlight(c,head,[-.62,0,-1.797],axisX,'dogleg'))return
  const toe=c.drop(add(head,[-.62,0,-1.797]),.019)
  const count=Math.max(4,Math.ceil((c.world(head)[1]-c.world(toe)[1])/.203))
  for(const dir of [-1,1]){
    const a=add(head,axisX,.481*dir),b=add(toe,axisX,.522*dir)
    c.out.solid.mark('stringers',()=>c.beam(lift(a,-.078),lift(b,-.07),.156,.081,wood,axisX,.008))
    if(dir<0)c.out.solid.mark('rails',()=>{
      const high=lift(a,.81),low=lift(b,.736)
      c.tube(lift(a,-.21),lift(high,.135),.053,trim,6)
      c.tube(c.drop(b,-.096),lift(low,.044),.059,wood,7)
      c.beam(mix(high,low,-.15),mix(high,low,1.09),.076,.078,silver,axisX,.009)
    })
  }
  c.out.solid.mark('treads',()=>{
    for(let j=1;j<=count;j++){
      const t=(j-.32)/count,p=mix(head,toe,t)
      c.beam(add(p,axisX,-.58+c.hand(.042)),add(p,axisX,.591),.271,.093,c.tint(j===2?trim:silver),up,.012)
    }
  })
}

// A short stack of split redwood forms a rain hood above the door.
// Set the lamp at the downhill corner, clear of the stair.
function rainHood(c:Carpenter){
  const x=-c.r.span/2,z=-c.r.depth/2,door=c.frame.entry!
  const a=z+door.left,b=z+door.right
  c.stage='Windows'
  c.casing(true,()=>{
    for(const u of [a,b])c.beam([x-.111,.054,u],[x-.111,door.h,u],.132,.073,trim,axisX)
    c.beam([x-.126,door.h,a-.086],[x-.126,door.h,b+.1],.144,.113,trim,axisX)
  })
  c.muntins(()=>{
    for(const t of [.37,.72]){
      const h=lerp(.696,1.938,t)
      c.beam([x-.045,h,a+.064],[x-.045,h,b-.064],.051,.053,silver,axisX)
    }
  })
  c.stage='Structure'
  const hood=(u:number,t:number):P=>[x-t,2.501-.361*t,u]
  for(const u of [a-.057,b+.057]){
    c.beam(hood(u,0),hood(u,1.028),.094,.116,wood,axisZ)
    c.out.solid.mark('braces',()=>c.beam([x-.073,1.693,u],hood(u,.733),.083,.111,trim,axisZ))
  }
  c.stage='Cladding'
  for(let i=0;i<7;i++){
    const u=lerp(a-.173,b+.173,(i+.5)/7)
    c.beam(lift(hood(u,.016),.087),lift(hood(u,1.103+c.hand(.087)),.087),.177,.075,c.tint(wood,.36),up,.008)
  }
  c.stage='Details'
  c.muntins(()=>{
    const cap=lift(hood(b+.057,.823),-.188)
    c.tube(cap,lift(cap,.178),.017,iron,6)
    c.tube(lift(cap,-.069),cap,.145,iron,8,.05)
    c.tube(lift(cap,-.253),lift(cap,-.07),.081,light,8)
    c.tube(lift(cap,-.281),lift(cap,-.241),.095,iron,8)
  })
}

// Everything over the drying rack was added later. The short ends of
// the boards meet the old fascia, with the long ones over the blanket.
// A peeled fork sits on the joist just outside the rod's iron ferrule.
function kickUp(c:Carpenter){
  c.stream('forked alder')
  const {depth,span,eave}=c.r
  const start=-span/2-.164,end=span/2-.462,z=depth/2+eave
  const reach=(x:number)=>lerp(.73,1.391,(x-start)/(end-start))
  const p=(x:number,d:number):P=>[x,roofAt(c.r,[x,0,z])-.046+.906*d,z+d]
  const batten=(x:number)=>p(x,reach(x)-.136)
  c.stage='Roof'
  c.out.solid.mark('rafters',()=>{
    c.beam(batten(start-.134),batten(end+.226),.119,.153,wood,up,.009)
    for(const x of [start+.123,-.8,.14,end-.081]){
      c.beam(p(x,-.104),p(x,reach(x)+c.hand(.094)),.103,.112,c.tint(trim),up,.011)
    }
  })
  const joints=[0,.094,.176,.301,.384,.489,.566,.66,.795,.855,.944,1]
  for(let i=1;i<joints.length;i++){
    const x=lerp(start,end,joints[i-1]),u=lerp(start,end,joints[i])-.008
    const h=.144+c.hand(.024),over=c.hand(.098)
    c.slab([lift(p(x,-.06),h),lift(p(u,-.06),h),lift(p(u,reach(u)+over),h),lift(p(x,reach(x)+over),h)],
      [0,.094,0],c.tint(i===4||i===9?silver:wood,.28),.008)
  }
  c.stage='Structure'
  c.out.solid.mark('braces',()=>{
    const foot:P=[.14,2.332,depth/2+.613],fork:P=[.238,3.69,z+.611]
    c.tube(foot,fork,.093,wood,7,.072)
    c.tube(fork,batten(.715),.075,silver,7,.052)
    c.tube(fork,batten(-.203),.07,trim,6,.047)
    c.tube(mix(foot,fork,.72),add(mix(foot,fork,.72),[.235,.217,.072]),.05,wood,6,.022)
    for(const t of [.052,.804,.855])c.tube(mix(foot,fork,t),mix(foot,fork,t+.039),t<.1 ? .098 : .083,iron,8)
    const a:P=[-span/2,3.951,depth/2+.071]
    c.beam(a,batten(start+.123),.114,.095,c.tint(wood),axisX,.009)
  })
}

export function finishTower(c:Carpenter){
  if(c.r.id!=='a'||!c.frame.entry?.active)return
  c.stream('weaving room')
  lights(c,false)
  lights(c,true)
  shelf(c)
  stoop(c)
  rainHood(c)
  kickUp(c)
  c.stage='Roof'
  const {span,depth,eave}=c.r
  c.out.solid.mark('rafters',()=>{
    for(const t of [-.49,-.19,.11,.478]){
      const at=(x:number):P=>[x,roofAt(c.r,[x,0,t*depth])-.076,t*depth]
      c.beam(at(-span/2-eave-.236+c.hand(.104)),at(span/2+eave+.18),.12,.155,c.tint(wood),up,.013)
    }
  })
}
