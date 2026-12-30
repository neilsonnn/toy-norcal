import {movingFlight} from '../foundation'
import {lot,section,type Design} from '../recipe'
import {type Carpenter,iron,light,shadowWood,silver,steel,trim,wood} from '../joinery'
import {add,axisX,distance,lift,mix,next,scale,unit,up,type P} from '../math'
import {crown} from '../layout'
import {pavilion,runoff} from '../envelope'
import {settle} from '../roofSurface'
import {placeFlue} from '../roof'

export const roost:Design={
  version:1,seed:6151,name:'The tape room',family:'Lookouts',
  sources:['2424','2425','pin-8','druid-studio'],
  note:'A place to record the birds. Someone has spliced two new steps into the hanging walk and left a reel on the fold-down desk.',
  lot:{...lot,grade:8,aspect:-19,trees:3,stones:3,ferns:5},
  parts:[section('a','Octagonal studio',{
    name:'Listening room',plan:'custom',span:3.14,depth:2.91,y:2.89,
    corners:[[-.27,.5],[.255,.5],[.5,.204],[.463,-.265],[.113,-.5],[-.241,-.48],[-.5,-.205],[-.492,.242]],
    turn:18,roll:-11.5,pitch:-2.2,wall:2.28,flare:.076,roof:'folded',ridge:-.294,rise:1.54,eave:.754,
    cover:'shingle',cladding:'staves',wear:.66,rough:.88,trim:.83,
    door:'glazed',jamb:0,access:'none',room:'empty',panes:1,
    width:.94,height:.49,sill:.395,other:{front:{window:'none'},back:{window:'diamond'},right:{swing:13}},
  })],
}

// The fork of a particular tree sets the end of each rib. One long
// limb reaches all the way out over the listening ledge.
function canopy(c:Carpenter){
  const {ring,center}=pavilion(c.r,runoff(crown(c.r),c.r.eave))
  const offsets:P[]=[[-.38,.21,.18],[-.12,.131,-.14],[.75,.52,-.024],[.067,-.02,.043],
    [.14,.118,-.17],[.06,.22,.063],[-.11,.018,-.28],[.127,.08,-.04]]
  const tips=ring.map((q,i)=>settle(c,add(q,offsets[i])))
  return {tips,eye:settle(c,add(center,[.08,0,-.143]))}
}

export function roofRoost(c:Carpenter){
  if(c.r.id!=='a'||c.r.roof!=='folded'||c.frame.path.length!==8)return false
  const {eye,tips}=canopy(c),walls=crown(c.r)
  const peak=add(eye,[.092,.221,.024])
  c.stage='Roof'
  for(const [i,a] of tips.entries()){
    c.stream('split cedar/'+i)
    const b=next(tips,i)
    // Measure around each fold at a fixed distance down from the eye.
    const fan=(radius:number,t:number)=>mix(eye,mix(a,b,t),radius)
    const left=fan(.294,0),right=fan(.294,1)
    const lip=lift(left,.091),rim=lift(right,.091)
    const rows=distance(eye,mix(a,b,.5))>2.8?5:4
    const reach=(j:number)=>.294+.706*j/rows
    c.out.solid.mark('rafters',()=>{
      const tip=fan(i===2 ? 1.146 : 1.085+c.hand(.061),0)
      c.beam(left,tip,.121,.154,c.tint(wood),up,.014)
      c.beam(a,b,.113,.142,c.tint(wood),up,.014)
      c.beam(lip,rim,.107,.118,c.tint(trim),up,.009)
      c.beam(lip,peak,.064,.078,wood,up)
      c.beam(walls[i],fan(.685,0),.11,.106,c.tint(trim))
      for(let j=1;j<rows;j++){
        const k=reach(j)
        c.beam(fan(k,-.012),fan(k,1.018),.087,.068,shadowWood,up)
      }
    })
    c.pane([lip,rim,peak],up)
    const out=unit([a[0]+b[0],0,a[2]+b[2]])
    c.pane([walls[i],next(walls,i),fan(.685,1),fan(.685,0)],out)
    // Shakes split by hand. Work uphill, lap the courses, leave a short
    // row of fresh offcuts where the downhill point needed repairs.
    for(let row=rows-1;row>=0;row--){
      const top=reach(row),base=reach(row+1)
      const width=distance(fan(base,0),fan(base,1))
      const count=Math.max(2,Math.round(width/(.394+c.hand(.051))))
      let lo=0
      for(let j=0;j<count;j++){
        const hi=j===count-1?1:(j+1+c.hand(.24))/count
        const tail=base+(row===rows-1 ? .052+c.hand(.072) : .021+c.hand(.032))
        const head=top-(row===0?0:.033)
        const rise=.133+c.hand(.031)
        const shake=[lift(fan(head,lo),.047),lift(fan(head,hi),.051),
          lift(fan(tail+c.hand(.024),hi-.002),rise),lift(fan(tail,lo+.002),rise+c.hand(.028))]
        const mended=i===1&&row===rows-1&&j>=count-2
        if(!c.broken(shake[0]))c.slab(shake,[0,.082,0],c.tint(mended?silver:c.rand()<.17?trim:wood,.345),.012)
        lo=hi
      }
    }
    if(i%2===0)c.beam(lift(left,.121),lift(fan(i===2?1.082:1.036,0),.156),.143,.061,c.tint(trim),up,.008)
  }
  c.tube(lift(peak,-.036),lift(peak,.061),.108,iron,8,.06)
  if(c.r.stove)placeFlue(c,mix(eye,mix(tips[4],tips[5],.5),.46))
  return true
}

