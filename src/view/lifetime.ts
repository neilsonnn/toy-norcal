import {BufferAttribute,DynamicDrawUsage,Quaternion,Vector3,type Mesh} from 'three/webgpu'
import {present,schedule,type Piece,type Plan,type LifeState} from '../model/lifetime'
import {sagProfile} from '../model/roofSurface'
import {floorClearance,supportField} from '../model/settlement'
import {planRepairs} from '../model/repairs'
import {clamp,lerp,random,hash} from '../model/math'
import type {Building} from '../model/generate'
import {decayDarkening,woodWear} from './finish'
import type {Batch} from '../model/joinery'

// Shared by the stock and the projected construction lines.
export function roofFlex(u:number,h:number,v:number,span:number,depth:number,scar:number,interior:number){
  return interior*(.54+.46*sagProfile(u,h,v,span,depth,scar))
}

export function tipPoint(out:{[index:number]:number},i:number,x:number,y:number,z:number,rise:number,
  d:LifeState['rooms'][number]['direction'],roof:boolean,interior:number,removal:number,ground:(x:number,z:number)=>number){
  const weak=1-clamp(((d.x-x)*d.dx+(d.z-z)*d.dz)/d.span)
  const drop=roof?.10+.56*weak+.21*interior:removal===.25?.02+.13*weak:.29+.48*weak
  const run=roof?.16+.12*weak:Math.sqrt(drop*(2-drop))
  const slide=Math.min(rise,1.8)*run
  out[i]+=slide*d.dx
  out[i+2]+=slide*d.dz
  out[i+1]=Math.max(y-rise*drop,ground(out[i],out[i+2])+.03)
}

