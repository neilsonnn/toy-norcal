import {Batch, stain, wood} from './joinery'
import {weather,type Piece,type Plan} from './lifetime'
import {add, avg, distance, dot, mix, next, normal, random, type P, type Random} from './math'

const daylight:P=[.52,.45,.72]
type Seat={source:number,kind:'roof'|'wall'|'brace',face:P[],center:P,length:number,width:number,score:number}

// Slabs start with the outside face. A beam starts with an end cap, so
// also consider its long sides. Only use whole quads left after clipping.
function seat(batch:Batch,p:Piece,source:number,rng:Random):Seat|undefined{
  if(p.lost<.34||p.roofTarp||p.tarp||batch.flues.has(source)||p.painted||batch.muntins.has(source))return
  const brace=batch.braces.has(source)||batch.uprights.has(source)
  if(!brace&&(p.stage!=='Roof'&&p.stage!=='Cladding'||batch.rafters.has(source)))return
  const kind=brace?'brace':p.stage==='Roof'?'roof':'wall'
  const xyz=batch.position
  const read=(i:number):P=>[xyz[i],xyz[i+1],xyz[i+2]]
  const same=(i:number,j:number)=>xyz[i]===xyz[j]&&xyz[i+1]===xyz[j+1]&&xyz[i+2]===xyz[j+2]
  let best:Seat|undefined
  for(let i=3*p.start;i+18<=3*p.end;i+=9){
    if(!brace&&i>3*p.start)break
    if(batch.surface[i+1]!==0||batch.surface[i+2]<.78)continue
    if(!same(i,i+9)||!same(i+6,i+12))continue
    const face=[read(i),read(i+3),read(i+6),read(i+15)]
    const n=normal(face),exposure=dot(daylight,n)
    if(exposure<.17||kind==='roof'&&n[1]<.18)continue
    const spans=face.map((a,j)=>distance(a,next(face,j)))
    let length=Math.min(spans[0],spans[2]),width=Math.min(spans[1],spans[3])
    if(width>length){
      face.push(face.shift()!)
      ;[width,length]=[length,width]
    }
    if(length<.3||width<(brace ? .072:.145))continue
    const score=exposure*(.42+rng())*Math.min(1,length/.83)*Math.min(1,width/(brace ? .107:.32))
    if(!best||score>best.score)best={source,kind,face,center:avg(face),length,width,score}
  }
  return best
}

// Seat the offcut a few millimetres into the old timber. Its four edges
// follow the warped board, with a slightly uneven cut at either end.
function patch({source,face,length,width,kind}:Pick<Seat,'source'|'face'|'length'|'width'|'kind'>,at:number,rng:Random){
  const [a,b,c,d]=face,n=normal(face),brace=kind==='brace'
  const along=Math.min(.87,(.78+.54*rng())/length),across=Math.min(.88,(brace ? .13:.32+.08*rng())/width)
  const u=(1-along)*(.18+.64*rng()),v=(1-across)*(.23+.54*rng())
  const atFace=(x:number,y:number)=>mix(mix(a,b,u+x*along),mix(d,c,u+x*along),v+y*across)
  const cut=[atFace(.04*rng(),0),atFace(1,.04*rng()),atFace(1-.07*rng(),1),atFace(0,1-.05*rng())]
  const base=cut.map(p=>add(p,n,-.009)),height=(brace ? .048:.033)+.017*rng()
  const top=cut.map(p=>add(p,n,height+.005*rng()))
  const timber=stain(wood,1.08+.04*rng())
  const out=new Batch(36)
  const quad=(a:P,b:P,c:P,d:P,tone:number)=>{
    out.triangle('', 'Details',a,b,c,timber,tone,5)
    out.triangle('', 'Details',a,c,d,timber,tone,3)
  }
  quad(top[0],top[1],top[2],top[3],1)
  quad(base[3],base[2],base[1],base[0],.73)
  top.forEach((p,i)=>quad(p,base[i],next(base,i),next(top,i),i%2 ? .69:.83))
  const {position,normal:normals,surface,edgeMask}=out.finish()
  return {source,at,position,normal:normals,surface,edgeMask}
}

// An end offcut can go in and out of existence as the plan contracts.
// Only start jobs on timber shared by every stop in the moving study.
export function sharedRepairSites(cuts:Batch[]){
  const sets=cuts.map(batch=>new Set(batch.repairSites?.map(s=>s.key)))
  return new Set([...sets[0]].filter(key=>sets.every(keys=>keys.has(key))))
}

// On a moving shell, never rerank the whole house when a course is cut.
// Each repair has its own board, installation date, grain and attachments.
// The current board's four corners carry the patch as the pitch changes.
function movingRepairs(sites:NonNullable<Batch['repairSites']>,stock:Piece[],plan:Plan){
  const jobs:ReturnType<typeof patch>[]=[]
  for(const {source,key,face} of sites){
    const board=stock[source]
    if(!board)continue
    const roof=board.stage==='Roof'
    const rng=random(plan.seed,'mend/'+key)
    if(rng()>(roof ? .31 : .16))continue
    const spans=face.map((a,j)=>distance(a,next(face,j)))
    let length=Math.min(spans[0],spans[2]),width=Math.min(spans[1],spans[3])
    let corners=face
    if(width>length){
      corners=[face[1],face[2],face[3],face[0]]
      ;[length,width]=[width,length]
    }
    if(length<.31||width<.14)continue
    const at=.008+.43*rng()**1.7
    jobs.push(patch({source,kind:roof?'roof':'wall',face:corners,length,width},at,rng))
  }
  return jobs
}

export function planRepairs(batch:Batch,stock:Piece[],plan:Plan){
  if(batch.repairSites)return movingRepairs(batch.repairSites,stock,plan)
  const rng=random(plan.seed,'running repairs')
  const candidates:Seat[]=[]
  stock.forEach((p,i)=>{
    const fit=seat(batch,p,i,rng)
    if(fit)candidates.push(fit)
  })
  candidates.sort((a,b)=>b.score-a.score)
  const selected:Seat[]=[]
  // Schedule the work across the finished house, then translate each job
  // into its room's own weathering clock. Keep two later maintenance visits.
  const early=10+Math.floor(rng()*5),count=early+2
  const times=Array.from({length:early},(_,i)=>plan.buildSeconds+
    (plan.livedEnd-plan.buildSeconds)*(i+.3+.4*rng())/early)
  const beat=(s:Seat,i:number)=>{
    if(i>=early)return i===early?.32:.44
    const room=plan.rooms[stock[s.source].room]
    return weather((times[i]-room.end)*room.speed)
  }
  for(let i=0;i<count;i++){
    const kind=i%5===2&&rng()<.8?'brace':i%2?'wall':'roof'
    // Leave each patch enough sound timber to last beyond installation.
    const available=(s:Seat)=>stock[s.source].lost>beat(s,i)+.09&&selected.every(p=>distance(p.center,s.center)>.42)
    const fit=candidates.find(s=>s.kind===kind&&available(s))??candidates.find(available)
    if(!fit)break
    selected.push(fit)
  }
  return selected.map((s,i)=>patch(s,beat(s,i),rng))
}
