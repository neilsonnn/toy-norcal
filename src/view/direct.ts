import type {OrthographicCamera} from 'three'
import {dragDesign,type Handle} from '../model/direct'
import {edges,type Frame as Room,type Layout} from '../model/layout'
import {scale,sub,type P} from '../model/math'
import type {Design} from '../model/recipe'
import {features,nearest,paintHandle} from './handles'

type Commit=(doc:Design,id:string,visible:Design)=>void
type Frame={doc:Design;layout:Layout}
type Gesture=Frame & {pointer:number;target:Handle;startX:number;startY:number;lastX:number;lastY:number;vertical?:boolean;
  delta?:P;preview:Design;commit:Commit;pending:number;zoom:number;matrix:number[]}
const names:Record<Handle['kind'],[string]|[string,string]>={
  floor:['Move room'],roof:['↕ Wall height'],wall:['Push wall'],post:['Move corner'],
  foot:['Move corner','Floor height'],base:['Taper end'],eave:['Flare walls','Lift eave'],
  corner:['Move corner','Lift corner'],ridge:['Shift ridge','Roof rise'],
}

export function dragOffset(dx:number,dy:number,zoom:number,m:number[],vertical:boolean):P{
  if(vertical)return [0,-dy/(zoom*(m[5]<.15?1:m[5])),0]
  // Intersect the two cursor rays with a plane parallel to the ground.
  // Limit depth gain when looking almost squarely at a facade.
  const k=dy*m[5]/Math.max(.22,m[9])
  return [(m[0]*dx-m[4]*dy+m[8]*k)/zoom,0,(m[2]*dx-m[6]*dy+m[10]*k)/zoom]
}

// Project the cursor onto the wall's outward axis on screen. A mostly
// vertical gesture on a front-facing wall still changes the footprint.
export function wallOffset(dx:number,dy:number,zoom:number,m:number[],f:Room,index:number):P{
  const out=edges(f.path)[index].out
  const dir=sub(f.toWorld(out),f.toWorld([0,0,0]))
  const u=m[0]*dir[0]+m[1]*dir[1]+m[2]*dir[2]
  const v=m[4]*dir[0]+m[5]*dir[1]+m[6]*dir[2]
  const len=Math.hypot(u,v)
  const push=len<.05?dy/zoom:(dx*u-dy*v)/(zoom*len*Math.max(.28,len))
  return scale(dir,push)
}

