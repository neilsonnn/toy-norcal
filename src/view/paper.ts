import type {TerrainSettings} from '../model/terrain'
type Palette={background:string,sun:number,fill:number}
export type Paper=Palette & TerrainSettings & {
  simulationSpeed:number,shadows:number,fade:boolean
  stove:boolean,stoveStrength:number,stoveRadius:number
  bottomY:number,bottomOpacity:number,topY:number,topOpacity:number
}
type Slider=Exclude<keyof Paper,'background'|'fade'|'terrain'|'stove'>
export const papers={
  white:{background:'#f7f7f5',sun:75,fill:0},
  gray:{background:'#575757',sun:75,fill:21},
  dark:{background:'#1b1b1b',sun:75,fill:30},
} satisfies Record<string,Palette>

export function paperControls(query:URLSearchParams,signal:AbortSignal,apply:(paper:Paper)=>void){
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
  const requested=query.get('paper')
  let selected:keyof typeof papers=requested==='dark'||requested==='gray'?requested:query.get('dark')==='1'?'dark':'white'
  const options=panel.querySelectorAll<HTMLButtonElement>('button[data-paper]')
  const current:Paper={
    ...papers[selected],simulationSpeed:1,shadows:55,fade:true,
    bottomY:0,bottomOpacity:60,topY:2.5,topOpacity:0,
    terrain:true,speed:0,intensity:0,
    stove:true,stoveStrength:100,stoveRadius:3.2,
  }
  function update(){
    for(const {key,button,controls} of effects){
      button.setAttribute('aria-pressed',String(current[key]))
      button.querySelector('span')!.textContent=current[key]?'On':'Off'
      controls.hidden=!current[key]
    }
    const color=current.background
    const rgb=parseInt(color.slice(1),16)
    const dark=.299*(rgb>>16)+.587*((rgb>>8)&255)+.114*(rgb&255)<143
    root.classList.toggle('dark',dark)
    root.style.setProperty('--paper',color)
    themeColor.content=color
    background.value=color
    hex.value=color.toUpperCase()
    for(const button of options)button.setAttribute('aria-pressed',String(button.dataset.paper===selected))
    for(const field of settings){
      const key=field.name as Slider
      field.value=String(current[key])
      const value=key==='simulationSpeed'||key==='speed'?current[key].toFixed(2)+'×':
        key==='intensity'?current.intensity+'°':key==='stoveRadius'?current[key].toFixed(1)+' m':
        key.endsWith('Y')?current[key].toFixed(2):field.value+'%'
      field.parentElement!.querySelector('output')!.value=value
    }
    apply(current)
  }
  for(const button of options){
    const key=button.dataset.paper as keyof typeof papers
    button.style.setProperty('--swatch',papers[key].background)
    button.addEventListener('click',()=>{
      selected=key
      Object.assign(current,papers[key])
      update()
    },{signal})
  }
  for(const {key,button} of effects)button.addEventListener('click',()=>{current[key]=!current[key];update()},{signal})
  background.addEventListener('input',()=>{current.background=background.value;update()},{signal})
  for(const field of settings){
    const key=field.name as Slider
    field.addEventListener('input',()=>{
      current[key]=field.valueAsNumber
      if(key==='bottomY')current.bottomY=Math.min(current.bottomY,current.topY)
      if(key==='topY')current.topY=Math.max(current.bottomY,current.topY)
      update()
    },{signal})
  }
  update()
  return update
}
