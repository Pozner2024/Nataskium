// Движение и сборка кадра повторяют Fall.py, PyramidRain.py и Finale.py: числа взяты оттуда
import { POSITION_RANGE, SPREAD_RANGE, TIME_RANGE } from './route'
import { DRIVE, SMOKE, WAVE_FROM } from './score'
import { TONE_GLSL } from './tone'

const float = (value: number) => (Number.isInteger(value) ? `${value}.0` : String(value))

const PROJECT = `
uniform vec3 eye, right, up, back;
uniform vec4 lens; // половина ширины, половина высоты, сдвиг по высоте, сдвиг по ширине
vec4 project(vec3 p) {
  vec3 d = p - eye;
  vec3 q = vec3(dot(d, right), dot(d, up), -dot(d, back));
  float near = 0.02, far = 340.0;
  return vec4((q.x - lens.w * q.z) / lens.x, (q.y - lens.z * q.z) / lens.y, q.z * (far + near) / (far - near) - 2.0 * far * near / (far - near), q.z);
}`

// Солнце слева, как в light.ts, но чуть дальше от камеры: иначе вся тень постройки пряталась бы за гребнем дюны.
// Карта тени — вид от солнца на место постройки
const SUN_VIEW = `
const vec3 SUN = vec3(-0.9441, 0.2970, 0.1424), SUN_RIGHT = vec3(-0.3001, -0.9539, 0.0), SUN_UP = vec3(0.1358, -0.0427, 0.9898);
const vec3 SHADE_CENTER = vec3(0.5, 3.5, 5.0);
const vec2 SHADE_REACH = vec2(10.0, 7.5), WHIRL = vec2(0.5, 3.5);
vec2 underSun(vec3 p) { return vec2(dot(p - SHADE_CENTER, SUN_RIGHT), dot(p - SHADE_CENTER, SUN_UP)) / SHADE_REACH; }`

