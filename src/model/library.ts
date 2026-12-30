import { heroDesigns } from './heroes'
import { independent } from './independent'
import { lot, section, type Design, type Family, type Lot, type ModuleName, type Region } from './recipe'

type Part = [ModuleName, string, Partial<Region>]
function study(name:string,family:Family,sources:string,note:string,seed:number,site:Partial<Lot>,...parts:Part[]):Design {
  return {version:1,name,family,note,seed,sources:sources.split(' '),lot:{...lot,...site},
    parts:parts.map(([type,label,p],i)=>{
      const docked=p.dock&&p.dock!=='free'
      return section(String.fromCharCode(97+i),type,{name:label,...(docked?{parent:'a',y:0}:{}),...p})
    })}
}
const C:ModuleName='Cabin', S:ModuleName='Side room', B:ModuleName='Window bay', T:ModuleName='Water tank'
const D:ModuleName='Geodesic dome', O:ModuleName='Octagonal studio', A:ModuleName='A-frame', P:ModuleName='Pyramid'
const G:ModuleName='Porch', W:ModuleName='Walkway', M:ModuleName='Tall monitor'

const K:ModuleName='Chicken coop',L:ModuleName='Lean-to'
const quiet:Partial<Lot>={trees:2,grade:4,stones:3,ferns:8}
const opaque={window:'none'} as const

