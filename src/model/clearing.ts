import type { Design } from './recipe'
import { type Layout } from './layout'
import type { Rock } from './joinery'
import { clearWalks, walks } from './access'
import { clamp, lerp, random, tau } from './math'
import type { Placement } from '../autoroad/layout'
import type { GroundPlant } from '../autoroad/groundcover'

export const blocks=['02','05','09','03','10','12','04','06','08','14']
export const chips=['Rocks_Square_s_03','Rock_Blocks_s_02','Rocks_Square_s_04','Rock_Blocks_s_03']
// Stock height in the packed meshes. Use the full branch structure even
// for a smaller tree close to the camera.
export function canopy(pine:boolean,height:number){
  return pine?{name:'Pine_B_XL1',scale:height/33.79}:{name:'Broadleaf_XL1',scale:height/19.41}
}

export function clearing(d:Design,layout:Layout){
  const l=d.lot,{min,max,center,size}=layout.box
  const rnd=random(d.seed,'clearing')
  const trees:Placement[]=[],stones:Rock[]=[],plants:GroundPlant[]=[]
  const H=layout.ground,paths=walks(layout)
  const radius=Math.max(size[0],size[2])
  const height=clamp(5.83+radius*0.473,6.3,13.7)
  const grow=(x:number,z:number,count:number,scale:number)=>{
    for(let i=0;i<count;i++) {
      const a=tau*rnd(),r=rnd()**0.76*1.11
      const {x:u,z:v}=clearWalks(paths,x+r*Math.sin(a),z+r*Math.cos(a),i%5===0?0.93:0.68)
      plants.push({name:i%5===0?'fern':i%3===0?'tuft':'grass',x:u,z:v,y:H(u,v)-0.022,
        size:scale*(0.372+rnd()*0.747),yaw:tau*rnd()})
    }
  }
  const stand=random(d.seed,'planting')
  const mirrored=stand()<0.5
  const gaps=stand()
  const oakLeft=stand()<0.5
  for(let i=0;i<l.trees;i++){
    const back=i>=6 || (i===2&&gaps>0.29) || i===4
    const left=(i%2===0)!==mirrored
    const spacing=1.57+stand()*1.48
    let x=back?lerp(min[0]-1,max[0]+1,stand()):left?min[0]-spacing:max[0]+spacing
    // Place trunks on the visible silhouette and avoid burying the front door.
    let z=back?min[2]-1.45-stand()*1.91:left?lerp(min[2]+0.74,max[2]+0.93,stand()):lerp(min[2]-1.65,center[2]-0.28,stand())
    if(i>=2&&!back)z=left?min[2]-0.61:min[2]-2.87
    if(!back && !left)z=Math.min(z,min[2]-0.65-(i>1?1.67:0))
    if(!back && left)z=Math.max(z,center[2]+0.22)
    ;({x,z}=clearWalks(paths,x,z,1.27))
    const pine=l.species==='pines'||(l.species==='mixed'&&((i<2&&left!==oakLeft&&gaps>0.265)||i>=2&&stand()<0.69))
    const big=pine&&(i<2?stand()<0.79:stand()<0.411)
    const tall=height*(big?1.124:pine?.96:.78+.09*rnd())*(.73+.43*stand())*(i>2?.84:1)
    trees.push({x,z,y:H(x,z)-.06,yaw:rnd()*tau,...canopy(pine,tall)})
    grow(x,z,l.ferns?4:0,0.93)
  }
  const scatter=(i:number)=>{
    const side=i%4
    const a=rnd(),offset=0.59+rnd()*1.347
    const x=side===0?min[0]-offset:side===2?max[0]+offset:lerp(min[0]-0.091,max[0]+0.09,a)
    const z=side===1?max[2]+offset:side===3?min[2]-offset:lerp(min[2],max[2],a)
    return {x,z}
  }
  const rubble=random(d.seed,'rock')
  for(let i=0;i<l.stones;i++) {
    const {x,z}=scatter(i)
    const k=(i%4===1?0.63:1)*(0.6+rubble()*0.704)
    const n=Math.round(5+8*rubble())
    for(let j=0;j<n;j++){
      const a=tau*rubble(),r=(0.11+1.11*rubble())*k
      const s=j===0?k:j<=2?k*(0.213+0.37*rubble()):0.126+0.213*rubble()
      const {x:u,z:v}=clearWalks(paths,x+r*Math.cos(a),z+r*Math.sin(a),0.69+s*0.59)
      const h=s*(j<2?0.395+0.34*rubble():0.316+0.29*rubble())
      const type=j<=2?'Rock_Block_m_'+blocks[Math.floor(rubble()*blocks.length)]:chips[Math.floor(rubble()*chips.length)]
      stones.push({type,id:'',p:[u,H(u,v)-h*0.264,v],size:[s,h,s*(0.61+0.32*rubble())],yaw:tau*rubble()})
    }
    if(l.ferns) grow(x,z,3,0.74)
  }
  for(let i=0;i<l.ferns;i++){
    const {x,z}=scatter(i)
    grow(x,z,4+Math.round(rnd()*4),0.68+rnd()*0.66)
  }
  return {trees,stones,plants}
}
