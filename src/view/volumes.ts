import {Matrix4, Vector3, type Camera} from 'three'
import {crown} from '../model/layout'
import {pitched} from '../model/profile'
import {topology} from '../model/geodesic'
import {domeCourses,domeGrid,slopes,pavilion} from '../model/envelope'
import {clamp,distance,hash,mix,next,normal,random,type P} from '../model/math'
import {buildAt, type LifeState} from '../model/lifetime'
import {displaced,floorClearance,supportField} from '../model/settlement'
import {roofFlex,tipPoint} from './lifetime'
import type {Building} from '../model/generate'

export const layers=['Off','Rooms','Windows','Props','Access'] as const
export type Layer=typeof layers[number]
export type PlanOverlay=boolean|'outline'
export const ink=['#4f77fb','#fb6741','#0cad91','#be59d9','#d69515','#117da5']
// Definitions stay in the original house coordinates, like the timber batch.
// Sample roof spans between joints so a ridge can bow between its end points.
export function volumePose(b:Building,room:LifeState['rooms'][number],seed:number,removal:number){
  const f=b.layout.frames.get(room.id)!,r=f.region,field=supportField(f)
  const scar=random(hash(seed,room.id))()*Math.PI*2
  const ground=b.layout.ground
  function floor(p:P){
    const q=displaced(f,field,room,p,true)
    q[1]=Math.max(q[1],ground(q[0],q[2])+floorClearance)
    return q
  }
  function roof(p:P){
    const q=displaced(f,field,room,p)
    const [u,h,v]=f.toLocal(p),w=field(u,h,v)
    const interior=clamp(1-w.a-w.b)
    q[1]-=room.sag*roofFlex(u,h,v,r.span,r.depth,scar,interior)
    if(removal>=.125){
      const rise=Math.max(0,room.rooftop?p[1]-ground(p[0],p[2]):h*f.matrix.elements[5])
      tipPoint(q,0,p[0],q[1],p[2],rise,room.direction,true,interior,removal,ground)
    }
    return q
  }
  function path(points:P[],loop=false){
    const result:P[]=[]
    for(let j=0;j<points.length;j++){
      const p=points[j]
      result.push(roof(p))
      if(!loop&&j===points.length-1)break
      const next=points[(j+1)%points.length]
      const steps=Math.ceil(distance(p,next)/.32)
      for(let k=1;k<steps;k++)result.push(roof(mix(p,next,k/steps)))
    }
    return result
  }
  return {floor,roof,path,wall:(p:P)=>displaced(f,field,room,p),standing:removal<.25&&!room.collapse}
}

