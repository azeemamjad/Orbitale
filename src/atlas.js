// One global download: neither the URLs nor the number of requests identify a
// part of the world. Only decompress local raster tiles inside the browser.
const side=1536
const wrap=x=>((x+540)%360)-180
let pending
async function load(){
  const response=await fetch('/atlas.bin')
  if(!response.ok)throw Error('Atlas unavailable')
  const data=await response.arrayBuffer()
  const view=new DataView(data)
  const end=4+view.getUint32(0,true)
  const stream=new Blob([new Uint8Array(data,4,end-4)]).stream().pipeThrough(new DecompressionStream('gzip'))
  const bytes=new Uint8Array(await new Response(stream).arrayBuffer())
  const header=new DataView(bytes.buffer)
  const bins=[]
  for(let i=0;i<bytes.length;){
    const stop=i+8+header.getUint32(i+4,true)
    bins.push({west:header.getInt8(i)*4,south:header.getInt8(i+1)*4,
      east:header.getInt8(i+2)*4+4,north:header.getInt8(i+3)*4+4,start:i+8,stop})
    i=stop
  }
  const tiles=[]
  for(let i=end;i<data.byteLength;){
    const length=view.getUint32(i,true)
    tiles.push(new Blob([new Uint8Array(data,i+4,length)],{type:'image/jpeg'}))
    i+=4+length
  }
  return {bytes,bins,tiles}
}

function geometry({bytes,bins},box){
  const paths=Array.from({length:6},()=>new Path2D())
  let cursor
  function read(){
    let x=0,b,shift=0
    do{
      b=bytes[cursor++]
      x|=(b&127)<<shift
      shift+=7
    }while(b&128)
    return (x>>>1)^-(x&1)
  }
  for(const bin of bins){
    if(!intersects(box,bin))continue
    cursor=bin.start
    while(cursor<bin.stop){
      const type=bytes[cursor++],path=paths[type],count=read()
      let x=0,y=0,offset
      for(let i=0;i<count;i++){
        x+=read();y+=read()
        if(!i)offset=360*Math.round((box.lon-x/256)/360)
        const px=.5*side+(x/256+offset-box.lon)*box.dx,py=.5*side-(y/256-box.lat)*box.dy
        if(i)path.lineTo(px,py)
        else path.moveTo(px,py)
      }
    }
  }
  return paths
}

function intersects(box,{west,east,north,south}){
  return Math.abs((north+south)*.5-box.lat)<(north-south)*.5+side*.5/box.dy &&
    Math.abs(wrap((east+west)*.5-box.lon))<(east-west)*.5+side*.5/box.dx
}

function region(leg,legs){
  const {a,b,distance}=leg
  const lat=(a.lat+b.lat)/2,lon=wrap(a.lon+wrap(b.lon-a.lon)/2)
  const span=Math.max(14,distance),index=legs.indexOf(leg)
  const adjacent=[legs[index-1],legs[index+1]].filter(l=>l?.regional)
  const overview=leg===legs.at(-1)&&legs.every(l=>l.regional)
  const extent=overview?Math.max(...legs.flatMap(l=>[l.a,l.b]).map(p=>
    Math.hypot(p.lat-lat,wrap(p.lon-lon)*Math.cos(lat*Math.PI/180))*111.195)):0
  const width=Math.max(span*5.6,Math.min(4800,extent*4),...adjacent.map(l=>3.7*Math.sqrt(span*l.distance)))
  const dy=side*111.195/width,dx=dy*Math.max(.08,Math.cos(lat*Math.PI/180))
  return {lat,lon,width,dx,dy}
}

export async function prepareAtlas(film){
  if(!film.regional||film.atlas)return
  pending??=load().catch(()=>{pending=null;return null})
  const data=await pending
  if(!data)return
  const boxes=new Map(film.legs.filter(l=>l.regional).map(leg=>[leg,region(leg,film.legs)]))
  const images=[]
  for(const [i,tile] of data.tiles.entries()){
    const west=(i%12)*30-180,north=90-Math.floor(i/12)*30
    const bounds={west,north,east:west+30,south:north-30}
    if(![...boxes.values()].some(box=>intersects(box,bounds)))continue
    const image=await createImageBitmap(tile)
    images.push({...bounds,image})
  }
  film.atlas={boxes,images,data}
}

export function paintRegion(canvas,atlas,leg){
  const box=atlas.boxes.get(leg)
  canvas.width=canvas.height=side
  const c=canvas.getContext('2d',{alpha:false})
  c.fillStyle='#aaaaaa';c.fillRect(0,0,side,side)
  for(const image of atlas.images){
    if(!intersects(box,image))continue
    const left=side/2+(wrap(image.west+15-box.lon)-15)*box.dx
    const top=side/2-(image.north-box.lat)*box.dy
    c.drawImage(image.image,left,top,30*box.dx+.5,30*box.dy+.5)
  }
  // Pack hillshade, infrastructure and water into three colour channels.
  c.globalCompositeOperation='multiply'
  c.fillStyle='#f00';c.fillRect(0,0,side,side)
  c.globalCompositeOperation='lighter'
  const [coast,lakes,rivers,borders,roads,urban]=geometry(atlas.data,box)
  const stroke=(path,color,width)=>{
    c.strokeStyle=color;c.lineWidth=width;c.stroke(path)
  }
  c.lineJoin='round';c.lineCap='round'
  c.fillStyle='#0000fc';c.fill(lakes,'evenodd')
  c.fillStyle='#004700';c.fill(urban,'evenodd')
  stroke(coast,'#0000a8',1.6)
  stroke(rivers,'#0000ad',1.2)
  c.setLineDash([5,4]);stroke(borders,'#006000',1);c.setLineDash([])
  stroke(roads,'#001800',3)
  stroke(roads,'#009300',.95)
  return box
}
