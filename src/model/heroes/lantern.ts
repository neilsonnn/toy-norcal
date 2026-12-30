import { type Carpenter, iron, light, shadowWood, silver, trim, wood, zinc } from '../joinery'
import { add, axisZ, lift, mix, polar, rad, up, type P } from '../math'
import { pointOnWall } from '../openings'
import { roofAt } from '../profile'
import { lot, section, type Design } from '../recipe'

// Flatten one chord of the little drum to fit a single piece of plate glass.
const corners = [-45,45,62,79,116,146,179,210,245,281].map((a):[number,number]=>
  [Math.sin(a*rad)/2, Math.cos(a*rad)/2])
export const lantern:Design={
  version:1,seed:6156,name:'One more chapter',family:'Round houses',sources:['2430','2417','pin-9'],
  note:'A whole sheet of glass looks out across the roof. Six mismatched rungs lead past it to a canvas chair and a book left open to the sky.',
  lot:{...lot,grade:3,aspect:159,trees:2,ferns:6,stones:4},
  parts:[
    section('stacks','Cabin',{name:'The lending room',span:3.74,depth:2.97,y:.323,turn:11,
      wall:2.12,roof:'flat',movingFlue:[.42,.39],fall:-.046,eave:.54,cover:'boards',foot:'skids',spacing:3.12,
      cladding:'salvaged',entry:'right',door:'glazed',jamb:-.47,deck:'stoop',projection:.84,
      room:'sitting',window:'pane',width:.382,offset:.79,height:.545,sill:.271,wear:.74,rough:.89,
      other:{left:{window:'none'},right:{window:'grid',width:.74,panes:2,offset:0,cladding:'staves'},
        back:{window:'salvage',width:.49,offset:0}}}),
    section('bindery','Side room',{name:'Bed by the stove',parent:'stacks',dock:'left',y:0,z:-.234,roll:2.2,pitch:-1.2,turn:-3.3,
      span:2.04,depth:2.32,wall:1.91,roof:'shed',rise:.26,fall:-.079,cover:'patchwork',
      cladding:'lap',window:'pane',sill:.365,height:.42,width:.636,stove:true,foot:'stone',
      room:'bedroom',rough:.84,wear:.72,other:{right:{window:'none'},left:{window:'grid',panes:3}}}),
    section('lantern','Cabin',{name:'Round reading light',parent:'stacks',dock:'above',x:-.409,z:-.135,y:.241,roll:-5.9,pitch:1.85,flare:.049,
      plan:'custom',corners,span:3.026,depth:3.026,turn:4,wall:1.673,roof:'shed',rise:.146,
      fall:-.076,eave:.397,cover:'boards',cladding:'staves',door:'none',foot:'none',
      room:'empty',window:'none',wear:.61,rough:.82,
      other:{front:{window:'pane',width:.98,sill:.153,height:.743},
        right:{window:'pane',width:.978,sill:.16,height:.725},
        left:{window:'pane',width:.865,sill:.251,height:.561},
        back:{window:'grid',width:.97,sill:.26,height:.51,panes:2}}}),
  ],
}

// The round roof slipped out over the ladder. Its last three boards
// fold down across the grain. Uphill, the old flashing curls back up.
function cap(c:Carpenter,x:number,z:number):P {
  const dip=Math.max(0,x-c.r.span*.468)
  const curl=Math.max(0,-x-c.r.span*.482)
  return [x,roofAt(c.r,[x,0,z])+.104-.64*dip*dip+.61*curl*curl,z]
}
function brim(c:Carpenter,i:number,side:number){
  const a=Math.PI*i/14,r=c.r.span/2+c.r.eave
  const end=side===1?[0,.09,.01,.109,.04,-.02,.016,.068,-.041,.014,0,0,.093,.14,0][i]:0
  return cap(c,.128-r*Math.cos(a),-.086+side*(r*Math.sin(a)+end))
}
export function roofLantern(c:Carpenter){
  if(c.r.id!=='lantern'||c.r.roof!=='shed')return false
  c.stage='Roof'
  c.stream('the brim')
  const rim=(i:number,side:number)=>brim(c,i,side)
  // Narrow offcuts face the downhill edge where a full board split.
  for(let i=0;i<14;i++){
    const a=rim(i,1),b=rim(i+1,1),d=rim(i+1,-1),e=rim(i,-1)
    const board=i===0?[a,b,d]:i===13?[a,b,e]:[a,b,d,e]
    if(!c.broken(mix(a,d,.5)))c.slab(board,[0,.115,0],c.tint(i===11?trim:wood,.37),.01)
    c.out.solid.mark('rafters',()=>{
      if(i>0&&i%2)c.beam(lift(a,-.145),lift(e,-.145),.107,.123,shadowWood,up)
      for(const [p,q] of [[a,b],[d,e]]){
        c.beam(lift(p,-.092),lift(q,-.092),.102,.164,c.tint(trim),up,.008)
        const patch=i===2||i===8||i===12
        c.beam(lift(p,-.017),lift(q,patch?.016:-.017),patch?.173:.123,patch?.079:.064,patch?silver:zinc,up)
      }
    })
  }
  // A folded patch made from the short end of a sheet of tin.
  for(const i of [11,12,13]){
    const at=(j:number,t:number)=>lift(mix(rim(j,1),rim(j,-1),t),.038)
    if(i===13)c.slab([at(i,.14),at(i+1,0),at(i,.84)],[0,.039,0],zinc)
    else c.slab([at(i,.14),at(i+1,.14),at(i+1,.84),at(i,.84)],[0,.039,0],zinc)
    c.beam(at(i,.14),at(i+1,.14),.045,.038,iron,up)
  }
  return true
}