// A brief construction drawing. Project the envelope once per logical edge
// and draw the vertex handles in screen space, independent of room scale.
const outlineInk=['#2088ff','#ff3833','#00ee38','#ffe000']
function drawPlanOutline(g:CanvasRenderingContext2D,b:Building,project:(p:P)=>[number,number],view:Matrix4,px:number,mode:'outline'|'supports'|'wires'){
  const wires=mode==='wires'
  const e=view.elements,eye=new Vector3(e[2],e[6],e[10]).normalize()
  const dir=new Vector3(),inner=new Vector3()
  const ring=(points:P[])=>points.length<=10?points:Array.from({length:8},(_,i)=>{
    const t=i*points.length/8,j=Math.floor(t)
    return mix(points[j],next(points,j),t-j)
  })
  g.save()
  g.lineWidth=1.5*px
  g.lineCap='butt'
  g.lineJoin='miter'
  g.setLineDash([])
  g.globalAlpha=1
  b.layout.active.forEach((f,i)=>{
    const r=f.region,base=ring(f.base),rim=ring(crown(r))
    const vertices=new Map<string,[number,number]>()
    const point=(p:P)=>{
      const [x,y]=project(p)
      const key=Math.round(x/px)+','+Math.round(y/px)
      vertices.set(key,[x,y])
      return [x,y] as const
    }
    const path=(pts:P[],closed=false)=>{
      pts.forEach((p,j)=>j?g.lineTo(...point(p)):g.moveTo(...point(p)))
      if(closed)g.closePath()
    }
    // Wind the projected faces alike so the far wall and roof cannot
    // double the tint behind the frame. Keep the edge path separate.
    const faces=wires?undefined:new Path2D()
    const face=(points:P[])=>{
      if(!faces)return
      const xy=points.map(project)
      const area=xy.reduce((sum,[x,y],j)=>{
        const [u,v]=next(xy,j)
        return sum+x*v-y*u
      },0)
      if(area<0)xy.reverse()
      xy.forEach(([x,y],j)=>j?faces.lineTo(x,y):faces.moveTo(x,y))
      faces.closePath()
    }
    g.strokeStyle=g.fillStyle=outlineInk[i%outlineInk.length]
    g.beginPath()
    if(mode!=='outline'){
      // Draw the piles and their landings with smaller corner markers.
      for(const {id,foot,head} of b.space.supports){
        if(id!==r.id)continue
        path(foot,true)
        path(head,true)
        face(foot)
        face(head)
        foot.forEach((p,j)=>{
          path([p,head[j]])
          face([p,next(foot,j),next(head,j),head[j]])
        })
      }
      g.globalAlpha=wires?1:.73
      g.stroke()
      for(const [x,y] of vertices.values())g.fillRect(x-1.5*px,y-1.5*px,3*px,3*px)
      vertices.clear()
      g.beginPath()
    }
    path(base,true)
    face(base)
    const panels=pitched(r)||r.roof==='flat'?slopes(r,rim).panels:[]
    const corners=panels.flat()
    // Project each roof edge down to the floor, including split gables.
    for(const panel of panels.length?panels:[rim]){
      const upper=panel.map(f.toWorld)
      const lower=panel.map(([x,,z])=>f.toWorld([x/(1+r.flare),0,z/(1+r.flare)]))
      face(upper)
      upper.forEach((p,j)=>face([p,next(upper,j),next(lower,j),lower[j]]))
    }
    if(panels.length){
      for(const panel of panels)path(panel.map(f.toWorld),true)
    }else{
      path(rim.map(f.toWorld),true)
      // Keep just the silhouette of round roofs instead of tessellating the dome.
      if(r.roof==='dome'){
        const {shoulder,peak}=domeCourses(r,rim)
        const ribs=rim.map((p,j)=>[p,shoulder[j],peak].map(f.toWorld)).filter((_,j)=>j%2===0)
        ribs.forEach((rib,j)=>{
          path(rib)
          const neighbor=next(ribs,j)
          face([...rib,neighbor[1],neighbor[0]])
        })
      }else if(r.roof!=='none'){
        const {peak}=pavilion(r,rim)
        rim.forEach((p,j)=>{
          const q=next(rim,j)
          path([p,peak(p)].map(f.toWorld))
          face([p,q,peak(q),peak(p)].map(f.toWorld))
        })
      }
    }
    rim.forEach((p,j)=>{
      const eave=corners.find(q=>Math.abs(p[0]-q[0])+Math.abs(p[2]-q[2])<1e-5)??p
      path([base[j],f.toWorld(eave)])
    })
    if(faces){
      g.globalAlpha=.05
      g.fill(faces)
    }
    // Slice each opening at its wall. Omit traffic clearance, the rear
    // façade and all furnishing/prop bounds.
    for(const v of b.space.volumes){
      if(v.id!==r.id||(v.kind!=='door'&&v.kind!=='window')||v.wallT===undefined)continue
      const n=v.points.length/2,t=v.wallT
      dir.fromArray(v.points[n]).sub(inner.fromArray(v.points[0]))
      if(dir.normalize().dot(eye)<.16)continue
      const opening=ring(v.points.slice(0,n).map((p,k)=>mix(p,v.points[n+k],t)))
      path(opening,true)
      if(wires)continue
      const pane=new Path2D()
      opening.forEach((p,j)=>j?pane.lineTo(...project(p)):pane.moveTo(...project(p)))
      g.fill(pane)
    }
    g.globalAlpha=wires?1:.85
    g.stroke()
    g.globalAlpha=1
    for(const [x,y] of vertices.values())g.fillRect(Math.round(x-2.5*px),Math.round(y-2.5*px),5*px,5*px)
  })
  g.restore()
}

// The third panel is the same plan overlay on an empty canvas. Cache its
// projection while the only motion in the study is foliage and smoke.
export function volumePanel(canvas:HTMLCanvasElement,camera:Camera,wires=false){
  const projection=new Matrix4(),last=new Matrix4()
  let previous:Building|undefined
  return (b:Building,house:Matrix4)=>{
    projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(house)
    const d=devicePixelRatio
    if(b===previous&&last.equals(projection)&&canvas.width===Math.round(canvas.clientWidth*d)
      &&canvas.height===Math.round(canvas.clientHeight*d))return
    previous=b
    last.copy(projection)
    drawVolumes(canvas,camera,b,'Rooms',house,undefined,0,false,false,wires?'wires':'supports')
  }
}

/** Draw from the actual solver points after each camera update. Keeping
 * this in a separate canvas leaves glTF, PNG and glass captures clean. */
