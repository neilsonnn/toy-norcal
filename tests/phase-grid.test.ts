import {expect,it} from 'vitest'
import {library} from '../src/model/library'
import {buildAt,glassOut,housePhases,lifePlan,stateAt,timing} from '../src/model/lifetime'

it('finishes the first row occupied and shows weathering, a failed corner and a partial collapse below',()=>{
  for(const house of library){
    const plan=lifePlan(house,timing.buildSeconds,timing.clearSeconds,'partial',true)
    const times=housePhases(plan)
    expect(times).toHaveLength(6)
    expect(times.every((t,i)=>i===0||times[i-1]<t)).toBe(true)
    const states=times.map(time=>stateAt(plan,time))
    expect(states[0].rooms.every(r=>r.built>=buildAt.posts&&r.built<buildAt.Structure)).toBe(true)
    expect(states[1].rooms.every(r=>r.built>=buildAt.Windows&&r.built<buildAt.Cladding)).toBe(true)
    expect(states[2].rooms.every(r=>r.built===1&&r.decay>0&&r.decay<plan.slips[0][0])).toBe(true)
    expect(states[3].rooms.every(r=>r.decay>.7&&r.decay<glassOut)).toBe(true)
    expect(states[4].rooms.every(r=>r.decay>=glassOut&&r.decay<1)).toBe(true)
    expect(states[5].rooms.every(r=>r.decay===1)).toBe(true)
    expect(states.map(s=>s.rooms[0].step)).toEqual([0,0,0,0,4,8])
    expect(states[5].rooms[0].fall?.extent).toBe(2)
    expect(states.map(s=>s.removal)).toEqual([0,0,0,0,0,2/8])
    expect(states.every(s=>s.rooms.every(r=>!r.collapse&&r.fall&&r.fall.extent<=2))).toBe(true)
  }
})
