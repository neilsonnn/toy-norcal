import { describe, expect, it } from 'vitest'
import { generate } from '../src/model/generate'
import { library } from '../src/model/library'
import { bounds, distance, type P } from '../src/model/math'
import { edges } from '../src/model/layout'
import { pointOnWall } from '../src/model/openings'
import { threeRooms } from '../src/model/rooms'
import { section, type Facade, type Region } from '../src/model/recipe'

function join(x:number,sash:Partial<Facade>={},wing:Partial<Region>={},house:Partial<Region>={}) {
  const a=section('a','Cabin',{span:6,depth:4,roof:'flat',door:'none',window:'none',wall:2.44,floors:2,
    other:{front:{window:'grid',width:0.88,panes:5,...sash}},...house})
  const b=section('b','Side room',{parent:'a',dock:'front',x,y:0,span:1.52,depth:1.94,roof:'flat',window:'none',...wing})
  const build=generate({...library[0],parts:[a,b]})
  const local=build.layout.frames.get('a')!.toLocal
  const openings=build.space.volumes.filter(v=>v.kind==='window'&&v.id==='a')
    .map(v=>({key:v.key,...bounds(v.points.map(local))})).sort((a,b)=>a.center[0]-b.center[0])
  const lower=openings.filter(v=>v.center[1]<a.wall),upper=openings.filter(v=>v.center[1]>a.wall)
  return {build,lower,upper,local}
}
describe('Sash and room joinery',()=>{
  it('wraps both exposed front corners as the workshop grows past the clerestory',()=>{
    for(const t of [0,0.5]){
      const {layout,panes}=generate(threeRooms(t).design)
      const main=layout.frames.get('m')!.region,wing=layout.frames.get('r')!.region
      expect(wing.wall>main.wall+main.rise).toBe(t===0.5)
      for(const id of ['m','r']){
        const f=layout.frames.get(id)!,r=f.region,[front,right]=edges(f.path)
        const glass:P[]=[]
        for(const part of panes.ranges)if(part.id===id&&part.stage==='Windows'){
          for(let i=part.start*3;i<(part.start+part.count)*3;i+=3){
            glass.push(f.toLocal([panes.position[i],panes.position[i+1],panes.position[i+2]]))
          }
        }
        for(const edge of [front,right])for(const h of [r.sill,r.sill+r.height]){
          const endpoint=pointOnWall(r,edge)(edge===front?front.len:0,h*r.wall,0.025)
          expect(glass.some(p=>distance(p,endpoint)<0.001)).toBe(true)
        }
      }
    }
  })
  it('retains both sides of a sliding addition without moving the upper light',()=>{
    const ref=join(0,{}, {hidden:true})
    for(const x of [-0.26,-0.002,0,0.002,0.26]){
      const {lower,upper,build,local}=join(x)
      expect(lower).toHaveLength(2)
      expect(lower.map(v=>v.key)).toEqual([ref.lower[0].key,ref.lower[0].key])
      expect(lower[0].min[0]).toBeCloseTo(ref.lower[0].min[0])
      expect(lower[1].max[0]).toBeCloseTo(ref.lower[0].max[0])
      expect(lower[0].max[0]).toBeLessThan(x-0.76)
      expect(lower[1].min[0]).toBeGreaterThan(x+0.76)
      expect(upper).toHaveLength(1)
      expect(upper[0].key).toBe(ref.upper[0].key)
      expect(upper[0].min[0]).toBeCloseTo(ref.upper[0].min[0])
      expect(upper[0].max[0]).toBeCloseTo(ref.upper[0].max[0])
      // The small glazing bars keep their original grid, even after the light splits.
      const points:P[]=[]
      for(const r of build.solid.ranges)if(r.id==='a'&&r.stage==='Windows'){
        for(let i=r.start;i<r.start+r.count;i++){
          const v=build.solid.position
          const p=local([v[i*3],v[i*3+1],v[i*3+2]])
          if(p[1]<2.2)points.push(p)
        }
      }
      const original=ref.lower[0]
      for(const t of [0.2,0.8]){
        const bar=original.min[0]+original.size[0]*t
        expect(points.some(p=>Math.abs(bar-p[0])<0.036)).toBe(true)
      }
    }
  })
  it('follows a turned, tilted room and keeps curved glazing on its original radius',()=>{
    const pose={turn:48,roll:-8,pitch:6}
    const sash={window:'circle' as const,height:0.69}
    const whole=join(1.2,sash,{hidden:true},pose)
    const cut=join(1.2,sash,{},pose)
    expect(cut.lower).toHaveLength(1)
    expect(cut.lower[0].min[0]).toBeCloseTo(whole.lower[0].min[0])
    expect(cut.lower[0].max[0]).toBeLessThan(whole.lower[0].max[0]-0.2)
    expect(cut.lower[0].size[1]).toBeCloseTo(whole.lower[0].size[1])
  })
  it('reserves the outward swing so a propped sash clears the adjoining room',()=>{
    const wing={z:0.86}
    expect(join(0,{swing:0},wing).lower).toHaveLength(1)
    expect(join(0,{swing:44},wing).lower).toHaveLength(2)
  })
})
