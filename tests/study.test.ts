import {expect,it,vi} from 'vitest'
import {OrthographicCamera,Vector3} from 'three/webgpu'
import {studyCameras,studyFrame,studyOrbit} from '../src/view/study'
import {generate} from '../src/model/generate'
import {library,coverOrder} from '../src/model/library'
import {sharedSite} from '../src/model/sharedSite'
import {restored} from '../src/model/lifetime'
import {rad} from '../src/model/math'
import {drawVolumes} from '../src/view/volumes'

it('draws only opaque volume strokes and corner marks in the AO camera',()=>{
  const camera=new OrthographicCamera(-540,540,960,-960,.08,500)
  const target=new Vector3(0,3,0)
  const views=studyCameras(camera,true)
  const site=sharedSite(library)
  const model=generate(restored(site.placements.get(library[coverOrder[1]])!),true,true)
  views.frameHouse(model)
  const ctx={
    globalAlpha:0,save(){},restore(){},clearRect(){},setTransform(){},setLineDash(){},
    beginPath(){},closePath(){},moveTo(){},lineTo(){},fill:vi.fn(),
    stroke:vi.fn(()=>expect(ctx.globalAlpha).toBe(1)),fillRect:vi.fn(()=>expect(ctx.globalAlpha).toBe(1))
  }
  const canvas={clientWidth:1080,clientHeight:1920,getContext:()=>ctx} as unknown as HTMLCanvasElement
  vi.stubGlobal('devicePixelRatio',1)
  try{
    for(const n of [1,1.7]){
      camera.position.setFromSphericalCoords(127,Math.PI/2-studyOrbit[1]*rad,studyOrbit[0]*rad*n).add(target)
      camera.lookAt(target)
      camera.zoom=studyFrame(1080,1920).zoom*n
      views.sync(7,false)
      expect(views.ao).toBe(views.volumes)
      expect(views.color.zoom).toEqual(views.ao.zoom)
      expect(target.clone().project(views.color).y).toBeGreaterThan(0)
      expect(target.clone().project(views.ao).y).toBeLessThan(0)
      drawVolumes(canvas,views.volumes,model,'Rooms',undefined,undefined,0,false,false,'wires')
    }
    expect(ctx.stroke).toHaveBeenCalled()
    expect(ctx.fillRect).toHaveBeenCalled()
    expect(ctx.fill).not.toHaveBeenCalled()
  }finally{vi.unstubAllGlobals()}
})

it('keeps the old row centers while the views grow past the row edges',()=>{
  const camera=new OrthographicCamera(-1,1,1,-1,.08,500)
  const {color,volumes,sync}=studyCameras(camera)
  const target=new Vector3(0,3,0)
  for(const [w,h] of [[1440,900],[390,844],[1080,1920]]){
    const row=Math.min(h,w*16/9)/3
    const screenY=(view:OrthographicCamera,p:Vector3)=>(1-p.clone().project(view).y)*h/2
    camera.left=-w/2;camera.right=w/2;camera.top=h/2;camera.bottom=-h/2
    for(const scale of [1,2.5]){
      camera.zoom=studyFrame(w,h).zoom*scale
      camera.position.set(15*scale,16,85)
      camera.lookAt(target)
      camera.updateMatrixWorld()
      camera.updateProjectionMatrix()
      const above=target.clone().addScaledVector(new Vector3(0,1,0).applyQuaternion(camera.quaternion),4)
      for(const trees of [true,false]){
        sync(6.25,trees)
        const gap=trees?row:row*.75
        for(const [i,view] of [color,camera,volumes].entries()){
          const y=h/2+(i-1)*gap
          expect(screenY(view,target)).toBeCloseTo(y)
          expect(screenY(view,above)).toBeCloseTo(y-4*scale*row/10.4)
          expect(view.right-view.left).toBe(w)
          expect(view.top-view.bottom).toBe(h)
        }
        if(scale>1&&!trees){
          expect(screenY(volumes,above)).toBeLessThan(h/2)
          expect(above.clone().project(volumes).y).toBeLessThan(1)
        }
      }
    }
  }
})
