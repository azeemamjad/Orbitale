"""Decode the actual browser downloads. Requires PyAV."""
import av,sys
from pathlib import Path
spec={'manual':(1080,1080,30,30,False),'0':(1080,1920,30,15,True),'1':(1080,1080,60,15,False),'2':(1920,1080,30,15,True),
      'chrome':(1080,1920,30,15,True),'webkit':(1080,1920,30,15,True),'long':(1920,1080,60,60,True)}
default=list(spec)
spec.update({'chrome-status':(1080,1920,30,15,True),'webkit-status':(1080,1920,30,15,True),
             'long-status':(1280,720,30,60,True),'manual-status':(720,720,30,30,False)})
for name in sys.argv[1:] or default:
    width,height,fps,seconds,audio=spec[name]
    path=Path('.cache')/(name+'.mp4')
    if name.endswith('-status'):assert path.stat().st_size<10_000_000
    with av.open(str(path)) as c:
        video=c.streams.video[0]
        assert video.name=='h264' and (video.codec_context.width,video.codec_context.height)==(width,height)
        assert video.frames==fps*seconds and video.average_rate==fps
        assert bool(c.streams.audio)==audio
        if audio:
            soundtrack=c.streams.audio[0]
            assert soundtrack.name=='aac' and abs(soundtrack.duration*soundtrack.time_base-seconds)<.025
        for j,frame in enumerate(c.decode(video=0)):
            assert frame.pts*frame.time_base==j/fps or abs(frame.time-j/fps)<1e-6
            if j in [fps//2,3*fps,seconds*fps-15]:
                frame.to_image().resize((width//3,height//3)).save(f'.cache/{name}-{j}.png')
        assert j+1==fps*seconds
        print(name,width,height,fps,j+1,'frames passed')
