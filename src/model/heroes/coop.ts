import { type Carpenter, iron, shadowWood, silver, steel, trim, wood, zinc } from '../joinery'
import { add, lerp, lift, mix, polar, tau, up, type P } from '../math'
import { pointOnWall } from '../openings'
import { roofAt } from '../profile'
import { lot, section, type Design } from '../recipe'
import { placeItem } from './fittings'

export const coop:Design={
  version:1,seed:6158,name:'The breakfast hatch',family:'Cabins',sources:['2416','2417','2419','2422','2434'],
  note:'They lifted half the coop roof to let in the morning. The old egg hatch folds down for two cups of coffee. One stool is still pulled out.',
  lot:{...lot,grade:6,aspect:-156,trees:2,ferns:7,stones:3},
  parts:[
    section('coop','Chicken coop',{name:'The old henhouse',span:3.78,depth:3.28,y:.928,turn:7,roll:2.01,pitch:1.21,
      skew:0,taper:0,flare:0,wall:2.22,roof:'monitor',rise:1.716,ridge:-.147,fall:.395,
      cover:'patchwork',eave:.315,foot:'poles',spacing:3.94,room:'sitting',fitting:'none',
      deck:'stoop',projection:1.13,jamb:.637,wear:.82,rough:.98,window:'none',
      other:{front:{window:'salvage',sill:.271,height:.614,width:.796,offset:-.59,panes:2,swing:26},
        back:{window:'ribbon',sill:.639,width:.773,height:.225,panes:5}}}),
    section('bunk','Lean-to',{name:'A bed under the eaves',parent:'coop',dock:'left',x:.388,z:.375,y:-.03,
      span:1.82,depth:2.69,turn:-8,roll:7.4,pitch:5.6,flare:.101,skew:-.196,taper:.226,
      wall:1.955,rise:.81,roof:'lean',fall:.301,rough:.985,
      cladding:'shakes',cover:'boards',eave:.384,room:'bedroom',fitting:'none',foot:'poles',
      window:'none',other:{front:{window:'grid',width:.647,height:.564,sill:.255,panes:2},
        left:{window:'pane',width:.479,sill:.31,height:.464}}}),
    // Turn the shed back to front so the short pitch falls into the valley.
    section('hatch','Side room',{name:'Kitchen and breakfast step',parent:'coop',dock:'right',z:.315,y:-.147,
      turn:180,roll:6.34,pitch:1.25,corners:[[-.145,.105],[0,0],[0,0],[0,0]],
      span:2.22,depth:2.65,wall:2.138,rise:1.178,fall:-.357,roof:'shed',cover:'patchwork',
      eave:.391,cladding:'staves',foot:'poles',entry:'back',deck:'front',projection:1.42,
      access:'none',room:'empty',window:'none',rough:.961,wear:.73,
      other:{back:{cladding:'open'},left:{window:'grid',width:.443,height:.385,sill:.438,offset:.423,panes:3,cladding:'salvaged'},
        front:{window:'pane',width:.575,height:.49,sill:.36}}}),
  ],
}