// A collapsed house leaves its real boards on site. Turn each timber onto
// its widest face, keep the floor together and stack the roof over the walls.
// Without site clearance we only need the pieces in a failing bay.
function fallenStock(b:Building,batch:Batch,parts:Piece[],plan:Plan){
  const xyz=batch.position,normal=batch.normal
  const points=xyz.slice(),normals=normal.slice()
  const [dx,,dz]=b.layout.gradient
  const up=new Vector3(-dx,1,-dz).normalize()
  const q=new Quaternion(),spin=new Quaternion(),tip=new Quaternion()
  const a=new Vector3(),ab=new Vector3(),ac=new Vector3(),face=new Vector3()
  const mid=new Vector3(),axis=new Vector3()
  for(let index=0;index<parts.length;index++){
    let p=parts[index]
    const until=batch.rigid.get(index)
    if(until){
      index=until-1
      p={...p,end:parts[index].end}
    }
    if(p.tarp||p.roofTarp)continue
    if(!Number.isFinite(p.fallAt)&&(!plan.clearSeconds||p.lost<=1))continue
    if(p.footprint){
      // Keep every sill end on its original plan. Bed the ring in the grade
      // instead of turning its beams into loose debris. Bury surviving posts
      // as rigid pieces, leaving just their heads above the ring.
      const frame=b.layout.frames.get(plan.rooms[p.room].id)!
      const post=batch.piles.has(index)
      let low=Infinity,high=-Infinity
      for(let i=p.start*3;i<p.end*3;i+=3){
        const x=xyz[i],y=xyz[i+1],z=xyz[i+2],grade=b.layout.ground(x,z)
        const h=post?y-grade:frame.toLocal([x,y,z])[1]
        low=Math.min(low,h)
        high=Math.max(high,h)
        points[i+1]=grade+h
      }
      const offset=post?.26-high:.005-low
      for(let i=p.start*3+1;i<p.end*3;i+=3)points[i]+=offset
      continue
    }
    const fall=plan.rooms[p.room].direction
    const noise=random(plan.seed,'fall/'+p.start)
    mid.set(0,0,0)
    let largest=-1
    for(let i=p.start*3;i<p.end*3;i+=9){
      a.fromArray(xyz,i)
      ab.fromArray(xyz,i+3)
      ac.fromArray(xyz,i+6)
      mid.add(a).add(ab).add(ac)
      const area=ab.sub(a).cross(ac.sub(a)).lengthSq()
      if(area>largest){largest=area;face.fromArray(normal,i)}
    }
    mid.divideScalar(p.end-p.start)
    // A wide end cap or a clipped bevel can be the biggest surviving
    // triangle. Check the depth of the whole piece along that normal
    // before treating it as a resting face.
    const depth=(n:Vector3)=>{
      let lo=Infinity,hi=-Infinity
      for(let k=p.start*3;k<p.end*3;k+=3){
        const d=xyz[k]*n.x+xyz[k+1]*n.y+xyz[k+2]*n.z
        lo=Math.min(lo,d);hi=Math.max(hi,d)
      }
      return hi-lo
    }
    let thickness=depth(face)
    if(thickness>.29){
      for(let k=p.start*3;k<p.end*3;k+=9){
        a.fromArray(normal,k)
        if(a.lengthSq()<.5||Math.abs(a.dot(face))>.9999)continue
        const d=depth(a)
        if(d<thickness){thickness=d;face.copy(a)}
        if(thickness<.16)break
      }
    }
    if(face.dot(up)<0)face.negate()
    const floor=p.stage==='Floors'
    const roof=p.roof
    const direction=Math.atan2(fall.dz,fall.dx)+(noise()-.5)*.68
    axis.set(Math.cos(direction),0,Math.sin(direction))
    const shift=floor?0:Math.min(1.1,Math.max(0,mid.y-b.layout.ground(mid.x,mid.z))*.23)
    const x=mid.x+axis.x*shift,z=mid.z+axis.z*shift
    q.setFromUnitVectors(face.normalize(),up)
    if(!floor){
      spin.setFromAxisAngle(up,(noise()-.5)*(roof ? .24 : .65))
      // Limit the lift at the end of a beam, not just its angle. Long
      // rafters should lie low on the pile instead of standing on end.
      let radius=0
      for(let k=p.start*3;k<p.end*3;k+=3)radius=Math.max(radius,a.fromArray(xyz,k).distanceToSquared(mid))
      const angle=Math.min(roof?.20:.15,.105/Math.max(.01,Math.sqrt(radius)))
      tip.setFromAxisAngle(axis,(2*noise()-1)*angle)
      q.premultiply(spin).premultiply(tip)
    }
    let bottom=Infinity
    for(let i=p.start*3;i<p.end*3;i+=3){
      a.fromArray(xyz,i).sub(mid).applyQuaternion(q)
      a.x+=x;a.z+=z
      bottom=Math.min(bottom,a.y-b.layout.ground(a.x,a.z))
      a.toArray(points,i)
      a.fromArray(normal,i).applyQuaternion(q).toArray(normals,i)
    }
    const lift=(floor ? 0 : roof ? .21+.09*noise() : .04+.08*noise())-bottom
    for(let i=p.start*3+1;i<p.end*3;i+=3)points[i]+=lift
  }
  return {points,normals}
}

