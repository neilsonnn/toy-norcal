import {authored as library} from './library'
import type {Design} from './recipe'

const first=library[0]
const [coop,shed]=first.parts

// Let the found sash widen under a low eave. Pull the little door shed
// forward far enough to shelter the step without covering the glass.
const second:Design={...first,parts:[
  {...coop,span:4.28,depth:2.69,wall:2.1,rise:.57,eave:.55,fall:.11,
    skew:-.074,taper:.016,spacing:4.5,y:.82,width:.94,height:.56,sill:.33,offset:-.21},
  {...shed,x:-.16,z:.83,span:1.77,depth:2.22,wall:1.94,rise:.39,eave:.29},
]}

// The same frame reaches uphill. Its narrow, deep plan leaves the higher
// downhill posts exposed and the entrance tucked behind the front corner.
const third:Design={...first,parts:[
  {...coop,span:2.82,depth:3.69,wall:2.49,rise:1.48,eave:.42,fall:.21,
    skew:-.108,taper:.061,spacing:3.96,y:1.38,width:.87,height:.69,sill:.214,offset:-.18},
  {...shed,x:-.22,z:-.81,span:1.54,depth:2.85,wall:2.03,rise:.51,eave:.24},
]}

export const coopStudy={names:['Old coop','Long eave','High perch'],poses:[first,second,third]} as const