const grainVertex = (place: string) => `#version 300 es
precision highp float;
layout(location=0) in vec4 aFrom;
layout(location=1) in vec4 aTo;
layout(location=2) in vec4 aColor;
layout(location=3) in vec4 aTarget;
layout(location=4) in vec4 aSpread;
uniform float frame, start, rise, top, radius, gain, drive;
uniform highp sampler2D dunes;
${PROJECT}
${SUN_VIEW}
out vec3 vColor;
out vec2 vWeight;
float ease(float k) { k = clamp(k, 0.0, 1.0); return k * k * (3.0 - 2.0 * k); }

// Колёса паровоза из shapes.ts: место по x, высота оси, радиус
const vec3 WHEELS[6] = vec3[6](vec3(-7.8, 1.71, 0.79), vec3(-6.02, 1.71, 0.79), vec3(-3.58, 2.43, 1.51), vec3(-0.34, 2.43, 1.51), vec3(2.9, 2.43, 1.51), vec3(5.87, 1.92, 1.0));
// Снята только видимая камере сторона колеса, полный оборот открыл бы дыры. Спиц шестнадцать: поворот на один шаг
// и возврат выглядят как непрерывное вращение
const float SPOKE = 0.3927;
vec3 roll(vec3 t) {
  // Рельсы остаются на месте
  if (drive <= 0.0 || t.z < 0.935) return t;
  float aside = t.y < 3.0 ? t.y - 1.35 : t.y - 4.65, turned = drive / 1.51;
  bool isRod = aside < -0.19 && aside > -0.45 && t.z > 1.9 && t.z < 3.1 && t.x < 3.3;
  for (int i = 0; i < 6; i++) {
    vec2 arm = t.xz - WHEELS[i].xy;
    float far = length(arm);
    if (abs(aside) > 0.3 || far > WHEELS[i].z + 0.04 || (isRod && far > 0.34)) continue;
    float a = SPOKE * (fract(drive / WHEELS[i].z / SPOKE + 0.5) - 0.5);
    t.xz = WHEELS[i].xy + vec2(arm.x * cos(a) - arm.y * sin(a), arm.x * sin(a) + arm.y * cos(a));
    isRod = false;
    break;
  }
  if (isRod) t.xz += 0.07 * vec2(-sin(turned), cos(turned) - 1.0);
  t.x -= drive;
  return t;
}

void main() {
  vec3 s = aFrom.xyz * ${float(POSITION_RANGE)};
  // built — место до отъезда: по нему волна делит песок надвое, иначе песчинки перескакивали бы на ходу
  vec3 built = aTo.xyz * ${float(POSITION_RANGE)}, t = roll(built);
  vec4 r = aSpread * ${float(SPREAD_RANGE)};
  vec3 p = s, color = aColor.rgb;
  float release, opacity;

  if (rise > 0.0) {
    float arrive = clamp(10.0 + 2.0 * s.z + 1.9 * r.x + 0.25 * s.x, 7.0, 33.0);
    float phase = ease((rise + 6.0) / 16.0);
    float u = (rise - arrive + 14.0) / 14.0;
    float k = clamp(u, 0.0, 1.0);
    float spread = ease((k - 0.22) / 0.78);
    release = 1.0 - ease((k - 0.65) / 0.35);
    float column = 1.1 * (1.0 - phase) + 0.39;
    p.x = s.x * spread + (1.0 - spread) * (0.2 + column * r.y + 0.28 * sin(rise * 0.4 + r.z));
    p.y = s.y * spread + (1.0 - spread) * (1.3 + r.z * 1.3);
    p.z = s.z + (top - s.z) * pow(1.0 - k, 1.65) + release * (0.52 * r.w + 0.28 * sin(s.x * 0.61 + rise * 0.42)) + release * 1.1 * sin(3.14159 * k);
    opacity = 1.0 - 0.82 * release;
    float tint = (aTarget.a - 0.5) * 3.4;
    color += (vec3(0.87, 0.55, 0.26) + vec3(0.09, 0.13, 0.1) * tint - color) * release * 0.9;
  } else {
    float birth = start + aFrom.w * ${float(TIME_RANGE)}, end = start + aTo.w * ${float(TIME_RANGE)};
    float elapsed = frame - start, mass = aColor.a;
    release = ease((frame - birth) / 4.3) * ease((end - frame) / 4.6);
    float land = start + min(33.0, birth - start + 6.0 + 1.8 * s.z + 1.3 * r.z);
    float takeoff = start + max(20.0, end - start - 6.0 - 1.65 * t.z + 1.12 * r.y);
    float falling = clamp((frame - birth) / max(3.0, land - birth), 0.0, 1.0);
    float rising = clamp((frame - takeoff) / max(3.0, end - takeoff), 0.0, 1.0);
    float part = 0.5 * ease(falling) + 0.5 * ease(rising);
    float gust = (1.0 - mass) * (0.55 + 0.45 * cos(1.7 * s.z + 0.42 * s.y));
    float wind = ease((frame - birth) / 11.0) * ease((end - frame) / 10.0) * (0.4 + gust * 1.9 + 0.44 * r.x);
    p.x = s.x + (t.x - s.x) * part + wind + release * (0.29 * r.y + 0.11 * sin(12.0 * s.x + 3.0 * s.y));
    p.y = s.y + (t.y - s.y) * part - release * (0.5 + 0.58 * r.y);
    // Полный оборот вихря: песчинка возвращается туда, откуда начала поворот
    float turn = 6.2832 * ease((frame - birth) / (end - birth));
    vec2 arm = (p.xy - WHIRL) * (1.0 + release * (0.12 + 0.22 * r.x));
    p.xy = WHIRL + vec2(arm.x * cos(turn) - arm.y * sin(turn), arm.x * sin(turn) + arm.y * cos(turn));
    float ground = 0.52 + 0.19 * sin(p.x * 0.84 + p.y * 0.44) + 0.12 * r.w + 0.25 * exp(-0.4 * (p.x - 1.0) * (p.x - 1.0));
    float hover = ground + 0.35 * s.z + 0.3 * t.z + 0.6 * abs(r.w);
    float drop = falling * falling * (1.65 - 0.65 * falling);
    float build = 1.0 - (1.0 - rising) * (1.0 - rising);
    float lift = sin(1.14 * s.z + 0.19 * s.y + 0.46 * wind) + 0.68 * sin(2.83 * s.z + 0.21 * s.x - 0.31 * wind);
    p.z = s.z + (hover - s.z) * drop + (t.z - hover) * build;
    p.z += release * (0.13 + 0.14 * r.z + gust * (1.28 + 0.58 * lift + 0.5 * r.w + 0.29 * sin(0.29 * elapsed + 0.63 * p.x)));
    float hit = release * (1.0 - ease(abs(p.z - ground) / 1.2));
    p.z = max(p.z, 0.04);
    // Песок летит лентами: между ними видно небо
    float ribbon = 0.5 + 0.5 * sin(1.9 * p.z + atan(p.y - WHIRL.y, p.x - WHIRL.x) * 2.0 + 0.8 * r.z);
    opacity = (1.0 - release * (0.96 - 0.17 * ribbon * ribbon)) * exp(-1.55 * hit);

    if (frame > ${float(WAVE_FROM)}) {
      float w = (frame - ${float(WAVE_FROM)}) / 53.0;
      float phase = ease((w - 0.05 * r.y - 0.13 * t.z / 10.0) / 0.68);
      float parting = ease((w - 0.48 - 0.08 * r.x) / 0.48);
      float side = built.x + 0.38 * t.y - 1.0 + 0.35 * r.z < 0.0 ? -1.0 : 1.0;
      float crest = 6.9 + 2.55 * sin(0.39 * (0.86 * built.x + 0.32 * t.y - 1.0) - 3.0 * w) + 1.08 * r.y;
      p.x += phase * (0.42 * r.x + 0.65 * sin(2.0 * t.z + 4.0 * w)) + parting * (drive + side * (12.0 + 3.0 * r.y));
      p.y -= phase * (8.0 + 0.91 * r.z);
      p.z = (1.0 - phase) * t.z + phase * (0.26 + crest * clamp((t.z + 0.8) / 9.0 + 0.18 * r.w, 0.0, 1.3));
      p.z *= 1.0 - 0.66 * parting;
      release = phase;
      opacity = (1.0 - 0.32 * phase) * (1.0 - ease((w - 0.65) / 0.35));
    }
    color += (aTarget.rgb - color) * part;
    color += (vec3(0.81, 0.51, 0.23) + vec3(0.11, 0.13, 0.1) * r.w - color) * release * 0.81;
  }

${place}
  // Летящий песок размыт движением
  float size = 1.0 + (frame > ${float(WAVE_FROM)} ? 1.7 : 0.8) * release;
  gl_PointSize = radius * 2.0 * size;
  vColor = color;
  vWeight = vec2(opacity, opacity * release) * gain / (size * size);
}`

