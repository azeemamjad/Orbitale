import {openAsBlob,readFileSync,writeFileSync,appendFileSync,mkdirSync} from 'node:fs'
import {catalog} from '../src/geo.js'
import {parse} from '../src/parse.js'
import assert from 'node:assert/strict'
mkdirSync('.cache',{recursive:true})
const path='.cache/Records.json'
const db=catalog(JSON.parse(readFileSync('public/cities.json')))
writeFileSync(path,'{"locations":[')
for(let i=0;i<220;i++){
  const city=i%2?db.find('London')[0]:db.find('Paris')[0]
  const block=Array.from({length:10000},(_,j)=>JSON.stringify({latitudeE7:Math.round(city.lat*1e7+j%500),longitudeE7:Math.round(city.lon*1e7-j%500),accuracy:14,timestamp:new Date(1500000000000+(i*10000+j)*30000).toISOString(),source:'WIFI'}))
  appendFileSync(path,(i?',':'')+block.join(','))
}
appendFileSync(path,']}')
const file=await openAsBlob(path)
console.time('Parse')
const s=await parse(file,db)
console.timeEnd('Parse')
console.log(file.size,'bytes',s.length,'visits',process.resourceUsage().maxRSS,'KiB peak RSS')
assert.equal(s.length,220)
