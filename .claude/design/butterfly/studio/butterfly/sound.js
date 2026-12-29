// Original procedurally synthesized effects. No samples or recordings.
// Identical score can be rendered offline for HyperFrames or synthesized in the browser.
function synthButterflySound(length, sampleRate=32000, returning=true) {
  const count=Math.ceil(length*sampleRate),left=new Float32Array(count),right=new Float32Array(count)
  let seed=5281971
  const rnd=()=>{seed=(1664525*seed+1013904223)>>>0;return seed/2147483648-1}
  const clamp=x=>Math.max(0,Math.min(1,x))
  const smooth=x=>{x=clamp(x);return x*x*(3-2*x)}
  const tau=Math.PI*2
  function event(start,duration,pan,signal){
    const from=Math.max(0,Math.floor(start*sampleRate)),end=Math.min(count,Math.ceil((start+duration)*sampleRate))
    const l=Math.sqrt((1-pan)*.5),r=Math.sqrt((1+pan)*.5)
    for(let i=from;i<end;i++){const t=i/sampleRate-start;if(t<0)continue;const x=signal(t,duration);left[i]+=x*l;right[i]+=x*r}
  }
  function noise(start,dur,volume,pan,low,high,kind='air'){
    let lp=0,base=0
    const a=1-Math.exp(-tau*high/sampleRate),b=1-Math.exp(-tau*low/sampleRate)
    event(start,dur,pan,(t,d)=>{
      const x=rnd();lp+=a*(x-lp);base+=b*(lp-base)
      const u=t/d,env=Math.pow(Math.sin(Math.PI*clamp(u)),kind==='pencil'?1.0:1.55)
      const variation=kind==='pencil' ? .61+.24*Math.sin(t*83+1.1*Math.sin(t*13))+.15*Math.sin(t*127) : .90+.10*Math.sin(t*10)
      return (lp-base)*env*volume*variation
    })
  }
  function softTone(start,dur,frequency,volume,pan,texture=.10){
    event(start,dur,pan,(t,d)=>{
      const attack=smooth(t/Math.min(.035,d*.12)),release=1-smooth((t-d*.67)/(d*.33))
      const env=attack*release*Math.exp(-t/(d*.37))
      const f=frequency*t + .007*Math.sin(t*8)
      return volume*env*(Math.sin(tau*f)+texture*Math.sin(tau*(f*2.002)+.4)+.04*Math.sin(tau*f*3.007))
    })
  }
  // 0–1.27: a graphite tip travelling over cotton paper. No sharp click.
  noise(.18,1.05,.136,-.17,520,2800,'pencil')
  noise(.42,.28,.044,-.08,1070,3650,'pencil')
  noise(1.05,.21,.062,-.14,480,2200,'pencil')
  noise(1.48,.24,.048,.03,320,1700)
  // 1.27–3.10: a delicate, warm two-note shimmer, with a soft rising air texture.
  softTone(1.27,.68,523.251,.095,-.17,.08)
  softTone(1.44,.75,659.255,.072,.16,.07)
  softTone(1.64,.83,783.991,.044,.02,.055)
  noise(1.96,1.13,.089,0,350,1890)
  noise(2.42,.61,.056,.11,700,2450)
  // Flight accompaniment uses the local CC0 Kenney recording in sound-preview.mp3.
  // Keep only a very small paper rustle at the landing.
  if(returning) noise(length-1.17,.40,.038,-.03,430,1950,'pencil')
  // The blend is intentionally quiet. A global short fade avoids boundary clicks.
  for(let i=0;i<count;i++){const t=i/sampleRate,e=smooth(t/.045)*smooth((length-t)/.11);left[i]*=e*2.5;right[i]*=e*2.5;}
  return [left,right]
}

function createButterflyPlayback(duration,returning){
  let context=null,buffer=null,source=null
  function stop(){
    if(!source)return;
    const {node,gain}=source;source=null
    const t=context.currentTime
    gain.gain.cancelScheduledValues(t);gain.gain.setValueAtTime(gain.gain.value,t);gain.gain.linearRampToValueAtTime(0,t+.035)
    try{node.stop(t+.04)}catch{}
  }
  async function play(offset=0){
    stop()
    const Context=window.AudioContext||window.webkitAudioContext
    if(!Context)return false
    context??=new Context()
    await context.resume()
    if(!buffer){
      try {
        const response=await fetch('sound-preview.mp3')
        if(!response.ok) throw Error('Audio preview unavailable')
        buffer=await context.decodeAudioData(await response.arrayBuffer())
      } catch {
        const samples=synthButterflySound(duration,context.sampleRate,returning)
        buffer=context.createBuffer(2,samples[0].length,context.sampleRate)
        buffer.copyToChannel(samples[0],0);buffer.copyToChannel(samples[1],1)
      }
    }
    const node=context.createBufferSource(),gain=context.createGain()
    gain.gain.value=.78
    node.buffer=buffer;node.connect(gain);gain.connect(context.destination)
    source={node,gain}
    node.onended=()=>{node.disconnect();gain.disconnect();if(source?.node===node)source=null}
    node.start(0,Math.min(buffer.duration-.001,Math.max(0,offset)))
    return true
  }
  return {play,stop}
}
