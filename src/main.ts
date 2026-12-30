import { studies, pairs, studyOrder, longRuns, longStart, longGrove, batchGrove, favoriteAt, favoriteCount, makeStudy } from './model/housePairs'
import { BatchPlayback, runDuration, playbackAge, playbackTime, zenith, leaveBatch, batchCollapse, batchSeconds, boomStage, boomSeconds, hasFourStages, type BoomStage } from './model/houseStudies'
import { assemblyCuts, cutSeconds, assemblyOrder, assemblySeconds, assemblyDuration } from './view/assembly'
import cover from './view/cover.json'
import { columnFrame, columnGrove, columnSeconds, cleanCabins, columnPreset } from './model/column'
import { clearing } from './model/clearing'
import { generate } from './model/generate'
import { resolve } from './model/layout'
import { paperControls, papers } from './view/paper'
import { hash } from './model/math'
import type { Design } from './model/recipe'
import { coverOrder, filmOrder, library, squareOrder } from './model/library'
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
document.body.classList.toggle('video',query.get('video')==='1')
const layout=query.get('layout')??'book'
const hero=layout==='hero',square=layout==='square'
const coverReel=hero||square
const squareSeconds=1.25
if(square){
  document.title='Handmade Utopia — 58 square covers'
  canvas.setAttribute('aria-label','Handmade Utopia. 58 finished houses. Use the arrow keys to change houses and Space to pause.')
}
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
const finishedColumn=column&&query.get('finished')==='1'
const solo=finishedColumn&&query.get('rows')==='1'
const study=layout==='study'
const boom=layout==='boom',sliding=layout==='batches'
const batches=studyOrder.map(i=>studies[i])
let batchCycle=sliding&&query.get('cycle')!=='0'
const assembly=layout==='assembly'||boom||sliding
const cycleButton=document.querySelector<HTMLButtonElement>('#assemblyCycle')!
let cycling=query.get('cycle')==='1'
let cutMode=query.get('cuts')??'off'
const cutButtons=document.querySelectorAll<HTMLButtonElement>('#assemblyMode button')
function updateCycle(){
  cycleButton.setAttribute('aria-pressed',String(cycling))
  cycleButton.querySelector('span')!.textContent=cycling?'On':'Off'
  document.body.classList.toggle('cuts',!!cuts.length)
  for(const button of cutButtons)button.setAttribute('aria-pressed',String(button.dataset.cut===cutMode))
  timeline.step=cuts.length?'1':'any'
  timeline.max=String(cuts.length?cuts.length-1:assemblyDuration(cycling))
  timeline.setAttribute('aria-label',cuts.length?'Shot in sequence':'Assembly time in seconds')
  canvas.setAttribute('aria-label',cuts.length?'Handmade Utopia. Finished houses with white volume outlines.':
    'Parametric house assembly. Move the time slider to change the dimensions and rebuild the house.')
}
const timeline=document.querySelector<HTMLInputElement>('#assemblyTime')!
const ageSlider=document.querySelector<HTMLInputElement>('#batchAge')!
const ageControl=document.querySelector<HTMLElement>('#ageControl')!
const structureName=document.querySelector<HTMLElement>('#structureName')!
const transport=document.querySelector<HTMLButtonElement>('#assemblyPlay')!
const ageTransport=document.querySelector<HTMLButtonElement>('#agePlay')!
if(assembly){
  document.title='Handmade Utopia — '+(boom?'Boom':sliding?'Batches':'Volume assembly')
  if(boom||sliding)document.body.classList.add('study-mode')
  if(sliding){
    document.querySelector('#clay')!.setAttribute('aria-keyshortcuts','C')
    prev.setAttribute('aria-label','Previous batch')
    next.setAttribute('aria-label','Next batch')
  }
  document.body.classList.add('assembly')
}
const paired=study&&query.get('panels')==='2'
const {cut:columnVariant,finish}=columnPreset(column?query.get('variant'):null)
if(finish==='cover')query.set('paper','cover')
if(finish==='color'&&!query.has('bw'))query.set('bw','0')
const cabins=columnVariant==='clean'||columnVariant==='zenith'
if((column&&!solo)||(study&&query.get('crop')==='1'))document.body.classList.add('column')
if(study)document.body.classList.add('study')
const phases=layout==='phases'||(layout==='grid'&&query.get('phases')==='1')
const phaseColumn=[
  {index:1,name:'Window framing'},
  {index:2,name:'Lived in'},
  {index:5,name:'Buckling walls'},
]
if(!query.has('paper')&&!query.has('dark'))query.set('paper',column||study||assembly?'dark':phases?'gray':'cover')
const film=query.get('layout')==='film'
const grid=layout==='grid'&&!phases
const stills=study||coverReel||finishedColumn
const comparison=grid||study
const sameHouse=comparison||phases
if(phases)document.body.classList.add('phases')
const views=study?['normal','ao','volumes'] as const:['cover','normal','ao','volumes'] as const
const rows=assembly||solo?1:phases?phaseColumn.length:comparison?views.length:column||query.get('rows')==='3'?3:1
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
const order=square?squareOrder:sliding?batches.map(group=>group.ids[0]-1):
  boom?assemblyOrder(coverOrder).filter(hasFourStages):
  assembly?assemblyOrder(coverOrder):paired?[...coverOrder.filter(id=>!encore.includes(id)),...encore]:
  coverScenes||study?coverOrder:cabins?filmOrder.slice(0,cleanCabins):filmOrder
