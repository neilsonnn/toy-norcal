import {
  BasicShadowMap, BufferAttribute, Color, DirectionalLight, Group, Mesh, MeshBasicMaterial, OrthographicCamera, PlaneGeometry,
  Raycaster, Scene, ShadowNodeMaterial, Vector2, Vector3, WebGPURenderer,
} from 'three/webgpu'
import {float,uniform} from 'three/tsl'
import {makePalette} from '../autoroad/palette'
import {setFinish} from './finish'
import {makeGI,type LightingMode} from './gi'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { loadKit, loadModels } from '../autoroad/catalog'
import { smokeAt } from '../autoroad/chimney'
import { makeMaterials } from '../autoroad/materials'
import { loadSiteAssets } from '../autoroad/groundcover'
import { landscape } from '../autoroad/vegetation'
import { propMaterial } from '../autoroad/surface'
import { makeGlassProbe } from '../autoroad/forestGlass'
import type { Placement } from '../autoroad/layout'
import { type Design } from '../model/recipe'
import { type Building, generate } from '../model/generate'
import {buildAt,restored,stateAt,type LifeState,type Plan} from '../model/lifetime'
import {agingMesh} from './lifetime'
import {displaced,fallBand,supportField} from '../model/settlement'
import { stages } from '../model/joinery'
import type {sharedSite} from '../model/sharedSite'
import { siteField } from '../model/siteField'
import { rad,type P } from '../model/math'
import { boards, installers } from './meshes'
import type {Handle} from '../model/direct'
import {anchors,type Anchors} from './anchors'
import {directEditing} from './direct'
import {drawVolumes,type Layer} from './volumes'
import { framing } from './framing'
import { sequence, sunVector, type Sample } from './sequence'
import { secondsPerDesign } from '../model/sequence'

