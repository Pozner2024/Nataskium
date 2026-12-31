const COMMON = `#version 300 es
precision highp float;
precision highp int;
uniform int layer;
uniform float time;
uniform vec2 resolution;
uniform vec3 camera;
uniform vec3 angles;

float fade(float a, float b) { return smoothstep(a,b,time); }
float hash(vec2 p) {
  vec3 q = fract(p.xyx * vec3(0.1031,0.1030,0.0973));
  q += dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
mat2 rotate(float a) { return mat2(cos(a),sin(a),-sin(a),cos(a)); }
`

export const VERTEX = COMMON + `
layout(location=0) in vec4 base;
layout(location=1) in vec4 tower;
out vec2 uv;
out vec2 dimensions;
out vec3 detail;
out float depth;

const vec2 VERTICES[6] = vec2[6](
  vec2(0,0),vec2(1,0),vec2(1,1),
  vec2(0,0),vec2(1,1),vec2(0,1)
);

void main() {
  vec2 corner = VERTICES[gl_VertexID%6];
  uv = corner;
  dimensions = vec2(1.);
  detail = vec3(0.);
  depth = 1.;
  gl_Position = vec4(corner*2.-1.,0.,1.);
  if (layer != 1) return;
  int face = gl_VertexID/6;
  bool roof = face==4;
  bool side = face==1 || face==3;
  float signX = sign(camera.x-base.x);
  float nearSide = sign(camera.z-base.y-base.w*.5);
  if ((side && ((face==1)!=(signX>0.))) ||
      (!side && !roof && ((face==2)!=(nearSide>0.))) ||
      (roof && camera.y<tower.y) || base.y+base.w<camera.z-2.) {
    gl_Position=vec4(3.,3.,3.,1.);
    return;
  }
  float id=tower.z;
  float distanceToPulse = length(vec2(base.x,base.y-91.));
  float wave = 5.03 + min(1.0,distanceToPulse*.008);
  float fold = fade(wave+.08,wave+.98);
  float aspect = resolution.x/resolution.y;

  float pulse = exp(-pow(abs(time-wave)*5.5,2.));
  vec3 center = vec3(base.x, mix(tower.x,tower.y,.5), base.y+base.w*.5);
  vec2 size = vec2(side ? base.w : base.z, roof ? base.w : tower.y-tower.x);
  vec2 edge = (corner-.5)*size;
  vec3 local = vec3(edge.x,edge.y,nearSide*base.w*.5);
  if (side) local=vec3(signX*base.z*.5,edge.y,edge.x);
  if (roof) local=vec3(edge.x,(tower.y-tower.x)*.5,edge.y);
  vec3 pos = center+local-camera;
  pos.xz = rotate(angles.x)*pos.xz;
  pos.yz = rotate(angles.y)*pos.yz;
  pos.xy = rotate(angles.z)*pos.xy;
  float focal = mix(.62,.85,smoothstep(.56,1.5,aspect));
  vec2 projection = vec2(focal/aspect,focal);
  vec2 screen = pos.xy*projection;
  float flatten = fade(5.46+id*.25,6.60+id*.18);
  float target = hash(vec2(id,float(face)));
  float rail = floor(target*4.);
  float slot = hash(vec2(id+1.,float(face)))*2.-1.;
  bool vertical = rail<2.;
  // The fragments move toward the perimeter; the actual measured DOM card takes over.
  vec2 halfFrame = vec2(mix(.43,.29,smoothstep(.72,1.64,aspect)),.25);
  vec2 targetPoint = vertical ? vec2((rail*2.-1.)*halfFrame.x,slot*halfFrame.y)
                              : vec2(slot*halfFrame.x,(rail*2.-5.)*halfFrame.y);
  vec2 tangent = vertical ? vec2(0.,.085) : vec2(.12,0.);
  vec2 line = targetPoint + tangent*(corner.x-.5) + tangent.yx*.032*(corner.y-.5);
  float turn = fold*sign(base.x)*.36;
  screen = mix(screen, rotate(turn)*screen*vec2(1.-fold*.53,1.-fold*.64),fold);
  screen = mix(screen,line*pos.z,flatten);
  depth=pos.z;
  dimensions=size;
  detail=vec3(id,roof?2.:(side?1.:0.),pulse);
  gl_Position=vec4(screen*2.,pos.z*1.001-.22,pos.z);
}`