// The four high points of the parasol sit on peeled poles. Each bends
// around the floor beam and kicks back under it between the splayed legs.
function forks(c:Carpenter){
  const {tips}=canopy(c),path=c.frame.path
  c.stage='Footings'
  const seat=(i:number)=>lift(scale(path[i],i===2?1.233:1.081),-.16)
  for(const i of [0,2]){
    const near=seat(i),far=seat(i+4)
    const a=mix(near,far,i===2 ? -.248 : -.144),b=mix(near,far,1.168)
    c.out.solid.mark('joists',()=>c.beam(a,b,.173,.222,c.tint(wood),up,.012))
  }
  const points=[0,2,4,6].map(i=>{
    const knee=seat(i)
    const head=lift(tips[i],-.048)
    const foot=c.drop(add(scale(path[i],i===2 ? .536 : .72+c.hand(.196)),[c.hand(.215),0,c.hand(.248)]),-.12)
    const crooked=add(mix(foot,knee,.55),[c.hand(.172),0,c.hand(.14)])
    c.space.support(c.frame,foot,knee,.25)
    c.out.solid.mark('piles',()=>{
      c.tube(foot,crooked,.136,c.tint(wood),7,.12)
      c.tube(crooked,knee,.122,c.tint(wood),7,.101)
      c.tube(crooked,add(lift(crooked,.162),unit(path[i]),.184),.073,c.tint(wood),7,.047)
    })
    return {knee,head,i}
  })
  c.stage='Structure'
  c.out.solid.mark('uprights',()=>{
    for(const {knee,head,i} of points){
      const bend=add(mix(knee,head,i===2 ? .338 : .52),[c.hand(.147),0,c.hand(.132)])
      c.tube(knee,bend,.102,c.tint(wood),7,.094)
      c.tube(bend,head,.096,c.tint(wood),7,.067)
      c.tube(bend,add(lift(bend,.17),unit(path[i]),.238),.061,trim,6,.039)
      c.tube(mix(knee,bend,.058),mix(knee,bend,.129),.108,iron)
      if(i===2)c.tube(mix(bend,head,.46),mix(head,tips[3],.347),.071,c.tint(wood),7,.046)
    }
  })
}

