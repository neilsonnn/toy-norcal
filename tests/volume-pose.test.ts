import {expect,it} from 'vitest'
import {generate} from '../src/model/generate'
import {library} from '../src/model/library'
import {sharedSite} from '../src/model/sharedSite'
import {lifePlan,restored,stateAt} from '../src/model/lifetime'
import {volumePose} from '../src/view/volumes'
import {distance} from '../src/model/math'

it('moves room corners with their supports and samples roof joints during settlement',()=>{
  const site=sharedSite(library)
  let moved=0,joins=0
  for(const doc of library){
    const placed=site.placements.get(doc)!
    const b=generate(restored(placed),true,true),plan=lifePlan(placed,.8,.4,'mixed')
    const late=stateAt(plan,plan.clearAt)
    for(const room of late.rooms){
      const pose=volumePose(b,room,plan.seed,0)
      const f=b.layout.frames.get(room.id)!
      for(const [j,p] of f.base.entries()){
        const q=pose.floor(p)
        expect(q[1]).toBeCloseTo(Math.max(b.layout.ground(q[0],q[2])+.14,p[1]-room.corners[j].drop),5)
        if(distance(p,q)>.001)moved++
      }
      for(const s of b.seams.filter(s=>s.rooms[0]===room.id)){
        const points=pose.path([s.a,s.b])
        expect(points.flat().every(Number.isFinite)).toBe(true)
        expect(points[0]).toEqual(pose.roof(s.a))
        expect(points.at(-1)).toEqual(pose.roof(s.b))
        joins++
      }
    }
  }
  expect(moved).toBeGreaterThan(0)
  expect(joins).toBeGreaterThan(0)
},20000)
