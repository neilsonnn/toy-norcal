import cover from './view/cover.json'
import { generate } from './model/generate'
import { paperControls, papers } from './view/paper'
import { filmOrder, library } from './model/library'
import { lifePlan, timing, restored, housePhases } from './model/lifetime'
import { sharedSite } from './model/sharedSite'
import type { Engine } from './view/engine'
import type { LightingMode } from './view/gi'

const canvas=document.querySelector('canvas')!
const status=document.querySelector('p')!
const prev=document.querySelector<HTMLButtonElement>('#prev')!
const next=document.querySelector<HTMLButtonElement>('#next')!
const orbit=document.querySelector<HTMLButtonElement>('#orbit')!
const caption=document.querySelector('#caption')!
const palette=document.querySelector<HTMLButtonElement>('#palette')!
const lights=document.querySelectorAll<HTMLButtonElement>('#paper [data-light]')
const hold=document.querySelector<HTMLButtonElement>('#hold')!
const query=new URLSearchParams(location.search)
const layout=query.get('layout')??'book'
const phases=layout==='phases'||(layout==='grid'&&query.get('phases')==='1')
const phaseColumn=[
  {index:1,name:'Window framing'},
  {index:2,name:'Lived in'},
  {index:5,name:'Buckling walls'},
]
if(!query.has('paper')&&!query.has('dark'))query.set('paper',phases?'gray':'cover')
const film=query.get('layout')==='film'
const grid=layout==='grid'&&!phases
const sameHouse=grid||phases
if(phases)document.body.classList.add('phases')
const views=['cover','normal','ao','volumes'] as const
const rows=phases?phaseColumn.length:grid?views.length:query.get('rows')==='3'?3:1
const stride=sameHouse?1:rows
if(grid){
  query.set('paper','cover')
  query.delete('view')
  document.body.classList.add('comparison')
  document.body.style.setProperty('--grid-gray',papers.gray.background)
}
const canvases=Array.from({length:rows},(_,row)=>{
  const view=row?canvas.cloneNode(false) as HTMLCanvasElement:canvas
  if(rows>1)view.setAttribute('aria-label',`NorCal house ${row+1}`)
  if(phases)view.setAttribute('aria-label',phaseColumn[row].name)
  if(grid){
    view.dataset.view=views[row]
    view.setAttribute('aria-label',views[row]+' view')
  }
  if(row)status.before(view)
  return view
})
if(rows>1&&!sameHouse)document.body.classList.add('stacked')
const initial=Number(query.get('design'))-1
let current=Math.max(0,filmOrder.indexOf(initial))
const controller=new AbortController()
const program=filmOrder.map(id=>library[id])
const site=sharedSite(program)
// Share the framing and house placements, but vary the forest in each row.
const sites=canvases.map((_,row)=>row&&!sameHouse
  ? {...site,reference:{...site.reference,seed:site.reference.seed+row}}
  : site)
const reel=program.map(doc=>{
  const placed=site.placements.get(doc)!
  const plan=lifePlan(placed,timing.buildSeconds,timing.clearSeconds,phases?'partial':'mixed',phases)
  const stops=phases?housePhases(plan):undefined
  return {placed,plan,times:stops&&phaseColumn.map(({index})=>stops[index])}
})

const useCover=query.get('paper')==='cover'
let orbiting=useCover?cover.orbit:false
let monochrome=(useCover||phases)&&!query.has('bw')?cover.monochrome:query.get('bw')!=='0'
let lighting:LightingMode=query.get('gi')==='1'?'gi':query.get('ao')==='0'?'off':'ao'
let held=query.has('hold')?query.get('hold')!=='0':!film
let engines:Engine[]=[]
const sceneAt=(row:number)=>reel[(current+(sameHouse?0:row))%reel.length]
function seek(){
  engines.forEach((engine,row)=>{
    const {plan,times}=sceneAt(row)
    engine.seekAge(plan,times?.[row]??elapsed)
  })
}
let elapsed=0,last=0,frame=0

