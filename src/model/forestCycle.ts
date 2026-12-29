import {random} from './math'

type Root={x:number,z:number}
export type TreeLife={birth:number,span:number}

// Time is measured in cabin lifetimes. Each root is a permanent mesh slot.
// A natural death leaves the cut root in place. A new floor clears it for good.
export const stumpLifetimes=2.25
export function forestCycle(roots:Root[],seed:number){
  const rnd=random(seed,'forest succession')
  const life:TreeLife[]=roots.map(()=>({birth:-10,span:0}))
  const visible=roots.map(()=>false),stumps=roots.map(()=>false)
  // Start partway through a generation, with trees of different ages.
  let next=-2.4
  function advance(time:number,available:boolean[]){
    const standing:number[]=[]
    let changed=false
    for(const [i,tree] of life.entries()){
      const end=tree.birth+tree.span
      if(stumps[i]&&(!available[i]||time>=end+stumpLifetimes)){
        stumps[i]=false
        changed=true
      }
      if(!visible[i])continue
      if(!available[i]||time>=end){
        visible[i]=false
        stumps[i]=available[i]&&time<end+stumpLifetimes
        changed=true
      }else standing.push(i)
    }
    while(standing.length<8&&(next<=time||standing.length<5)){
      let best=-1,score=-Infinity
      for(const [i,root] of roots.entries()){
        if(!available[i]||visible[i]||stumps[i])continue
        let space=3
        for(const j of standing)space=Math.min(space,Math.hypot(root.x-roots[j].x,root.z-roots[j].z))
        const rested=time-life[i].birth-life[i].span
        const rank=space+2*rnd()+Math.min(1,rested-stumpLifetimes)
        if(rank>score){score=rank;best=i}
      }
      if(best<0)break
      const tree=life[best]
      tree.birth=Math.min(time,next)
      tree.span=2.05+.75*rnd()
      next=tree.birth+.34+.17*rnd()
      if(tree.birth+tree.span<=time)continue
      visible[best]=true
      standing.push(best)
      changed=true
    }
    // Never accumulate missed births while the grove is full.
    if(next<time)next=time
    return changed
  }
  return {life,visible,stumps,advance}
}
