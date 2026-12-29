import type { Carpenter } from '../joinery'
import type { Design } from '../recipe'
import { roost, finishRoost, roofRoost } from './roosts'
import { garden, finishGarden } from './garden'
import { dome, finishDome, roofDome } from './dome'
import { tower, finishTower } from './tower'
import { coop, finishCoop } from './coop'
import { lantern, finishLantern, roofLantern } from './lantern'
import { tank, finishRound } from './round'
import { pyramid, finishPyramid, raisePyramid } from './pyramid'

type Study = {
  design: Design
  finish: (c:Carpenter)=>void
  roof?: (c:Carpenter)=>boolean
}

// Keep the design and its special joinery together. Ordinary
// generated designs may share a seed, so the name must also match.
const studies:Study[]=[
  { design: roost, finish: finishRoost, roof: roofRoost },
  { design: garden, finish: finishGarden },
  { design: dome, finish: finishDome, roof: roofDome },
  { design: tower, finish: finishTower },
  { design: coop, finish: finishCoop },
  { design: lantern, finish: finishLantern, roof: roofLantern },
  { design: tank, finish: finishRound },
  { design: pyramid, finish: finishPyramid, roof: raisePyramid },
]

// Ease the lean before resolving the attachments so the sills stay joined.
// Keep the uneven roof cuts and later settlement independent of this angle.
const lean=.48
export const heroDesigns=studies.map(({design})=>({
  ...design,
  parts:design.parts.map(r=>({...r,roll:r.roll*lean,pitch:r.pitch*lean})),
}))
export function studyFor(d:Design) {
  return studies.find(({design})=>d.seed===design.seed && d.name===design.name)
}
