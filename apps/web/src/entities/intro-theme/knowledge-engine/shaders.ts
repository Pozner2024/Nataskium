import { metal } from './mesh'
import { PART_COUNT, parts } from './motion'

export const SCREEN = `
out vec2 uv;
void main(){
  uv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(uv * 2.0 - 1.0, 0.0, 1.0);
}`

const constants = `
const float PI = 3.14159265;
const float TAU = 2.0 * PI;
mat2 turn(float a) { return mat2(cos(a), sin(a), -sin(a), cos(a)); }
`

// Эту карту студии считаем один раз. В ней отражаются софтбоксы и промежутки между ними.
export const STUDIO = `
${constants}
in vec2 uv;
out vec4 color;
float box(vec3 d, vec3 axis, vec2 extent, float tilt, float feather) {
  vec3 n = normalize(axis);
  vec3 tangent = normalize(cross(vec3(0,1,0), n));
  vec2 p = vec2(dot(d,tangent), dot(d,cross(n,tangent)));
  p = abs(turn(tilt) * p / max(0.001, dot(d,n))) - extent;
  return 1.0 - smoothstep(-feather, feather, max(p.x,p.y));
}
void main() {
  vec2 a = (uv - 0.5) * vec2(TAU, PI);
  vec3 d = vec3(sin(a.x)*cos(a.y), sin(a.y), cos(a.x)*cos(a.y));
  vec3 c = vec3(0.026,0.033,0.048) * (1.4 + d.y);
  c += vec3(0.30,0.38,0.46) * smoothstep(0.52,1.0,d.y);
  c += vec3(2.4,2.52,2.69) * box(d,vec3(-0.49,0.63,0.91),vec2(0.85,0.27),-0.61,0.11);
  c += vec3(4.0,4.2,4.7) * box(d,vec3(-0.96,0.14,0.04),vec2(0.17,0.82),0.29,0.06);
  c += vec3(3.2,2.07,1.13) * box(d,vec3(0.99,-0.23,0.12),vec2(0.16,1.2),-0.83,0.08);
  c += vec3(2.9,3.8,4.3) * box(d,vec3(0.21,0.74,-0.66),vec2(1.33,0.32),-0.2,0.09);
  c += vec3(0.74,0.63,0.47) * box(d,vec3(0.49,-0.28,1.0),vec2(0.24,0.62),0.62,0.14);
  c += vec3(1.6,1.4,1.19) * box(d,vec3(-0.51,-0.91,0.23),vec2(0.62,0.056),0.35,0.025);
  c += vec3(0.52,0.62,0.75) * box(d,vec3(0.6,-0.33,-0.8),vec2(0.86,0.49),-0.62,0.3);
  c += vec3(3.6,2.8,1.9) * box(d,vec3(-0.82,-0.14,-0.64),vec2(0.048,1.14),0.23,0.036);
  c += vec3(1.86,2.4,2.68) * box(d,vec3(-0.14,0.13,0.99),vec2(0.072,0.76),0.84,0.056);
  c += vec3(0.41,0.67,0.87) * box(d,vec3(0.2,0.95,0.01),vec2(0.5,0.22),-0.32,0.04);
  c *= 0.08 + 0.92 * smoothstep(0.015,0.072,abs(d.y + 0.38*d.x - 0.43));
  c *= 0.15 + 0.85 * smoothstep(0.008,0.035,abs(0.84*d.y - 0.69*d.x + 0.34));
  color = vec4(sqrt(c * 0.125),1);
}`

const view = `
uniform vec3 eye;
uniform mat3 basis;
uniform vec4 lens;
uniform sampler2D studio;
vec3 reflection(vec3 d, float lod) {
  vec2 p = vec2(atan(d.x,d.z) / TAU, asin(clamp(d.y,-1.0,1.0)) / PI) + 0.5;
  vec3 light = textureLod(studio, p, lod).rgb;
  return 8.0 * light * light;
}
`