function show(index:number,build=false){
  current=index
  caption.textContent=program[index].name
  phasesLink.href='?layout=grid&phases=1&design='+(filmOrder[index]+1)
  gridLink.href='?layout='+(grid?'square':'grid')+'&design='+(filmOrder[index]+1)
  if(!engines.length)return
  // Generate each house once. Each renderer owns its own mutable draw buffers.
  const model=sameHouse?generate(restored(reel[index].placed),true,!!reel[index].plan.clearSeconds):undefined
  engines.forEach((engine,row)=>{
    const {placed,plan}=sceneAt(row)
    engine.rebuild(placed,false,false,sites[row].reference,plan,sites[row],model)
  })
  if((held||phases)&&!build)stand()
  else elapsed=0
  last=0
}

function stand(){
  const {plan}=reel[current]
  elapsed=plan.buildSeconds+.05
  seek()
  last=0
}

function updateHold(){
  hold.textContent=phases?(held?'Play sequence':'Hold house'):(held?'Play film':'Hold house')
}
function updatePalette(){
  palette.setAttribute('aria-pressed',String(monochrome))
  palette.title=monochrome?'Switch to color':'Switch to black and white'
  engines.forEach(engine=>engine.color(!monochrome))
}
function updateLight(){
  for(const button of lights)button.setAttribute('aria-pressed',String(lighting===button.dataset.light))
  engines.forEach(engine=>engine.lightingMode(lighting))
}
const wrap=(index:number)=>(index+reel.length)%reel.length
let target:number|undefined
let rebuilding=false
function step(delta:number){
  const index=wrap((target??current)+delta*stride)
  if(!engines.length||sameHouse){
    show(index)
    if(engines.length&&grid&&!held)stand()
    return
  }
  // Repeated taps update the destination without restarting the teardown.
  if(target===undefined)last=0
  target=index
  rebuilding=false
}

function navigate(dt:number){
  const {plan}=reel[current]
  if(target!==undefined){
    // Unwind a partial build. For a standing house compress just the years
    // before teardown, then play each of the normal removal beats.
    const partial=elapsed<plan.buildSeconds
    if(partial)elapsed=Math.max(0,elapsed-dt*2)
    else if(elapsed<plan.clearAt)elapsed=Math.min(plan.clearAt,elapsed+dt*5)
    else elapsed=Math.min(plan.duration,elapsed+dt)
    if(elapsed===0||elapsed===plan.duration){
      const index=target
      target=undefined
      rebuilding=true
      show(index,true)
    }
  }else{
    const complete=plan.buildSeconds+.05
    elapsed=Math.min(complete,elapsed+dt)
    if(elapsed===complete)rebuilding=false
  }
  seek()
}

function updateOrbit(){
  orbit.setAttribute('aria-pressed',String(orbiting))
  engines.forEach(engine=>engine.spin(orbiting ? .5 : 0))
}

