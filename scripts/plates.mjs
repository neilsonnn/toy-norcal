/** Render the catalog from live procedural recipes. Run with an active dev server.
 * Optional developer tool. No browser automation code is bundled in the toy. */
import {mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
const {chromium}=await import(process.env.PLAYWRIGHT_PATH||'playwright')
const url=process.env.ORIGIN||'http://127.0.0.1:5173'
const path=process.env.PLATES||'public/plates'
const format=process.env.FORMAT||'webp'
const args=process.argv.slice(2)
const width=Number(process.env.WIDTH||600),height=Number(process.env.HEIGHT||488)
const angle=Number(process.env.AZ||36),el=Number(process.env.EL||27)
const suffix=process.env.SUFFIX||''
mkdirSync(path,{recursive:true})
const browser=await chromium.launch({channel:'chromium',headless:true,args:['--enable-unsafe-webgpu','--ignore-gpu-blocklist']})
try{
  const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:Number(process.env.DPR||1)})
  page.on('console',m=>{if(m.type()==='error'||m.type()==='warning')console.log(m.type(),m.text().slice(0,450))})
  page.on('pageerror',e=>console.error(e.stack?.slice(0,750)))
  await page.route('**/__plates',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><style>body{margin:0}canvas{width:100vw;height:100vh;display:block}</style><canvas></canvas>'}))
  await page.goto(url+'/__plates')
  const count=await page.evaluate(async({groups,seed,extensions,starts,mono})=>{
    const [{studio},{library},{compose,extend},{familyNames}]=await Promise.all([
      import('/src/view/engine.ts'),import('/src/model/library.ts'),import('/src/model/compose.ts'),import('/src/model/recipe.ts')])
    window.recipes=groups?familyNames.flatMap((name,i)=>Array.from({length:groups},(_,n)=>
      compose(name,1+n%7,name==='Ruins'?0.86:0.23+0.06*n,seed+100*i+n))):library
    if(starts)window.recipes=Array.from({length:starts},(_,i)=>compose('Cabins',1+(i%3===0?0:1),0.39,seed+i))
    if(extensions)window.recipes=window.recipes.map((doc,i)=>{
      for(let j=0;j<extensions;j++)doc=extend(doc,doc.parts.at(-1).id,seed+i*10+j)
      return doc
    })
    window.app=await studio(document.querySelector('canvas'),new AbortController().signal)
    if(mono)app.color(false)
    app.suspend(true)
    return window.recipes.length
  },{mono:!!process.env.MONO,groups:Number(process.env.GENERATED||0),seed:Number(process.env.SEED||317),extensions:Number(process.env.EXTENSIONS||0),starts:Number(process.env.STARTS||0)})
  const indices=args.length?args.map(Number):Array.from({length:count},(_,i)=>i+1)
  for (const i of indices) {
    const {data,...stats}=await page.evaluate(async({i,format,angle,el,noTrees,shrink,step})=>{
      const opts=window.recipes[i-1]
      const t=performance.now()
      const stats=app.rebuild(opts,true)
      if(noTrees)app.landscape(false)
      if(step>0)app.reveal(step-1)
      app.fit(angle,el)
      app.snapshot(1.72)
      await new Promise(requestAnimationFrame)
      const view=app.snapshot(1.72)
      const output=shrink?document.createElement('canvas'):view
      if(shrink) {
        output.width=innerWidth
        output.height=innerHeight
        const ctx=output.getContext('2d')
        ctx.imageSmoothingQuality='high'
        ctx.drawImage(view,0,0,output.width,output.height)
      }
      const data=output.toDataURL('image/'+format,0.9).split(',')[1]
      return {data,title:opts.name,triangles:stats.triangles,build:Math.round(stats.time),backend:stats.backend,ms:Math.round(performance.now()-t)}
    },{i,format,angle,el,step:Number(process.env.STEP||0),shrink:!!process.env.DOWNSAMPLE,noTrees:!!process.env.BARE})
    console.log(i,JSON.stringify(stats))
    writeFileSync(join(path,String(i).padStart(2,'0')+suffix+'.'+format),Buffer.from(data,'base64'))
  }
}finally{await browser.close()}
