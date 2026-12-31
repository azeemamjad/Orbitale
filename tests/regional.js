import {chromium} from 'playwright'
import {mkdirSync,writeFileSync} from 'node:fs'
mkdirSync('.cache',{recursive:true})
const b=await chromium.launch({channel:'chrome'})
try{
  const p=await b.newPage()
  await p.goto('http://localhost:5173',{waitUntil:'networkidle'})
  const frames=await p.evaluate(async()=>{
    const {story}=await import('/src/story.js')
    const {graphics,stop}=await import('/src/player.js')
    stop()
    const r=await graphics
    const route=[['Oxford',51.75,-1.26],['Reading',51.46,-.97],['Windsor',51.48,-.61],['London',51.51,-.13],['Brighton',50.82,-.14],['Bath',51.38,-2.36]]
    const film=story(route.map(([name,lat,lon],i)=>({name,lat,lon,country:'United Kingdom',time:Date.UTC(2026,5,i+1),end:Date.UTC(2026,5,i+1)})),15)
    if(r.prepare)await r.prepare(film)
    const c=document.createElement('canvas')
    return [[.4],[1.6],[2.4],[3.4],[4.6,1],[6.6,2],[10.2,0,800,450],[12.3],[14.6],[14.5,0,800,450]].map(([t,theme=0,w=450,h=800])=>{
      c.width=w;c.height=h;r.draw(c,film,t,theme)
      return c.toDataURL().split(',')[1]
    })
  })
  frames.forEach((s,i)=>writeFileSync(`.cache/region-${i}.png`,Buffer.from(s,'base64')))
}finally{await b.close()}
