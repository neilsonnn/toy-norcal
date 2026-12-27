export const photographs:Record<string,string>={
  '2415':'Shingled dome and projecting lights',
  '2416':'Lean-to and slanting braces',
  '2417':'Offset upper windows and entrance trellis',
  '2418':'Narrow windows and a single stove',
  '2419':'Stepped roof and clerestory',
  '2422':'Canted bays and salvaged sash',
  '2423':'Round light above a recessed entry',
  '2424':'Studio floor beams and splayed poles',
  '2425':'Folded canopy and roof loss',
  '2426':'Gable greenhouse',
  '2427':'Cottage and porch roof',
  '2428':'Overhanging upper room',
  '2429':'Open pyramid',
  '2430':'Round monitor, ladder and trellis',
  '2432':'Collapsed frame',
  '2433':'Tall lights and exterior stair',
  '2434':'Projecting timber joists',
  '2436':'Glazed corner and shingled apron',
  '2437':'Folded upper story and angular deck',
  '2438':'Abandoned tower and landing',
  '2439':'Intersecting roofs on sloping ground',
  'pin-1':'Albion River house',
  'pin-2':'Borghi–Stone dome',
  'pin-3':'Triangular frame from inside the dome',
  'pin-5':'McKee tank house and front porch',
  'pin-6':'Tank house annex and roof vent',
  'pin-7':'Old Timey Hotel',
  'pin-8':'Studio at Druid Heights',
  'pin-9':'Diamond glazing behind Richard Evans',
  'pin-11':'Handmade Utopia cover',
  'whale-deck':'Whale Gulch from below',
  'whale-hill':'Whale Gulch hillside',
  'whale-bay':'Oval window in profile',
  'whale-glass':'Corner windows and stained glass',
  'whale-entry':'Upper entry and roof junction',
  'workshop-detail':'Cabin detail from the cover',
  'tank-deck':'Tank porch and projecting bay',
  'tank-rear':'Two tanks and the link between them',
  'druid-studio':'Druid Heights clearing',
}
export const pinup='https://www.pinupmagazine.org/articles/handmade-utopia'
export function credit(id:string) {
  if(id.startsWith('pin-')||id==='workshop-detail')return {name:'Michael Schmelling · PIN–UP',url:pinup}
  if(id==='whale-hill'||id.startsWith('tank-'))return {name:'Michael Schmelling · The World of Interiors',url:'https://www.worldofinteriors.com/story/bob-mckee-handmade-utopia-california'}
  if(id==='druid-studio')return {name:'Michael Schmelling · The New Yorker',url:'https://www.newyorker.com/culture/photo-booth/whats-left-of-the-back-to-the-landers'}
  if(id.startsWith('whale-'))return {name:'Whale Gulch · 2017 listing'}
  return {name:'Reference folder · IMG_'+id}
}
