import {isFlight,km,same,nearHome} from './geo.js'

export const sample=[
  ['London','United Kingdom',51.51,-.13],['Dubai','United Arab Emirates',25.2,55.27],
  ['Singapore','Singapore',1.29,103.85],['Tokyo','Japan',35.68,139.69],
  ['Los Angeles','United States',34.05,-118.24],['New York','United States',40.71,-74],
  ['London','United Kingdom',51.51,-.13]
].map(([name,country,lat,lon],i)=>({name,country,lat,lon,time:Date.UTC(2025,i+1,8+i*2),end:Date.UTC(2025,i+1,11+i*2)}))

export function select(stops,{from,to,home,hide,seconds}){
  const all=[]
  for(const s of stops){
    if(s.removed || (hide && nearHome(s,home)) || (!s.time&&(from||to)) ||
        (from&&s.end<Date.parse(from))||(to&&s.time>=Date.parse(to)+86400000))continue
    if(!same(all.at(-1),s))all.push(s)
    else if(s.star)all[all.length-1]=s
  }
  const limit=Math.floor(seconds/2.5)
  const trim=visits=>visits.map(s=>from&&s.time<Date.parse(from)?{...s,time:Date.parse(from)}:s)
  if(all.length<=limit)return trim(all)
  const chosen=new Set(all.filter(s=>s.star))
  chosen.add(all[0]);chosen.add(all.at(-1))
  const countries=new Set([...chosen].map(s=>s.country))
  const key=s=>`${s.lat},${s.lon}`
  const cities=new Set([...chosen].map(key))
  const ranked=all.map((s,i)=>({
    s,i,
    score:(i?Math.min(2500,km(s,all[i-1])):0)+(s.visit?100:0)+Math.min(350,Math.sqrt((s.end-s.time)/3600000)*85)
  })).sort((a,b)=>b.score-a.score)
  // Prefer new destinations to repeated visits with very long dwell times.
  // Check both neighbours before using a return trip to fill a remaining slot.
  const indices=all.flatMap((s,i)=>chosen.has(s)?[i]:[])
  for(const pass of ['country','city','return'])for(const {s,i} of ranked){
    if(chosen.size>=limit)break
    if(chosen.has(s)||pass==='country'&&countries.has(s.country))continue
    if(pass!=='return'&&cities.has(key(s)))continue
    const pos=indices.findIndex(j=>j>i)
    if(same(all[indices[pos-1]],s)||same(s,all[indices[pos]]))continue
    indices.splice(pos,0,i)
    chosen.add(s);countries.add(s.country);cities.add(key(s))
  }
  const result=[]
  for(const s of all)if(chosen.has(s)){
    if(!same(result.at(-1),s))result.push(s)
    else if(s.star)result[result.length-1]=s
  }
  return trim(result)
}

export const regionalLimit=650
export function story(stops,seconds,demo=false){
  const legs=stops.slice(1).map((b,i)=>{
    const a=stops[i],distance=km(a,b)
    const regional=distance<regionalLimit
    return {a,b,distance,regional,flight:isFlight(a,b),weight:1+Math.min(2,Math.sqrt(distance/1400))+(b.star?.7:0)}
  })
  const intro=demo?0:1.5
  let beat=intro*2,total=0,weight=legs.reduce((sum,l)=>sum+l.weight,0)
  const beats=(seconds-(demo?2.5:3.5))*2
  for(const [i,l] of legs.entries()){
    const duration=Math.max(2,Math.min(beats-beat-(legs.length-i-1)*2,Math.round(l.weight/weight*(beats-beat))))
    l.start=beat/2;l.length=duration/2;l.before=total
    beat+=duration;total+=l.distance;weight-=l.weight
  }
  const feature=legs.reduce((best,l)=>best.distance>=l.distance?best:l)
  return {legs,seconds,total,intro,feature,demo,regional:!demo&&legs.some(l=>l.regional),countries:new Set(stops.map(s=>s.country)).size,cities:new Set(stops.map(s=>s.lat+','+s.lon)).size}
}
