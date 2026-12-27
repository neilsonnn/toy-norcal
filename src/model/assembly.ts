import { stages, type Batch } from './joinery'

/** Preserve the recipe's part order for export and selection. The viewport
 * draws a prefix of this stage-sorted index with no per-component draw calls. */
export function stageIndex(batch:Batch) {
  const index=batch.count>=65535?new Uint32Array(batch.count):new Uint16Array(batch.count)
  let write=0
  const stops=stages.map(stage=>{
    for(const segment of batch.ranges)if(segment.stage===stage){
      const end=segment.start+segment.count
      for(let i=segment.start;i<end;i++)index[write++]=i
    }
    return write
  })
  return {index,stops}
}