const {signal}=controller
const phasesLink=document.querySelector<HTMLAnchorElement>('#phasesLink')!
phasesLink.hidden=phases
const gridLink=document.querySelector<HTMLAnchorElement>('#gridLink')!
gridLink.textContent=grid?'Single cover ↗':'Four views ↗'
const switchLayout=document.querySelector<HTMLAnchorElement>('#switchLayout')!
switchLayout.href=film?'?layout=book':'?layout=film'
switchLayout.textContent=film?'Book cover ↗':'Autoplay film ↗'
document.querySelector('#resetCamera')!.addEventListener('click',()=>{
  orbiting=false
  updateOrbit()
  engines.forEach(engine=>engine.fit())
},{signal})
const formatButtons=document.querySelectorAll<HTMLButtonElement>('#coverFormat [data-format]')
let format=rows===1&&(layout==='book'||layout==='square')?layout:'wide'
function updateFormat(){
  document.documentElement.classList.toggle('book',format!=='wide')
  document.documentElement.classList.toggle('square',format==='square')
  for(const button of formatButtons)button.setAttribute('aria-pressed',String(button.dataset.format===format))
  engines.forEach(engine=>engine.coverFormat(grid?'square':format))
}
for(const button of formatButtons)button.addEventListener('click',()=>{
  format=button.dataset.format!
  updateFormat()
},{signal})
updateFormat()
const treeButton=document.querySelector<HTMLButtonElement>('#trees')!
let trees=query.get('trees')!=='0'
function updateTrees(){
  treeButton.setAttribute('aria-pressed',String(trees))
  treeButton.querySelector('span')!.textContent=trees?'On':'Off'
  engines.forEach(engine=>engine.trees(trees))
}
treeButton.addEventListener('click',()=>{trees=!trees;updateTrees()},{signal})
updateTrees()
const updateTheme=paperControls(query,signal,(settings,print,wire,clay,definitions,seams)=>{
  engines.forEach((engine,i)=>{
    if(!grid)return engine.backdrop(settings,print,wire,clay,definitions,seams)
    switch(views[i]){
      case 'cover':return engine.backdrop(settings,true)
      case 'ao':{
        const background=getComputedStyle(document.body).backgroundColor
        return engine.backdrop({...settings,background,fill:69,shadows:62,fade:false,stove:false},false,true,true)
      }
      case 'volumes':return engine.backdrop({...settings,background:papers.gray.background,fade:false,stove:false},false,false,true,true)
      case 'normal':return engine.backdrop({...settings,...papers.gray})
    }
  })
},()=>{
  monochrome=cover.monochrome
  lighting=cover.lighting as LightingMode
  orbiting=cover.orbit
  updatePalette()
  updateLight()
  updateOrbit()
})
prev.addEventListener('click',()=>step(-1),{signal})
next.addEventListener('click',()=>step(1),{signal})
document.addEventListener('visibilitychange',()=>{last=0},{signal})
window.addEventListener('keydown',e=>{
  if(e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||e.target instanceof HTMLInputElement)return
  if(e.key!=='ArrowLeft'&&e.key!=='ArrowRight')return
  e.preventDefault()
  if(!e.repeat)step(e.key==='ArrowLeft'?-1:1)
},{signal})
orbit.addEventListener('click',()=>{
  orbiting=!orbiting
  updateOrbit()
},{signal})
palette.addEventListener('click',()=>{
  monochrome=!monochrome
  updatePalette()
},{signal})
for(const button of lights)button.addEventListener('click',()=>{
  lighting=button.dataset.light as LightingMode
  updateLight()
},{signal})
hold.addEventListener('click',()=>{
  held=!held
  updateHold()
  if(held&&target===undefined&&!rebuilding)stand()
},{signal})

function tick(now:number){
  const speed=engines[0].simulationSpeed
  if(!document.hidden&&(target!==undefined||rebuilding)){
    const dt=last?Math.min(.05,(now-last)*.001*(speed||1.5)):0
    navigate(dt)
    last=now
  }else if(!document.hidden&&!held&&speed>0){
    const {plan}=reel[current]
    if(last)elapsed+=(now-last)*.001*speed
    last=now
    if(elapsed>=plan.duration){
      // Preserve fractional frames at the cut, even on slow devices.
      const advance=Math.floor(elapsed/plan.duration)
      const remainder=elapsed%plan.duration
      show(wrap(current+advance*stride))
      elapsed=remainder
      last=now
    }
    if(!phases)seek()
  }else last=0
  frame=requestAnimationFrame(tick)
}

async function start(){
  updatePalette()
  updateLight()
  updateHold()
  show(current)
  const {studio,gridCamera}=await import('./view/engine')
  if(grid){
    const {gridLettering}=await import('./view/masthead')
    document.body.style.setProperty('--grid-type',gridLettering())
  }
  const rig=sameHouse?gridCamera(canvases[0]):undefined
  engines=await Promise.all(canvases.map((view,i)=>studio(view,signal,undefined,undefined,rows>1,phases?'phase':grid?views[i]:undefined,rig)))
  updateOrbit()
  updateTheme()
  updateFormat()
  updateTrees()
  updatePalette()
  updateLight()
  show(current)
  status.hidden=true
  frame=requestAnimationFrame(tick)
}
start().catch(error=>{
  if(!controller.signal.aborted){
    console.error(error)
    status.textContent='Could not load the film. Reload to try again.'
  }
})
if(import.meta.hot)import.meta.hot.dispose(()=>{
  cancelAnimationFrame(frame)
  controller.abort()
})
