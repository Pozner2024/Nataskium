import { LIGHT, RANGE } from './bake'
import { NECK_Y, STREAM_FALL } from './hourglass'

const float = (value: number) => value.toFixed(5)
const COMMON = `#version 300 es
precision highp float;
const vec3 LIGHT = normalize(vec3(${LIGHT.map(float).join(',')}));
const vec3 KEY = vec3(2.5, 2.02, 1.42);
vec3 display(vec3 c){ c = max(c, 0.); c = c * (1. + c * .12) / (1. + c * .62); return pow(c, vec3(1. / 2.2)); }
`

// Песчинка летит из прежнего места в новое: очередь задана заранее, весь полёт считает видеокарта
export const SAND_VERTEX = `${COMMON}
layout(location=0) in vec4 fromPlace;
layout(location=1) in vec4 fromNormal;
layout(location=2) in vec4 fromLook;
layout(location=3) in vec4 toPlace;
layout(location=4) in vec4 toNormal;
layout(location=5) in vec4 toLook;
layout(location=6) in vec4 seed;
uniform mat4 view;
uniform vec4 lens;      // масштаб x, масштаб y, высота кадра в пикселях, предел размера
uniform vec4 motion;    // доля превращения, время, расход волны, ширина расхода
uniform vec4 place;     // z прежней фигуры, z новой, радиус песчинки прежней, новой
uniform vec3 eye;
out vec3 color;
uniform float sweep;    // куда идёт фронт; 0 — песок льётся сверху
vec3 drift(vec3 q){ return sin(q.yzx * 1.9 + vec3(0., 2.1, 4.2) + 1.3 * sin(q.zxy * 1.3 + vec3(1.7, 0., 3.1))); }
void main(){
  bool dust = fromLook.z * 255. > 1.5;
  vec3 a = fromPlace.xyz * ${float(RANGE)};
  vec3 b = toPlace.xyz * ${float(RANGE)};
  if (!dust && fromLook.z * 255. > .5) {
    float lift = eye.z < 1.3 ? 1.8 : .12;
    float fall = fract(seed.y + seed.z / 255. + motion.y * 1.55);
    // Струя начинается внутри верхней колбы: когда камера входит в неё, среза сверху не видно
    a.y = ${float(NECK_Y)} + lift - fall * fall * (${float(STREAM_FALL)} + lift);
    a.xz *= 1. + fall * 1.1;
  }
  vec3 p;
  float k, e, air;
  vec3 center = vec3(0., 0., place.y);
  if (sweep == 0.) {
    // Струя насыпает пирамиду: песок падает столбом и растекается по растущим ярусам
    float order = fromPlace.w * .9 + seed.x * .1;
    k = clamp(motion.x * 3.4 - order * 2.4, 0., 1.);
    float spread = smoothstep(.35, 1., k);
    vec2 column = (seed.zw - .5) * .16;
    vec3 falling = vec3(mix(column, b.xz, spread * spread), 0.);
    float high = 7.4 + seed.y * 1.2;
    float arc = .22 * sin(3.14159 * spread) * (.3 + seed.y);
    p = k <= 0. ? a - center + vec3(0., 0., place.x) : vec3(falling.x, mix(high, b.y, 1. - pow(1. - min(1., k * 1.02), 1.6)) + arc, falling.y);
    e = step(.0001, k);
    air = k <= 0. ? 0. : 1. - smoothstep(.75, 1., k);
  } else {
    // Фронт с неровным краем: перед ним прежнее сооружение, за ним уже новое
    bool still = motion.x <= 0. || motion.x >= 1.;
    vec3 rough = still ? vec3(0.) : drift(a * 1.7 + 3.);
    float order = fromPlace.w * .86 + (rough.x + rough.y) * .025 + .05 + .05 * seed.x * seed.x;
    float loose = pow(seed.w, 9.);
    k = clamp((motion.x * 4.2 - order * 3.2) / (1. + loose * .5), 0., 1.);
    if (still) k = step(1., motion.x);
    e = smoothstep(0., 1., k);
    air = sin(3.14159 * k);
    p = mix(a, b, e);
    // Песок поднимается общей пеленой, закручивается и ложится; лишь немногие песчинки уносит ветром
    vec3 veil = k <= 0. || k >= 1. ? vec3(0.) : drift(mix(a, b, .5) * .9 + vec3(sweep * k * 1.6, 0., motion.y * .8));
    p += air * vec3(sweep * (.10 + .16 * veil.x), .10 + .13 * veil.y, .16 + .14 * veil.z) * (.75 + .5 * seed.z);
    p += air * loose * vec3(sweep * (.5 + .5 * seed.x), .35 + .5 * seed.y, .3 * (seed.z - .3));
    p += air * .035 * (seed.xyz - .5);
  }
  p.y = max(p.y, .006);
  p += center;
  if (dust) p = a + vec3(0., 0., place.y) + .12 * sin(vec3(1.1, .7, .9) * motion.y + seed.xyz * 6.28);

  // Волна раскрывается от середины к краям, как занавес: соседние песчинки движутся вместе
  vec3 fold = motion.z > 0. ? drift(p * 1.1 + 5.) : vec3(0.);
  float late = clamp(motion.z * 1.7 - .7 * min(1., abs(p.x) / motion.w) - .05 * (1. + fold.y) * .5 - .06 * seed.x, 0., 1.);
  float part = dust ? 0. : late * late * (3. - 2. * late);
  float side = p.x + fold.z * .16 + (seed.w - .5) * .3 < 0. ? -1. : 1.;
  vec3 open = vec3(p.x + side * motion.w * 2.6, p.y * .7 + .12 * fold.x, p.z + .5 * fold.y);
  // Часть песка остаётся лежать наносами по краям кадра
  bool rests = seed.y < .42;
  if (rests) {
    // Нанос: пологий холмик, к середине кадра песок сходит на нет
    float across = sqrt(seed.x) + .16 * (seed.w - .5);
    float deep = seed.z + fract(seed.x * 37.) - 1.;
    float ridge = .5 * across * across * max(0., 1. - deep * deep * 1.3) * (.85 + .15 * sin(across * 9. + side * 2.));
    open = vec3(side * motion.w * (.22 + .68 * across), .012 + ridge * (.8 + .2 * seed.w), place.y + .35 + deep * 2.1);
  }
  p = mix(p, open, part);
  p.y += sin(3.14159 * part) * (.16 + .1 * fold.x + .25 * pow(seed.w, 6.));

  vec4 clip = view * vec4(p, 1.);
  float away = clip.w;
  // Камера входит в колбу: песок у самого объектива не рисуется, иначе в кадре висят отдельные тёмные зёрна
  bool inside = sweep == 0. && !dust && k <= 0. && (fromLook.z * 255. > .5 ? away < .3 : eye.z < 1.3);
  if (away < .12 || inside) { gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 0.; color = vec3(0.); return; }
  gl_Position = clip;
  float radius = mix(place.z, place.w, e) * (.78 + .5 * seed.z) * mix(1., .8, air) * (rests ? 1. : 1. - .45 * part);
  if (dust) radius = .0035 * (.5 + seed.z);
  gl_PointSize = clamp(radius * 1.75 * lens.y * lens.z / away, 1., lens.w * (dust ? .4 : 1.));

  vec3 n = normalize(mix(fromNormal.xyz, toNormal.xyz, e) + vec3(0., .001, 0.));
  if (rests) n = normalize(mix(n, vec3(-side * .45, .85, .3), part));
  vec3 look = normalize(eye - p);
  float shadow = mix(mix(fromLook.x, toLook.x, e), .8, air * .8);
  float ambient = mix(mix(fromNormal.w, toNormal.w, e), .85, air * .8);
  if (rests) { shadow = mix(shadow, 1., part); ambient = mix(ambient, 1., part); }
  float tint = mix(mix(fromLook.y, toLook.y, e), .667, air) * 1.5;
  // Зёрна разного тона: бронза, песок, слоновая кость
  vec3 albedo = mix(vec3(.36, .205, .085), vec3(.60, .40, .20), smoothstep(0., .4, seed.w));
  albedo = mix(albedo, vec3(.78, .64, .43), smoothstep(.72, 1., seed.w));
  albedo *= tint * tint * (.86 + .28 * seed.y);
  float lit = max(dot(n, LIGHT), 0.);
  lit = mix(lit, .55, air * .6) * shadow;
  vec3 fill = vec3(.20, .17, .15) * ambient * ambient * (.65 + .35 * n.y);
  float rim = pow(1. - max(dot(n, look), 0.), 3.) * max(dot(n, normalize(vec3(.8, .35, -.5))), 0.) * ambient;
  color = albedo * (KEY * lit + fill + vec3(1.1, .78, .48) * rim);
  // Блёсток нет: лишь некоторые зёрна чуть светлее
  color *= 1. + .35 * step(.965, seed.x) * lit;
  // Под карточкой задания песок уходит в полумрак и не спорит с текстом
  color *= 1. - .62 * part;
  if (dust) color = vec3(.085, .062, .04) * (.5 + seed.w);
  color = display(color);
}`

