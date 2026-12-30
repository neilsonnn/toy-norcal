import cover from './cover.json'
import type {TerrainSettings} from '../model/terrain'
type Palette={background:string,sun:number,fill:number}
export type Paper=Palette & TerrainSettings & {
  simulationSpeed:number,shadows:number,fade:boolean
  stove:boolean,stoveStrength:number,stoveRadius:number
  bottomY:number,bottomOpacity:number,topY:number,topOpacity:number
}
type Slider=Exclude<keyof Paper,'background'|'fade'|'terrain'|'stove'>
export const papers={
  white:{background:'#f7f7f5',sun:100,fill:0},
  gray:{background:'#575757',sun:100,fill:22},
  cover:{...cover.paper,sun:100,shadows:80,simulationSpeed:1.5},
  dark:{
    background:'#1b1b1b',sun:65,fill:95,shadows:100,
    fade:true,bottomY:-1,bottomOpacity:97,topY:16,topOpacity:0,
  },
} satisfies Record<string,Palette & Partial<Paper>>

// Two and Three Views define Charcoal. Only the fill changes for B&W.
const charcoalFill={color:papers.dark.fill,bw:40}
export function paperControls(query:URLSearchParams,signal:AbortSignal,monochrome:()=>boolean,apply:(paper:Paper,cover:boolean,wire:boolean,clay:boolean,definitions:boolean)=>void,onCover:()=>void){
  const root=document.documentElement
  const panel=document.querySelector<HTMLElement>('#paper')!
  const themeColor=document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!
  const background=panel.querySelector<HTMLInputElement>('input[type=color]')!
  const hex=panel.querySelector<HTMLOutputElement>('#hex')!
  const settings=panel.querySelectorAll<HTMLInputElement>('input[type=range]')
  const effects=(['terrain','fade','stove'] as const).map(key=>{
    const button=panel.querySelector<HTMLButtonElement>('#'+key)!
    const controls=panel.querySelector<HTMLElement>('#'+button.getAttribute('aria-controls'))!
    return {key,button,controls}
  })
  const wireframe=panel.querySelector<HTMLButtonElement>('#wireframe')!
  const clayView=panel.querySelector<HTMLButtonElement>('#clay')!
  const volumes=panel.querySelector<HTMLButtonElement>('#definitions')!
  const assembly=['assembly','boom','batches'].includes(query.get('layout')??'')
  if(assembly)volumes.firstChild!.textContent='Building volume wires '
  let definitions=query.get('volumes')!=='0'
  const legacy=query.get('view')==='breakdown'
  let wire=legacy||(query.has('wireframe')?query.get('wireframe')==='1':query.get('layout')==='assembly')
  let clay=legacy||query.get('view')==='clay'
  // Keep studio lighting independent of the selected paper preset.
  const studio={background:'#f4f2ed',sun:80,fill:69,shadows:62}
  const requested=query.get('paper')
  let selected:keyof typeof papers=requested==='cover'||requested==='white'||requested==='dark'||requested==='gray'?requested:query.get('dark')==='1'?'dark':'gray'
  const options=panel.querySelectorAll<HTMLButtonElement>('button[data-paper]')
  // Study inherits its playback settings from Cover, even on Charcoal.
  const study=query.get('layout')==='study'
  const batches=query.get('layout')==='batches'
  const simulationSpeed=batches?1.875:study?1.25:1.5
  const presets={...papers,cover:{...papers.cover,simulationSpeed}}
  if(batches)panel.querySelector<HTMLInputElement>('input[name="simulationSpeed"]')!.step='0.025'
  const mode=()=>monochrome()?'bw':'color'
  const fill={...charcoalFill}
  const current:Paper=selected==='cover'||study?{...presets.cover,...presets[selected]}:{
    simulationSpeed,shadows:80,fade:true,
    bottomY:-1,bottomOpacity:100,topY:2.8,topOpacity:0,
    terrain:true,speed:0,intensity:0,
    stove:true,stoveStrength:100,stoveRadius:3.2,
    ...presets[selected],
  }
  function update(){
    if(selected==='dark')current.fill=fill[mode()]
    for(const {key,button,controls} of effects){
      button.setAttribute('aria-pressed',String(current[key]))
      button.querySelector('span')!.textContent=current[key]?'On':'Off'
      controls.hidden=!current[key]
    }
    for(const [button,on] of [[wireframe,wire],[clayView,clay],[volumes,definitions]] as const){
      button.setAttribute('aria-pressed',String(on))
      button.querySelector('span')!.textContent=on?'On':'Off'
    }
    root.classList.toggle('clay',clay)
    const active=clay?{...current,...studio,fade:false,stove:false}:current
    const color=active.background
    const rgb=parseInt(color.slice(1),16)
    const dark=.299*(rgb>>16)+.587*((rgb>>8)&255)+.114*(rgb&255)<143
    root.classList.toggle('dark',dark)
    root.classList.toggle('cover',selected==='cover'&&!clay)
    root.style.setProperty('--paper',color)
    themeColor.content=color
    background.value=color
    hex.value=color.toUpperCase()
    for(const button of options)button.setAttribute('aria-pressed',String(!clay&&button.dataset.paper===selected))
    for(const field of settings){
      const key=field.name as Slider
      field.value=String(active[key])
      const value=key==='simulationSpeed'||key==='speed'?current[key].toFixed(field.step==='0.025'?3:2)+'×':
        key==='intensity'?current.intensity+'°':key==='stoveRadius'?current[key].toFixed(1)+' m':
        key.endsWith('Y')?current[key].toFixed(2):field.value+'%'
      field.parentElement!.querySelector('output')!.value=value
    }
    apply(active,selected==='cover'&&!clay,wire,clay,(assembly||clay)&&definitions)
  }
  volumes.addEventListener('click',()=>{definitions=!definitions;update()},{signal})
  clayView.addEventListener('click',()=>{clay=!clay;update()},{signal})
  wireframe.addEventListener('click',()=>{wire=!wire;update()},{signal})
  for(const button of options){
    const key=button.dataset.paper as keyof typeof papers
    button.style.setProperty('--swatch',presets[key].background)
    button.addEventListener('click',()=>{
      clay=false
      if(key==='cover')onCover()
      if(key==='dark')fill[mode()]=charcoalFill[mode()]
      selected=key
      Object.assign(current,presets[key])
      update()
    },{signal})
  }
  for(const {key,button} of effects)button.addEventListener('click',()=>{current[key]=!current[key];update()},{signal})
  background.addEventListener('input',()=>{current.background=background.value;update()},{signal})
  for(const field of settings){
    const key=field.name as Slider
    field.addEventListener('input',()=>{
      if(clay&&(key==='sun'||key==='fill'||key==='shadows'))studio[key]=field.valueAsNumber
      else if(selected==='dark'&&key==='fill')fill[mode()]=field.valueAsNumber
      else current[key]=field.valueAsNumber
      if(key==='bottomY')current.bottomY=Math.min(current.bottomY,current.topY)
      if(key==='topY')current.topY=Math.max(current.bottomY,current.topY)
      update()
    },{signal})
  }
  update()
  return update
}
