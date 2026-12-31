import '@fontsource-variable/dm-sans/wght.css'
import '@fontsource/instrument-serif/400-italic.css'
import './style.css'
import {icon as i} from './icons.js'
import {player,stop,graphics} from './player.js'
import {story,select} from './story.js'
import {homeOf,nearHome,same,isFlight,km} from './geo.js'
import {byteLimit,compactHeight} from './size.js'

const $=s=>document.querySelector(s)
const app=$('#app')
const logo='<img src="/orbit.svg" width="45" height="42" alt="">Orbitale'
const brand=`<button class="brand" data-go="home">${logo}</button>`
const privacy=`<button class="privacy" data-go="privacy">${i('ShieldCheck',18)}<span>Processed on your device. No uploads.</span></button>`
const guideButton=`<button class="guide" data-go="guide">${i('BookOpen',17)}Timeline guide</button>`
const upload=`<button class="primary" data-go="upload">${i('Upload',21)}Import timeline</button>`
const add=`<button class="secondary" data-go="manual">${i('Plus',21)}Add manually</button>`
const dialog=document.createElement('dialog')
document.body.append(dialog)
const filePicker=Object.assign(document.createElement('input'),{type:'file',multiple:true,accept:'.json,.csv,.gpx,.kml'})
const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const date=t=>t?new Date(t).toISOString().slice(0,10):''
const pretty=t=>t?new Date(t).toLocaleDateString('en-GB',{year:'numeric',month:'short',day:'numeric',timeZone:'UTC'}):'Undated'
const button=(action,ic,title,on=false)=>`<button class="icon ${on?'active':''}" data-go="${action}" aria-label="${title}" title="${title}">${i(ic,18)}</button>`
const defaults=()=>({hide:true,home:null,from:'',to:'',seconds:15,format:'9:16',fps:30,theme:0,music:false})
let opts=defaults(),stops=[],page='landing',worker,offset=0,results=[],cancel,fileURL,selected,manualDate=date(Date.now())
function go(html,screen){
  stop()
  if(fileURL){URL.revokeObjectURL(fileURL);fileURL=null}
  page=screen
  dialog.close()
  app.innerHTML=html
  window.scrollTo(0,0)
}
function landing(){
  opts=defaults();stops=[];selected=null;results=[];offset=0
  manualDate=date(Date.now());dialog.replaceChildren()
  worker?.terminate();worker=null
  go(`<main class="home">
    <header>${brand}<nav><button class="how" data-go="how">How it works</button>${guideButton}<button class="mobile" data-go="menu" aria-label="Menu">${i('Menu',25)}</button></nav></header>
    <section class="hero player"></section>
    <section class="intro">
      <h1>Your travels,<br><em>in motion.</em></h1>
      <p>Turn your location history into a cinematic<br class="wide"> globe video, ready to share.</p>
      <div class="actions">${upload}${add}</div>
      <div class="formats">Google Timeline <b>·</b> GPX <b>·</b> KML <b>·</b> CSV</div>
    </section>
    <footer>${privacy}</footer>
  </main>`,'landing')
  player($('.hero'))
}
function modal(title,body,locked=false){
  dialog.innerHTML=`<div class="modalTitle"><h2>${title}</h2>${locked?'':button('close','X','Close')}</div>${body}`
  dialog.oncancel=e=>{if(locked)e.preventDefault()}
  if(!dialog.open)dialog.showModal()
}
function error(text){modal('Something went wrong',`<p role="alert">${escape(text)}</p><button class="secondary" data-go="close">Go back</button>`)}
function instructions(steps){
  return steps.map(([ic,title,detail],idx)=>`<div class="step"><div>${i(ic,26)}<small>${idx+1}</small></div><section><strong>${title}</strong><p>${detail}</p></section></div>`).join('')
}
function guide(ios=/iPhone|iPad/.test(navigator.userAgent)){
  modal('Get your Google Timeline',`<div class="seg">
    <button data-go="android" class="${ios?'':'active'}">Android</button><button data-go="ios" class="${ios?'active':''}">iPhone</button></div>
    ${instructions(ios?[
      ['UserRound','Open Google Maps','Tap your profile photo or initial, then Settings.'],
      ['MapPin','Open Location & Privacy','Tap Export Timeline data.'],
      ['FolderDown','Save to Files','Choose a folder and tap Save. Import location-history.json here.']
    ]:[
      ['Settings','Open phone Settings','Tap Location, then Location services.'],
      ['MapPin','Choose Timeline','Tap Export Timeline data, then Continue.'],
      ['FolderDown','Save the JSON file','Pick a folder and tap Save. Come back here to import the file.']
    ])}
    <details><summary>Older Takeout, GPX, KML or CSV?</summary><p>Unzip Takeout first. Choose Records.json or select monthly Semantic Location History files together. For CSV use date,city,country or timestamp,latitude,longitude with ISO dates. GPX and KML can also be undated.</p></details>
    ${upload}`)
}
function how(){
  modal('How it works',instructions([
    ['FolderOpen','Start with your travels','Choose a Google Timeline, GPX, KML or CSV file. You can also add cities and dates yourself.'],
    ['MapPin','Pick the moments','Check the city names and home guess. Star highlights, hide home and remove any stops you want to keep private.'],
    ['Film','Make your film','Choose a style, preview the journey and save a 1080p MP4. Keep this tab open during export.']
  ])+`<div class="actions">${guideButton}<button class="primary" data-go="close">Got it</button></div>`)
}
function db(){
  if(worker)return worker
  worker=new Worker(new URL('./worker.js',import.meta.url),{type:'module'})
  worker.onerror=e=>{e.preventDefault();worker.terminate();worker=null;error('The import stopped. Close other tabs and try a smaller file.')}
  worker.onmessage=({data:d})=>{
    if(d.error)return error(d.error)
    if(d.query!==undefined){
      if(!dialog.open||$('#city')?.value!==d.query)return
      results=d.results
      $('#suggest').innerHTML=results.map((s,j)=>`<button data-go="pick:${j}">${i('MapPin',16)} ${escape(s.name)} <small>${escape(s.country)}</small></button>`).join('')||'<p>No matches. Try a larger nearby city or a local spelling.</p>'
    }else if(d.progress!==undefined){
      if($('#reading'))$('#reading').value=d.progress
    }else{
      const prior=stops.length
      stops=stops.concat(d.stops).sort((a,b)=>a.time-b.time)
      opts.home=prior?homeOf(stops):d.home
      opts.hide=true;offset=0
      review()
    }
  }
  return worker
}
function read(files){
  if(!files.length)return
  modal('Finding your journeys',`<p>Reading locations and naming cities on this device.</p><progress id="reading" max="1" value="0"></progress><button class="secondary" data-go="cancelImport">Cancel</button>`,true)
  db().postMessage({files:Array.from(files)})
}
filePicker.onchange=()=>{read(filePicker.files);filePicker.value=''}
window.addEventListener('dragover',e=>e.preventDefault())
window.addEventListener('drop',e=>{e.preventDefault();if(['landing','review'].includes(page)&&!dialog.open)read(e.dataTransfer.files)})
function manual(){
  selected=null;results=[]
  modal('Add a place',`<label for="city">City</label><input id="city" autofocus type="search" placeholder="Search for a city" autocomplete="off" spellcheck="false" autocorrect="off">
    <div id="suggest"></div>
    <label for="date">Visit date</label><input id="date" type="date" min="1900-01-01" max="2100-12-31" value="${manualDate}">
    <p class="sub">The first place is the default home guess. You can change it in review.</p>
    <button data-go="savePlace" class="primary" disabled>${i('Plus')}Add place</button>`)
  $('#city').oninput=()=>{
    selected=null;results=[];$('#suggest').innerHTML='';$('[data-go=savePlace]').disabled=true
    const query=$('#city').value
    if(query.trim())db().postMessage({query})
  }
  $('#city').onkeydown=e=>{if(e.key==='Enter'&&results.length)pick(0)}
}
function pick(idx){
  selected=results[idx]
  $('#city').value=`${selected.name}, ${selected.country}`
  $('#suggest').innerHTML=''
  $('[data-go=savePlace]').disabled=false
}
function savePlace(){
  if(!selected)return
  const dateField=$('#date')
  if(!dateField.value||!dateField.checkValidity()){
    dateField.required=true;dateField.reportValidity();return
  }
  const time=Date.parse(dateField.value)
  const visit={...selected,time,end:time}
  manualDate=date(time+86400000)
  stops.push(visit);stops.sort((a,b)=>a.time-b.time)
  if(!opts.home)opts.home=visit
  offset=Math.floor(stops.indexOf(visit)/40)*40
  review()
}
function layout(title,content,screen,back='home',backTitle='Start over'){
  go(`<main class="studio"><header>${brand}<button class="back" data-go="${back}">${i('ArrowLeft',17)}${backTitle}</button></header>
    <article><h2>${title}</h2>${content}</article></main>`,screen)
}
function review(){
  layout('Your journey',`<div class="review">
    <section class="list panel">
      <div class="row"><strong>${stops.length} ${stops.length===1?'visit':'visits'}</strong><button class="text" data-go="manual">${i('Plus',18)}Add place</button></div>
      <div class="visits"></div><div id="pages"></div>
    </section>
    <section class="options panel">
      <h3>Choose your stops</h3>
      <p>Star your highlights. We’ll fill the remaining time with bigger trips. Check the city and home guesses before sharing.</p>
      <label class="row"><span>${i('EyeOff',17)}Hide home</span><input id="hide" type="checkbox" ${opts.hide?'checked':''}></label>
      <p id="homeGuess"></p>
      <div class="dates"><label>From<input id="from" type="date" value="${opts.from}"></label><label>To<input id="to" type="date" value="${opts.to}"></label></div>
      ${stops.some(s=>!s.time)?'<p>Undated visits are skipped when you choose dates.</p>':''}
      <div id="summary"></div>
      <button class="primary" id="next" data-go="style">Style your film ${i('ArrowRight',18)}</button>
      <button class="text" data-go="upload">${i('Upload',16)}Import more files</button>
    </section></div>`,'review')
  for(const key of ['from','to','hide'])$('#'+key).onchange=e=>{opts[key]=key==='hide'?e.target.checked:e.target.value;refresh()}
  refresh()
}
function refresh(){
  const chosen=select(stops,opts)
  const limit=Math.floor(opts.seconds/2.5)
  const home=opts.home
  $('#homeGuess').textContent=`Home: ${home.name}. ${opts.hide?'Places within 25 km are hidden.':'Home can appear in the video.'} Tap a house icon to change it.`
  const scroll=$('.visits').scrollTop
  $('.visits').innerHTML=stops.slice(offset,offset+40).map((s,index)=>{
    const j=index+offset,homeMatch=same(s,home),included=chosen.some(v=>v===s||(same(s,v)&&v.end===s.end&&v.time>=s.time)),hidden=opts.hide&&nearHome(s,home)
    const detail=s.removed?'Removed':hidden?'Hidden':included?'In film':'Skipped'
    return `<div class="visit ${included?'':'dim'}"><div><strong>${escape(s.name)}</strong><small>${escape(s.country)} · ${pretty(s.time)}</small><small>${detail}${homeMatch?' · Home':''}</small></div>
    ${button(`homeSet:${j}`,'House','Set home to '+escape(s.name),homeMatch)}
    ${button(`star:${j}`,'Star','Highlight '+escape(s.name),s.star)}
    ${button(`remove:${j}`,s.removed?'RotateCcw':'Trash2',(s.removed?'Restore ':'Remove ')+escape(s.name))}</div>`
  }).join('')
  $('.visits').scrollTop=scroll
  $('#pages').innerHTML=stops.length>40?`<div class="row"><button data-go="prev" ${offset?'':'disabled'}>Previous</button>${offset+1}–${Math.min(offset+40,stops.length)}<button data-go="next" ${offset+40<stops.length?'':'disabled'}>Next</button></div>`:''
  let warning=opts.to&&opts.from>opts.to?'Choose an end date after the start date.':chosen.length<2?'You need two visible cities. Add another place, adjust the dates or turn off Hide home if it’s safe to share.':chosen.length>limit?'Too many highlights. Unstar some or choose a longer film.':''
  $('#summary').innerHTML=`<div class="seg">${[15,30,60].map(v=>`<button class="${opts.seconds===v?'active':''}" data-go="length:${v}">${v}s</button>`).join('')}</div>`+
    (warning?`<p class="warn">${warning}</p>`:`<p>${chosen.length} stops selected · up to ${limit} in ${opts.seconds}s</p>`)
  $('#next').disabled=!!warning
}
function style(){
  const chosen=select(stops,opts)
  const film=story(chosen,opts.seconds)
  function group(title,key,labels,values=labels){
    return `<h4>${title}</h4><div class="seg">${labels.map((l,j)=>`<button data-go="${key}:${values[j]}" class="${opts[key]===values[j]?'active':''}">${l}</button>`).join('')}</div>`
  }
  layout('Style your film',`<div class="review style">
    <section class="theater"><div class="player preview" style="--ratio:${opts.format.replace(':','/')}"></div></section>
    <section class="panel options">
    ${group('Theme','theme',['Midnight','Daylight','Aurora'],[0,1,2])}
    ${group('Format','format',['9:16','1:1','16:9'])}
    ${group('Duration','seconds',['15s','30s','60s'],[15,30,60])}
    ${group('Frame rate','fps',['30 fps','60 fps'],[30,60])}
    <label class="row"><span>${i('Music2',18)}Night Crossing</span><input type="checkbox" aria-label="Include music" id="music" ${opts.music?'checked':''}></label>
    <p>Original soundtrack · 120 BPM</p>
    ${film.regional?'<p>Regional close-ups show city-to-city routes. Your exact GPS trace stays private.</p>':''}
    <p>Ends with a recap and a short Orbitale invitation.</p>
    <details><summary>${chosen.length} stops · ${Math.round(film.total).toLocaleString('en-US')} km</summary>
    ${film.legs.map(l=>`<p>${i(l.flight?'Plane':'Route',15)} ${escape(l.a.name)} → ${escape(l.b.name)} · ${Math.round(km(l.a,l.b))} km</p>`).join('')}</details>
    <button class="primary" data-go="render">${i('Download')}Export MP4 · 1080p</button>
    <button class="secondary compact" data-go="compact">${i('Smartphone')}Export under 10 MB</button>
    <small class="sizeNote">WhatsApp Status · ${compactHeight(opts.seconds)}p · 30 fps</small>
    </section></div>`,'style','review','Edit stops')
  $('#music').onchange=e=>{opts.music=e.target.checked;player($('.preview'),film,opts.theme,opts.music)}
  player($('.preview'),film,opts.theme,opts.music)
}
function ready(versions,compact){
  const file=versions.get(compact)
  const share=navigator.canShare?.({files:[file]})
  const fits=file.size<byteLimit
  const alternate=compact?'Full quality · 1080p':'Under 10 MB · WhatsApp Status'
  layout('Your film is ready',`<section class="done"><video controls playsinline loop></video>
    <p>MP4 · ${opts.format} · ${compact?compactHeight(opts.seconds):1080}p · ${compact?30:opts.fps} fps · ${(file.size/1e6).toFixed(2)} MB</p>
    <div class="actions"><a class="primary" download="${file.name}">${i('Download')}Download MP4</a>${share?`<button class="secondary" id="share">${i('Share')}Share</button>`:''}</div>
    ${fits?`<p class="fits">${i('Check',17)} Under 10 MB for WhatsApp Status</p>`:''}
    ${compact||!fits||versions.has(!compact)?`<button class="secondary compact" id="alternate">${i(compact?'Film':'Smartphone',18)}${versions.has(!compact)?'View':'Export'} ${alternate}</button>`:''}
    <p>Save your film before closing this tab.</p></section>`,'done','style','Edit film')
  fileURL=URL.createObjectURL(file)
  $('video').src=$('a[download]').href=fileURL
  if(share)$('#share').onclick=()=>navigator.share({files:[file]}).catch(e=>{if(e.name!=='AbortError')error('Sharing failed. Download the MP4 and share it from Files instead.')})
  if($('#alternate'))$('#alternate').onclick=()=>{
    $('video').pause()
    if(versions.has(!compact))ready(versions,!compact)
    else render(!compact,versions)
  }
}
async function render(compact=false,versions=new Map()){
  const film=story(select(stops,opts),opts.seconds)
  stop()
  cancel=new AbortController()
  const signal=cancel.signal
  modal(compact?'Making a video under 10 MB':'Making your film',`<p>Rendering each frame on your device. Keep this tab open and your screen unlocked.</p><progress max="1" value="0"></progress><div class="row"><span id="percent">Preparing…</span><button data-go="cancel" class="secondary">Cancel</button></div>`,true)
  const restore=()=>versions.size?dialog.close():style()
  let lock
  try{
    lock=await navigator.wakeLock?.request('screen').catch(()=>null)
    const {exportFilm}=await import('./export.js')
    const renderer=await graphics
    if(!renderer)throw Error()
    const file=await exportFilm(renderer,film,{...opts,compact},(p,attempt)=>{
      $('progress').value=p;$('#percent').textContent=`${attempt?'Reducing file size · ':''}${Math.floor(p*100)}%`
    },signal)
    if(signal.aborted){restore();return}
    versions.set(compact,file)
    ready(versions,compact)
  }catch(e){
    restore()
    if(!signal.aborted)error(e.name==='ExportError'?e.message:'The video encoder stopped. Try 15 seconds at 30 fps in the latest Chrome or Safari, with other tabs closed.')
  }finally{lock?.release().catch(()=>{})}
}
document.addEventListener('click',e=>{
  const el=e.target.closest('[data-go]')
  if(!el||el.disabled)return
  const [act,value,extra]=el.dataset.go.split(':')
  const j=+value
  const actions={
    close:()=>dialog.close(),how,guide:()=>guide(),ios:()=>guide(true),android:()=>guide(false),
    privacy:()=>modal('Private by design',`<p>Your files, city searches and video stay on this device. There are no uploads, analytics or location logs. The app downloads its maps, fonts, city list and soundtrack from this site.</p><p>Home is a guess. Check the stops before sharing. Start over or close the tab to clear the session. Saved videos stay in your files.</p><a href="/credits.txt" target="_blank" rel="noopener">Map, city, music and font licences</a>`),
    menu:()=>modal('Orbitale',`<div class="menu"><button data-go="how">How it works</button>${guideButton}${privacy}</div>`),
    home:()=>stops.length?modal('Start over?',`<p>This clears your places and unsaved film from this tab.</p><button class="primary" data-go="reset">Clear and start over</button>`):landing(),
    reset:landing,upload:()=>{dialog.close();filePicker.click()},manual,pick:()=>pick(j),savePlace,
    cancelImport:()=>{worker.terminate();worker=null;dialog.close()},
    review,homeSet:()=>{opts.home=stops[j];refresh()},remove:()=>{stops[j].removed=!stops[j].removed;refresh()},
    star:()=>{stops[j].star=!stops[j].star;refresh()},
    prev:()=>{offset-=40;refresh();$('.visits').scrollTop=0},next:()=>{offset+=40;refresh();$('.visits').scrollTop=0},
    length:()=>{opts.seconds=j;refresh()},style,render,compact:()=>render(true),cancel:()=>cancel.abort()
  }
  if(['format','theme','seconds','fps'].includes(act)){
    const prev=opts[act]
    opts[act]=extra?value+':'+extra:j
    if(select(stops,opts).length>Math.floor(opts.seconds/2.5)){
      opts[act]=prev;error('Too many highlights for this duration. Edit your stops to unstar some, or choose a longer film.')
    }else{
      const y=window.scrollY;style();window.scrollTo(0,y)
    }
  }else actions[act]?.()
})
landing()
