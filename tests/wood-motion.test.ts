import { expect,it } from 'vitest'
import { generate } from '../src/model/generate'
import type { Stage } from '../src/model/joinery'
import { library } from '../src/model/library'
import { random } from '../src/model/math'
import { lot,section,type Region } from '../src/model/recipe'
import { stockCuts } from '../src/model/stock'

it('extends a joint pattern from its datum without respacing finished boards',()=>{
  const joints=(run:number)=>{
    const rng=random(131)
    return stockCuts(run,0.333,()=>rng()-0.5)
  }
  const reference=joints(9)
  for(let length=1;length<8;length+=0.007){
    const marks=joints(length)
    expect(marks.slice(0,-1)).toEqual(reference.slice(0,marks.length-1))
    expect(marks.at(-1)).toBe(length)
    expect(length-marks.at(-2)!).toBeGreaterThan(0.0449)
  }
})

function sample(changes:Partial<Region>,stage:Stage,include:(x:number,y:number,z:number)=>boolean){
  const r=section('a','Cabin',{span:5,depth:5,wall:2.6,y:0.45,room:'empty',window:'none',door:'none',cladding:'shakes',roof:'flat',cover:'shingle',wear:0,...changes})
  const {solid}=generate({...library[0],parts:[r],lot:{...lot,grade:0}})
  const result:number[]=[]
  for(const range of solid.ranges)if(range.stage===stage){
    for(let i=range.start;i<range.start+range.count;i++){
      const [x,y,z]=solid.position.subarray(3*i,3*i+3)
      if(include(x,y,z))result.push(x,y,z,solid.surface[3*i])
    }
  }
  expect(result.length).toBeGreaterThan(100)
  return result
}

it('leaves the lower shakes exactly in place as a taller wall adds courses',()=>{
  const strip=(wall:number)=>sample({wall},'Cladding',(_,y,z)=>y<1.6&&z>2.4)
  expect(strip(2.3)).toEqual(strip(3.2))
})

for(const cladding of ['salvaged','shakes','staves','batten'] as const)
  it('keeps '+cladding+' stable beyond a moving window',()=>{
    const strip=(offset:number)=>sample({cladding,other:{front:{window:'pane',width:0.28,offset}}},'Cladding',(x,_,z)=>x>1&&z>2.4)
    expect(strip(-0.96)).toEqual(strip(-0.32))
  })

for(const cover of ['shingle','boards','patchwork'] as const)
  it('retains '+cover+' stock at the eaves when a roof light is cut',()=>{
    const strip=(skylights:number)=>sample({cover,skylights},'Roof',(x,_,z)=>x<-1.8&&Math.abs(z)>1.6)
    expect(strip(0)).toEqual(strip(1))
  })
