import { validPath, type P } from './math'

/** A serializable, metre-based graph. A child consumes the frame and
 * outline of one parent. Wall, roof, openings and foundation are independent. */
export const plans = ['rectangle', 'clipped', 'bay', 'octagon', 'round', 'polygon', 'custom'] as const
export const roofs = ['gable', 'cross', 'shed', 'lean', 'saltbox', 'hip', 'pyramid', 'folded', 'monitor', 'butterfly', 'dome', 'flat', 'none'] as const
export const shells = ['crowned','2V','3V','4V'] as const
export type Dome = typeof shells[number]
export const claddings = ['salvaged','lap', 'staves', 'shakes', 'batten', 'frame', 'open'] as const
export const skins = ['patchwork','shingle', 'boards', 'standing seam', 'rafters'] as const
export const lights = ['grid', 'pane', 'corner', 'ribbon', 'circle', 'diamond', 'triangle', 'lancet', 'salvage', 'greenhouse', 'none'] as const
export const passages = ['auto','wide','closed'] as const
export const rooms = ['auto','sitting','workshop','bedroom','empty'] as const
export const doors = ['plank', 'glazed', 'pair', 'opening', 'none'] as const
export const docks = ['free', 'front', 'right', 'back', 'left', 'above'] as const
export const decks = ['none', 'stoop', 'front', 'return', 'wrap', 'balcony'] as const
export const foundations = ['poles','timber', 'braced', 'splayed', 'stone', 'skids', 'none'] as const
export const fittings = ['none','offcuts','washline','cord', 'lantern', 'ladder', 'trellis', 'bench', 'clutter', 'chimes'] as const
export const access = ['steps', 'ladder', 'ramp', 'none'] as const
export const species = ['mixed', 'pines', 'oak'] as const
export const faces = ['front', 'right', 'back', 'left'] as const
export const familyNames = ['Cabins', 'Compounds', 'Lookouts', 'Round houses', 'Domes', 'Ruins'] as const
export type Family = typeof familyNames[number]
export type Dock = typeof docks[number]
export type Light = typeof lights[number]
export type Face = typeof faces[number]
export type Roof = typeof roofs[number]
export type Facade = {
  window: Light; width: number; height: number; sill: number; panes: number; offset: number; swing: number
  cladding: typeof claddings[number]; trim: number
}
export interface Region extends Facade {
  id: string
  name: string
  parent: string | null
  dock: Dock
  x: number
  y: number
  z: number
  turn: number
  roll: number
  pitch: number
  plan: typeof plans[number]
  sides: number
  span: number
  depth: number
  floors: number
  wall: number
  skew: number
  taper: number
  fall: number
  rough: number
  flare: number
  /** Relative offsets on a named shape, or normalized X/Z points on a custom outline. */
  corners:[number,number][]
  roof: Roof
  shell: Dome
  bulge:number
  cap:number
  cover: typeof skins[number]
  rise: number
  ridge: number
  eave: number
  skylights: number
  passage: typeof passages[number]
  room: typeof rooms[number]
  door: typeof doors[number]
  /** Fraction of the normal opening during a change of entrance. */
  doorScale?: number
  /** Reach of the handmade overhangs as the room slides away. */
  detailReach?: number
  entry: Face
  jamb: number
  other: Partial<Record<Face, Partial<Facade>>>
  deck: typeof decks[number]
  projection: number
  rail: boolean
  access: typeof access[number]
  foot: typeof foundations[number]
  spacing: number
  fitting: typeof fittings[number]
  stove: boolean
  /** Fixed roof penetration (fractions of span and depth) for moving additions. */
  movingFlue?: [number,number]
  wear: number
  loss: number
  gaps: number
  sag: number
  hidden: boolean
}
export function facadeSettings(r:Region,side?:Face):Facade{
  const {window,width,height,sill,panes,offset,swing,cladding,trim}=r
  return {window,width,height,sill,panes,offset,swing,cladding,trim,...(side?r.other[side]:undefined)}
}
export type Lot = {
  grade: number; aspect: number; trees: number; species: typeof species[number]
  stones: number; ferns: number; wind: number; light: number
}
export type Design = {
  version: 1; name: string; family: Family; note: string; sources: string[]
  seed: number; lot: Lot; parts: Region[]
}
export const lot: Lot = { grade: 6, aspect: 158, trees: 3, species: 'mixed', stones: 5, ferns: 6, wind: 1, light: 20 }