// Паровоз сдвигается с места съёмки, и гребень дюны должен закрывать его заново
export const GRAIN_VERTEX = grainVertex(`  gl_Position = project(p);
  if (drive > 0.0) {
    vec3 spot = gl_Position.xyz / gl_Position.w * 0.5 + 0.5;
    if (texture(dunes, spot.xy).r < spot.z - 0.000003) opacity *= release;
  }`)
export const SHADE_VERTEX = grainVertex('  gl_Position = vec4(underSun(p), 0.0, 1.0);')

// Песочный дым из трубы паровоза: клубы вылетают по одному и остаются позади
export const PUFF_GRAINS = 1800
export const SMOKE_VERTEX = `#version 300 es
precision highp float;
uniform float seconds, radius, gain;
${PROJECT}
out vec3 vColor;
out vec2 vWeight;
float random(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
void main() {
  float id = float(gl_VertexID), puff = mod(id, ${float(SMOKE.puffs)});
  float born = ${float(SMOKE.from)} + puff * ${float(SMOKE.every)} + random(id + 3.0) * 0.05, age = seconds - born;
  float driven = 0.5 * ${float(DRIVE.acceleration)} * pow(born - ${float(DRIVE.from)}, 2.0);
  float a = random(id + 11.0) * 6.2832, z = random(id + 23.0) * 2.0 - 1.0, r = pow(random(id + 37.0), 0.45) * (0.4 + 1.5 * age);
  vec3 way = vec3(sqrt(1.0 - z * z) * vec2(cos(a), sin(a)), z);
  vec3 p = vec3(-6.5 - driven, 3.0, 10.3) + vec3(1.2 * age, 0.0, 4.6 * age - 2.0 * age * age) + way * r;
  p += 0.16 * age * vec3(sin(p.z * 4.0 + puff), 0.0, cos(p.x * 4.0 + puff));
  float opacity = age <= 0.0 ? 0.0 : 0.2 * pow(max(0.0, 1.0 - age / 0.95), 1.5);
  gl_Position = opacity > 0.0 ? project(p) : vec4(2.0, 2.0, 2.0, 1.0);
  gl_PointSize = radius * 3.2;
  vColor = mix(vec3(0.72, 0.47, 0.24), vec3(0.98, 0.76, 0.5), 0.5 + 0.5 * dot(way, normalize(vec3(-1.0, -0.4, 0.5))));
  vWeight = vec2(opacity) * gain / 2.56;
}`
export const SHADE_FRAGMENT = `#version 300 es
precision highp float;
in vec3 vColor;
in vec2 vWeight;
out vec4 color;
void main() { color = vec4(vWeight.x); }`

