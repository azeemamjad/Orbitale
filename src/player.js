import {icon} from './icons.js'
import {sample,story} from './story.js'
import {renderer} from './globe.js'
export const graphics=renderer().catch(()=>null)
let dispose=()=>{}
export const stop=()=>dispose()
const clock=t=>`${Math.floor(t/60)}:${String(Math.floor(t%60)).padStart(2,'0')}`
export function player(box,film=null,theme=0,music=false){
  dispose()
  const demo=!film
  film??=story(sample,30,true)
  const duration=film.seconds
  box.innerHTML=`<canvas aria-label="${demo?'Sample journey':'Film preview'}"></canvas>
    <div class="controls">
      <button class="round toggle" aria-label="Pause">${icon('Pause',17)}</button>
      <div class="scrub"><div>${demo?'<span>Sample journey</span>':'<span>Preview</span>'}<small><time>0:00</time> / ${clock(duration)}</small></div>
      <input aria-label="Seek" type="range" min="0" max="${duration}" step=".01" value="0"></div>
      ${demo||music?`<button class="sound" aria-label="Unmute">${icon('VolumeX')}</button>`:''}
      <button class="expand" aria-label="Expand preview">${icon('Maximize',18)}</button>
    </div>`
  const $=sel=>box.querySelector(sel)
  const canvas=$('canvas'),toggle=$('.toggle'),seek=$('input'),sound=$('.sound'),expand=$('.expand')
  const audio=new Audio(`/score${duration}.m4a`)
  audio.loop=true
  let time=demo?1.55:0,playing=!matchMedia('(prefers-reduced-motion: reduce)').matches,unmuted=music
  let last=0,raf,dead=false,dirty=true,render,full=false
  function update(){
    toggle.innerHTML=icon(playing?'Pause':'Play',17)
    toggle.ariaLabel=playing?'Pause':'Play'
    if(sound){
      sound.innerHTML=icon(unmuted?'Volume2':'VolumeX')
      sound.ariaLabel=unmuted?'Mute':'Unmute'
    }
    if(!unmuted||!playing||document.hidden)audio.pause()
    else {
      audio.currentTime=time
      audio.play().catch(e=>{
        if(dead||e.name==='AbortError')return
        unmuted=false;audio.pause()
        if(sound){sound.innerHTML=icon('VolumeX');sound.ariaLabel='Unmute'}
        if(audio.error){
          const message=document.createElement('p')
          message.className='audioError'
          message.textContent='Music could not load. Reconnect and unmute to retry.'
          box.append(message);setTimeout(()=>message.remove(),5500)
        }
      })
    }
    last=0;dirty=true
  }
  function size(){
    const d=Math.min(devicePixelRatio,demo?1.6:2.5,2048/Math.max(1,canvas.clientWidth))
    canvas.width=Math.max(1,Math.round(canvas.clientWidth*d))
    canvas.height=Math.max(1,Math.round(canvas.clientHeight*d))
    dirty=true
  }
  const observer=new ResizeObserver(size)
  observer.observe(canvas)
  function loop(now){
    if(dead)return
    raf=requestAnimationFrame(loop)
    if(!render||(!playing&&!dirty)||(!dirty&&now-last<31))return
    if(playing && last)time=unmuted&&!audio.paused?audio.currentTime:(time+(now-last)/1000)%duration
    if(time>=duration)time=0
    last=now;dirty=false
    seek.value=time
    seek.style.setProperty('--pos',`${100*time/duration}%`)
    $('time').textContent=clock(time)
    try{render.draw(canvas,film,time,theme,demo&&!full)}
    catch{failure()}
  }
  function failure(){
    dispose()
    box.innerHTML='<p class="failed">Earth could not load. Check your connection and enable WebGL 2 in a recent browser, then refresh.</p>'
  }
  graphics.then(async r=>{
    if(dead)return
    if(!r)return failure()
    if(film.regional){
      const message=document.createElement('p')
      message.className='mapStatus'
      message.textContent='Preparing the regional map…'
      box.prepend(message)
      await r.prepare(film).catch(()=>{})
      if(dead)return
      message.remove()
      if(!film.atlas){
        message.textContent='Map details could not load. Reconnect and reopen the preview to retry.'
        box.prepend(message)
      }
      last=0
      if(unmuted&&!audio.paused)audio.currentTime=0
    }
    render=r
    r.daylight.then(()=>dirty=true)
    size()
    raf=requestAnimationFrame(loop)
  })
  toggle.onclick=()=>{playing=!playing;update()}
  if(sound)sound.onclick=()=>{if(audio.error)audio.load();unmuted=!unmuted;update()}
  seek.oninput=()=>{time=Number(seek.value);if(unmuted)audio.currentTime=time;last=0;dirty=true}
  expand.onclick=()=>{
    full=!full
    box.classList.toggle('expanded',full)
    expand.ariaLabel=full?'Exit expanded preview':'Expand preview'
    expand.innerHTML=icon(full?'Minimize':'Maximize',18)
    size()
  }
  function escape(e){if(full&&e.key==='Escape')expand.click()}
  document.addEventListener('keydown',escape)
  document.addEventListener('visibilitychange',update)
  update()
  dispose=()=>{
    dead=true;cancelAnimationFrame(raf);audio.pause()
    observer.disconnect()
    document.removeEventListener('keydown',escape)
    document.removeEventListener('visibilitychange',update)
    box.classList.remove('expanded')
  }
}