function gangway(c:Carpenter){
  const lip=c.r.depth/2,edge=lip+.883
  c.stage='Details'
  c.out.solid.mark('stringers',()=>{
    c.beam([-.87,-.189,edge],[.85,-.189,edge],.11,.146,wood,up,.01)
    for(const x of [-.71,0,.71])c.beam([x,-.19,lip-.68],[x,-.19,edge-.043],.125,.153,wood,up,.01)
  })
  c.out.solid.mark('decking',()=>{
    for(let j=0;j<5;j++){
      const z=lip+.087+.177*j,w=1.18-.021*j*j
      c.beam([-w,-.074,z],[w+c.hand(.044),-.074,z],.171,.095,c.tint(j===0?wood:silver),up,.008)
    }
  })
  // Sling the treads between two cables, with a deeper droop on the hand ropes.
  const top:P=[-.09,-.116,edge]
  if(movingFlight(c,top,[-1.14,0,2.14],axisX,'suspended'))return
  const foot=c.drop([-1.23,0,edge+2.14],.07)
  const n=Math.max(6,Math.ceil((c.world(top)[1]-c.world(foot)[1])/.197))
  function line(t:number,side:number,rail=false){
    const sag=4*t*(1-t)*(rail ? .205 : .116)
    return lift(add(mix(top,foot,t),axisX,side*.4), (rail ? .835 : 0)-sag)
  }
  for(const side of [-1,1]){
    c.out.solid.mark('stringers',()=>{
      for(let j=0;j<n;j++)c.tube(line(j/n,side),line((j+1)/n,side),.035,shadowWood,6)
    })
    c.out.solid.mark('rails',()=>{
      for(const t of [0,1]){
        const p=line(t,side),end=lift(line(t,side,true),.122)
        c.tube(t?c.drop(p,-.14):lift(p,-.156),end,.061,wood,7,.05)
        c.tube(lift(end,-.148),lift(end,-.085),.067,silver)
      }
      for(let j=0;j<n;j++){
        const a=line(j/n,side,true)
        c.tube(a,line((j+1)/n,side,true),.024,trim,6)
        if(j%2===1)c.tube(a,line(j/n,side),.014,shadowWood,5)
      }
    })
  }
  c.out.solid.mark('treads',()=>{
    for(let j=1;j<=n;j++){
      const p=lift(line(j/n,0),.041),w=.492+c.hand(.033)
      c.beam(add(p,axisX,-w),add(p,axisX,w),.216,.072,c.tint(j===2||j===6?silver:wood),up,.007)
    }
  })
}

// The last floor beam doubles as a listening ledge. Keep the reels
// clear of the doorway and just beyond the shadow of the canopy.
function fieldRecorder(c:Carpenter){
  c.stage='Details'
  const x=.666,y=.59,z=c.r.depth/2+.436
  const p=(u:number,v:number,w:number):P=>[x+u,y+v,z+w]
  for(const end of [-.35,.35]){
    c.beam(p(.092,-.768,end),p(.092,0,end),.073,.089,wood)
    c.beam(p(.091,-.377,end),p(.403,-.044,end),.053,.066,trim)
  }
  c.out.solid.mark('infill',()=>{
    c.box(p(.201,0,0),.5,.087,.915,silver)
    c.box(p(.215,.109,0),.375,.141,.697,shadowWood)
    c.box(p(.224,.183,0),.336,.016,.63,iron)
    c.box(p(.049,.368,0),.043,.408,.69,trim)
    c.box(p(.074,.368,0),.013,.341,.618,shadowWood)
    for(const z of [-.148,.148]){
      c.tube(p(.196,.194,z),p(.196,.229,z),.132,light,12)
      c.tube(p(.196,.229,z),p(.196,.257,z),.037,iron)
    }
    for(let i=0;i<3;i++)c.tube(p(.363,.194,i*.069-.07),p(.363,.221,i*.069-.07),.022,steel)
  })
}

export function finishRoost(c:Carpenter){
  if(c.r.id!=='a')return
  c.stream('listening room')
  if(c.r.roof==='folded'&&c.frame.path.length===8)forks(c)
  gangway(c)
  fieldRecorder(c)
}
