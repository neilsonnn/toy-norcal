import { describe, expect, it } from 'vitest'
import { compose } from '../src/model/compose'
import { familyNames, readDesign } from '../src/model/recipe'
import { resolve } from '../src/model/layout'
import { clearance } from '../src/model/siting'

describe('Automatic additions',()=>{
  for(const family of familyNames)it('keeps unrelated '+family+' wings apart',()=>{
    for(let n=0;n<32;n++){
      const design=readDesign(compose(family,7,n/31,53122+n))
      const floor=resolve(design).active.filter(f=>f.region.dock!=='above')
      for(let i=1;i<floor.length;i++) {
        const f=floor[i]
        for(const neighbour of floor.slice(0,i)){
          const clearanceXZ=clearance(f.base,neighbour.base)
          const message=family+' seed '+design.seed+' '+f.region.id+' vs '+neighbour.region.id
          if(neighbour.region.id===f.region.parent)expect(clearanceXZ,message).toBeLessThan(0.07)
          else expect(clearanceXZ,message).toBeGreaterThan(-0.01)
        }
      }
    }
  })
})
