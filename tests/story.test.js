import {test} from 'node:test'
import assert from 'node:assert/strict'
import {story,sample,select} from '../src/story.js'
import {km} from '../src/geo.js'
test('home, nearby places, removed stops and time filters never reach the renderer',()=>{
  const nearby={...sample[0],lat:51.49,star:true}
  const stops=[...sample,nearby,{...sample[2],time:0,end:0}]
  stops[3]={...stops[3],removed:true,star:true}
  const film=select(stops,{home:sample[0],hide:true,from:'2025-04-01',to:'2025-06-30',seconds:15})
  assert.deepEqual(film.map(s=>s.name),['Singapore','Los Angeles'])
})
test('durations align with 120 BPM, distance matches visible routes',()=>{
  for(const seconds of [15,30,60]){
    const film=story(sample,seconds)
    assert.equal(film.legs.at(-1).start+film.legs.at(-1).length,seconds-3.5)
    assert.equal(film.intro,1.5)
    assert.equal(film.cities,6)
    assert.equal(film.countries,5)
    assert.ok(film.legs.every(l=>Number.isInteger(l.start*2)&&l.length>=1))
    assert.equal(film.total,film.legs.reduce((d,l)=>d+km(l.a,l.b),0))
  }
})
test('commutes do not crowd regional highlights out of a short film',()=>{
  const visits=[0,1,2,3,4,1,4,1,4,1,5].map((id,i)=>({
    name:'Stop '+id,country:'Local',lat:40,lon:id/3,
    time:i*86400000,end:(i+.4)*86400000,visit:true
  }))
  const chosen=select(visits,{seconds:15})
  const film=story(chosen,15)
  assert.equal(film.cities,6)
  assert.equal(film.regional,true)
  assert.ok(film.legs.every(s=>s.regional))
  assert.equal(story(sample,30,true).regional,false)
})
test('short films keep stars and avoid zero distance flights',()=>{
  const visits=Array.from({length:50},(_,i)=>({...sample[i%6],star:i===25}))
  const chosen=select(visits,{seconds:15})
  assert.ok(chosen.length<=6)
  assert.ok(chosen.includes(visits[25]))
  assert.ok(story(chosen,15).legs.every(l=>l.distance>0))
})
