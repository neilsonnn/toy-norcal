import {expect,it} from 'vitest'
import {makePalette} from '../src/autoroad/palette'
import {generate} from '../src/model/generate'
import {lifePlan,restored,stateAt,timing} from '../src/model/lifetime'
import {heroDesigns} from '../src/model/heroes'
import {pyramid} from '../src/model/heroes/pyramid'
import {tower} from '../src/model/heroes/tower'
import {roost} from '../src/model/heroes/roosts'
import {sharedSite} from '../src/model/sharedSite'
import {lot,section,type Design} from '../src/model/recipe'
import {adaptiveStairs} from '../src/view/stairs'

it('adds treads at the toe, preserves existing steps, then clears the flight',()=>{
  const design:Design={
    version:1,name:'Test',family:'Cabins',note:'',sources:[],seed:51,
    lot:{...lot,grade:0},parts:[section('room','Cabin',{y:1.2,rail:false})]
  }
  const b=generate(design,true,true),plan=lifePlan(design,.8,.4)
  expect(b.solid.flights).toHaveLength(1)
  expect(b.solid.stairRuns).toHaveLength(0)
  const stairs=adaptiveStairs(b,plan,makePalette()),mesh=stairs.group
  const frame=stateAt(plan,plan.buildSeconds)
  stairs.update(frame,()=>0,0)
  const old=mesh.count
  expect(old).toBeGreaterThan(4)
  // Exclude the two stringers, whose lengths follow the ground.
  const treads=()=>mesh.instanceMatrix.array.slice(32,old*16)
  const settled=treads()
  stairs.update(frame,()=>-2,0)
  expect(mesh.count).toBeGreaterThan(old+8)
  expect(treads()).toEqual(settled)
  stairs.update(frame,()=>0,0)
  expect(mesh.count).toBe(old)
  stairs.update(stateAt(plan,plan.duration),()=>0,0)
  expect(mesh.count).toBe(0)
  stairs.dispose()
})

it('builds timber supports on small stone seats even on low stone and skid designs',()=>{
  for(const foot of ['stone','skids','braced','timber','splayed','poles'] as const){
    const b=generate({
      version:1,name:'Test',family:'Cabins',note:'',sources:[],seed:51,
      lot:{...lot,grade:23},parts:[section('room','Cabin',{y:.22,foot})]
    },true,true)
    expect(b.rocks.length).toBeGreaterThan(0)
    expect(b.rocks.every(s=>s.size[1]<=.23)).toBe(true)
    expect(b.solid.piles.size).toBeGreaterThanOrEqual(b.rocks.length)
  }
})

const {placements}=sharedSite(heroDesigns)
for(const home of [pyramid,tower,roost])it(home.name+' extends its custom entrance down a changing hillside',()=>{
  const film=heroDesigns.find(d=>d.seed===home.seed&&d.name===home.name)!
  const placed=placements.get(film)!
  const b=generate(restored(placed),true,true)
  const plan=lifePlan(placed,timing.buildSeconds,timing.clearSeconds,'mixed')
  const built=stateAt(plan,plan.buildSeconds)
  expect(b.solid.flights.length).toBeGreaterThan(0)
  const [dx,,dz]=b.solid.flights[0].out
  const stairs=adaptiveStairs(b,plan,makePalette())
  function measure(ground:number){
    stairs.update(built,()=>ground,0)
    const {count,instanceMatrix:{array}}=stairs.group
    let treads=0,lowest=Infinity
    for(let i=0;i<count*16;i+=16){
      // Count the transverse planks, excluding the rails, ropes and posts.
      if(Math.abs(dz*array[i]-dx*array[i+2])<.45)continue
      treads++
      lowest=Math.min(lowest,array[i+13])
    }
    return {treads,lowest}
  }
  try{
    const original=measure(0),downhill=measure(-2)
    expect(original.treads).toBeGreaterThan(0)
    expect(downhill.treads).toBeGreaterThan(original.treads)
    expect(downhill.lowest).toBeLessThan(original.lowest)
    expect(measure(0)).toEqual(original)
  }finally{stairs.dispose()}
})

it('seats both sides of a stair independently across a moving cross slope',()=>{
  const d:Design={
    version:1,name:'Side slope',family:'Cabins',note:'',sources:[],seed:14,
    lot:{...lot,grade:0},parts:[section('step','Cabin',{y:1.4,rail:false})],
  }
  const b=generate(d,true,true),plan=lifePlan(d,.8,.4)
  const stairs=adaptiveStairs(b,plan,makePalette())
  const {landing,across}=b.solid.flights[0]
  try{
    for(const sign of [1,-1]){
      const height=(x:number,z:number)=>sign*.86*((x-landing[0])*across[0]+(z-landing[2])*across[2])
      const rise=.43
      stairs.update(stateAt(plan,plan.buildSeconds),height,rise)
      const matrix=stairs.group.instanceMatrix.array
      const feet=[Infinity,Infinity]
      for(let i=0;i<stairs.group.count*16;i+=16){
        // Ignore crosswise treads. Measure the lower endpoint of each
        // support, including any vertical foot on the downhill side.
        if(Math.abs(matrix[i]*across[0]+matrix[i+2]*across[2])>.01)continue
        const x=matrix[i+12]+matrix[i]/2,z=matrix[i+14]+matrix[i+2]/2
        const y=matrix[i+13]+rise-Math.abs(matrix[i+1])/2
        const side=(x-landing[0])*across[0]+(z-landing[2])*across[2]>0?1:0
        feet[side]=Math.min(feet[side],y-height(x,z))
      }
      for(const gap of feet){
        expect(gap).toBeLessThanOrEqual(.001)
        expect(gap).toBeGreaterThan(-.10)
      }
    }
  }finally{stairs.dispose()}
})
