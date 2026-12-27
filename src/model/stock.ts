import { clamp } from './math'

/** Saw a fixed run of stock from one datum. As the run grows, the offcut
 * at its far end absorbs the change. Interior joints never redistribute.
 * Limit the jig's travel so even adjacent opposite offsets can't cross. */
export function stockCuts(length:number,pitch:number,jitter:()=>number,margin=0.045) {
  const cuts=[0]
  for(let i=1;i*pitch<length+pitch;i++){
    const x=pitch*(i+clamp(jitter(),-0.35,0.35))
    if(x>length-margin)break
    cuts.push(x)
  }
  cuts.push(length)
  return cuts
}