// Build a single stock list. Keep coordinates in the generator untouched so
// scrubbing, replay and jumping between rooms never accumulate deformation.
export function agingMesh(mesh:Mesh,batch:Batch,b:Building,plan:Plan,glass=false,frameOnly=false){
  const g=mesh.geometry
  mesh.frustumCulled=false
  const parts=schedule(batch,b,plan,glass)
  const original=parts.length
  const rubble=!glass&&(plan.clearSeconds||plan.rooms.some(r=>r.fall))?fallenStock(b,batch,parts,plan):undefined
  // Append a few repair planks to the same draw. Their host boards remain
  // intact. Losing the host removes its patch in the very same frame.
  const repairs=glass||frameOnly?[]:planRepairs(batch,parts,plan)
  // Select after scheduling so hidden boards still affect the real collapse
  // and the remaining beams keep their original ages and support failures.
  const framing=frameOnly?parts.map((p,i)=>
    p.stage==='Footings'||p.stage==='Structure'||batch.piles.has(i)||batch.joists.has(i)||
    batch.braces.has(i)||batch.plates.has(i)||batch.uprights.has(i)||batch.rafters.has(i)||
    batch.stringers.has(i)||batch.rails.has(i)||batch.treads.has(i)):undefined
  let count=batch.count
  for(const patch of repairs){
    const start=count
    count+=patch.position.length/3
    parts.push({...parts[patch.source],start,end:count})
  }
  const extend=(key:'position'|'normal'|'surface')=>{
    if(!repairs.length)return batch[key]
    const data=new Float32Array(count*3)
    data.set(batch[key])
    repairs.forEach((p,i)=>data.set(p[key],parts[original+i].start*3))
    return data
  }
  const xyz=extend('position'),finish=extend('surface')
  if(repairs.length)g.setIndex(new BufferAttribute(count>=65535?new Uint32Array(count):new Uint16Array(count),1))
  if(repairs.length){
    const masks=new Uint8Array(count/3)
    masks.set(batch.edgeMask)
    repairs.forEach((p,i)=>masks.set(p.edgeMask,parts[original+i].start/3))
    g.userData.edgeMask=masks
  }
  const index=g.index!
  const pos=new BufferAttribute(xyz.slice(),3).setUsage(DynamicDrawUsage)
  const surface=new BufferAttribute(finish.slice(),3).setUsage(DynamicDrawUsage)
  g.setAttribute('position',pos)
  g.setAttribute('_surface',surface)
  index.setUsage(DynamicDrawUsage)
  const normals=rubble?new BufferAttribute(extend('normal').slice(),3).setUsage(DynamicDrawUsage):undefined
  if(normals)g.setAttribute('normal',normals)
  else if(repairs.length)g.setAttribute('normal',new BufferAttribute(extend('normal'),3))

  // Bind each vertex to two adjacent supports and the room center once.
  // The same weights drive the framing, skin, panes and repairs at each beat.
  const edge=new Uint8Array(count),weights=new Float32Array(count*3)
  const flex=new Float32Array(count),wash=new Float32Array(count)
  const floorMin=new Float32Array(count),ground=b.layout.ground
  const height=plan.clearSeconds&&!glass?new Float32Array(count):undefined
  // A zero anchor rides with the floor. A one follows the ground even
  // after the structure has gone. Upload only when a piece changes state.
  const pin=!glass&&plan.clearSeconds?new Float32Array(count):undefined
  const fields=plan.rooms.map(({id})=>supportField(b.layout.frames.get(id)!))
  const scars=plan.rooms.map(({id})=>random(hash(plan.seed,id))()*Math.PI*2)
  for(const [pieceIndex,p] of parts.entries()){
    if(framing&&!framing[pieceIndex])continue
    const {id}=plan.rooms[p.room],field=fields[p.room]
    const frame=b.layout.frames.get(id)!,r=frame.region
    const board=batch.decking.has(pieceIndex)||(p.stage==='Floors'&&!batch.joists.has(pieceIndex)&&
      !batch.rails.has(pieceIndex)&&!batch.braces.has(pieceIndex))
    // A pile sinks intact, even when splayed. Bind the entire timber to
    // its upper bearing so the buried end cannot shorten or stretch it.
    let anchor
    let top=-Infinity,low=Infinity
    if(batch.piles.has(pieceIndex)){
      for(let i=p.start*3;i<p.end*3;i+=3){
        const [x,y,z]=frame.toLocal([xyz[i],xyz[i+1],xyz[i+2]])
        low=Math.min(low,y)
        if(y>top){top=y;anchor=field(x,0,z)}
      }
    }
    for(let i=p.start*3;i<p.end*3;i+=3){
      const x=xyz[i],y=xyz[i+1],z=xyz[i+2],k=i/3
      const [u,h,v]=frame.toLocal([x,y,z])
      if(pin){
        if(anchor&&top-low>.08){
          // Keep both end faces intact when a short post becomes tall.
          const t=clamp((top-h)/(top-low))
          pin[k]=t<.18?0:t>.82?1:t
        }
        else if(p.stage==='Footings'&&batch.braces.has(pieceIndex)){
          pin[k]=clamp((-h-.16)/Math.max(.12,y-ground(x,z)-h-.16))
        }
      }
      const w=anchor??field(u,h,v)
      if(height)height[k]=Math.max(0,plan.rooms[p.room].rooftop?y-ground(x,z):h*frame.matrix.elements[5])
      edge[k]=w.i
      weights[i]=w.a
      weights[i+1]=w.b
      weights[i+2]=p.stage==='Footings'?0:w.height
      const exposure=clamp((y-b.layout.ground(x,z))/3.8,0,1.65)
      wash[k]=.16+.13*(1-exposure)+.055*Math.sin(z*4+x*.65)
      // Keep the roof seated at the eaves. The additional bow is strongest
      // between opposing walls and dies away at every perimeter support.
      const interior=clamp(1-w.a-w.b)
      if(p.stage==='Floors'||batch.decking.has(pieceIndex))flex[k]=.022*interior
      // The middle of a bowed floor and the outer ends of a deck can
      // touch ground before a post. Keep the plank's local thickness.
      if(board&&h<.1)floorMin[k]=Math.max(.002,floorClearance+h)
      if(p.stage==='Roof')flex[k]=roofFlex(u,h,v,r.span,r.depth,scars[p.room],interior)
    }
  }
  if(pin)for(const {start,end,top,foot} of batch.stairRuns){
    const x=foot[0]-top[0],z=foot[2]-top[2],length2=Math.max(.001,x*x+z*z)
    for(let i=start;i<end;i++){
      const t=((xyz[i*3]-top[0])*x+(xyz[i*3+2]-top[2])*z)/length2
      pin[i]=clamp(t)
    }
  }
  const anchors=pin&&new BufferAttribute(pin.slice(),1).setUsage(DynamicDrawUsage)
  if(anchors)g.setAttribute('_groundPin',anchors)
  const shown=new Uint8Array(parts.length),lastSettlement=new Float64Array(parts.length).fill(-1)
  const lastDecay=new Float64Array(parts.length).fill(-1)
  const weathering=new Float64Array(plan.rooms.length)
  let first=true
  return ({rooms,removal}:LifeState)=>{
    if(!glass)for(let i=0;i<rooms.length;i++)weathering[i]=woodWear(rooms[i].decay)
    const complete=rooms.every(r=>r.built===1)
    // A roof lands on the surviving part of its deck. Broken corners and
    // rooftop additions have no platform of their own to catch the debris.
    const decks=removal>=.25&&removal<.5?rooms.map(({rooftop,loads,corners,fall})=>{
      if(rooftop)return
      const heights=loads.map(({height},k)=>fall&&fall.bands[k]<fall.extent?0:Math.max(0,height-corners[k].drop))
      return {heights,mid:heights.reduce((sum,h)=>sum+h,0)/heights.length}
    }):undefined
    let maskChanged=first,moved=false,aged=false,turned=false,landed=false
    first=false
    for(let j=0;j<parts.length;j++){
      if(framing&&!framing[j])continue
      const p=parts[j],room=rooms[p.room]
      const patch=j>=original?repairs[j-original]:undefined
      const down=room.step>=p.fallAt||room.decay>=p.spillAt
      const collapse=down||removal>=(p.roof?.25:.5)
      const visible=Number(removal<p.clearAt&&(!patch||complete&&!collapse&&room.decay>=patch.at)&&present(p,room))
      if(shown[j]!==visible){shown[j]=visible;maskChanged=true}
      if(!visible)continue
      const {decay,settle,sag,failure,corners,center}=room
      const patched=decay>=p.patchAt
      // Between the two impacts the broken roof rides the sinking deck.
      const deck=collapse&&!down?decks?.[p.room]:undefined
      const pose=collapse?(deck?-3-removal:-2):room.step*12+settle+failure+(patched?6:0)+removal*128
      if(lastSettlement[j]!==pose){
        if(anchors&&pin&&((collapse&&!deck)!==(lastSettlement[j]===-2))){
          if(collapse&&!deck)anchors.array.fill(1,p.start,p.end)
          else anchors.array.set(pin.subarray(p.start,p.end),p.start)
          landed=true
        }
        if(normals&&rubble&&(collapse||lastSettlement[j]<=-2)){
          const source=collapse?rubble.normals:batch.normal
          normals.array.set(source.subarray(p.start*3,p.end*3),p.start*3)
          turned=true
        }
        if(collapse&&rubble){
          pos.array.set(rubble.points.subarray(p.start*3,p.end*3),p.start*3)
          if(deck){
            const {heights,mid}=deck
            for(let i=p.start*3;i<p.end*3;i+=3){
              const k=edge[i/3],a=weights[i],b=weights[i+1]
              pos.array[i+1]+=a*heights[k]+b*heights[(k+1)%heights.length]+(1-a-b)*mid
            }
          }
        }else{
          const offset=patched?p.patchOffset:undefined
          const bend=p.stage==='Roof'?sag:settle+3*failure
          const tip=height&&!p.base&&removal>=(p.roof?.125:.25)
          const {direction:d}=room
          for(let i=p.start*3;i<p.end*3;i+=3){
            const k=i/3,left=corners[edge[k]],right=corners[(edge[k]+1)%corners.length]
            const a=weights[i],b=weights[i+1],c=1-a-b,h=weights[i+2]
            pos.array[i]=xyz[i]+h*(a*left.x+b*right.x+c*center.x)+(offset?.[0]??0)
            const y=xyz[i+1]-(a*left.drop+b*right.drop+c*center.drop)-bend*flex[k]+(offset?.[1]??0)
            pos.array[i+2]=xyz[i+2]+h*(a*left.z+b*right.z+c*center.z)+(offset?.[2]??0)
            pos.array[i+1]=floorMin[k]?Math.max(y,ground(pos.array[i],pos.array[i+2])+floorMin[k]):y
            if(tip){
              // One continuous field across the joints. The near eave
              // drops first, then posts and siding pivot about the sill.
              tipPoint(pos.array,i,xyz[i],y,xyz[i+2],height[k],d,p.roof,clamp(c),removal,ground)
            }
          }
        }
        lastSettlement[j]=pose
        moved=true
      }
      if(glass||lastDecay[j]===decay)continue
      lastDecay[j]=decay
      aged=true
      const wear=patch?decay-patch.at:decay
      const weathered=patch?woodWear(wear):weathering[p.room]
      // Worn fabric gathers grime, enamel dulls, and cold iron loses its sheen.
      const furnishing=batch.furnishings.has(j)
      const grime=furnishing?clamp((decay-.24)/.76)*(.72+.28*p.rot):0
      for(let i=p.start*3;i<p.end*3;i+=3){
        const exposure=wash[i/3]
        const timber=!p.tarp&&!p.roofTarp&&finish[i+1]===0&&finish[i+2]>.75
        // Wet grain at the foot of a wall blackens first. Fresh offcuts
        // weather from their own installation, leaving lighter scars.
        const dark=timber||p.tarp||p.roofTarp ? Math.max(.10,1-(.63+exposure)*weathered) : 1-wear*exposure*.24
        const metal=finish[i+1]>.12
        if(furnishing){
          surface.array[i+2]=lerp(finish[i+2],timber?.97:metal?.92:.74,grime)
          surface.array[i+1]=finish[i+1]*(1-.68*grime)
        }
        const stain=timber?1:1-grime*(metal?.48:.65)
        surface.array[i]=finish[i]*lerp(1,dark*stain,decayDarkening)
      }
    }
    if(landed&&anchors)anchors.needsUpdate=true
    if(moved)pos.needsUpdate=true
    if(aged)surface.needsUpdate=true
    if(turned&&normals)normals.needsUpdate=true
    if(maskChanged){
      let count=0
      for(let j=0;j<parts.length;j++)if(shown[j]){
        const {start,end}=parts[j]
        for(let i=start;i<end;i++)index.array[count++]=i
      }
      index.needsUpdate=true
      g.setDrawRange(0,count)
      mesh.visible=count>0
    }
  }
}