// One worn beach chair on crossed sticks. Its four feet are cut to the
// crooked roof. The canvas sags below the spine of the open book.
function reader(c:Carpenter){
  c.stage='Details'
  const base=cap(c,-.58,.06)[1]+.029
  const point=(s:number,y:number,d:number):P=>[-.58+s*.82-d*.572,base+y,.06+s*.572+d*.82]
  const foot=(s:number,d:number)=>{
    const [x,,z]=point(s,0,d)
    return lift(cap(c,x,z),-.017)
  }
  c.muntins(()=>{
    for(const u of [-1,1]){
      const s=u*.343
      c.beam(foot(s,.51),point(s,1.05,-.48),.066,.081,silver)
      c.beam(foot(s,-.51),point(s,.433,.387),.062,.075,trim)
      c.beam(point(s,.597,-.166),point(s,.582,.35),.092,.046,silver,up)
      c.beam(point(s,.582,.296),point(s,.36,.21),.04,.042,iron)
    }
    const sling=[[.442,.394],[.314,.183],[.28,.033],[.312,-.114],[.493,-.232],[1.023,-.458]]
    for(const [h,d] of [sling[0],sling.at(-1)!])
      c.beam(point(-.394,h,d),point(.394,h,d),.071,.069,wood)
    for(let i=1;i<sling.length;i++){
      const [y,z]=sling[i-1],[h,d]=sling[i]
      c.slab([point(-.304,y,z),point(.304,y,z),point(.304,h,d),point(-.304,h,d)],[0,.018,.016],light)
    }
    for(const side of [-1,1]){
      const page=[point(0,.352,.03),point(.228*side,.434,.02),point(.228*side,.488,.305),point(0,.406,.313)]
      c.slab(page,[0,.049,0],shadowWood)
      c.slab(page.map(p=>lift(p,.009)),[0,.034,0],light)
    }
  })
}

function ladder(c:Carpenter){
  c.stage='Details'
  const lower=c.layout.frames.get('stacks')
  if(!lower)return
  const angle=.711,outward=polar(1,angle),side=polar(1,angle+Math.PI/2)
  // Both feet stay on the lower roof as the drum tips away from vertical.
  const rail=(sign:number,t:number)=>{
    const anchor=brim(c,sign<0?10:11,1)
    const top=add(anchor,outward,.081)
    const p=lower.toLocal(c.world(add(polar(c.r.span/2+c.r.eave+.493,angle),side,sign*.258+.067)))
    p[1]=roofAt(lower.region,p)+.133-sign*.012
    return mix(c.frame.toLocal(lower.toWorld(p)),top,t)
  }
  // One stile was mended with the end of a shutter and a tin strap.
  c.muntins(()=>{
    c.casing(true,()=>{
      c.beam(rail(-1,0),rail(-1,1.156),.077,.096,trim,outward,.009)
      c.beam(rail(1,.38),rail(1,1.064),.086,.093,trim,outward,.009)
    })
    c.beam(rail(1,0),rail(1,.391),.095,.108,silver,outward,.009)
    const strap=(t:number)=>add(rail(1,t),side,.052)
    c.beam(strap(.246),strap(.519),.096,.042,zinc,side)
    for(const t of [.28,.479])c.tube(strap(t),add(strap(t),side,.038),.023,iron)
    for(const u of [-1,1]){
      const hook=rail(u,.963)
      c.beam(hook,add(hook,outward,-.195),.047,.052,iron)
    }
    for(const [i,t] of [.136,.289,.463,.617,.756,.93].entries()){
      const a=add(rail(-1,t),side,-.049-c.hand(.036))
      const b=add(rail(1,t+c.hand(.026)),side,i===3?.115:.054)
      c.casing(i!==1&&i!==3,()=>c.beam(a,b,i===3?.094:.065,.089,c.tint(silver),outward,.006))
    }
  })
}