export const base: Region = {
  id: 'a', name: 'Main room', parent: null, dock: 'free', x: 0, y: 0.42, z: 0,
  turn: 0, roll: 0, pitch: 0, plan: 'rectangle', sides: 6, span: 3.61, depth: 3.16,
  floors: 1, wall: 2.22, skew:0, taper:0, fall:0, rough:0.76, corners:[], flare: 0, cladding: 'salvaged', roof: 'shed', shell: 'crowned', bulge: 0.077, cap: 0.411, cover: 'patchwork',
  rise: 0.91, ridge: 0, eave: 0.32, skylights: 0,
  window: 'grid', width: 0.65, height: 0.54, sill: 0.3, panes: 3, offset: 0, swing: 0, other: {},
  passage: 'auto', room: 'auto', door: 'plank', entry: 'front', jamb: -0.55, deck: 'none', projection: 0.78, rail: false,
  access: 'steps', foot: 'poles', spacing: 3.6, fitting: 'none', stove: false, trim: 0.62,
  wear: 0.59, loss: 0, gaps: 0, sag: 0, hidden: false,
}
export const modules = {
  Cabin: {},
  'Chicken coop': {span:2.91,depth:3.36,wall:2.02,roof:'shed',rise:0.87,window:'salvage',jamb:-0.68,skew:0.059,taper:-0.07,fall:-0.18,flare:0.039,stove:true,rough:0.89,fitting:'offcuts',y:0.87},
  'Lean-to': {span:1.68,depth:2.41,wall:1.78,roof:'shed',rise:0.461,window:'pane',width:0.56,offset:-0.36,cladding:'staves',cover:'boards',door:'none',skew:-0.116,taper:-0.125,fall:0.079,rough:0.9,fitting:'offcuts'},
  'Side room': { span: 2.17, depth: 2.75, wall: 2.09, roof: 'lean', rise: 0.78, window: 'pane', door: 'none', deck: 'none' },
  'Window bay': { plan: 'bay', span: 2.08, depth: 1.26, wall: 2.06, roof: 'hip', rise: 0.8, eave: 0.23, door: 'none', window: 'corner', deck: 'none', cladding: 'shakes' },
  'Tall monitor': { span: 2.15, depth: 1.65, wall: 0.97, roof: 'shed', rise: 0.74, door: 'none', window: 'ribbon', deck: 'none', foot: 'none' },
  'Water tank': { cover:'shingle',plan: 'round', span: 4.31, depth: 4.31, wall: 2.28, floors: 1, roof: 'pyramid', rise: 1.05, cladding: 'staves', window: 'lancet', deck: 'return', fitting: 'lantern' },
  'Octagonal studio': { cover:'boards',plan: 'octagon', span: 3.51, depth: 3.51, wall: 2.21, roof: 'folded', rise: 1.27, eave: 0.94, cladding: 'staves', window: 'pane', door: 'glazed', foot: 'splayed', deck: 'none', access: 'ladder', skylights: 1, y: 3.12 },
  'Geodesic dome': { plan: 'polygon', sides: 10, cover:'shingle',roof: 'dome', cladding: 'shakes', span: 5.87, depth: 5.87, wall: 0.46, rise: 3.24, window: 'triangle', door: 'none', deck: 'none', eave: 0.13, skylights: 3, foot: 'stone', stove: true },
  'A-frame': { roof: 'gable', span: 3.52, depth: 4.19, wall: 0.39, rise: 3.96, window: 'triangle', cladding: 'batten', cover: 'boards', eave: 0.28, skylights: 2, jamb: 0, door: 'glazed' },
  'Pyramid': { roof: 'pyramid', span: 4.31, depth: 4.31, wall: 0.425, rise: 4.61, window: 'none', door: 'none', eave: 0.21, deck: 'none', skylights: 3, cover: 'boards', foot: 'stone' },
  'Porch': { span: 2.86, depth: 1.39, cladding: 'frame', roof: 'lean', rise: 0.52, wall: 2.27, window: 'none', deck: 'none', door: 'none', fitting: 'lantern', cover: 'boards' },
  'Walkway': { span: 1.6, depth: 3.3, cladding: 'open', roof: 'none', wall: 0.85, window: 'none', door: 'none', deck: 'none', access: 'none' },
} satisfies Record<string, Partial<Region>>
export type ModuleName = keyof typeof modules
export const templates = Object.keys(modules) as ModuleName[]
export function section(id: string, type: ModuleName, changes: Partial<Region> = {}): Region {
  return { ...base, other: {}, name: type, ...modules[type], id, ...changes }
}
export function childrenOf(parts: Region[], id: string): Set<string> {
  const found = new Set([id])
  for (let n = 0; n < parts.length; n++) {
    const size = found.size
    for (const r of parts) if (r.parent && found.has(r.parent)) found.add(r.id)
    if (size === found.size) break
  }
  return found
}

export const limits = {
  x: [-20, 20], y: [-6, 12], z: [-20, 20], turn: [-180, 180], roll: [-45, 45], pitch: [-45, 45],
  skew:[-0.36,0.36], taper:[-0.33,0.33], fall:[-1.3,1.3], rough:[0,1],
  sides: [3, 16], span: [1.2, 14], depth: [1.2, 14], floors: [1, 4], wall: [0.16, 6], flare: [-0.36, 0.36],
  bulge: [-0.15,0.31], cap: [0.12,0.62], rise: [0.06, 8], ridge: [-0.75, 0.75], eave: [0.05, 1.9], skylights: [0, 8],
  width: [0.16, 0.98], height: [0.12, 0.95], sill: [0, 0.82], panes: [1, 8], offset: [-1, 1], swing: [0, 55],
  jamb: [-0.85, 0.85], projection: [0.42, 3.4], spacing: [1.1, 5], trim: [0, 1],
  wear: [0, 1], loss: [0, 1], gaps: [0, 1], sag: [0, 1],
  grade: [0, 38], aspect: [-180, 180], trees: [0, 12], stones: [0, 15], ferns: [0, 16],
  wind: [0, 2.5], light: [-180, 180],
} as const
export const choices = { plan: plans, roof: roofs, shell: shells, cladding: claddings, cover: skins, window: lights,
  passage: passages, room: rooms, door: doors, entry: faces, dock: docks, deck: decks, foot: foundations, fitting: fittings, access, species }