export const FRAGMENT = COMMON + `
precision highp sampler2D;
uniform sampler2D atlas;
in vec2 uv;
in vec2 dimensions;
in vec3 detail;
in float depth;
out vec4 color;

const vec3 mint=vec3(.39,.99,.73);
const vec3 emerald=vec3(.025,.73,.407);
const vec3 fog=vec3(.036,.235,.176);
const vec3 night=vec3(.004,.016,.023);

float glyph(vec2 cell,vec2 coord) {
  return textureLod(atlas,(cell+clamp(coord,.005,.995))/16.,0.).a;
}

// Один адрес в атласе на символ. Уходящие вдаль цепочки сливаются в линии.
vec3 code(vec2 grid, float seed, float lod) {
  vec2 p = floor(grid);
  vec2 local = fract(grid);
  float band = hash(vec2(p.x,seed));
  float speed = 3.8+band*14.;
  float phase = time*speed+band*129.;
  float span = 12.+band*32.;
  float tail = mod(phase-p.y,span);
  float stream = exp(-tail*.135);
  float lead = 1.-smoothstep(.0,2.1,tail);
  float h = hash(p+vec2(seed,floor((phase+band*5.)*.09)));
  float set = floor(hash(vec2(p.x+seed,3.))*3.99);
  vec2 index = vec2(floor(16.*h),set);
  vec2 segment = vec2(floor(grid.x/16.),p.y);
  float line = hash(segment+seed);
  if (line>.942) {
    index=vec2(mod(p.x,16.),4.+floor(hash(segment+seed+.45)*12.));
    stream=max(stream,.52);
    lead=0.;
  }
  float ink = glyph(index,local);
  float center = exp(-abs(local.x-.5)*4.);
  float visibility = mix(ink,.22*center,lod);
  vec3 light = mix(emerald,mint,h*h);
  float signal = .024+.21*h*h+.95*stream;
  return light*(signal*visibility+.095*stream*center)
    + vec3(.67,1.,.85)*lead*(.79*visibility+.11*center);
}

vec3 horizon(vec2 p) {
  float horizonY = -.145+.145*fade(1.,3.5)+.37*fade(3.35,5.62);
  vec2 center=p-vec2(-.08,horizonY);
  float mist = exp(-abs(center.y)*5.-abs(center.x)*1.26);
  float column = hash(vec2(floor((center.x+.01*time)*180.),.58));
  float skyline = smoothstep(-.003,.003,column*column*.12-center.y)*smoothstep(-.18,.01,center.y);
  mist*=1.-skyline*.31;
  float ray = exp(-abs(center.y)*36.-abs(center.x)*2.1);
  return night+fog*(mist*1.42+ray*.83+.13*exp(-abs(p.x)*4.))*fade(.3,1.85)*(1.-fade(5.45,6.88));
}

vec4 facade(vec2 p) {
  float id=detail.x;
  bool roof=detail.y>1.5;
  float dist=depth;
  float fold=fade(5.2,6.68);
  float opening=fade(.23+id*.53,1.51+id*.64);
  float opacity=opening*smoothstep(.7,3.,depth)*(1.-smoothstep(108.,186.,depth));
  if (opacity<.005) discard;
  vec2 metres=uv*dimensions;
  vec2 footprint=max(fwidth(metres),vec2(.0001));
  vec2 border=min(uv,1.-uv)*dimensions/footprint;
  float edge=min(border.x,border.y);
  float fine=1.-smoothstep(.04,1.26,edge);
  float aura=exp(-edge*.31);
  float side=detail.y==1.?.78:1.;
  float signal=.57+.48*id;
  float tint=hash(vec2(id,.6));
  float light=detail.z;
  float haze=exp(-dist*.019);
  vec3 ink=vec3(0.);
  if (!roof) {
    float pitch = mix(.21,.46,tint);
    vec2 grid = vec2(uv.x,1.-uv.y)*floor(dimensions/vec2(pitch*.76,pitch));
    float lod=smoothstep(.08,.38,footprint.y/pitch);
    ink=code(grid,id*719.,lod);
    float lane=hash(vec2(floor(grid.x),id));
    ink*=.36+.64*lane;
    float spine=exp(-abs(fract(grid.x)-.5)*22.)*step(.91,lane);
    ink+=emerald*spine*.38;
    float progress=fract(time*.25+id);
    ink+=mint*.15*exp(-abs(uv.y-progress)*200.);
  } else {
    vec2 grid=metres*4.;
    vec2 dots=abs(fract(grid)-.5);
    ink=emerald*(.078+.5*exp(-length(dots)*14.)+.11*exp(-min(dots.x,dots.y)*40.));
  }
  float dissolve=fade(6.08,6.58);
  float tail=min(1.,haze*1.5+fold);
  vec3 planar=vec3(.007,.039,.037)+fog*.21*pow(uv.y,3.);
  vec3 rails=mint*(fine*.65+aura*.19)*(.29+.78*tint+light);
  vec3 strength=(ink*side*signal*(1.+light*1.4)+rails)*tail;
  vec3 base=mix(horizon(p)*.68,planar,tail*.95);
  vec3 c=base+strength+fog*(light*.30+.25*(1.-tail));
  float alpha=mix(.89,.46,fold)*opacity*(1.-dissolve);
  return vec4(c,alpha);
}

vec4 foreground(vec2 p) {
  vec3 c=vec3(0.);
  float veil=fade(1.05,2.38)*(1.-fade(5.16,6.03));
  vec2 focus=p-vec2(-.15*sin(angles.x*7.),-.1+.33*fade(2.6,5.03));
  c+=vec3(.11,.33,.23)*veil*exp(-length(focus*vec2(1.,1.16))*4.3);
  if(veil>0.) for(int i=1;i<=3;i++) {
    float z=1.+float(i)*.56;
    vec2 grid=(p*vec2(21.,13.)+float(i)*83.)*z + vec2(camera.x*.6, time*.64+camera.y*.13);
    vec2 id=floor(grid);
    float h=hash(id);
    vec2 center=fract(grid)-vec2(.13+.74*hash(-id),.15+.7*hash(id.yx));
    float dotLight=exp(-dot(center,center)*1410.);
    c+=mint*veil*dotLight*.57*step(.91,h);
  }
  float v=1.-smoothstep(.22,1.24,length(p));
  float shadow=(1.-v)*.6;
  if (time<2.75) {
    // Three independently moving depth planes, using the existing three atlas reads.
    for(int i=0;i<3;i++) {
      float plane=float(i);
      float distance=1.+plane*1.29;
      float approach=1.+fade(.24,2.75)*(.20+plane*.46);
      float pitch=.108/distance/approach;
      vec2 parallax=vec2(sin(time*.64+plane)*.025/distance,-time*.018/distance);
      vec2 grid=vec2(p.x+parallax.x,-p.y+parallax.y)/vec2(pitch*.67,pitch)+plane*193.+100.;
      float lane=hash(vec2(floor(grid.x),plane));
      float start=fade(lane*.35,.46+lane*.43);
      float finish=1.-fade(.92+plane*.23,2.16+plane*.28);
      float sparse=smoothstep(.31-plane*.10,.53-plane*.10,lane);
      float farInk=.68-.195*plane;
      c+=code(grid,71.+plane,plane*.12)*start*finish*farInk*sparse;
    }
  }
  float lum=max(max(c.x,c.y),c.z);
  float alpha=min(1.,shadow+lum);
  return vec4(c/max(.001,alpha),alpha);
}

void main() {
  vec2 p=(gl_FragCoord.xy-resolution*.5)/resolution.y;
  if (layer==0) color=vec4(horizon(p),1.);
  else if (layer==1) color=facade(p);
  else color=foreground(p);
}`