export const GRAIN_FRAGMENT = `#version 300 es
precision highp float;
in vec3 vColor;
in vec2 vWeight;
layout(location=0) out vec4 outTone;
layout(location=1) out vec4 outLoose;
void main() {
  vec2 d = max(vec2(0.0), 1.0 - abs(gl_PointCoord * 2.0 - 1.0));
  vec2 weight = vWeight * d.x * d.y;
  outTone = vec4(vColor, 1.0) * weight.x;
  outLoose = vec4(weight.y, 0.0, 0.0, 0.0);
}`

export const SCREEN_VERTEX = `#version 300 es
out vec2 uv;
void main() {
  uv = vec2(gl_VertexID == 1 ? 2.0 : 0.0, gl_VertexID == 2 ? 2.0 : 0.0);
  gl_Position = vec4(uv * 2.0 - 1.0, 0.0, 1.0);
}`

export const BLUR_FRAGMENT = `#version 300 es
precision highp float;
precision highp sampler2D;
uniform sampler2D image;
uniform vec2 stride;
uniform float sigma;
in vec2 uv;
out vec4 color;
void main() {
  float sum = 0.0, total = 0.0;
  for (int i = -8; i <= 8; i++) {
    float x = float(i) * 0.36;
    float w = exp(-0.5 * x * x);
    sum += texture(image, uv + stride * x * sigma).r * w;
    total += w;
  }
  color = vec4(sum / total);
}`

// Дюны сняты с двух мест и натянуты на рельеф: при движении камеры они смещаются друг относительно друга.
// Второй снимок проступает к концу наезда: с первого места не видно песка за гребнями
const SHOTS = `
uniform vec3 shotEye[2], shotRight[2], shotUp[2], shotBack[2];
uniform vec4 shotLens[2];
vec3 inShot(int i, vec3 d) {
  vec3 q = vec3(dot(d, shotRight[i]), dot(d, shotUp[i]), -dot(d, shotBack[i]));
  return vec3(vec2(q.x / shotLens[i].x, (q.y - shotLens[i].z * q.z) / shotLens[i].y) * 0.5 + 0.5 * q.z, q.z);
}`
const BLEND_SHOTS = `
uniform sampler2D plate, nextPlate;
uniform float next, feather;
vec4 blendShots(vec3 first, vec3 second) {
  vec3 color = texture(plate, first.xy / first.z).rgb;
  if (next <= 0.0 || second.z <= 0.0) return vec4(color, 1.0);
  vec2 at = second.xy / second.z, edge = 1.0 - smoothstep(vec2(0.4999 - feather), vec2(0.5), abs(at - 0.5));
  return vec4(mix(color, texture(nextPlate, at).rgb, next * edge.x * edge.y), 1.0);
}`

