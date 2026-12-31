// Vector lockup so the promotion is sharp in every aspect ratio.
const orbit=new Path2D('M9 26C-5 42 8 44 31 29S57 2 36 12')
const smooth=x=>{
  x=Math.max(0,Math.min(1,x))
  return x*x*(3-2*x)
}

export function outro(c,film,time,gold){
  const {width:w,height:h}=c.canvas
  const m=Math.min(w,h)
  const remaining=film.seconds-time
  const enter=smooth((3.65-remaining)/.55)
  const brand=smooth((2.14-remaining)/.42)
  c.save()
  c.translate(w/2,h/2)
  c.scale(m,m)
  c.globalAlpha=enter
  c.fillStyle=`rgba(3,7,17,${film.overview?.27+.4*brand:.67})`
  c.fillRect(-w/m,-h/m,2*w/m,2*h/m)
  c.textAlign='center'
  c.shadowColor='#000b'
  c.shadowBlur=8
  function text(label,y,size,color='white',serif=false){
    c.fillStyle=color
    c.font=serif?`italic ${size}px "Instrument Serif",serif`:`600 ${size}px "DM Sans Variable",sans-serif`
    c.fillText(label,0,y,.91)
  }
  c.translate(0,-.03)
  if(brand<1){
    c.save()
    c.globalAlpha=enter*(1-brand)
    c.translate(0,.05*(1-enter)-.055*brand+(film.overview?.215*h/m:0))
    text('My journey',-.073,.117,'#fff',true)
    text(`${film.countries} ${film.countries===1?'country':'countries'}   ·   ${film.cities} cities`,.025,.043)
    text(`${Math.round(film.total).toLocaleString('en-US')} km`,.13,.073,gold)
    c.restore()
  }
  if(brand>0){
    c.globalAlpha=brand
    c.translate(0,.045*(1-brand))
    c.save()
    c.translate(0,-.111)
    const size=.0035*(.86+.14*brand)
    c.scale(size,size)
    c.rotate(-.36*(1-brand))
    c.translate(-26,-24)
    c.shadowColor='#ffce7655'
    c.shadowBlur=m*.02
    c.strokeStyle=c.fillStyle='#ffda8f'
    c.lineWidth=2.7;c.lineCap='round'
    c.beginPath();c.arc(26,24,17,0,2*Math.PI);c.stroke()
    c.lineWidth=2.3;c.stroke(orbit)
    c.beginPath();c.arc(41.5,16.7,4.1,0,2*Math.PI);c.fill()
    c.restore()
    text('Orbitale',.057,.097)
    text('Make your own travel film',.151,.035,'#e5e9f2')
    text('orbitale.dev-link.cloud',.222,.05,'#ffda8f')
  }
  c.restore()
}
