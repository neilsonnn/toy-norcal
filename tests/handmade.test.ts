import { describe, expect, it } from 'vitest'
import { authored, library } from '../src/model/library'
import { attach, compose, extend, startsByFamily, update } from '../src/model/compose'
import { edges, footprint, resolve, validPath } from '../src/model/layout'
import { entrance } from '../src/model/openings'
import { connections } from '../src/model/passages'
import { familyNames, readDesign, section, type Design } from '../src/model/recipe'
import { clearance } from '../src/model/siting'
import { generate } from '../src/model/generate'
import { bendPlan } from '../src/model/pose'
import { stageIndex } from '../src/model/assembly'
import { clearing } from '../src/model/clearing'
import { clearWalks, walks } from '../src/model/access'
import { photographs } from '../src/ui/photos'

const oneStorey=(d:Design)=>d.parts.every(p=>p.floors===1)
function area(d:Design){
  return resolve(d).active.reduce((s,{path,region})=>{
    if(region.dock==='above')return s
    const sum=path.reduce((a,[x,,z],i)=>{
      const [u,,v]=path[(i+1)%path.length]
      return a+x*v-z*u
    },0)
    return s+Math.abs(sum)/2
  },0)
}
describe('A found room and later additions',()=>{
  it('keeps only two exceptional two-storey buildings',()=>{
    expect(library.filter(d=>!oneStorey(d)).map(d=>d.name)).toEqual(['Double tank','Old Timey'])
    expect(library.filter(d=>area(d)<20).length).toBeGreaterThanOrEqual(40)
    expect(library.filter(d=>d.parts.length===1).length).toBeGreaterThanOrEqual(20)
    expect(library.every(d=>d.parts.every(p=>p.rough>0))).toBe(true)
    expect(library.every(d=>d.sources.length && d.sources.every(s=>photographs[s]))).toBe(true)
  })
  it('keeps roughly 95% of ordinary starts single-storey and provides a real entry',()=>{
    let simple=0,total=0
    for(const family of familyNames)for(let i=0;i<400;i++){
      const d=readDesign(compose(family,i%2+1,0.39,1464+i))
      simple+=Number(oneStorey(d));total++
      if(!d.parts.some(p=>entrance(p,edges(footprint(p))).active))throw Error(family+' '+d.seed)
    }
    expect(simple/total).toBeGreaterThan(0.93)
    expect(simple/total).toBeLessThan(0.97)
  })
  it('respects a specific starting structure without rolling another story',()=>{
    for(const family of familyNames)for(const type of startsByFamily[family]){
      const a=readDesign(compose(family,2,0.41,90323,type))
      const b=readDesign(compose(family,2,0.41,90323,type))
      expect(a).toEqual(b)
      expect(oneStorey(a)).toBe(true)
      if(type==='Cabin')expect(['rectangle','clipped','bay']).toContain(a.parts[0].plan)
      else expect(a.parts[0].plan).toBe(section('a',type).plan)
      if(type==='Chicken coop')expect(a.parts[0].name).toBe('Original coop')
      if(type==='Geodesic dome')expect(a.parts[0].roof).toBe('dome')
      expect(generate(a).solid.position.every(Number.isFinite)).toBe(true)
    }
  })
  it('can add one attached room to every field study without rewriting the old boards',()=>{
    for(let i=0;i<150;i++){
      const old=library[i%library.length]
      const json=JSON.stringify(old)
      const d=readDesign(extend(old,old.parts.at(-1)!.id,i+100101))
      expect(JSON.stringify(old)).toBe(json)
      expect(d.parts.slice(0,-1)).toEqual(old.parts)
      expect(d.seed).toBe(old.seed)
      const frames=resolve(d).active
      const newPart=frames.at(-1)!
      expect(newPart.region.floors).toBe(1)
      for(const neighbour of frames.slice(0,-1)){
        const gap=clearance(newPart.base,neighbour.base)
        if(neighbour.region.id===newPart.region.parent)expect(gap).toBeLessThan(0.07)
        else if(neighbour.region.dock!=='above')expect(gap).toBeGreaterThan(-0.025)
      }
    }
  })
  it('keeps roof, wall and pane coordinates finite at convexity limits',()=>{
    const d=library[0],layout=resolve(d)
    for(let i=0;i<4;i++)for(const [x,z] of [[-3,1],[2,2],[-0.401,-0.56],[0.175,0.21]]){
      const warped=readDesign(bendPlan(d,layout,'a',i,x,z))
      expect(validPath(footprint(warped.parts[0]))).toBe(true)
      const m=generate(warped)
      expect(m.solid.position.every(Number.isFinite)).toBe(true)
      expect(m.panes.position.every(Number.isFinite)).toBe(true)
    }
  })
  it('preserves the world attitude of a wing detached from a tilted parent',()=>{
    const d=update(authored[0],'a',{pitch:19,roll:-7,turn:41})
    const original=resolve(d).frames.get('b')!
    const other=resolve(attach(d,'b',null,'free')).frames.get('b')!
    for(let i=0;i<12;i++)expect(other.matrix.elements[i]).toBeCloseTo(original.matrix.elements[i],3)
  })
  it('cuts matching passages only where the two walls meet',()=>{
    const d={...library[0],parts:[section('a','Cabin'),section('b','Lean-to',{dock:'right',parent:'a',y:0,skew:0,taper:0})]}
    const cuts=connections(resolve(d))
    expect(cuts.get('a')?.[0].peer).toHaveLength(2)
    expect(cuts.get('b')?.[0].high).toBeGreaterThan(1.5)
    expect(connections(resolve(update(d,'b',{x:2}))).get('b')).toBeUndefined()
    expect(connections(resolve(update(d,'b',{passage:'closed'}))).size).toBe(0)
  })
  it('opens a salvaged sash on its hinge without resizing the house',()=>{
    const d={...library[0],parts:[section('a','Cabin',{window:'salvage',width:0.9,door:'none'})]}
    const shut=generate(d)
    const open=generate(update(d,'a',{other:{front:{swing:34}}}))
    expect(shut.layout.box).toEqual(open.layout.box)
    const depth=(p:Float32Array)=>Math.max(...p.filter((_,i)=>i%3===2))
    expect(depth(open.panes.position)).toBeGreaterThan(depth(shut.panes.position)+0.3)
  })
  it('keeps foreground clutter clear of the coop steps',()=>{
    for(const d of library.slice(0,10)){
      const layout=resolve(d),paths=walks(layout),yard=clearing(d,layout)
      for(const {p:[x,,z],size:[w]} of yard.stones){
        const q=clearWalks(paths,x,z,0.69+0.59*w)
        expect(q.x).toBeCloseTo(x)
        expect(q.z).toBeCloseTo(z)
      }
    }
  })
  it('puts every triangle into exactly one assembly step',()=>{
    for(const d of [library[0],library[2],library[24],library[42],library[49]]){
      const g=generate(d)
      for(const batch of [g.solid,g.panes]){
        const {stops,index}=stageIndex(batch)
        expect(stops.at(-1)).toBe(batch.count)
        expect(stops.every((x,i)=>x%3===0&&(!i||x>=stops[i-1]))).toBe(true)
        expect(new Set(index).size).toBe(batch.count)
      }
    }
  })
})
