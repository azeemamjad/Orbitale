import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdirSync,statSync} from 'node:fs'
const compact=process.argv.includes('compact')
mkdirSync('.cache',{recursive:true})
const browser=await chromium.launch({channel:'chrome'})
try{
  const p=await browser.newPage({viewport:{width:393,height:840}})
  await p.goto(process.env.SITE||'http://localhost:4180')
  const click=a=>p.click(`[data-go="${a}"]:visible`)
  await click('menu')
  await click('guide')
  await click('ios')
  assert((await p.innerText('dialog')).includes('location-history.json'))
  await click('close')
  for(const [idx,city] of ['London','Paris','Rome','Tokyo'].entries()){
    await click('manual')
    await p.fill('#city',city)
    await click('pick:0')
    await p.fill('#date',`2025-01-0${idx+1}`)
    await click('savePlace')
  }
  assert((await p.innerText('#summary')).includes('3 stops'))
  await p.fill('#to','2025-01-03')
  assert((await p.innerText('#summary')).includes('2 stops'))
  await click('length:30')
  await click('style')
  await click('format:1:1')
  await click('theme:2')
  assert(!(await p.locator('details').textContent()).match(/London|Tokyo/))
  await click(compact?'compact':'render')
  await p.waitForSelector('a[download]',{timeout:120000})
  const next=p.waitForEvent('download')
  await p.click('a[download]')
  const path=compact?'.cache/manual-status.mp4':'.cache/manual.mp4'
  await (await next).saveAs(path)
  if(compact){
    const bytes=statSync(path).size
    assert(bytes<10_000_000)
    console.log('Compact file bytes',bytes)
  }
  console.log('Manual flow and date/home exclusions passed')
}finally{await browser.close()}