// A pair of forked poles carry the old split rails over the step.
function entry(c:Carpenter){
  const d=c.frame.entry!
  if(!d.active||c.r.deck!=='stoop')return
  const {center,edge,left,right,h}=d
  const at=pointOnWall(c.r,edge)
  const p=(x:number,y:number,z:number)=>at(center+x,y,z)
  c.stage='Structure'
  const y=h+.024
  const rake=(x:number,z:number)=>y-.089*x-.033*z
  for(const s of [-1,1]){
    const heel=p(.765*s,-.071,s<0?.91:1.064)
    const x=s<0?-.603:.848
    const head=p(x,rake(x,1.094),1.094)
    const crotch=add(mix(heel,head,s<0?.538:.684),[.061,0,-.073])
    c.out.solid.mark('uprights',()=>{
      c.tube(heel,crotch,.087,wood,7,.068)
      c.tube(crotch,head,.073,wood,7,.056)
    })
    c.out.solid.mark('braces',()=>{
      c.tube(crotch,p(lerp(.675*s,x,.37),rake(x,.411),.411),.052,c.tint(wood),6,.038)
      c.tube(mix(crotch,head,.38),p(.361*s,rake(.361*s,1.094),1.094),.045,trim,6,.03)
    })
    const end=s<0?1.507:1.297
    c.beam(p(.675*s,rake(.675*s,0)+.074,0),p(lerp(.675*s,x,end/1.094),rake(x,end)+.074,end),.109,.136,wood,up,.013)
  }
  c.beam(p(-.921,rake(-.921,1.094),1.094),p(1.037,rake(1.037,1.094),1.094),.121,.155,trim,up,.013)
  for(const [a,z,b,d] of [[-.869,.444,.94,.392],[-1.132,.666,1.014,.739],[-.806,1.047,1.221,.966],[-.935,1.349,.985,1.213]]){
    c.beam(p(a,rake(a,z)+.172,z),p(b,rake(b,d)+.172,d),
      .092+c.hand(.027),.071,c.tint(silver),up,.007)
  }

  // Remnants of a pair of shutters, bookmatched below the old peephole.
  c.stage='Windows'
  const half=(right-left)/2-.065
  // The last of the window paint went on three strips around the door.
  c.casing(true,()=>{
    const side=(right-left)/2
    for(const x of [-side,side])c.beam(p(x,.075,.143),p(x,h-.056,.143),.102,.046,trim,edge.out,.006)
    c.beam(p(-side-.093,h,.205),p(side+.076,h,.205),.097,.05,trim,edge.out,.007)
  })
  const floor=.123,top=h*.73-.043
  for(const s of [-1,1]){
    const a=.021*s,b=(half-.021)*s
    for(let i=0;i<6;i++){
      const lo=lerp(floor,top,i/6),hi=lerp(floor,top,(i+1)/6)
      const drop=(v:number)=>.195*Math.sin(v*Math.PI/6)
      c.slab([p(a,lo+.006,.04),p(b,lo+drop(i)+.006,.04),p(b,hi+drop(i+1),.04),p(a,hi,.04)],
        [0,0,.039],c.tint(i===2?wood:shadowWood,.27),.006)
    }
  }
  for(const x of [-half,0,half])c.beam(p(x,floor,.053),p(x,top,.053),.041,.045,trim)
  for(const t of [floor,top])c.beam(p(-half,t,.049),p(half,t,.049),.063,.05,trim)
  for(const t of [.255,top-.106]){
    c.beam(p(-.464,t,.091),p(-.181,t,.091),.049,.024,iron)
    c.tube(p(-.457,t-.044,.091),p(-.457,t+.044,.091),.023,steel,6)
  }
}