export const authored:Design[]=[
  // The shed in 2416 is the starting point. A room can be a single bay.
  study('The old coop','Cabins','2416 2422 2434','Two found sashes, a crooked apron and a roof patched with a single sheet of tin. The short side door sits under its own lean-to.',2416,{...quiet,grade:8,trees:3},
    [K,'Original coop',{span:3.26,depth:3.07,wall:2.08,roof:'shed',rise:0.94,fall:0.195,skew:-0.118,taper:0.087,y:1.035,turn:-2,roll:1.9,flare:0.024,
      entry:'right',door:'none',width:0.894,height:0.67,sill:0.273,offset:-0.41,panes:2,other:{front:{swing:22},right:opaque,back:opaque,left:{window:'pane',width:0.47,height:0.46}},
      wear:0.84,rough:0.97,trim:0.91,eave:0.37,fitting:'none',stove:true}],
    [L,'Door shed',{dock:'right',z:0.08,x:-0.19,turn:6,span:1.38,depth:2.53,wall:1.89,door:'plank',cladding:'staves',window:'pane',width:0.58,height:0.49,offset:-0.28,entry:'front',
      jamb:0.04,roof:'lean',rise:0.299,eave:0.2,skew:0.063,taper:-0.021,roll:-1.1,fitting:'offcuts',access:'steps',cover:'boards',other:{back:opaque},wear:0.68}]),
  study('Round window','Cabins','2423 workshop-detail pin-11 2419','A workshop with a round light high over the open slot between two later rooms. The left roof rises to the right. The right roof falls away from it.',2423,{...quiet,grade:1,trees:3},
    [C,'Back room',{span:4.21,depth:2.63,wall:4.14,roof:'shed',rise:0.93,fall:0.071,cladding:'staves',window:'circle',height:0.287,sill:0.691,panes:5,width:0.48,offset:-0.71,
      other:{right:{window:'pane',height:0.42,sill:0.185},back:{window:'grid',height:0.37,sill:0.25},left:opaque},jamb:0,door:'plank',access:'none',cover:'boards',wear:0.817,y:0.29,eave:0.235,turn:13,skew:0.048,taper:0.039}],
    [S,'Workbench',{dock:'front',x:-1.58,z:-0.077,depth:1.92,span:2.14,wall:1.93,turn:177,roof:'shed',rise:0.81,window:'grid',width:0.94,height:0.565,panes:5,cladding:'salvaged',eave:0.24,entry:'back',fitting:'clutter',room:'workshop',skew:0.086,other:{left:opaque},rough:0.94}],
    [S,'Kitchen',{dock:'front',x:1.53,depth:2.09,span:1.96,wall:2.213,roof:'shed',rise:0.69,window:'grid',height:0.657,width:0.94,panes:3,cladding:'staves',cover:'boards',eave:0.38,fitting:'lantern',taper:0.072,other:{left:opaque,right:{window:'salvage'}}}]),
  study('Triangle house','Domes','pin-2 pin-3 2415','The raised triangular eyes and capped shoulder of the Borghi–Stone dome. An ordinary low timber kitchen fits under its west side.',2415,{trees:2,grade:3,aspect:169},
    [D,'Shingled dome',{span:6.28,depth:6.12,rise:3.61,width:0.9,y:0.41,wear:0.85,turn:43,rough:0.811}],
    [S,'Kitchen',{dock:'left',x:0.39,span:2.75,depth:2.97,wall:2.21,window:'pane',width:0.83,height:0.77,sill:0.13,cladding:'shakes',roof:'lean',rise:0.34,door:'plank',entry:'left',deck:'stoop',skew:-0.109,cover:'boards',other:{back:opaque}}]),
  study('Listening room','Ruins','pin-8 2424 2425 druid-studio','A small octagonal studio tipped on its poles. One side of the fan roof is open to the sky.',525,{trees:4,species:'mixed',grade:9,aspect:-124,stones:3},
    [O,'Studio',{roll:-13,pitch:-6,turn:12,y:2.64,wall:2.21,span:3.36,depth:3.51,window:'pane',width:0.83,loss:0.319,gaps:0.105,sag:0.29,wear:0.96,access:'none',door:'glazed',jamb:0,eave:0.733,rough:0.96}]),
  study('Double tank','Round houses','pin-5 pin-6 tank-deck tank-rear 2430','An exceptionally tall house made from two old tanks. A clipped porch, narrow wash house and recycled oblong window break the curve.',561,{...quiet,grade:3,aspect:171,trees:3},
    [T,'Tank room',{span:4.74,depth:4.74,wall:2.13,floors:2,turn:13,window:'lancet',width:0.97,wear:0.76,y:0.45,projection:0.91,deck:'return',rail:true,rough:0.81}],
    [T,'Wash house',{dock:'right',x:-0.176,z:-0.54,span:1.88,depth:1.88,wall:2.27,rise:0.56,eave:0.2,window:'diamond',door:'none',deck:'none',fitting:'none'}],
    [M,'Roof vent',{dock:'above',span:2.87,depth:1.23,y:0.55,wall:0.76,rise:0.27,window:'ribbon',eave:0.16,panes:5,cladding:'staves',cover:'boards'}]),

  // One-room buildings. Their roofs come from the length of stock at hand.
  study('One stove','Cabins','2418 2416','A stove, a narrow bunk and a single high pane left beside the door.',2418,{...quiet,grade:7},
    [K,'Bunk',{span:2.68,depth:3.38,wall:2.17,cladding:'staves',window:'pane',width:0.498,height:0.457,sill:0.389,offset:0.381,other:{right:{window:'lancet'},back:opaque,left:opaque},door:'plank',jamb:0.73,roof:'lean',rise:0.48,cover:'boards',fitting:'bench',foot:'skids',wear:0.91,y:0.274,room:'bedroom',turn:-11}]),
  study('Propagation shed','Cabins','2426 2422','Reclaimed sash frames fill the walls between an old plank skirt and a board roof. A timber end keeps out the wind.',2684,{...quiet,grade:1,ferns:12},
    [C,'Greenhouse',{swing:16,span:2.94,depth:4.18,cladding:'salvaged',wall:2.02,y:0.28,roof:'gable',rise:1.21,ridge:0.204,window:'grid',panes:5,height:0.681,width:0.974,sill:0.234,
      other:{left:{window:'salvage'},back:opaque},door:'glazed',jamb:-0.69,cover:'boards',wear:0.24,rough:0.66,trim:1,foot:'skids',fitting:'clutter',room:'workshop',skew:0.065,taper:0.081,fall:-0.164}]),
  study('Downhill shelter','Cabins','2429 2438','A tent of wood made from long, rough boards. The entry stands on two short posts above the slope.',2937,{...quiet,trees:3,grade:11,aspect:-143,species:'pines'},
    [A,'Sleeping room',{span:3.66,depth:4.36,rise:3.91,ridge:0.124,wall:0.49,y:0.42,deck:'stoop',projection:0.637,cover:'patchwork',stove:true,other:{back:{window:'circle',panes:4}},wear:0.79,skew:-0.073,taper:0.058,fall:0.28,skylights:1}]),
  study('A raised seam','Cabins','2419 2433','Split rafters are set at two heights to make a narrow band of daylight over the bench.',331,{...quiet,grade:4,aspect:113,trees:3},
    [C,'Drawing room',{span:4.26,depth:2.814,wall:2.01,roof:'monitor',rise:1.5,ridge:-0.24,cladding:'salvaged',window:'pane',other:{right:{window:'grid',panes:4},left:opaque},door:'plank',entry:'right',jamb:-0.59,deck:'none',fitting:'cord',wear:0.74,y:0.395,cover:'boards',skew:0.125,taper:-0.139,fall:0.159}]),
  study('The kite','Cabins','pin-9 2433','Five walls around one salvaged diamond. A cut-off corner makes a sheltered door.',891,{grade:8,aspect:-98,trees:3,stones:3},
    [C,'Reading hut',{plan:'clipped',span:3.62,depth:3.71,window:'diamond',height:0.61,sill:0.214,width:0.773,panes:1,wall:2.39,flare:0.074,skew:-0.167,door:'plank',entry:'right',
      other:{right:{window:'lancet'},left:{window:'pane'},back:opaque},roof:'pyramid',cover:'shingle',rise:1.58,ridge:-0.36,eave:0.53,cladding:'staves',fitting:'chimes',y:0.476,foot:'stone',wear:0.688,turn:9}]),
  study('Rain collector','Cabins','2417 2419 2416','Two unequal lengths of corrugated roof empty into the same valley. One wall leans outward above the washing line.',395,{...quiet,grade:6,aspect:174,trees:3},
    [C,'Wash room',{span:4.36,depth:2.76,skew:-0.174,taper:-0.091,flare:0.092,wall:2.08,roof:'butterfly',rise:0.798,ridge:0.221,fall:0.15,cover:'standing seam',window:'corner',panes:3,width:0.825,door:'plank',jamb:-0.74,fitting:'washline',wear:0.76,rough:0.927,turn:19,other:{back:opaque,left:{window:'lancet'}}}]),
  study('Sundial','Cabins','2429 2430','A steep roof is almost the whole building. A short wing cut into its base makes a door possible.',937,{...quiet,grade:3},
    [P,'Pyramid',{span:4.75,depth:4.28,skylights:2,wall:0.32,y:0.286,rise:4.26,wear:0.75,stove:true,ridge:-0.242,turn:9,taper:-0.115}],
    [L,'Entrance',{dock:'front',x:-0.557,span:1.739,depth:1.96,z:-0.906,wall:1.954,door:'plank',entry:'front',roof:'lean',rise:0.58,window:'lancet',fitting:'lantern',turn:7,other:{left:opaque}}]),
  study('Salvage kitchen','Compounds','2422 2423 2416','The old cook shack acquired a sink on an angle and, later, a little shelf outside the window.',623,{...quiet,grade:3},
    [C,'Kitchen',{span:3.24,depth:3.085,y:0.36,wall:2.169,roof:'shed',rise:1.02,cladding:'salvaged',wear:0.949,door:'glazed',entry:'right',jamb:0.38,window:'salvage',width:0.82,room:'workshop',fitting:'clutter',skew:0.071,taper:-0.12,fall:0.18,roll:1.8}],
    [B,'Sink bay',{swing:25,dock:'front',x:-0.332,z:-0.311,turn:12,wall:1.97,span:2.133,roof:'lean',rise:0.34,window:'grid',width:0.89,panes:3,cladding:'staves',cover:'boards',eave:0.183,taper:0.091,room:'empty'}]),
  study('Foxglove','Cabins','2427 2417','A small gabled cottage with a broad sunshade nailed onto the old porch posts. The newest boards are still pale.',779,{...quiet,trees:3,grade:2},
    [C,'Cottage',{span:3.683,depth:3.392,wall:2.42,roof:'gable',rise:1.331,ridge:-0.112,window:'grid',width:0.86,panes:3,door:'glazed',jamb:0.643,cladding:'shakes',cover:'shingle',wear:0.126,rough:0.627,trim:0.96,skew:-0.076,fall:-0.24,stove:true,other:{back:opaque,left:{window:'salvage'}}}],
    [G,'Sunshade',{dock:'front',span:3.349,depth:1.415,wall:2.067,rise:0.386,cover:'boards',x:-0.176,taper:-0.076,skew:0.093,fitting:'bench',wear:0.205}]),
  study('Old Timey','Lookouts','pin-7 2427','The other unusually tall building. A tiny upper room projects just beyond a flared wall of hand-cut shakes.',701,{...quiet,grade:5,aspect:-162,trees:3,species:'oak'},
    [C,'Bunkhouse',{span:2.67,depth:2.66,y:0.275,floors:2,wall:2.038,roof:'shed',rise:0.79,cladding:'shakes',cover:'shingle',eave:0.35,window:'ribbon',width:0.793,panes:2,door:'none',stove:true,wear:0.737,skew:-0.078,taper:0.096,flare:0.075,roll:-2.3}],
    [S,'Shingled entry',{dock:'front',span:3.01,depth:2.17,z:-0.621,x:-0.31,flare:-0.208,wall:2.115,cladding:'shakes',cover:'shingle',roof:'pyramid',rise:0.816,ridge:0.294,door:'plank',entry:'right',window:'none',fitting:'bench',wear:0.928,turn:7}],
    [L,'Screened porch',{room:'empty',dock:'left',span:1.342,depth:2.62,x:0.22,wall:1.979,roof:'lean',rise:0.629,window:'grid',panes:4,height:0.78,width:0.78,fitting:'none'}]),

  // Lookouts and lean-tos. Long posts do the work of a lower storey.
  study('Book shed','Cabins','2418 2433 2416','The wall kicks out halfway along its length to take a pair of discarded casements. At the door the room is scarcely wider than a bed.',3833,{...quiet,trees:3,grade:6,aspect:84},
    [C,'Library',{span:2.46,depth:4.117,wall:2.256,roof:'saltbox',rise:1.296,ridge:0.113,window:'lancet',cladding:'batten',entry:'front',jamb:0.691,door:'plank',stove:true,foot:'skids',wear:0.691,other:{right:{window:'salvage',width:0.908,swing:14},back:opaque},plan:'custom',fall:0.188,corners:[[-0.42,0.5],[0.36,0.489],[0.641,0.18],[0.43,-0.43],[0.16,-0.516],[-0.571,-0.421]]}]),
  study('River boards','Cabins','pin-1 2428','A former float cabin on a low timber skid. The landing follows the skew of the old floor.',1253,{...quiet,grade:0,stones:2},
    [C,'Float room',{span:4.238,depth:2.513,wall:2.07,y:0.229,window:'salvage',width:0.835,door:'plank',jamb:0.741,cladding:'lap',roof:'lean',rise:0.46,eave:0.251,deck:'front',projection:0.739,rail:false,foot:'skids',fitting:'washline',wear:0.839,skew:0.092,taper:-0.134,turn:11,cover:'patchwork'}]),
  study('Sparrow tower','Lookouts','2438 2424 2434','A single birdwatching room lifted on four salvaged posts. Behind it the hillside nearly meets the floor.',442,{...quiet,grade:19,aspect:-131,trees:4,species:'pines'},
    [O,'Lookout',{plan:'rectangle',span:2.427,depth:2.661,y:2.289,roll:3.85,turn:9,wall:2.097,flare:0.119,roof:'pyramid',rise:1.13,eave:0.42,ridge:-0.287,skylights:0,cover:'boards',window:'corner',panes:3,width:0.89,deck:'front',projection:0.639,rail:true,access:'ladder',foot:'braced',spacing:4.71,door:'plank',jamb:-0.611,fitting:'chimes',wear:0.768,skew:0.069}]),
  study('Cut corner','Cabins','2437 2422 2436','Only enough timber for three full walls. The last is cut short, then closed with a bank of glass.',4637,{...quiet,grade:5,aspect:-77},
    [C,'Clipped shed',{plan:'clipped',span:3.228,depth:3.73,wall:2.34,cladding:'salvaged',window:'corner',other:{front:{window:'grid'},back:opaque,left:{window:'salvage'}},width:0.91,panes:3,roof:'hip',rise:1.046,skew:-0.094,taper:0.214,y:0.574,door:'glazed',fitting:'lantern',stove:true,wear:0.83,cover:'shingle',corners:[[0.074,0],[-0.087,0.109],[0.069,0.02],[0,0],[-0.067,0]]}]),
  study('High windows','Lookouts','2433 2424','Tall windows facing downhill, a plain door and a sloping shed roof cut back to the size of a lookout.',3333,{...quiet,grade:13,trees:3,ferns:10},
    [C,'Studio',{span:2.754,depth:2.623,wall:2.545,cladding:'staves',window:'lancet',width:0.89,height:0.764,sill:0.127,roof:'lean',rise:1.201,cover:'boards',door:'glazed',entry:'right',jamb:-0.65,deck:'stoop',projection:0.767,y:1.286,trim:0.984,taper:-0.136,skew:0.112,fall:-0.357,foot:'poles',fitting:'cord',wear:0.716,turn:17}]),
  study('Wood box','Cabins','2416 2428','A shed widened on one side to fit a bed. Its little outrigger carries the new wall beyond the joists.',787,{...quiet,grade:6,aspect:-132,trees:3},
    [K,'Tool shed',{span:2.852,depth:3.776,wall:2.186,window:'grid',panes:2,height:0.463,entry:'front',roof:'lean',rise:0.566,stove:false,fitting:'offcuts',skew:0.119,fall:0.186,y:0.421,wear:0.818,turn:-5}],
    [L,'Bed nook',{dock:'right',x:-0.148,z:-0.685,span:1.284,depth:2.592,roof:'shed',rise:0.511,wall:1.632,passage:'wide',cladding:'lap',window:'salvage',fitting:'none',taper:0.11,turn:-9}]),
  study('Creek edge','Lookouts','2428 2434 2416','One end sits on stones and the other stands on long poles. A roof of split boards barely covers the landing.',930,{...quiet,grade:21,aspect:-119,trees:3,stones:6},
    [C,'Long shed',{span:4.316,depth:2.366,wall:2.006,cladding:'staves',window:'salvage',width:0.91,door:'plank',entry:'front',roof:'cross',ridge:-0.328,rise:0.803,deck:'front',projection:0.637,foot:'poles',skew:-0.186,fall:-0.149,wear:0.824,turn:12,y:0.481,stove:true,other:{right:{window:'diamond',panes:1},back:opaque}}]),
  study('Lean on lean','Compounds','2416 2423 2417','Two shallow lean-tos. One is higher and deeper, leaving a strip of glass where their roofs overlap.',1223,{...quiet,grade:3},
    [K,'Older shed',{span:2.432,depth:3.455,y:0.315,wall:2.354,rise:0.77,turn:11,fitting:'none',door:'none',window:'salvage',width:0.934,stove:false,rough:0.938,other:{back:opaque}}],
    [L,'Newer shed',{dock:'right',span:1.845,depth:2.795,x:-0.196,z:0.446,turn:-6,wall:1.933,door:'glazed',entry:'front',eave:0.16,stove:true,skew:-0.182,rough:0.64,fitting:'offcuts'}]),
  study('The back step','Compounds','2417 2439 2423','A patch of newer roof runs across the old chicken house. An even lower woodshed was built against the back wall.',2582,{...quiet,trees:3,grade:3},
    [K,'Coop',{span:3.51,depth:2.536,wall:2.255,cladding:'salvaged',roof:'gable',rise:1.076,ridge:-0.228,skew:0.084,y:0.308,jamb:0.655,turn:8,fitting:'cord',window:'salvage',other:{back:opaque}}],
    [S,'New front',{dock:'front',turn:-11,x:-0.751,z:-0.23,depth:1.598,span:2.057,wall:1.856,roof:'lean',rise:0.531,cladding:'staves',window:'grid',width:0.86,taper:0.124,cover:'boards',fitting:'clutter'}],
    [G,'Woodshed',{dock:'back',turn:7,x:0.687,z:0.185,wall:1.819,span:2.137,depth:1.644,fitting:'offcuts',entry:'back',access:'none'}]),
  study('Gulch house','Compounds','whale-deck whale-hill whale-bay whale-glass whale-entry 2436 2439','A small interpretation of the Whale Gulch roof and projecting round window. A sharply turned sleeping room faces the other way.',1742,{...quiet,grade:10,trees:3,stones:5},
    [C,'Great room',{span:4.11,depth:3.563,y:1.03,wall:2.603,roof:'saltbox',rise:2.12,ridge:0.06,cladding:'shakes',cover:'shingle',door:'glazed',jamb:-0.674,window:'corner',panes:3,stove:true,wear:0.724,fitting:'lantern',skew:-0.072,taper:0.095,fall:0.126,rail:true,foot:'braced',spacing:2.6}],
    [B,'Round light',{dock:'front',x:0.92,z:-0.208,turn:13,span:2.01,depth:1.362,wall:2.776,roof:'lean',rise:0.713,cladding:'staves',cover:'shingle',window:'circle',height:0.59,sill:0.24,panes:1,width:0.92,other:{right:{window:'pane'},left:opaque}}],
    [S,'North wing',{dock:'right',span:2.39,depth:3.29,x:-0.511,z:-0.353,turn:-16,wall:2.267,roof:'shed',rise:1.393,window:'corner',panes:2,width:0.872,cladding:'lap',cover:'shingle',eave:0.49,foot:'timber',skew:-0.111}]),
  study('One more wall','Compounds','2419 2437 2416','A covered porch grew a wall at the windy end and a bank of reused glass at the other.',2389,{...quiet,grade:5,aspect:143},
    [C,'Old porch',{movingFlue:[.45,-.435],span:4.11,depth:2.527,wall:2.167,cladding:'salvaged',roof:'lean',rise:1.051,cover:'boards',stove:true,entry:'front',jamb:0.591,door:'plank',window:'salvage',fitting:'lantern',skew:0.117,taper:-0.195,turn:5}],
    [S,'Glass end',{dock:'left',x:0.346,z:0.463,turn:19,span:1.752,depth:2.673,wall:1.915,window:'grid',width:0.923,height:0.755,sill:0.146,cover:'boards',cladding:'batten',roof:'lean',rise:0.487,skew:0.13,room:'empty',fitting:'bench'}]),
  study('Mended roof','Compounds','2416 2422 2423 2432','A shed standing on four poles. The back wall came from a longer building, so the stove and the lean-to meet at an odd angle.',2407,{...quiet,grade:7,trees:3},
    [K,'Pole shed',{swing:23,span:3.456,depth:3.054,wall:2.113,skew:-0.139,taper:0.156,fall:0.173,roll:1.712,turn:-8,roof:'lean',rise:0.794,window:'salvage',width:0.81,entry:'front',jamb:-0.684,door:'plank',fitting:'cord',eave:0.445,other:{back:opaque,right:{window:'grid'}},y:0.668,rough:0.97,wear:0.861}],
    [L,'Wash house',{dock:'right',turn:19,x:-0.296,z:-0.352,span:1.824,depth:2.823,wall:1.943,cladding:'salvaged',window:'grid',width:0.85,height:0.513,panes:2,eave:0.226,cover:'patchwork',taper:-0.14,fall:0.155,fitting:'offcuts',other:{back:opaque,right:{window:'pane',width:0.57}},rough:0.819,wear:0.679}]),
  study('Oyster shed','Cabins','2422 2428 2437','A narrow, lopsided bow of glass faces downhill. The rough back wall is almost completely blind.',155,{...quiet,grade:12,trees:3,aspect:-132},
    [C,'Shucking room',{plan:'bay',span:3.857,depth:3.411,wall:2.245,flare:0.087,skew:-0.182,taper:-0.174,corners:[[0,0.12],[0,0],[-0.06,0],[0,-0.11],[0.093,0],[-0.047,-0.02]],roof:'shed',cover:'boards',rise:0.678,fall:-0.275,turn:17,door:'plank',entry:'right',window:'corner',panes:2,width:0.945,other:{back:opaque,left:{window:'pane',width:0.42}},fitting:'bench',foot:'timber',wear:0.791}]),
  study('South wall','Compounds','2426 2416 2422','A glazed box on the south wall starts seedlings in the warmth of the stove.',477,{...quiet,grade:2,trees:3,ferns:11},
    [C,'One room',{span:3.762,depth:2.736,wall:2.23,cladding:'lap',roof:'saltbox',rise:1.232,cover:'shingle',window:'pane',width:0.585,offset:-0.204,jamb:-0.752,entry:'front',stove:true,skew:0.077,fall:-0.163,y:0.283,turn:12,wear:0.617}],
    [L,'Hot bed',{swing:35,dock:'front',x:0.783,z:-0.143,span:2.132,depth:1.312,wall:1.396,roof:'lean',rise:0.547,cover:'boards',cladding:'batten',window:'grid',sill:0.22,height:0.76,width:0.929,fitting:'none',room:'empty',taper:-0.104,turn:5}]),
  study('The seam','Compounds','2417 2423 2434','A passage barely wide enough for the door separates two low roofs set at entirely different angles.',739,{...quiet,grade:4},
    [C,'Workbench',{span:2.837,depth:2.763,wall:2.036,window:'grid',width:0.856,roof:'cross',rise:0.807,door:'none',stove:true,cladding:'salvaged',fitting:'clutter',room:'workshop',skew:-0.127,turn:13,cover:'boards',wear:0.82}],
    [L,'Entry',{dock:'right',x:-0.132,z:-0.233,span:1.296,depth:2.397,wall:2.044,roof:'lean',rise:0.227,door:'plank',entry:'front',window:'none',jamb:0,fitting:'lantern',taper:0.043}],
    [S,'Bunk',{parent:'b',dock:'right',x:-0.205,z:0.382,turn:-13,span:2.054,depth:2.835,wall:1.924,cladding:'staves',window:'pane',height:0.62,width:0.832,roof:'shed',rise:0.86,eave:0.21,fall:0.216,taper:0.107,room:'bedroom'}]),
  study('Tin corner','Cabins','2416 2432 2422','The corner of an old feed store was cut off and closed in again on a slant. Reused sheet metal covers the join.',315,{...quiet,trees:3,grade:7},
    [K,'Feed store',{plan:'custom',span:3.331,depth:3.206,skew:0,taper:0,corners:[[-0.398,0.46],[0.163,0.534],[0.542,0.127],[0.269,-0.431],[-0.595,-0.292]],wall:2.075,flare:-0.043,roof:'lean',rise:0.816,fall:-0.36,roll:-2.2,entry:'left',door:'plank',y:0.59,window:'salvage',width:0.875,other:{back:opaque,right:{window:'pane',width:0.5}},fitting:'bench',cover:'patchwork',turn:16,rough:0.973,wear:0.847}]),

  // Barrels, dairies and rehoused tanks.
  study('The cooperage','Round houses','pin-5 pin-6 2430','One old tank repurposed for sleeping. The original hoop and ladder have been left in place.',4503,{...quiet,grade:3,trees:3},
    [T,'Cistern',{span:3.887,depth:3.887,wall:2.575,roof:'pyramid',rise:0.563,window:'lancet',width:0.95,entry:'front',deck:'stoop',projection:0.76,wear:0.909,rough:0.949,fitting:'ladder',turn:18,stove:true}]),
  study('Twin drums','Round houses','pin-5 pin-6 tank-deck tank-rear','A tiny stave-built bathing room hangs off a converted tank. Between them, just enough planks to keep the boots dry.',3285,{...quiet,grade:3,aspect:98},
    [T,'Old drum',{span:3.842,depth:3.842,wall:2.472,rise:1.019,roof:'pyramid',cover:'boards',stove:true,window:'ribbon',cladding:'staves',deck:'none',entry:'left',door:'none',turn:12,wear:0.851,fitting:'none'}],
    [L,'Mudroom',{dock:'right',x:-0.178,z:0.149,span:1.829,depth:2.194,door:'plank',entry:'front',jamb:0,window:'none',roof:'lean',rise:0.413,wall:1.933,deck:'stoop',fitting:'lantern'}],
    [T,'Bath',{parent:'b',dock:'right',x:-0.143,z:-0.246,span:2.265,depth:2.265,wall:1.964,rise:0.361,eave:0.19,window:'pane',door:'none',deck:'none',fitting:'none',wear:0.668}]),
  study('The dairy','Round houses','2430 2416 pin-6','A timber milk room against the curved wall of an old store. The roofs drain in opposite directions.',173,{...quiet,grade:6,trees:3},
    [C,'Milk room',{span:2.891,depth:2.482,y:0.325,wall:2.093,cladding:'salvaged',roof:'lean',rise:0.673,turn:12,skew:0.123,taper:-0.167,window:'grid',width:0.786,door:'plank',entry:'front',fitting:'clutter',room:'workshop',wear:0.736}],
    [T,'Store',{dock:'right',x:-0.483,z:-0.526,span:2.695,depth:2.695,wall:2.936,door:'none',deck:'none',roof:'shed',rise:0.446,fall:0.161,cover:'standing seam',eave:0.137,fitting:'ladder',wear:0.879}]),
  study('Under the oak','Round houses','2424 2425 pin-8','A single octagonal floor, a salvaged door and a crooked roof under the oaks.',1578,{...quiet,grade:11,aspect:133,trees:4,species:'oak'},
    [O,'Listening post',{y:1.293,span:3.732,depth:3.137,wall:2.271,roof:'folded',rise:0.829,eave:0.614,roll:-4.219,pitch:-3.176,turn:11,window:'pane',width:0.876,door:'plank',fitting:'chimes',skew:0.092,taper:-0.093,wear:0.772,rough:0.811}]),
  study('Folding fan','Round houses','2424 2437','The builder turned the floor around an existing clearing. A little shed extends the shortest face.',3564,{...quiet,grade:6,trees:3,aspect:-150},
    [C,'Fan room',{plan:'polygon',sides:7,span:4.177,depth:3.307,wall:2.275,skew:0.142,taper:0.146,roof:'folded',rise:1.043,ridge:0.153,eave:0.672,cover:'boards',door:'glazed',jamb:0,window:'pane',width:0.859,other:{back:opaque,left:opaque},turn:14,cladding:'staves',wear:0.694}],
    [L,'Brass shop',{dock:'left',span:1.687,depth:2.404,x:0.254,turn:-8,wall:1.938,window:'grid',panes:3,cover:'patchwork',fitting:'clutter',skew:-0.117,other:{back:opaque}}]),
  study('Windbreak','Cabins','2416 2434','A little windowless wood store under a crooked shed roof. The later human-sized door is almost the width of the wall.',245,{...quiet,grade:9,trees:2,species:'pines',stones:5},
    [C,'Woodshed',{span:2.245,depth:3.042,wall:1.988,y:0.482,window:'none',other:{right:{window:'salvage',width:0.829,sill:0.386,height:0.492}},door:'pair',jamb:0,skew:-0.173,taper:0.126,cladding:'batten',roof:'lean',cover:'patchwork',fall:0.26,rise:0.611,fitting:'offcuts',entry:'front',wear:0.891,rough:0.938,roll:1.776,turn:7}]),

  // Small experimental shells and reused greenhouses.
  study('Acorn','Domes','2415 pin-2 pin-3','A low doorway cut into eight walls of salvaged timber. A single projecting eye catches the morning sun.',533,{...quiet,trees:3,grade:5,aspect:-150},
    [D,'Dome',{span:4.81,depth:4.76,sides:8,wall:1.612,rise:2.241,skylights:1,turn:47,y:0.378,wear:0.779,window:'none',cladding:'salvaged',entry:'front',door:'plank',jamb:0,stove:true,roll:-2.073,cap:0.31,bulge:0.135,rough:0.92}]),
  study('Conservatory','Domes','pin-3 2426 2415','A shingled 4V dome, a ring of worn staves and a salvaged potting shed for an entrance.',263,{...quiet,grade:3,ferns:10,species:'oak'},
    [D,'Shingled dome',{shell:'4V',cover:'shingle',span:4.926,depth:4.926,rise:2.591,wall:0.691,cladding:'staves',window:'none',skylights:0,y:0.314,stove:false,wear:0.241,rough:0.641,trim:1}],
    [K,'Potting shed',{dock:'front',span:2.095,depth:1.867,z:-0.399,x:-0.432,wall:1.983,turn:6,door:'glazed',roof:'gable',rise:0.669,cladding:'staves',window:'grid',cover:'boards',fitting:'none',stove:false,rough:0.732,wear:0.614}]),
  study('Orbital workshop','Domes','pin-2 2417 2419','A small dome recedes behind a long workbench under a patched roof. A few new rafters hold up the porch.',2511,{...quiet,trees:3,grade:5,aspect:161},
    [D,'Work dome',{span:5.516,depth:5.32,wall:0.464,rise:2.978,turn:46,skylights:2,y:0.378,stove:true,wear:0.806,cap:0.361}],
    [S,'Sewing room',{dock:'left',x:0.376,span:2.197,depth:3.36,wall:2.051,roof:'lean',rise:0.494,door:'glazed',window:'salvage',width:0.887,entry:'front',jamb:0.719,turn:-11,taper:0.104,cover:'patchwork',fitting:'bench',room:'workshop'}],
    [G,'Drying rack',{parent:'b',dock:'left',x:0.13,z:-0.419,span:1.3,depth:2.32,turn:-3,wall:1.931,roof:'lean',rise:0.376,access:'none',cover:'rafters',fitting:'washline'}]),
  study('Binary','Domes','pin-2 2415 2434','The two small shells were built differently. A low passage slips under both shoulders.',156,{...quiet,grade:3},
    [D,'Living dome',{span:4.57,depth:4.57,rise:2.642,wall:0.434,turn:18,window:'triangle',y:0.447,skylights:3,wear:0.83}],
    [C,'Passage',{dock:'right',span:1.96,depth:1.803,wall:1.915,x:-0.41,z:-0.226,roof:'lean',rise:0.363,skew:-0.16,cladding:'staves',window:'none',door:'glazed',entry:'front',turn:-9,fitting:'lantern',room:'empty'}],
    [D,'Sleeping dome',{shell:'2V',dock:'right',parent:'b',span:3.379,depth:3.379,x:-0.347,z:-0.31,y:0.009,sides:8,wall:0.685,turn:29,rise:1.977,window:'pane',skylights:2,stove:false}]),
  study('Upper atmosphere','Domes','pin-3 pin-6 2430','One round wall and a 3V shell. The stove, outside ladder and hoops came from the old tank.',611,{...quiet,grade:4},
    [D,'Observatory',{shell:'3V',span:4.533,depth:4.533,turn:27,wall:1.926,rise:1.954,skylights:3,stove:true,foot:'stone',window:'pane',cladding:'staves',plan:'round',door:'plank',deck:'stoop',fitting:'ladder',wear:0.762,y:0.264}]),
  study('End wall','Cabins','2416 2419 2438','Six overlapping sheets, one patched doorway and a line of wire. The shed sits across the fall of a steep plot.',3015,{...quiet,grade:13,aspect:165,trees:3},
    [K,'Long coop',{swing:31,span:3.694,depth:2.294,wall:1.998,window:'salvage',width:0.927,height:0.481,panes:2,sill:0.381,roof:'lean',rise:0.687,fall:-0.34,door:'plank',jamb:0.734,entry:'front',skew:0.127,taper:0.137,flare:0.049,stove:false,fitting:'washline',wear:0.74,turn:23,other:{back:opaque,right:{window:'pane',offset:-0.417}}}]),
// Collapse starts with the old coop, an octagon, or the previous roof.
  study('North wall gone','Ruins','2416 2432','The wall of a chicken shed gave way first. Enough of the rafters remain to describe a shallow roof.',1632,{...quiet,grade:8,aspect:107,trees:3,ferns:10},
    [K,'Shed',{span:3.825,depth:2.634,wall:2.12,window:'salvage',door:'opening',roof:'lean',rise:0.73,cover:'patchwork',y:0.557,wear:0.99,loss:0.569,gaps:0.187,sag:0.422,roll:3,pitch:-3,stove:false,turn:11,other:{back:opaque},access:'none'}],
    [G,'Old run',{dock:'right',span:1.663,depth:2.312,x:-0.18,turn:9,roll:-9,wall:1.734,roof:'shed',rise:0.486,cover:'boards',wear:0.97,loss:0.41,gaps:0.21,sag:0.65,access:'none',fitting:'none'}]),
  study('Last landing','Ruins','2438 2432 2424','A cabin on taller poles has lost its stairs. A few panes hang under the narrow gable.',3812,{...quiet,trees:4,grade:11,aspect:140,ferns:8},
    [C,'Loft',{span:2.633,depth:3.211,wall:2.273,roof:'gable',rise:1.544,ridge:0.196,cladding:'batten',window:'lancet',door:'opening',deck:'front',projection:0.836,rail:false,access:'none',y:1.895,wear:0.961,loss:0.448,gaps:0.289,sag:0.192,roll:-5,pitch:-2,turn:9,cover:'boards',skew:-0.109,taper:0.137}]),
  study('Open pyramid','Ruins','2429 2432','Long strips of tin cling to an exposed four-sided timber truss.',296,{...quiet,grade:7,aspect:-99,stones:5},
    [P,'Lost hall',{span:4.826,depth:4.693,rise:4.517,wall:0.271,cover:'standing seam',stove:false,wear:0.98,loss:0.553,gaps:0.16,sag:0.192,y:0.308,skylights:2,turn:11,skew:0.096,roll:2.124,taper:0.073}]),
  study('Broken crescent','Ruins','2415 pin-2 pin-3 2432','Much of the shingled dome has returned to lattice. The smaller timber room is still intact.',914,{...quiet,grade:4,trees:3,ferns:10},
    [D,'Open dome',{span:5.518,depth:5.419,rise:3.04,turn:41,wall:0.43,wear:0.962,loss:0.555,gaps:0.29,sag:0.25,stove:false,skylights:2,roll:3}],
    [L,'Last room',{dock:'left',span:2.148,depth:2.613,x:0.41,z:-0.33,turn:-14,wall:2.026,roof:'lean',rise:0.676,cladding:'staves',window:'pane',door:'plank',wear:0.92,loss:0.125,gaps:0.069,sag:0.11,fitting:'ladder'}]),
  study('Fallen ridge','Ruins','2432 2416 2419','A low addition slipped off its stones. The rest of the structure leans into the opening.',3219,{...quiet,grade:11,aspect:-168,trees:3,ferns:11},
    [C,'Old loft',{span:3.117,depth:2.749,wall:2.429,cladding:'salvaged',window:'salvage',roof:'cross',rise:1.035,wear:1,loss:0.621,gaps:0.373,sag:0.558,roll:6,pitch:3,door:'opening',access:'none',y:0.917,skew:-0.076,flare:0.103,turn:8}],
    [G,'Fallen wing',{dock:'right',span:2.581,depth:2.413,x:-0.349,roll:-24,pitch:7,y:0.126,wall:1.756,roof:'shed',rise:0.516,cladding:'salvaged',window:'pane',cover:'patchwork',wear:0.96,loss:0.54,gaps:0.78,sag:0.57,fitting:'none',access:'none'}]),
  study('Forest floor','Ruins','2432 2424 2438','The joists and two patched doorway posts are almost all that is left of the first room.',4415,{...quiet,grade:6,trees:3,ferns:12,species:'oak'},
    [G,'Frame',{span:4.234,depth:3.187,wall:2.29,roof:'none',cover:'rafters',wear:1,loss:0.89,gaps:0.724,sag:0.79,fitting:'none',access:'none',y:0.473,pitch:-4,roll:5,skew:0.121,taper:-0.097}],
    [W,'Apron',{dock:'front',span:2.776,depth:1.397,rail:false,roll:-6,pitch:9,wear:0.96,loss:0.91,gaps:0.683}]),
  study('After the rains','Ruins','2425 pin-8 2416 2438','A slumping studio on a single ring of posts. Planks from the fallen stair are still caught on the deck.',852,{...quiet,grade:9,aspect:-127,trees:4,ferns:11},
    [O,'Ridge studio',{span:3.286,depth:3.359,y:1.534,roll:14,pitch:6,wall:2.013,roof:'folded',cladding:'salvaged',wear:0.98,loss:0.547,gaps:0.23,sag:0.341,access:'none',door:'opening',turn:11,rough:0.95}],
    [W,'Bridge',{dock:'right',span:1.52,depth:2.393,x:-0.11,y:-0.39,turn:90,roll:-3,pitch:17,rail:false,wear:0.93,loss:0.82,gaps:0.39,foot:'poles'}]),
  ...heroDesigns,
]
export const firstHero=authored.length-heroDesigns.length
// Resolve the original construction layouts once. All editable rooms stand alone.
export const library=authored.map(independent)

// Rotate only the opening hero reel. Keep catalogue IDs and ?design= links stable.
const heroes=heroDesigns.map((_,i)=>firstHero+i)
const opener=heroDesigns.findIndex(d=>d.name==='The last stripe')
export const filmOrder=[
  ...heroes.slice(opener),...heroes.slice(0,opener),
  ...library.slice(0,firstHero).map((_,i)=>i),
]

// The square cover opens on Three red peaks. Its first eight arrow stops
// are also the numbered hero links, independent of the film edits.
const squareLead=53-1
export const squareOrder=[squareLead,...filmOrder.filter(id=>id!==squareLead)]

// These are the one-based design numbers on the cover. Follow the selected
// opening with the remaining designs in their usual film order.
const openingCovers=[54,57,58,53,51,5,6,8,9,25,43,40,55].map(number=>number-1)
export const coverOrder=[...openingCovers,...filmOrder.filter(id=>!openingCovers.includes(id))]
