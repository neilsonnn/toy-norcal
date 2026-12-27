import { library } from './model/library'
import { lifePlan, timing } from './model/lifetime'
import { sharedSite } from './model/sharedSite'
import type { Engine } from './view/engine'

const canvas=document.querySelector('canvas')!
const status=document.querySelector('p')!
const strip=document.querySelector('nav')!
const caption=document.querySelector('#caption')!
const number=(index:number)=>String(index+1).padStart(2,'0')
const query=new URLSearchParams(location.search)
const initial=Number(query.get('design'))-1
let current=library[initial]?initial:0
const controller=new AbortController()
const site=sharedSite(library)
const reel=library.map(doc=>{
  const placed=site.placements.get(doc)!
  return {placed,plan:lifePlan(placed,timing.buildSeconds,timing.clearSeconds,'mixed')}
})

let engine:Engine|undefined
let elapsed=0,last=0,frame=0
const thumbs=library.map((doc,index)=>{
  const button=document.createElement('button')
  button.type='button'
  button.setAttribute('aria-label',number(index)+' '+doc.name)
  const image=new Image()
  image.alt=''
  image.draggable=false
  image.src=import.meta.env.BASE_URL+'plates/'+number(index)+'.webp'
  button.append(image)
  button.onclick=()=>show(index,true)
  strip.append(button)
  return button
})

// Let someone browse the strip without the film pulling it back mid-gesture.
let browsingUntil=0
function browse(){browsingUntil=performance.now()+4000}
for(const event of ['pointerdown','wheel','touchmove'])strip.addEventListener(event,browse,{passive:true})
function show(index:number,selected=false){
  thumbs[current].removeAttribute('aria-current')
  current=index
  const button=thumbs[index]
  button.setAttribute('aria-current','true')
  caption.textContent=number(index)+' / '+library.length+'   '+library[index].name
  if(selected||performance.now()>=browsingUntil){
    const left=button.offsetLeft-(strip.clientWidth-button.offsetWidth)/2
    strip.scrollTo({left,behavior:!index||!engine?'instant':'smooth'})
  }
  if(!engine)return
  const {placed,plan}=reel[index]
  engine.rebuild(placed,false,false,site.reference,plan,site)
  elapsed=0
  last=0
}

function tick(now:number){
  if(!document.hidden){
    const {plan}=reel[current]
    // Keep both exposed framing steps visible even on a slow frame.
    const frameLimit=elapsed>=plan.clearAt ? plan.clearSeconds/8 : .1
    if(last)elapsed+=Math.min((now-last)/1000,frameLimit)
    last=now
    if(elapsed>=plan.duration)show((current+1)%reel.length)
    else engine!.seekAge(plan,elapsed)
  }else last=0
  frame=requestAnimationFrame(tick)
}

async function start(){
  show(current)
  const {studio}=await import('./view/engine')
  engine=await studio(canvas,controller.signal)
  engine.spin(.5)
  if(query.get('gi')==='1')engine.lightingMode('gi')
  else if(query.get('ao')==='0')engine.lightingMode('off')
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
  strip.replaceChildren()
})