export const VERTEX = `
${constants}
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec2 uv;
layout(location=3) in vec2 kind;
uniform vec4 pose[${PART_COUNT}];
uniform float instanceStep;
uniform float wind;
uniform vec3 windowOfLight;
uniform vec3 eye;
uniform mat3 basis;
uniform vec4 lens;
out vec3 world;
out vec3 surface;
out vec2 grain;
out vec3 sun;
flat out int material;
void main(){
  int part = int(kind.y);
  vec4 p = pose[part];
  mat2 rotation = mat2(p.z,p.w,-p.w,p.z);
  if (instanceStep > 0.0) rotation *= turn(float(gl_InstanceID) * instanceStep);
  vec2 xy = position.xy;
  if (part == ${parts.spring}) {
    rotation *= turn(wind * (1.0 - uv.x));
    xy *= 1.0 + 0.048 * wind * sin(PI * uv.x);
  }
  world = vec3(rotation * xy + p.xy,position.z);
  surface = vec3(rotation * normal.xy,normal.z);
  grain = uv;
  material = int(kind.x);
  sun = vec3((world.xy + vec2(0.58,-0.44) * world.z - windowOfLight.xy) / windowOfLight.z, -world.z * 0.14);
#ifdef SHADOW
  gl_Position = vec4(sun,1.0);
#else
  vec3 v = (world - eye) * basis;
  gl_Position = vec4(v.xy / lens.xy, 1.0007 * v.z - 0.07, v.z);
#endif
}`

export const SHADOW = 'void main() {}'

