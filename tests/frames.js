import {chromium} from 'playwright'
import {writeFileSync} from 'node:fs'
const b=await chromium.launch({channel:'chrome'})
try{
const page=await b.newPage()
page.on('pageerror',e=>console.log(e.message))
await page.goto('http://localhost:5173')
const shots=await page.evaluate(async()=>{
  const {renderer}=await import('/src/globe.js')
  const {story,sample}=await import('/src/story.js')
  const r=await renderer(),f=story(sample,30)
  await Promise.all([r.daylight,document.fonts.load('italic 100px "Instrument Serif"'),document.fonts.load('600 30px "DM Sans Variable"')])
  return [[1440,900,1.7,0,true],[460,400,2,0,true],[450,800,2],[450,800,4],[450,800,11,1],[450,800,29],[800,450,12,2],[450,450,16]].map(([width,height,t,theme,hero])=>{
    const canvas=Object.assign(document.createElement('canvas'),{width,height})
    r.draw(canvas,f,t,theme,hero)
    return canvas.toDataURL().split(',')[1]
  })
})
shots.forEach((data,i)=>writeFileSync(`.cache/f${i}.png`,Buffer.from(data,'base64')))
}finally{await b.close()}
