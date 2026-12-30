import cover from './view/cover.json'
import { columnFrame, columnGrove, columnSeconds, cleanCabins } from './model/column'
import { clearing } from './model/clearing'
import { generate } from './model/generate'
import { resolve } from './model/layout'
import { paperControls, papers } from './view/paper'
import { hash } from './model/math'
import { coverOrder, filmOrder, library } from './model/library'
import { lifePlan, timing, restored, housePhases } from './model/lifetime'
import { sharedSite } from './model/sharedSite'
import type { Engine } from './view/engine'
import type { LightingMode } from './view/gi'

const canvas=document.querySelector('canvas')!
const status=document.querySelector('p')!
const prev=document.querySelector<HTMLButtonElement>('#prev')!
const next=document.querySelector<HTMLButtonElement>('#next')!
const sceneViews=document.querySelector<HTMLElement>('#sceneViews')!
const caption=document.querySelector('#caption')!
const palette=document.querySelector<HTMLButtonElement>('#palette')!
const lights=document.querySelectorAll<HTMLButtonElement>('#paper [data-light]')
const hold=document.querySelector<HTMLButtonElement>('#hold')!
const query=new URLSearchParams(location.search)
const layout=query.get('layout')??'book'
const hero=layout==='hero'
// The public book shares the film's artwork but keeps manual house navigation.
const book=layout==='book'&&query.get('rows')!=='3'
const coverScenes=book||hero
if(book)document.body.classList.add('cover-index')
if(hero){
  document.title='Handmade Utopia — Cover framing'
  document.body.classList.add('hero')
  document.querySelector('#settings')!.before(caption)
  query.set('paper','cover')
}
const column=layout==='column'
const study=layout==='study'
const paired=study&&query.get('panels')==='2'
const variant=column?query.get('variant'):null
const columnVariant=variant==='outline'?'clean':variant==='clean'||variant==='sparse'||variant==='zenith'?variant:'overlay'
const cabins=columnVariant==='clean'||columnVariant==='zenith'
if(column||(study&&query.get('crop')==='1'))document.body.classList.add('column')
if(study)document.body.classList.add('study')
const phases=layout==='phases'||(layout==='grid'&&query.get('phases')==='1')
const phaseColumn=[
  {index:1,name:'Window framing'},
  {index:2,name:'Lived in'},
  {index:5,name:'Buckling walls'},
]
if(!query.has('paper')&&!query.has('dark'))query.set('paper',column||study?'dark':phases?'gray':'cover')
const film=query.get('layout')==='film'
const grid=layout==='grid'&&!phases
const stills=study||hero
const comparison=grid||study
const sameHouse=comparison||phases
if(phases)document.body.classList.add('phases')
const views=study?['normal','ao','volumes'] as const:['cover','normal','ao','volumes'] as const
const rows=phases?phaseColumn.length:comparison?views.length:column||query.get('rows')==='3'?3:1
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
  if(comparison){
    view.dataset.view=views[row]
    view.setAttribute('aria-label',views[row]+' view')
  }
  if(row)status.before(view)
  return view
})
if(rows>1&&(!sameHouse||study))document.body.classList.add('stacked')
const initial=Number(query.get('design'))-1
// The full Study film restored these two designs at the end of the cover cut.
const encore=[51,56].map(n=>n-1)
const order=paired?[...coverOrder.filter(id=>!encore.includes(id)),...encore]:
  coverScenes||study?coverOrder:cabins?filmOrder.slice(0,cleanCabins):filmOrder
