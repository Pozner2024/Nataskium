import {readFileSync,writeFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
for (const [folder,duration,returning] of [['butterfly-return',15.95,true],['butterfly',12.15,false]]) {
  const synth=runInNewContext(readFileSync(folder+'/sound.js','utf8')+'\nsynthButterflySound')
  const rate=32000,[l,r]=synth(duration,rate,returning)
  const data=Buffer.alloc(44+l.length*4)
  data.write('RIFF',0);data.writeUInt32LE(data.length-8,4);data.write('WAVEfmt ',8);data.writeUInt32LE(16,16);data.writeUInt16LE(1,20);data.writeUInt16LE(2,22);data.writeUInt32LE(rate,24);data.writeUInt32LE(rate*4,28);data.writeUInt16LE(4,32);data.writeUInt16LE(16,34);data.write('data',36);data.writeUInt32LE(data.length-44,40)
  let peak=0
  for(let i=0;i<l.length;i++){for(const [ch,value] of [[0,l[i]],[1,r[i]]]){peak=Math.max(peak,Math.abs(value));data.writeInt16LE(Math.round(Math.min(1,Math.max(-1,value))*32767),44+i*4+ch*2)}}
  const path='/tmp/butterfly-'+folder+'-synth.wav'
  writeFileSync(path,data);console.log(folder,{duration,peak:20*Math.log10(peak),path})
}