export function directEditing(canvas:HTMLCanvasElement,camera:OrthographicCamera,signal:AbortSignal,
  current:()=>Frame|undefined,wire:()=>boolean,pick:(id:string)=>void,preview:(d:Design)=>void,draw:()=>void){
  let commit:Commit|undefined,drag:Gesture|undefined,hover:Handle|undefined
  let inspectTarget:((target:Handle)=>void)|undefined,selection:Handle|undefined
  let x=0,y=0
  function indicate(target?:Handle){
    if(!target&&!hover)return
    hover=target
    if(target)canvas.dataset.handle=target.kind
    else delete canvas.dataset.handle
    canvas.style.cursor=drag?'grabbing':!target?'':target.kind==='floor'?'move':target.kind==='roof'?'ns-resize':'crosshair'
    draw()
  }
  function locate(e:PointerEvent){
    const rect=canvas.getBoundingClientRect()
    x=e.clientX-rect.left
    y=e.clientY-rect.top
  }
  function hit(e:PointerEvent){
    const scene=current()
    if(!scene||!commit)return
    locate(e)
    const all=features(scene.layout,camera,canvas.clientWidth,canvas.clientHeight,wire())
    const item=nearest(all,x,y,e.pointerType==='touch'?17:10)
    if(!item)return
    if(e.altKey)return {id:item.id,kind:'floor' as const,index:-1}
    if((e.ctrlKey||e.metaKey)&&item.kind==='floor'&&item.index>=0)
      return {id:item.id,kind:'base' as const,index:item.index}
    return item
  }
  function apply(g:Gesture){
    g.pending=0
    if(g.vertical===undefined||!g.delta)return
    const d=dragDesign(g.doc,g.layout,g.target,g.delta,g.vertical)
    if(d===g.preview)return
    preview(d)
    g.preview=d
  }
  function update(g:Gesture,e:PointerEvent){
    locate(e)
    g.lastX=e.clientX
    g.lastY=e.clientY
    const dx=e.clientX-g.startX,dy=e.clientY-g.startY
    if(g.vertical===undefined){
      if(dx*dx+dy*dy<20)return
      const kind=g.target.kind
      const free=kind==='foot'||kind==='corner'||kind==='eave'||kind==='ridge'
      g.vertical=kind==='roof'||(free&&g.matrix[9]<.99&&Math.abs(dy)>1.12*Math.abs(dx))
    }
    g.delta=g.target.kind==='wall'
      ?wallOffset(dx,dy,g.zoom,g.matrix,g.layout.frames.get(g.target.id)!,g.target.index)
      :dragOffset(dx,dy,g.zoom,g.matrix,g.vertical)
    if(!g.pending)g.pending=requestAnimationFrame(()=>apply(g))
  }
  function finish(accept:boolean){
    const g=drag
    if(!g)return
    drag=undefined
    cancelAnimationFrame(g.pending)
    if(canvas.hasPointerCapture(g.pointer))canvas.releasePointerCapture(g.pointer)
    indicate()
    if(accept){
      if(g.pending)apply(g)
      // A drag that returns to its origin or hits a size limit is still a drag.
      if(g.vertical===undefined){
        const {id,kind,index}=g.target
        inspectTarget?.({id,kind,index})
      }else if(g.preview!==g.doc)g.commit(g.preview,g.target.id,g.doc)
    }else if(g.preview!==g.doc)preview(g.doc)
  }
  const capture={signal,capture:true}
  canvas.addEventListener('pointerdown',e=>{
    if(e.button!==0||!e.isPrimary||e.shiftKey||!commit||drag){
      if(!drag)indicate()
      return
    }
    const target=hit(e),scene=current()
    if(!target||!scene||((e.ctrlKey||e.metaKey)&&target.kind!=='base'))return
    e.stopImmediatePropagation()
    e.preventDefault()
    canvas.setPointerCapture(e.pointerId)
    drag={...scene,target,pointer:e.pointerId,startX:e.clientX,startY:e.clientY,lastX:e.clientX,lastY:e.clientY,preview:scene.doc,
      zoom:camera.zoom,matrix:camera.matrixWorld.elements.slice(),pending:0,commit}
    indicate(target)
    pick(target.id)
  },capture)
  canvas.addEventListener('pointermove',e=>{
    if(!drag){
      if(!e.buttons&&e.pointerType!=='touch')indicate(hit(e))
      else if(hover)indicate()
      return
    }
    if(drag.pointer!==e.pointerId)return
    e.stopImmediatePropagation()
    update(drag,e)
  },capture)
  canvas.addEventListener('pointerup',e=>{
    if(e.pointerId!==drag?.pointer)return
    e.stopImmediatePropagation()
    if(e.clientX!==drag.lastX||e.clientY!==drag.lastY)update(drag,e)
    finish(true)
  },capture)
  for(const event of ['pointercancel','lostpointercapture'] as const)
    canvas.addEventListener(event,e=>{if(e.pointerId===drag?.pointer)finish(false)},capture)
  canvas.addEventListener('pointerleave',()=>{if(!drag)indicate()},{signal})
  canvas.addEventListener('wheel',()=>{if(!drag)indicate()},{signal})
  window.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&drag){e.stopImmediatePropagation();finish(false)}
  },capture)
  window.addEventListener('blur',()=>finish(false),{signal})
  signal.addEventListener('abort',()=>{if(drag)cancelAnimationFrame(drag.pending)},{once:true})
  return {
    edit(fn?:Commit){
      commit=fn
      if(!fn){finish(false);indicate()}
    },
    inspect(fn?:(target:Handle)=>void,selected?:Handle){
      inspectTarget=fn
      selection=selected
      draw()
    },
    active:()=>!!drag,
    highlighted:()=>!!hover||!!selection,
    paint(el:HTMLCanvasElement){
      if(!hover&&!selection)return
      const scene=current()
      if(!scene)return
      const ctx=el.getContext('2d')!
      const w=el.clientWidth,h=el.clientHeight
      if(selection&&!drag){
        const outline=features(scene.layout,camera,w,h,wire(),selection.id)
        for(const item of outline)item.color+='88'
        paintHandle(ctx,outline,selection)
        if(hover?.id===selection.id&&hover.kind===selection.kind&&
          (selection.kind==='floor'||hover.index===selection.index))return
      }
      if(!hover)return
      paintHandle(ctx,features(scene.layout,camera,w,h,wire(),hover.id),hover)
      const actions=names[hover.kind]
      const text=actions.length===1?actions[0]:drag?.vertical!==undefined?actions[drag.vertical?1:0]
        :camera.matrixWorld.elements[9]>=.99?actions[0]:'↔ '+actions[0]+'    ↕ '+actions[1]
      ctx.save()
      ctx.globalAlpha=.92
      ctx.font='12px system-ui'
      ctx.textBaseline='middle'
      const width=ctx.measureText(text).width+18
      const left=Math.max(5,Math.min(w-width-6,x+15)),top=Math.max(5,Math.min(h-31,y+18))
      ctx.fillStyle='#262724'
      ctx.beginPath()
      ctx.roundRect(left,top,width,25,5)
      ctx.fill()
      ctx.fillStyle='#fff'
      ctx.fillText(text,left+9,top+12.5)
      ctx.restore()
    }
  }
}
