// Шейдеры террасы: закатное солнце с тенью листвы, отражения, материалы и размытие по глубине.
// Номера материалов — MATERIAL в geometry/mesh.ts, проходы — PASS в renderer.ts. С BOTANY — только ветки и лепесток
import { motion } from './motion'

const COMMON = `
precision highp int;
uniform float roomScale;
uniform vec3 eye, rightAxis, upAxis, forward;
uniform vec2 lens;
uniform sampler2D room;
uniform float time;
const float PI = 3.14159265;
const vec3 sunDirection=vec3(1.38,1.,-1.11);
vec2 groundProjection(vec3 p) {
  return p.xz-p.y*sunDirection.xz;
}
float hash(vec2 p){
  vec3 n=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
  n+=dot(n,n.yzx+33.33);
  return fract((n.x+n.y)*n.z);
}
float noise(vec2 p) {
  vec2 i=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
// Картинка моря — половина круга: 90° в обе стороны от курса 30°, по высоте от 38° до −42°
vec2 panorama(vec3 ray){
  float turn=mod(atan(ray.x,-ray.z)-.5236+PI,2.*PI)-PI;
  float behind=max(0.,abs(turn)-.5*PI);
  return vec2(.5+sign(turn)*(min(abs(turn),.5*PI)-.36*behind)/PI,(.6632-asin(clamp(ray.y,-1.,1.)))/1.3963);
}
// За спиной камеры моря нет: там отражается ровный тёплый свет, иначе солнце было бы видно дважды
vec3 surroundings(vec3 ray, float level) {
  vec3 sky=textureLod(room,panorama(ray),level+roomScale).rgb;
  return mix(sky,vec3(.79,.73,.69),.7*smoothstep(-.1,.9,dot(ray.xz,vec2(-.5,.866))));
}
`

export const SCREEN_VERTEX = `
out vec2 screen;
void main(){
  screen=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);
  gl_Position=vec4(screen,1.,1.);
}`

export const COAST_FRAGMENT = `${COMMON}
in vec2 screen;
out vec4 color;
void main(){
  vec3 ray=normalize(forward+rightAxis*screen.x*lens.x+upAxis*screen.y*lens.y);
  float macro=1.-smoothstep(1.48,3.8,time);
  // Рябь идёт по воде в перспективе: у горизонта мельче и слабее
  float depth=max(.004,-ray.y);
  vec2 water=ray.xz/depth;
  float near=smoothstep(.012,.13,-ray.y);
  float wave=noise(water*vec2(5.,9.)+time*vec2(.32,.5))-noise(water*vec2(8.,4.)-time*vec2(.41,.22));
  vec3 env=surroundings(normalize(ray+upAxis*wave*.0065*near),.9*macro);
  float glitter=noise(vec2(atan(ray.x,-ray.z)*330.,ray.y*760.)+time*vec2(.7,2.3));
  env*=1.+step(ray.y,0.)*(.045*wave*near+.085*(glitter-.5)*smoothstep(.7,.95,env.r)*smoothstep(.003,.03,-ray.y));
  color=vec4(env,.16+.2*macro);
}`

