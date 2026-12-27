import { expect, it } from 'vitest'
import { topology } from '../src/model/geodesic'
import { footprint } from '../src/model/layout'
import { next, norm, normal } from '../src/model/math'
import { section } from '../src/model/recipe'

for(const [shell,n] of [['2V',40],['3V',105],['4V',160]] as const)
it(shell+' forms a connected triangular shell with a single matching wall ring',()=>{
  const {points,rim,faces}=topology(shell)
  expect(faces).toHaveLength(n)
  const edges=new Map<string,number>()
  const edge=(a:number,b:number)=>[a,b].sort((a,b)=>a-b).join('/')
  for(const indices of faces) {
    expect(new Set(indices).size).toBe(3)
    expect(norm(normal(indices.map(i=>points[i])))).toBeCloseTo(1)
    indices.forEach((a,i)=>{
      const name=edge(a,next(indices,i))
      edges.set(name,(edges.get(name)??0)+1)
    })
  }
  const boundary=rim.map((a,i)=>edge(a,next(rim,i)))
  for(const [name,uses] of edges)expect(uses).toBe(boundary.includes(name)?1:2)
  expect(points.length-edges.size+faces.length).toBe(1)
  const r=section('a','Geodesic dome',{shell,span:8,depth:5})
  expect(footprint(r)).toEqual(rim.map(i=>[points[i][0]*8,0,points[i][2]*5]))
})
