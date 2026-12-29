const DeskShaders = (() => {
  const common = `
precision highp int;
precision highp float;
uniform vec3 eye, rightAxis, upAxis, forward;
uniform vec2 lens;
uniform sampler2D room;
uniform float time;
const float PI = 3.14159265;
vec3 surroundings(vec3 ray, float level) {
  float yaw=atan(-ray.z,-ray.x);
  float u=.5+yaw/4.29;
  if(u>1.) u=2.-u;
  if(u<0.) u=-u;
  vec2 uv=vec2(u,.457-.82*ray.y/max(.45,length(ray.xz)));
  return textureLod(room,uv,level).rgb;
}
`
  const backdropVertex = `#version 300 es
precision highp float;
out vec2 screen;
void main(){
  screen=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);
  gl_Position=vec4(screen,.99999,1.);
}`
  const backdropFragment = `#version 300 es
` + common + `
in vec2 screen;
out vec4 color;
void main(){
  vec3 ray=normalize(forward+rightAxis*screen.x*lens.x+upAxis*screen.y*lens.y);
  vec3 env=surroundings(ray,.62+smoothstep(4.5,8.,time)*1.5);
  color=vec4(env,.94);
}`
  const vertex = `#version 300 es
` + common + `
layout(location=0) in vec3 point;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 tint;
layout(location=3) in float kind;
layout(location=4) in vec2 st;
uniform vec4 model;
uniform float lid, tilt;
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
  if(lid>=0.) {
    p.yz=rotate(p.yz,lid)+pivot;
    n.yz=rotate(n.yz,lid);
  }
  p.xy=rotate(p.xy,tilt);
  n.xy=rotate(n.xy,tilt);
  if(kind==112.){
    float age=max(0.,time-4.64);
    float wave=.044*exp(-age*4.)*sin(age*22.);
    p.y+=p.x*wave;
    n.x-=wave;
  }
  p.xz=rotate(p.xz,model.w);
  n.xz=rotate(n.xz,model.w);
  world=p+model.xyz;
  local=point;
  N=n;
  albedo=tint;
  surface=int(kind+.5);
  uv=st;
  if(pass==1) {
    gl_Position=vec4((world.xz+world.y*vec2(1.17,-.37))/54.,.88-world.y/46.,1.);
    return;
  }
  vec3 viewPoint=world;
  if(pass==2) viewPoint.y=-viewPoint.y;
  vec3 d=viewPoint-eye;
  float depth=dot(d,forward);
  gl_Position=vec4(dot(d,rightAxis)/lens.x,dot(d,upAxis)/lens.y,depth*1.004-.8,depth);
}`
  const depth = `#version 300 es
precision highp float;
void main(){}`
  const fragment = `#version 300 es
` + common + `
in vec3 world, N, albedo, local;
in vec2 uv;
flat in int surface;
uniform highp sampler2DShadow shadowMap;
uniform highp sampler2D blockers;
uniform float focusDistance;
uniform sampler2D atlas, wallpaper, reflection;
uniform vec2 resolution;
uniform vec3 mouse, books, cup;
uniform float baseHeight, power;
uniform int pass;
out vec4 color;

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
float box(vec2 p,vec2 size,float r){
  vec2 q=abs(p)-size+r;
  return length(max(q,0.))+min(max(q.x,q.y),0.)-r;
}
float contact(vec2 p,float height,vec2 size,float r) {
  float d=max(0.,box(p,size,r));
  return (.56*exp(-d*1.92)+.24*exp(-d*.28)+.09*exp(-d*.086))*exp(-height*.36);
}
float occlusion(vec2 p) {
  float a=contact(p-vec2(0,.1),baseHeight,vec2(16.34,10.8),1.3);
  a+=contact(p-mouse.xz,mouse.y,vec2(3.12,4.99),3.);
  vec2 b=p-books.xz;
  a+=contact(mat2(.997,-.08,.08,.997)*b,books.y,vec2(10.95,7.95),.29);
  a+=contact(p-cup.xz,cup.y,vec2(5.41),5.41);
  return min(1.,a);
}
float lit(vec3 p,float bias){
  vec2 coords=(p.xz+p.y*vec2(1.17,-.37))/108.+.5;
  if(max(abs(coords.x-.5),abs(coords.y-.5))>.488) return 1.;
  float depth=.94-p.y/92.-bias;
  float sun=0.;
  // A low sun and a large diffusing window give the suspended objects a wider penumbra.
  float occluder=texture(blockers,coords).r;
  if(p.y<.1) {
    vec2 shift=vec2(.0046,.0023);
    occluder=min(occluder,min(texture(blockers,coords+shift).r,texture(blockers,coords-shift).r));
    shift=vec2(-shift.y,shift.x);
    occluder=min(occluder,min(texture(blockers,coords+shift).r,texture(blockers,coords-shift).r));
  }
  float penumbra=clamp(.00082+.028*max(0.,depth-occluder),.00082,.017);
  vec2 offset=vec2(penumbra*.52,0.);
  for(int i=0;i<12;i++){
    sun+=texture(shadowMap,vec3(coords+offset,depth));
    offset=mat2(-.805,.737,-.737,-.805)*offset;
  }
  return sun/12.;
}
float lightPattern(vec3 p) {
  vec2 q=p.xz+p.y*vec2(1.17,-.37);
  float k=q.y+.37*q.x;
  float bars=smoothstep(.68,2.88,abs(mod(k+20.,37.)-18.5));
  bars*=smoothstep(1.1,3.8,abs(q.x-28.));
  vec2 wind=vec2(.26*sin(time*1.4),.18*cos(time*.9));
  float leaves=noise(q*.107+wind)+.42*noise(q*.296-wind);
  float dapple=smoothstep(.47,.94,leaves)*smoothstep(7.,46.,length(q));
  return .18+.82*bars*(1.-dapple*.92);
}
float smile(vec2 p) {
  float eyes=length(vec2(abs(p.x)-.879,p.y-.65)*vec2(1.,.8))-.164;
  float mouth=max(abs(length(p-vec2(0.,.39))-1.29)-.099,p.y+.07);
  mouth=min(mouth,length(vec2(abs(p.x)-1.2,p.y+.07))-.099);
  float width=max(.021,fwidth(p.y)*.65);
  return 1.-smoothstep(-width,width,min(eyes,mouth));
}
void main(){
  vec3 p=world;
  vec3 n=normalize(N);
  vec3 cam=eye;
  if(pass==2) cam.y=-cam.y;
  vec3 v=normalize(cam-p);
  if(dot(n,v)<0.)n=-n;
  vec3 refl=reflect(-v,n);
  vec3 light=normalize(vec3(-1.17,1.,.37));
  float facing=max(0.,dot(n,light));
  float fres=pow(max(0.,1.-dot(v,n)),4.);
  vec3 base=albedo;
  float gloss=.025;
  float ao=1.;
  vec2 micro=vec2(local.x+.23*local.y,local.z+.71*local.y);
  float speck=noise(micro*13.)-.5;
  float distanceToLens=dot(world-eye,forward);
  float blur=clamp(1.23*abs(focusDistance/max(1.,distanceToLens)-1.)-.093,0.,1.);
  float alpha=pass==2?1.:blur;
  float roughness=4.2;
  int m=surface;
  if(m==1) {
    float grain=noise(p.xz*vec2(.26,7.1)+noise(p.xz*vec2(.071,.37))*1.6);
    float broad=noise(p.xz*vec2(.023,1.72));
    base*=.98+.053*(grain-.5)+.046*(broad-.5);
    ao=1.-occlusion(p.xz)*.8;
    gloss=.068;
  } else if(m==2) {
    gloss=.41;
    roughness=4.65;
    base*=.98+.046*(noise(micro*vec2(.95,67.))-.5);
    if(local.z>1. && local.y>.3 && abs(n.y)<.8){
      ao*=.7+.3*smoothstep(.5,11.,local.z);
    }
    base*=1.+speck*.028;
    if(local.y<.5 && p.y<2.)ao*=.79;
  } else if(m==3||m==4) {
    vec3 glass=surroundings(refl,2.9);
    vec3 black=vec3(.019,.024,.038)+glass*(.13+fres*.31)+.019*(1.-uv.y);
    black+=vec3(.13,.129,.125)*smoothstep(.72,.975,glass.r)*(1.-uv.y);
    if(m==3) black*=.74;
    vec3 desktop=texture(wallpaper,uv).rgb;
    float wave=smoothstep(.0,.44,power-.49*length((uv-.5)*vec2(1.62,1.)));
    float flash=sin(PI*power);
    if(m==4)black=mix(black,desktop,wave)+vec3(.064,.12,.19)*flash;
    color=vec4(black,alpha);
    return;
  } else if(m==6) {
    float seam=abs(uv.y-(1.14-.058*local.z));
    float seamWidth=max(.045,fwidth(uv.y)*.55);
    base*=mix(.27,1.,smoothstep(.012,.012+seamWidth,seam));
    if(uv.y<1.-.058*local.z)base*=.74;
    gloss=.10;
    roughness=3.55;
  } else if(m==7) {
    float fiber=noise(vec2(local.x*.5+local.z*.31,local.y*39.));
    base*=.94+.10*(fiber-.5)+.038*speck;
    ao*=.97-.14*abs(2.*uv.y-1.);
  } else if(m==8||m==108||m>=116) {
    float foil=0.;
    float groove=1.;
    if(m==108){
      foil=texture(atlas,(vec2(2,1410)+uv*vec2(764,636))/2048.).r;
      groove-=.42*exp(-pow(abs(uv.y-.039)*96.,2.));
      groove+=.2*exp(-pow(abs(uv.y-.055)*135.,2.));
    }
    if(m>=116&&m<=118){
      vec2 offset=vec2(2.,1026.+128.*float(m-116));
      foil=texture(atlas,(offset+uv*vec2(764,124))/2048.).r;
    }
    float warp=noise(local.xz*vec2(6.,48.)+local.y*29.);
    float weft=noise(local.xz*vec2(51.,7.)+local.y*16.);
    base*=groove*(.94+.046*speck+.069*(warp+weft-.82));
    vec3 stamp=albedo.r>.65?vec3(.32,.266,.21):vec3(.99,.901,.79);
    if(m==108)stamp=mix(base,stamp,.51);
    base=mix(base,stamp*(1.+.2*fres),foil);
    gloss=mix(.025,.088,foil);
    roughness=3.;
  } else if(m==9) {
    vec2 grid=fract(local.xz*8.)-.5;
    base*=.55+.45*smoothstep(.15,.43,length(grid));
  } else if(m>=10&&m<108){
    float key=float(m-10);
    vec2 cell=vec2(mod(key,16.),floor(key/16.));
    base=texture(atlas,(cell+uv)/16.).rgb;
  } else if(m==109) {
    base*=.99+.33*speck;
    ao*=.75+.25*smoothstep(3.65,5.21,length(local.xz));
  } else if(m==110||m==111) {
    base*=1.025;
    gloss=.081;
    roughness=1.48;
    ao*=.69+.31*smoothstep(.5,2.67,local.y);
    if(m==110){
      float mark=smile(vec2((uv.x-.5)*26.68,uv.y-4.86));
      if(length(local.xz)>4.12)base=mix(base,vec3(.154,.091,.053),mark);
      if(local.y<8.9&&length(local.xz)<4.03)ao*=.63;
      base*=1.-.18*step(.987,hash(floor(uv*vec2(226,8))));
    }
  } else if(m==112) {
    base=texture(atlas,(vec2(1280,1024)+uv*768.)/2048.).rgb;
    ao*=1.-.5*smoothstep(.412,.5,length(uv-.5));
    gloss=.064;
    roughness=1.9;
  }
  if(m==114||m==115){
    float exposure=smoothstep(12.,44.,local.y+1.12*local.x+.18*length(local.xz));
    float openSky=.29+.71*exposure;
    if(m==114){
      vec3 stalk=albedo*(.46+.38*facing+.56*openSky)*vec3(1.05,.94,.62);
      color=vec4(stalk,alpha*.64);
      return;
    }
    vec2 sampleAt=(vec2(776.,1032.)+uv*248.)/2048.;
    vec4 blade=texture(atlas,sampleAt,-.92);
    if(blade.a<.4)discard;
    float backLight=max(0.,dot(-n,light));
    float direct=openSky*albedo.r;
    vec3 surfaceColor=blade.rgb*vec3(.99,.91,.85);
    vec3 leaf=surfaceColor*(.62+.14*n.y+.45*openSky+.6*facing*direct);
    leaf+=surfaceColor*vec3(1.51,1.08,.54)*backLight*direct;
    leaf+=vec3(.46,.395,.182)*pow(max(0.,dot(refl,light)),16.)*direct;
    leaf+=vec3(.178,.105,.032)*fres*direct;
    leaf+=vec3(.134,.066,.013)*direct*(.67+.33*n.y);
    leaf+=vec3(.047,.016,.006);
    leaf-=.42*max(vec3(0.),leaf-.76);
    color=vec4(leaf,alpha*.8);
    return;
  }
  if(m==113){
    base*=1.22+.023*sin(uv.x*398.9);
    ao*=.8+.2*smoothstep(.15,2.1,local.y);
    gloss=.078;
  }
  float visibility=lit(p,.0013+.002*(1.-facing));
  float sun=visibility*lightPattern(p);
  float skyLight=.258+.265*n.y+.118*max(0.,-n.x)+.045*max(0.,n.z);
  vec3 bounce=vec3(.23,.144,.102)*max(0.,-n.y)+vec3(.11,.062,.025)*exp(-max(0.,p.y)*.13);
  vec3 ambient=vec3(1.,.876,.81)*skyLight+bounce;
  vec3 irradiance=ambient+vec3(1.62,1.29,.89)*sun*facing;
  if(m==113){
    float window=max(0.,dot(n.xz,vec2(-.84,-.54)));
    irradiance+=vec3(.61,.43,.27)*window*window;
  }
  vec3 radiance=base*base*irradiance;
  vec3 env=surroundings(refl,roughness);
  if(refl.y<-.12)env=mix(env,vec3(.79,.681,.574),smoothstep(.12,.75,-refl.y));

  float edge=smoothstep(.72,.96,env.r);
  vec3 reflected=env*env*vec3(1.,.976,.92)*(1.+.72*edge);
  float coat=gloss+fres*(.22+.42*gloss);
  if(m==2) {
    // Broad reflections and a band of warm light across the anodised shell.
    float falloff=smoothstep(-.73,.63,refl.y+.012*local.z);
    reflected=mix(vec3(.124,.105,.093),reflected,falloff);
    reflected+=vec3(.22,.172,.12)*smoothstep(.64,.99,abs(n.x));
  }
  if(m==110||m==111||m==6){
    vec2 coord=refl.zy/max(.25,-refl.x);
    float pane=(1.-smoothstep(.43,.58,abs(coord.x)))*(1.-smoothstep(.32,.43,abs(coord.y-.33)));
    pane*=smoothstep(.014,.048,abs(coord.x)) * smoothstep(.024,.068,abs(coord.y-.29));
    reflected+=vec3(5.,4.64,3.8)*pane*(1.-smoothstep(-.86,-.4,refl.x));
    radiance+=vec3(.086,.048,.019)*pow(max(0.,dot(n,-light)),3.);
  }
  radiance=mix(radiance,reflected,coat);
  if(m==1&&n.y>.95){
    vec2 tc=gl_FragCoord.xy/resolution;
    vec4 mirror=textureLod(reflection,tc,1.82);
    vec3 mirrored=mirror.rgb/max(.001,mirror.a);
    radiance=mix(radiance,mirrored*mirrored,mirror.a*(.22+.27*fres));
  }
  float exponent=m==2?29.:(m==110||m==111||m==6||m==112?168.:68.);
  float specularity=pow(max(0.,dot(refl,light)),exponent);
  radiance+=vec3(1.,.897,.676)*specularity*sun*gloss*(m==2?1.8:5.7);
  radiance*=ao*ao;
  vec3 rgb=sqrt(max(radiance,vec3(0.)));
  vec3 soft=vec3(.79)+.21*(1.-exp(-max(vec3(0.),rgb-.79)/.21));
  rgb=mix(rgb,soft,step(.79,rgb));
  color=vec4(rgb+speck*.008,alpha);
}`
  const lensFragment = `#version 300 es
precision highp float;
in vec2 screen;
uniform sampler2D camera;
uniform float time;
out vec4 color;

void main(){
  vec2 uv=screen*.5+.5;
  vec4 center=texture(camera,uv);
  vec3 rgb=center.rgb;
  if(center.a>.065){
    vec2 spread=vec2(4.3*center.a)/vec2(textureSize(camera,0));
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
  float fade=1.-smoothstep(8.7,10.48,time);
  float vignette=dot(screen,screen);
  rgb*=1.-.058*fade*vignette*vignette;
  color=vec4(rgb,1.);
}`
  return { backdropVertex, backdropFragment, vertex, depth, fragment, lensFragment }
})()
