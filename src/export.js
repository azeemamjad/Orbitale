import {Output,BufferTarget,Mp4OutputFormat,CanvasSource,EncodedAudioPacketSource,EncodedPacketSink,Input,BufferSource,MP4,canEncodeVideo} from 'mediabunny'
import {compactHeight,fitVideo} from './size.js'

export class ExportError extends Error{constructor(message){super(message);this.name='ExportError'}}
export async function exportFilm(renderer,film,options,progress,signal){
  const {theme,music,fps,compact}=options
  if(theme===1&&!await renderer.daylight)throw new ExportError('The daylight map could not load. Reconnect or select Midnight.')
  if(film.regional)await renderer.prepare(film).catch(()=>{})
  await document.fonts.ready
  let soundtrack
  if(music){
    try{
      const data=await fetch(`/score${film.seconds}.m4a`,{signal})
      if(!data.ok)throw Error()
      soundtrack=await data.arrayBuffer()
    }catch{throw new ExportError('The soundtrack could not load. Reconnect or turn music off and try again.')}
  }
  const run=(bitrate,attempt=0)=>{
    progress(0,attempt)
    return encode(renderer,film,options,bitrate,soundtrack,p=>progress(p,attempt),signal)
  }
  if(!compact)return run(fps===60?12500000:8500000)
  const file=await fitVideo(film.seconds,soundtrack?.byteLength||0,run,signal)
  if(!file)throw new ExportError('This browser could not fit the film under 10 MB. Try a shorter duration or turn off music.')
  return file
}

async function encode(renderer,film,{format,theme,fps:requestedFps,compact},bitrate,soundtrack,progress,signal){
  const fps=compact?30:requestedFps
  const short=compact?compactHeight(film.seconds):1080,long=short*16/9
  const width=format==='16:9'?long:short,height=format==='9:16'?long:short
  const native=globalThis.VideoEncoder&&await canEncodeVideo('avc',{width,height,bitrate,frameRate:fps}).catch(()=>false)
  signal.throwIfAborted()
  const canvas=Object.assign(document.createElement('canvas'),{width,height})
  const output=new Output({format:new Mp4OutputFormat({fastStart:'in-memory'}),target:new BufferTarget()})
  const video=native?new CanvasSource(canvas,{codec:'avc',bitrate,keyFrameInterval:2}):null
  if(video)output.addVideoTrack(video,{frameRate:fps})
  let audio,input,packets,decoderConfig,packet
  if(soundtrack){
    try{
      input=new Input({source:new BufferSource(soundtrack),formats:[MP4]})
      const track=await input.getPrimaryAudioTrack()
      decoderConfig=await track.getDecoderConfig()
      packets=new EncodedPacketSink(track).packets()
      packet=(await packets.next()).value
      if(native){
        audio=new EncodedAudioPacketSource('aac')
        output.addAudioTrack(audio)
      }
    }catch{input?.dispose();throw new ExportError('The soundtrack could not load. Reconnect or turn music off and try again.')}
  }
  const frames=film.seconds*fps
  let fallback
  try{
    if(native)await output.start()
    else {
      const {createH264MP4WorkerEncoder}=await import('h264-mp4-encoder')
      fallback=await createH264MP4WorkerEncoder({width,height,frameRate:fps,workers:2,kbps:Math.floor(bitrate/1000),speed:6,groupOfPictures:30})
      if(soundtrack)fallback.addAudioTrack({...decoderConfig,codec:'aac'})
    }
    let last=performance.now()
    for(let i=0;i<frames;i++){
      signal.throwIfAborted()
      renderer.draw(canvas,film,i/fps,theme)
      if(native)await video.add(i/fps,1/fps)
      else await fallback.addFrame(canvas)
      while(packet&&packet.timestamp<(i+1)/fps){
        if(packet.timestamp>=0){
          if(native)await audio.add(packet,{decoderConfig})
          else fallback.addAudioChunk(packet.data,packet.duration)
        }
        packet=(await packets.next()).value
      }
      if(performance.now()-last>125){
        progress((i+1)/frames)
        await new Promise(resolve=>setTimeout(resolve,0))
        last=performance.now()
      }
    }
    signal.throwIfAborted()
    if(native)await output.finalize()
    const bytes=native?output.target.buffer:await fallback.finalize()
    return new File([bytes],compact?'Orbitale-Status.mp4':'Orbitale.mp4',{type:'video/mp4'})
  }catch(error){
    if(native)await output.cancel().catch(()=>{})
    throw error
  }finally{
    input?.dispose();fallback?.delete()
    canvas.width=canvas.height=1
  }
}