let current=Math.max(0,order.indexOf(initial))
const controller=new AbortController()
const program=order.map(id=>library[id])
// Keep the same framing when cutting a shorter sequence.
const site=sharedSite(filmOrder.map(id=>library[id]))
// Share the framing and house placements, but vary the forest in each row.
const sites=canvases.map((_,row)=>{
  if(sameHouse||(!row&&!column))return site
  const reference={...site.reference,seed:site.reference.seed+row}
  return {...site,reference,fixedTrees:column?columnGrove(row,reference.seed,columnVariant):undefined}
})
const reel=program.map(doc=>{
  const placed=site.placements.get(doc)!
  const plan=lifePlan(placed,timing.buildSeconds,timing.clearSeconds,phases?'partial':'mixed',phases||columnVariant==='zenith')
  const stops=phases?housePhases(plan):undefined
  // Use the original planting seed, species and tree count in the centered lot.
  // Revisiting a cover gives the same grove, independent of playback order.
  const coverSite=coverScenes?{
    ...site,
    // Only the ground dressing changes. Keep the tree plan and camera independent.
    reference:{...site.reference,seed:hash(doc.seed,'cover ground/'+doc.name)},
    fixedTrees:clearing(doc,resolve(placed)).trees,
  }:undefined
  return {placed,plan,coverSite,times:stops&&phaseColumn.map(({index})=>stops[index])}
})

const useCover=query.get('paper')==='cover'
let monochrome=study?false:(useCover||phases)&&!query.has('bw')?cover.monochrome:query.get('bw')!=='0'
let lighting:LightingMode=query.get('gi')==='1'?'gi':query.get('ao')==='0'?'off':'ao'
let held=query.has('hold')?query.get('hold')!=='0':!film&&!column&&!stills
let engines:Engine[]=[]
const sceneAt=(row:number)=>reel[(current+(sameHouse?0:row))%reel.length]
function seek(){
  engines.forEach((engine,row)=>{
    const {plan,times}=sceneAt(row)
    if(column&&!held){
      const {time,overlay}=columnFrame(plan,elapsed,columnVariant)
      engine.seekAge(plan,time,overlay)
    }else engine.seekAge(plan,stills?plan.buildSeconds+.05:times?.[row]??elapsed)
  })
}
let elapsed=0,last=0,frame=0

function show(index:number,build=false){
  current=index
  if(hero){
    const url=new URL(location.href)
    const design=String(order[index]+1)
    caption.textContent='#'+design
    url.searchParams.set('design',design)
    history.replaceState(history.state,'',url)
  }else caption.textContent=program[index].name
  if(!engines.length)return
  // Generate each house once. Each renderer owns its own mutable draw buffers.
  const model=sameHouse?generate(restored(reel[index].placed),true,!!reel[index].plan.clearSeconds):undefined
  engines.forEach((engine,row)=>{
    const {placed,plan,coverSite}=sceneAt(row)
    const lot=coverSite??sites[row]
    engine.rebuild(placed,false,false,lot.reference,plan,lot,model)
  })
  if((held||phases||stills)&&!build)stand()
  else {elapsed=0;if(column)seek()}
  last=0
}

function stand(){
  const {plan}=reel[current]
  elapsed=stills?0:plan.buildSeconds+.05
  seek()
  last=0
}

