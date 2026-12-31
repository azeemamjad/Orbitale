import {catalog,homeOf} from './geo.js'
import {parse,ImportError} from './parse.js'
const data=fetch('/cities.json').then(r=>r.json()).then(catalog).catch(()=>null)
self.onmessage=async({data:msg})=>{
  const db=await data
  if(!db)return postMessage({error:'City data could not load. Reconnect and refresh the page.'})
  if(msg.query!==undefined)return postMessage({query:msg.query,results:db.find(msg.query)})
  try{
    const stops=[]
    for(const [i,file] of msg.files.entries()){
      for(const visit of await parse(file,db,p=>postMessage({progress:(i+p)/msg.files.length})))stops.push(visit)
    }
    stops.sort((a,b)=>a.time-b.time)
    postMessage({stops,home:homeOf(stops)})
  }catch(e){postMessage({error:e instanceof ImportError?e.message:'Could not read the export. Try importing one smaller file at a time.'})}
}
