import {SaxesParser} from 'saxes'
import {km,same,nearHome} from './geo.js'
export class ImportError extends Error{}
const fail=msg=>{throw new ImportError(msg)}
const damaged='This file looks incomplete or damaged. Export it again and select the complete file.'
const empty='No usable city visits found. Check that your export contains locations, or add cities manually.'
function timestamp(t){
  if(!t)return 0
  const time=Number.isFinite(+t)?+t*(+t<1e11?1000:1):Date.parse(t)
  return time>0 && time<8e12?time:0
}
function coords(obj){
  const v=obj?.latLng??obj?.LatLng??obj
  if(typeof v==='string'){
    const pair=v.match(/-?\d+(?:\.\d+)?/g)
    return {lat:+pair?.[0],lon:+pair?.[1]}
  }
  return {lat:v?.lat??(v?.latitudeE7??v?.latE7)/1e7,lon:v?.lon??(v?.longitudeE7??v?.lngE7)/1e7}
}

// Only retain a cluster while successive fixes stay near its anchor.
function clusters(db){
  const stops=[]
  let current
  function flush(){
    if(!current)return
    const city=db.nearest(current)
    if(city){
      const {time,end,mode,home,visit,count}=current
      const prev=stops.at(-1)
      if(same(prev,city)){
        prev.end=Math.max(prev.end,end)
        prev.time=Math.min(prev.time,time)
        prev.visit||=visit
        prev.home||=home
        prev.count+=count
      }else stops.push({...city,time,end,mode,home,visit,count})
    }
    if(stops.length>150000)fail('Too many separate visits. Import one year at a time.')
  }
  return {
    put(p,time,end=time,visit=false,mode='',home=false){
      if(!(Math.abs(p.lat)<=90&&Math.abs(p.lon)<=180)||(!p.lat&&!p.lon))return
      if(current && km(current,p)<10){
        current.count++
        current.end=Math.max(current.end,end,time)
        current.time=Math.min(time,current.time)
        current.home||=home
        current.mode||=mode
        current.visit||=visit
      }else{
        flush()
        current={...p,time,end:Math.max(time,end),visit,mode,home,count:1}
      }
    },
    finish(){
      flush()
      stops.sort((a,b)=>a.time-b.time)
      const result=[]
      stops.forEach((s,i)=>{
        const before=result.at(-1),next=stops[i+1]
        if(before && next && !s.visit){
          if(s.end-s.time<900000 && (same(before,next)||s.count>1||next.time-before.end<3600000))return
        }
        if(same(before,s)){
          before.end=Math.max(before.end,s.end)
          before.home||=s.home
        }else result.push(s)
      })
      return result
    }
  }
}

