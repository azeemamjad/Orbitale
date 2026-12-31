"""Refresh commercial-use geographic assets; run from the repository root."""
from pathlib import Path
import requests,zipfile,io,json,concurrent.futures
cache=Path('.cache')
cache.mkdir(exist_ok=True)
public=Path('public')
public.mkdir(exist_ok=True)
sources={
    'cities.zip':'https://download.geonames.org/export/dump/cities15000.zip',
    'night.jpg':'https://assets.science.nasa.gov/content/dam/science/esd/eo/images/imagerecords/144000/144898/BlackMarble_2016_3km.jpg',
    'day.jpg':'https://assets.science.nasa.gov/content/dam/science/esd/eo/images/bmng/bmng-topography-bathymetry/august/world.topo.bathy.200408.3x5400x2700.jpg',
}
def get(key):
    file=cache/key
    if not file.exists():
        r=requests.get(sources[key],timeout=40)
        r.raise_for_status()
        file.write_bytes(r.content)
    print(key,file.stat().st_size)
    if key=='cities.zip':
        rows=[]
        for line in zipfile.ZipFile(file).read('cities15000.txt').decode().splitlines():
            f=line.split('\t')
            if f[7] in ('PPLX','PPLH','PPLQ'):continue
            rows.append([f[1],f[8],round(float(f[4]),4),round(float(f[5]),4),int(f[14]),f[2] if f[1]!=f[2] else ''])
        rows.sort(key=lambda row:-row[4])
        (public/'cities.json').write_text(json.dumps(rows,separators=(',',':'),ensure_ascii=False),encoding='utf8')
if __name__=='__main__':
    with concurrent.futures.ThreadPoolExecutor(3) as pool:list(pool.map(get,sources))
