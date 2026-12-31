from PIL import Image, ImageFilter
import numpy as np
Image.MAX_IMAGE_PIXELS=100000000
w,h=4096,2048
day=Image.open('.cache/day.jpg').resize((w,h),Image.Resampling.LANCZOS)
day.save('public/day.jpg',quality=91)
lights=Image.open('.cache/night.jpg').getchannel('R').resize((w,h),Image.Resampling.LANCZOS)
lights=np.clip((np.array(lights,dtype='f')-21)/200,0,1)**.72
halo=np.array(Image.fromarray((lights*255).astype('uint8')).filter(ImageFilter.GaussianBlur(3)),dtype='f')/255
d=np.array(day,dtype='f')
r,g,b=d.transpose(2,0,1)
land=np.clip((g-b+5)/12,0,1)
detail=(g-np.array(day.getchannel('G').filter(ImageFilter.GaussianBlur(4)),dtype='f'))
base=(.19*g+.08*r+detail*.65+18)*land
ocean=(.20*b+detail*.17)*(1-land)
rng=np.random.default_rng(5)
cloud=np.zeros((h,w),'f')
for j in range(8):
    a=rng.normal(0,1,(8*2**j,16*2**j)).astype('f')
    cloud+=np.array(Image.fromarray(a).resize((w,h),Image.Resampling.BICUBIC))*(.79**j)
cloud=np.maximum(cloud-1.6,0)**1.2*9
blue=base+ocean+cloud
rgb=np.stack([4+blue*.48+lights*325+halo*115,11+blue*.85+lights*212+halo*57,25+blue*1.32+lights*102+halo*20],-1)
Image.fromarray(np.clip(rgb,0,255).astype('uint8')).save('public/night.jpg',quality=95,subsampling=0)