// The kitchen was added last. Its wall faces the same way as the door
// but sits on the back edge of its own little reversed shed.
function kitchen(c:Carpenter){
  const {span,depth,other}=c.r
  if(other.back?.cladding!=='open')return
  const p=(x:number,y:number,z=0):P=>[-x,y,-depth/2-z]
  const height=(x:number)=>roofAt(c.r,p(x,0))
  const half=span/2,w=.727,lo=.776,hi=1.883
  c.stage='Structure'
  c.beam(p(-half,height(-half)-.057),p(half,height(half)-.057),.148,.132,wood)
  for(const x of [-w,w])c.beam(p(x,-.08,.01),p(x,height(x),.01),.098,.167,trim)
  for(const t of [lo,hi])c.beam(p(-w-.096,t,.035),p(w+.096,t,.035),.109,.193,trim)
  // A crooked sapling shores up the long, sinking outside corner.
  const foot=c.drop(p(half+.874,0,.443),-.076)
  const tip=p(half+.244,height(half+.244)-.103,.291)
  const elbow=add(mix(foot,tip,.62),[.095,0,.064])
  c.out.solid.mark('braces',()=>{
    c.tube(foot,elbow,.088,wood,7,.079)
    c.tube(elbow,tip,.083,wood,7,.057)
    c.tube(elbow,p(half+.047,height(half)-.321,.06),.062,trim,6,.038)
    c.beam(p(half+.058,.063,.326),mix(foot,elbow,.226),.117,.054,silver)
  })
  c.out.solid.mark('rafters',()=>{
    c.beam(p(half-.188,height(half-.188)-.087,.288),p(half+.521,height(half+.521)-.087,.288),.148,.174,wood,up,.012)
  })
  c.stage='Cladding'
  const board=(a:number,b:number,y:number,h:number,k=h)=>{
    const z=.049+c.hand(.016)
    c.slab([p(a,y,z),p(b-.007,y+c.hand(.022),z),p(b-.007,k,z),p(a,h,z)],
      [0,0,-.105],c.tint(wood,.31),.009)
  }
  for(const [a,b] of [[-half,-w],[w,half]]){
    const mid=lerp(a,b,.53)
    board(a,mid,-.082,height(a),height(mid))
    board(mid,b,-.099,height(mid),height(b))
  }
  for(let i=0;i<6;i++){
    const a=lerp(-w,w,i/6),b=lerp(-w,w,(i+1)/6)
    board(a,b,-.072,lo)
    board(a,b,hi,height(a),height(b))
  }

  c.beam(p(-w-.103,hi+.058,.114),p(.888,height(.888)-.183,.104),.145,.052,c.tint(trim),up,.008)
  // The last light has been spliced back onto the painted sash.
  const width=w-.045,hinge=hi-.045,table=lo-.046
  const reach=.676,length=hinge-table-reach
  const sash=(x:number,t:number)=>p(x,hinge-.496*t*length,.126+.868*t*length)
  c.stage='Windows'
  c.pane([sash(-width,0),sash(width,0),sash(width,1),sash(-width,1)],[0,.868,-.496])
  c.casing(true,()=>c.muntins(()=>{
    for(const t of [0,1])c.beam(sash(-width,t),sash(width,t),.065,.078,trim,up)
    for(const x of [-width,-.219,.147,width])
      c.beam(sash(x,0),sash(x,1),Math.abs(x)===width?.069:.038,.064,trim,[1,0,0])
  }))
  c.muntins(()=>{
    c.beam(sash(.392,-.021),sash(.346,1.135),.105,.067,wood,[1,0,0])
    c.beam(sash(.312,1.024),sash(width+.062,1.024),.093,.105,silver,up)
  })
  // The floor tipped but the cups need to stand level. Cut the shim at
  // the high end and hang the far corner on a length of baling wire.
  const m=c.frame.matrix.elements
  const leaf=(x:number,z:number)=>p(x,table+(x*m[1]+(z-.136)*m[9])/m[5],z)
  for(const x of [-width,width]){
    c.beam(p(x,hinge-(x<0?.393:.508),.106),sash(x,.904),x<0?.029:.047,.037,x<0?iron:trim)
    if(x>0)c.tube(p(w,1.419,.113),lift(leaf(x,.714),-.022),.013,iron,5)
    else c.beam(p(-w,.154,.051),lift(leaf(x,.707),-.097),.076,.059,trim)
    c.tube(leaf(x-.082,.142),leaf(x+.082,.142),.024,zinc,8)
    c.beam(lift(leaf(x,.115),-.078),lift(leaf(x,.805),-.078),.071,.081,wood,up)
  }
  for(let i=0;i<3;i++){
    const a=.138+reach*i/3,b=a+reach/3-.006,x=-w+c.hand(.042),y=w+c.hand(.039)
    c.slab([leaf(x,a),leaf(y,a),leaf(y+.014,b),leaf(x-.012,b)],[0,.052,0],c.tint(silver),.006)
  }
  c.stage='Details'
  c.muntins(()=>{
    for(const [x,z,angle,h] of [[-.361,.936,.235,.388],[.41,1.156,1.512,.427]]){
      const base=p(x,h,z)
      const leg=(a:number,r:number,y:number)=>add(base,polar(r,a,y-h))
      for(let i=0;i<3;i++){
        const a=angle+i*tau/3
        c.tube(leg(a,.216,-.042),leg(a,.119,h),.024,wood,6,.039)
        c.tube(leg(a,.172,.14),leg(a+tau/3,.172,.14),.017,trim,6)
      }
      c.tube(lift(base,-.053),base,.196,wood,9,.211)
      c.tube(base,lift(base,.017),.209,silver,9,.196)
    }
  })
  placeItem(c,leaf(-.386,.58),.165,'mug',.51)
  placeItem(c,leaf(.294,.461),.184,'mug',-2.3)
}

export function finishCoop(c:Carpenter){
  c.stream('breakfast')
  if(c.r.id==='coop')entry(c)
  if(c.r.id==='hatch')kitchen(c)
}