export const paper='#f7f7f5'
export const views={
  Isometric:[36,27], Front:[0,5], Side:[90,5], Back:[180,5], Plan:[0,89.92],
} as const
export type ViewName=keyof typeof views
export type Stats={triangles:number;pieces:number;backend:string;time:number}
export type Engine=Awaited<ReturnType<typeof studio>>
export type Player={
  seek:(position:number)=>Sample
  speed:(rate:number)=>void
  current:()=>ReturnType<ReturnType<typeof sequence>['seek']>
  tick:(dt:number)=>void
  stop:()=>void
  view:(a:number,e:number)=>void
  refresh:()=>void
}
export async function studio(canvas:HTMLCanvasElement,signal:AbortSignal,pick:(id:string)=>void=()=>{},orbit:()=>void=()=>{}) {
  const mobile=matchMedia('(pointer: coarse), (max-width: 700px)').matches
  const renderer=new WebGPURenderer({canvas,alpha:true,antialias:true,powerPreference:'high-performance'})
  const forestTime=uniform(0),palette=makePalette()
  const [models,materials,assets,kit]=await Promise.all([loadModels(signal),makeMaterials(float(forestTime),palette),loadSiteAssets(signal),loadKit(signal),renderer.init()])
  if(signal.aborted){renderer.dispose();signal.throwIfAborted()}
  const backend='isWebGPUBackend' in renderer.backend?'WebGPU':'WebGL 2'
  canvas.dataset.backend=backend
  const scene=new Scene()
  const background=new Color(paper)
  scene.background=background
  const camera=new OrthographicCamera(-1,1,1,-1,0.08,500)
  let indirect:ReturnType<typeof makeGI>|undefined,lightMode:LightingMode='ao'
  const controls=new OrbitControls(camera,canvas)
  controls.enableDamping=true
  controls.dampingFactor=0.16
  controls.minPolarAngle=0.001
  controls.maxPolarAngle=Math.PI*0.498
  controls.screenSpacePanning=true
  controls.zoomToCursor=true
  const floor=new Mesh(new PlaneGeometry(640,640),new ShadowNodeMaterial({opacity:0.55}))
  floor.receiveShadow=true
  floor.renderOrder=-1
  scene.add(floor)
  // The paper-coloured shadow catcher is transparent. Write depth just below
  // it during settlement so the buried ends of the framing really disappear.
  const grade=new Mesh(floor.geometry,new MeshBasicMaterial({colorWrite:false}))
  grade.position.z=-.008
  grade.renderOrder=-5
  grade.visible=false
  floor.add(grade)
  const sun=new DirectionalLight(0xffffff,2*Math.PI)
  sun.castShadow=true
  const sunDir=new Vector3()
  const px=mobile?2048:4096
  sun.shadow.mapSize.set(px,px)
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=BasicShadowMap
  const sc=sun.shadow.camera
  sc.near=0.1
  sc.far=238
  scene.add(sun,sun.target)
  const house=new Group()
  scene.add(house)
  const grove=(p:Placement[])=>{
    const group=landscape(p,models,materials,0)
    // The trees in the reflection and the editor start fully grown.
    for(const mesh of group.children)if(mesh instanceof Mesh){
      const g=mesh.geometry
      g.setAttribute('treeBirth',new BufferAttribute(new Float32Array(g.attributes.position.count).fill(-90),1))
    }
    return group
  }
  const probe=makeGlassProbe(house,grove,mobile?1088:1792)
  const solidMaterial=propMaterial(false,undefined,undefined,palette),paneMaterial=propMaterial(false,undefined,probe.reflection)
  const installer=installers(models,kit,assets,grove,materials.elapsed,palette)
  let tracing:{el:HTMLCanvasElement;layer:Layer}|undefined
  let lotOrigin:Design|undefined
  let common:ReturnType<typeof sharedSite>|undefined
  let field:ReturnType<typeof siteField>|undefined
  let yard:ReturnType<typeof installer.plant>|undefined
  const stock=installer.objects(),ornaments=installer.objects()
  const chimney=new Group()
  const smoke=smokeAt(chimney,new Vector3(),materials.elapsed)
  house.add(stock.group,ornaments.group,chimney)
  let solid:Mesh|undefined,panes:Mesh|undefined
  let design:Design,b:Building,plantKey=''
  let through=stages.length-1
  let motion:Player|undefined
  let age:((frame:LifeState)=>void)|undefined
  let activePlan:Plan|undefined
  let userView=false,userAction=false,adjusting=false
  let framingData:ReturnType<typeof framing>|undefined
  let baseZoom=0,dirty=2,raf=0,last=performance.now(),lastProbe=-Infinity
  let playing=true,sleeping=false,green=true,orbitRate=0
  const vertical=new Vector3(0,1,0)
  let thumb:((canvas:HTMLCanvasElement)=>void)|undefined
  let clearTint:(()=>void)|undefined
  function emphasize(id:string){
    clearTint?.()
    if(age||!solid||!b||b.layout.active.length<2)return
    const g=solid.geometry,original=b.solid.surface.slice()
    const attr=g.getAttribute('_surface')
    for(const range of b.solid.ranges) {
      if(range.id!==id)continue
      for(let i=range.start*3;i<(range.start+range.count)*3;i+=3)attr.array[i]*=1.92
    }
    attr.needsUpdate=true;draw()
    const timer=setTimeout(()=>clearTint?.(),355)
    clearTint=()=>{
      clearTimeout(timer);attr.array.set(original);attr.needsUpdate=true;draw();clearTint=undefined
    }
  }
  const draw=()=>{dirty=2}
  controls.addEventListener('start',()=>{userAction=true})
  controls.addEventListener('end',()=>{userAction=false})
  controls.addEventListener('change',()=>{
    if(!adjusting&&userAction&&!userView){userView=true;orbit()}
    draw()
  })
  const resize=()=>{
    const w=Math.max(canvas.clientWidth,1),h=Math.max(canvas.clientHeight,1)
    if(renderer.getPixelRatio()!==devicePixelRatio)renderer.setPixelRatio(devicePixelRatio)
    if(canvas.width!==Math.floor(w*devicePixelRatio)||canvas.height!==Math.floor(h*devicePixelRatio))renderer.setSize(w,h,false)
    camera.left=-w/2;camera.right=w/2;camera.top=h/2;camera.bottom=-h/2
    if(framingData) {
      const ratio=baseZoom?camera.zoom/baseZoom:1
      baseZoom=Math.min(w/framingData.width*(common?.845:.929),h/framingData.height*(common?.98:.929))
      controls.minZoom=baseZoom*0.22
      controls.maxZoom=baseZoom*9
      camera.zoom=baseZoom*ratio
    }
    camera.updateProjectionMatrix()
    draw()
  }
  const observer=new ResizeObserver(resize)
  observer.observe(canvas)
  function fit(az=views.Isometric[0] as number,el=views.Isometric[1] as number) {
    if(motion){motion.view(az,el);return}
    if(!b)return
    adjusting=true
    userView=false
    const box=framing(b,green?yard?.trees:undefined,az*rad,el*rad,sunDir,common?.bounds,orbitRate!==0)
    framingData=box
    controls.enableDamping=false
    controls.update()
    controls.target.copy(box.target)
    camera.position.copy(box.from).multiplyScalar(127).add(box.target)
    baseZoom=0
    resize()
    controls.update()
    controls.enableDamping=true
    adjusting=false
  }
  function fitCurrent(){fit(controls.getAzimuthalAngle()/rad,(Math.PI/2-controls.getPolarAngle())/rad)}
  function lighting(){
    const box=b.layout.box
    if(common)illuminate(b.layout.gradient,common.reference.lot.light,new Vector3(),21)
    else illuminate(b.layout.gradient,design.lot.light,new Vector3(...box.center),Math.max(13,Math.max(...box.size)*0.84+9))
  }
  function illuminate([x,,z]:number[],light:number,center:Vector3,radius:number){
    floor.quaternion.setFromUnitVectors(new Vector3(0,0,1),new Vector3(-x,1,-z).normalize())
    floor.position.y=-0.003
    sunDir.copy(sunVector(light))
    sun.target.position.copy(center)
    sun.position.copy(sun.target.position).addScaledVector(sunDir,108)
    sc.left=sc.bottom=-radius
    sc.top=sc.right=radius
    sc.updateProjectionMatrix()
    sun.shadow.normalBias=1.35*2*radius/px
    sun.shadow.bias=-0.23*2*radius/px/238
  }
  function remove(){
    clearTint?.()
    for(const m of [solid,panes])if(m){m.removeFromParent();m.geometry.dispose()}

  }
  function rebuild(next:Design,reset=false,fixedSite:boolean|'slope'=false,reference?:Design,timelapse?:Plan,site?:ReturnType<typeof sharedSite>):Stats {
    if(site||common)reset=site!==common
    common=site
    if(site)reference=site.reference
    if(!lotOrigin||(reference&&lotOrigin!==reference)||(!reference&&reset)){
      lotOrigin=reference??next
      field=undefined
    }
    const t=performance.now()
    if(!timelapse&&!age&&!fixedSite&&b&&!reset&&design.seed===next.seed&&design.parts===next.parts&&
      next.lot.grade===design.lot.grade&&next.lot.aspect===design.lot.aspect) {
      design=next
      plant(fixedSite)
      lighting()
      draw()
      return {backend,triangles:b.triangles,pieces:b.pieces,time:performance.now()-t}
    }
    const result=timelapse?generate(restored(next),true):generate(next)
    age=undefined
    activePlan=timelapse
    grade.visible=!!timelapse
    if(timelapse)thumb=undefined
    remove()
    design=next
    b=result
    solid=boards(b.solid,solidMaterial)
    panes=boards(b.panes,paneMaterial,true)
    if(solid)house.add(solid)
    if(panes)house.add(panes)
    stock.update(b.rocks)
    ornaments.update([],b.props)
    plant(fixedSite,undefined,timelapse?0:undefined)
    reveal(through)
    if(b.smoke.length)chimney.position.fromArray(b.smoke[0])
    if(fixedSite!==true)lighting()
    // Editing a room shouldn't move the camera relative to the site.
    if(reset||!framingData){
      if(timelapse&&orbitRate&&framingData)fitCurrent()
      else fit()
    }
    if(timelapse){
      const plan=timelapse
      const ids=new Map(plan.rooms.map((p,i)=>[p.id,i]))
      const fixtures=plan.rooms.map(({id})=>{
        const frame=result.layout.frames.get(id)!,field=supportField(frame)
        return (room:LifeState['rooms'][number],p:P,foot=false)=>displaced(frame,field,room,p,foot)
      })
      const timber=solid&&agingMesh(solid,b.solid,b,plan)
      const windows=panes&&agingMesh(panes,b.panes,b,plan,true)
      const flue=b.solid.flues.values().next().value
      const first=flue===undefined?-1:flue===0?0:b.solid.ends[flue-1]
      const chimneyId=b.solid.ranges.find(r=>r.start<=first&&first<r.start+r.count)?.id
      let cleared=-1,regrown=-1,removed=-1
      ornaments.group.visible=true
      age=frame=>{
        const clearing=site?1:frame.clearing
        if(cleared!==clearing||regrown!==frame.regrowth||removed!==frame.removal){
          cleared=clearing
          regrown=frame.regrowth
          removed=frame.removal
          plant(fixedSite,cleared,regrown,removed)
        }
        timber?.(frame)
        windows?.(frame)
        const rooms=frame.rooms
        stock.update(b.rocks.flatMap(s=>{
          const k=ids.get(s.id)!,room=rooms[k]
          const band=room.fall?fallBand(room.fall,s.p[0],s.p[2]):Infinity
          const fallen=room.fall&&band<room.fall.extent&&room.step>=band+2
          if(room.built<buildAt.Footings||frame.removal>=1)return []
          const p=fixtures[k](room,s.p,true)
          if(fallen||frame.removal>=.5)p[1]=b.layout.ground(p[0],p[2])-Math.max(.05,s.size[1]-.14)
          return [{...s,p}]
        }))
        ornaments.update([],b.props.flatMap(s=>{
          const k=ids.get(s.id)!,room=rooms[k]
          return room.built>=buildAt.Details&&room.decay<.59?[{...s,p:fixtures[k](room,s.p)}]:[]
        }))
        const lit=chimneyId&&rooms[ids.get(chimneyId)!]
        chimney.visible=!!lit&&lit.built>=buildAt.Details&&lit.decay<.47&&!!b.smoke.length
        if(chimney.visible&&lit)chimney.position.fromArray(fixtures[ids.get(lit.id)!](lit,b.smoke[0]))
        draw()
      }
      age(stateAt(plan,0))
    }
    if(solid)setFinish(solid.geometry,b.solid,next.seed)
    draw()
    return {backend,triangles:b.triangles,pieces:b.pieces,time:performance.now()-t}
  }
  function reveal(step:number){
    through=step
    if(!b||motion||age)return
    for(const m of [solid,panes])if(m) {
      const count=m.geometry.userData.stops[step]
      m.geometry.setDrawRange(0,count)
      m.visible=!!count
    }
    ornaments.group.visible=step>=stages.indexOf('Details')
    chimney.visible=step===stages.indexOf('Roof')&&b.smoke.length>0
    draw()
  }
  function plant(mode:boolean|'slope',clearing?:number,regrowth?:number,removal=0){
    const planting=common?.reference??design
    const {trees,stones,ferns,species}=planting.lot
    const family=JSON.stringify([planting.seed,trees,ferns,species,mode==='slope',regrowth!==undefined])
    // Direct drags and the five-example study keep the current stock, but
    // still query the new footprints on each preview frame.
    const fresh=!field||mode!==true&&family!==plantKey
    if(fresh){
      field=siteField(lotOrigin!,planting,mode==='slope',regrowth!==undefined)
      plantKey=family
    }
    const {garden,treeMask,plantMask,changed,sprouted}=field!.sample(b.layout,stones,common?1:clearing,regrowth,removal)
    if(!yard||fresh){
      yard?.dispose()
      const timber=field!.timber
      const scraps=timber&&boards(timber,solidMaterial)
      if(scraps&&timber)setFinish(scraps.geometry,timber,planting.seed)
      yard=installer.plant(garden,treeMask,plantMask,sprouted,scraps)
      yard.group.visible=green
      scene.add(yard.group)
    }else if(changed)yard.update(garden,treeMask,plantMask)
  }
  /** Playback owns the existing viewport temporarily. It has no editing or
   * storage hooks, and releasing it restores the sketch, camera and breeze. */
  function animate(docs:readonly Design[],start=0,notify?:(sample:Sample)=>void):Player{
    if(docs.length<2)throw Error('Animation needs at least two designs.')
    motion?.stop()
    clearTint?.()
    thumb=undefined
    const run=sequence(docs,{installer,grove,timber:solidMaterial,glass:paneMaterial})
    const prior={frame:framingData,base:baseZoom,eye:camera.position.clone(),target:controls.target.clone(),
      zoom:camera.zoom,userView,time:materials.elapsed.value,smoke:chimney.position.clone()}
    const first=run.seek(start,green,...views.Isometric)
    grade.visible=false
    house.visible=false
    if(yard)yard.group.visible=false
    scene.add(run.group,chimney)
    let az:number=views.Isometric[0],el:number=views.Isometric[1]
    let live=first,rate=0,disposed=false,warming=0
    userView=false
    controls.enableDamping=false
    controls.update()
    controls.enableDamping=true
    const apply=(next:typeof first)=>{
      const {sample,box,center,radius,smoke}=next
      const {params,position}=sample
      live=next
      if(!userView){
        adjusting=true
        framingData=box
        controls.target.copy(box.target)
        camera.position.copy(box.from).multiplyScalar(127).add(box.target)
        baseZoom=Math.min((camera.right-camera.left)/box.width,(camera.top-camera.bottom)/box.height)*0.929
        controls.minZoom=baseZoom*0.22;controls.maxZoom=baseZoom*9
        camera.zoom=baseZoom;camera.updateProjectionMatrix()
        controls.update()
        adjusting=false
      }
      illuminate(params.slope,params.light,center,radius)
      chimney.visible=!!smoke&&smoke.k>0.93
      if(smoke)chimney.position.fromArray(smoke.at)
      materials.elapsed.value=1.72+1.6*secondsPerDesign*(position>docs.length-0.5?position-docs.length:position)
      notify?.(sample)
      draw()
      return sample
    }
    function seek(position:number){
      if(disposed)throw Error('Playback has closed.')
      const prev=live.sample.from
      const next=run.seek(position,green,az,el)
      if(prev!==next.sample.from)scheduleWarm()
      return apply(next)
    }
    function scheduleWarm(){
      if(!rate||warming)return
      warming=window.setTimeout(()=>{
        warming=0
        if(!disposed&&rate)run.warm()
      },115)
    }
    function stop(){
      if(disposed)return
      disposed=true
      clearTimeout(warming)
      motion=undefined
      run.dispose()
      house.visible=true
      house.add(chimney)
      chimney.position.copy(prior.smoke)
      if(yard)yard.group.visible=green
      framingData=prior.frame
      materials.elapsed.value=prior.time
      userView=prior.userView
      controls.enableDamping=false
      controls.update()
      camera.position.copy(prior.eye)
      controls.target.copy(prior.target)
      baseZoom=prior.base
      camera.zoom=prior.zoom
      resize()
      controls.update()
      controls.enableDamping=true
      if(b){lighting();reveal(through)}
      else chimney.visible=false
      lastProbe=-Infinity
      draw()
    }
    const controller={
      seek,stop,current:()=>live,
      speed(value:number){rate=value;scheduleWarm()},
      tick(dt:number){if(rate)seek(live.sample.position+dt*rate/secondsPerDesign)},
      view(a:number,e:number){az=a;el=e;userView=false;seek(live.sample.position)},
      refresh(){seek(live.sample.position)}
    }
    motion=controller
    apply(first)
    lastProbe=-Infinity
    last=performance.now()
    return controller
  }
  let inspection:{pick:(h?:Handle)=>void;place:(pins:Anchors)=>void;selected?:Handle}|undefined
  let lastInspection:typeof inspection,projected:Building|undefined
  const lastView=camera.matrixWorld.clone(),lastProjection=camera.projectionMatrix.clone()
  let inkVisible=false
  function render(now:number,force=false) {
    const t=materials.elapsed.value
    materials.breeze.value=(motion?.current().sample.params.wind??design.lot.wind)*(2.65+0.53*Math.sin(t*0.93)+0.27*Math.sin(t*1.76))
    if((motion?.current().glazed??panes?.visible) && (force||now-lastProbe>(mobile?80:40))){
      probe.capture(renderer,camera)
      lastProbe=now
    }
    if(lightMode!=='off'){
      indirect??=makeGI(renderer,scene,camera,mobile)
      indirect.render(lightMode)
    }else renderer.render(scene,camera)
    if(tracing&&!motion&&b){
      const overlay=tracing.layer!=='Off'||direct.highlighted()
      if(overlay||inkVisible)drawVolumes(tracing.el,camera,b,tracing.layer)
      if(overlay)direct.paint(tracing.el)
      inkVisible=overlay
    }
    if(inspection&&b&&!motion&&!age&&
      (projected!==b||inspection!==lastInspection||!lastView.equals(camera.matrixWorld)||!lastProjection.equals(camera.projectionMatrix))){
      lastInspection=inspection
      projected=b
      lastView.copy(camera.matrixWorld)
      lastProjection.copy(camera.projectionMatrix)
      inspection.place(anchors(b.layout,camera,canvas.clientWidth,canvas.clientHeight,inspection.selected))
    }
    canvas.dataset.ready='true'
  }
  function frame(now:number){
    if(sleeping)return
    raf=requestAnimationFrame(frame)
    const dt=Math.min(0.077,Math.max(0,now-last)*0.001)
    last=now
    if((!b&&!motion)||document.hidden||!canvas.clientWidth)return
    if(age&&playing&&orbitRate&&!motion&&!userAction){
      camera.position.sub(controls.target).applyAxisAngle(vertical,orbitRate*dt).add(controls.target)
      draw()
    }
    if(!direct.active())controls.update()
    if(motion)motion.tick(dt)
    else if(playing){
      // One slow clock for the entire session. Scrubbing, rebuilding,
      // clearing, and wrapping from the last house to the first leave
      // every planted tree at the same age, even if its root is hidden.
      if(age)forestTime.value+=dt
      materials.elapsed.value+=1.6*dt*design.lot.wind
      dirty=Math.max(dirty,1)
    }
    if(dirty){
      render(now)
      if(thumb&&!clearTint&&!motion){thumb(canvas);thumb=undefined}
      dirty--
    }
  }
  function suspend(value:boolean){
    sleeping=value
    cancelAnimationFrame(raf)
    if(!value){last=performance.now();resize();raf=requestAnimationFrame(frame)}
  }
  const direct=directEditing(canvas,camera,signal,
    ()=>b&&!motion&&!age?{layout:b.layout,doc:design}:undefined,
    ()=>tracing?.layer==='Rooms',pick,
    next=>{userView=true;rebuild(next,false,true)},draw)
  const ray=new Raycaster()
  let start:Vector2|undefined
  canvas.addEventListener('pointerdown',e=>{start=e.isPrimary?new Vector2(e.clientX,e.clientY):undefined},{signal})
  canvas.addEventListener('pointerup',e=>{
    if(motion||age||!start||!solid||e.button!==0||start.distanceTo(new Vector2(e.clientX,e.clientY))>4)return
    const rect=canvas.getBoundingClientRect()
    ray.setFromCamera(new Vector2((e.clientX-rect.left)*2/rect.width-1,1-(e.clientY-rect.top)*2/rect.height),camera)
    const hit=ray.intersectObjects(panes?[solid,panes]:[solid],false)[0]
    if(!hit?.face){inspection?.pick();return}
    const i=hit.face.a
    const id=(hit.object===panes?b.panes:b.solid).ranges.find(x=>x.start<=i&&i<x.start+x.count)?.id
    if(id){
      pick(id)
      inspection?.pick({id,kind:'floor',index:-1})
    }
  },{signal})
  canvas.addEventListener('dblclick',()=>fit(),{signal})
  signal.addEventListener('abort',()=>{
    suspend(true)
    observer.disconnect()
    motion?.stop()
    controls.dispose()
    indirect?.dispose()
    remove()
    smoke();stock.dispose();ornaments.dispose()
    yard?.dispose();probe.dispose();installer.dispose()
    solidMaterial.dispose();paneMaterial.dispose()
    floor.geometry.dispose();floor.material.dispose();grade.material.dispose()
    sun.shadow.dispose();assets.dispose()
    for(const g of kit.values())g.dispose()
    for(const m of models)m.geometry.dispose()
    materials.dispose();renderer.dispose()
  },{once:true})
  resize()
  raf=requestAnimationFrame(frame)
  return {
    rebuild,fit,suspend,backend,emphasize,reveal,animate,edit:direct.edit,
    inspect(next?:typeof inspection){
      inspection=next
      direct.inspect(next?.pick,next?.selected)
    },
    seekAge(plan:Plan,time:number){
      if(!age||motion||plan!==activePlan)return false
      age(stateAt(plan,time))
      return true
    },
    thumbnail(callback:(el:HTMLCanvasElement)=>void){thumb=callback;draw()},
    play(v:boolean){playing=v;draw()},
    spin(rpm:number){
      const enable=!orbitRate&&!!rpm
      orbitRate=rpm*Math.PI/30
      if(enable&&age&&!motion)fitCurrent()
    },
    color(v:boolean){palette.amount.value=v?1:0;lastProbe=-Infinity;draw()},
    lightingMode(v:LightingMode){lightMode=v;draw()},
    landscape(v:boolean){
      green=v
      if(motion){motion.refresh();return}
      if(yard)yard.group.visible=v
      if(b)fitCurrent()
    },
    view(v:ViewName){fit(...views[v])},
    fitCurrent,
    snapshot(time?:number,transparent=false) {
      if(!b&&!motion)throw Error('Wait for the first frame.')
      clearTint?.()
      if(time!==undefined)materials.elapsed.value=time
      if(transparent){scene.background=null;renderer.setClearColor(0x000000,0)}
      render(performance.now(),true)
      render(performance.now())
      const output=document.createElement('canvas')
      output.width=canvas.width;output.height=canvas.height
      output.getContext('2d')!.drawImage(canvas,0,0)
      scene.background=background
      draw()
      return output
    },
    trace(el:HTMLCanvasElement|null,layer:Layer){
      tracing=el?{el,layer}:undefined
      draw()
    },
    model(){return b},
  }
}