// Scan JSON delimiters outside strings. Each record is validated separately;
// the envelope keeps empty arrays instead of the potentially huge payload.
function jsonStream(record){
  let array=0,depth=0,quoted=false,escape=false,item='',outer='',sep='',key=''
  const invalid=()=>fail(damaged)
  return (text,last)=>{
    let mark=0
    for(let i=0;i<text.length;i++){
      const c=text[i]
      if(quoted){
        if(escape)escape=false
        else if(c==='\\')escape=true
        else if(c==='"')quoted=false
        continue
      }
      if(c==='"'){quoted=true;continue}
      if(c==='['||c==='{'){
        if(!array && c==='['){
          const prefix=outer+text.slice(mark,i+1)
          const field=prefix.match(/"(semanticSegments|locations|timelineObjects|rawSignals|frequentPlaces|timelineEdits)"\s*:\s*\[$/)
          if(!depth||field){
            outer=prefix
            key=field?.[1]||''
            mark=i+1;array=depth+1;sep=''
          }
        }else if(depth===array&&array){
          if(c!=='{' || text.slice(mark,i).trim()!==sep)invalid()
          mark=i
        }
        depth++
      }else if(c==='}'||c===']'){
        if(array&&depth===array+1){
          item+=text.slice(mark,i+1)
          record(JSON.parse(item),key)
          mark=i+1;item='';sep=','
        }else if(array&&depth===array){
          if(c!==']'||text.slice(mark,i).trim())invalid()
          array=0;mark=i
        }
        if(--depth<0)invalid()
      }
    }
    if(array){
      if(depth>array)item+=text.slice(mark)
      else {
        const rest=text.slice(mark).trim()
        if(rest && rest!==sep)invalid()
        if(rest)sep=''
      }
    }else outer+=text.slice(mark)
    if(item.length>32e6||outer.length>16e6)fail('A single record is too large. Split your timeline into smaller exports.')
    if(last){
      if(depth||quoted)invalid()
      JSON.parse(outer)
    }
  }
}
function csvStream(out,db){
  let header,delim,field='',row=[],quote=false
  const cache=new Map()
  function line(){
    row.push(field.trim());field=''
    if(!header){
      header=row.map(s=>s.toLowerCase().replace(/[^a-z]/g,''))
      if(!header.some(s=>['latitude','lat','place','city'].includes(s)))fail('CSV needs a header. Use date,latitude,longitude or date,city,country.')
    }else{
      const get=(...keys)=>row[header.findIndex(k=>keys.includes(k))]
      const lat=get('latitude','lat'),lon=get('longitude','lng','lon','long')
      const name=get('city','place')
      const query=name+','+(get('country')||'')
      if(name&&(!lat||!lon)&&!cache.has(query)){
        if(cache.size>5000)cache.clear()
        cache.set(query,db.find(query)[0])
      }
      const city=lat&&lon?{lat:+lat,lon:+lon}:cache.get(query)
      const time=timestamp(get('timestamp','date','time','datetime','timestampms'))
      if(city)out.put(city,time,time,!!name||!get('timestamp','time','datetime','timestampms'))
    }
    row=[]
  }
  return (text,last)=>{
    delim??=text.split(/\r?\n/)[0].match(/[;,\t]/)?.[0]||','
    for(const c of text){
      if(c==='"')quote=!quote
      else if(!quote && c===delim){row.push(field.trim());field=''}
      else if(!quote && c==='\n'){if(field||row.length)line()}
      else field+=c
      if(field.length>1e6||row.length>10000)fail(damaged)
    }
    if(last){if(quote)fail(damaged);if(row.length||field)line()}
  }
}
function xmlStream(out){
  const parser=new SaxesParser()
  let point,time=0,value='',times=[],index=0,inCoordinates=false
  parser.on('doctype',()=>fail('XML document types are unsupported. Export a plain GPX or KML file.'))
  parser.on('opentag',({name,attributes:a})=>{
    value=''
    inCoordinates=/(?:^|:)coordinates$/.test(name)
    if(/^(?:\w+:)?(?:trkpt|rtept|wpt)$/.test(name)){
      point={lat:+a.lat,lon:+a.lon};time=0
    }
    if(/(?:^|:)Placemark$/.test(name)){time=0;times=[];index=0}
  })
  const tuples=t=>{
    for(const pair of t.trim().split(/\s+/)){
      const [lon,lat]=pair.split(',')
      out.put({lat:+lat,lon:+lon},time)
    }
  }
  parser.on('text',t=>{if(inCoordinates)tuples(t);else value+=t})
  parser.on('closetag',({name})=>{
    const tag=name.split(':').pop()
    if(['time','when','begin'].includes(tag)){
      time=timestamp(value)
      if(tag==='when')times.push(time)
    }
    if(point && ['trkpt','rtept','wpt'].includes(tag)){
      out.put(point,time,time,tag==='wpt');point=null
    }
    if(tag==='coordinates')inCoordinates=false
    if(tag==='coord'){
      const [lon,lat]=value.trim().split(/\s+/)
      out.put({lat:+lat,lon:+lon},times[index++]||time)
    }
    value=''
  })
  return (text,last)=>{
    // Force SAX to emit bounded text nodes for very long KML LineStrings.
    if(inCoordinates && !text.includes('<')){
      const cut=text.search(/\s/)
      if(cut>=0)text=text.slice(0,cut+1)+'<!---->'+text.slice(cut+1)
    }
    parser.write(text)
    if(last)parser.close()
  }
}

export async function parse(file,db,progress=()=>{},size=512*1024){
  const out=clusters(db),raw=clusters(db)
  let home
  const record=(r,key)=>{
    if(!r)return
    const visit=r.visit?.topCandidate??r.placeVisit
    const activity=r.activity??r.activitySegment
    const d=visit?.duration??activity?.duration??r
    const t=timestamp(d.startTime??d.startTimestamp??d.startTimestampMs??r.timestamp??r.timestampMs)
    const end=timestamp(d.endTime??d.endTimestamp??d.endTimestampMs)||t
    if(key==='frequentPlaces'&&/home/i.test(r.semanticType||r.label))home=db.nearest(coords(r.placeLocation))
    if(visit)out.put(coords(visit.placeLocation??visit.location??visit.otherCandidateLocations?.[0]),t,end,true,'',/home/i.test(visit.semanticType||visit.location?.semanticType))
    if(activity){
      const path=activity.waypointPath?.waypoints
      const a=activity.start??activity.startLocation,b=activity.end??activity.endLocation
      out.put(coords(a?.latitudeE7!=null||a?.latLng||typeof a==='string'?a:path?.[0]),t)
      out.put(coords(b?.latitudeE7!=null||b?.latLng||typeof b==='string'?b:path?.at(-1)),end,end,false,activity.topCandidate?.type||activity.activityType)
    }
    for(const p of r.timelinePath||[])out.put(coords(p.point),timestamp(p.time)||t+(+p.durationMinutesOffsetFromStartTime||0)*60000)
    if(r.position && !(r.position.accuracyMeters>300))raw.put(coords(r.position),timestamp(r.position.timestamp))
    if(r.latitudeE7!=null && !(r.accuracy>300))raw.put(coords(r),t)
  }
  if(!file.size)fail('The selected file is empty. Choose a complete export.')
  const decoder=new TextDecoder()
  let write
  try{
    for(let i=0;i<file.size;i+=size){
      const last=i+size>=file.size
      const text=decoder.decode(await file.slice(i,i+size).arrayBuffer(),{stream:!last})
      if(!write){
        if(text.startsWith('PK'))fail('This is a ZIP archive. Unzip it first, then choose a Timeline JSON, GPX, KML or CSV file.')
        write=/^\s*[{\[]/.test(text)?jsonStream(record):/^\s*</.test(text)?xmlStream(out):csvStream(out,db)
      }
      write(text,last)
      progress(Math.min(1,(i+size)/file.size))
    }
  }catch(e){if(e instanceof ImportError)throw e;fail(damaged)}
  let stops=out.finish()
  if(!stops.length)stops=raw.finish()
  if(!stops.length)fail(empty)
  if(home)for(const s of stops)if(nearHome(s,home))s.home=true
  return stops
}
