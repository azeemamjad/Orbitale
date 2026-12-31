import {rad} from './geo.js'
import {outro} from './outro.js'
import {prepareAtlas,paintRegion} from './atlas.js'

const dot=(a,b)=>a.reduce((sum,x,i)=>sum+x*b[i],0)
const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a]
const norm=a=>a.map(x=>x/(Math.hypot(...a)||1))
const add=(a,b,t)=>a.map((x,i)=>x+b[i]*t)
const vec=({lat,lon})=>[Math.cos(lat*rad)*Math.sin(lon*rad),Math.sin(lat*rad),Math.cos(lat*rad)*Math.cos(lon*rad)]
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x))
const ease=t=>clamp(t)**2*(3-2*clamp(t))
const mix=(a,b,t)=>a+(b-a)*t
function rotation(a,b){
  const crossAB=cross(a,b),angle=Math.atan2(Math.hypot(...crossAB),dot(a,b))
  const axis=norm(Math.hypot(...crossAB)<1e-7?cross(a,[0,1,0]):crossAB)
  return (v,t)=>{
    const c=Math.cos(t*angle),s=Math.sin(t*angle)
    return add(add(v.map(x=>x*c),cross(axis,v),s),axis,(1-c)*dot(axis,v))
  }
}
// Parallel transport avoids a sudden north-up flip near the poles.
function prepare(film){
  let right
  for(const leg of film.legs){
    const start=vec(leg.a),end=vec(leg.b)
    right??=norm(cross([0,1,0],start))
    const r=right,rotate=rotation(start,end)
    leg.point=t=>rotate(start,t)
    // Keep each bend in world coordinates. Its size and orientation must not
    // depend on which leg happens to be in the foreground.
    const lateral=norm(cross(start,end))
    const bend=leg.regional?.14*leg.distance/6371:0
    leg.route=q=>bend?norm(add(leg.point(q),lateral,bend*Math.sin(Math.PI*q))):leg.point(q)
    leg.trace=Array.from({length:81},(_,i)=>leg.route(i/80))
    leg.basis=t=>{
      const center=leg.point(t),east=rotate(r,t)
      return [east,cross(center,east),center]
    }
    right=rotate(r,1)
  }
  if(film.regional&&film.legs.every(l=>l.regional)){
    const axes=film.legs.at(-1).basis(1)
    const points=film.legs.flatMap(l=>l.trace)
    if(points.every(v=>dot(axes[2],v)>.94)){
      const bounds=axis=>{
        const values=points.map(v=>dot(axis,v))
        const lo=Math.min(...values),hi=Math.max(...values)
        return {center:(lo+hi)/2,span:hi-lo}
      }
      film.overview={x:bounds(axes[0]),y:bounds(axes[1])}
    }
  }
}