export function drawVolumes(el:HTMLCanvasElement,camera:Camera,b:Building,layer:Layer,house?:Matrix4,life?:LifeState,seed=0,seams=false,filled=false,preview:PlanOverlay|'supports'|'wires'=false){
  const g=el.getContext('2d')!
  const halo=filled?(getComputedStyle(el).getPropertyValue('--grid-gray').trim()||'#575757'):'#fff'
  const w=el.clientWidth,h=el.clientHeight,d=devicePixelRatio
  if(el.width!==Math.round(w*d)||el.height!==Math.round(h*d)){el.width=Math.round(w*d);el.height=Math.round(h*d)}
  g.setTransform(d,0,0,d,0,0)
  g.clearRect(0,0,w,h)
  if(layer==='Off'&&!seams)return
  const matrix=new Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
  if(house)matrix.multiply(house)
  const q=new Vector3()
  const project=(p:P):[number,number]=>{
    q.fromArray(p).applyMatrix4(matrix)
    return [(1+q.x)*w/2,(1-q.y)*h/2]
  }
  if(typeof preview==='string'){
    const view=camera.matrixWorldInverse.clone()
    if(house)view.multiply(house)
    return drawPlanOutline(g,b,project,view,1,preview)
  }
  g.lineJoin='round';g.lineCap='round'
  function line(path:P[],width:number,alpha:number,loop=false,fill=0,dash=false){
    g.beginPath()
    path.forEach((p,i)=>i?g.lineTo(...project(p)):g.moveTo(...project(p)))
    if(loop)g.closePath()
    if(fill){g.globalAlpha=fill;g.fill()}
    g.setLineDash(dash?[3,4]:[])
    if(house){
      g.save()
      g.globalAlpha=alpha*.78;g.strokeStyle=halo;g.lineWidth=width+1.7;g.stroke()
      g.restore()
    }
    g.globalAlpha=alpha;g.lineWidth=width;g.stroke()
  }
  // Draw translucent faces underneath all of the drafting lines. A
  // change in tint across a corner keeps overlapping rooms legible.
  function face(path:P[]){
    if(path.length<3)return
    const [x,y,z]=normal(path)
    g.save()
    g.globalCompositeOperation='destination-over'
    const facing=Math.abs(x*.7+y*.64+z*.31)
    g.globalAlpha=preview?.155+.19*facing:.07+.12*facing
    g.beginPath()
    path.forEach((p,i)=>i?g.lineTo(...project(p)):g.moveTo(...project(p)))
    g.closePath()
    g.fill()
    g.restore()
  }
  const top=Math.abs(camera.matrixWorld.elements[9])>.99
  const poses=new Map(life?.rooms.map(room=>[room.id,volumePose(b,room,seed,life.removal)]))
  if(layer!=='Off')b.layout.active.forEach((f,i)=>{
    const color=ink[i%ink.length]
    g.strokeStyle=g.fillStyle=color
    const r=f.region
    if(layer!=='Rooms'){
      for(const v of b.space.volumes){
        if(v.id!==r.id||!(layer==='Access'?v.kind==='door'||v.kind==='passage':layer==='Props'?v.kind==='prop':v.kind==='window'))continue
        const half=v.points.length/2
        const ring=(k:number)=>v.kind==='prop'&&v.key!=='chimney'?[0,1,3,2].map(j=>v.points[k+j]):v.points.slice(k,k+half)
        const a=ring(0),outer=ring(half)
        line(a,1.1,.66,true)
        for(let j=0;j<a.length;j++)line([a[j],outer[j]],1,.55)
        line(outer,1.85,1,true,.18)
      }
      return
    }
    const pose=poses.get(r.id)
    const state=life?.rooms.find(room=>room.id===r.id)
    if(filled&&!preview&&state&&state.built<buildAt.Footings)return
    const base=pose?f.base.map(pose.floor):f.base
    if(filled&&pose?.standing&&state&&(preview||state.built>=buildAt.Windows)){
      // Openings use the solver's actual clearance volumes, including
      // circular windows, corner returns and the entry's landing depth.
      for(const v of b.space.volumes){
        if(v.id!==r.id||v.kind==='passage'||v.key.includes(':support'))continue
        if(!preview&&v.kind==='prop'&&state.built<buildAt.Details)continue
        const half=v.points.length/2
        // Some props store corners in rows, others in perimeter order.
        // Match both rings so the faces never cross at a diagonal.
        const rowOrder=v.kind==='prop'&&half===4&&
          distance(v.points[0],v.points[3])>distance(v.points[0],v.points[2])
        const ring=(k:number)=>rowOrder?[0,1,3,2].map(j=>v.points[k+j]):v.points.slice(k,k+half)
        const inner=ring(0).map(pose.wall)
        const outer=ring(half).map(pose.wall)
        g.save()
        g.setLineDash([])
        for(const ring of [inner,outer]){
          g.beginPath()
          ring.forEach((p,i)=>i?g.lineTo(...project(p)):g.moveTo(...project(p)))
          g.closePath()
          g.globalAlpha=.09;g.fill()
          g.globalAlpha=.72;g.lineWidth=.95;g.stroke()
        }
        g.beginPath()
        for(let j=0;j<half;j+=Math.max(1,Math.ceil(half/6))){
          g.moveTo(...project(inner[j]));g.lineTo(...project(outer[j]))
        }
        g.globalAlpha=.48;g.stroke()
        g.restore()
      }
    }
    const surface=(points:P[])=>{
      const world=points.map(f.toWorld)
      face(pose?pose.path(world,true):world)
    }
    const roofLine=(path:P[],width:number,alpha:number,loop=false)=>
      line(pose?pose.path(path,loop):path,width,alpha,loop)
    if(!top&&(!pose||pose.standing)){
      const rim=crown(r),draw=(p:P[])=>roofLine(p.map(f.toWorld),1.2,.88,true)
      const facets=pitched(r)||r.roof==='flat'?slopes(r,rim).panels:[]
      const corners=facets.flat()
      if(filled){
        facets.forEach(surface)
        // Include ridge vertices along the end walls, also on asymmetric
        // gables and clerestories. Use the same sag profile as the wires.
        for(const [j,a] of rim.entries()){
          const b=next(rim,j),dx=b[0]-a[0],dz=b[2]-a[2]
          const t=(p:P)=>((p[0]-a[0])*dx+(p[2]-a[2])*dz)/(dx*dx+dz*dz)
          const edge=corners.filter(p=>Math.abs((p[0]-a[0])*dz-(p[2]-a[2])*dx)<1e-5&&t(p)>=-1e-5&&t(p)<=1.00001).sort((p,q)=>t(p)-t(q))
          const points=(edge.length?edge:[a,b]).map(f.toWorld)
          face([next(base,j),base[j],...(pose?pose.path(points):points)])
        }
      }
      if(facets.length)facets.forEach(draw)
      else draw(rim)
      for(const [j,p] of rim.entries()) {
        const end=corners.find(v=>Math.abs(v[0]-p[0])+Math.abs(v[2]-p[2])<1e-5)??p
        const eave=f.toWorld(end)
        line([base[j],pose?pose.roof(eave):eave],1.2,.78,false,0,true)
      }
      if(r.roof==='dome'){
        const {belt,cap,shoulder,peak}=domeCourses(r,rim)
        if(r.shell==='crowned'){
          if(filled){
            const rings=[rim,belt,shoulder,cap]
            for(const [k,ring] of rings.entries()){
              const upper=rings[k+1]
              ring.forEach((p,j)=>surface(upper?[p,next(ring,j),next(upper,j),upper[j]]:[p,next(ring,j),peak]))
            }
          }
          for(const ring of [belt,shoulder,cap])roofLine(ring.map(f.toWorld),1,.65,true)
          for(let j=0;j<rim.length;j+=Math.ceil(rim.length/5))
            roofLine([rim[j],belt[j],shoulder[j],cap[j],peak].map(f.toWorld),1.1,.75)
        }else{
          const points=domeGrid(r,peak).map(f.toWorld)
          const triangles=topology(r.shell).faces
          if(filled)for(const ids of triangles){
            const tri=ids.map(j=>points[j])
            face(pose?pose.path(tri,true):tri)
          }
          for(const face of triangles){
            for(let j=0;j<3;j++){
              const a=face[j],b=face[(j+1)%3]
              if(a<b)roofLine([points[a],points[b]],.92,.65)
            }
          }
        }
      }else if(!facets.length&&r.roof!=='none'){
        const {peak}=pavilion(r,rim)
        if(filled)rim.forEach((p,j)=>{
          const q=next(rim,j)
          surface([p,q,peak(q),peak(p)])
        })
        for(const p of rim)roofLine([f.toWorld(p),f.toWorld(peak(p))],1.1,.76)
      }
    }
    line(base,2.1,1,true,top?.21:.105)
    g.setLineDash([])
    for(const p of base){
      g.beginPath();g.arc(...project(p),2.5,0,Math.PI*2)
      g.fillStyle=halo;g.fill();g.lineWidth=1.5;g.stroke()
    }
  })
  // The first room owns the flashing. The line follows that roof even
  // when a second room settles away from the original cut.
  if(seams)for(const seam of b.seams){
    const [owner,neighbor]=seam.rooms,pose=poses.get(owner)
    if(pose?.standing===false||poses.get(neighbor)?.standing===false)continue
    const path=[seam.a,seam.b]
    g.strokeStyle='#e00064'
    line(pose?pose.path(path):path,2.6,1)
  }
}
