import {chromium,webkit,devices} from 'playwright'
import assert from 'node:assert/strict'
import {mkdirSync,statSync} from 'node:fs'
mkdirSync('.cache',{recursive:true})
const safari=process.argv.includes('webkit'),huge=process.argv.includes('huge')
const long=process.argv.includes('long')
const compact=process.argv.includes('compact')
const engine=(long?'long':safari?'webkit':huge?'large':'chrome')+(compact?'-status':'')
const browser=safari?await webkit.launch():await chromium.launch({channel:'chrome'})
const origin=process.env.SITE||'http://localhost:4180'
try{
  const p=await browser.newPage({...devices[safari?'iPhone 15':'Pixel 7'],deviceScaleFactor:1})
  p.setDefaultTimeout(15000)
  p.on('pageerror',e=>console.log('page error',e.message.slice(0,180)))
  p.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,160))})
  const requests=[]
  p.on('request',r=>{if(r.url().startsWith('http'))requests.push([r.method(),r.url()])})
  await p.goto(origin,{waitUntil:'networkidle'})
  const screen=async name=>p.screenshot({path:`.cache/${engine}-${name}.png`,fullPage:true})
  await screen('landing')
  const tap=action=>p.click(`[data-go="${action}"]:visible`)
  async function upload(file){
    const next=p.waitForEvent('filechooser')
    await tap('upload')
    await (await next).setFiles(file)
  }
  await upload({name:'bad.json',mimeType:'application/json',buffer:Buffer.from('{"locations": [{}')})
  await p.waitForSelector('[role=alert]')
  await tap('close')
  await p.evaluate(()=>{window.ticks=0;setInterval(()=>ticks++,50)})
  console.time('import')
  await upload(huge?'.cache/Records.json':{
    name:'location-history.json',mimeType:'application/json',
    buffer:Buffer.from(JSON.stringify([[51.51,-.13],[48.85,2.35],[25.2,55.27],[35.69,139.69]].map(([lat,lon],idx)=>({
      startTime:`2025-01-0${idx+1}T10:00:00Z`,endTime:`2025-01-0${idx+1}T14:00:00Z`,
      visit:{topCandidate:{semanticType:idx?'UNKNOWN':'HOME',placeLocation:`geo:${lat},${lon}`}}
    }))))
  })
  await p.waitForSelector('#homeGuess',{timeout:90000})
  console.timeEnd('import')
  console.log('50ms intervals during import',await p.evaluate(()=>ticks))
  await screen('review')
  assert(await p.isChecked('#hide'))
  if(huge)assert((await p.innerText('.list>.row')).includes('220'))
  else{
    await tap('star:2')
    await tap('remove:1')
    await tap('remove:1')
    await tap('manual')
    await p.fill('#city','New York')
    await p.waitForSelector('#suggest button')
    await tap('pick:0')
    await p.fill('#date','2025-03-25')
    await tap('savePlace')
    assert((await p.innerText('.list')).includes('New York'))
    await tap('style')
    if(long){
      await tap('seconds:60')
      await tap('fps:60')
      await tap('theme:1')
      await tap('format:16:9')
    }
    await p.check('#music')
    await screen('style')
    console.time('render')
    await tap(compact?'compact':'render')
    await p.waitForSelector('a[download], [role=alert]',{timeout:240000})
    console.timeEnd('render')
    if(await p.locator('[role=alert]').count())throw Error(await p.innerText('[role=alert]'))
    const next=p.waitForEvent('download')
    await p.click('a[download]')
    await (await next).saveAs(`.cache/${engine}.mp4`)
    await screen('done')
    if(compact){
      const bytes=statSync(`.cache/${engine}.mp4`).size
      assert(bytes<10_000_000)
      assert(await p.isVisible('.fits'))
      console.log('Compact file bytes',bytes)
      if(!safari&&!long){
        await p.click('#alternate')
        await p.waitForSelector('a[download="Orbitale.mp4"]',{timeout:90000})
        await p.click('#alternate')
        await p.waitForSelector('a[download="Orbitale-Status.mp4"]')
        assert(!await p.isVisible('dialog'))
      }
    }
  }
  assert(requests.every(([method,url])=>method==='GET'&&url.startsWith(origin+'/')&&!url.includes('?')))
  console.log(engine,'flow passed, only same-origin GETs')
}finally{await browser.close()}
