const fs=require('fs'),path=require('path');const root=path.resolve(__dirname,"../../../apps/web/src/entities/intro-theme/sands-of-time/grains");const esbuild=require(path.join(process.env.NODE_MODULES || path.resolve(__dirname,"../../../node_modules"),"esbuild"));
const output=path.resolve(process.env.OUTPUT_DIR || path.join(require("os").tmpdir(),"nataskium-sands-backdrop"));fs.mkdirSync(output,{recursive:true});
const data={};
for(const name of ["clock-wide","clock-tall","scene-wide","scene-tall","end-wide","end-tall"]) data[name]="data:image/webp;base64,"+fs.readFileSync(path.join(output,name+".webp")).toString("base64");
for(const name of ['pyramid','temple','castle','locomotive']) data[name]="data:image/webp;base64,"+fs.readFileSync(path.join(root,'light-'+name+'.webp')).toString("base64");
const source=`
import {createStage,LANDSCAPE,PORTRAIT} from './stage';
import {develop} from './film';
import {buildMonument,MONUMENTS} from './shapes';
import {planRoute} from './route';
import {cameraAt} from './camera';
import {nearDunes,GROUND} from './terrain';
const urls=${JSON.stringify(data)};
async function image(name){const i=new Image();i.src=urls[name];await i.decode();return i;}
async function main(){
 const results={};
 const photos=await Promise.all(MONUMENTS.map(async(m)=>{const src=await image(m);const c=document.createElement('canvas');c.width=src.width;c.height=src.height;const ctx=c.getContext('2d');ctx.drawImage(src,0,0);return {width:c.width,height:c.height,data:ctx.getImageData(0,0,c.width,c.height).data}}));
 const ground=nearDunes(GROUND.columns,GROUND.rows);
 const shots=MONUMENTS.map((m,i)=>develop(buildMonument(m),ground,cameraAt(0),{width:896,height:504},photos[i]));
 const routes=shots.slice(1).map((next,i)=>planRoute(shots[i],next,200000,5+i));
 for(const [kind,w,h,times] of [['wide',1600,900,[0]],['tall',900,1950,[0]],['wide',960,540,[0,2.4,4.0,5.6,7.2,9]],['tall',375,812,[0,2.4,4.0,5.6,7.2,9]]]){
  const canvas=document.createElement('canvas');document.body.append(canvas);
  const plates=await Promise.all(['clock','scene','end'].map(n=>image(n+'-'+kind)));
  const stage=createStage(canvas,{clock:plates[0],scene:plates[1],end:plates[2]},kind==='wide'?LANDSCAPE:PORTRAIT);
  if(!stage)throw Error('Stage unavailable');
  stage.resize(w,h,Math.min(w,kind==='wide'?1024:640));routes.forEach((v,i)=>stage.setRoute(i,v));
  for(const time of times){stage.render(time);results[kind+'-'+w+'-'+time]=canvas.toDataURL('image/webp',.82);}
  stage.dispose();canvas.remove();
 }
 document.body.textContent=JSON.stringify(results);
}
main().catch(e=>{document.body.textContent='ERROR '+e.stack});
`;
const bundle=esbuild.buildSync({stdin:{contents:source,resolveDir:root,loader:"ts"},bundle:true,format:"iife",write:false}).outputFiles[0].text;fs.writeFileSync(output+"/preview.html",'<!doctype html><meta charset=utf-8><body><script>'+bundle+'</script>');
