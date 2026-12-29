import {describe,expect,it} from 'vitest'
import {BufferAttribute,BufferGeometry,Mesh} from 'three/webgpu'
import {stageIndex} from '../src/model/assembly'
import {generate} from '../src/model/generate'
import {library} from '../src/model/library'
import {buildAt,glassOut,lifePlan,present,restored,schedule,stateAt,tarpAt,timing,weather} from '../src/model/lifetime'
import {section} from '../src/model/recipe'
import {siteField} from '../src/model/siteField'
import {floorClearance} from '../src/model/settlement'
import {hill,studies} from '../src/model/studies'
import {agingMesh} from '../src/view/lifetime'

describe('Cabin lifetime',()=>{
  it('rebuilds each ruin in place with intact windows before returning to its ruined state',()=>{
    for(const d of library.filter(d=>d.family==='Ruins')){
      const fresh=restored(d),main=fresh.parts[0]
      expect(fresh.parts,d.name).toHaveLength(d.parts.length)
      d.parts.forEach(({id,x,y,z,roll,pitch,span,depth},i)=>{
        expect(fresh.parts[i],d.name).toMatchObject({id,x,y,z,roll,pitch,span,depth,loss:0,gaps:0,sag:0})
        expect(fresh.parts[i].wear,d.name).toBeLessThanOrEqual(.1)
      })
      expect(main.roof,d.name).not.toBe('none')
      expect(main.cover,d.name).not.toBe('rafters')
      expect(['open','frame'],d.name).not.toContain(main.cladding)
      const plan=lifePlan(d),built=stateAt(plan,plan.buildSeconds)
      expect(built.ruined,d.name).toBe(false)
      expect(built.rooms.every(room=>room.decay<glassOut),d.name).toBe(true)
      expect(stateAt(plan,plan.duration).ruined,d.name).toBe(true)
      expect(stateAt(plan,plan.buildSeconds),d.name).toEqual(built)
    }
  })

  it('keeps a fixed film duration and a linear clock through occupation and failure',()=>{
    for(const d of library){
      const plan=lifePlan(d,timing.buildSeconds,timing.clearSeconds,'mixed')
      expect(plan.duration).toBeCloseTo(3.25)
      expect(plan.livedEnd-plan.buildSeconds).toBeCloseTo(.75)
      const before=stateAt(plan,plan.livedEnd-.2)
      const during=stateAt(plan,plan.livedEnd)
      const after=stateAt(plan,plan.livedEnd+.2)
      during.rooms.forEach((r,i)=>{
        expect(r.age-before.rooms[i].age).toBeCloseTo(after.rooms[i].age-r.age,9)
      })
    }
  })

  it('runs directly into the standing ruin while the woods return',()=>{
    for(const d of library){
      const plan=lifePlan(d),end=stateAt(plan,plan.duration)
      expect(stateAt(plan,plan.duration-.02).ruined).toBe(false)
      expect(stateAt(plan,plan.duration-.05).rooms.some((r,i)=>r.sag<end.rooms[i].sag)).toBe(true)
      expect(stateAt(plan,plan.buildSeconds+.38).regrowth).toBeGreaterThan(0)
      expect(end.regrowth).toBe(1)
      expect(stateAt(plan,plan.buildSeconds).regrowth).toBe(0)
      for(const room of end.rooms){
        expect(room.sag).toBeGreaterThan(.24)
        const weak=room.loads.findIndex(l=>l.drop===room.sinkLimit)
        const travel=room.loads[weak].height-floorClearance
        expect(room.corners[weak].drop).toBeGreaterThanOrEqual(Math.min(.33,travel))
        expect(room.corners.every((c,i)=>c.drop<=room.loads[i].height-floorClearance+1e-8)).toBe(true)
      }
      const b=generate(restored(d),true),batch=b.solid
      const stock=schedule(batch,b,plan,false)
      const standing=stock.filter(p=>present(p,end.rooms[p.room]))
      expect(standing.some(p=>p.stage==='Structure'||p.stage==='Floors'),d.name).toBe(true)
      expect(stock.every((p,i)=>p.stage!=='Roof'||batch.rafters.has(i)||
        !present(p,end.rooms[p.room])),d.name).toBe(true)
      expect([...batch.piles].every(i=>standing.includes(stock[i]))).toBe(true)
    }
  })

  it('keeps sinking into clearance without a hold, and grows the ground cover in discrete steps',()=>{
    const d=library[0],plan=lifePlan(d,.8,.4)
    const at=(time:number)=>stateAt(plan,time)
    const ruin=at(plan.clearAt)
    expect(ruin.removal).toBe(0)
    const whileClearing=at(plan.clearAt+.16)
    for(const [i,r] of ruin.rooms.entries()){
      expect(at(plan.clearAt+.04).rooms[i].sag).toBeGreaterThan(r.sag)
      expect(whileClearing.rooms[i].sag).toBeGreaterThan(r.sag+.1)
      expect(whileClearing.rooms[i].corners.some((p,j)=>p.drop>r.corners[j].drop+.1)).toBe(true)
    }
    expect(at(plan.clearAt+.2).removal).toBe(.5)
    expect(at(plan.duration)).toMatchObject({removal:1,regrowth:1})
    const phases=Array.from({length:201},(_,i)=>at(plan.duration*i/200).regrowth)
    expect(phases[0]).toBe(0)
    expect(phases.every((v,i)=>!i||v>=phases[i-1])).toBe(true)
    expect(new Set(phases).size).toBeGreaterThan(10)
    expect(new Set(phases).size).toBeLessThan(85)
    const b=generate(restored(d),true)
    const mesh=new Mesh(new BufferGeometry().setIndex(new BufferAttribute(stageIndex(b.solid).index,1)))
    const seek=agingMesh(mesh,b.solid,b,plan)
    seek(ruin)
    const count=mesh.geometry.drawRange.count
    seek(at(plan.clearAt+.2))
    expect(mesh.geometry.drawRange.count).toBeLessThan(count)
    expect(mesh.geometry.drawRange.count).toBeGreaterThan(0)
    seek(at(plan.duration))
    expect(mesh.visible).toBe(false)
    seek(ruin)
    expect(mesh.geometry.drawRange.count).toBe(count)
    mesh.geometry.dispose()
    if(!Array.isArray(mesh.material))mesh.material.dispose()
  })

  it('schedules every whole piece in its original room and stage across the collection and study poses',()=>{
    let missingRoofBoards=0
    for(const d of [...library,hill,...studies.flatMap(s=>s.frames)]){
      const fresh=restored(d),plan=lifePlan(fresh),b=generate(fresh,true)
      expect(plan.buildSeconds).toBe(.8)
      expect(plan.rooms[0].start).toBeGreaterThan(0)
      expect(plan.rooms.at(-1)!.end).toBe(plan.buildSeconds)
      for(const [i,room] of plan.rooms.entries()){
        expect(room.end).toBeGreaterThan(room.start)
        if(!i)continue
        const prev=plan.rooms[i-1]
        expect(room.start,d.name).toBeGreaterThan(prev.start)
        expect(room.start,d.name).toBeLessThan(prev.end)
        expect(room.end,d.name).toBeGreaterThan(prev.end)
      }
      expect(plan.duration,d.name).toBeCloseTo(2.85)
      expect(lifePlan(fresh,5).duration,d.name).toBeCloseTo(4.05)
      expect(fresh.parts.every(p=>!p.loss&&!p.gaps&&!p.sag&&p.wear<=.1),d.name).toBe(true)
      expect(plan.rooms.map(r=>r.id)).toEqual(b.layout.active.map(f=>f.region.id))
      expect(b.solid.count,d.name).toBeGreaterThan(0)
      const start=stateAt(plan,0),finish=stateAt(plan,plan.duration)
      const chunks=plan.rooms.map(()=>new Set<number>())
      for(const batch of [b.solid,b.panes]){
        const glass=batch===b.panes,stock=schedule(batch,b,plan,glass)
        expect(stock.length,d.name).toBe(batch.ends.length)
        expect(stock.at(-1)?.end??0,d.name).toBe(batch.count)
        let range=0
        for(const p of stock)if(!p.tarp&&!p.roofTarp)chunks[p.room].add(p.born)
        if(!glass){
          missingRoofBoards+=stock.filter((p,i)=>p.stage==='Roof'&&!p.roofTarp&&!batch.rafters.has(i)&&
            !batch.flues.has(i)&&!present(p,finish.rooms[p.room])).length
        }
        for(const p of stock)if(p.tarp&&!p.roofTarp){
          const room=finish.rooms[p.room]
          expect(present(p,{...room,decay:tarpAt-1e-6})).toBe(false)
          expect(present(p,{...room,decay:tarpAt})).toBe(true)
          expect(present(p,room)).toBe(true)
        }
        expect(stock.every((p,i)=>{
          const cut=batch.ranges[range]
          if(p.end===cut.start+cut.count)range++
          return p.start===(batch.ends[i-1]??0)&&p.end===batch.ends[i]&&p.end>p.start&&
            p.start>=cut.start&&p.end<=cut.start+cut.count&&p.end%3===0&&
            plan.rooms[p.room].id===cut.id&&p.stage===cut.stage&&
            p.born>0&&p.born<=1&&p.lost>0&&Number.isFinite(p.lost)&&p.rot>=0&&p.rot<=1&&
            p.tarp===batch.tarps.has(i)&&p.painted===batch.painted.has(i)&&
            !present(p,start.rooms[p.room])&&
            (!(glass||batch.muntins.has(i))||!present(p,finish.rooms[p.room]))
        }),d.name).toBe(true)
        expect(range,d.name).toBe(batch.ranges.length)
      }
      for(const [i,room] of finish.rooms.entries()){
        expect(room.sinkLimit).toBeGreaterThan(0)
        expect(room.sinkLimit).toBeLessThanOrEqual(.46)
        expect(room.corners,d.name).toHaveLength(b.layout.active[i].path.length)
        expect(start.rooms[i].corners.every(c=>c.drop===0&&c.x===0&&c.z===0),d.name).toBe(true)
        expect(room.corners.every(c=>c.drop>=0&&c.drop<=1.4*room.sinkLimit+1e-8&&Number.isFinite(c.x+c.z)),d.name).toBe(true)
        const times=[...chunks[i]]
        expect(times.every(t=>Object.values(buildAt).includes(t)),d.name).toBe(true)
        if(d===library[0])expect(times.length).toBeGreaterThanOrEqual(8)
      }
    }
    expect(missingRoofBoards).toBeGreaterThan(0)
  })

  it('erects a permanent skeleton before the skin across houses, towers, drums and domes',()=>{
    for(const d of library){
      const plan=lifePlan(d),b=generate(restored(d),true),batch=b.solid
      const stock=schedule(batch,b,plan,false),panes=schedule(b.panes,b,plan,true)
      for(const [i,room] of plan.rooms.entries()){
        const pieces=stock.filter(p=>p.room===i)
        const beforeSkin={...stateAt(plan,0).rooms[i],built:buildAt.infill}
        const frame=stock.filter((p,k)=>p.room===i&&(batch.rafters.has(k)||batch.uprights.has(k)))
        expect(frame.every(p=>present(p,beforeSkin)),d.name).toBe(true)
        expect(frame.every(p=>present(p,{...beforeSkin,built:1})),d.name).toBe(true)
        expect(pieces.filter(p=>p.stage==='Cladding').every(p=>!present(p,beforeSkin)),d.name).toBe(true)
        expect(panes.filter(p=>p.room===i).every(p=>!present(p,beforeSkin)),d.name).toBe(true)
        if((d===library[17]&&i===0)||(d===library[33]&&i===1)){
          const cues=new Set(pieces.map(p=>p.born))
          for(const cue of [buildAt.joists,buildAt.Floors,buildAt.posts,buildAt.Structure,buildAt.frame,
            buildAt.infill,buildAt.Cladding,buildAt.Roof])expect(cues.has(cue),room.name+' '+cue).toBe(true)
          if(d===library[17]){
            const at=(group:Set<number>)=>[...group].map(k=>stock[k].born)
            expect(at(batch.piles)).toContain(buildAt.Footings)
            expect(at(batch.braces)).toContain(buildAt.bracing)
            expect(Math.max(...at(batch.stringers))).toBeLessThan(Math.min(...at(batch.treads)))
          }
        }
      }
    }
  })

  it('lets individual corners settle at different rates and holds the frame between damage steps',()=>{
    const d=library[5],plan=lifePlan(d),r=plan.rooms[0]
    const at=(t:number)=>stateAt(plan,t).rooms[0]
    const built=at(r.end),last=at(plan.duration)
    expect(built.sag).toBeGreaterThan(0)
    expect(last.sag).toBeGreaterThan(built.sag)
    const pose=(wear:number)=>{
      let low=0,high=1
      for(let j=0;j<36;j++){
        const mid=(low+high)/2
        if(weather(mid)<wear)low=mid
        else high=mid
      }
      const age=(low+high)/2
      const {corners,sag,settle}=at(r.end+age/r.speed)
      return {corners,sag,settle}
    }
    expect(pose(.061)).toEqual(pose(.079))
    const jumps=plan.slips.map(beat=>pose(beat[0]+1e-6).settle-pose(beat[0]-1e-6).settle)
    expect(jumps[0]).toBeGreaterThan(0)
    expect(jumps[1]).toBeGreaterThan(jumps[0])
    expect(jumps[2]).toBeGreaterThan(jumps[1])
    expect(pose(.211)).toEqual(pose(.258))
    const b=generate(restored(d),true)
    const losses=schedule(b.solid,b,plan,false).filter((p,i)=>
      p.stage==='Roof'&&!b.solid.rafters.has(i)&&p.lost<1)
    expect(losses.some(({lost})=>{
      const before=pose(lost-1e-6),after=pose(lost+1e-6)
      return after.sag>before.sag&&after.corners.some((c,i)=>c.drop>before.corners[i].drop)
    })).toBe(true)
    let previous=at(0),asymmetric=false
    for(let j=1;j<=120;j++){
      const room=at(plan.duration*j/120)
      expect(room.corners.every((c,k)=>c.drop>=previous.corners[k].drop)).toBe(true)
      // Different depths alone could be a single tilt applied to the entire house.
      const progress=room.corners.flatMap((c,k)=>last.corners[k].drop>0?[c.drop/last.corners[k].drop]:[])
      if(Math.max(...progress)-Math.min(...progress)>.01)asymmetric=true
      previous=room
    }
    expect(asymmetric).toBe(true)
    expect(new Set(last.corners.map(c=>c.drop)).size).toBeGreaterThan(1)
    expect(new Set(last.corners.map(c=>Math.hypot(c.x,c.z))).size).toBeGreaterThan(1)
  })

  it('clears the lot and overlaps construction before the first room begins to weather',()=>{
    const d=restored(library[0]),b=generate(d,true),plan=lifePlan(d)
    const [main,wing]=plan.rooms
    const field=siteField(d,d,true)
    const at=(seconds:number)=>field.sample(b.layout,d.lot.stones,stateAt(plan,seconds).clearing)
    expect(stateAt(plan,0).clearing).toBe(0)
    expect(main.start).toBeGreaterThan(0)
    expect(wing.start).toBeLessThan(main.end)
    expect(wing.end).toBe(plan.buildSeconds)
    const trees=at(0).treeMask.filter(Boolean).length
    expect(at(wing.end).treeMask.filter(Boolean).length).toBeLessThan(trees)
    expect(stateAt(plan,wing.end).clearing).toBe(1)
    const joint=stateAt(plan,wing.start)
    expect(joint.rooms[0].built).toBeGreaterThan(0)
    expect(joint.rooms[0].built).toBeLessThan(1)
    expect(joint.rooms[0].decay).toBe(0)
    expect(joint.rooms[0].corners.some(c=>c.drop>0)).toBe(true)
    expect(joint.rooms[1]).toMatchObject({built:0,decay:0,settle:0})
    expect(joint.rooms[1].corners.every(c=>c.drop===0)).toBe(true)
    const overlap=stateAt(plan,(wing.start+main.end)/2)
    expect(overlap.rooms.every(r=>r.built>0&&r.built<1&&r.decay===0)).toBe(true)
    const [old,building]=stateAt(plan,(main.end+wing.end)/2).rooms
    expect(old.built).toBe(1)
    expect(old.age).toBeGreaterThan(0)
    expect(old.corners.some(c=>c.drop>0)).toBe(true)
    expect(building.built).toBeGreaterThan(0)
    expect(building.built).toBeLessThan(1)
    expect(building.settle).toBeGreaterThan(0)
    expect(building.corners.some(c=>c.drop>0)).toBe(true)
    expect(building.decay).toBe(0)
    expect(stateAt(plan,wing.end).rooms[1].decay).toBe(0)
    const glass=schedule(b.panes,b,plan,true)
    expect(glass.length).toBeGreaterThan(0)
    for(let i=0;i<=30;i++){
      const {rooms}=stateAt(plan,wing.end+i*(plan.duration-wing.end)/30)
      expect(glass.every(p=>present(p,rooms[p.room])===(rooms[p.room].decay<glassOut))).toBe(true)
    }
    const settled=stateAt(plan,plan.duration)
    for(const room of settled.rooms)expect(room).toMatchObject({built:1,decay:1,settle:1})
    expect(stateAt(plan,plan.duration-.001).ruined).toBe(false)
  })

  it('weathers and sags during repairs, accelerates smoothly and loses the glazing late',()=>{
    const d=restored(library[0]),plan=lifePlan(d)
    const b=generate(d,true),glass=schedule(b.panes,b,plan,true)
    for(const [i,r] of plan.rooms.entries()){
      const at=(age:number)=>stateAt(plan,r.end+age/r.speed).rooms[i]
      const lived=at(timing.maintenance),end=at(1)
      expect(lived.decay).toBeCloseTo(weather(timing.maintenance),8)
      expect(lived.decay).toBeGreaterThan(.5)
      expect(lived.sag).toBeGreaterThan(at(0).sag+.05)
      expect(lived.decay-at(.859).decay).toBeCloseTo(at(.861).decay-lived.decay,3)
      expect(end.decay).toBeCloseTo(1,8)
      const panes=glass.filter(p=>p.room===i)
      expect(panes.length).toBeGreaterThan(0)
      expect(panes.every(p=>present(p,lived))).toBe(true)
      expect(panes.every(p=>present(p,at(.90)))).toBe(true)
      expect(panes.some(p=>present(p,at(.93)))).toBe(false)
      expect(at(.83).sag).toBeLessThan(end.sag*.5)
      expect(panes.some(p=>present(p,end))).toBe(false)
      let prior=0
      for(let j=0;j<=20;j++){
        const room=at(j/20)
        expect(room.age).toBeCloseTo(j/20,8)
        expect(room.decay).toBeGreaterThanOrEqual(prior)
        prior=room.decay
      }
    }
  })

  it('loses glass and muntins together, leaves an open interval, then puts up a whole tarp',()=>{
    const d={...library[0],parts:[section('a','Cabin',{window:'grid',panes:4,door:'none',stove:true})]}
    const b=generate(d,true),plan=lifePlan(d)
    const solid=schedule(b.solid,b,plan,false),glass=schedule(b.panes,b,plan,true)
    const panes=[...glass,...[...b.solid.muntins].map(i=>solid[i])]
    const sheets=solid.filter(p=>p.tarp&&!p.roofTarp)
    expect(glass.length).toBeGreaterThan(0)
    expect(b.solid.muntins.size).toBeGreaterThan(0)
    expect(sheets).toHaveLength(1)
    expect(tarpAt).toBeGreaterThan(glassOut)
    const at=(decay:number)=>({...stateAt(plan,plan.buildSeconds).rooms[0],decay})
    expect(panes.every(p=>present(p,at(glassOut-1e-6)))).toBe(true)
    expect(panes.some(p=>present(p,at(glassOut)))).toBe(false)
    expect(present(sheets[0],at(tarpAt-1e-6))).toBe(false)
    expect(present(sheets[0],at(tarpAt))).toBe(true)
    expect(present(sheets[0],at(1))).toBe(true)
    expect(solid.some(p=>p.stage==='Structure'&&present(p,at(tarpAt)))).toBe(true)
  })

  it('replays the same visible stock and settlement after a backward seek or a fresh generation',()=>{
    const d=restored(library[1])
    const replay=()=>{
      const plan=lifePlan(d),b=generate(d,true)
      const pieces=[...schedule(b.solid,b,plan,false),...schedule(b.panes,b,plan,true)]
      return (seconds:number)=>{
        const state=stateAt(plan,seconds)
        return {state,visible:pieces.map(p=>present(p,state.rooms[p.room]))}
      }
    }
    const mid=lifePlan(d).duration/2
    const seek=replay(),first=seek(mid)
    seek(3)
    seek(.1)
    expect(seek(mid)).toEqual(first)
    expect(replay()(mid)).toEqual(first)
  })

  it('settles individual piles as rigid pieces and changes the taper at the tops of the uprights',()=>{
    const cabin=section('a','Cabin',{y:1.8,foot:'braced',spacing:5,turn:19,roof:'flat'})
    const d={...library[0],parts:[cabin]},b=generate(d,true),plan=lifePlan(d)
    const batch=b.solid,stock=schedule(batch,b,plan,false)
    const mesh=new Mesh(new BufferGeometry().setIndex(new BufferAttribute(stageIndex(batch).index,1)))
    const apply=agingMesh(mesh,batch,b,plan)
    const pos=mesh.geometry.attributes.position.array
    const frame=stateAt(plan,plan.duration)
    apply(frame)
    const drops:number[]=[]
    const lateral=(i:number)=>Math.hypot(pos[i]-batch.position[i],pos[i+2]-batch.position[i+2])
    for(const k of batch.piles){
      const p=stock[k],drop=batch.position[3*p.start+1]-pos[3*p.start+1]
      let error=0
      for(let i=p.start*3;i<p.end*3;i+=3){
        error=Math.max(error,lateral(i),Math.abs(batch.position[i+1]-pos[i+1]-drop))
      }
      expect(error).toBeLessThan(1e-6)
      drops.push(drop)
    }
    expect(drops.length).toBeGreaterThanOrEqual(4)
    expect(Math.max(...drops)-Math.min(...drops)).toBeGreaterThan(.005)
    let base=0,top=0
    for(const k of batch.uprights){
      const p=stock[k]
      for(let i=p.start*3;i<p.end*3;i+=3){
        const h=batch.position[i+1]-cabin.y
        if(h<0)base=Math.max(base,lateral(i))
        if(h>cabin.wall*.9)top=Math.max(top,lateral(i))
      }
    }
    expect(base).toBeLessThan(1e-6)
    expect(top).toBeGreaterThan(.001)
    const saved=pos.slice()
    const visible=mesh.geometry.index!.array.slice(0,mesh.geometry.drawRange.count)
    apply(stateAt(plan,plan.buildSeconds))
    expect([...batch.piles].some(k=>pos[3*stock[k].start+1]!==saved[3*stock[k].start+1])).toBe(true)
    apply(frame)
    expect(visible.every(v=>[0,1,2].every(k=>pos[3*v+k]===saved[3*v+k]))).toBe(true)
    mesh.geometry.dispose()
    if(!Array.isArray(mesh.material))mesh.material.dispose()
  })

  it.each([library[0],library[1],library[5],library[11]])('keeps casing bare and rewinds the actual buffers for $name',design=>{
    const d=restored(design),plan=lifePlan(d),b=generate(d,true)
    for(const batch of [b.solid,b.panes]){
      const original=batch.position.slice(),finish=batch.surface.slice()
      const mesh=new Mesh(new BufferGeometry().setIndex(new BufferAttribute(stageIndex(batch).index,1)))
      const apply=agingMesh(mesh,batch,b,plan,batch===b.panes)
      const index=mesh.geometry.index!
      const {position,_surface}=mesh.geometry.attributes
      const built=stateAt(plan,plan.buildSeconds)
      apply(built)
      const count=mesh.geometry.drawRange.count
      expect(count).toBeGreaterThan(0)
      const order=index.array.slice(0,count),xyz=position.array.slice(),color=_surface.array.slice()
      const finishState=stateAt(plan,plan.duration)
      apply(finishState)
      if(batch===b.panes)expect(mesh.visible).toBe(false)
      else{
        const stock=schedule(batch,b,plan,false)
        const painted=stock.filter(p=>p.painted)
        expect(painted.length).toBeGreaterThan(0)
        expect(painted.every(p=>color[p.start*3]<.3)).toBe(true)
        const left=painted.filter(p=>present(p,finishState.rooms[p.room]))
        expect(left.every(p=>_surface.array[p.start*3]<.3)).toBe(true)
      }
      apply(stateAt(plan,0))
      expect(mesh.geometry.drawRange.count).toBe(0)
      apply(built)
      expect(mesh.geometry.drawRange.count).toBe(count)
      expect(order.every((v,i)=>v===index.array[i])).toBe(true)
      for(const [buffer,snapshot] of [[position,xyz],[_surface,color]] as const){
        expect(order.every(v=>[0,1,2].every(k=>buffer.array[3*v+k]===snapshot[3*v+k]))).toBe(true)
      }
      expect(original.every((v,i)=>batch.position[i]===v)).toBe(true)
      expect(finish.every((v,i)=>batch.surface[i]===v)).toBe(true)
      mesh.geometry.dispose()
      if(!Array.isArray(mesh.material))mesh.material.dispose()
    }
  })
})