const vert=`#version 300 es
void main(){
  vec2 uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
  gl_Position=vec4(uv*2.-1.,0.,1.);
}`
const frag=`#version 300 es
precision highp float;
uniform vec3 globe;
uniform mat3 basis;
uniform sampler2D earth;
uniform sampler2D cartography;
uniform vec4 region;
uniform vec2 focus;
uniform float perspective;
uniform int theme;
uniform bool hero;
uniform vec2 size;
out vec4 pixel;
float hash(vec2 p){
  vec3 p3=fract(vec3(p.xyx)*.1031);
  p3+=dot(p3,p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
}
float stars(vec2 p,float grid){
  vec2 cell=floor(p/grid);
  float k=hash(cell);
  vec2 offset=vec2(hash(cell+.42),hash(cell+.63));
  float d=length((fract(p/grid)-.1-.8*offset)*grid);
  return pow(k,5.)*(.66*exp(-d*d*1.3)+.08*exp(-d*.5));
}
float terrainNoise(vec2 p){
  vec2 base=floor(p);
  vec2 f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hash(base),hash(base+vec2(1,0)),f.x),
    mix(hash(base+vec2(0,1)),hash(base+1.),f.x),f.y);
}
vec3 ground(vec3 globeColor,vec2 uv){
  vec2 v=uv-focus;
  v.x-=round(v.x);
  vec2 xy=.5+v*region.xy;
  vec3 atlas=region.x==0.?vec3(region.w,0.,0.):texture(cartography,xy).rgb;
  if(region.x==0.)xy=uv*180.;
  float slope=atlas.r-region.w;
  float road=atlas.g,water=atlas.b;
  vec2 grid=uv*vec2(40000.,20000.);
  float rough=terrainNoise(grid*.38)*.5+terrainNoise(grid*1.7)*.3+terrainNoise(grid*5.4)*.2;
  float detail=(rough-.5)*.23;
  float urban=smoothstep(.03,.24,road);
  float lights=pow(terrainNoise(grid*5.6),4.)*urban;
  vec3 base=vec3(.028,.057,.11)+vec3(.28,.41,.56)*(detail+slope*1.48);
  base+=vec3(.085,.125,.18)*smoothstep(.09,.57,globeColor.r);
  vec3 ink=vec3(.38,.44,.55),river=vec3(.032,.34,.53);
  if(theme==1){
    base=globeColor*.56+vec3(.23,.26,.18)+vec3(detail+slope*1.1);
    ink=vec3(.64,.58,.40);
    river=vec3(.035,.3,.5);
  }
  if(theme==2){
    base=vec3(.012,.12,.145)+vec3(.05,.45,.45)*(detail+slope*1.4);
    ink=vec3(.12,.64,.61);
    river=vec3(.03,.32,.59);
  }
  base+=ink*road*.53+lights*(theme==0?vec3(1.,.69,.34):ink)*.92;
  base=mix(base,river,min(1.,water*1.1));
  vec2 edge=abs(xy-.5);
  return mix(globeColor,base,region.z*(region.x==0.?1.:1.-smoothstep(.4,.5,max(edge.x,edge.y))));
}
void main(){
  vec2 screen=gl_FragCoord.xy/size;
  vec2 p=(gl_FragCoord.xy-globe.xy)/globe.z;
  p/=1.-p.y*perspective;
  float radius=length(p);
  float d=abs(radius-1.);
  float light=clamp(.53+.49*dot(p,vec2(-.54,.84)),.04,1.);
  vec3 air=theme==2?vec3(.15,.94,.89):vec3(.15,.49,1.);
  vec3 col=vec3(.018,.026,.046);
  if(radius>1.){
    vec2 sp=screen*size*920./max(720.,size.y);
    col+=vec3(.78,.87,1.)*(stars(sp,14.)*.88+stars(sp*1.3,28.));
    col+=air*light*(.43*exp(-d*52.)+.14*exp(-d*9.)+.036*exp(-d*3.));
    col+=vec3(.52,.81,1.)*light*exp(-d*275.);
  }else{
    float z=sqrt(max(0.,1.-radius*radius));
    vec3 n=basis*vec3(p,z);
    vec2 uv=vec2(.5+atan(n.x,n.z)/6.2831853,.5-asin(clamp(n.y,-1.,1.))/3.14159265);
    vec2 dx=dFdx(uv),dy=dFdy(uv);
    dx.x-=round(dx.x);dy.x-=round(dy.x);
    col=textureGrad(earth,uv,dx,dy).rgb;
    if(theme==2)col=vec3(.13,.74,.75)*dot(col,vec3(.4,.54,.24)) + vec3(.01,.03,.07);
    if(theme==1)col=pow(col,vec3(.83))*.97;
    col*=.37+light*.96;
    if(theme==0)col+=vec3(.29,.145,.018)*smoothstep(.24,.7,col.r-col.b*.5);
    if(region.z>0.)col=ground(col,uv);
    col+=air*light*(.17*pow(1.-z,1.5)+.6*exp(-d*31.));
    col+=vec3(.55,.8,1.)*light*exp(-d*160.);
  }
  if(hero){
    float fade=smoothstep(.33,.6,screen.x)*smoothstep(-.01,.44,screen.y);
    col=mix(vec3(.018,.026,.046),col,radius>1. ? .32+.68*fade : fade);
  }
  col+=(hash(gl_FragCoord.xy)-.5)*.012;
  pixel=vec4(col,1.);
}`

