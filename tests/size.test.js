import {test} from 'node:test'
import assert from 'node:assert/strict'
import {byteLimit,fitVideo} from '../src/size.js'

test('compact export accounts for audio and container bytes before encoding',async()=>{
  for(const seconds of [15,30,60]){
    const audio=20000*seconds
    const result=await fitVideo(seconds,audio,rate=>({size:rate*seconds/8+audio+100000}),new AbortController().signal)
    assert(result.size<byteLimit)
    assert(result.size>9_300_000)
  }
})
test('exactly 10 MB triggers a lower bitrate and recheck',async()=>{
  const rates=[]
  const file=await fitVideo(15,300000,(rate,i)=>{
    rates.push(rate)
    return {size:i?9_500_000:10_000_000}
  },new AbortController().signal)
  assert.equal(file.size,9_500_000)
  assert(rates[1]<rates[0])
})
test('oversize output is never offered and cancellation stops retries',async()=>{
  const controller=new AbortController()
  let calls=0
  assert.equal(await fitVideo(60,0,()=>{calls++;return {size:12_000_000}},controller.signal),null)
  assert.equal(calls,3)
  await assert.rejects(fitVideo(30,0,()=>{
    controller.abort()
    return {size:11_000_000}
  },controller.signal),{name:'AbortError'})
})
