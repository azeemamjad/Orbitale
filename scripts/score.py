"""Original score: Night Crossing. All sounds synthesized here, 120 bpm."""
import numpy as np, subprocess
from pathlib import Path
sr=48000
tau=2*np.pi
rng=np.random.default_rng(91)
for length in (15,30,60):
    track=np.zeros((sr*length,2))
    def add(when,wave,gain,pan=0):
        pos=int(when*sr)
        n=min(len(wave),len(track)-pos)
        if n>0:track[pos:pos+n]+=gain*wave[:n,None]*np.array([1-pan,1+pan])
    chords=[[38,57,60,65,69,76],[34,53,60,62,69,74],[41,57,60,67,69,72],[36,55,62,64,67,74],[43,58,62,65,69,74],[33,57,60,64,67,72]]
    def tone(start,note,gain,pluck=False,pan=0):
        t=np.arange(sr*4)/sr
        a=t*440*2**((note-69)/12)*tau
        s=np.sin(a+.21*np.sin(2*a))+.34*np.sin(1.002*a)+.15*np.sin(3*a)
        env=(1-np.exp(-t*(180 if pluck else 5)))*np.exp(-t*(3.8 if pluck else .92))*np.minimum(1,4-t)
        add(start,s*env,gain,pan)
    for bar in range((length+1)//2):
        root,*notes=chords[bar%6]
        if bar*2>length-2:break
        tone(bar*2,root,.18)
        for i,n in enumerate(notes):
            tone(bar*2,n,.065,i==4,(i-2)*.24)
        for j,idx in enumerate(([0,3,1,4,2,3,1,2],[2,1,3,0,4,1,3,2])[bar%2]):
            if j==3 or (bar==0 and j%2):continue
            tone(bar*2+j*.25,notes[idx],.09 if j%2 else .13,True,.32*(-1)**j)
    for beat in range(2*length-4):
        t=np.arange(sr//2)/sr
        kick=np.sin(tau*(51*t+1.7*(1-np.exp(-t*46))))*np.exp(-10*t)
        add(beat*.5,kick,.33 if beat%2==0 else .19)
        noise=np.diff(rng.normal(size=len(t)+1))*np.exp(-48*t)
        add(beat*.5+.25,noise,.024,(-1)**beat*.45)
    tone(length-2,50,.23)
    tone(length-2,81,.15,True)
    for delay,gain in [(.375,.25),(.56,.13),(.75,.12),(.94,.09)]:
        i=int(delay*sr)
        track[i:]+=track[:-i,::-1]*gain
    track=np.tanh(track*1.5)*np.clip((length-np.arange(len(track))/sr)/1.7,0,1)[:,None]
    ffmpeg=Path('node_modules/ffmpeg-static/ffmpeg.exe')
    subprocess.run([str(ffmpeg) if ffmpeg.exists() else 'ffmpeg','-v','error','-y','-f','f32le','-ar',str(sr),'-ac','2','-i','pipe:0','-c:a','aac','-b:a','160k',f'public/score{length}.m4a'],input=track.astype('<f4').tobytes(),check=True)
