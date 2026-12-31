import {chromium} from 'playwright'
const b=await chromium.launch({channel:'chrome'})
try{
  const p=await b.newPage()
  await p.goto('http://localhost:5173')
  for(const [format,fps,music,theme] of [['9:16',30,true,0],['1:1',60,false,1],['16:9',30,true,2]]){
    const next=p.waitForEvent('download',{timeout:240000}).catch(()=>null)
    console.time(format)
    await p.evaluate(async opts=>{
      const {renderer}=await import('/src/globe.js')
      const {story,sample}=await import('/src/story.js')
      const {exportFilm}=await import('/src/export.js')
      await Promise.all([document.fonts.load('italic 100px "Instrument Serif"'),document.fonts.load('600 30px "DM Sans Variable"')])
      const file=await exportFilm(await renderer(),story(sample.slice(0,5),15),opts,()=>{},new AbortController().signal)
      const a=Object.assign(document.createElement('a'),{href:URL.createObjectURL(file),download:file.name})
      a.click()
    },{format,fps,music,theme})
    await (await next).saveAs(`.cache/${theme}.mp4`)
    console.timeEnd(format)
  }
}finally{await b.close()}
