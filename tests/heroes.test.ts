import {describe,expect,it} from 'vitest'
import {generate} from '../src/model/generate'
import {heroDesigns,studyFor} from '../src/model/heroes'
import {filmOrder,firstHero,library,squareOrder} from '../src/model/library'
import {lifePlan,present,restored,schedule,stateAt,timing} from '../src/model/lifetime'
import {sharedSite} from '../src/model/sharedSite'
import {photographs} from '../src/ui/photos'

describe('Hand-built homes',()=>{
  const homes=library.slice(firstHero)
  const {placements}=sharedSite(homes)
  it('opens the square cover on 53 and keeps every hero together',()=>{
    expect(squareOrder).toHaveLength(58)
    expect([...squareOrder].sort((a,b)=>a-b)).toEqual(library.map((_,i)=>i))
    expect(squareOrder[0]+1).toBe(53)
    expect(library[squareOrder[0]].name).toBe('Three red peaks')
    expect(new Set(squareOrder.slice(0,homes.length).map(i=>library[i]))).toEqual(new Set(homes))
    expect(squareOrder.slice(homes.length)).toEqual(filmOrder.slice(homes.length))
  })
  it('opens with the eight heroes, the coop and Round window, then plays every other design once',()=>{
    const film=filmOrder.map(id=>library[id])
    expect(film.slice(0,8).map(d=>d.name)).toEqual([
      'The last stripe','The breakfast hatch','One more chapter','The rain collector',
      'The sailmaker','The tape room','Seed exchange','Three red peaks',
    ])
    expect(film.slice(8,10).map(d=>d.name)).toEqual(['The old coop','Round window'])
    expect([...filmOrder].sort((a,b)=>a-b)).toEqual(library.map((_,i)=>i))
  })
  it('keeps the original catalogue intact and limits special joinery to the named studies',()=>{
    expect(firstHero).toBe(50)
    expect(homes).toHaveLength(8)
    expect(new Set(heroDesigns.map(d=>d.seed)).size).toBe(homes.length)
    expect(library.slice(0,firstHero).some(studyFor)).toBe(false)
    for(const d of homes){
      expect(studyFor({...d,name:'Another house'})).toBeUndefined()
      expect(d.sources.length).toBeGreaterThan(0)
      for(const id of d.sources)expect(photographs[id],id).toBeDefined()
    }
  })
  for(const d of homes)it(d.name+' retains its joinery on the shared site and through the life cycle',()=>{
    const placed=placements.get(d)!
    const model=restored(placed)
    expect(studyFor(model)?.design.name).toBe(d.name)
    const b=generate(model,true)
    const plan=lifePlan(placed,timing.buildSeconds,timing.clearSeconds,'mixed')
    const built=stateAt(plan,plan.buildSeconds)
    const pieces=schedule(b.solid,b,plan,false)
    expect(pieces.some(p=>p.stage==='Roof'&&present(p,built.rooms[p.room]))).toBe(true)
    expect(pieces.every(p=>p.born>=0&&p.born<=1&&p.clearAt<=1)).toBe(true)
    const glass=schedule(b.panes,b,plan,true)
    const end=stateAt(plan,plan.clearAt)
    expect(glass.every(p=>!present(p,end.rooms[p.room]))).toBe(true)
  })
})
