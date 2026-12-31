"""Build one global cartographic layer. No region-specific network requests."""
import concurrent.futures
import gzip
import math
import struct
import zipfile
from pathlib import Path

import requests
import shapefile
from PIL import Image

CACHE=Path('.cache')
CACHE.mkdir(exist_ok=True)
LAYERS=[
    ('physical','coastline'),
    ('physical','lakes'),
    ('physical','rivers_lake_centerlines'),
    ('cultural','admin_0_boundary_lines_land'),
    ('cultural','roads'),
    ('cultural','urban_areas'),
    ('raster','SR_HR')
]

def download(layer):
    group,kind=layer
    key=kind if group=='raster' else 'ne_10m_'+kind
    path=CACHE/(key+'.zip')
    if not path.exists():
        r=requests.get(f'https://naturalearth.s3.amazonaws.com/10m_{group}/{key}.zip',timeout=180)
        r.raise_for_status()
        path.write_bytes(r.content)
    return path

def varint(buf,number):
    x=(number<<1) ^ (number>>31)
    while x>=128:
        buf.append(128+(x&127))
        x>>=7
    buf.append(x)

def traces(path,kind):
    with shapefile.Reader(str(path)) as reader:
        for shape in reader.iterShapes():
            x0,y0,x1,y1=shape.bbox
            if max(x1-x0,y1-y0)<.013:continue
            for a,b in zip(shape.parts,list(shape.parts[1:])+[len(shape.points)]):
                pts=[]
                for lon,lat in shape.points[a:b]:
                    xy=(round(lon*256),round(lat*256))
                    if not pts or xy!=pts[-1]:pts.append(xy)
                if len(pts)<2:continue
                if kind in [1,5]:
                    if len(pts)>2:yield pts
                else:
                    for i in range(0,len(pts)-1,48):yield pts[i:i+49]

def vector(paths):
    bins={}
    for kind,path in enumerate(paths):
        for points in traces(path,kind):
            xs,ys=zip(*points)
            region=(math.floor(min(xs)/1024),math.floor(min(ys)/1024),
                    math.floor(max(xs)/1024),math.floor(max(ys)/1024))
            buf=bins.setdefault(region,bytearray())
            buf.append(kind)
            varint(buf,len(points))
            x=y=0
            for a,b in points:
                varint(buf,a-x);varint(buf,b-y)
                x,y=a,b
    raw=bytearray()
    for region,data in bins.items():
        raw+=struct.pack('<4bI',*region,len(data))
        raw+=data
    return gzip.compress(raw,compresslevel=6,mtime=0)

def relief(path):
    Image.MAX_IMAGE_PIXELS=800000000
    with zipfile.ZipFile(path) as z:
        file=next(n for n in z.namelist() if n.lower().endswith('.tif'))
        image=Image.open(z.open(file)).convert('L')
        print('Relief',image.size,image.getextrema())
        # Each strip is independently decodable, all travel in a single file.
        from io import BytesIO
        width=14400
        image=image.resize((width,width//2),Image.Resampling.LANCZOS)
        buf=bytearray()
        for y in range(6):
            for x in range(12):
                tile=image.crop((x*1200,y*1200,(x+1)*1200,(y+1)*1200))
                jpg=BytesIO()
                tile.save(jpg,'JPEG',quality=77,optimize=True)
                buf+=struct.pack('<I',jpg.tell())
                buf+=jpg.getvalue()
        return buf

if __name__=='__main__':
    with concurrent.futures.ThreadPoolExecutor(7) as pool:
        files=list(pool.map(download,LAYERS))
    lines=vector(files[:-1])
    hills=relief(files[-1])
    print('Vector, relief bytes',len(lines),len(hills))
    Path('public/atlas.bin').write_bytes(struct.pack('<I',len(lines))+lines+hills)
