import {Matrix4, Vector3, type Camera} from 'three'
import {subtractStock} from '../model/convex'
import {visibleRoofRuns} from '../model/roofSeams'
import {crown} from '../model/layout'
import {pitched} from '../model/profile'
import {topology} from '../model/geodesic'
import {domeCourses,domeGrid,slopes,pavilion} from '../model/envelope'
import {bounds,clamp,distance,dot,hash,mix,next,normal,random,type P} from '../model/math'
import {buildAt, type LifeState} from '../model/lifetime'
import {displaced,floorClearance,supportField} from '../model/settlement'
import {roofFlex,tipPoint} from './lifetime'
import {localTime,wireAccent,type AssemblyOverlay,type AssemblyPart} from './assembly'
import {hiddenLines} from './hiddenLines'
import type {Building} from '../model/generate'

export const layers=['Off','Rooms','Windows','Props','Access'] as const
export type Layer=typeof layers[number]
export type PlanOverlay=boolean|'outline'|AssemblyOverlay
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
type OutlineMode='outline'|'supports'|'wires'|'all-wires'
const outlineInk=['#2088ff','#ff3833','#00ee38','#ffe000']
function drawPlanOutline(g:CanvasRenderingContext2D,b:Building,project:(p:P)=>[number,number],view:Matrix4,px:number,mode:OutlineMode,animation?:AssemblyOverlay,life?:LifeState,seed=0,primary=false){
  const wires=mode==='wires'||mode==='all-wires'
  const e=view.elements,eye=new Vector3(e[2],e[6],e[10]).normalize()
  const dir=new Vector3(),inner=new Vector3()
  const occlusion=mode==='wires'?hiddenLines():undefined
  const depth=eye.toArray() as P
  const screen=(p:P):P=>[...project(p),dot(p,depth)]
  // Collect all rooms before drawing the overlay, regardless of build order.
  type Path={points:P[];closed:boolean}
  const passes:{color:string;small:boolean;paths:Path[];accent:number}[]=[]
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
  function stroke(color:string,small:boolean,paths:Path[],accent=0){
    const vertices=new Map<string,[number,number]>()
    const mark=([x,y]:P)=>vertices.set(Math.round(x/px)+','+Math.round(y/px),[x,y])
    g.strokeStyle=g.fillStyle=color
    g.beginPath()
    for(const path of paths){
      const points=path.points.map(screen)
      if(!occlusion){
        points.forEach((p,j)=>{
          mark(p)
          if(j)g.lineTo(p[0],p[1])
          else g.moveTo(p[0],p[1])
        })
        if(path.closed)g.closePath()
        continue
      }
      for(let j=0;j<points.length-(path.closed?0:1);j++){
        const a=points[j],b=next(points,j)
        occlusion.visible(a,b,(start,end)=>{
          g.moveTo(start[0],start[1]);g.lineTo(end[0],end[1])
          // Don't place handles on the cut ends of an edge.
          if(start===a)mark(a)
          if(end===b)mark(b)
        })
      }
    }
    g.globalAlpha=accent||(wires?1:small?.73:.85)
    g.stroke()
    if(!small&&!accent)g.globalAlpha=1
    for(const [x,y] of vertices.values()){
      if(small)g.fillRect(x-1.5*px,y-1.5*px,3*px,3*px)
      else g.fillRect(Math.round(x-2.5*px),Math.round(y-2.5*px),5*px,5*px)
    }
  }
  b.layout.active.forEach((f,i)=>{
    if(life?.removal===1)return
    const t=animation?localTime(animation.seconds,i):Infinity
    const room=life?.rooms.find(item=>item.id===f.region.id)
    const pose=room&&life?volumePose(b,room,seed,life.removal):undefined
    const roof=pose?(p:P)=>pose.roof(f.toWorld(p)):f.toWorld
    const floor=pose?(p:P)=>pose.floor(f.toWorld(p)):f.toWorld
    const r=f.region
    // The model already contains the animated dimensions and placement.
    // Never transform the plan a second time, including the cut openings.
    const contour=animation?(p:P[])=>p:ring
    const base=contour(pose?f.base.map(pose.floor):f.base),rim=contour(crown(r))
    const color=animation&&!primary?'#fff':outlineInk[i%outlineInk.length]
    let paths:Path[]=[]
    const path=(points:P[],closed=false)=>paths.push({points,closed})
    function flush(small:boolean,part:AssemblyPart='walls'){
      if(!paths.length)return
      if(occlusion)passes.push({color,small,paths,accent:animation?wireAccent(t,part):0})
      else stroke(color,small,paths)
      paths=[]
    }
    // Wind the projected faces alike so the far wall and roof cannot
    // double the tint behind the frame. Keep the edge path separate.
    const faces=wires?undefined:new Path2D()
    const face=(points:P[])=>{
      occlusion?.face(points.map(screen))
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
    g.fillStyle=color
    function prism(start:P[],end:P[]){
      path(start,true)
      path(end,true)
      face(start)
      face(end)
      start.forEach((p,j)=>{
        path([p,end[j]])
        face([p,next(start,j),next(end,j),end[j]])
      })
    }
    if(!animation&&mode!=='outline'){
      for(const support of b.space.supports){
        if(support.id!==r.id)continue
        prism(support.foot,support.head)
      }
      flush(true)
    }
    path(base,true)
    face(base)
    if(animation)flush(false,'floor')
    if(t<.19||(pose&&!pose.standing))return
    const panels=pitched(r)||r.roof==='flat'?slopes(r,rim).panels:[]
    const corners=panels.flat()
    // Terminate the white plan on the same wall that stops the boards.
    // Only the roof changes. The volume and its editable floor stay intact.
    const stops=animation&&!animation.wallsOnly?b.space.rooms[i].stops:[]
    const clipped=(poly:P[])=>stops.length?subtractStock([poly],bounds(poly),stops,false).flat():[poly]
    // Project each roof edge down to the floor, including split gables.
    for(const panel of panels.length?panels:[rim]){
      const upper=panel.map(roof)
      const lower=panel.map(([x,,z])=>floor([x/(1+r.flare),0,z/(1+r.flare)]))
      if(!animation?.wallsOnly)clipped(upper).forEach(face)
      upper.forEach((p,j)=>{
        const q=next(upper,j)
        // The two halves of a gable share a ridge. It isn't a wall edge.
        if(animation?.wallsOnly){
          const a=panel[j],b=next(panel,j)
          const shared=panels.some(other=>other!==panel&&[a,b].every(v=>
            other.some(w=>Math.abs(v[0]-w[0])+Math.abs(v[2]-w[2])<1e-5)))
          if(shared)return
          path([p,q])
        }
        face([p,q,next(lower,j),lower[j]])
      })
    }
    if(animation?.wallsOnly){
      flush(false,'walls')
    }else if(panels.length){
      const blockers=stops.map(cell=>({cell,ownsFlush:false}))
      for(const panel of panels){
        const points=panel.map(roof)
        if(!stops.length){path(points,true);continue}
        // Only trace real perimeter runs, never the extra edges introduced
        // by convex decomposition at a clipped corner.
        points.forEach((a,j)=>{
          for(const edge of visibleRoofRuns(a,next(points,j),[0,0,0],blockers))path(edge)
        })
      }
      if(stops.length)for(const seam of b.seams){
        if(seam.kind==='wall'&&seam.rooms[0]===r.id)path([seam.a,seam.b])
      }
    }else{
      path(rim.map(roof),true)
      // Unfold the generator's geodesic panels. Static overview drawings
      // retain the simplified silhouette, even for a dense four-frequency shell.
      if(animation&&r.roof==='dome'&&r.shell!=='crowned'){
        const grid=domeGrid(r,domeCourses(r,rim).peak).map(roof)
        const edges=new Set<number>()
        flush(false,'roof')
        for(const triangle of topology(r.shell).faces){
          face(triangle.map(j=>grid[j]))
          triangle.forEach((a,k)=>{
            const b=next(triangle,k),key=Math.min(a,b)*grid.length+Math.max(a,b)
            if(!edges.has(key))path([grid[a],grid[b]])
            edges.add(key)
          })
        }
        flush(true,'roof')
      }else if(r.roof==='dome'){
        const {shoulder,peak}=domeCourses(r,rim)
        const ribs=rim.map((p,j)=>[p,shoulder[j],peak].map(roof)).filter((_,j)=>animation||j%2===0)
        ribs.forEach((rib,j)=>{
          path(rib)
          const neighbor=next(ribs,j)
          if(!wires)face([...rib,neighbor[1],neighbor[0]])
        })
        if(occlusion)rim.forEach((p,j)=>{
          face([p,next(rim,j),next(shoulder,j),shoulder[j]].map(roof))
          face([shoulder[j],next(shoulder,j),peak].map(roof))
        })
      }else if(r.roof!=='none'){
        const {peak}=pavilion(r,rim)
        rim.forEach((p,j)=>{
          const q=next(rim,j)
          path([p,peak(p)].map(roof))
          face([p,q,peak(q),peak(p)].map(roof))
        })
      }
    }
    if(animation)flush(false,'roof')
    rim.forEach((p,j)=>{
      const eave=corners.find(q=>Math.abs(p[0]-q[0])+Math.abs(p[2]-q[2])<1e-5)??p
      path([base[j],roof(eave)])
    })
    if(faces){
      g.globalAlpha=.05
      g.fill(faces)
    }
    if(animation)flush(false,'walls')
    // Slice each opening at its wall. Only the unculled overlay shows both sides.
    for(const v of b.space.volumes){
      if(v.id!==r.id||(v.kind!=='door'&&v.kind!=='window')||v.wallT===undefined)continue
      const n=v.points.length/2,t=v.wallT
      dir.fromArray(v.points[n]).sub(inner.fromArray(v.points[0]))
      if(mode!=='all-wires'&&dir.normalize().dot(eye)<.16)continue
      const opening=ring(v.points.slice(0,n).map((p,k)=>mix(p,v.points[n+k],t)))
      path(pose?opening.map(pose.wall):opening,true)
      if(wires)continue
      const pane=new Path2D()
      opening.forEach((p,j)=>j?pane.lineTo(...project(p)):pane.moveTo(...project(p)))
      g.fill(pane)
    }
    flush(false,'openings')
  })
  for(const {color,small,paths} of passes)stroke(color,small,paths)
  if(animation){
    // Fade the complete drawing at once. Intersecting wires stay at 45%
    // and only the currently changing edges catch the extra light.
    g.save()
    g.globalCompositeOperation='destination-in'
    g.globalAlpha=animation.opacity*(primary?2:1)
    g.fillRect(0,0,g.canvas.width,g.canvas.height)
    g.restore()
    for(const {color,small,paths,accent} of passes){
      if(accent>0)stroke(color,small,paths,.92*accent)
    }
  }
  g.restore()
}

// The third panel is the same plan overlay on an empty canvas. Cache its
// projection while the only motion in the study is foliage and smoke.
export function volumePanel(canvas:HTMLCanvasElement,camera:Camera,wires=false){
  const projection=new Matrix4(),last=new Matrix4()
  const placement=new Matrix4()
  let previous:Building|undefined,cull=true
  function paint(b:Building){
    const mode=wires?(cull?'wires':'all-wires'):'supports'
    drawVolumes(canvas,camera,b,'Rooms',placement,undefined,0,false,false,mode)
  }
  function draw(b:Building,house:Matrix4){
    projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(house)
    const d=devicePixelRatio
    if(b===previous&&last.equals(projection)&&canvas.width===Math.round(canvas.clientWidth*d)
      &&canvas.height===Math.round(canvas.clientHeight*d))return
    previous=b
    last.copy(projection)
    placement.copy(house)
    paint(b)
  }
  draw.setCulling=(enabled:boolean)=>{
    if(!wires||cull===enabled)return
    cull=enabled
    // Refresh the cached overlay even when the house and camera are held.
    if(previous)paint(previous)
  }
  return draw
}

/** Draw from the actual solver points after each camera update. Keeping
 * this in a separate canvas leaves glTF, PNG and glass captures clean. */
export function drawVolumes(el:HTMLCanvasElement,camera:Camera,b:Building,layer:Layer,house?:Matrix4,life?:LifeState,seed=0,primary=false,filled=false,preview:PlanOverlay|OutlineMode=false){
  const g=el.getContext('2d')!
  const halo=filled?(getComputedStyle(el).getPropertyValue('--grid-gray').trim()||'#575757'):'#fff'
  const w=el.clientWidth,h=el.clientHeight,d=devicePixelRatio
  if(el.width!==Math.round(w*d)||el.height!==Math.round(h*d)){el.width=Math.round(w*d);el.height=Math.round(h*d)}
  g.setTransform(d,0,0,d,0,0)
  g.clearRect(0,0,w,h)
  if(layer==='Off')return
  const matrix=new Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
  if(house)matrix.multiply(house)
  const q=new Vector3()
  const project=(p:P):[number,number]=>{
    q.fromArray(p).applyMatrix4(matrix)
    return [(1+q.x)*w/2,(1-q.y)*h/2]
  }
  if(typeof preview==='string'||typeof preview==='object'){
    const view=camera.matrixWorldInverse.clone()
    if(house)view.multiply(house)
    if(typeof preview==='object')return drawPlanOutline(g,b,project,view,clamp(Math.min(w,h)/800,.94,1.95),'wires',preview,life,seed,primary)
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
  const colors=primary?outlineInk:ink
  b.layout.active.forEach((f,i)=>{
    const color=colors[i%colors.length]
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
}