export const SURFACE = `
${constants}
${view}
precision highp sampler2DShadow;
uniform sampler2DShadow shadowMap;
uniform sampler2D brushing;
uniform float opening;
uniform float shadowStep;
in vec3 world;
in vec3 surface;
in vec2 grain;
in vec3 sun;
flat in int material;
out vec4 color;

const vec3 LIGHT = vec3(-0.469,0.356,0.808);

float visibility(float nl) {
  vec3 p = sun * 0.5 + 0.5;
  p.z -= 0.0007 + 0.0031 * (1.0 - nl);
  vec2 s = vec2(shadowStep, -shadowStep);
  float shadow = texture(shadowMap,p);
#ifndef LIGHTWEIGHT
  shadow += texture(shadowMap,vec3(p.xy+s.xy,p.z)) + texture(shadowMap,vec3(p.xy+s.xx,p.z))
          + texture(shadowMap,vec3(p.xy-s.xy,p.z)) + texture(shadowMap,vec3(p.xy-s.xx,p.z));
  shadow *= 0.2;
#endif
  return shadow;
}

vec3 film(vec3 x) {
  return pow(clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14),0.0,1.0),vec3(0.46));
}

// Обработанные лепестки перекрывают друг друга по дуге. В центре сквозное отверстие.
vec4 iris(vec2 p, vec3 v) {
  const float leaves = 13.0;
  float r = length(p);
  float a = atan(p.y,p.x) + 0.47 * opening;
  float sector = TAU / leaves;
  float arc = mod(a,sector) - sector * 0.5;
  float d = r * cos(arc) - opening;
  if (d < 0.0) return vec4(0);
  float curve = 0.69 * acos(clamp(opening / max(0.0001,r),0.0,1.0)) + 0.58 * r;
  float k = (a - curve) / sector;
  float u = fract(k);
  float edge = min(u,1.0-u) * sector * r;
  vec2 grainUV = turn(-floor(k)*sector) * p;
  float fine = texture(brushing,grainUV * vec2(0.53,2.35)).r - 0.5;
  float glint = pow(max(0.0,cos(a - 2.27 - u * 0.48 - v.x)),4.0);
  float low = 0.5 + 0.5 * sin(a * 2.0 - 0.6 - u * 0.69);
  vec3 steel = mix(vec3(0.25,0.26,0.29), vec3(0.87,0.79,0.68), 0.25 + 0.68*low);
  steel += 0.28 * glint + 0.105 * (u - 0.5) + 0.12 * fine;
  steel *= 0.48 + 0.52 * smoothstep(0.0,0.049,u * sector * r);
  steel *= 0.44 + 0.56 * smoothstep(0.0,0.004,edge);
  steel += 0.22 * (1.0 - smoothstep(0.0,0.003,(1.0-u) * sector * r));
  steel *= (0.63 + 0.37 * smoothstep(0.0,0.026,d)) * (1.0 - 0.5 * smoothstep(1.13,1.48,r));
  return vec4(steel,0.5);
}

void main(){
  vec3 v = normalize(eye - world);
  if (material == ${metal.blade}) {
    color = iris(grain,v);
    return;
  }
  vec3 n = normalize(surface);
  vec3 f0 = vec3(0.58,0.67,0.78);
  float rough = 0.39;
  float ao = 1.0;
  vec2 brush = grain;
  if (material == ${metal.silver} || material == ${metal.screw}) {
    f0 = vec3(0.84,0.88,0.94);
    rough = 0.16;
  } else if (material == ${metal.gold} || material == ${metal.brass}) {
    f0 = vec3(1.0,0.581,0.198);
    rough = 0.28;
    if (material == ${metal.brass}) {
      f0 = vec3(0.69,0.39,0.139);
      rough = 0.42;
    }
  } else if (material == ${metal.graphite} || material == ${metal.dial}) {
    f0 = vec3(0.084,0.101,0.128);
    rough = 0.34;
  } else if (material == ${metal.enamel}) {
    f0 = vec3(0.91,0.88,0.78);
    rough = 0.64;
  } else if (material == ${metal.leather}) {
    f0 = vec3(0.021,0.023,0.028);
    rough = 0.86;
    ao = 1.0 - smoothstep(12.0,21.0,abs(world.y));
  } else if (material == ${metal.pearl}) {
    vec2 grid = world.xy * 1.26;
    grid.x += floor(grid.y) * 0.5;
    brush = fract(grid) - 0.5;
    f0 = vec3(0.184,0.213,0.24);
    rough = 0.52;
    ao = 0.63;
  } else if (material == ${metal.spring}) {
    f0 = vec3(0.3,0.36,0.43);
    rough = 0.25;
  }
  if (material == ${metal.screw} && n.z > 0.98) {
    vec2 slot = turn(world.x * 0.7 - world.y * 0.17) * grain;
    float cut = abs(slot.y);
    ao *= 0.12 + 0.88 * smoothstep(0.014,0.022,cut);
    n.xy += vec2(0.6,0.4) * sign(slot.y) * (1.0 - smoothstep(0.0,0.008,abs(cut-0.021)));
  }

  vec2 radial = brush / max(length(brush),0.001);
  bool circular = material == ${metal.pearl} || material == ${metal.screw} || material == ${metal.dial};
  vec2 uv = circular ? vec2(brush.x * 0.12,length(brush)) : brush;
  vec2 scratches = texture(brushing, uv * vec2(0.31,0.91)).rg - 0.5;
  vec2 direction = circular ? radial : vec2(-0.23,0.97);
  n.xy += (0.19*scratches.x * direction + 0.094*scratches.y) * (0.48 + rough) * abs(n.z);
  n = normalize(n);
  float nl = max(dot(n,LIGHT),0.0);
  float nv = max(dot(n,v),0.0);
  float lit = shadowStep > 0.0 ? visibility(nl) : 0.72;
  vec3 reflected = reflect(-v,n);
  float lod = 1.05 + rough * 7.0;
  vec3 studioLight = reflection(reflected,lod);
  vec3 rim = mix(f0,vec3(1),pow(1.0 - nv,5.0));
  float bevel = 1.0 - smoothstep(0.78,1.0,abs(n.z));
  float occlusion = 0.49 + 0.51 * smoothstep(-1.45,0.4,world.z);
  // Чередование светлых рёбер и тёмных прорезей в отражении соседних деталей.
  float striation = sin(13.0 * reflected.z + 4.7 * reflected.x + dot(world.xy,vec2(1.02,0.4)));
  float returnLight = 0.56 + 0.44*smoothstep(-0.6,0.78,striation);
  studioLight *= mix(returnLight,1.0,rough) * (0.32 + 0.68*lit);
  studioLight += vec3(0.74,0.44,0.22) * (1.0 - smoothstep(0.0,0.05,abs(reflected.z + 0.18))) * bevel;
  vec3 light = f0 * (0.025 + (0.086 + rough * 0.21) * lit * nl);
  light += studioLight * rim * (0.61 + 0.42*lit + 0.23*bevel) * (1.0 - 0.7 * rough);
  light += f0 * vec3(1.0,0.71,0.4) * 0.17 * max(0.0,dot(n,vec3(0.78,-0.57,0.27)));
  light *= (0.61 + 0.39*lit) * occlusion * ao * (1.0 + 0.22*scratches.x);
  light *= 0.63 + 0.37 * smoothstep(-0.4,0.52,sin(dot(world,vec3(0.67,-0.33,1.23))));
  if (material == ${metal.ruby}) {
    float core = pow(1.0 - nv,1.7);
    float caustic = pow(max(0.0,dot(n,normalize(vec3(0.54,-0.56,0.61)))),5.0);
    light = vec3(0.39,0.009,0.064) * (0.16 + core + caustic);
    light += reflection(reflected,1.7) * (0.13 + 0.27*core);
  }
  float depth = dot(world-eye,basis[2]);
  float distanceToFocus = clamp(1.0 - lens.z / depth,-1.0,1.0);
  color = vec4(film(light),0.5 + 0.38 * distanceToFocus);
}`

