import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {catalog,homeOf,isFlight,nearHome} from '../src/geo.js'
import {parse} from '../src/parse.js'
const db=catalog(JSON.parse(readFileSync('public/cities.json')))
const read=(s,chunk=43)=>parse(new Blob([typeof s==='string'?s:JSON.stringify(s)]),db,undefined,chunk)
const t='2025-03-03T15:30:00.000-05:00'
const london='51.5085°, -0.1257°',paris='48.8534°, 2.3488°'
test('Android semantic, frequent home, raw duplicates, chunk boundaries',async()=>{
  const input={semanticSegments:[{startTime:t,visit:{topCandidate:{placeLocation:{latLng:london}}}},{startTime:t,activity:{start:{latLng:london},end:{latLng:paris},topCandidate:{type:'IN_TRAIN'}}}],rawSignals:[{position:{LatLng:paris,timestamp:t}}],userLocationProfile:{frequentPlaces:[{semanticType:'INFERRED_HOME',placeLocation:paris}]}}
  for(const chunk of [7,23,512]){
    const s=await read(input,chunk)
    assert.deepEqual(s.map(a=>a.name),['London','Paris'])
    assert.equal(homeOf(s).name,'Paris')
    assert.equal(isFlight(...s),false)
  }
})
test('iPhone array, geo offsets, braces inside strings',async()=>{
  const s=await read([{startTime:t,visit:{topCandidate:{placeLocation:'geo:40.714,-74.006',label:'"{\\"}'}}},{startTime:t,timelinePath:[{point:'geo:51.5085,-0.1257',durationMinutesOffsetFromStartTime:'430'}]}])
  assert.equal(s[1].time-s[0].time,430*60000)
  assert.ok(isFlight(...s))
})
test('old semantic history and raw signals',async()=>{
  const s=await read({timelineObjects:[{placeVisit:{duration:{startTimestampMs:'1598140800000'},location:{latitudeE7:488534000,longitudeE7:23488000}}}]})
  assert.equal(s[0].name,'Paris')
  assert.equal(s[0].time,1598140800000)
  assert.equal((await read({rawSignals:[{position:{LatLng:london,timestamp:t}}]}))[0].name,'London')
})
test('GPX, KML, gx Track and CSV',async()=>{
  for(const file of [
    `<gpx><trk><trkseg><trkpt lat="48.8534" lon="2.3488"><time>${t}</time></trkpt><trkpt lat="51.5085" lon="-0.1257"/></trkseg></trk></gpx>`,
    `<kml><Placemark><LineString><coordinates>2.3488,48.8534,0 -0.1257,51.5085,0</coordinates></LineString></Placemark></kml>`,
    `<kml><gx:Track><when>${t}</when><gx:coord>2.3488 48.8534 0</gx:coord><gx:coord>-0.1257 51.5085 0</gx:coord></gx:Track></kml>`,
    'date,city\n2025-01-01,"Paris, France"\n2025-01-06,London',
    'date;lat;lng\n2025-01-01;48.8534;2.3488\n2025-04-05;51.5085;-0.1257'
  ])assert.deepEqual((await read(file)).map(x=>x.name).sort(),['London','Paris'])
})
test('bad input',async()=>{
  for(const s of ['','[]','{"locations":[{}','<gpx>','lat,lon\n95,-10','PKxx','bad data'])await assert.rejects(read(s))
})
test('handles long KML text and unrelated JSON metadata arrays',async()=>{
  const s=await read(`<kml><coordinates>${'2.3488,48.8534,0 '.repeat(2000)} -0.1257,51.5085,0</coordinates></kml>`,311)
  assert.deepEqual(s.map(c=>c.name),['Paris','London'])
  const result=await read({meta:['fr','en'],locations:[{latitudeE7:488534000,longitudeE7:23488000}]})
  assert.equal(result[0].name,'Paris')
})
test('Takeout noise reduction',async()=>{
  const s=await read({locations:[0,1,2,3,4].map(i=>({latitudeE7:i===2?408000000:515085000+i*20,longitudeE7:-1257000,timestampMs:String(1670000000000+i*60000)}))})
  assert.equal(s.length,1)
  assert.ok(nearHome(s[0],db.find('London')[0]))
})