const load=async path=>{
  const img=new Image()
  img.src=path
  await img.decode()
  return img
}
export async function renderer(){
  const sheet=document.createElement('canvas')
  const gl=sheet.getContext('webgl2',{alpha:false,antialias:false,depth:false})
  if(!gl)throw Error('WebGL 2 is unavailable. Enable hardware acceleration or use a newer browser.')
  const prog=gl.createProgram()
  for(const [type,code] of [[gl.VERTEX_SHADER,vert],[gl.FRAGMENT_SHADER,frag]]){
    const shader=gl.createShader(type)
    gl.shaderSource(shader,code)
    gl.compileShader(shader)
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error('Your graphics driver could not draw Earth. Update your browser and try again.')
    gl.attachShader(prog,shader)
  }
  gl.linkProgram(prog);gl.useProgram(prog)
  const uniforms=Object.fromEntries(['globe','size','theme','basis','hero','region','focus','cartography','perspective'].map(n=>[n,gl.getUniformLocation(prog,n)]))
  function texture(img){
    const tex=gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D,tex)
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img)
    gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
    return tex
  }
  const night=texture(await load('/night.jpg'))
  const local=document.createElement('canvas')
  const atlas=gl.createTexture()
  gl.activeTexture(gl.TEXTURE1)
  gl.bindTexture(gl.TEXTURE_2D,atlas)
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4))
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
  gl.uniform1i(uniforms.cartography,1)
  gl.activeTexture(gl.TEXTURE0)
  let lastRegion
  let day
  const daylight=load('/day.jpg').then(img=>day=texture(img)).catch(()=>null)
  function draw(canvas,film,time,theme=0,hero=false){
    if(gl.isContextLost())throw Error('Graphics memory ran out. Close other tabs, reload and try a shorter film.')
    const {width:w,height:h}=canvas,m=Math.min(w,h)
    const wide=hero&&!matchMedia('(max-width:820px),(max-aspect-ratio:11/10)').matches
    if(sheet.width!==w||sheet.height!==h){
      sheet.width=w;sheet.height=h;gl.viewport(0,0,w,h)
    }
    const c=canvas.getContext('2d',{alpha:false})
    const {legs,seconds}=film
    if(!legs[0].point)prepare(film)
    const opening=!hero&&time<film.intro
    const leg=opening?film.feature:legs.find(l=>time<l.start+l.length)||legs.at(-1)
    const {a,b,distance,flight}=leg
    const t=opening?time/film.intro:clamp((time-leg.start)/(hero&&leg===legs.at(-1)?seconds-leg.start:leg.length))
    const progress=opening?.18+.64*t:hero?t:ease((t-.05)/.86)
    const recap=hero?0:ease((time-seconds+3.65)/.55)
    const lift=Math.sin(Math.PI*t)**2
    const regional=leg.regional&&!hero
    const finish=regional&&leg===legs.at(-1)&&!opening
    const overview=finish&&film.overview?ease((time-seconds+3.66)/.63):0
    const localEnd=finish?(film.overview?ease((time-seconds+2.23)/1.03):ease((time-seconds+4.1)/1.36)):0
    const entry=regional&&opening?ease(t*1.45):1
    const detail=regional?ease((entry-.64)/.33)*(1-ease(localEnd/.45)):0
    let frame,X=w*.5,Y=h*.47,R
    if(hero){
      const travel=.44*ease(t/.33)+.12*t+.44*ease((t-.67)/.33)
      const center=leg.point(travel)
      const lon=Math.atan2(center[0],center[2]),lat=Math.asin(center[1])-.41
      const east=[Math.cos(lon),0,-Math.sin(lon)]
      const front=vec({lat:lat/rad,lon:lon/rad})
      const up=cross(front,east),angle=.48
      const side=norm(add(east,up,-Math.tan(angle)))
      frame=[side,cross(front,side),front]
      X=wide?w*.766:w*.5+Math.min(w*.09,h*.08)
      R=(wide?Math.min(w*.405,h*.68):Math.min(w*.61,h*.68))*(1-lift*.028)
      Y=wide?h*.142+R:h*.085+R
    }else if(regional){
      const camera=opening?.5:ease(t)
      frame=leg.basis(camera)
      const span=Math.max(14,distance)
      const index=legs.indexOf(leg)
      const join=other=>other?.regional?Math.sqrt(Math.max(14,other.distance)*span):span
      const arrival=join(legs[index+(t<.5?-1:1)])
      let scale=opening?6371/span*.64:6371*mix(.9/arrival,.64/span,lift)
      Y=h*.445
      if(overview){
        const {x,y}=film.overview
        const fit=Math.min(w*.74/Math.max(.00001,x.span),h*.36/Math.max(.00001,y.span))/m
        scale=Math.exp(mix(Math.log(scale),Math.log(fit),overview))
        const shift=overview*(1-localEnd)
        X-=shift*m*scale*x.center
        Y+=shift*(m*scale*y.center-h*.15)
      }
      const zoom=entry*(1-localEnd)
      R=m*Math.exp(mix(Math.log(.41),Math.log(scale),zoom))
    }else if(opening){
      // A level arc keeps both ends clear of the title, including polar trips.
      const q=.44+.12*t,front=leg.point(q)
      const along=norm(add(leg.point(q+.001),leg.point(q-.001),-1))
      frame=[along,cross(front,along),front]
      const fit=.39/Math.sin(Math.min(Math.PI/2,distance/6371*.56))
      R=m*Math.min(1.25,fit,.54+(.28*(1-ease(t)))+.6*(1-ease(distance/3200)))
      Y=h*.46
    }else{
      const zoom=clamp(distance/6000)
      const camera=ease(t)
      frame=leg.basis(camera)
      const arrival=d=>1.18-.39*clamp(d/6000)+1.3*(1-ease(d/1100))
      const close=arrival(distance)
      const last=leg===legs.at(-1)
      const far=.47+.45*(1-zoom)+.7*(1-ease(distance/1300))
      const prev=legs[legs.indexOf(leg)-1]
      const origin=prev&&!prev.regional?arrival(prev.distance):.42
      const scale=t<.5?mix(origin,far,ease(t*2)):mix(far,close,ease(t*2-1))
      R=m*mix(scale,.39,last?ease((time-seconds+4)/2.5):0)
    }
    const perspective=.36*detail*(1-overview)*R/m
    if(detail&&film.atlas){
      if(!lastRegion?.has(leg)){
        paintRegion(local,film.atlas,leg)
        gl.activeTexture(gl.TEXTURE1)
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,local)
        gl.activeTexture(gl.TEXTURE0)
        lastRegion=new WeakSet([leg])
      }
      const box=film.atlas.boxes.get(leg)
      gl.uniform2f(uniforms.focus,box.lon/360+.5,.5-box.lat/180)
      gl.uniform4f(uniforms.region,box.dx*360/local.width,box.dy*180/local.height,detail,.67)
    }else gl.uniform4f(uniforms.region,0,0,detail,.67)
    gl.uniform1f(uniforms.perspective,perspective)
    gl.uniformMatrix3fv(uniforms.basis,false,frame.flat())
    gl.uniform3f(uniforms.globe,X,h-Y,R)
    gl.uniform2f(uniforms.size,w,h)
    gl.uniform1i(uniforms.hero,wide)
    gl.uniform1i(uniforms.theme,theme)
    gl.bindTexture(gl.TEXTURE_2D,theme===1&&day?day:night)
    gl.drawArrays(gl.TRIANGLES,0,3)
    c.drawImage(sheet,0,0)
    const u=hero?Math.max(wide?w/1450:w/580,.6):m/840
    const gold=theme===2?'#77ffef':'#ffce76'
    function project(q,segment=leg,v=segment.route(q)){
      const x=dot(frame[0],v),y=dot(frame[1],v),z=dot(frame[2],v)
      const depth=1+perspective*y
      if(depth<.05||z<=0)return {x:0,y:0,z:-1}
      const scale=R/depth
      const height=segment.regional?0:(segment.flight?(hero?.228:.18):.038)*Math.min(1,segment.distance/4000)*R*(1-detail)
      return {x:X+scale*x,y:Y-scale*y-height*Math.sin(Math.PI*q),z}
    }
    const A=project(0),B=project(1)
    function trail(from,to,dashed){
      c.save()
      c.lineCap='round';c.lineWidth=(regional?(dashed?2.7:5):(dashed?1.7:2.65))*u
      c.strokeStyle=gold
      if(dashed){c.setLineDash(regional?[5*u,9*u]:[4*u,5*u]);c.globalAlpha*=.96}
      c.shadowColor=gold;c.shadowBlur=10*u
      c.beginPath()
      let visible=false
      for(let i=0;i<=100;i++){
        const p=project(mix(from,to,i/100))
        if(p.z>0){
          if(!visible)c.moveTo(p.x,p.y)
          else c.lineTo(p.x,p.y)
        }
        visible=p.z>0
      }
      c.stroke()
      if(!dashed){c.lineWidth=1.25*u;c.strokeStyle='#fff5cc';c.stroke()}
      c.restore()
    }
    function label(p,s,above,alpha=1){
      if(p.z<=0||p.x<0||p.x>w)return
      if(!hero)alpha*=ease((p.y/h-.17)*15)*ease((.66-p.y/h)*15)
      c.save()
      c.globalAlpha*=alpha*ease(p.z*5)
      c.translate(p.x,p.y);c.scale(u,u)
      c.shadowBlur=12*u;c.shadowColor=gold
      for(const [size,color] of [[19,gold+'38'],[11,gold],[5,'#fff']]){
        c.beginPath();c.arc(0,0,size,0,Math.PI*2)
        c.lineWidth=size===11?1.6:1;c.strokeStyle=c.fillStyle=color
        if(size===5)c.fill();else c.stroke()
      }
      c.shadowColor='#000';c.shadowBlur=6*u
      c.font=`550 ${hero?21:regional?28:24}px "DM Sans Variable", sans-serif`
      const half=c.measureText(s.name).width/2
      const shift=clamp(p.x,(half+12)*u,w-(half+12)*u)-p.x
      c.fillStyle='white';c.textAlign='center'
      const y=above?-28:47
      if(regional){c.lineWidth=5;c.strokeStyle='#02071580';c.strokeText(s.name,shift/u,y)}
      c.fillText(s.name,shift/u,y)
      c.restore()
    }
    // Reproject all completed legs on every frame. This works identically
    // during playback, backward seeks, loop restarts and offline encoding.
    const arrived=!opening&&progress>=1
    const completed=opening?0:legs.indexOf(leg)+(arrived?1:0)
    if(completed){
      c.save()
      c.beginPath()
      const stops=[]
      for(let j=0;j<completed;j++){
        const previous=legs[j]
        let visible=false
        for(let i=0;i<previous.trace.length;i++){
          const p=project(i/(previous.trace.length-1),previous,previous.trace[i])
          if(p.z>0){
            if(visible)c.lineTo(p.x,p.y)
            else c.moveTo(p.x,p.y)
            if(i===0||(j===completed-1&&i===previous.trace.length-1))stops.push(p)
          }
          visible=p.z>0
        }
      }
      c.lineCap='round';c.lineJoin='round'
      c.globalAlpha=1-.7*ease((time-seconds+2.2)/.5)
      c.strokeStyle='#41090dba';c.lineWidth=(regional?6:4.6)*u;c.stroke()
      c.strokeStyle='#ff4148';c.lineWidth=(regional?4:3)*u
      c.shadowColor='#ff2526';c.shadowBlur=6*u;c.stroke()
      c.shadowBlur=0;c.fillStyle='#ff434a'
      for(const p of stops){
        c.beginPath();c.arc(p.x,p.y,5*u,0,2*Math.PI);c.fill()
      }
      c.restore()
    }
    c.save()
    c.globalAlpha=hero?ease(t*12)*ease((1-t)*12):1-recap
    if(regional)c.globalAlpha*=opening?ease((entry-.4)*3):1-ease(localEnd*3)
    if(!arrived){trail(progress,1,true);trail(0,progress,false)}
    const separate=Math.hypot(A.x-B.x,A.y-B.y)>175*u
    const startAbove=!hero&&A.y<B.y
    label(A,a,startAbove,separate?1:1-ease((t-.32)*5))
    label(B,b,hero?false:!startAbove,separate?1:ease((t-.43)*5))
    if(regional&&t>.72&&!opening){
      const wave=(t-.72)/.28
      c.save()
      c.globalAlpha*=1-wave
      c.lineWidth=2*u;c.strokeStyle=gold
      c.beginPath();c.arc(B.x,B.y,(12+wave*52)*u,0,Math.PI*2);c.stroke()
      c.restore()
    }
    const p=project(progress),n=project(progress+.001)
    c.translate(p.x,p.y);c.rotate(Math.atan2(n.y-p.y,n.x-p.x))
    c.scale(u,u)
    c.fillStyle='#fff';c.shadowColor='#121422';c.shadowBlur=6*u
    if(flight)c.fill(plane)
    else if(regional){
      c.shadowColor=gold;c.shadowBlur=18*u
      c.beginPath();c.arc(0,0,20+Math.sin(time*7)*3,0,2*Math.PI)
      c.fillStyle=gold+'40';c.fill()
      c.lineJoin='round';c.strokeStyle='#151c2c';c.lineWidth=4
      c.stroke(pointer);c.fillStyle='#fff';c.fill(pointer)
    }
    else {c.beginPath();c.arc(0,0,6,0,Math.PI*2);c.fill()}
    c.restore()
    if(!hero)captions(c,film,leg,t,progress,recap,gold,w,h,m,opening)
    if(recap)outro(c,film,time,gold)
  }
  return {draw,daylight,prepare:prepareAtlas}
}
const pointer=new Path2D('M23 0L-14 -14L-8 0L-14 14Z')
const plane=new Path2D('M21 0Q20 -3 13 -3L6 -3L-5 -18L-9 -18L-4 -3L-14 -2L-18 -7L-20 -7L-18 0L-20 7L-18 7L-14 2L-4 3L-9 18L-5 18L6 3L13 3Q20 3 21 0')
const date=new Intl.DateTimeFormat('en',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'})
function captions(c,film,leg,t,progress,recap,gold,w,h,m,opening){
  c.save()
  const grad=c.createLinearGradient(0,0,0,h)
  grad.addColorStop(0,'#020711aa');grad.addColorStop(.23,'#02071100')
  grad.addColorStop(.63,'#02071100');grad.addColorStop(1,'#020711fa')
  c.fillStyle=grad;c.fillRect(0,0,w,h)
  c.textAlign='center'
  function text(s,y,size,color='#fff',italic=false){
    c.font=italic?`italic ${size*m}px "Instrument Serif",serif`:`600 ${size*m}px "DM Sans Variable", sans-serif`
    c.fillStyle=color;c.shadowColor='#000a';c.shadowBlur=9
    c.fillText(s,w/2,y*h,w*.9)
  }
  if(opening){
    text(`${Math.round(film.total).toLocaleString('en-US')} km`,.811,.112,'#fff',true)
    text(`${film.cities} CITIES   /   ${film.countries} ${film.countries===1?'COUNTRY':'COUNTRIES'}`,.88,.03,gold)
    c.restore()
    return
  }
  const stop=t<.48?leg.a:leg.b
  c.globalAlpha=1-recap
  text(`${Math.round(leg.before+leg.distance*progress).toLocaleString('en-US')} km`,.103,.044)
  c.globalAlpha*=ease(Math.abs(t-.48)*12)
  text(stop.name,.814,.099,'#fff',true)
  text([stop.country,stop.time?date.format(stop.time):''].filter(Boolean).join('   ·   '),.874,.032,gold)
  c.restore()
}
