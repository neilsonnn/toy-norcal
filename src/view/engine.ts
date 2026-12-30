import {
  BasicShadowMap, Color, DirectionalLight, Group, Mesh, MeshBasicMaterial, OrthographicCamera, PlaneGeometry,
  HemisphereLight, PointLight, Raycaster, Scene, ShadowNodeMaterial, Vector2, Vector3, Vector4, WebGPURenderer, type Node,
} from 'three/webgpu'
import {attribute,float,fog,mix,positionLocal,positionWorld,uniform,vec3} from 'three/tsl'
import type {Paper} from './paper'
import coverPreset from './cover.json'
import {terrainPose,rollingGrade,type TerrainSettings} from '../model/terrain'
import {adaptiveStairs} from './stairs'
import {makePalette} from '../autoroad/palette'
import {decayDarkening,setFinish} from './finish'
import {masthead} from './masthead'
import {makeBreakdown} from './breakdown'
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
import {sharedRepairSites} from '../model/repairs'
import {displaced,fallBand,supportField} from '../model/settlement'
import { stages, type Rock } from '../model/joinery'
import type {SharedSite} from '../model/sharedSite'
import { siteField } from '../model/siteField'
import { clamp,rad,random,type P } from '../model/math'
import { assemblySeconds, assemblyFrame, assemblyDesign, cutDesign, destructionTime, localTime, stageTime } from './assembly'
import { boomDesign, batchInk, batchLife, type BoomStage } from '../model/houseStudies'
import { assemblyMesh } from './assemblyMesh'
import { boards, installers } from './meshes'
import type {Handle} from '../model/direct'
import {anchors,type Anchors} from './anchors'
import {directEditing} from './direct'
import {drawVolumes,volumePanel,type Layer,type PlanOverlay} from './volumes'
import { framing } from './framing'
import { houseBounds, studyCameras, studyFrame, studyOrbit } from './study'
import { sequence, sunVector, type Sample } from './sequence'
import { ease, secondsPerDesign } from '../model/sequence'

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
// A single controller on the grid accepts gestures from every panel.
// Only the first canvas owns the orthographic projection and framing.
export function gridCamera(primary:HTMLCanvasElement,frameScale=1,panel?:HTMLCanvasElement,paired=false){
  const camera=new OrthographicCamera(-1,1,1,-1,.08,500)
  const controls=new OrbitControls(camera,primary.parentElement!)
  const study=panel&&studyCameras(camera,paired)
  const drawStudy=panel&&study&&volumePanel(panel,study.volumes,paired)
  return {primary,camera,controls,frameScale,updatedAt:-1,study,drawStudy}
}
export async function studio(canvas:HTMLCanvasElement,signal:AbortSignal,pick:(id:string)=>void=()=>{},orbit:()=>void=()=>{},stacked=false,comparison?:'cover'|'ao'|'volumes'|'normal'|'phase'|'frame'|'cabins'|'assembly',rig?:ReturnType<typeof gridCamera>) {
  const assembling=comparison==='assembly'
  const volumeView=comparison==='volumes'
  const frameOnly=comparison==='frame'
  const phaseView=frameOnly||comparison==='phase'
  const technical=volumeView||comparison==='ao'
  const mobile=matchMedia('(pointer: coarse), (max-width: 700px)').matches
  const renderer=new WebGPURenderer({canvas,alpha:true,antialias:true,powerPreference:'high-performance'})
  const palette=makePalette()
  const [models,materials,assets,kit]=await Promise.all([loadModels(signal),makeMaterials(palette),loadSiteAssets(signal),loadKit(signal),renderer.init()])
  if(signal.aborted){renderer.dispose();signal.throwIfAborted()}
  const backend='isWebGPUBackend' in renderer.backend?'WebGPU':'WebGL 2'
  canvas.dataset.backend=backend
  const scene=new Scene()
  const background=new Color(paper)
  const clearPanel=!!comparison&&!phaseView&&comparison!=='cover'
  scene.background=clearPanel?null:background
  if(clearPanel)renderer.setClearColor(0,0)
  // The ramp follows the deformed geometry in world space. Only the main
  // scene receives it, so reflected trees aren't tinted a second time.
  const paperColor=uniform(background)
  const title=phaseView||(clearPanel&&comparison!=='cabins')?undefined:masthead(paperColor)
  if(title){
    title.mesh.visible=false
    scene.add(title.mesh)
  }
  const ramp=uniform(new Vector4())
  const fadeAt=(y:Node)=>mix(ramp.z,ramp.w,y.sub(ramp.x).mul(ramp.y).saturate())
  const fade=fadeAt(positionWorld.y)
  // Blend the two endpoints by opacity: black at the base, paper above.
  // A transparent top must not introduce any paper into the darkening.
  const paperWeight=positionWorld.y.sub(ramp.x).mul(ramp.y).saturate().mul(ramp.w)
  scene.fogNode=fog(paperColor.mul(paperWeight.div(fade.max(.00001))),fade)
  const primary=!rig||canvas===rig.primary
  const camera=rig?.camera??new OrthographicCamera(-1,1,1,-1,0.08,500)
  const lens=rig?.study?(primary?rig.study.color:rig.study.ao):camera
  let cover=false,coverFoliage=1,textVisible=true,wireframe=false,clay=false
  let format='wide'
  let breakdown:ReturnType<typeof makeBreakdown>|undefined
  let indirect:ReturnType<typeof makeGI>|undefined,lightMode:LightingMode='ao'
  const controls=rig?.controls??new OrbitControls(camera,canvas)
  controls.enableDamping=true
  controls.dampingFactor=0.16
  controls.minPolarAngle=0.001
  controls.maxPolarAngle=Math.PI*0.498
  controls.screenSpacePanning=true
  controls.zoomToCursor=true
  const plane=new PlaneGeometry(640,640).rotateX(-Math.PI/2)
  const floor=new Mesh(plane,new ShadowNodeMaterial({fog:false}))
  floor.matrixAutoUpdate=false
  floor.receiveShadow=true
  floor.renderOrder=-1
  scene.add(floor)
  // The depth-only plane hides the buried ends of the posts.
  const sunDir=new Vector3()
  const grade=new Mesh(plane,new MeshBasicMaterial({fog:false,colorWrite:false}))
  grade.position.y=-.008
  grade.renderOrder=-5
  grade.visible=false
  floor.add(grade)
  const sun=new DirectionalLight(0xffffff,2*Math.PI)
  sun.castShadow=true
  const px=volumeView||phaseView?(mobile?1024:1536):stacked?(mobile?1536:2560):mobile?3072:5120
  sun.shadow.mapSize.set(px,px)
  renderer.shadowMap.enabled=!volumeView
  renderer.shadowMap.type=BasicShadowMap
  const sc=sun.shadow.camera
  sc.near=0.1
  sc.far=238
  scene.add(sun,sun.target)
  const house=new Group()
  // Use the normal settlement and rubble simulation only during the ending.
  // The rest of this view streams fresh cuts from the moving room parameters.
  const agedHouse=assembling?new Group():house
  if(assembling)house.add(agedHouse)
  scene.add(house)
  floor.material.visible=!volumeView
  const grove=(p:Placement[])=>landscape(p,models,materials,0)
  const ember=uniform(0)
  const stoveLight=new PointLight(0xff772d,0,3.2,1.82)
  let stovePower=1
  const skyTint=0xfff5ec,groundTint=0xe3c2a5
  const windowLight=new HemisphereLight(skyTint,groundTint,0)
  const probe=technical||frameOnly?undefined:makeGlassProbe(house,grove,{sun,fill:windowLight,stove:stoveLight,background},phaseView?(mobile?192:320):stacked?(mobile?512:896):mobile?1088:1792)
  const glassTransmission=uniform(.36)
  const solidMaterial=propMaterial(false,undefined,undefined,palette)
  const paneMaterial=propMaterial(false,undefined,probe?.reflection,undefined,glassTransmission)
  const looseMaterial=solidMaterial.clone()
  // Preserve the grain of fallen stock through the black height fade
  // and ink curve. Keep shaded faces dark by lifting reflected light only.
  const woodLift=uniform(0)
  const surface=attribute('_surface','vec3')
  const timber=surface.y.lessThan(.01).and(surface.z.greaterThan(.75)).and(attribute('_finish','float').equal(0))
  const lowWood=positionWorld.y.smoothstep(.2,1.35).oneMinus().mul(woodLift)
  solidMaterial.colorNode=vec3(solidMaterial.colorNode!).mul(timber.select(lowWood.add(1),float(1)))
  const hot=attribute('_finish','float').equal(5).select(float(ember),0)
  solidMaterial.emissiveNode=vec3(3.5,.45,.02).mul(hot)
  const terrain=rollingGrade(),slope=uniform(new Vector2())
  const localSlope=uniform(new Vector2()),localGroundY=uniform(0)
  const groundOffset=(x:number,z:number)=>x*localSlope.value.x+z*localSlope.value.y+localGroundY.value
  const terrainAt=(xz:Node)=>xz.dot(slope)
  let terrainSettings:TerrainSettings={terrain:false,intensity:0,speed:1}
  const siteMaterial=solidMaterial.clone()
  // Stretch only the understructure. Rubble acquires a full ground pin
  // when it lands. This same position runs in the shadow pass.
  const offset=positionLocal.xz.dot(localSlope).add(localGroundY).mul(attribute('_groundPin','float'))
  siteMaterial.positionNode=positionLocal.add(vec3(0,offset,0))
  house.add(stoveLight)
  scene.add(windowLight)
  let burning=false
  const installer=installers(models,kit,assets,grove,materials.elapsed,palette,terrainAt)
  let tracing:{el:HTMLCanvasElement;layer:Layer}|undefined
  let lotOrigin:Design|undefined
  let common:SharedSite|undefined
  let cabin=0,terrainTime=0,forestCabin=-1
  let field:ReturnType<typeof siteField>|undefined
  let showTrees=true
  let yard:ReturnType<typeof installer.plant>|undefined
  const stock=installer.objects(),ornaments=installer.objects()
  const chimney=new Group()
  const disposeSmoke=technical?undefined:smokeAt(chimney,new Vector3(),materials.elapsed)
  house.add(stock.group,ornaments.group,chimney)
  const timberStream=assembling?assemblyMesh(solidMaterial):undefined
  const glassStream=assembling?assemblyMesh(paneMaterial,true):undefined
  if(timberStream&&glassStream)house.add(timberStream.mesh,glassStream.mesh)
  let batchStops:Building[]=[]
  let repairKeys:Set<string>|undefined
  let lastBatchDesign:Design|undefined
  // During cleanup the house no longer needs a fresh cut every frame.
  // Spend that freed budget on one upcoming endpoint at a time.
  const upcoming=new Map<Design,Building>()
  function warmBatch(stops:Design[]){
    const missing=stops.find(stop=>!upcoming.has(stop))
    if(missing)upcoming.set(missing,generate(missing,'moving'))
  }
  const batchCut=(d:Design)=>upcoming.get(d)??generate(d,'moving')
  let finalAssembly:Building|undefined,assemblySample=-1,previousCycle=false
  let solid:Mesh|undefined,panes:Mesh|undefined
  let stairs:ReturnType<typeof adaptiveStairs>|undefined
  let design:Design,b:Building,plantKey=''
  let through=stages.length-1
  let motion:Player|undefined
  let age:((frame:LifeState)=>void)|undefined
  let activePlan:Plan|undefined,lastLife:LifeState|undefined
  let userView=false,userAction=false,adjusting=false
  let framingData:ReturnType<typeof framing>|undefined
  let baseZoom=0,dirty=2,raf=0,last=performance.now(),lastProbe=-Infinity
  let playing=true,sleeping=false,green=true,simulationSpeed=1.5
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
  const bookView=()=>!!rig?.study||format!=='wide'&&cover
  function updateTitle(){
    if(!title)return
    title.mesh.visible=cover&&textVisible
    if(title.mesh.visible)title.resize(canvas.width,canvas.height,format)
  }
  const resize=()=>{
    const w=Math.max(canvas.clientWidth,1),h=Math.max(canvas.clientHeight,1)
    if(renderer.getPixelRatio()!==devicePixelRatio)renderer.setPixelRatio(devicePixelRatio)
    if(canvas.width!==Math.floor(w*devicePixelRatio)||canvas.height!==Math.floor(h*devicePixelRatio))renderer.setSize(w,h,false)
    updateTitle()
    if(!primary){draw();return}
    const study=rig?.study&&studyFrame(w,h)
    if(rig)controls.rotateSpeed=rig.study?.paired?2:canvas.parentElement!.clientHeight/(study?.rowHeight??h)
    camera.left=-w/2;camera.right=w/2;camera.top=h/2;camera.bottom=-h/2
    if(framingData) {
      const ratio=baseZoom?camera.zoom/baseZoom:1
      const fitWidth=w/framingData.width,fitHeight=h/framingData.height
      // A fixed gate keeps the portrait camera still through each handoff.
      // Give all three phases the same tighter framing, with room at the sides.
      baseZoom=assembling?Math.min(fitWidth*.84,fitHeight*.84):phaseView?Math.min(fitWidth*.94,Math.min(h/framingData.width*.845,fitHeight*.98)*1.35*1.14):
        study?study.zoom:
        cover&&format==='hero'?w/coverPreset.frame.width:
        bookView()?Math.min(w/10.4,h/11.5):
        common ? Math.min(fitWidth*.845,fitHeight*.98)*1.35 : Math.min(fitWidth,fitHeight)*.929
      // Keep the four-view comparison registered to its other panels.
      if(cover&&format==='square'&&!comparison)baseZoom*=1.08
      if(rig)baseZoom*=rig.frameScale
      controls.minZoom=baseZoom*0.22
      controls.maxZoom=baseZoom*9
      camera.zoom=baseZoom*ratio
    }
    camera.updateProjectionMatrix()
    draw()
  }
  const observer=new ResizeObserver(resize)
  observer.observe(canvas)
  function fit(az?:number,el?:number) {
    if(!primary)return
    const coverFrame=cover&&format==='hero'
    const restore=coverFrame&&az===undefined&&el===undefined
    // Match the Study recording when opening a fresh view or resetting the camera.
    const [defaultAz,defaultEl]=assembling?[31,23]:rig?.study?studyOrbit:bookView()?[12,7]:views.Isometric
    az??=defaultAz
    el??=defaultEl
    if(motion){motion.view(az,el);return}
    if(!b)return
    adjusting=true
    userView=false
    const box=framing(b,green&&!bookView()&&!comparison?yard?.trees:undefined,az*rad,el*rad,sunDir,common?.bounds,!!common)
    if(assembling&&showTrees&&common?.fixedFrame){
      // Keep the planted lot registered across cuts, even as the footprint changes.
      const {y,width,height}=common.fixedFrame
      box.target.set(0,y,0)
      box.width=width
      box.height=height
    }else if(assembling){
      // Frame the complete house, even while there is only a floor line.
      // Share the projection across a whole batch. Changing room sizes
      // should stay visible instead of triggering a compensating zoom.
      const size=houseBounds(finalAssembly??b,az*rad,el*rad)
      for(const model of batchStops){
        const other=houseBounds(model,az*rad,el*rad)
        const left=Math.min(size.x-size.width/2,other.x-other.width/2)
        const right=Math.max(size.x+size.width/2,other.x+other.width/2)
        const bottom=Math.min(size.y-size.height/2,other.y-other.height/2)
        const top=Math.max(size.y+size.height/2,other.y+other.height/2)
        size.x=(left+right)/2
        size.y=(bottom+top)/2
        size.width=right-left
        size.height=top-bottom
      }
      const right=new Vector3(Math.cos(az*rad),0,-Math.sin(az*rad))
      box.target.set(0,3,0).addScaledVector(right,size.x)
        .addScaledVector(new Vector3().crossVectors(box.from,right),size.y)
      box.width=size.width+.65
      box.height=size.height+.45
    }
    // The wider film crop is expressed in world units and survives any resize.
    if(coverFrame)box.target.fromArray(coverPreset.frame.target)
    // Keep a margin above the study's tallest trees and below its lowest step.
    // All three panels keep one fixed scale and pivot across the cuts.
    if(rig?.study)box.target.set(0,showTrees?3.35:3,0)
    framingData=box
    controls.enableDamping=false
    controls.update()
    controls.target.copy(box.target)
    if(restore)camera.position.fromArray(coverPreset.frame.position)
    else camera.position.copy(box.from).multiplyScalar(127).add(box.target)
    baseZoom=0
    resize()
    controls.update()
    controls.enableDamping=true
    adjusting=false
  }
  function recenter(){
    if(!primary||!framingData)return
    // Flush any outstanding pan, then translate the eye and pivot together.
    const damping=controls.enableDamping
    controls.enableDamping=false
    controls.update()
    camera.position.sub(controls.target).add(framingData.target)
    controls.target.copy(framingData.target)
    controls.update()
    controls.enableDamping=damping
    draw()
  }
  function fitCurrent(){fit(controls.getAzimuthalAngle()/rad,(Math.PI/2-controls.getPolarAngle())/rad)}
  function lighting(){
    const box=b.layout.box
    if(common)illuminate(b.layout.gradient,common.reference.lot.light,new Vector3(),24)
    else illuminate(b.layout.gradient,design.lot.light,new Vector3(...box.center),Math.max(13,Math.max(...box.size)*0.84+9))
  }
  function pitchFloor(x:number,z:number,y=0){
    floor.matrix.set(1,0,0,0, x,1,z,y-.003, 0,0,1,0, 0,0,0,1)
    floor.matrixWorldNeedsUpdate=true
  }
  function illuminate([x,,z]:number[],light:number,center:Vector3,radius:number){
    pitchFloor(x,z)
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
    stairs?.dispose()
    stairs=undefined
    for(const m of [solid,panes])if(m){m.removeFromParent();m.geometry.dispose()}

  }
  function rebuild(next:Design,reset=false,fixedSite:boolean|'slope'=false,reference?:Design,timelapse?:Plan,site?:SharedSite,model?:Building,stops?:Design[]):Stats {
    // Swapping a grove on the same clearing must preserve the camera crop.
    if(site||common)reset=site?.bounds!==common?.bounds
    if(site?.fixedTrees!==common?.fixedTrees)field=undefined
    common=site
    // A pinch changes framing around the clearing, keeping its centre fixed.
    controls.zoomToCursor=!site||format==='hero'
    controls.enablePan=controls.zoomToCursor||!!rig?.study
    cabin=site&&!reset?cabin+1:0
    terrainTime=cabin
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
    const sharedFilm=!assembling&&!!(site&&timelapse?.clearSeconds)
    const result=model??(stops?batchCut(stops[0]):assembling?generate(next,true):timelapse?generate(restored(next),true,sharedFilm):generate(next))
    age=undefined
    planOverlay=false
    activePlan=timelapse
    lastLife=undefined
    if(!sharedFilm){
      slope.value.set(0,0)
      localSlope.value.set(0,0)
      localGroundY.value=0
      house.position.set(0,0,0)
      house.quaternion.identity()
      yard?.grade(0,0,0)
    }
    grade.visible=!!timelapse
    if(timelapse)thumb=undefined
    remove()
    design=next
    b=result
    if(assembling){
      timberStream?.resetLife()
      lastBatchDesign=stops?.[0]
      finalAssembly=b
      batchStops=stops?.slice(1).map(batchCut)??[]
      upcoming.clear()
      repairKeys=stops?sharedRepairSites([b,...batchStops].map(cut=>cut.solid)):undefined
      if(stops)filterRepairs(b)
      assemblySample=-1
      agedHouse.visible=false
      if(!timelapse){
        // Still cuts don't need to schedule repairs and rubble for each shot.
        solid=panes=undefined
        plant(fixedSite,1,0)
        lighting()
        if(reset||!framingData||!userView)fit()
        return {backend,triangles:b.triangles,pieces:b.pieces,time:performance.now()-t}
      }
    }
    if(primary)rig?.study?.frameHouse(b)
    burning=false
    solid=boards(b.solid,sharedFilm?siteMaterial:solidMaterial)
    panes=frameOnly?undefined:boards(b.panes,paneMaterial,true)
    if(solid)agedHouse.add(solid)
    if(panes)agedHouse.add(panes)
    stock.group.visible=!volumeView
    stock.update(b.rocks)
    if(!frameOnly&&!volumeView)ornaments.update([],b.props)
    plant(fixedSite,undefined,timelapse?0:undefined)
    reveal(through)
    if(b.smoke.length)chimney.position.fromArray(b.smoke[0])
    if(fixedSite!==true)lighting()
    // Editing a room shouldn't move the camera relative to the site.
    if(reset||!framingData||assembling&&!userView)fit()
    if(timelapse){
      const plan=timelapse
      const poseFor=sharedFilm?terrainPose(result.layout,result.solid.bearings):undefined
      const [gx,,gz]=result.layout.gradient
      if(sharedFilm){
        stairs=adaptiveStairs(result,plan,palette)
        house.add(stairs.group)
      }
      const timber=solid&&agingMesh(solid,b.solid,b,plan,false,frameOnly)
      const windows=panes&&agingMesh(panes,b.panes,b,plan,true)
      const details=lifeDetails(result,plan)
      let cleared=-1,regrown=-1,removed=-1
      age=frame=>{
        lastLife=frame
        const clearing=site?1:frame.clearing
        if(cleared!==clearing||regrown!==frame.regrowth||removed!==frame.removal){
          cleared=clearing
          regrown=frame.regrowth
          removed=frame.removal
          plant(fixedSite,cleared,regrown,removed)
        }
        if(poseFor){
          const {dx,dz,height}=terrain(terrainTime,terrainSettings)
          const pose=poseFor(dx,dz,height)
          house.position.set(pose.shiftX,pose.lift,pose.shiftZ)
          house.quaternion.copy(pose.rotation)
          localSlope.value.set(pose.localX,pose.localZ)
          localGroundY.value=pose.localY
          slope.value.set(dx,dz)
          pitchFloor(gx+dx,gz+dz,pose.worldY)
          yard?.grade(dx,dz,pose.worldY)
          stairs?.update(frame,groundOffset,0)
        }
        timber?.(frame)
        windows?.(frame)
        details(frame)
        draw()
      }
      age(stateAt(plan,0))
    }
    if(solid)setFinish(solid.geometry,b.solid)
    draw()
    return {backend,triangles:b.triangles,pieces:b.pieces,time:performance.now()-t}
  }
  // Timelapses bind these once. Parametric playback binds the same fixtures
  // to the recut frame so they follow its current supports all the way down.
  function lifeDetails(b:Building,plan:Plan){
    const ids=new Map(plan.rooms.map((p,i)=>[p.id,i]))
    const fixtures=plan.rooms.map(({id})=>{
      const frame=b.layout.frames.get(id)!,field=supportField(frame)
      return (room:LifeState['rooms'][number],p:P,foot=false)=>displaced(frame,field,room,p,foot)
    })
    const flue=b.solid.flues.values().next().value
    const first=flue===undefined?-1:flue===0?0:b.solid.ends[flue-1]
    const chimneyId=b.solid.ranges.find(r=>r.start<=first&&first<r.start+r.count)?.id
    // Precompute a resting spot per loose object. Mugs and pails fall in
    // separate beats and stay among the timbers until the last cleanup.
    const keepsakes=(frameOnly||volumeView?[]:b.props).map((item,i)=>{
      const k=ids.get(item.id)!,{direction:d,fall}=plan.rooms[k]
      const band=fallBand(d,item.p[0],item.p[2])
      const noise=random(plan.seed,'spill/'+i)
      const distance=.12+.38*noise(),side=.38*(noise()-.5)
      const x=item.p[0]+distance*d.dx+side*d.dz
      const z=item.p[2]+distance*d.dz-side*d.dx
      const p:P=[x,b.layout.ground(x,z)+.31*item.scale+.028,z]
      const fallen={...item,p,tilt:1.3+.32*noise(),yaw:item.yaw+3*noise()}
      const fail=fall&&band<fall.extent?band+4:Infinity
      return {item,k,fallen,fail,spill:.66+.31*noise(),clear:noise()<.5?.625:.75}
    })
    // A footing only moves on a grade change or when its support fails.
    const pads=b.rocks.map(s=>{
      const k=ids.get(s.id)!,fall=plan.rooms[k].fall
      const [x,y,z]=s.p,band=fall?fallBand(fall,x,z):Infinity
      const fail=fall&&band<fall.extent?band+2:Infinity
      const buried=b.layout.ground(x,z)-Math.max(.05,s.size[1]-.14)
      return {k,y,buried,fail,visible:false,rock:{...s,p:[x,y,z] as P}}
    })
    const visiblePads:Rock[]=[]
    let padsDirty=true
    const fire=technical?undefined:b.interior?.hearth
    const stoveRoom=fire?ids.get(fire.id)!:-1
    ornaments.group.visible=!frameOnly
    return (frame:LifeState)=>{
      const rooms=frame.rooms
      for(const pad of pads){
        const room=rooms[pad.k]
        const visible=room.built>=buildAt.Footings&&frame.removal<1
        if(pad.visible!==visible){pad.visible=visible;padsDirty=true}
        if(!visible)continue
        const p=pad.rock.p
        const base=room.step>=pad.fail||frame.removal>=.5?pad.buried:pad.y
        const y=base+groundOffset(p[0],p[2])
        if(assembling&&!plan.clearSeconds){
          const scale=ease(room.built,buildAt.Footings,buildAt.bracing)
          if(scale<1)pad.rock.size=pad.rock.size.map(v=>v*scale) as P
        }
        if(p[1]!==y){p[1]=y;padsDirty=true}
      }
      if(padsDirty||assembling){
        visiblePads.length=0
        for(const pad of pads)if(pad.visible)visiblePads.push(pad.rock)
        stock.update(visiblePads)
        padsDirty=false
      }
      ornaments.update([],keepsakes.flatMap(({item,k,fallen,fail,spill,clear})=>{
        const room=rooms[k]
        if(room.built<buildAt.Details||frame.removal>=clear)return []
        const tipped=room.step>=fail||room.decay>=spill
        const p=tipped?[...fallen.p] as P:fixtures[k](room,item.p)
        if(tipped)p[1]+=groundOffset(p[0],p[2])
        const prop={...(tipped?fallen:item),p}
        return [{...prop,tone:1-decayDarkening*.57*clamp((room.decay-.23)/.77)}]
      }))
      burning=false
      if(fire){
        const room=rooms[stoveRoom]
        burning=room.built>=buildAt.Details&&room.decay<.59
        if(burning)stoveLight.position.fromArray(fixtures[stoveRoom](room,fire.p))
      }
      const lit=chimneyId&&rooms[ids.get(chimneyId)!]
      chimney.visible=!volumeView&&!!lit&&lit.built>=buildAt.Details&&lit.decay<.47&&!!b.smoke.length
      if(chimney.visible&&lit)chimney.position.fromArray(fixtures[ids.get(lit.id)!](lit,b.smoke[0]))
    }
  }
  function seekAssembly(elapsed:number,cycle:boolean){
    if(!timberStream||!glassStream||!finalAssembly||!activePlan||!age)return
    const {seconds,buildTime,overlay,destruction}=assemblyFrame(elapsed,cycle,finalAssembly.layout.active.length)
    planOverlay=overlay
    agedHouse.visible=destruction
    if(destruction){
      assemblySample=-1
      b=finalAssembly
      timberStream.mesh.visible=glassStream.mesh.visible=false
      age(stateAt(activePlan,destructionTime(activePlan,elapsed)))
      return
    }
    if(seconds===assemblySample&&cycle===previousCycle){draw();return}
    assemblySample=seconds
    previousCycle=cycle
    if(lastLife?.regrowth||lastLife?.removal)plant(true,1,0)
    lastLife=undefined
    paintAssembly(assemblyDesign(design,seconds),buildTime)
  }
  function showAssemblyCut(rooms:number){
    planOverlay=assemblyFrame(assemblySeconds,false).overlay
    paintAssembly(cutDesign(design,rooms),Infinity)
  }
  function showBoom(stage:BoomStage){
    planOverlay={seconds:assemblySeconds,opacity:.45,wallsOnly:stage==='walls'}
    paintAssembly(boomDesign(design,stage),Infinity,stage)
  }
  function filterRepairs(model:Building){
    const keys=repairKeys
    if(keys)model.solid.repairSites=model.solid.repairSites?.filter(s=>keys.has(s.key))
  }
  function morphHouse(current:Design,age?:number,reshape=false){
    planOverlay={seconds:assemblySeconds,opacity:.45*(age===undefined?1:batchInk(age))}
    if(age===undefined){paintAssembly(current,Infinity,undefined,'moving');return}
    if(!timberStream||!glassStream)return
    // A manual edit at fixed age replaces the house, so its rubble must
    // come from this shape alone. Playback keeps the original landing poses.
    if(reshape)timberStream.resetLife()
    // Reuse the prepared foundation and the last collapsed cut.
    if(!b||lastBatchDesign!==current){
      b=generate(current,'moving')
      filterRepairs(b)
      lastBatchDesign=current
    }
    const {plan,frame}=batchLife(current,b.layout,age)
    activePlan=plan
    lastLife=frame
    timberStream.updateLife(b,plan,frame)
    glassStream.updateLife(b,plan,frame)
    lifeDetails(b,plan)(frame)
    draw()
  }
  function paintAssembly(current:Design,buildTime:number,stage?:BoomStage,mode:true|'moving'=true){
    if(!timberStream||!glassStream||!finalAssembly)return
    lastLife=undefined
    b=current===design?finalAssembly:generate(current,mode,false,stage)
    const times=new Map(b.layout.active.map((f,i)=>[f.region.id,localTime(buildTime,i)]))
    timberStream.update(b.solid,times)
    glassStream.update(b.panes,times)
    stock.update(b.rocks)
    const ready=(id:string)=>(times.get(id)??-1)>=stageTime.Details
    ornaments.update([],b.props.filter(p=>ready(p.id)))
    const fire=b.interior?.hearth
    burning=!!fire&&ready(fire.id)
    if(fire&&burning)stoveLight.position.fromArray(fire.p)
    chimney.visible=b.smoke.length>0&&buildTime>=2.3
    if(chimney.visible)chimney.position.fromArray(b.smoke[0])
    draw()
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
    if(volumeView)return
    const planting=common?.reference??design
    const {trees,stones,ferns,species}=planting.lot
    const family=JSON.stringify([planting.seed,trees,ferns,species,mode==='slope',regrowth!==undefined,!!common?.fixedTrees])
    // Direct drags and the five-example study keep the current stock, but
    // still query the new footprints on each preview frame.
    const fresh=!field||mode!==true&&family!==plantKey
    if(fresh){
      field=siteField(lotOrigin!,planting,mode==='slope',regrowth!==undefined,common?.fixedTrees,rig?.study?6.95:undefined)
      plantKey=family
    }
    const {garden,treeMask,plantMask,changed}=field!.sample(b,stones,common?1:clearing,regrowth,removal)
    const forest=field!.forest
    // One full-size grove per cabin, including the final clearance frame.
    const turnover=forest&&(fresh||forestCabin!==cabin)&&forest.advance(cabin,treeMask)
    forestCabin=cabin
    const visible=forest?.visible??treeMask
    if(!yard||fresh){
      yard?.dispose()
      const timber=field!.timber
      const scraps=timber&&boards(timber,looseMaterial)
      if(scraps&&timber)setFinish(scraps.geometry,timber)
      yard=installer.plant(garden,visible,plantMask,scraps)
      yard.fadeYard(!cover)
      yard.trees.visible=showTrees
      yard.group.visible=green
      scene.add(yard.group)
    }else if(changed||turnover)yard.update(garden,visible,plantMask)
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
  let planOverlay:PlanOverlay=false,volumeWires=true,showDefinitions=false,definitions:HTMLCanvasElement|undefined
  function drawDefinitions(){
    const overlay=assembling&&(!volumeWires||(typeof planOverlay==='object'&&planOverlay.opacity===0))?false:planOverlay
    const rooms=showDefinitions||overlay
    if(!rooms||!b||motion){
      if(definitions)definitions.hidden=true
      return
    }
    if(!definitions){
      definitions=document.createElement('canvas')
      definitions.className='definitions'
      definitions.setAttribute('aria-hidden','true')
      canvas.after(definitions)
    }
    if(volumeView&&lastLife&&(lastLife.removal===1||lastLife.rooms.every(room=>room.built<buildAt.Footings))){
      definitions.hidden=true
      return
    }
    definitions.hidden=false
    const css=definitions.style
    css.left=canvas.offsetLeft+'px'
    css.top=canvas.offsetTop+'px'
    css.width=canvas.clientWidth+'px'
    css.height=canvas.clientHeight+'px'
    drawVolumes(definitions,lens,b,'Rooms',house.matrixWorld,lastLife,activePlan?.seed,clay&&!volumeView,volumeView||overlay===true,overlay)
  }
  let inkVisible=false
  function tintFill(){
    // Neutralize daylight at the same luminance. The live coals and
    // point light keep their color, including the bounce from the stove.
    windowLight.color.setHex(skyTint)
    windowLight.groundColor.setHex(groundTint)
    if(clay){
      windowLight.color.setScalar(1)
      windowLight.groundColor.setScalar(.88)
    }else if(!palette.amount.value){
      for(const c of [windowLight.color,windowLight.groundColor]){
        c.setScalar(.2126*c.r+.7152*c.g+.0722*c.b)
      }
    }
  }
  function drawScene(){
    if(clay||cover||lightMode!=='off'){
      indirect??=makeGI(renderer,scene,lens,mobile||phaseView,paperColor,fade,paperWeight,comparison==='ao',!!title)
      indirect.render(clay?'ao':lightMode,cover,clay)
    }else renderer.render(scene,lens)
  }
  // A change of house does not reset or retime the wind in a shared grove.
  const windStrength=()=>assembling&&common?.fixedTrees?common.reference.lot.wind:design.lot.wind
  function render(now:number,force=false) {
    if(rig?.study&&(primary||rig.study.paired))rig.study.sync(solid?.geometry.boundingBox?.max.y??0,rig.study.trees)
    const t=materials.elapsed.value
    materials.breeze.value=(motion?.current().sample.params.wind??windStrength())*(2.65+0.53*Math.sin(t*0.93)+0.27*Math.sin(t*1.76))
    const flame=burning?.93+.065*Math.sin(t*5.1)+.043*Math.sin(t*11.43+Math.cos(t*4))+.036*Math.cos(t*19.2):0
    stoveLight.intensity=flame*2.6*stovePower
    ember.value=flame*Math.sqrt(stovePower)
    if(probe&&!clay&&(motion?.current().glazed??(agedHouse.visible?panes?.visible:glassStream?.mesh.visible)) && (force||lastProbe===-Infinity||showTrees&&now-lastProbe>(phaseView?125:mobile?80:40))){
      probe?.capture(renderer,lens)
      lastProbe=now
    }
    if(volumeView){
      breakdown??=makeBreakdown(background,'lines')
      breakdown.render(scene,renderer.getPixelRatio(),()=>renderer.render(scene,lens))
    }else if(clay||wireframe||planOverlay===true){
      breakdown??=makeBreakdown(background,comparison==='ao'?'paper':'lit')
      breakdown.render(scene,renderer.getPixelRatio()*(planOverlay&&!assembling?1.5:1),drawScene,wireframe||planOverlay===true,clay)
    }else drawScene()
    drawDefinitions()
    if(primary&&b)rig?.drawStudy?.(b,house.matrixWorld)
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
  document.addEventListener('visibilitychange',()=>{last=0},{signal})
  function frame(now:number){
    if(sleeping)return
    raf=requestAnimationFrame(frame)
    const dt=last?Math.max(0,now-last)*.001*simulationSpeed:0
    last=now
    if((!b&&!motion)||document.hidden||!canvas.clientWidth)return
    if(renderer.getPixelRatio()!==devicePixelRatio)resize()
    // Render callbacks can arrive in any order. Move the shared camera
    // once before the first draw at this timestamp, including damping.
    if(!rig||rig.updatedAt!==now){
      if(rig)rig.updatedAt=now
      if(!direct.active())controls.update()
    }
    if(motion){if(dt)motion.tick(dt)}
    else if(playing&&dt&&!volumeView){
      materials.elapsed.value+=1.6*dt*windStrength()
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
  if(primary)(rig?.primary.parentElement??canvas).addEventListener('dblclick',()=>format==='hero'?recenter():fit(),{signal})
  signal.addEventListener('abort',()=>{
    suspend(true)
    observer.disconnect()
    motion?.stop()
    if(primary)controls.dispose()
    indirect?.dispose()
    definitions?.remove()
    title?.dispose()
    breakdown?.dispose()
    looseMaterial.dispose()
    remove()
    disposeSmoke?.();stock.dispose();ornaments.dispose()
    yard?.dispose();probe?.dispose();installer.dispose()
    timberStream?.mesh.geometry.dispose()
    glassStream?.mesh.geometry.dispose()
    solidMaterial.dispose();siteMaterial.dispose();paneMaterial.dispose()
    plane.dispose();floor.material.dispose();grade.material.dispose()
    sun.shadow.dispose();assets.dispose()
    for(const g of kit.values())g.dispose()
    for(const m of models)m.geometry.dispose()
    materials.dispose();renderer.dispose()
  },{once:true})
  resize()
  raf=requestAnimationFrame(frame)
  return {
    rebuild,seekAssembly,showAssemblyCut,showBoom,morphHouse,warmBatch,fit,recenter,suspend,backend,emphasize,reveal,animate,edit:direct.edit,
    inspect(next?:typeof inspection){
      inspection=next
      direct.inspect(next?.pick,next?.selected)
    },
    seekAge(plan:Plan,time:number,overlay:PlanOverlay=false){
      if(!age||motion||plan!==activePlan)return false
      planOverlay=overlay
      // Only the terrain follows fractional time within a cabin.
      terrainTime=cabin+(phaseView?0:time/plan.duration)
      const state=stateAt(plan,time)
      if(phaseView)state.regrowth=0
      age(state)
      return true
    },
    thumbnail(callback:(el:HTMLCanvasElement)=>void){thumb=callback;draw()},
    play(v:boolean){playing=v;draw()},
    get simulationSpeed(){return simulationSpeed},
    backdrop(settings:Paper,print=false,wire=false,studio=false,volumes=false){
      volumeWires=volumes
      showDefinitions=!assembling&&studio&&volumes
      wireframe=wire
      clay=studio
      tintFill()
      const wasBook=bookView()
      if(cover!==print){
        cover=print
        yard?.fadeYard(!cover)
        palette.foliageExposure.value=cover?coverFoliage:1
      }
      glassTransmission.value=print?.72:.36
      woodLift.value=print?1.75:0
      simulationSpeed=settings.simulationSpeed
      stovePower=settings.stove?settings.stoveStrength/100:0
      stoveLight.distance=settings.stoveRadius
      const {terrain,speed,intensity}=settings
      if(terrainSettings.terrain!==terrain||terrainSettings.speed!==speed||terrainSettings.intensity!==intensity){
        terrainSettings={terrain,speed,intensity}
        if(lastLife&&!motion)age?.(lastLife)
      }
      ramp.value.set(settings.bottomY,1/Math.max(.001,settings.topY-settings.bottomY),
        settings.fade?settings.bottomOpacity/100:0,settings.fade?settings.topOpacity/100:0)
      background.set(settings.background)
      updateTitle()
      if(wasBook!==bookView()&&b)fit()
      sun.intensity=2*Math.PI*settings.sun/100
      windowLight.intensity=Math.PI*settings.fill/100
      const daylight=Math.min(1,(settings.sun+settings.fill)/75)
      materials.treeFillLight.value=.15*daylight
      palette.groundFill.value=.22*daylight
      // The ground catcher already reads this same shadow mask as the house.
      // Leave its material fully opaque so the slider is applied only once.
      sun.shadow.intensity=settings.shadows/100
      lastProbe=-Infinity
      draw()
    },
    color(enabled:boolean){
      palette.amount.value=enabled?1:0
      tintFill()
      lastProbe=-Infinity
      draw()
    },
    lightingMode(v:LightingMode){lightMode=v;draw()},
    lettering(visible:boolean){
      textVisible=visible
      if(!title)return
      updateTitle()
      draw()
    },
    coverFormat(next:string){
      const wasBook=bookView()
      format=next
      if(wasBook!==bookView()&&b)fit()
      else resize()
    },
    foliageExposure(value:number){
      coverFoliage=value
      if(!cover)return
      palette.foliageExposure.value=value
      lastProbe=-Infinity
      draw()
    },
    trees(visible:boolean){
      const reframe=visible!==showTrees&&common?.fixedFrame&&!userView
      showTrees=visible
      if(reframe)fit()
      if(primary&&rig?.study)rig.study.trees=visible
      if(yard)yard.trees.visible=visible
      probe?.trees(visible)
      lastProbe=-Infinity
      draw()
    },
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
      if(title)title.mesh.visible=cover&&textVisible&&!transparent
      if(transparent){scene.background=null;renderer.setClearColor(0x000000,0)}
      render(performance.now(),true)
      render(performance.now())
      const output=document.createElement('canvas')
      output.width=canvas.width;output.height=canvas.height
      output.getContext('2d')!.drawImage(canvas,0,0)
      scene.background=clearPanel?null:background
      if(title)title.mesh.visible=cover&&textVisible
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