export const TERRACE_VERTEX = `${COMMON}
layout(location=0) in vec3 point;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 tint;
layout(location=3) in float kind;
layout(location=4) in vec2 st;
uniform vec4 model;
uniform float lid, tilt, pitch;
uniform int pass;
uniform vec2 pivot;
out vec3 world, N, albedo, local;
out vec2 uv;
flat out int surface;
vec2 rotate(vec2 p,float a) {
  return mat2(cos(a),-sin(a),sin(a),cos(a))*p;
}
void main() {
  vec3 p=point,n=normal;
  if(pitch!=0.){
    p.yz=rotate(p.yz,pitch);
    n.yz=rotate(n.yz,pitch);
    if(kind==120.){
      float flattening=mix(1.,.26,smoothstep(3.66,3.98,time));
      p.y*=flattening;
      n.y/=flattening;
    }
  }
  if(lid>=0.) {
    p.yz=rotate(p.yz,lid)+pivot;
    n.yz=rotate(n.yz,lid);
  }
  p.xy=rotate(p.xy,tilt);
  n.xy=rotate(n.xy,tilt);
  if(kind==112.){
    float age=max(0.,time-${motion.contacts.mug[1]});
    float wave=.044*exp(-age*4.)*sin(age*22.);
    p.y+=p.x*wave;
    n.x-=wave;
  }
  p.xz=rotate(p.xz,model.w);
  n.xz=rotate(n.xz,model.w);
  world=p+model.xyz;
  if(kind>=120.&&kind<=125.){
    float breeze=sin(1.67*time+world.y*.08)+.48*sin(2.42*time+world.z*.11);
    float softness=smoothstep(14.,55.,world.y);
    world.xz+=vec2(.29,.156)*breeze*softness;
    if(kind==120.||kind==121.){
      float flutter=sin(3.2*time+.65*world.x+world.z*.37);
      float tip=1.-fract(st.y*2.);
      world+=n*(kind==120.?.054:.13)*tip*tip*softness*flutter;
    }
  }
  local=point;
  N=n;
  albedo=tint;
  surface=int(kind+.5);
  uv=st;
  if(pass==1) {
    gl_Position=vec4(groundProjection(world)/54.,.95-world.y/54.,1.);
    return;
  }
  vec3 viewPoint=world;
  if(pass==2) viewPoint.y=-viewPoint.y;
  vec3 d=viewPoint-eye;
  float depth=dot(d,forward);
  gl_Position=vec4(dot(d,rightAxis)/lens.x,dot(d,upAxis)/lens.y,depth*1.0016-.8,depth);
}`

// Отбрасывать точки (discard) вправе только цветы: иначе видеокарта не может заранее пропускать закрытые точки
const OUTLINE = `
in vec3 local;
in vec2 uv;
flat in int surface;
uniform highp int pass;
#ifdef BOTANY
uniform sampler2D botanical;
#endif
void trim(){
#ifdef BOTANY
  // На снимке букета нет большой ветки над столом
  if(pass==3&&(length(local.xz-vec2(15.,22.))>14.||local.y>43.5))discard;
  if(surface==120||surface==121){
    if(texture(botanical,uv,-.68).a<.45)discard;
  }
#endif
}
`

export const SHADOW_FRAGMENT = `${OUTLINE}
void main(){
  trim();
}`