let current=order.indexOf(initial)
if(current<0&&sliding)current=batches.findIndex(group=>group.ids.includes(initial+1))
current=Math.max(0,current)
if(sliding&&query.get('long')==='1'&&current<longStart)current=longStart
let playLong=sliding&&batchCycle&&current>=longStart&&query.get('all')!=='1'
let playFavorites=sliding&&(batchCycle?current<favoriteCount&&query.get('all')!=='1':!query.has('design'))
function batchIndex(index:number){
  const first=playLong?longStart:0
  const count=playLong?longRuns.length:playFavorites?favoriteCount:batches.length
  return first+(index-first+count)%count
}
const controller=new AbortController()
const program=order.map(id=>library[id])
// Keep the same framing when cutting a shorter sequence.
const site=sharedSite(filmOrder.map(id=>library[id]))
const batchSite={...site,fixedTrees:batchGrove,fixedFrame:{y:3.13,width:9.72,height:9.4}}
const longSite={...site,fixedTrees:longGrove,fixedFrame:{y:3.13,width:10.8,height:10.1}}
const loops=sliding?studyOrder.map(i=>makeStudy(i,id=>restored(site.placements.get(library[id-1])!))):[]
const batchPicker=document.querySelector<HTMLSelectElement>('#batchPicker')!
if(sliding){
  batchPicker.hidden=false
  batchPicker.add(new Option(favoriteCount+' favorites · Full lifecycle','favorites'))
  batchPicker.add(new Option('Long runs · 3–5 designs','long'))
  batchPicker.add(new Option('All '+batches.length+' batches · Full lifecycle','all'))
  batchPicker.add(new Option(favoriteCount+' favorites · Shapes only','shapes'))
  const options=['Favorites','House pairs','Original groups','Long runs · 3–5 designs'].map(label=>{
    const group=document.createElement('optgroup')
    group.label=label
    batchPicker.add(group)
    return group
  })
  batches.forEach(({ids,name},i)=>{
    const pair=studyOrder[i]<pairs.length
    const label=pair?ids.map(id=>id+' '+library[id-1].name).join(' → '):name+' · '+ids.join(' / ')
    options[i>=longStart?3:i<favoriteCount?0:pair?1:2].append(new Option(label,String(i)))
  })
  batchPicker.addEventListener('change',()=>{
    const choice=batchPicker.value
    const index=Number(choice)
    const wasCycling=batchCycle
    batchCycle=choice!=='shapes'
    playLong=choice==='long'||index>=longStart
    playFavorites=choice==='favorites'||choice==='shapes'||index<favoriteCount
    held=false
    player.structurePlaying=player.agePlaying=true
    updateHold()
    const destination=Number.isInteger(index)?index:playLong?longStart:0
    if(wasCycling&&batchCycle&&engines.length)changeBatch(destination)
    else {target=undefined;rebuilding=false;show(destination)}
    batchPicker.blur()
  },{signal:controller.signal})
}
function studyDuration(){
  return sliding?loops[current].seconds:boom?boomSeconds:assemblyDuration(cycling)
}
// Share the framing and house placements, but vary the forest in each row.
const sites=canvases.map((_,row)=>{
  if(sameHouse||(!row&&!column))return site
  const reference={...site.reference,seed:site.reference.seed+row}
  return {...site,reference,fixedTrees:column?columnGrove(row,reference.seed,columnVariant):undefined}
})
const reel=program.map(doc=>{
  const placed=site.placements.get(doc)!
  const plan=sliding?lifePlan(placed):lifePlan(placed,timing.buildSeconds,timing.clearSeconds,phases?'partial':'mixed',assembly||phases||columnVariant==='zenith')
  const stops=phases?housePhases(plan):undefined
  // Use the original planting seed, species and tree count in the centered lot.
  // Revisiting a cover gives the same grove, independent of playback order.
  const coverSite=coverScenes||square?{
    ...site,
    // Only the ground dressing changes. Keep the tree plan and camera independent.
    reference:{...site.reference,seed:hash(doc.seed,'cover ground/'+doc.name)},
    fixedTrees:clearing(doc,resolve(placed)).trees,
  }:undefined
  return {placed:assembly?restored(placed):placed,plan,coverSite,times:stops&&phaseColumn.map(({index})=>stops[index])}
})

