import {describe,expect,it} from 'vitest'
import {generate} from '../src/model/generate'
import {library} from '../src/model/library'
import {lot,section,type Region} from '../src/model/recipe'
import {movingRooms,originalCoop} from '../src/model/rooms'
import {distance,dot} from '../src/model/math'
import {contains} from '../src/model/convex'
import {steel} from '../src/model/joinery'

const build=(...parts:Region[])=>generate({...library[0],parts,lot:{...lot,grade:0}})
const plain={roof:'flat',cover:'boards',door:'none',window:'none',wall:2.45,room:'empty'} as const
const main=section('a','Cabin',{...plain,span:4,depth:4,y:.5})
const wing=section('b','Side room',{...plain,parent:'a',dock:'right',span:2,depth:2,y:0})

describe('Roof flashing',()=>{
  it('follows the actual crossing of the two changing Old coop pitches',()=>{
    for(let i=0;i<=12;i++){
      const {space,seams,solid}=generate(movingRooms(originalCoop,i/12))
      const valleys=seams.filter(s=>s.kind==='valley')
      expect(valleys).toHaveLength(1)
      const {a,b}=valleys[0]
      expect(distance(a,b)).toBeGreaterThan(.5)
      for(const {apron} of space.rooms){
        const face=apron[0].planes.find(p=>p.n[1]>.035)!
        for(const p of [a,b]){
          expect(contains(apron[0],p,1e-5)).toBe(true)
          expect(dot(p,face.n)).toBeCloseTo(face.d,5)
        }
      }
      expect(solid.ranges.some(r=>r.stage==='Roof'&&solid.surface
        .subarray(3*r.start,3*(r.start+r.count)).includes(Math.fround(steel[1])))).toBe(true)
    }
  })
  it('assigns a flush join to one edge even after rotating both rooms',()=>{
    const {layout,seams}=build({...main,turn:32,roll:2,pitch:4},{...wing,x:-.48})
    const local=layout.frames.get('a')!.toLocal
    expect(seams).toHaveLength(1)
    expect(seams[0].kind).toBe('lap')
    for(const p of [seams[0].a,seams[0].b])expect(local(p)[0]).toBeCloseTo(main.span/2+main.eave)
  })
  it('terminates a low roof at the wall and a crossing roof at the valley',()=>{
    const low=build(main,{...wing,wall:1.9})
    expect(low.seams.map(s=>s.kind)).toEqual(['wall'])
    expect(low.seams[0].a[0]).toBeCloseTo(main.span/2)
    const gable=build({...main,roof:'gable',rise:1.4},wing)
    expect(gable.seams.filter(s=>s.kind==='valley')).toHaveLength(1)
    expect(gable.seams.some(s=>s.kind==='wall')).toBe(false)
  })
  it('clips the middle of a seam where a taller third room passes through it',()=>{
    const {seams}=build(main,wing,{...wing,id:'c',dock:'free',x:2.32,depth:1.2,span:1.2,wall:4})
    const runs=seams.filter(s=>s.kind==='lap')
    expect(runs).toHaveLength(2)
    for(const {a,b} of runs){
      expect(Math.min(Math.abs(a[2]),Math.abs(b[2]))).toBeCloseTo(.6)
      expect(a[2]*b[2]).toBeGreaterThan(0)
    }
  })
  it('leaves free edges alone',()=>{
    expect(build(main).seams).toEqual([])
    expect(build(main,{...wing,x:2}).seams).toEqual([])
    expect(build(main,{...wing,cover:'rafters'}).seams).toEqual([])
    expect(build(main,{...wing,roof:'none'}).seams).toEqual([])
  })
})
