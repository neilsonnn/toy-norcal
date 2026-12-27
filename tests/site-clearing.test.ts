import {describe,expect,it} from 'vitest'
import {resolve} from '../src/model/layout'
import {library} from '../src/model/library'
import {occupancy,siteField} from '../src/model/siteField'

const coop=library[0],layout=resolve(coop),density=coop.lot.stones

describe('construction clearing',()=>{
  it('cuts through the footprint before clearing the fringe, with the same fixed stock',()=>{
    const field=siteField(coop,coop,true),site=occupancy(layout)
    const start=field.sample(layout,density,0)
    const floor=field.sample(layout,density,.16)
    const end=field.sample(layout,density,1)
    const count=(mask:boolean[])=>mask.filter(Boolean).length
    expect(count(start.treeMask)).toBeGreaterThan(count(floor.treeMask))
    expect(count(floor.treeMask)).toBeGreaterThan(count(end.treeMask))
    expect(start.garden.stones.length).toBeGreaterThan(floor.garden.stones.length)
    expect(floor.garden.stones.length).toBeGreaterThan(end.garden.stones.length)
    expect(start.garden.trees).toBe(end.garden.trees)
    expect(start.garden.plants).toBe(end.garden.plants)
    start.garden.trees.forEach(({x,z},i)=>{
      if(site.distance(x,z)===0){
        expect(start.treeMask[i]).toBe(true)
        expect(floor.treeMask[i]).toBe(false)
      }
    })
    expect(floor.garden.stones.every(({p})=>site.distance(p[0],p[2])>0)).toBe(true)
    expect(field.sample(layout,density).changed).toBe(false)
  })

  it('replays the same cuts forward or backward without moving or replacing a stone',()=>{
    const field=siteField(coop,coop,false)
    const sample=(t:number)=>field.sample(layout,density,t)
    const frames=Array.from({length:17},(_,i)=>sample(i/16))
    for(let i=1;i<frames.length;i++){
      const current=frames[i],prior=frames[i-1]
      expect(current.treeMask.every((show,j)=>!show||prior.treeMask[j])).toBe(true)
      expect(current.plantMask.every((show,j)=>!show||prior.plantMask[j])).toBe(true)
      const stones=new Map(prior.garden.stones.map(r=>[r.yaw,r]))
      for(const stone of current.garden.stones)expect(stone).toEqual(stones.get(stone.yaw))
    }
    for(const i of [9,0,15,16,1,8,0,16]){
      const {garden,treeMask,plantMask}=sample(i/16)
      expect({garden,treeMask,plantMask}).toMatchObject({
        garden:frames[i].garden,treeMask:frames[i].treeMask,plantMask:frames[i].plantMask,
      })
      expect(sample(i/16).changed).toBe(false)
    }
    const fresh=siteField(coop,coop,false).sample(layout,density)
    expect(frames[16].garden).toEqual(fresh.garden)
    expect(frames[16].treeMask).toEqual(fresh.treeMask)
    expect(frames[16].plantMask).toEqual(fresh.plantMask)
  })

  it('honors an empty site even at the start of construction',()=>{
    const bare={...coop,lot:{...coop.lot,trees:0,ferns:0,stones:0}}
    const {garden}=siteField(bare,bare,true).sample(resolve(bare),0,0)
    expect(garden).toEqual({trees:[],stones:[],plants:[]})
  })
})