export const TERRACE_FRAGMENT = `${COMMON}${OUTLINE}
in vec3 world, N, albedo;
uniform highp sampler2DShadow shadowMap;
uniform highp sampler2D blockers;
uniform float focusDistance;
uniform sampler2D atlas, wallpaper, reflection, marble, plaster, bark, bouquet;
uniform vec3 bouquetRight, bouquetUp;
uniform vec2 resolution;
uniform vec4 baseItem, book, journal, glasses, mug, pen;
uniform float power, dark, glow;
out vec4 color;

// Плитка ложится на ту сторону, куда смотрит поверхность. Уровень считается по расстоянию: на стыке сторон нет шва
float grain(sampler2D tile, float scale, vec3 n, float away) {
  vec3 side=abs(n);
  vec2 at=side.y>max(side.x,side.z)?local.xz:side.x>side.z?local.zy:local.xy;
  float level=log2(float(textureSize(tile,0).x)*scale*away*2.*lens.y/resolution.y);
  return textureLod(tile,at*scale,max(0.,level)).r;
}
float box(vec2 p,vec2 size,float r){
  vec2 q=abs(p)-size+r;
  return length(max(q,0.))+min(max(q.x,q.y),0.)-r;
}
float contact(vec2 p,float height,vec2 size,float r) {
  float d=max(0.,box(p,size,r));
  return (.56*exp(-d*1.92)+.24*exp(-d*.28)+.09*exp(-d*.086))*exp(-height*.36);
}
float occlusion(vec2 p) {
  float a=baseItem.w*contact(p-baseItem.xz,baseItem.y,vec2(16.34,10.8),1.3);
  a+=journal.w*contact(mat2(.882,-.471,.471,.882)*(p-journal.xz),journal.y,vec2(8.7,6.17),.38);
  a+=book.w*contact(mat2(.993,-.12,.12,.993)*(p-book.xz),book.y,vec2(7.35,9.55),.38);
  a+=contact(p-vec2(15.,22.),0.,vec2(3.21),3.21);
  a+=.29*glasses.w*contact(mat2(-.149,-.989,.989,-.149)*(p-glasses.xz),glasses.y,vec2(6.11,2.4),2.3);
  return min(1.,a);
}
float lit(vec3 p,float bias){
  vec2 coords=groundProjection(p)/108.+.5;
  if(max(abs(coords.x-.5),abs(coords.y-.5))>.488) return 1.;
  float depth=.975-p.y/108.-bias;
  float sun=0.;
  float occluder=texture(blockers,coords).r;
  if(p.y<2.1) {
    vec2 shift=vec2(.0046,.0023);
    occluder=min(occluder,min(texture(blockers,coords+shift).r,texture(blockers,coords-shift).r));
    shift=vec2(-shift.y,shift.x);
    occluder=min(occluder,min(texture(blockers,coords+shift).r,texture(blockers,coords-shift).r));
  }
  float penumbra=clamp(.0013+.056*max(0.,depth-occluder),.0013,.024);
  float angle=6.283*fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  vec2 offset=vec2(cos(angle),sin(angle))*penumbra;
  const int samples=16;
  for(int i=0;i<samples;i++){
    float r=sqrt((float(i)+.5)/float(samples));
    sun+=texture(shadowMap,vec3(coords+offset*r,depth));
    offset=mat2(-.73737,.67549,-.67549,-.73737)*offset;
  }
  return sun/float(samples);
}
void main(){
  trim();
  vec3 p=world;
  vec3 n=normalize(N);
  vec3 cam=eye;
  if(pass==2) cam.y=-cam.y;
  vec3 v=normalize(cam-p);
  if(dot(n,v)<0.)n=-n;
  vec3 refl=reflect(-v,n);
  vec3 light=normalize(sunDirection);
  float facing=max(0.,dot(n,light));
  float fres=pow(max(0.,1.-dot(v,n)),4.);
  vec3 base=albedo;
  float gloss=.025;
  float ao=1.;
  vec2 micro=vec2(local.x+.23*local.y,local.z+.71*local.y);
  float speck=noise(micro*13.)-.5;
  float distanceToLens=dot(world-eye,forward);
  float macro=1.-smoothstep(1.45,3.25,time);
  float blur=clamp((1.12+.5*macro)*abs(focusDistance/max(1.,distanceToLens)-1.)-.083,0.,1.);
  float alpha=pass>=2?1.:blur;
  float roughness=4.2;
  int m=surface;
#ifndef BOTANY
  if(m==1) {
    base*=texture(marble,.5+p.xz/92.).rgb*1.07;
    base*=mix(vec3(1.,.972,.942),vec3(.923,.95,.99),smoothstep(-30.,35.,p.z-1.2*p.x));
    ao=1.-occlusion(p.xz)*.76;
    gloss=.06;
  } else if(m==2) {
    gloss=.31;
    roughness=3.63;
    base*=.948+.079*(noise(micro*vec2(.95,67.))-.5);
    base*=mix(vec3(.766,.817,.86),vec3(1.04,1.,.976),smoothstep(-16.,13.,.855*local.x+.62*local.z));
    if(local.z>1. && local.y>.3 && abs(n.y)<.8){
      ao*=.7+.3*smoothstep(.5,11.,local.z);
    }
    base*=1.+speck*.045;
    if(local.y<.5 && p.y<2.)ao*=.79;
  } else if(m==3||m==4) {
    // Снимок букета стоит щитом там, где ваза
    const vec3 vase=vec3(15.,22.,22.);
    vec3 toVase=cross(bouquetUp,bouquetRight);
    float incidence=dot(refl,toVase);
    vec3 hit=p+refl*dot(vase-p,toVase)/max(.05,incidence)-vase;
    vec2 projected=vec2(dot(hit,bouquetRight),dot(hit,bouquetUp))/47.+.5;
    vec4 flowers=texture(bouquet,projected);
    flowers*=step(.05,incidence)*step(max(abs(projected.x-.5),abs(projected.y-.5)),.5);
    vec3 terrace=mix(vec3(.6,.55,.49),vec3(.86,.83,.79),smoothstep(-.25,.5,refl.y))*(1.-flowers.a);
    float glassLight=.54+.42*smoothstep(-.19,.137,refl.y);
    vec3 mirrored=terrace*terrace*vec3(.38,.343,.35)+flowers.rgb*.62;
    vec3 black=vec3(.022,.021,.032)+mirrored*(glassLight+.41*fres)*(1.-.93*dark);
    vec3 desktop=texture(wallpaper,uv).rgb;
    float wave=smoothstep(0.,.3,power*1.05-.72*length((uv-.5)*vec2(1.62,1.)));
    float flash=power*exp(1.-power*7.)*7.*(1.-smoothstep(.75,1.,power));
    vec3 lit=vec3(.17,.155,.185)*glow*(1.-.35*length(uv-.5));
    vec3 screen=m==3?black*.38:mix(black+lit,desktop*(1.+.34*flash)+vec3(.13,.1,.09)*flash,wave);
    color=vec4(screen,alpha);
    return;
  } else if(m==7) {
    float fiber=noise(vec2(local.x*.5+local.z*.31,local.y*39.));
    float strata=sin(136.*local.y+.138*local.x+.226*local.z);
    base*=.94+.157*(fiber-.5)+.062*speck+.075*strata;
    ao*=.97-.14*abs(2.*uv.y-1.);
  } else if(m==8){
    float warp=noise(local.xz*vec2(6.,48.)+local.y*29.);
    float weft=noise(local.xz*vec2(51.,7.)+local.y*16.);
    base*=.97+.096*speck+.16*(warp+weft-.97);
    if(p.x<0. && n.y>.78 && local.y>1.3) {
      float line=box(local.xz,vec2(8.27,5.75),.36);
      float width=max(.036,.58*fwidth(line));
      base*=1.-.52*exp(-abs(line)/width)+.26*exp(-abs(line-.117)/width);
    }
    if(p.x>0.)ao*=1.-mug.w*.73*contact(p.xz-mug.xz,max(0.,mug.y-1.96),vec2(3.03),3.03);
    else ao*=1.-pen.w*.57*contact(mat2(.758,-.652,.652,.758)*(p.xz-pen.xz),max(0.,pen.y-1.32),vec2(6.57,.26),.23);
    gloss=.021;
  } else if(m==9) {
    vec2 grid=fract(local.xz*8.)-.5;
    base*=.55+.45*smoothstep(.15,.43,length(grid));
  } else if(m>=10&&m<108){
    float key=float(m-10);
    vec2 cell=vec2(mod(key,16.),floor(key/16.));
    base=texture(atlas,(cell+uv)/16.,-.7).rgb;
    base=mix(vec3(.084,.079,.095),vec3(.99,.966,.936),smoothstep(.18,.68,base.r));
    gloss=.012;
  } else if(m==110||m==111) {
    gloss=.108;
    roughness=1.14;
    base*=mix(vec3(.8,.838,.856),vec3(1.02,1.008,.983),smoothstep(.2,8.35,local.y));
    if(m==110&&local.y>8.286)gloss=.23;
    ao*=.7+.3*smoothstep(.1,2.26,local.y);
    if(m==110&&dot(N.xz,p.xz-mug.xz)<0.)ao*=.66;
  } else if(m==112) {
    base=texture(atlas,(vec2(1280,1024)+uv*768.)/2048.).rgb;
    ao*=1.-.5*smoothstep(.412,.5,length(uv-.5));
    gloss=.064;
    roughness=1.9;
  }
  if(m==113){
    base*=.985+.03*speck;
    ao*=.74+.26*smoothstep(.04,1.42,local.y);
    gloss=.075;
    roughness=2.6;
  }
#else
  if(m==120||m==121){
    vec4 scan=texture(botanical,uv,-.68);
    vec3 sheet=scan.rgb*base;
    float backLight=max(0.,dot(-n,light));
    float glow=pow(max(0.,dot(refl,light)),12.);
    float edge=pow(clamp(1.-dot(n,v),0.,1.),2.);
    if(m==120){
      vec2 petal=vec2(fract(uv.x*2.)-.5,1.-uv.y*2.);
      float lengthwise=smoothstep(.04,.77,petal.y);
      float vein=atan(petal.x,petal.y+.026);
      float fold=.5+.5*sin(27.*vein+4.*sin(4.5*petal.y)+2.4*base.g);
      float tissue=.862+.148*fold+.126*noise(17.*petal);
      float translucency=backLight*(.3+.7*lengthwise)*tissue;
      float rim=1.-smoothstep(.46,.93,scan.a);
      vec3 pink=sheet*(.544+.342*facing+.172*n.y+.031*fold);
      pink+=vec3(1.,.844,.73)*sheet*(.495*translucency+.044);
      pink+=vec3(.132,.126,.082)*translucency;
      pink+=vec3(1.,.86,.75)*(.109*glow+.092*edge+.08*rim);
      pink*=mix(vec3(.64,.19,.28),vec3(1.),smoothstep(.027,.32,petal.y));
      pink*=.896+.104*lengthwise;
      pink*=vec3(1.05,.985,.95);
      pink-=.59*max(vec3(0.),pink-.87);
      color=vec4(pink,alpha);
    }else{
      float midrib=abs(fract(2.*uv.x)-.5);
      vec3 green=sheet*(.392+.48*facing+.17*n.y);
      green+=vec3(.151,.092,.008)*(1.-smoothstep(.0,.018,midrib));
      green+=sheet*vec3(1.05,.806,.44)*backLight;
      green+=vec3(.21,.16,.084)*(glow+.55*edge);
      green=mix(vec3(dot(green,vec3(.3,.59,.11))),green,.84);
      color=vec4(green+vec3(.042,.014,.006),alpha);
    }
    return;
  }
  if(m==122){
    base*=vec3(1.06,.93,.84)*(.3+1.4*grain(bark,.18,n,distanceToLens));
    gloss=.019;
  }
  if(m==123){
    float petal=cos(uv.x*10.*PI);
    base*=.81+.43*uv.y+.21*petal+.084*speck;
    gloss=.027;
  }
  if(m==124||m==125){
    base*=1.31+.092*speck;
    gloss=.036;
  }
#endif
#ifndef BOTANY
  if(m==130||m==134)base*=.56+.88*grain(plaster,.022,n,distanceToLens);
  if(m==134){
    float side=smoothstep(-.66,1.,dot(n,normalize(vec3(-.69,.14,-.71))));
    float shade=.56+.44*smoothstep(12.,56.,-p.y);
    vec3 fill=vec3(.215,.178,.158)+vec3(.62,.53,.465)*side;
    float bounce=.068*pow(max(0.,dot(n,normalize(vec3(.69,-.29,.66)))),3.);
    color=vec4(base*sqrt(fill+bounce)*shade+speck*.018,alpha);
    return;
  }
  if(m==130) {
    base*=.89+.11*speck+.07*noise(micro*1.7);
    base*=vec3(1.,.955,.915);
  }
  if(m==131||m==132){
    gloss=m==131?.097:.026;
    if(m==131&&base.g<.13)base*=vec3(.91,.42,.71);
    roughness=1.86;
    if(m==132){
      float shell=noise(micro*vec2(2.94,4.27));
      base=mix(base*.56,vec3(.483,.205,.083),smoothstep(.39,.89,shell));
    }
  }
  if(m==133){
    vec3 reflected=surroundings(refl,1.7);
    vec4 flowers=textureLod(bouquet,.5+.48*refl.xy,3.);
    reflected=reflected*(1.-.6*flowers.a)+.6*flowers.rgb;
    float sheen=smoothstep(.56,.64,refl.y)*(1.-smoothstep(.65,.73,refl.y));
    color=vec4(reflected*vec3(.69,.72,.825)+.26*sheen,.227+.25*sheen+fres*.33);
    return;
  }
#endif
  float sun=m==130?.64:lit(p,.00072+.0021*(1.-facing));
  if(m==1||m==2||m==8){
    vec2 leafShadowUV=groundProjection(p)*vec2(.119,.152)+vec2(.093,.071)*sin(time*1.094);
    float cover=noise(leafShadowUV)+.42*noise(leafShadowUV*2.7)+.136*noise(leafShadowUV*6.8);
    float perimeter=smoothstep(9.,42.,length(p.xz-vec2(1.,-4.)));
    sun*=1.-.44*perimeter*smoothstep(.916,1.184,cover);
  }
  float skyLight=.302+.196*n.y+.062*max(0.,-n.x)+.031*max(0.,n.z);
  vec3 bounce=vec3(.29,.215,.198)*max(0.,-n.y)+vec3(.127,.094,.083)*exp(-max(0.,p.y)*.19);
  vec3 ambient=vec3(.985,.925,.9)*skyLight+bounce;
  vec3 irradiance=ambient+vec3(1.54,1.1,.785)*sun*facing;
  float ahead=p.z+10.3;
  if(power>0.&&ahead>0.)irradiance+=vec3(1.,.6,.47)*power*1.1*smoothstep(0.,4.,ahead)*exp(-ahead*.1-.09*max(0.,abs(p.x)-15.))*(.35+.65*max(0.,n.y));
  vec3 radiance=base*base*irradiance;
  vec3 env=surroundings(refl,roughness);
  if(refl.y<-.12)env=mix(env,vec3(.85,.8,.789),smoothstep(.12,.75,-refl.y));

  float edge=smoothstep(.72,.96,env.r);
  vec3 reflected=env*env*vec3(1.,.976,.92)*(1.+.72*edge);
  float coat=gloss+fres*(.22+.42*gloss);
  if(m==2) {
    float falloff=smoothstep(-.73,.63,refl.y+.012*local.z);
    reflected=mix(vec3(.124,.105,.093),reflected,falloff);
    reflected+=vec3(.22,.172,.12)*smoothstep(.64,.99,abs(n.x));
    reflected*=.58+.33*smoothstep(-18.,13.,local.x-.33*local.z);
    reflected+=vec3(.23,.18,.146)*exp(-4.3*abs(refl.y-.43));
  }
  if(m==110||m==111||m==131||m==132){
    float strip=exp(-106.*pow(abs(refl.y-.19),2.));
    float window=exp(-116.*pow(abs(refl.x+.64),2.))*smoothstep(-.79,.24,refl.z);
    reflected+=vec3(.93,.73,.61)*(strip+.81*window);
    if(m==110)reflected+=vec3(.56,.529,.441)*smoothstep(8.14,8.364,local.y);
    if(m==131&&base.g<.13)reflected*=vec3(.54,.18,.28);
    radiance+=vec3(.079,.05,.034)*pow(max(0.,dot(n,-light)),3.);
  }
  radiance=mix(radiance,reflected,coat);
  if(m==1&&n.y>.95){
    vec2 tc=gl_FragCoord.xy/resolution;
    vec4 mirror=textureLod(reflection,tc,MIRROR_LOD);
    vec3 mirrored=mirror.rgb/max(.001,mirror.a);
    radiance=mix(radiance,mirrored*mirrored,mirror.a*(.139+.23*fres));
  }
  float exponent=m==2?51.:(m==110||m==111||m==6||m==112?168.:68.);
  float specularity=pow(max(0.,dot(refl,light)),exponent);
  radiance+=vec3(1.,.897,.676)*specularity*sun*gloss*(m==2?.91:3.85);
  radiance*=ao*ao;
  vec3 rgb=sqrt(max(radiance,vec3(0.)));
  vec3 soft=vec3(.79)+.21*(1.-exp(-max(vec3(0.),rgb-.79)/.21));
  rgb=mix(rgb,soft,step(.79,rgb));
  color=vec4(rgb+speck*.008,alpha);
}`