export const LENS = `
${constants}
${view}
uniform sampler2D image;
uniform highp sampler2D depths;
uniform vec2 size;
uniform float glass;
uniform float glassZ;
uniform float blur;
in vec2 uv;
out vec4 color;

// Равномерный диск боке по пирамиде кадра. У резкой кромки берём только соседние пиксели.
vec3 focus(vec4 center) {
  if (center.a > 0.95) return center.rgb;
  float coc = min(1.0,4.35 * abs(center.a - 0.5) * lens.w);
  float radius = min(size.x,size.y) * 0.021 * coc * blur;
  float level = max(0.0,log2(max(1.0,radius)) - 1.48);
  vec2 stepSize = max(radius,0.54) / size;
  vec3 sum = center.rgb;
  if (radius > 1.0) sum = textureLod(image,uv,level).rgb;
  float total = 1.0;
  vec2 direction = vec2(0,1);
#ifdef LIGHTWEIGHT
  const int samples = 7;
#else
  const int samples = 12;
#endif
  int count = radius < 0.68 ? 4 : samples;
  for (int i = 0; i < count; i++) {
    direction = mat2(-0.73737,0.67549,-0.67549,-0.73737) * direction;
    vec2 delta = stepSize * direction * sqrt((float(i) + 0.5) / float(count));
    vec4 c = textureLod(image,uv + delta,level);
    float weight = smoothstep(0.045,0.11,c.a) * (1.0 + dot(c.rgb,c.rgb) * min(1.0,radius));
    sum += c.rgb * weight;
    total += weight;
  }
  return sum / total;
}

float contact(float depth) {
  if (blur < 0.5 || depth > 0.86) return 1.0;
  float z = textureLod(depths,uv,0.0).r;
  float r = clamp(0.225 / lens.z,0.004,0.075);
  vec2 s = min(size.x,size.y) * r / size;
  float occ = 0.0;
  vec2 direction = vec2(0.0,1.0);
#ifdef LIGHTWEIGHT
  const int taps = 5;
#else
  const int taps = 9;
#endif
  for (int i = 0; i < taps; i++) {
    direction = mat2(-0.73737,0.67549,-0.67549,-0.73737) * direction;
    vec2 offset = s * direction * ((float(i)+1.0) / float(taps));
    float dz = (z - textureLod(depths,uv + offset,0.0).r) * lens.z / 0.035;
    occ += smoothstep(0.25*r,1.6*r,dz) * (1.0-smoothstep(3.0*r,17.0*r,dz));
  }
  return 1.0 - 0.67 * occ / float(taps);
}

// Проекция корпуса и ремешка из watch.ts на плоскость под задней крышкой.
float watchShadow(vec3 ray) {
  const float backZ = -2.1;
  vec2 hit = eye.xy + (backZ-eye.z) * ray.xy / min(ray.z,-0.01);
  vec2 q = abs((hit-vec2(1.15,-0.87)) / vec2(11.77,12.65));
  float body = smoothstep(0.7,2.25,dot(q*q,q));
  float strap = smoothstep(4.55,7.2,abs(hit.x-0.55));
  return 0.76 * (1.0-min(body,strap));
}

void main(){
  vec4 pixel = textureLod(image,uv,0.0);
  if (pixel.a < 0.06) {
    color = vec4(0);
    return;
  }
  vec2 p = uv * 2.0 - 1.0;
  vec3 c = focus(pixel) * contact(pixel.a);
  if (glass > 0.0) {
    vec3 ray = normalize(basis * vec3(p * lens.xy,1.0));
    if (pixel.a > 0.95) {
      color = mix(vec4(c,1.0), vec4(0,0,0,watchShadow(ray)), glass);
      return;
    }
    vec2 hit = eye.xy + (glassZ - eye.z) * ray.xy / ray.z;
    vec2 g = abs(hit / vec2(10.32,11.1));
    float edge = dot(g * g,g);
    vec3 n = normalize(vec3(0.0085 * hit,1));
    vec3 reflected = reflection(reflect(ray,n),2.6);
    float stripe = 1.0 - smoothstep(0.0,0.11,abs(hit.x * 0.049 + hit.y * 0.078 - 0.52 + 0.62*ray.x));
    float intensity = (0.027 + 0.025 * edge + 0.04 * stripe);
    vec3 coated = c * vec3(0.934,0.967,0.987) + reflected * intensity + vec3(0.02,0.034,0.05) * stripe;
    c = mix(c,coated,glass * (1.0-smoothstep(0.97,1.0,edge)));
  }
  float vignette = 1.0 - 0.29 * smoothstep(0.33,1.82,dot(p,p));
  c = clamp(1.052 * c - 0.027,0.0,1.0);
  color = vec4(c*vignette,1.0);
}`
