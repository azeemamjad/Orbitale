import {chromium} from 'playwright'
import {mkdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
mkdirSync('.cache',{recursive:true})
const b=await chromium.launch({channel:'chrome'})
try{
  const p=await b.newPage()
  await p.goto('http://localhost:5173',{waitUntil:'networkidle'})
  const frames=await p.evaluate(async()=>{
    const {story,sample}=await import('/src/story.js')
    const {graphics,stop}=await import('/src/player.js')
    stop()
    const r=await graphics
    const route=[['Oxford',51.75,-1.26],['Reading',51.46,-.97],['Windsor',51.48,-.61],['London',51.51,-.13],['Brighton',50.82,-.14],['Bath',51.38,-2.36]]
    const film=story(route.map(([name,lat,lon],i)=>({name,lat,lon,country:'United Kingdom',time:Date.UTC(2026,5,i+1),end:Date.UTC(2026,5,i+1)})),15)
    if(r.prepare)await r.prepare(film)
    const c=document.createElement('canvas')
    const flights=story(sample,30)
    let firstLeg
    return [[.4],[1.6],[2.4],[3.4],[4.6,1],[6.6,2],[10.2,0,800,450],[12.3],[14.6],[14.5,0,800,450],[12.3,1,800,450],[2.4],[7,0,450,800,flights],[12.3,2,450,450]].map(([t,theme=0,w=450,h=800,journey=film])=>{
      c.width=w;c.height=h;r.draw(c,journey,t,theme)
      const pixels=c.getContext('2d').getImageData(0,0,w,h).data
      if(t===2.4){
        if(firstLeg&&pixels.some((v,i)=>Math.abs(v-firstLeg[i])>2))throw Error('Rewinding left a visible difference')
        firstLeg=pixels
      }
      let red=0
      for(let j=0;j<pixels.length;j+=4)
        if(pixels[j]>130&&pixels[j]>pixels[j+1]*2&&pixels[j]>pixels[j+2]*1.7)red++
      return {image:c.toDataURL().split(',')[1],red}
    })
  })
  frames.forEach(({image},i)=>writeFileSync(`.cache/region-${i}.png`,Buffer.from(image,'base64')))
  // Some city lights and antialiased label edges also contain red pixels.
  for(const i of [4,5,6,7,10,12,13])assert.ok(frames[i].red>frames[2].red+100,`Expected a red trail in frame ${i}`)
  assert.ok(frames[2].red<45)
  assert.ok(frames[11].red<45,'Rewinding must remove all later legs')
  console.log('Route colors, recap and rewind passed')
}finally{await b.close()}