function shotList(){
  return layout==='assembly'&&cutMode!=='off'?assemblyCuts(reel.map(r=>r.placed),cutMode==='rooms'):[]
}
let cuts=shotList(),shot=0
if(assembly)updateCycle()
if(boom)canvas.setAttribute('aria-label','Boom. Walls, roof, door, then windows.')
if(sliding)canvas.setAttribute('aria-label','Continuous house variations. Use the arrow keys to switch batches.')
const useCover=query.get('paper')==='cover'
let monochrome=query.has('bw')?query.get('bw')==='1':assembly||study?false:(useCover||phases)?cover.monochrome:true
let lighting:LightingMode=query.get('gi')==='1'?'gi':query.get('ao')==='0'?'off':'ao'
let held=query.has('hold')?query.get('hold')!=='0':!film&&!column&&!stills&&!assembly
let engines:Engine[]=[]
const sceneAt=(row:number)=>reel[(current+(sameHouse?0:row))%reel.length]
let lastBeat:BoomStage|undefined
const player=new BatchPlayback()
player.structurePlaying=player.agePlaying=!held
const legs=(index:number)=>batches[index].ids.length-1
let lastBatch:{age:number;shape:number;pose:Design}|undefined
function seek(){
  engines.forEach((engine,row)=>{
    const {plan,times}=sceneAt(row)
    if(cuts.length){
      timeline.valueAsNumber=shot
      engine.showAssemblyCut(cuts[shot].rooms)
    }else if(batchCycle){
      const {shape,age:progress}=player
      if(lastBatch?.age===progress&&lastBatch.shape===shape)return
      const loop=loops[current]
      for(const slider of [timeline,ageSlider]){
        const value=slider===timeline?shape:progress
        slider.valueAsNumber=value
        slider.setAttribute('aria-valuetext',Math.round(value*100)+'%')
      }
      // Scrubbing Age reuses the selected cut, including its roof and openings.
      const pose=lastBatch?.shape===shape?lastBatch.pose:
        shape===0?loop.stops[0]:loop.sample(shape*loop.seconds,true)
      engine.morphHouse(pose,progress,!player.agePlaying&&lastBatch?.age===progress)
      lastBatch={age:progress,shape,pose}
      if((player.structurePlaying&&(player.agePlaying?progress>=batchCollapse:shape>.92))||
         (target!==undefined&&elapsed<.35)){
        const next=target??batchIndex(current+1)
        engine.warmBatch(loops[next].stops)
      }
    }else if(assembly){
      timeline.valueAsNumber=elapsed
      if(sliding)engine.morphHouse(loops[current].sample(elapsed))
      else if(boom){
        const beat=boomStage(elapsed)
        if(beat!==lastBeat)engine.showBoom(beat)
        lastBeat=beat
      }else engine.seekAssembly(elapsed,cycling)
    }else if(column&&!held&&!finishedColumn){
      const {time,overlay}=columnFrame(plan,elapsed,columnVariant)
      engine.seekAge(plan,time,overlay)
    }else engine.seekAge(plan,stills?plan.buildSeconds+.05:times?.[row]??elapsed)
  })
}
let elapsed=layout==='assembly'&&held&&!cuts.length?assemblySeconds/2:0,last=0,frame=0
function cutTo(index:number){
  shot=index%cuts.length
  const house=cuts[shot].index
  if(house!==current)show(house)
  else seek()
}