// Сцена пишет в альфу, насколько точка не в фокусе
export const LENS_FRAGMENT = `
in vec2 screen;
uniform sampler2D camera;
uniform float time, strength;
out vec4 color;

void main(){
  vec2 uv=screen*.5+.5;
  vec4 center=texture(camera,uv);
  vec3 rgb=center.rgb;
  if(center.a*strength>.065){
    vec2 spread=vec2((4.8+6.*(1.-smoothstep(1.4,3.8,time)))*center.a)/vec2(textureSize(camera,0));
    vec2 offset=vec2(1.,0.);
    float sum=1.;
    vec3 linear=rgb*rgb;
    for(int i=0;i<12;i++){
      float r=sqrt((float(i)+.5)/12.);
      vec4 tap=texture(camera,uv+offset*spread*r);
      float w=smoothstep(.01,.17,tap.a+.06-center.a*.17);
      linear+=tap.rgb*tap.rgb*w;
      sum+=w;
      offset=mat2(-.73737,.67549,-.67549,-.73737)*offset;
    }
    rgb=sqrt(linear/sum);
  }
  float fade=1.-smoothstep(10.7,12.38,time);
  float vignette=dot(screen,screen);
  rgb*=1.-.058*fade*vignette*vignette;
  color=vec4(rgb,1.);
}`
