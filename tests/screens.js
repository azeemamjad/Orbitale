import {chromium} from 'playwright'
const b=await chromium.launch({channel:'chrome'})
try{
  const p=await b.newPage()
  p.on('pageerror',e=>console.log(e.message))
  p.on('console',m=>console.log(m.text().slice(0,200)))
  await p.goto('http://localhost:5173',{waitUntil:'networkidle'})
  await p.waitForSelector('.toggle',{timeout:4000})
  await p.click('.toggle')
  for(const [width,height] of [[1440,900],[390,844],[1280,720],[768,1024]]){
    await p.setViewportSize({width,height})
    await p.waitForTimeout(300)
    await p.screenshot({path:'.cache/s'+width+'.png',fullPage:true})
  }
}finally{await b.close()}