// A leaning remnant of rose lattice. One diagonal run has sheared away
// above the last crossing. Two stubs end on the remaining laths.
function lattice(c:Carpenter){
  c.stage='Details'
  const z=c.r.depth/2,w=1.197,high=1.911
  const p=(x:number,h:number,d=0):P=>[x-1.164+h*.117,h+.133*(.5-x/w),z+.664-h*.181+d]
  for(const x of [0,w]){
    const a=p(x,high)
    c.beam(c.drop(p(x,-.326),-.034),a,.079,.075,wood)
    c.beam(a,p(x,high+.074,-.309),.069,.073,trim)
  }
  c.beam(p(0,.074),p(w,.074),.073,.086,trim)
  c.beam(p(.015,high),p(w+.136,high-.036),.072,.093,trim)
  c.muntins(()=>{
    for(const side of [-1,1])for(let j=-6;j<=3;j++){
      const offset=j*.314+c.hand(.044),lo=Math.max(.074,-offset),hi=Math.min(high,w-offset)
      const a=side===1?lo+offset:w-lo-offset,b=side===1?hi+offset:w-hi-offset
      if(hi-lo<.105||j===-5&&side===-1)continue
      const from=p(a,lo,side*.022),to=p(b,hi,side*.022)
      if(j===-4||j===-3&&side===1){
        c.beam(from,mix(from,to,j===-4?.51:.68),.051,.037,silver,axisZ)
      }else c.beam(from,to,.05+c.hand(.015),.038,c.tint(j===1?wood:silver,.38),axisZ)
    }
    const splice=p(-.025,1.4,.084)
    c.beam(p(-.042,.931,.061),p(.011,1.72,.073),.116,.058,silver,axisZ,.006)
    c.beam(splice,p(.457,1.92,.053),.083,.052,trim)
    for(const h of [1,1.366,1.65])c.tube(p(0,h,.07),p(0,h,.123),.026,iron)
    // Last winter's cane bends around a cracked rail, with two bare spurs.
    const cane=[c.drop(p(.902,0,.119),-.035),p(.97,.67,.086),p(.768,1.19,.037),p(.85,1.653,.074),
      p(.542,1.954,.047),p(.181,2.118,.143),p(-.273,2.067,.166),p(-.609,2.265,.223)]
    for(let i=1;i<cane.length;i++)c.tube(cane[i-1],cane[i],.044-i*.004,shadowWood,6,.04-i*.004)
    c.tube(cane[3],p(1.303,2.093,.205),.027,wood,6,.011)
    c.tube(cane[5],p(.321,2.41,.321),.023,wood,6,.009)
  })
}

// Face the two door jambs in old white trim. The little diamond is
// leaded directly onto the glazed leaf, inside the rails and above the knob.
function doorway(c:Carpenter){
  const d=c.frame.entry
  if(!d?.active||c.r.door!=='glazed')return
  const {edge,left,right,center,h}=d,P=pointOnWall(c.r,edge)
  c.stage='Windows'
  c.casing(true,()=>{
    for(const x of [left,right])c.beam(P(x,.062,.14),P(x,h-.073,.14),.094,.036,trim,edge.out)
    c.beam(P(left-.115,h,.202),P(right+.115,h,.202),.085,.036,silver,edge.out)
  })
  c.muntins(()=>{
    const a=P(center,.32*h,.032),b=P(center,h-.17,.032)
    for(const x of [left+.104,right-.104]){
      const peak=P(x,h*.67,.032)
      c.beam(a,peak,.043,.054,trim,edge.out)
      c.beam(b,peak,.043,.054,trim,edge.out)
    }
  })
}

export function finishLantern(c:Carpenter){
  c.stream('last light')
  if(c.r.id==='stacks'){lattice(c);doorway(c)}
  if(c.r.id==='lantern'&&c.r.roof==='shed'){ladder(c);reader(c)}
}