function updateHold(){
  hold.textContent=phases||hero?(held?'Play sequence':'Hold house'):(held?'Play film':'Hold house')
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
const cycleLength=column?Math.ceil(reel.length/rows)*rows:reel.length
const wrap=(index:number)=>((index%cycleLength+cycleLength)%cycleLength)%reel.length
let target:number|undefined
let rebuilding=false
function step(delta:number){
  const index=wrap((target??current)+delta*stride)
  if(!engines.length||sameHouse||column||hero){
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

const {signal}=controller
function sceneKey(params:URLSearchParams){
  const mode=params.get('layout')??'book'
  if(mode==='study'&&params.get('panels')==='2')return 'study-pair'
  if(mode==='grid'&&params.get('phases')==='1')return 'phases'
  if(mode==='column'){
    const variant=params.get('variant')
    return variant==='outline'?'clean':variant??'overlay'
  }
  if(params.get('rows')==='3')return 'rows'
  return params.get('view')??mode
}
const activeScene=sceneKey(query)
for(const link of sceneViews.querySelectorAll('a')){
  if(sceneKey(new URLSearchParams(link.search))===activeScene)link.setAttribute('aria-current','page')
}
// Carry the current house into other studies. Films always start in their original order.
sceneViews.addEventListener('beforetoggle',event=>{
  if(event.newState!=='open')return
  for(const link of sceneViews.querySelectorAll<HTMLAnchorElement>('a[data-house]')){
    const params=new URLSearchParams(link.search)
    params.set('design',String(order[current]+1))
    link.search=params.toString()
  }
},{signal})
const recenter=document.querySelector<HTMLButtonElement>('#recenter')!
recenter.hidden=!coverScenes&&!study
recenter.addEventListener('click',()=>engines[0]?.recenter(),{signal})
document.querySelector('#resetCamera')!.addEventListener('click',()=>{
  engines.forEach(engine=>engine.fit())
},{signal})
const formatButtons=document.querySelectorAll<HTMLButtonElement>('#coverFormat [data-format]')
let format=coverScenes?'book':rows===1&&layout==='square'?'square':'wide'
function updateFormat(){
  document.documentElement.classList.toggle('book',format!=='wide')
  document.documentElement.classList.toggle('square',format==='square')
  for(const button of formatButtons)button.setAttribute('aria-pressed',String(button.dataset.format===format))
  const artwork=coverScenes&&format==='book'?'hero':format
  engines.forEach(engine=>engine.coverFormat(grid?'square':artwork))
}
for(const button of formatButtons)button.addEventListener('click',()=>{
  format=button.dataset.format!
  updateFormat()
},{signal})
updateFormat()
const textButton=document.querySelector<HTMLButtonElement>('#showText')!
let showText=query.has('text')?query.get('text')!=='0':!comparison
let gridLettering:(()=>string)|undefined
let gridType:string|undefined
function updateText(){
  textButton.setAttribute('aria-pressed',String(showText))
  textButton.querySelector('span')!.textContent=showText?'On':'Off'
  if(gridLettering){
    if(showText)gridType??=gridLettering()
    document.body.style.setProperty('--grid-type',showText&&gridType?gridType:'none')
  }
  engines.forEach(engine=>engine.lettering(showText))
}
textButton.addEventListener('click',()=>{showText=!showText;updateText()},{signal})
updateText()
const treeButton=document.querySelector<HTMLButtonElement>('#trees')!
const aoTreeButton=document.querySelector<HTMLButtonElement>('#aoTrees')!
let trees=query.has('trees')?query.get('trees')!=='0':!study,aoTrees=query.get('aoTrees')==='1'
function updateTrees(){
  document.body.classList.toggle('tight-rows',cabins)
  for(const [button,on] of [[treeButton,trees],[aoTreeButton,aoTrees]] as const){
    button.setAttribute('aria-pressed',String(on))
    button.querySelector('span')!.textContent=on?'On':'Off'
  }
  engines.forEach((engine,i)=>engine.trees(study?i===0&&trees:grid&&views[i]==='ao'?aoTrees:trees))
}
treeButton.addEventListener('click',()=>{trees=!trees;updateTrees()},{signal})
aoTreeButton.addEventListener('click',()=>{aoTrees=!aoTrees;updateTrees()},{signal})
updateTrees()
const updateTheme=paperControls(query,signal,(settings,print,wire,clay,definitions,seams)=>{
  engines.forEach((engine,i)=>{
    if(!comparison)return engine.backdrop(settings,print,wire,clay,definitions,seams)
    switch(views[i]){
      case 'cover':return engine.backdrop(settings,true)
      case 'ao':{
        const background=study?settings.background:getComputedStyle(document.body).backgroundColor
        return engine.backdrop({...settings,background,fill:study?settings.fill:69,shadows:62,fade:false,stove:false},false,true,true)
      }
      case 'volumes':return engine.backdrop({...settings,background:papers.gray.background,fade:false,stove:false},false,false,true,true)
      case 'normal':return study?engine.backdrop(settings,print,wire,clay,definitions,seams):engine.backdrop({...settings,...papers.gray})
    }
  })
},()=>{
  monochrome=cover.monochrome
  lighting=cover.lighting as LightingMode
  updatePalette()
  updateLight()
})
prev.addEventListener('click',()=>step(-1),{signal})
next.addEventListener('click',()=>step(1),{signal})
document.addEventListener('visibilitychange',()=>{last=0},{signal})
window.addEventListener('keydown',e=>{
  if(e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||e.target instanceof HTMLInputElement||sceneViews.matches(':popover-open'))return
  if((coverScenes||study)&&e.code==='KeyR'){
    if(!e.repeat)recenter.click()
    return
  }
  if(coverScenes&&e.code==='Space'&&!(e.target instanceof HTMLButtonElement)){
    e.preventDefault()
    if(!e.repeat)hold.click()
    return
  }
  if(e.key!=='ArrowLeft'&&e.key!=='ArrowRight')return
  e.preventDefault()
  if(!e.repeat)step(e.key==='ArrowLeft'?-1:1)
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
  if(hero){
    last=0
    const url=new URL(location.href)
    url.searchParams.set('hold',held?'1':'0')
    history.replaceState(history.state,'',url)
    return
  }
  if(held&&target===undefined&&!rebuilding)stand()
  else if(column){elapsed=0;last=0;seek()}
},{signal})

function tick(now:number){
  const speed=engines[0].simulationSpeed
  if(!document.hidden&&(target!==undefined||rebuilding)){
    const dt=last?Math.min(.05,(now-last)*.001*(speed||1.5)):0
    navigate(dt)
    last=now
  }else if(!document.hidden&&!held&&speed>0){
    const {plan}=reel[current]
    // Timed edits were authored at 1.5×. Scale each delta so changing speed
    // mid-build keeps the current pose and the original pace at the default.
    const duration=hero?1.5:study?1:column?columnSeconds[columnVariant]:plan.duration
    const rate=column||stills?speed/1.5:speed
    if(last)elapsed+=(now-last)*.001*rate
    last=now
    if(elapsed>=duration){
      // Preserve fractional frames at the cut, even on slow devices.
      const advance=Math.floor(elapsed/duration)
      const remainder=elapsed%duration
      show(wrap(current+advance*stride))
      elapsed=remainder
      last=now
    }
    if(!phases&&!stills)seek()
  }else last=0
  frame=requestAnimationFrame(tick)
}

async function start(){
  updatePalette()
  updateLight()
  updateHold()
  show(current)
  const {studio,gridCamera}=await import('./view/engine')
  if(grid)gridLettering=(await import('./view/masthead')).gridLettering
  // The plan is a transparent layer, either on the AO house or in its own row.
  const panel=study?canvases[2]:undefined
  const rig=sameHouse||column||coverScenes?gridCamera(canvases[0],cabins ? .93 : 1,panel,paired):undefined
  const scenes=canvases.filter(canvas=>canvas!==panel)
  engines=await Promise.all(scenes.map((view,i)=>studio(view,signal,undefined,undefined,rows>1,phases?'phase':cabins?'cabins':comparison?views[i]:undefined,rig)))
  updateTheme()
  updateFormat()
  updateText()
  updateTrees()
  updatePalette()
  updateLight()
  show(current)
  if(coverScenes&&rig){
    const label=document.createElement('label')
    label.className='cover-foliage'
    label.innerHTML='Foliage <input type="range" aria-label="Foliage brightness" min="0" max="100" step="1"><output></output>'
    treeButton.after(label)
    const foliage=label.querySelector('input')!
    foliage.value=query.get('foliage')??'30'
    function updateFoliage(){
      label.querySelector('output')!.value=foliage.value+'%'
      engines[0].foliageExposure(foliage.valueAsNumber/100)
    }
    foliage.addEventListener('input',updateFoliage,{signal})
    foliage.addEventListener('change',()=>{
      const url=new URL(location.href)
      url.searchParams.set('foliage',foliage.value)
      history.replaceState(history.state,'',url)
    },{signal})
    updateFoliage()
  }
  if((hero||study)&&rig){
    const {frameView}=await import('./view/coverFrame')
    frameView(rig,signal,engines[0].recenter)
  }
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
