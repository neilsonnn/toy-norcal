import {expect,it} from 'vitest'
import {OrthographicCamera,Vector3} from 'three/webgpu'
import {studyCameras,studyFrame} from '../src/view/study'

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
