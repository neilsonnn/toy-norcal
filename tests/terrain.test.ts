import {expect,it} from 'vitest'
import {Vector3} from 'three'
import {groundLevel,rollingGrade,terrainPose} from '../src/model/terrain'
import {sharedSite} from '../src/model/sharedSite'
import {library} from '../src/model/library'
import {resolve} from '../src/model/layout'

const normal={terrain:true,speed:1,intensity:28}

it('swings between slopes over 2.5 houses, preserving the phase when the speed changes',()=>{
  const terrain=rollingGrade()
  const peak=terrain(1.25,normal)
  expect(peak.dx).toBeGreaterThan(.3)
  expect(terrain(1.25,{...normal,speed:2})).toEqual(peak)
  expect(terrain(2.25,{...normal,speed:0})).toEqual(peak)
  expect(terrain(3.5,{...normal,speed:2}).dx).toBeLessThan(-.3)
  const stopped=terrain(4,{...normal,terrain:false})
  expect(Math.hypot(stopped.dx,stopped.dz)).toBe(0)
  expect(stopped.height).toBe(0)
  expect(terrain(5,{...normal,intensity:0}).height).toBe(0)
})

it('varies the height gently in both directions across successive swings',()=>{
  const terrain=rollingGrade()
  const heights=Array.from({length:201},(_,i)=>terrain(i/10,normal).height)
  expect(heights[0]).toBe(0)
  expect(heights[50]).not.toBeCloseTo(heights[0])
  expect(Math.min(...heights)).toBeLessThan(-.12)
  expect(Math.max(...heights)).toBeGreaterThan(.12)
  expect(Math.max(...heights.map(Math.abs))).toBeLessThanOrEqual(.16)
})

it('keeps the floor clear as the ground rises and falls on a slope',()=>{
  const terrain=rollingGrade(),settings={...normal,intensity:40}
  const changes=Array.from({length:20},(_,i)=>terrain(i/4,settings))
  let rose=false
  for(const d of sharedSite(library).placements.values()){
    const layout=resolve(d),level=groundLevel(layout)
    expect(level(0,0)).toBe(0)
    for(const {dx,dz,height} of changes){
      const groundY=level(dx,dz,height)
      if(groundY>level(dx,dz)+.1)rose=true
      expect(groundY).toBeLessThanOrEqual(height)
      expect(groundY).toBeLessThanOrEqual(level(dx,dz)+Math.max(0,height)+1e-6)
      if(height<0)expect(groundY).toBeCloseTo(level(dx,dz)+height,6)
      for(const f of layout.active)for(const [x,y,z] of f.base){
        const clearance=y-layout.ground(x,z)
        if(clearance-groundY-dx*x-dz*z<Math.min(.18,clearance)-1e-6)throw Error('Buried corner in '+d.name)
      }
    }
  }
  expect(rose).toBe(true)
})

it('lets the slope push the house downhill and up while keeping the footings on the hill',()=>{
  const layout=resolve(library[0])
  const pose=terrainPose(layout)
  const [gx,,gz]=layout.gradient
  for(const [dx,dz,height] of [[0,0,0],[0,0,.16],[.5,.16,.16],[-.8,.53,-.1],[.4,-.3,0]]){
    const {rotation,shiftX,shiftZ,lift,localX,localY,localZ,worldY}=pose(dx,dz,height)
    const up=new Vector3(0,1,0).applyQuaternion(rotation)
    const swell=height>0?.1:0
    expect(Math.hypot(shiftX,shiftZ)).toBeLessThan(.105)
    expect(lift).toBeLessThanOrEqual(swell+.2)
    expect(Math.acos(up.y)).toBeCloseTo(Math.min(Math.PI/6,Math.atan(.25*Math.hypot(dx,dz))),7)
    if(dx||dz){
      expect(up.x*dx+up.z*dz).toBeLessThan(0)
      expect(shiftX*dx+shiftZ*dz).toBeLessThan(0)
      expect(lift).toBeGreaterThan(swell)
    }else{
      expect(up.y).toBeCloseTo(1)
      expect(Math.hypot(shiftX,shiftZ)).toBe(0)
      expect(lift).toBeCloseTo(swell)
    }
    for(const [x,z] of [[3,4],[-3,2],[1,-4]]){
      const y=layout.ground(x,z)+localX*x+localZ*z+localY
      const p=new Vector3(x,y,z).applyQuaternion(rotation)
      expect(p.y+lift).toBeCloseTo(worldY+(gx+dx)*(p.x+shiftX)+(gz+dz)*(p.z+shiftZ),7)
    }
  }
})
