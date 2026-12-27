import {authored as library} from './library'
import type {Design} from './recipe'

// The three hooded lights and stove stay on axis. The small west addition
// sheds water away from the dome and keeps its big pane facing the clearing.
const house=library[2]
const [shell,wing]=house.parts
const second:Design={...house,parts:[
  {...shell,turn:49,wall:.35,cap:.318,bulge:.061,eave:.135,room:'bedroom'},
  {...wing,x:.36,z:.31,depth:2.88,span:2.53,wall:2.08,rise:.2,fall:.32,
    width:.87,height:.79,sill:.11,skew:-.063,taper:.042,eave:.28,room:'workshop',other:{...wing.other,right:{window:'none'}}},
]}
const [dome,kitchen]=second.parts
const first:Design={...second,parts:[
  {...dome,span:4.38,depth:4.27,rise:2.65,wall:.41,cap:.384,bulge:.037,eave:.09},
  {...kitchen,x:.27,z:.06,span:1.57,depth:2.18,wall:2.04,rise:.17,fall:.21,
    width:.72,height:.6,sill:.26,taper:-.02,eave:.19},
]}
const third:Design={...second,parts:[
  {...dome,span:4.86,depth:5.09,rise:2.96,wall:.44,cap:.274,bulge:.087,eave:.19},
  {...kitchen,x:.41,z:.28,span:3.83,depth:3.31,wall:2.24,rise:.32,fall:.57,
    width:.92,height:.72,sill:.18,taper:.081,eave:.4},
]}

export const domeStudy={names:['Stove room','Triangle house','Long kitchen'],poses:[first,second,third]} as const