function show(index:number,build=false,offset=0){
  current=index
  if(cuts.length&&cuts[shot]?.index!==index)shot=cuts.findIndex(s=>s.index===index)
  if(coverReel){
    const url=new URL(location.href)
    const design=String(order[index]+1)
    caption.textContent=hero?'#'+design:program[index].name
    url.searchParams.set('design',design)
    if(url.href!==location.href)history.replaceState(history.state,'',url)
  }else if(sliding){
    const group=batches[current]
    ageControl.hidden=!batchCycle
    structureName.hidden=false
    timeline.setAttribute('aria-label','Structure')
    if(!batchCycle)timeline.removeAttribute('aria-valuetext')
    batchPicker.value=batchCycle?(playFavorites?'favorites':playLong?'long':'all'):playFavorites?'shapes':String(current)
    caption.textContent=group.name+' · '+group.ids.join(' / ')
    const url=new URL(location.href)
    if(batchCycle)url.searchParams.delete('cycle')
    else url.searchParams.set('cycle','0')
    if(playLong)url.searchParams.set('long','1')
    else url.searchParams.delete('long')
    if(batchCycle&&!playFavorites&&!playLong)url.searchParams.set('all','1')
    else url.searchParams.delete('all')
    if((batchCycle&&current===0)||(!batchCycle&&playFavorites))url.searchParams.delete('design')
    else url.searchParams.set('design',String(group.ids[0]))
    if(url.href!==location.href)history.replaceState(history.state,'',url)
  }else caption.textContent=program[index].name
  if(boom||sliding){
    lastBeat=undefined
    lastBatch=undefined
    if(batchCycle)player.start(legs(current),offset)
    timeline.max=String(batchCycle?1:studyDuration())
  }
  if(!engines.length)return
  // Generate each house once. Each renderer owns its own mutable draw buffers.
  const model=sameHouse?generate(restored(reel[index].placed),true,!!reel[index].plan.clearSeconds):undefined
  engines.forEach((engine,row)=>{
    const {placed,plan,coverSite}=sceneAt(row)
    const lot=sliding&&index>=longStart?longSite:sliding&&index<favoriteCount?batchSite:coverSite??sites[row]
    if(assembly)engine.play(!boom&&!cuts.length)
    engine.rebuild(placed,false,false,lot.reference,cuts.length||boom||sliding?undefined:plan,lot,model,loops[index]?.stops)
  })
  if(assembly){
    if(boom||sliding||!held)elapsed=offset
    seek()
  }else if((held||phases||stills)&&!build)stand()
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
  if(assembly){
    hold.textContent=held?'Play assembly':'Pause assembly'
    const moving=batchCycle?player.structurePlaying:!held
    transport.setAttribute('aria-label',sliding?(moving?'Pause structure':'Play structure'):hold.textContent)
    transport.setAttribute('aria-pressed',String(moving))
    ageTransport.setAttribute('aria-label',player.agePlaying?'Pause age':'Play age')
    ageTransport.setAttribute('aria-pressed',String(player.agePlaying))
    return
  }
  hold.textContent=phases||stills?(held?'Play sequence':'Hold house'):(held?'Play film':'Hold house')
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
function changeBatch(index:number){
  if(!player.agePlaying){
    target=undefined
    rebuilding=false
    show(index)
    return
  }
  // Leaving a partly open frame should retract it, not flash a finished roof.
  elapsed=playbackTime(player.age)
  target=index
  rebuilding=false
}
function step(delta:number){
  const base=target??current
  const index=batchCycle||playFavorites?batchIndex(base+delta):wrap(base+delta*stride)
  if(batchCycle&&engines.length){changeBatch(index);return}
  if(!engines.length||sameHouse||column||coverReel||assembly){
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
  if(batchCycle){
    if(target!==undefined){
      elapsed=leaveBatch(elapsed,dt/1.5)
      if(elapsed===0||elapsed===batchSeconds){
        const index=target
        target=undefined
        // A paused viewer still gets a build, then holds the finished house.
        rebuilding=held||!engines[0].simulationSpeed
        show(index)
        return
      }
    }else{
      elapsed=Math.min(zenith.start,elapsed+dt/1.5)
      if(elapsed===zenith.start)rebuilding=false
    }
    player.age=playbackAge(elapsed)
    seek()
    return
  }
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
if(assembly){
  for(const button of cutButtons)button.addEventListener('click',()=>{
    cutMode=button.dataset.cut!
    cuts=shotList()
    shot=0
    elapsed=last=0
    updateCycle()
    show(current)
    const url=new URL(location.href)
    url.searchParams.set('cuts',cutMode)
    history.replaceState(history.state,'',url)
  },{signal})
  cycleButton.addEventListener('click',()=>{
    cycling=!cycling
    updateCycle()
    if(!cycling)elapsed=Math.min(elapsed,assemblySeconds)
    last=0
    seek()
    const url=new URL(location.href)
    url.searchParams.set('cycle',cycling?'1':'0')
    history.replaceState(history.state,'',url)
  },{signal})
  function setTracks(structure:boolean,age:boolean){
    target=undefined
    rebuilding=false
    player.structurePlaying=structure
    player.agePlaying=age
    held=player.paused
    last=0
    updateHold()
  }
  transport.addEventListener('click',()=>{
    if(batchCycle)setTracks(!player.structurePlaying,player.agePlaying)
    else hold.click()
  },{signal})
  ageTransport.addEventListener('click',()=>setTracks(player.structurePlaying,!player.agePlaying),{signal})
  for(const slider of [timeline,ageSlider]){
    function pauseForScrub(){
      if(batchCycle){
        if(slider===timeline&&player.structurePlaying)setTracks(false,player.agePlaying)
        if(slider===ageSlider&&player.agePlaying)setTracks(player.structurePlaying,false)
      }else setTracks(false,false)
    }
    if(sliding)slider.addEventListener('pointerdown',pauseForScrub,{signal})
    slider.addEventListener('input',()=>{
      pauseForScrub()
      if(cuts.length){
        elapsed=0
        cutTo(slider.valueAsNumber)
        return
      }
      if(batchCycle)player.scrub(slider===timeline?'structure':'age',slider.valueAsNumber)
      else elapsed=slider.valueAsNumber
      seek()
    },{signal})
    slider.addEventListener('pointerup',()=>slider.blur(),{signal})
  }
}
function sceneKey(params:URLSearchParams){
  const mode=params.get('layout')??'book'
  if(mode==='batches')return mode
  if(mode==='assembly'&&params.get('view')==='clay')return 'assembly-clay'
  if(mode==='study'&&params.get('panels')==='2')return 'study-pair'
  if(mode==='grid'&&params.get('phases')==='1')return 'phases'
  if(mode==='column'){
    if(params.get('finished')==='1')return params.get('rows')==='1'?'finished-solo':'finished-column'
    const {finish,cut}=columnPreset(params.get('variant'))
    return finish==='color'||finish==='cover'?finish:cut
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
let format=coverScenes?'book':rows===1&&square?'square':'wide'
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
let showText=query.has('text')?query.get('text')!=='0':!comparison&&finish!=='cover'
let gridLettering:typeof import('./view/masthead').gridLettering|undefined
let gridSize=''
function updateText(){
  textButton.setAttribute('aria-pressed',String(showText))
  textButton.querySelector('span')!.textContent=showText?'On':'Off'
  if(gridLettering){
    const w=Math.floor(canvas.clientWidth*devicePixelRatio),h=Math.floor(canvas.clientHeight*devicePixelRatio)
    const next=showText&&w&&h?w+'x'+h:''
    if(gridSize!==next){
      gridSize=next
      document.body.style.setProperty('--grid-type',next?gridLettering(w,h):'none')
    }
  }
  engines.forEach(engine=>engine.lettering(showText))
}
textButton.addEventListener('click',()=>{showText=!showText;updateText()},{signal})
updateText()
const treeButton=document.querySelector<HTMLButtonElement>('#trees')!
const aoTreeButton=document.querySelector<HTMLButtonElement>('#aoTrees')!
let trees=query.has('trees')?query.get('trees')!=='0':sliding||!study&&!assembly,aoTrees=query.get('aoTrees')==='1'
function updateTrees(){
  document.body.classList.toggle('tight-rows',cabins&&!solo)
  for(const [button,on] of [[treeButton,trees],[aoTreeButton,aoTrees]] as const){
    button.setAttribute('aria-pressed',String(on))
    button.querySelector('span')!.textContent=on?'On':'Off'
  }
  engines.forEach((engine,i)=>engine.trees(study?i===0&&trees:grid&&views[i]==='ao'?aoTrees:trees))
}
treeButton.addEventListener('click',()=>{trees=!trees;updateTrees()},{signal})
aoTreeButton.addEventListener('click',()=>{aoTrees=!aoTrees;updateTrees()},{signal})
updateTrees()
const updateTheme=paperControls(query,signal,()=>monochrome,(settings,print,wire,clay,definitions)=>{
  if(sliding){
    const url=new URL(location.href)
    if(clay&&!url.searchParams.has('view'))url.searchParams.set('view','clay')
    if(!clay&&url.searchParams.get('view')==='clay')url.searchParams.delete('view')
    if(url.href!==location.href)history.replaceState(history.state,'',url)
  }
  engines.forEach((engine,i)=>{
    if(!comparison)return engine.backdrop(settings,print,wire,clay,definitions)
    switch(views[i]){
      case 'cover':return engine.backdrop(settings,true)
      case 'ao':{
        const background=study?settings.background:getComputedStyle(document.body).backgroundColor
        return engine.backdrop({...settings,background,fill:study?settings.fill:69,shadows:62,fade:false,stove:false},false,true,true)
      }
      case 'volumes':return engine.backdrop({...settings,background:papers.gray.background,fade:false,stove:false},false,false,true,true)
      case 'normal':return study?engine.backdrop(settings,print,wire,clay,definitions):engine.backdrop({...settings,...papers.gray})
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
  if(e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||e.target instanceof HTMLInputElement||e.target===batchPicker||sceneViews.matches(':popover-open'))return
  if(sliding&&e.code==='KeyC'){
    // Compare the same pose in either finish, even with the controls hidden.
    if(!e.repeat)document.querySelector<HTMLButtonElement>('#clay')!.click()
    return
  }
  if(e.code==='KeyV'){
    if(e.repeat)return
    document.querySelector<HTMLElement>('#paper:popover-open')?.hidePopover()
    const video=document.body.classList.toggle('video')
    const url=new URL(location.href)
    if(video)url.searchParams.set('video','1')
    else url.searchParams.delete('video')
    history.replaceState(history.state,'',url)
    return
  }
  if((coverScenes||study)&&e.code==='KeyR'){
    if(!e.repeat)recenter.click()
    return
  }
  if(assembly&&e.code==='KeyR'){
    if(!e.repeat){
      target=undefined;rebuilding=false;elapsed=last=0;held=false
      if(batchCycle){
        player.structurePlaying=player.agePlaying=true
        player.start(legs(current))
      }
      updateHold()
      if(cuts.length)cutTo(0)
      else seek()
    }
    return
  }
  if((coverScenes||square||assembly||finishedColumn)&&e.code==='Space'&&!(e.target instanceof HTMLButtonElement)){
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
  updateTheme()
},{signal})
for(const button of lights)button.addEventListener('click',()=>{
  lighting=button.dataset.light as LightingMode
  updateLight()
},{signal})
hold.addEventListener('click',()=>{
  held=!held
  if(batchCycle)player.structurePlaying=player.agePlaying=!held
  updateHold()
  if(assembly){target=undefined;rebuilding=false;last=0;return}
  if(coverReel||finishedColumn){
    last=0
    const url=new URL(location.href)
    url.searchParams.set('hold',held?'1':'0')
    history.replaceState(history.state,'',url)
    return
  }
  if(held&&target===undefined&&!rebuilding)stand()
  else if(column){elapsed=0;last=0;seek()}
},{signal})

function advanceBatch(dt:number){
  const remainder=player.advance(dt,legs(current))
  if(remainder===undefined){seek();return}
  // A dropped frame can land in a group with a different number of designs.
  let next=batchIndex(current+1),offset=remainder
  for(;;){
    const duration=player.agePlaying?runDuration(legs(next)):loops[next].seconds
    if(offset<duration)break
    offset-=duration
    next=batchIndex(next+1)
  }
  show(next,false,offset)
}

function tick(now:number){
  const speed=engines[0].simulationSpeed
  if(!document.hidden&&(target!==undefined||rebuilding)){
    const dt=last?Math.min(.05,(now-last)*.001*(speed||1.5)):0
    navigate(dt)
    last=now
  }else if(!document.hidden&&!held&&speed>0&&batchCycle){
    advanceBatch(last?(now-last)*.001*speed/1.5:0)
    last=now
  }else if(!document.hidden&&!held&&speed>0){
    const {plan}=reel[current]
    // Timed edits were authored at 1.5×. Scale each delta so changing speed
    // mid-build keeps the current pose and the original pace at the default.
    const duration=cuts.length?cutSeconds:assembly?studyDuration():square?squareSeconds:hero||finishedColumn?1.5:study?1:column?columnSeconds[columnVariant]:plan.duration
    const rate=column||stills||assembly?speed/1.5:speed
    const dt=last?(now-last)*.001*rate:0
    elapsed+=dt
    last=now
    if(playFavorites&&elapsed>=duration){
      const next=favoriteAt(loops,current,elapsed)
      if(next.index!==current)show(next.index,false,next.time)
      elapsed=next.time
      last=now
    }else if(elapsed>=duration){
      // Preserve fractional frames at the cut, even on slow devices.
      const advance=Math.floor(elapsed/duration)
      const remainder=elapsed%duration
      if(cuts.length)cutTo(shot+advance)
      else if(!sliding)show(wrap(current+advance*stride))
      elapsed=remainder
      last=now
    }
    if(!cuts.length&&!phases&&!stills)seek()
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
    gridLettering=(await import('./view/masthead')).gridLettering
    const observer=new ResizeObserver(updateText)
    observer.observe(canvas)
    signal.addEventListener('abort',()=>observer.disconnect(),{once:true})
    window.addEventListener('resize',updateText,{signal})
  }
  // The plan is a transparent layer, either on the AO house or in its own row.
  const panel=study?canvases[2]:undefined
  // Fade the whole drawing once so crossings and corners stay just as light.
  if(panel&&paired)panel.style.opacity='0.32'
  const rig=sameHouse||column||coverScenes?gridCamera(canvases[0],cabins ? .93 : 1,panel,paired):undefined
  if(paired&&rig?.drawStudy){
    const overlay=rig.drawStudy
    const button=document.createElement('button')
    button.type='button'
    button.setAttribute('aria-label','Backface culling')
    button.setAttribute('aria-keyshortcuts','C')
    document.querySelector('#settings')!.before(button)
    let cull=true
    function updateCulling(){
      button.textContent=cull?'Culling on':'Culling off'
      button.setAttribute('aria-pressed',String(cull))
      overlay.setCulling(cull)
    }
    updateCulling()
    button.addEventListener('click',()=>{cull=!cull;updateCulling()},{signal})
    window.addEventListener('keydown',e=>{
      if(e.code==='KeyC'&&!e.repeat&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&
         !(e.target instanceof HTMLInputElement)&&!sceneViews.matches(':popover-open'))button.click()
    },{signal})
  }
  const scenes=canvases.filter(canvas=>canvas!==panel)
  engines=await Promise.all(scenes.map((view,i)=>studio(view,signal,undefined,undefined,rows>1,assembly?'assembly':phases?'phase':cabins?'cabins':comparison?views[i]:undefined,rig)))
  updateTheme()
  updateFormat()
  updateText()
  updateTrees()
  updatePalette()
  updateLight()
  show(current)
  if((coverScenes||finish==='cover')&&rig){
    const label=document.createElement('label')
    label.className='cover-foliage'
    label.innerHTML='Foliage <input type="range" aria-label="Foliage brightness" min="0" max="100" step="1"><output></output>'
    treeButton.after(label)
    const foliage=label.querySelector('input')!
    foliage.value=query.get('foliage')??'30'
    function updateFoliage(){
      label.querySelector('output')!.value=foliage.value+'%'
      engines.forEach(engine=>engine.foliageExposure(foliage.valueAsNumber/100))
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