export const SAND_FRAGMENT = `#version 300 es
precision mediump float;
in vec3 color;
out vec4 result;
void main(){
  vec2 q = gl_PointCoord * 2. - 1.;
  float r = dot(q, q);
  if (r > 1.) discard;
  result = vec4(color * (1.06 - .24 * dot(q, vec2(.5, .8)) - .12 * r), 1.);
}`

// Тёмный зал: графит, тёплый свет за сооружением и песчаный пол с мягкой тенью
export const ROOM_VERTEX = `#version 300 es
out vec2 at;
void main(){ at = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.); gl_Position = vec4(at, 0., 1.); }`

export const ROOM_FRAGMENT = `${COMMON}
in vec2 at;
uniform vec3 eye;
uniform vec3 right;
uniform vec3 up;
uniform vec3 ahead;
uniform vec4 stage;     // z середины сцены, сила тени, полуширина и полуглубина предмета
uniform vec2 screen;    // соотношение сторон, пик освещения пола
out vec4 result;
float noise(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float soft(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(noise(i), noise(i + vec2(1, 0)), f.x), mix(noise(i + vec2(0, 1)), noise(i + 1.), f.x), f.y); }
void main(){
  vec3 ray = normalize(ahead + right * at.x + up * at.y);
  vec2 q = at * vec2(min(screen.x, 1.6), 1.);
  // Тёплое пятно света на задней стене зала
  vec3 wall = mix(vec3(.0062, .0060, .0062), vec3(.034, .0235, .0160), exp(-dot(q - vec2(.1, .22), q - vec2(.1, .22)) * .95));
  vec3 c = wall;
  if (ray.y < -.0005) {
    float far = -eye.y / ray.y;
    vec3 p = eye + ray * far;
    vec2 d = p.xz - vec2(0., stage.x);
    float pool = exp(-dot(d, d) * .045);
    float grain = mix(noise(floor(p.xz * 90.)), .5, smoothstep(4., 16., far));
    float dunes = soft(p.xz * vec2(.9, 2.6) + soft(p.xz * .7) * 2.) * .5 + soft(p.xz * vec2(2.4, 7.)) * .18;
    vec3 ground = vec3(.125, .082, .046) * (.55 + .62 * dunes) * (.8 + .4 * grain) * pool * screen.y;
    // Тень уходит вправо и вглубь, как у запечённого света
    vec2 s = (d - vec2(stage.z * .62, -stage.w * .55)) / vec2(stage.z * 1.12 + .25, stage.w * .95 + .35);
    vec2 t = d / vec2(stage.z + .22, stage.w + .22);
    float shade = max(1. - smoothstep(.25, 1.25, dot(s, s)), .75 * (1. - smoothstep(.55, 1.3, dot(t, t))));
    ground *= 1. - .78 * shade * stage.y;
    c = mix(ground + wall * .35, wall, smoothstep(7., 30., far));
  }
  c *= 1. - .30 * smoothstep(.5, 1.9, length(at * vec2(.9, .8)));
  c += (noise(gl_FragCoord.xy) - .5) * .0016;
  result = vec4(display(c), 1.);
}`

