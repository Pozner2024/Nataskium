"""Mix licensed CC0 Kenney Pizzicato recordings with the original drawing effects.
Run node render-sound.mjs first; source library is local, no downloading."""
import numpy as np, subprocess, pathlib, wave
root=pathlib.Path(__file__).resolve().parent/"audio-source"
rate=32000
clips={}
for n in (8,9,10,11):
    p=root/("jingles_PIZZI%02d.ogg"%n)
    raw=subprocess.check_output(["ffmpeg","-v","error","-i",str(p),"-af","atempo=0.61,lowpass=f=2450,highpass=f=100","-ac","2","-ar",str(rate),"-f","f32le","-"])
    x=np.frombuffer(raw,dtype="<f4").reshape(-1,2).copy()
    x[:240]*=np.linspace(0,1,240)[:,None]
    x[-640:]*=np.linspace(1,0,640)[:,None]
    clips[n]=.055*x/(np.max(np.abs(x))+1e-9)
for name,dur in [("butterfly-return",15.95),("butterfly",12.15)]:
    size=round(dur*rate); y=np.zeros((size,2),dtype=np.float32)
    events=[(3.14,8,.60),(4.45,10,.84),(6.68,11,.70),(8.70,8,.53),(9.75,10,.75),(12.02,11,.66),(14.05,9,.50)] if dur>13 else [(3.14,8,.60),(4.45,10,.84),(6.68,11,.70),(8.57,8,.53),(9.60,11,.65)]
    for time,n,vol in events:
        for delay,gain,swap in [(0,1,False),(.081,.20,True),(.153,.17,False),(.246,.14,True),(.39,.10,False),(.57,.075,True),(.84,.04,False)]:
            off=round((time+delay)*rate); x=clips[n][:max(0,min(len(clips[n]),size-off))]
            if len(x): y[off:off+len(x)] += x[:,::-1] * vol*gain if swap else x*vol*gain
    fade=np.minimum(1,np.maximum(0,(np.arange(size)/rate-3.1)/.3))*np.minimum(1,np.maximum(0,(dur-np.arange(size)/rate)/.85))
    y*=fade[:,None]
    raw=pathlib.Path("/tmp")/("butterfly-"+name+"-synth.wav")
    with wave.open(str(raw),"rb") as w: a=np.frombuffer(w.readframes(size),dtype="<i2").reshape(-1,2).astype(np.float32)/32768
    if len(a)>size:a=a[:size]
    if len(a)<size:a=np.pad(a,((0,size-len(a)),(0,0)))
    y=y+a
    print(name, "peak",20*np.log10(np.max(np.abs(y))), "flight RMS",20*np.log10(np.sqrt(np.mean(y[round(3.1*rate):]**2))))
    out=pathlib.Path(name)/"sound-preview.mp3"
    subprocess.run(["ffmpeg","-v","error","-y","-f","f32le","-ar",str(rate),"-ac","2","-i","-","-c:a","libmp3lame","-b:a","64k",str(out)],input=y.astype("<f4").tobytes(),check=True)
