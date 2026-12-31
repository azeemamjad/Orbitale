export const rad = Math.PI / 180
export function km(a,b){
  const h=Math.sin((b.lat-a.lat)*rad/2)**2+
    Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin((b.lon-a.lon)*rad/2)**2
  return 12742*Math.asin(Math.sqrt(Math.min(1,h)))
}

const regions=new Intl.DisplayNames(['en'],{type:'region'})
const alias={'new york city':'New York','kiev':'Kyiv','tokyo':'Tokyo','bombay':'Mumbai','bangalore':'Bengaluru','delhi':'Delhi','munich':'Munich','rome':'Rome','vienna':'Vienna','athens':'Athens','florence':'Florence','cairo':'Cairo','venice':'Venice','lisbon':'Lisbon','naples':'Naples','milan':'Milan','prague':'Prague','copenhagen':'Copenhagen','warsaw':'Warsaw','moscow':'Moscow'}
const enNames={Roma:'Rome',München:'Munich',Wien:'Vienna',Firenze:'Florence',Venezia:'Venice',Napoli:'Naples',Milano:'Milan',Praha:'Prague',Lisboa:'Lisbon',Warszawa:'Warsaw',København:'Copenhagen',Athína:'Athens'}
const norm=s=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim()
export function catalog(rows){
  const grid=new Map()
  const all=rows.map(([local,code,lat,lon,pop,ascii])=>{
    const name=enNames[local]||alias[norm(local)]||local
    const city={name,code,lat,lon,pop,country:regions.of(code)||code}
    const key=Math.floor(lat)*360+Math.floor(lon)
    if(!grid.has(key))grid.set(key,[])
    grid.get(key).push(city)
    return {city,terms:[...new Set([name,local,ascii].filter(Boolean).map(norm))]}
  })
  return {
    find(query){
      const [word,region]=norm(query).split(/,\s*/)
      if(!word)return []
      const exact=[],prefix=[]
      for(const {city,terms} of all){
        if(region && !norm(city.country).startsWith(region) && city.code.toLowerCase()!==region)continue
        if(terms.includes(word))exact.push(city)
        else if(prefix.length<8 && terms.some(s=>s.startsWith(word)))prefix.push(city)
      }
      return exact.concat(prefix).slice(0,8)
    },
    nearest(point){
      let score=Infinity,best
      const width=Math.min(30,Math.ceil(1/Math.cos(rad*point.lat)))
      for(let y=Math.floor(point.lat)-1;y<=Math.floor(point.lat)+1;y++)
        for(let x=Math.floor(point.lon)-width;x<=Math.floor(point.lon)+width;x++){
          const list=grid.get(y*360+((x+540)%360)-180)
          if(list)for(const city of list){
            const d=km(point,city)
            const s=d-Math.min(10,Math.sqrt(city.pop)/200)
            if(s<score){score=s;best=city}
          }
        }
      return score<95?best:null
    }
  }
}

export const same=(a,b)=>a && b && (a.lat===b.lat&&a.lon===b.lon)
export function isFlight(a,b){
  const distance=km(a,b)
  if(b.mode && distance>60)return /flight|fly|airplane|flying/i.test(b.mode)
  return distance>1000 || (distance>160 && distance/Math.max(.15,(b.time-a.end)/3600000)>290)
}

export function homeOf(stops){
  const stats=new Map()
  for(const s of stops){
    if(s.home)return s
    const key=s.lat+','+s.lon
    const info=stats.get(key)||{s,score:0}
    info.score+=1+Math.min(4,(s.end-s.time)/28800000)
    stats.set(key,info)
  }
  return [...stats.values()].sort((a,b)=>b.score-a.score)[0]?.s
}
export const nearHome=(s,h)=>!!h && km(s,h)<25