export const SOLID_VERTEX = `${COMMON}
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
uniform mat4 view;
out vec3 p;
out vec3 n;
void main(){ p = position; n = normal; gl_Position = view * vec4(position, 1.); }`

// Стекло и состаренный металл каркаса: отражения нарисованы полосами света, без карт окружения
export const SOLID_FRAGMENT = `${COMMON}
in vec3 p;
in vec3 n;
uniform vec3 eye;
uniform vec2 material;  // 1 — стекло, 0 — металл; видимость
out vec4 result;
float noise(vec3 v){ return fract(sin(dot(v, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
float softbox(vec3 r, vec3 d, float w){ return smoothstep(1. - w, 1. - w * .55, dot(r, normalize(d))); }
void main(){
  vec3 look = normalize(eye - p);
  vec3 m = normalize(n);
  if (dot(m, look) < 0.) m = -m;
  float facing = max(dot(m, look), 0.);
  vec3 r = reflect(-look, m);
  if (material.x > .5) {
    float edge = pow(1. - facing, 3.2);
    // Узкое окно слева и слабый отсвет справа
    float window = smoothstep(.10, .16, r.y + .25) * (1. - smoothstep(.72, .82, r.y)) * smoothstep(.62, .70, -r.x) * (1. - smoothstep(.80, .87, -r.x));
    float back = softbox(r, vec3(.85, .1, .35), .05);
    float near = smoothstep(.25, 1.3, length(eye - p));
    vec3 c = vec3(.95, .86, .72) * edge * .75 + vec3(1.2, 1.1, .95) * window * .55 + vec3(.9, .62, .36) * back * .22;
    float alpha = clamp(edge * .62 + window * .5 + back * .16 + .025, 0., .92) * near * material.y;
    result = vec4(display(c) * alpha, alpha);
    return;
  }
  // Патина: тёмная бронза, стёртая до светлого на рёбрах
  float wear = noise(floor(p * 60.)) * .25 + noise(floor(p * 17.)) * .2;
  vec3 base = mix(vec3(.045, .030, .019), vec3(.15, .095, .05), wear);
  float lit = max(dot(m, LIGHT), 0.);
  float shine = pow(max(dot(r, LIGHT), 0.), 14.);
  float strip = softbox(r, vec3(-.8, .25, .5), .14) + .5 * softbox(r, vec3(.9, .2, .1), .12);
  float contact = p.y > .19 && p.y < .5 ? .75 + .25 * smoothstep(.19, .5, p.y) : 1.;
  vec3 c = base * (KEY * lit * .75 + vec3(.16, .14, .13)) * contact + vec3(.75, .56, .34) * (shine * .6 + strip * .22);
  c += vec3(.5, .34, .2) * pow(1. - facing, 4.) * .35;
  result = vec4(display(c) * material.y, material.y);
}`