const intKeys = ['sides','floors','skylights','panes','trees','stones','ferns']
function checkObject<T extends object>(input: unknown, shape: T): T {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw Error('Expected a settings object.')
  const result = { ...shape }
  for (const [k, fallback] of Object.entries(shape)) {
    if (k === 'parent' || k === 'other' || k==='corners') continue
    const v = (input as Record<string, unknown>)[k] ?? fallback
    if (typeof v !== typeof fallback) throw Error('Invalid ' + k)
    if (typeof v === 'number') {
      const [a, b] = limits[k as keyof typeof limits]
      if (!Number.isFinite(v) || v < a || v > b || (intKeys.includes(k) && !Number.isInteger(v))) throw Error('Invalid ' + k)
    }
    const options: readonly string[] | undefined = choices[k as keyof typeof choices]
    if (typeof v === 'string' && (v.length > 90 || (options && !options.includes(v)))) throw Error('Unknown ' + k)
    Object.assign(result, { [k]: v })
  }
  return result
}
export const maxRegions = 18
export function readDesign(data: unknown): Design {
  if (!data || typeof data !== 'object') throw Error('Choose a NorCal recipe.')
  const d = data as Design
  if (d.version !== 1 || !Array.isArray(d.parts) || !d.parts.length || d.parts.length > maxRegions) throw Error('Invalid recipe or section count.')
  const ids = new Set<string>()
  const parts = d.parts.map(raw => {
    // Older recipes used glass as a continuous roof covering.
    const legacy = (raw?.cover as unknown) === 'glass'
    const r = checkObject(legacy ? {...raw, cover:raw.roof==='dome'?'shingle':'boards'} : raw, base)
    if (!/^[a-z0-9_-]{1,38}$/i.test(r.id) || ids.has(r.id)) throw Error('Each section needs a unique id.')
    ids.add(r.id)
    if (r.dock !== 'free') {
      if (!raw.parent || typeof raw.parent !== 'string') throw Error('Missing parent.')
      r.parent = raw.parent
    }
    if(raw.movingFlue!==undefined){
      const seat=raw.movingFlue
      if(!Array.isArray(seat)||seat.length!==2||seat.some(x=>!Number.isFinite(x)||Math.abs(x)>.5))throw Error('Invalid chimney position.')
      r.movingFlue=[seat[0],seat[1]]
    }
    r.corners=[]
    if(raw.corners!==undefined) {
      if(!Array.isArray(raw.corners)||raw.corners.length>20)throw Error('Invalid corner offsets.')
      for(const pair of raw.corners) {
        if(!Array.isArray(pair)||pair.length!==2||pair.some(x=>!Number.isFinite(x)||Math.abs(x)>(r.plan==='custom'?1.5:0.4)))throw Error('Invalid corner offsets.')
        r.corners.push([pair[0],pair[1]])
      }
    }
    if(r.plan==='custom') {
      const path=r.corners.map(([x,z]):P=>[x,0,z])
      if(path.length<3||path.length>10||!validPath(path,0.002,0.000001))throw Error('Expected a clockwise convex room outline with 3 to 10 corners.')
    }
    r.other = {}
    for (const side of faces) {
      const f = raw.other?.[side]
      if (!f) continue
      const valid = checkObject(f, facadeSettings(r))
      r.other[side] = Object.fromEntries(Object.entries(valid).filter(([k]) => Object.hasOwn(f, k)))
    }
    return r
  })
  for (const r of parts) {
    if (r.parent && (!ids.has(r.parent) || childrenOf(parts, r.id).has(r.parent))) throw Error('Circular or missing connection.')
  }
  if (!parts.some(p => !p.hidden && !p.parent)) throw Error('Show at least one root section.')
  if (!Number.isSafeInteger(d.seed) || d.seed < 0 || d.seed > 999999999) throw Error('Invalid seed.')
  return { version: 1, name: String(d.name || 'Untitled').slice(0, 80), seed: d.seed, parts, lot: checkObject(d.lot, lot),
    family: familyNames.includes(d.family) ? d.family : 'Cabins', note: String(d.note ?? '').slice(0, 500),
    sources: Array.isArray(d.sources) ? d.sources.filter(s => typeof s === 'string' && /^(24\d\d|pin-\d\d?|[a-z]+-[a-z]+)$/.test(s)).slice(0, 15) : [] }
}
