const fs=require("fs"),path=require("path");
const root=path.resolve(__dirname,"../../../apps/web/src/entities/intro-theme/sands-of-time/grains");
const esbuild=require(path.join(process.env.NODE_MODULES || path.resolve(__dirname,"../../../node_modules"),"esbuild"));
const output=path.resolve(process.env.OUTPUT_DIR || path.join(require("os").tmpdir(),"nataskium-sands-backdrop"));fs.mkdirSync(output,{recursive:true});
const data={};
for(const name of ["clock-wide","clock-tall","scene-wide","scene-tall","end-wide","end-tall"]) data[name]="data:image/webp;base64,"+require("child_process").execFileSync("git",["show",(process.env.BASELINE_REV || "a8b956a")+":apps/web/src/entities/intro-theme/sands-of-time/grains/"+name+".webp"],{cwd:root}).toString("base64");
const source=`
import {cameraAt} from './camera';
import {diveCamera} from './hourglass';
import {nearDunes,farDunes,GROUND} from './terrain';
import {LANDSCAPE,PORTRAIT} from './stage';
const imageUrls=${JSON.stringify(data)};
const geometry=[farDunes(220,130),nearDunes(GROUND.columns,GROUND.rows)];
const shared=\`
precision highp float;
uniform sampler2D plate;
uniform vec2 size;
uniform vec4 lens;
uniform vec3 eye,right,up,back;
float hash(vec2 p) { return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float noise(vec2 p) {
  vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
vec3 src() { return texture(plate,gl_FragCoord.xy/size).rgb; }
\`;
const skyVert=\`#version 300 es
void main(){ vec2 p=vec2(gl_VertexID==1?2.:0.,gl_VertexID==2?2.:0.); gl_Position=vec4(p*2.-1.,0.,1.); } \`;
const skyFrag=\`#version 300 es
\`+shared+\`
out vec4 color;
void main(){
 vec3 c=src();
 vec2 p=2.*gl_FragCoord.xy/size-1.;
 vec3 ray=normalize(right*(p.x*lens.x+lens.w)+up*(p.y*lens.y+lens.z)-back);
 // Subtle, dispersed high-altitude streaks: elongated in world space, not in image pixels.
 float elev=ray.z;
 vec2 wind=vec2(atan(ray.y,ray.x)*9.,elev*37.);
  wind.y += 1.8*noise(wind*vec2(.35,.17));
 float cloud=.61*noise(wind)+.27*noise(wind*2.03+vec2(4.,3.))+.12*noise(wind*4.06);
 float veil=smoothstep(.55,.78,cloud)*smoothstep(.015,.09,elev)*(1.-smoothstep(.36,.64,elev));
 vec3 amber=mix(vec3(.64,.45,.36),vec3(.39,.42,.46),smoothstep(.10,.48,elev));
 float lit=1.-smoothstep(-.8,.85,ray.x);
 c=mix(c,amber,veil*(.075+.085*lit));
 // Give the twilight dome just a little reflected sky light without turning it into flat blue.
 c += vec3(.009,.015,.022)*smoothstep(.10,.48,elev)*(1.-.6*smoothstep(.48,.75,elev));
 color=vec4(clamp(c,0.,1.),1.);
}
\`;
const terrainVert=\`#version 300 es
precision highp float;
layout(location=0) in vec3 aPosition;
uniform vec4 lens;
uniform vec3 eye,right,up,back;
out vec3 world;
void main() { world=aPosition; vec3 d=world-eye;
 vec3 q=vec3(dot(d,right),dot(d,up),-dot(d,back));
 float near=.02,far=340.;
 gl_Position=vec4((q.x-lens.w*q.z)/lens.x,(q.y-lens.z*q.z)/lens.y,q.z*(far+near)/(far-near)-2.*far*near/(far-near),q.z);
}
\`;
const terrainFrag=\`#version 300 es
\`+shared+\`
in vec3 world;
out vec4 color;
void main() {
 vec3 c=src();
 float distanceToEye=length(eye-world);
 // Irregular aeolian sand ripples. Warp two scales of wind-driven ridges across the ground.
 vec2 q=vec2(dot(world.xy,vec2(.84,.54)),dot(world.xy,vec2(-.54,.84)));
 float weave=noise(q*vec2(.44,.55))*2.;
 float phase=q.y*35.+6.2*noise(q*vec2(.52,.76))+3.8*noise(q*vec2(1.02,1.3));
 float fine=phase*1.82+3.1*noise(q*vec2(1.5,.9)+vec2(2.5,3.8));
 float fade=1.-smoothstep(.55,2.4,fwidth(phase));
 float fineFade=1.-smoothstep(.65,2.9,fwidth(fine));
 float crest=sin(phase)+.32*sin(phase*2.+.55);
 float patchiness=.37+.63*smoothstep(.12,.85,noise(q*.78+vec2(8.7,1.2)));
 float ripple=(crest*.025+sin(fine)*.013*fineFade)*fade*patchiness;
 float grains=noise(q*14.+vec2(7.5,0.))-.5;
 float grainFade=1.-smoothstep(.13,.5,max(length(dFdx(q)),length(dFdy(q))));
 vec3 sand=c*(1.+ripple+.030*grainFade*grains);
 // Atmospheric perspective: distant contours soften and cool into dusty, muted layers.
 float far=smoothstep(20.,115.,distanceToEye);
 float luminance=dot(sand,vec3(.299,.587,.114));
 vec3 haze=mix(vec3(.57,.40,.34),vec3(.66,.49,.42),clamp(luminance,0.,1.));
 sand=mix(sand,haze,far*.39);
 // Preserve deep contact shadows under the hourglass.
 float lit=smoothstep(.05,.35,luminance);
 float warmMask=smoothstep(.045,.15,c.r-c.b);
 sand=mix(c,sand,lit*warmMask);
 color=vec4(clamp(sand,0.,1.),1.);
}
\`;
async function main(){
 const results={};
 for(const [name,url] of Object.entries(imageUrls)){
  const img=new Image();img.src=url;await img.decode();
  const canvas=document.createElement('canvas');canvas.width=img.width;canvas.height=img.height;
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:true,preserveDrawingBuffer:true});if(!gl)throw Error('WebGL unavailable');
  const program=(v,f)=>{const pp=gl.createProgram();for(const [type,src] of [[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]]){const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));gl.attachShader(pp,s);}gl.linkProgram(pp);if(!gl.getProgramParameter(pp,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(pp));return pp};
  const tex=gl.createTexture();gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,tex);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);for(const [p,v] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,p,v);
  const framing=name.endsWith('tall')?PORTRAIT:LANDSCAPE;
  const lens=name.startsWith('end')?framing.frame:framing.plate;
  const view=name.startsWith('clock')?diveCamera(1):cameraAt(name.startsWith('end')?1:0);
  const uniforms=(p)=>{gl.useProgram(p);const at=(s)=>gl.getUniformLocation(p,s);gl.uniform1i(at('plate'),0);gl.uniform2f(at('size'),img.width,img.height);gl.uniform4f(at('lens'),lens.halfWidth,lens.halfHeight,lens.rise,lens.side);for(const s of ['eye','right','up','back'])gl.uniform3f(at(s),...view[s]);};
  gl.viewport(0,0,img.width,img.height);gl.clear(gl.DEPTH_BUFFER_BIT);gl.disable(gl.DEPTH_TEST);
  uniforms(program(skyVert,skyFrag));gl.drawArrays(gl.TRIANGLES,0,3);
  uniforms(program(terrainVert,terrainFrag));gl.enable(gl.DEPTH_TEST);
  for(const g of geometry){const vao=gl.createVertexArray();gl.bindVertexArray(vao);const v=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,v);gl.bufferData(gl.ARRAY_BUFFER,g.points,gl.STATIC_DRAW);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,0,0);const i=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,i);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,g.indices,gl.STATIC_DRAW);gl.drawElements(gl.TRIANGLES,g.indices.length,gl.UNSIGNED_INT,0);}
  results[name]=canvas.toDataURL('image/webp',.84);gl.getExtension('WEBGL_lose_context')?.loseContext();
 }
 document.body.textContent=JSON.stringify(results);
}
main().catch(e=>{document.body.textContent='ERROR '+e.stack});
`;
const bundle=esbuild.buildSync({stdin:{contents:source,resolveDir:root,loader:"ts"},bundle:true,format:"iife",write:false}).outputFiles[0].text;
fs.writeFileSync(output+"/bake.html",'<!doctype html><meta charset=utf-8><body><script>'+bundle+'</script>');
