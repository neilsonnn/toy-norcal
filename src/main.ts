import { paperControls } from './view/paper'
import { filmOrder, library } from './model/library'
import { lifePlan, timing } from './model/lifetime'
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
const initial=Number(query.get('design'))-1
let current=Math.max(0,filmOrder.indexOf(initial))
const controller=new AbortController()
const program=filmOrder.map(id=>library[id])
const site=sharedSite(program)
const reel=program.map(doc=>{
  const placed=site.placements.get(doc)!
  return {placed,plan:lifePlan(placed,timing.buildSeconds,timing.clearSeconds,'mixed')}
})

let orbiting=false
let monochrome=query.get('bw')==='1'
let lighting:LightingMode=query.get('gi')==='1'?'gi':query.get('ao')==='0'?'off':'ao'
let held=query.get('hold')==='1'
let engine:Engine|undefined
let elapsed=0,last=0,frame=0

function show(index:number){
  current=index
  caption.textContent=program[index].name
  if(!engine)return
  const {placed,plan}=reel[index]
  engine.rebuild(placed,false,false,site.reference,plan,site)
  if(held)stand()
  else elapsed=0
  last=0
}

function stand(){
  const {plan}=reel[current]
  elapsed=plan.buildSeconds+.05
  engine?.seekAge(plan,elapsed)
  last=0
}

function updateHold(){
  hold.textContent=held?'Play film':'Hold house'
}
function updatePalette(){
  palette.setAttribute('aria-pressed',String(monochrome))
  palette.title=monochrome?'Switch to color':'Switch to black and white'
  engine?.color(!monochrome)
}
function updateLight(){
  for(const button of lights)button.setAttribute('aria-pressed',String(lighting===button.dataset.light))
  engine?.lightingMode(lighting)
}
function step(delta:number){
  show((current+delta+reel.length)%reel.length)
}

function updateOrbit(){
  orbit.setAttribute('aria-pressed',String(orbiting))
  orbit.title=orbiting?'Stop camera orbit':'Start camera orbit'
  engine?.spin(orbiting ? .5 : 0)
}

const {signal}=controller
const updateTheme=paperControls(query,signal,settings=>engine?.backdrop(settings))
prev.addEventListener('click',()=>step(-1),{signal})
next.addEventListener('click',()=>step(1),{signal})
window.addEventListener('keydown',e=>{
  if(e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||e.target instanceof HTMLInputElement)return
  if(e.key!=='ArrowLeft'&&e.key!=='ArrowRight')return
  e.preventDefault()
  step(e.key==='ArrowLeft'?-1:1)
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
  if(held)stand()
},{signal})

function tick(now:number){
  const speed=engine!.simulationSpeed
  if(!document.hidden&&!held&&speed>0){
    const {plan}=reel[current]
    // Limit slow frames before applying the selected playback rate.
    const frameLimit=elapsed>=plan.clearAt ? plan.clearSeconds/8 : .1
    if(last)elapsed+=Math.min((now-last)/1000,frameLimit)*speed
    last=now
    if(elapsed>=plan.duration)step(1)
    else engine!.seekAge(plan,elapsed)
  }else last=0
  frame=requestAnimationFrame(tick)
}

async function start(){
  canvas.title='Drag to orbit, pinch to zoom'
  updatePalette()
  updateLight()
  updateHold()
  show(current)
  const {studio}=await import('./view/engine')
  engine=await studio(canvas,controller.signal)
  updateOrbit()
  updateTheme()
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