export const TERRAIN_VERTEX = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPosition;
${SHOTS}
${PROJECT}
out vec3 vFirst, vSecond, vPosition;
void main() {
  vPosition = aPosition;
  vFirst = inShot(0, aPosition - shotEye[0]);
  vSecond = inShot(1, aPosition - shotEye[1]);
  gl_Position = project(aPosition);
}`

export const TERRAIN_FRAGMENT = `#version 300 es
precision highp float;
in vec3 vFirst, vSecond, vPosition;
out vec4 color;
uniform highp sampler2D shade;
uniform float shaded, seconds, wind;
${BLEND_SHOTS}
${SUN_VIEW}
float hash(vec2 p) { p = fract(p * vec2(0.1031, 0.1130)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.0); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
// Позёмка: тонкие струи песка бегут по дюнам вправо, на гребнях гуще
float drift(vec3 p) {
  vec2 q = vec2(0.97 * p.x + 0.24 * p.y, 0.97 * p.y - 0.24 * p.x);
  q.y += 0.10 * sin(q.x * 0.9 - seconds * 1.3) + 0.03 * sin(q.x * 2.7);
  float strand = noise(vec2(q.x * 0.55 - seconds * 3.0, q.y * 9.0)) * 0.55 + noise(vec2(q.x * 1.1 - seconds * 6.0, q.y * 21.0)) * 0.45;
  float gust = noise(vec2(q.x * 0.16 - seconds * 1.1, q.y * 0.3));
  return smoothstep(0.5, 0.85, strand) * smoothstep(0.42, 0.75, gust) * (0.45 + 0.55 * smoothstep(0.2, 1.1, p.z)) * smoothstep(-20.0, -9.0, p.y);
}
void main() {
  color = blendShots(vFirst, vSecond);
  if (shaded <= 0.0) return;
  float lightness = dot(color.rgb, vec3(0.3, 0.6, 0.1));
  if (wind > 0.0) color.rgb += drift(vPosition) * wind * 0.30 * (0.1 + lightness) * vec3(1.0, 0.78, 0.52);
  // Чем дальше от постройки, тем мягче край тени и тем она бледнее
  float along = dot(vPosition - SHADE_CENTER, SUN), away = max(0.0, 4.0 - along);
  vec2 at = underSun(vPosition) * 0.5 + 0.5, soft = (0.06 + 0.022 * away) / (2.0 * SHADE_REACH);
  float density = texture(shade, at).r * 0.28;
  for (int i = 0; i < 4; i++) density += texture(shade, at + soft * (i == 0 ? vec2(1.0, 0.4) : i == 1 ? vec2(-0.4, 1.0) : i == 2 ? vec2(-1.0, -0.4) : vec2(0.4, -1.0))).r * 0.18;
  vec2 inside = 1.0 - smoothstep(vec2(0.46), vec2(0.5), abs(at - 0.5));
  float shadow = (1.0 - exp(-density)) * inside.x * inside.y * (1.0 - smoothstep(0.0, 4.0, along)) * exp(-away / 45.0);
  // Снимок уже с тенями дюн: темнеет только освещённый песок
  float lit = smoothstep(0.16, 0.5, lightness);
  color.rgb *= mix(vec3(1.0), vec3(0.44, 0.42, 0.50), shadow * lit);
}`

export const SKY_FRAGMENT = `#version 300 es
precision highp float;
uniform vec3 right, up, back;
uniform vec4 lens;
in vec2 uv;
out vec4 color;
${SHOTS}
${BLEND_SHOTS}
void main() {
  vec2 p = uv * 2.0 - 1.0;
  vec3 ray = right * (p.x * lens.x + lens.w) + up * (p.y * lens.y + lens.z) - back;
  color = blendShots(inShot(0, ray), inShot(1, ray));
}`

export const COMPOSE_FRAGMENT = `#version 300 es
precision highp float;
precision highp sampler2D;
uniform sampler2D scene, clock, tone, loose, soft, haze;
uniform float blend, grains;
in vec2 uv;
out vec4 color;
void main() {
  vec3 result = texture(scene, uv).rgb;
  if (grains > 0.0) {
    vec4 t = texture(tone, uv);
    float density = texture(loose, uv).r, s = texture(soft, uv).r, h = texture(haze, uv).r;
    float thickness = 0.77 * t.a + 0.35 * s + 0.28 * h;
    float alpha = max(1.0 - exp(-thickness * 1.82), min(1.0, (t.a - density) * 0.57));
    vec3 value = (0.77 * t.rgb + (0.35 * s + 0.28 * h) * vec3(0.91, 0.64, 0.36)) / max(0.00001, thickness);
    result += (value - result) * clamp(alpha, 0.0, 1.0);
  }
  color = vec4(blend < 1.0 ? mix(texture(clock, uv).rgb, result, blend) : result, 1.0);
}`

// Отражения считаются по той же формуле неба и трём лампам из сцены Blender
const SURROUNDINGS = `
vec3 sky(vec3 d) {
  float h = 2.8 * d.z;
  vec3 c = h < 0.12 ? mix(vec3(2.6, 0.95, 0.27), vec3(0.63, 0.37, 0.26), clamp(h / 0.12, 0.0, 1.0))
    : h < 0.28 ? mix(vec3(0.63, 0.37, 0.26), vec3(0.14, 0.18, 0.23), (h - 0.12) / 0.16)
    : h < 0.65 ? mix(vec3(0.14, 0.18, 0.23), vec3(0.018, 0.06, 0.12), (h - 0.28) / 0.37)
    : mix(vec3(0.018, 0.06, 0.12), vec3(0.004, 0.012, 0.042), clamp((h - 0.65) / 0.35, 0.0, 1.0));
  c = mix(c, c * vec3(0.19, 0.28, 0.52), clamp((0.93 + d.x) * 1.15, 0.0, 1.0));
  c += vec3(5.3, 1.57, 0.23) * pow(clamp(0.18 - d.x - 0.65 * h, 0.0, 1.3), 6.0);
  return mix(c, vec3(0.3, 0.17, 0.075), 1.0 - smoothstep(-0.06, 0.03, d.z));
}
vec3 lamp(vec3 p, vec3 d, vec3 at, float halfWidth, float power, float blur) {
  vec3 n = normalize(vec3(0.0, 0.0, 5.55) - at);
  float facing = dot(d, n);
  if (facing > -0.001) return vec3(0.0);
  vec3 hit = p + d * (dot(at - p, n) / facing) - at;
  vec3 u = normalize(cross(vec3(0.0, 0.0, 1.0), n)), v = cross(n, u);
  float x = 1.0 - smoothstep(halfWidth - blur, halfWidth + blur, abs(dot(hit, u)));
  float y = 1.0 - smoothstep(3.5 - blur, 3.5 + blur, abs(dot(hit, v)));
  return vec3(1.0, 0.84, 0.64) * power * x * y * halfWidth / (halfWidth + blur);
}
vec3 lamps(vec3 p, vec3 d, float blur) {
  return lamp(p, d, vec3(-6.0, -3.0, 7.0), 0.55, 19.8, blur) + lamp(p, d, vec3(4.0, 4.0, 8.0), 0.3, 51.0, blur) + lamp(p, d, vec3(6.0, -3.0, 5.0), 0.16, 32.0, blur);
}
vec3 around(vec3 p, vec3 d, float blur) { return sky(d) + lamps(p, d, blur); }`

export const SOLID_VERTEX = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPosition;
layout(location=1) in vec3 aNormal;
layout(location=2) in float aMaterial;
${PROJECT}
out vec3 vPosition, vNormal;
flat out float vMaterial;
void main() {
  vPosition = aPosition;
  vNormal = aNormal;
  vMaterial = aMaterial;
  gl_Position = project(aPosition);
}`

export const SOLID_FRAGMENT = `#version 300 es
precision highp float;
uniform vec3 eye;
in vec3 vPosition, vNormal;
flat in float vMaterial;
out vec4 color;
${SURROUNDINGS}
${TONE_GLSL}
float hash(vec3 p) { p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float grain(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  vec4 a = mix(vec4(hash(i), hash(i + vec3(0, 1, 0)), hash(i + vec3(0, 0, 1)), hash(i + vec3(0, 1, 1))),
    vec4(hash(i + vec3(1, 0, 0)), hash(i + vec3(1, 1, 0)), hash(i + vec3(1, 0, 1)), hash(i + vec3(1, 1, 1))), f.x);
  return mix(mix(a.x, a.y, f.y), mix(a.z, a.w, f.y), f.z);
}
void main() {
  vec3 view = normalize(vPosition - eye), n = normalize(vNormal);
  bool inside = dot(n, view) > 0.0;
  if (inside) n = -n;
  vec3 sun = normalize(vec3(-13.0, -3.3, 1.93));
  float facing = -dot(n, view);
  if (vMaterial > 3.5) {
    // На внутренней стороне стекла взгляд под углом отражается целиком: отсюда тёмные края колбы
    float ior = inside ? 1.0 / 1.46 : 1.46, c = clamp(facing, 0.0, 1.0), g2 = ior * ior - 1.0 + c * c;
    float mirror = 1.0, dim = 0.1;
    if (g2 > 0.0) {
      dim = 1.0;
      float g = sqrt(g2), a = (g - c) / (g + c), b = (c * (g + c) - 1.0) / (c * (g - c) + 1.0);
      mirror = clamp(0.5 * a * a * (1.0 + b * b), 0.0, 1.0);
    }
    vec3 d = reflect(view, n);
    color = vec4(display(((min(sky(d), vec3(0.9)) * dim + vec3(0.002, 0.004, 0.012)) + lamps(vPosition, d, 0.25)) * 0.62 * mirror), mirror);
    return;
  }
  if (vMaterial > 2.5) {
    float tone = 0.3 + 0.4 * (0.6 * grain(vPosition * 28.0) + 0.4 * grain(vPosition * 57.0)) + 0.12 * (grain(vPosition * 3.0) - 0.5);
    vec3 stone = tone < 0.47 ? mix(vec3(0.21, 0.105, 0.036), vec3(0.48, 0.266, 0.111), clamp((tone - 0.22) / 0.25, 0.0, 1.0)) : mix(vec3(0.48, 0.266, 0.111), vec3(0.73, 0.49, 0.26), clamp((tone - 0.47) / 0.25, 0.0, 1.0));
    vec3 light = max(0.0, dot(n, sun)) * vec3(9.47, 6.12, 3.65) / 3.1416 + vec3(0.2, 0.17, 0.15);
    light += max(0.0, dot(n, normalize(vec3(-6.0, -3.0, 1.5)))) * vec3(0.75, 0.6, 0.42);
    // Верхний песок в тени крышки, нижний подсвечен снизу дюнами
    color = vec4(display(stone * light * (vPosition.z > 5.55 ? 0.62 : 1.3)), 1.0);
    return;
  }
  vec3 metal = vMaterial < 0.5 ? vec3(0.29, 0.145, 0.055) : vMaterial < 1.5 ? vec3(0.91, 0.53, 0.17) : vec3(0.075, 0.036, 0.023);
  float blur = vMaterial > 0.5 && vMaterial < 1.5 ? 0.9 : 1.5;
  vec3 shine = mix(metal, vec3(1.0), pow(1.0 - clamp(facing, 0.0, 1.0), 5.0) * 0.6);
  vec3 light = around(vPosition, reflect(view, n), blur);
  float glint = pow(max(0.0, dot(reflect(view, n), sun)), vMaterial > 0.5 && vMaterial < 1.5 ? 60.0 : 28.0);
  light += glint * vec3(9.47, 6.12, 3.65) * 1.3;
  vec3 matte = metal * 0.14 * (max(0.0, dot(n, sun)) * vec3(3.0, 1.95, 1.16) + 0.2);
  color = vec4(display(shine * light + matte), 1.0);
}`

// Струя из горловины: место песчинки выводится из её номера
export const STREAM_VERTEX = `#version 300 es
precision highp float;
uniform float clockFrame, pixels;
${PROJECT}
out float vShade;
float random(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
void main() {
  float id = float(gl_VertexID);
  float t = fract(random(id + 1.0) + clockFrame * 0.036);
  float r = 0.073 * sqrt(random(id + 7001.0)) * (1.0 + 0.37 * t * t), a = random(id + 14001.0) * 6.2832;
  gl_Position = project(vec3(r * cos(a), r * sin(a), 5.73 - 2.66 * pow(t, 1.55)));
  gl_PointSize = clamp(0.011 * pixels / gl_Position.w, 1.0, 24.0);
  vShade = random(id + 21001.0);
}`

export const STREAM_FRAGMENT = `#version 300 es
precision highp float;
in float vShade;
out vec4 color;
void main() {
  if (length(gl_PointCoord - 0.5) > 0.5) discard;
  color = vec4(mix(vec3(0.5, 0.3, 0.13), vec3(0.93, 0.68, 0.4), vShade), 1.0);
}`
