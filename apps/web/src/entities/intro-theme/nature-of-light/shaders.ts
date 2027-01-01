import {
  BALL, BEAM_RADIUS, LENS, MILESTONES, MIRROR, OUTPUT, PRISM, PRISM_CORNERS, RED, SCREEN_CENTER, SOURCE, SOURCE_DIRECTION, VIOLET,
  tracePath, type Vec2,
} from './optics'
import { BEAM_HEIGHT } from './motion'
import { spectrumPosition } from './spectrum'

// Числа схемы подставляются из расчёта: картинка рисует ровно те лучи, которые проверены тестами
const float = (value: number) => value.toFixed(6)
const vec2 = ([x, z]: Vec2) => `vec2(${float(x)}, ${float(z)})`
const define = (name: string, value: number) => `const float ${name} = ${float(value)};`
const defineVec2 = (name: string, value: Vec2) => `const vec2 ${name} = ${vec2(value)};`

function face(from: Vec2, to: Vec2): { normal: Vec2; offset: number } {
  const length = Math.hypot(to[0] - from[0], to[1] - from[1])
  const normal: Vec2 = [(to[1] - from[1]) / length, (from[0] - to[0]) / length]
  const [cx, cz] = [0, 1].map((axis) => PRISM_CORNERS.reduce((sum, corner) => sum + corner[axis]!, 0) / 3) as [number, number]
  const outward = normal[0] * (from[0] - cx) + normal[1] * (from[1] - cz) > 0 ? 1 : -1
  const facing: Vec2 = [normal[0] * outward, normal[1] * outward]
  return { normal: facing, offset: facing[0] * from[0] + facing[1] * from[1] }
}

function buildConstants(): string {
  const violet = tracePath(VIOLET)
  const red = tracePath(RED)
  const slope = ([x, z]: Vec2) => z / x
  // Веер за призмой: продолжения крайних лучей назад сходятся в одной точке
  const violetSlope = slope(violet.directions[3]!)
  const redSlope = slope(red.directions[3]!)
  const [vx, vz] = violet.points[3]!
  const [rx, rz] = red.points[3]!
  const apexX = (rz - vz + violetSlope * vx - redSlope * rx) / (violetSlope - redSlope)
  const apex: Vec2 = [apexX, vz + violetSlope * (apexX - vx)]
  // Внутри призмы лучи расходятся из точки входа; наклоны — относительно среднего направления
  const inner = (path: typeof violet) => Math.atan2(path.directions[2]![1], path.directions[2]![0])
  const middle = (inner(violet) + inner(red)) / 2
  // Внутри и снаружи цвета распределены по углу чуть по-разному: поправка второй степени
  const green = 0.5
  const greenInside = (Math.tan(inner(tracePath(green)) - middle) - Math.tan(inner(violet) - middle)) / (Math.tan(inner(red) - middle) - Math.tan(inner(violet) - middle))
  const bend = (spectrumPosition(green) - greenInside) / (greenInside * (1 - greenInside))
  const [entry, base, exit] = [face(PRISM_CORNERS[0], PRISM_CORNERS[1]), face(PRISM_CORNERS[1], PRISM_CORNERS[2]), face(PRISM_CORNERS[0], PRISM_CORNERS[2])]
  const middleOf = (axis: number) => PRISM_CORNERS.reduce((sum, corner) => sum + corner[axis]!, 0) / 3

  return [
    define('BEAM_Y', BEAM_HEIGHT),
    define('SIGMA', BEAM_RADIUS / 2.3),
    defineVec2('SOURCE', SOURCE),
    defineVec2('SOURCE_DIR', SOURCE_DIRECTION),
    defineVec2('MIRROR_AT', MIRROR.center),
    defineVec2('MIRROR_N', MIRROR.normal),
    defineVec2('ENTRY', PRISM.entryPoint),
    defineVec2('ENTRY_DIR', PRISM.direction),
    defineVec2('OUT_AT', OUTPUT.point),
    defineVec2('OUT_DIR', OUTPUT.direction),
    defineVec2('BALL_AT', BALL.center),
    defineVec2('SCREEN_AT', SCREEN_CENTER),
    define('BALL_R', BALL.radius),
    define('SPREAD', Math.tan(BALL.spread)),
    define('FOCUS', BALL.focus),
    define('LENS_R', LENS.radius),
    define('LENS_C', LENS.center),
    define('LENS_HALF', LENS.thickness / 2),
    define('LENS_WIDTH', LENS.halfWidth),
    defineVec2('FACE_IN', entry.normal),
    defineVec2('FACE_BASE', base.normal),
    defineVec2('FACE_OUT', exit.normal),
    `const vec3 FACE_D = vec3(${float(entry.offset)}, ${float(base.offset)}, ${float(exit.offset)});`,
    defineVec2('PRISM_AT', [middleOf(0), middleOf(1)]),
    defineVec2('FAN_AT', apex),
    define('FAN_V', violetSlope),
    define('FAN_R', redSlope),
    defineVec2('INNER_DIR', [Math.cos(middle), Math.sin(middle)]),
    define('INNER_V', Math.tan(inner(violet) - middle)),
    define('INNER_R', Math.tan(inner(red) - middle)),
    define('INNER_BEND', bend),
    define('LENS_V', violet.points[4]![1]),
    define('LENS_RED', red.points[4]![1]),
    ...Object.entries(MILESTONES).map(([name, value]) => define(`AT_${name.toUpperCase()}`, value)),
  ].join('\n')
}

// Грубый кадр: одна точка на квадрат 3x3
export const COARSE_CELL = 3

export const FULLSCREEN_VERTEX = `#version 300 es
void main() {
  vec2 corner = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.);
  gl_Position = vec4(corner, 0., 1.);
}`

// Путь взгляда одним циклом: стекло преломляет, зеркало и стол отражают, свет лучей набирается на каждом отрезке
export const SCENE_FRAGMENT = `#version 300 es
precision highp float;
precision highp int;

uniform vec2 resolution;
uniform vec3 eye;
uniform mat3 view;
uniform float lens;
uniform float front;
uniform float glow;
uniform float aperture;
uniform float focus;
uniform sampler2D spectrum;
uniform float cell;
uniform int bounces;
out vec4 colour;

${buildConstants()}

const float FAR = 60.;
const float PRISM_TOP = 1.55;
const float LENS_TOP = 1.5;
const float BEVEL = .032;
const float MIRROR_R = .74;
const float MIRROR_RIM = .07;
const float MIRROR_DEPTH = .13;
// Фронт света мягкий: у луча нет резкого торца
const float FRONT_SOFT = .7;

const int SKY = 0, TABLE = 1, MIRROR_FACE = 2, METAL = 3, SCREEN = 4, PRISM_A = 5, PRISM_B = 6, LENS_GLASS = 7, BALL_GLASS = 8;

float gauss(float x) { return exp(-.5 * x * x); }

float square(float x) { return x * x; }

float lit(float path) { return smoothstep(0., FRONT_SOFT, front - path); }

// Белый луч с гауссовым профилем: свет, набранный вдоль взгляда
// Торцы луча срезаны поверхностями (нормаль и сдвиг плоскости), иначе на стыках видны щели
float beam(vec3 ro, vec3 rd, float tmax, vec2 at, vec2 dir, float path, vec3 start, vec3 end, float blur) {
  vec3 axis = vec3(dir.x, 0., dir.y);
  vec3 w = ro - vec3(at.x, BEAM_Y, at.y);
  float b = dot(rd, axis), d = dot(rd, w), e = dot(axis, w);
  float den = max(1. - b * b, 1e-4);
  float t = (b * e - d) / den;
  float s = e + t * b;
  vec2 p = ro.xz + rd.xz * t;
  if (t < 0. || t > tmax || dot(p, start.xy) < start.z || dot(p, end.xy) < end.z) return 0.;
  float sigma = sqrt(SIGMA * SIGMA + blur * blur);
  return gauss(length(w + rd * t - axis * s) / sigma) * SIGMA / sigma / max(sqrt(den), .22) * lit(path + s);
}

// Конус за шариковой линзой: чем шире, тем слабее. Камера влетает внутрь него, поэтому свет честно суммируется вдоль взгляда;
// шаги равны по углу из вершины конуса, поэтому край ровный под любым ракурсом
float cone(vec3 ro, vec3 rd, float tmax) {
#ifdef LIGHT_DEVICE
  const int STEPS = 10;
#else
  const int STEPS = 18;
#endif
  vec3 axis = vec3(OUT_DIR.x, 0., OUT_DIR.y);
  vec3 w = ro - vec3(BALL_AT.x, BEAM_Y, BALL_AT.y);
  float middle = -dot(rd, w);
  float spread = length(w + rd * middle) + .05;
  float from = atan(-middle / spread), to = atan((tmax - middle) / spread);
  float part = (to - from) / float(STEPS);
  float sum = 0.;
  for (int i = 0; i < STEPS; i++) {
    float turn = tan(from + (float(i) + .5) * part);
    vec3 q = w + rd * (middle + spread * turn);
    float s = dot(q, axis);
    if (s < BALL_R) continue;
    float radius = sqrt(SIGMA * SIGMA * .2 + square((s - FOCUS) * SPREAD * .6));
    sum += gauss(length(q - axis * s) / radius) * pow(SIGMA / (radius + SIGMA * .4), .85) / radius * lit(AT_BALL + s) * (1. + turn * turn);
  }
  return sum * part * spread * .32 * (1. - .8 * glow);
}

// Веер цветов лежит в плоскости лучей. Правая половина схемы — отражение левой, поэтому считается один раз
vec3 fan(vec3 ro, vec3 rd, float tmax, float blur) {
  if (abs(rd.y) < .015) return vec3(0.);
  float t = (BEAM_Y - ro.y) / rd.y;
  if (t < 0. || t > tmax) return vec3(0.);
  vec2 p = ro.xz + rd.xz * t;
  float flip = p.x > 0. ? -1. : 1.;
  p.x *= flip;
  vec2 look = vec2(rd.x * flip, rd.z);
  if (p.x < ENTRY.x - .2 || abs(p.y) > 1.6) return vec3(0.);

  float place, width, path;
  vec2 dir;
  float h = p.y - LENS_C;
  float lensX = -(sqrt(max(LENS_R * LENS_R - h * h, 0.)) - LENS_R + LENS_HALF);
  if (p.x > lensX) {
    dir = vec2(1., 0.);
    width = LENS_RED - LENS_V;
    place = (p.y - LENS_V) / width;
    path = AT_LENSIN + p.x + LENS_HALF;
  } else if (dot(p, FACE_OUT) > FACE_D.z) {
    vec2 q = p - FAN_AT;
    // Левее вершины веера света нет, а деление и степень ниже там не определены
    if (q.x < .05) return vec3(0.);
    dir = vec2(1., 0.);
    width = (FAN_R - FAN_V) * q.x;
    place = (q.y / q.x - FAN_V) / (FAN_R - FAN_V);
    path = AT_PRISMOUT + distance(p, vec2(${float(tracePath((VIOLET + RED) / 2).points[3]![0])}, 0.));
  } else {
    vec2 q = p - ENTRY;
    dir = INNER_DIR;
    float a = dot(q, dir);
    if (dot(p, FACE_IN) > FACE_D.x) return vec3(0.);
    a = max(a, .01);
    float o = dot(q, vec2(-dir.y, dir.x)) / a;
    width = max((INNER_R - INNER_V) * a, 1e-3);
    place = (o - INNER_V) / (INNER_R - INNER_V);
    float inside = clamp(place, 0., 1.);
    place += INNER_BEND * inside * (1. - inside);
    path = AT_PRISMIN + a;
  }
  if (flip < 0.) path = AT_LENSIN + AT_LENSOUT - path;

  float across = dot(look, vec2(-dir.y, dir.x));
  float slant = sqrt(rd.y * rd.y + across * across);
  float sigma = sqrt(SIGMA * SIGMA + blur * blur);
  float s = sigma * min(slant / abs(rd.y), 3.) / width;
  vec2 uv = vec2(.5 + .5 * (place - .5) / (.5 + 3. * s), s / (s + .25));
  if (uv.x < 0. || uv.x > 1.) return vec3(0.);
  vec3 light = textureLod(spectrum, uv, 0.).rgb;
  // Широкий веер физически тусклее; часть яркости возвращаем, чтобы спектр читался
  float gain = pow(min(1., s * 2.5), -.55);
  return light * gain * SIGMA / sigma / max(slant, .3) * lit(path);
}

// Ветки по front одинаковы для всего кадра: пока свет не дошёл до участка, он не считается
vec3 beams(vec3 ro, vec3 rd, float tmax, float blur) {
  vec3 silver = vec3(MIRROR_N, dot(MIRROR_AT, MIRROR_N));
  float white = beam(ro, rd, tmax, SOURCE, SOURCE_DIR, 0., vec3(SOURCE_DIR, dot(SOURCE, SOURCE_DIR)), silver, blur);
  if (front > AT_MIRROR) white += beam(ro, rd, tmax, MIRROR_AT, ENTRY_DIR, AT_MIRROR, silver, vec3(FACE_IN, FACE_D.x), blur);
  if (front > AT_SECONDOUT) white += beam(ro, rd, tmax, OUT_AT, OUT_DIR, AT_SECONDOUT, vec3(-FACE_IN.x, FACE_IN.y, FACE_D.x), vec3(-OUT_DIR, -dot(BALL_AT, OUT_DIR)), blur);
  return vec3(.91, .965, 1.) * white + (front > AT_PRISMIN ? fan(ro, rd, tmax, blur) : vec3(0.));
}

// Студийный свет: прямоугольные источники формируют блики на гранях стекла
float panel(vec3 rd, vec3 at, vec3 side, vec2 size, float soft) {
  vec3 up = cross(at, side);
  float z = dot(rd, at);
  if (z <= 1e-3) return 0.;
  vec2 p = abs(vec2(dot(rd, side), dot(rd, up)) / z) - size;
  return (1. - smoothstep(-soft, soft, p.x)) * (1. - smoothstep(-soft, soft, p.y));
}

vec3 studio(vec3 rd) {
  float base = .008 + .03 * smoothstep(-.2, .9, rd.y);
  float top = panel(rd, normalize(vec3(-.25, 1., -.55)), normalize(vec3(1., .25, 0.)), vec2(.85, .16), .1);
  float left = panel(rd, normalize(vec3(-1., .32, .25)), normalize(vec3(.25, 0., 1.)), vec2(.1, .55), .06);
  float right = panel(rd, normalize(vec3(1., .4, -.5)), normalize(vec3(.5, 0., 1.)), vec2(.14, .5), .08);
  float wall = panel(rd, normalize(vec3(-.75, .12, 1.)), normalize(vec3(1., 0., .75)), vec2(.5, .42), .45);
  float room = glow * .32 * (.6 + .4 * rd.y);
  return vec3(.97, .985, 1.) * (top + room)
       + vec3(.50, .72, 1.) * (base + left + wall * .09)
       + vec3(1., .82, .64) * right * .8;
}

// Тела — выпуклые: вход взгляда — самая дальняя из ближних граней, выход — самая близкая из дальних.
// Возвращается (вход, выход); нормаль восстанавливается потом по точке, один раз на победителя
vec2 slab(float o, float d, float low, float high) {
  float k = 1. / (abs(d) < 1e-5 ? 1e-5 : d);
  float a = (low - o) * k, b = (high - o) * k;
  return vec2(min(a, b), max(a, b));
}

vec2 meet(vec2 a, vec2 b) { return vec2(max(a.x, b.x), min(a.y, b.y)); }

vec2 roundSpan(vec2 o, vec2 d, float radius) {
  float a = max(dot(d, d), 1e-6), b = dot(o, d), k = b * b - a * (dot(o, o) - radius * radius);
  float root = sqrt(max(k, 0.));
  return k < 0. ? vec2(FAR, -FAR) : vec2(-b - root, -b + root) / a;
}

vec2 prismSpan(vec3 ro, vec3 rd) {
  vec3 speed = vec3(dot(FACE_IN, rd.xz), dot(FACE_BASE, rd.xz), dot(FACE_OUT, rd.xz));
  vec3 rest = FACE_D - vec3(dot(FACE_IN, ro.xz), dot(FACE_BASE, ro.xz), dot(FACE_OUT, ro.xz));
  speed = mix(speed, vec3(1e-5), lessThan(abs(speed), vec3(1e-5)));
  vec3 t = rest / speed;
  vec3 front_ = mix(t, vec3(-FAR), greaterThan(speed, vec3(0.))), back = mix(vec3(FAR), t, greaterThan(speed, vec3(0.)));
  vec2 h = vec2(max(front_.x, max(front_.y, front_.z)), min(back.x, min(back.y, back.z)));
  return meet(h, slab(ro.y, rd.y, .004, PRISM_TOP));
}

vec2 lensSpan(vec3 ro, vec3 rd) {
  const float SHIFT = LENS_R - LENS_HALF;
  vec2 h = meet(slab(ro.z, rd.z, LENS_C - LENS_WIDTH, LENS_C + LENS_WIDTH), slab(ro.y, rd.y, .004, LENS_TOP));
  h = meet(h, roundSpan(ro.xz - vec2(SHIFT, LENS_C), rd.xz, LENS_R));
  return meet(h, roundSpan(ro.xz - vec2(-SHIFT, LENS_C), rd.xz, LENS_R));
}

vec2 ballSpan(vec3 ro, vec3 rd) {
  vec3 o = ro - vec3(BALL_AT.x, BEAM_Y, BALL_AT.y);
  float b = dot(o, rd), k = b * b - dot(o, o) + BALL_R * BALL_R;
  float root = sqrt(max(k, 0.));
  return k < 0. ? vec2(FAR, -FAR) : vec2(-b - root, -b + root);
}

vec3 prismNormal(vec3 p) {
  vec3 d = abs(FACE_D - vec3(dot(FACE_IN, p.xz), dot(FACE_BASE, p.xz), dot(FACE_OUT, p.xz)));
  float top = abs(PRISM_TOP - p.y), low = abs(p.y - .004), least = min(min(d.x, min(d.y, d.z)), min(top, low));
  if (least == top) return vec3(0., 1., 0.);
  if (least == low) return vec3(0., -1., 0.);
  vec2 n = least == d.x ? FACE_IN : least == d.y ? FACE_BASE : FACE_OUT;
  return vec3(n.x, 0., n.y);
}

vec3 lensNormal(vec3 p) {
  float shift = LENS_R - LENS_HALF, z = p.z - LENS_C;
  vec2 left = vec2(p.x - shift, z), right = vec2(p.x + shift, z);
  float a = abs(length(left) - LENS_R), b = abs(length(right) - LENS_R);
  float top = abs(LENS_TOP - p.y), low = abs(p.y - .004), side = abs(LENS_WIDTH - abs(z));
  float least = min(min(a, b), min(side, min(top, low)));
  if (least == a) return vec3(left.x, 0., left.y) / LENS_R;
  if (least == b) return vec3(right.x, 0., right.y) / LENS_R;
  return least == side ? vec3(0., 0., z < 0. ? -1. : 1.) : vec3(0., least == top ? 1. : -1., 0.);
}

// Фаска: полоска вдоль ребра с ровной серединой и чёткими краями
float strip(float x) { return smoothstep(0., .06, x) * (1. - smoothstep(.55, .8, x)); }

float ridge(vec3 n, vec3 p, vec3 other, float d) {
  float x = clamp((d - dot(other, p)) / BEVEL, 0., 1.);
  return dot(n, other) > .99 ? 0. : strip(x);
}

float ridges(vec3 n, vec3 p, int id) {
  if (id == BALL_GLASS) return 0.;
  if (id == LENS_GLASS) {
    float rim = max(ridge(n, p, vec3(0., 1., 0.), LENS_TOP), max(ridge(n, p, vec3(0., 0., 1.), LENS_C + LENS_WIDTH), ridge(n, p, vec3(0., 0., -1.), LENS_WIDTH - LENS_C)));
    // На верхней плоскости край выпуклой линзы образуют две дуги, а не прямые боковые грани.
    if (n.y > .9) {
      const float SHIFT = LENS_R - LENS_HALF;
      vec2 q = vec2(abs(p.x) + SHIFT, p.z - LENS_C);
      float gap = (LENS_R * LENS_R - dot(q, q)) / (2. * LENS_R);
      float x = clamp(gap / (BEVEL * .68), 0., 1.);
      rim = max(rim, strip(x));
    }
    return rim;
  }
  return max(max(ridge(n, p, vec3(FACE_IN.x, 0., FACE_IN.y), FACE_D.x), ridge(n, p, vec3(FACE_BASE.x, 0., FACE_BASE.y), FACE_D.y)),
    max(ridge(n, p, vec3(FACE_OUT.x, 0., FACE_OUT.y), FACE_D.z), ridge(n, p, vec3(0., 1., 0.), PRISM_TOP)));
}

vec3 flipX(vec3 v) { return vec3(-v.x, v.yz); }

vec2 glass(int id, vec3 ro, vec3 rd) {
  if (id == LENS_GLASS) return lensSpan(ro, rd);
  if (id == BALL_GLASS) return ballSpan(ro, rd);
  return id == PRISM_B ? prismSpan(flipX(ro), flipX(rd)) : prismSpan(ro, rd);
}

vec3 glassNormal(int id, vec3 p) {
  if (id == LENS_GLASS) return normalize(lensNormal(p));
  if (id == BALL_GLASS) return normalize(p - vec3(BALL_AT.x, BEAM_Y, BALL_AT.y));
  return id == PRISM_B ? flipX(prismNormal(flipX(p))) : prismNormal(p);
}

float edges(vec3 n, vec3 p, int id) { return id == PRISM_B ? ridges(flipX(n), flipX(p), id) : ridges(n, p, id); }

int nearest(vec3 ro, vec3 rd, out float t, out vec3 n) {
  int id = SKY;
  t = FAR;
  n = vec3(0., 1., 0.);
  if (rd.y < -1e-4) {
    float d = -ro.y / rd.y;
    if (d > 1e-3 && d < t) { t = d; id = TABLE; }
  }
  vec3 plane = vec3(-OUT_DIR.x, 0., -OUT_DIR.y);
  float facing = dot(plane, rd);
  if (facing < -1e-4) {
    float d = dot(vec3(SCREEN_AT.x, 0., SCREEN_AT.y) - ro, plane) / facing;
    vec3 p = ro + rd * d;
    float across = dot(p.xz - SCREEN_AT, vec2(-OUT_DIR.y, OUT_DIR.x));
    if (d > 1e-3 && d < t && abs(across) < 7. && p.y < 6.) { t = d; id = SCREEN; n = plane; }
  }
  // Зеркало: круглая пластина в кольцевой оправе. Считается в осях зеркала
  vec3 axis = vec3(MIRROR_N.x, 0., MIRROR_N.y), side = vec3(MIRROR_N.y, 0., -MIRROR_N.x);
  vec3 o = ro - vec3(MIRROR_AT.x, BEAM_Y, MIRROR_AT.y);
  float along = dot(rd, axis), height = dot(o, axis);
  vec2 flat_ = vec2(dot(o, side), o.y), move = vec2(dot(rd, side), rd.y);
  vec2 h = meet(slab(height, along, -MIRROR_DEPTH, 0.), roundSpan(flat_, move, MIRROR_R));
  if (h.x < h.y && h.x > 1e-3 && h.x < t) {
    t = h.x;
    vec2 at = flat_ + move * t;
    float r = length(at);
    vec3 radial = (side * at.x + vec3(0., at.y, 0.)) / max(r, 1e-3);
    bool ahead = height + along * t > -1e-3;
    id = ahead && r < MIRROR_R - MIRROR_RIM ? MIRROR_FACE : METAL;
    float turn = (r - MIRROR_R + MIRROR_RIM) / MIRROR_RIM;
    // Кольцо оправы скруглено: нормаль от внутреннего края к внешнему поворачивается наружу
    n = id == MIRROR_FACE ? axis : ahead ? normalize(axis + radial * mix(-.5, 1.4, turn)) : r > MIRROR_R - 1e-3 ? radial : -axis;
  }
  vec2 foot = MIRROR_AT - MIRROR_N * MIRROR_DEPTH * .5;
  h = meet(roundSpan(ro.xz - foot, rd.xz, .05), slab(ro.y, rd.y, 0., BEAM_Y - MIRROR_R * .98));
  if (h.x < h.y && h.x > 1e-3 && h.x < t) { t = h.x; id = METAL; vec2 q = ro.xz + rd.xz * t - foot; n = vec3(q.x, 0., q.y) / .05; }
  h = meet(roundSpan(ro.xz - BALL_AT, rd.xz, .035), slab(ro.y, rd.y, 0., BEAM_Y - BALL_R * .93));
  if (h.x < h.y && h.x > 1e-3 && h.x < t) { t = h.x; id = METAL; vec2 q = ro.xz + rd.xz * t - BALL_AT; n = vec3(q.x, 0., q.y) / .035; }

  int body = SKY;
  h = prismSpan(ro, rd);
  if (h.x < h.y && h.x > 1e-3 && h.x < t) { t = h.x; body = PRISM_A; }
  h = prismSpan(flipX(ro), flipX(rd));
  if (h.x < h.y && h.x > 1e-3 && h.x < t) { t = h.x; body = PRISM_B; }
  h = lensSpan(ro, rd);
  if (h.x < h.y && h.x > 1e-3 && h.x < t) { t = h.x; body = LENS_GLASS; }
  h = ballSpan(ro, rd);
  if (h.x < h.y && h.x > 1e-3 && h.x < t) { t = h.x; body = BALL_GLASS; }
  if (body != SKY) { id = body; n = glassNormal(body, ro + rd * t); }
  return id;
}

float schlick(float cosine, float f0) { return f0 + (1. - f0) * pow(1. - clamp(cosine, 0., 1.), 5.); }

// Страховка: один пиксель NaN или Inf уменьшенные копии кадра растянули бы в чёрный квадрат
vec4 safe(vec4 c) {
  return any(isnan(c)) || any(isinf(c)) ? vec4(0.) : clamp(c, vec4(0.), vec4(16., 16., 16., 1.));
}

// Мягкая тень вокруг основания стоящих предметов
float grounded(vec2 p) {
  vec2 q = vec2(-abs(p.x), p.y);
  float prismD = max(max(dot(q, FACE_IN) - FACE_D.x, dot(q, FACE_BASE) - FACE_D.y), dot(q, FACE_OUT) - FACE_D.z);
  vec2 m = p - MIRROR_AT;
  vec2 b = abs(vec2(dot(m, vec2(-MIRROR_N.y, MIRROR_N.x)), dot(m, MIRROR_N) + MIRROR_DEPTH * .5)) - vec2(MIRROR_R * .7, MIRROR_DEPTH * .5);
  float mirrorD = length(max(b, 0.));
  vec2 l = abs(vec2(p.x, p.y - LENS_C)) - vec2(LENS_HALF * .7, LENS_WIDTH);
  float lensD = length(max(l, 0.));
  float d = max(0., min(min(prismD, mirrorD), min(lensD, distance(p, BALL_AT) - .035)));
  return 1. - .7 * exp(-d * 5.);
}

// Свет расходящегося конуса на столе и на экране
float spot(vec2 p, float y) {
  vec2 q = p - BALL_AT;
  float s = dot(q, OUT_DIR);
  if (s < .3) return 0.;
  float radius = (s - FOCUS) * SPREAD * 1.05 + .05;
  return gauss(length(vec2(dot(q, vec2(-OUT_DIR.y, OUT_DIR.x)), y - BEAM_Y)) / radius) / (1. + radius * radius * .4) * lit(AT_BALL + s);
}

// Ледяное стекло: холодное освещение, мягкая сетка окна в отражениях и узор каустики на столе.
float windowStripe(float x, float edge) {
  return smoothstep(0., edge, abs(fract(x) - .5));
}

vec3 skyTone(float y) {
  return mix(vec3(1.16, 1.44, 1.62), vec3(.15, .55, 1.18), smoothstep(-.15, .85, y));
}

vec3 dayStudio(vec3 d) {
  vec2 uv = vec2(atan(d.x, d.z), d.y);
  float panes = windowStripe(uv.x * 2.7 + .29, .035) * windowStripe(uv.y * 1.95 + .21, .07);
  float facing = pow(abs(dot(d, normalize(vec3(.77, .15, -.6)))), 3.);
  vec3 high = skyTone(d.y);
  return studio(d) * 1.8 + high * (.07 + .79 * facing * panes + .16 * smoothstep(.18, .69, d.y));
}

vec3 baseWall(vec3 p) {
  return mix(vec3(.37, .63, .86), vec3(.75, 1.03, 1.5), smoothstep(-.1, 5., p.y));
}

vec3 environment(vec3 rd, bool transmitted) {
  vec3 sky = skyTone(rd.y);
  float panes = windowStripe(atan(rd.x, rd.z) * 2.1, .07) * windowStripe(rd.y * 2.4, .08);
  // В преломлении чуть отчётливее читается оконная сетка; прямой фон остаётся прежним.
  float contrast = transmitted ? .26 : .14;
  return sky * (.92 + .07 * sin(rd.z * 7.)) * (1. - contrast + contrast * panes);
}

// Каустика: сеть светлых прожилок на границах подвижных ячеек. Время — путь луча, отдельные часы не нужны
float cells(vec2 p) {
  // Точки держатся у середины ячеек, поэтому хватает четырёх ближайших
  vec2 cell = floor(p - .5), at = p - cell;
  float close = 8.;
  for (int k = 0; k < 4; k++) {
    vec2 shift = vec2(k % 2, k / 2), id = cell + shift;
    vec2 random = fract(sin(vec2(dot(id, vec2(127.1, 311.7)), dot(id, vec2(269.5, 183.3)))) * 43758.5453);
    vec2 away = shift + .5 + .34 * sin(front * .42 + 6.2832 * random) - at;
    close = min(close, dot(away, away));
  }
  return close;
}

float caustics(vec2 p) {
  p += .22 * vec2(sin(p.y * 1.7 + front * .2), cos(p.x * 1.4 - front * .17));
  float web = cells(p);
  // Слабому устройству хватает одного слоя
  if (bounces > 6) web = min(web, cells(p * 1.22 + vec2(3.7, 1.9)));
  return smoothstep(.12, .62, web);
}

vec3 litDesk(vec2 p) {
  vec2 q = mat2(.84, -.5426, .5426, .84) * p;
  float fade = smoothstep(7., 24., length(p));
  float skylight = windowStripe(q.x * .246 + .1, .097) * windowStripe(q.y * .17 - .23, .074);
  float stripes = smoothstep(-.62, .82, sin(q.x * 1.37 + .7));
  float glass = exp(-abs(p.y - .38) * .6);
  float shimmer = fade < 1. ? caustics(p * 1.5) * .62 * (1. - .75 * glass) * (1. - fade) : 0.;
  vec3 c = mix(vec3(.058, .17, .34), vec3(.33, .69, 1.04), .23 + .6 * stripes);
  c += vec3(.37, .44, .49) * (skylight * (.17 + .71 * stripes) + shimmer);
  c += vec3(.095, .135, .18) * smoothstep(0., 3.2, abs(p.y));
  return mix(c, skyTone(0.) * .83, fade);
}

// Края стены растворяются в окружении. К концу интро стена сплошная
float solid(vec3 p) {
  float side = abs(dot(p.xz - SCREEN_AT, vec2(-OUT_DIR.y, OUT_DIR.x)));
  // У стола стена тоже прозрачна: иначе между ними виден жёсткий край
  return mix((1. - smoothstep(.8, 6.5, side)) * (1. - smoothstep(1.2, 5.6, p.y)) * smoothstep(0., 2., p.y), 1., min(1., glow * 2.));
}

vec3 screen(vec3 p) {
  float across = length(vec2(dot(p.xz - SCREEN_AT, vec2(-OUT_DIR.y, OUT_DIR.x)), p.y - BEAM_Y));
  float wide = gauss(across / mix(.7, 3.2, glow));
  float level = .012 + spot(p.xz, p.y) * .75 * (1. - glow) + glow * (.62 + 1.1 * wide);
  vec3 wall = vec3(.965, .98, 1.) * level * lit(AT_SCREEN - 1.) + .006;
  return wall + baseWall(p) * (1. - glow);
}

// 1 у стены, 0 вдали: доля, на которую стол к концу интро становится стеной
float cove(vec3 p) {
  float shine = max(min(1., glow * 1.5), smoothstep(AT_BALL + .5, AT_SCREEN, front));
  return shine * (1. - smoothstep(.3, 4.5, abs(dot(p.xz - SCREEN_AT, OUT_DIR))));
}

vec3 table(vec3 p, float shade, bool transmittedBase, bool isThroughGlass) {
  vec2 xz = p.xz;
  vec3 base = litDesk(transmittedBase ? xz * 1.65 + vec2(.25, .48) : xz);
  if (transmittedBase) base = mix(base, vec3(dot(base, vec3(.2, .6, .2))) * vec3(.86, .98, 1.06), .38);
  vec2 delta = vec2(.67, .42);
  float castShadow = .48 * grounded(xz - delta * .35) + .32 * grounded(xz - delta * .76) + .20 * grounded(xz - delta);
  // Сквозь прозрачное дно видна поверхность стола, а не тёмная плашка тени под призмой.
  float contact = mix(.115, 1., shade) * (.4 + .60 * castShadow);
  // Тень самого прибора, увиденная сквозь него, делала стекло мутно-серым
  if (isThroughGlass) contact = mix(contact, 1., transmittedBase ? .62 : .7);
  vec3 soft = beams(vec3(p.x, 8., p.z), vec3(0., -1., 0.), FAR, .345);
  float depth = smoothstep(.75, 2.9, abs(p.z + .5));
  vec3 light = base * contact * (.80 + .20 * depth) + soft * .68;
  vec2 q = vec2(abs(p.x) - 4.96, p.z + .48);
  float pool = gauss(length((q - vec2(.65, .28)) * vec2(.86, 1.56)));
  light += vec3(.12, .22, .33) * pool * (.16 + 1.15 * gauss((q.x - .55 + q.y * .38) * 7.));
  light += spot(xz, 0.) * .65;
  // Радуга веера ложится и на стол под ним
  if (front > AT_PRISMOUT && abs(p.z) < 2.) light = light * (1. - .35 * min(1., soft.g * 2.)) + fan(vec3(p.x, 8., p.z), vec3(0., -1., 0.), FAR, .11) * 1.25 * contact;
  if (front < AT_BALL) return light;
  // Стол плавно переходит в стену без видимого стыка.
  return mix(light, screen(vec3(p.x, max(p.y, .02), p.z)), cove(p));
}

void main() {
  vec2 uv = (2. * gl_FragCoord.xy * cell - resolution) / resolution.y;
  vec3 ro = eye;
  vec3 rd = normalize(view * vec3(uv * lens, 1.));
  // Приборы всегда в фокусе, расплывается только фон
  bool isObject = false, isGlass = false;
  vec3 mirrorSpot = vec3(MIRROR_AT.x, BEAM_Y, MIRROR_AT.y);
  vec3 total = vec3(0.), through = vec3(1.);
  int inside = SKY;
  bool transmittedBase = false;
  bool transmittedGlass = false;
  // Отражения светильников приглушаются в полировке стола.
  float room = 1.;
  float blur = 0., depth = FAR;

  for (int i = 0; i < bounces; i++) {
    float t;
    vec3 n;
    int id;
    if (inside == SKY) {
      id = nearest(ro, rd, t, n);
    } else {
      id = inside;
      t = clamp(glass(inside, ro, rd).y, 0., 8.);
      n = glassNormal(inside, ro + rd * t);
    }
    vec3 light = beams(ro, rd, t, blur);
    // Конус светится сам и ничего не затемняет
    if (inside == SKY && front > AT_BALL) total += through * vec3(1., .985, .95) * cone(ro, rd, t) * 2.4;
    // Луч должен оставаться читаемым в ярком окружении, а не теряться за бликом светлого фона.
    float peak = max(light.r, max(light.g, light.b));
    total += through * light * mix(1.56, 2.62, smoothstep(.45, 1., peak));
    through *= 1. - .94 * smoothstep(.002, .36, peak);
    if (i == 0) {
      isObject = id != SKY && id != TABLE && id != SCREEN;
      isGlass = id >= PRISM_A;
      // Луч висит в воздухе ближе стола: резкость берём по нему, а не по фону за ним
      float flat_ = (BEAM_Y - ro.y) / min(rd.y, -1e-3);
      float weight = clamp(max(light.r, max(light.g, light.b)) * 2.5, 0., 1.);
      depth = mix(min(t, 30.), min(flat_, t), weight);
    }
    vec3 p = ro + rd * t;

    if (id == SKY) {
      vec3 background = (i == 0 || (room > .86 && blur == 0.)) ? environment(rd, transmittedGlass) : dayStudio(rd) * room;
      total += through * background;
      break;
    }
    if (id == TABLE) {
      float shade = grounded(p.xz);
      float fade = exp(-.009 * dot(p.xz - vec2(0., -2.), p.xz - vec2(0., -2.)));
      total += through * table(p, shade, transmittedBase, transmittedGlass);
      transmittedBase = false;
      transmittedGlass = false;
      through *= schlick(-rd.y, .054) * mix(.42, .65, shade) * fade * (1. - cove(p));
      blur = .03 + .02 * float(i);
      room = min(room, .3);
      rd = reflect(rd, vec3(0., 1., 0.));
      ro = p + rd * 1e-3;
    } else if (id == MIRROR_FACE) {
      transmittedGlass = false;
      rd = reflect(rd, n);
      // Едва заметное рассеяние на полировке: пятно там, куда падает луч
      float sheen = smoothstep(-.5, .75, dot(p - mirrorSpot, vec3(-.35, .93, 0.)));
      total += through * (.002 + .075 * sheen * sheen * sheen + .5 * gauss(distance(p, mirrorSpot) / .06) * lit(AT_MIRROR - .2));
      vec2 glassUV = vec2(dot(p - mirrorSpot, vec3(MIRROR_N.y, 0., -MIRROR_N.x)), p.y - BEAM_Y);
      float strip = glassUV.x + glassUV.y * .44;
      float sheenLine = gauss((strip + .34) / .075) + .38 * gauss((strip + .19) / .025);
      total += through * (vec3(.033, .064, .10) + vec3(.114, .129, .15) * sheenLine + .14 * sheen * sheen);
      through *= vec3(.22, .31, .39);
      ro = p + rd * 1e-3;
    } else if (id == METAL) {
      total += through * (dayStudio(reflect(rd, n)) * .82 + .018);
      break;
    } else if (id == SCREEN) {
      float cover = solid(p);
      total += through * screen(p) * cover;
      through *= 1. - cover;
      if (blur == 0.) room = .88;
      ro = p + rd * 2e-3;
      // У самого стыка луч не должен проскочить под стол
      ro.y = max(ro.y, 3e-3);
    } else {
      float index = id == LENS_GLASS ? 1.52 : 1.62;
      if (inside == SKY) {
        float cosine = -dot(rd, n);
        float mirror = schlick(cosine, square((index - 1.) / (index + 1.)));
        vec3 bounce = reflect(rd, n);
        total += through * mirror * (dayStudio(bounce) + beams(p + n * 2e-3, bounce, FAR, 0.));
        float bevel = edges(n, p, id);
        vec3 rim = vec3(.16, .25, .34) + .76 * dayStudio(normalize(bounce + vec3(0., .6, 0.)));
        // Грань раскладывает свет: на фаске переливаются бледные цвета
        rim *= .72 + .56 * (.5 + .5 * cos(6.2832 * (cosine * 1.3 + p.y * .55 + p.x * .3 + vec3(0., .33, .67))));
        total += through * bevel * rim;
        through *= 1. - bevel * .5;
        // Цветной отблеск на стекле появляется при прохождении фронта света.
        if (id == PRISM_A || id == LENS_GLASS || id == PRISM_B) {
          float arrival = id == PRISM_A ? AT_PRISMOUT : (id == LENS_GLASS ? AT_LENSIN : AT_SECONDIN);
          float pulse = lit(arrival) * (.28 + .72 * gauss((front - arrival - FRONT_SOFT) / .64));
          float height = (p.y - BEAM_Y) / .48;
          vec3 spill = mix(vec3(.24, .38, 1.), vec3(1., .34, .12), smoothstep(-.4, .4, p.z - LENS_C));
          total += through * spill * pulse * gauss(height) * (.054 + .7 * bevel);
        }
        through *= 1. - mirror;
        // Сквозь прозрачную грань видна сама среда, а не приглушённый цвет отражённого светильника.
        room = min(room, .95);
        rd = refract(rd, n, 1. / index);
        ro = p + rd * 2e-3 - n * 1e-3;
        inside = id;
      } else {
        through *= exp(-t * vec3(.03, .02, .014));
        total += through * edges(n, p, id) * .15;
        vec3 next = refract(rd, -n, index);
        if (dot(next, next) < .1) {
          rd = reflect(rd, n);
          // Сдвиг внутрь от грани: на скользящем луче погрешность выносила бы точку наружу, и на стекле мерцали бы искры
          ro = p + rd * 1e-3 - n * 1e-3;
        } else {
          through *= 1. - schlick(dot(next, n), square((index - 1.) / (index + 1.)));
          rd = next;
          ro = p + rd * 2e-3;
          transmittedBase = n.y < -.9;
          transmittedGlass = true;
          inside = SKY;
        }
      }
    }
    if (max(through.r, max(through.g, through.b)) < .012) break;
  }

  // Стекло контрастнее и чище стола под ним: иначе прибор сливается с фоном
  if (isGlass) {
    float grey = dot(total, vec3(.3, .59, .11));
    // Радуга внутри прибора и так яркая: ей насыщенность не добавляется
    float vivid = max(total.r, max(total.g, total.b)) - min(total.r, min(total.g, total.b));
    float rich = 1. + .4 * (1. - smoothstep(.5, 1.1, vivid));
    total = max(mix(vec3(grey), total, rich), 0.) * mix(.62, 1.16, smoothstep(.28, .95, grey));
  }

  // Взгляд запутался внутри стекла: там светло, а не темно
  if (inside != SKY) total += through * skyTone(rd.y) * .55;

  float blurry = clamp(abs(1. / max(depth, .1) - 1. / max(focus, .1)) * focus * aperture, 0., 1.);
  colour = safe(vec4(total, isObject ? 0. : blurry));
}`

// Ровные места грубого кадра растягиваются и закрываются глубиной: лучи по второму разу пойдут только на края и прожилки
export const STRETCH_FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D coarse;
out vec4 colour;

const float COARSE_CELL = ${float(COARSE_CELL)};
const float SMOOTH_BEND = .03;

// Яркость, какой её увидит глаз: перепады сравниваются в ней
vec4 seen(vec4 c) { return vec4(sqrt(c.rgb * 1.55 / (1. + c.rgb)), c.a * .3); }

vec4 rough(ivec2 at) { return seen(texelFetch(coarse, clamp(at, ivec2(0), textureSize(coarse, 0) - 1), 0)); }

// Излом яркости вокруг точки грубого кадра. Ровный переход — не излом: его точно передаёт и растянутая картинка
bool isSmooth(ivec2 at) {
  vec4 middle = rough(at) * 2.;
  vec4 bend = abs(rough(at + ivec2(1, 0)) + rough(at - ivec2(1, 0)) - middle);
  bend = max(bend, abs(rough(at + ivec2(0, 1)) + rough(at - ivec2(0, 1)) - middle));
  bend = max(bend, abs(rough(at + ivec2(1, 1)) + rough(at - ivec2(1, 1)) - middle));
  bend = max(bend, abs(rough(at + ivec2(1, -1)) + rough(at - ivec2(1, -1)) - middle));
  return max(max(bend.r, bend.g), max(bend.b, bend.a)) < SMOOTH_BEND;
}

void main() {
  if (!isSmooth(ivec2(gl_FragCoord.xy / COARSE_CELL))) discard;
  colour = textureLod(coarse, gl_FragCoord.xy / COARSE_CELL / vec2(textureSize(coarse, 0)), 0.);
}`

// Последний проход: глубина резкости, лёгкий ореол, сглаживание краёв, тон и дизеринг против полос в тёмных градиентах
export const FINISH_FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D scene;
uniform vec2 resolution;
uniform float glow;
uniform int taps;
uniform float seed;
uniform float settle;
out vec4 colour;

const float MAX_BLUR = .0065;

// Сжатие яркости отдельно от гаммы: сглаживанию хватает первого, а дорогая степень считается один раз на точку
vec3 squash(vec3 c) {
  c = max(c, 0.) * 1.55;
  return c * (1. + c * .12) / (1. + c);
}

vec3 tone(vec3 c) { return pow(squash(c), vec3(1. / 2.2)); }

float luma(vec3 c) { return sqrt(dot(c, vec3(.3, .59, .11))); }

void main() {
  vec2 uv = gl_FragCoord.xy / resolution;
  vec2 pixel = 1. / resolution;
  vec4 middle = textureLod(scene, uv, 0.);
  vec3 light;

  // Размытие берётся у самой точки: чужое с соседнего фона смазывало бы края стекла
  float reach = middle.a;
  vec3 darkest = middle.rgb, brightest = middle.rgb;
  for (int i = 0; i < 4; i++) {
    vec4 around = textureLod(scene, uv + vec2(i < 2 ? -1. : 1., i % 2 == 0 ? -1. : 1.) * MAX_BLUR * .5, 2.);
    darkest = min(darkest, around.rgb);
    brightest = max(brightest, around.rgb);
  }
  // На ровном фоне размытие ничего не меняет, а стоит дороже всего остального прохода
  vec3 uneven = brightest - darkest - brightest * .03 - .0004;
  float radius = reach * MAX_BLUR * max(resolution.x, resolution.y);
  if (radius > 1.2 && max(uneven.r, max(uneven.g, uneven.b)) > 0.) {
    float turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * 6.2831853;
    vec3 sum = middle.rgb;
    float weight = 1.;
    for (int i = 0; i < taps; i++) {
      float share = sqrt((float(i) + .5) / float(taps));
      float angle = float(i) * 2.3999632 + turn;
      vec4 tap = textureLod(scene, uv + vec2(cos(angle), sin(angle)) * share * radius * pixel, clamp(log2(radius * .25), 0., 2.));
      float w = smoothstep(share - .25, share + .05, tap.a / max(reach, 1e-3));
      sum += tap.rgb * w;
      weight += w;
    }
    light = squash(sum / weight);
  } else {
    // Сглаживание вдоль края, как в FXAA
    vec3 a = squash(textureLod(scene, uv + pixel * vec2(-1., -1.), 0.).rgb), b = squash(textureLod(scene, uv + pixel * vec2(1., -1.), 0.).rgb);
    vec3 c = squash(textureLod(scene, uv + pixel * vec2(-1., 1.), 0.).rgb), d = squash(textureLod(scene, uv + pixel, 0.).rgb);
    light = squash(middle.rgb);
    float la = luma(a), lb = luma(b), lc = luma(c), ld = luma(d), lm = luma(light);
    float low = min(lm, min(min(la, lb), min(lc, ld))), high = max(lm, max(max(la, lb), max(lc, ld)));
    if (high - low > .02 + high * .06) {
      vec2 dir = vec2(-((la + lb) - (lc + ld)), (la + lc) - (lb + ld));
      dir = clamp(dir / (min(abs(dir.x), abs(dir.y)) + .02), -4., 4.) * pixel;
      vec3 close = .5 * (squash(textureLod(scene, uv - dir / 6., 0.).rgb) + squash(textureLod(scene, uv + dir / 6., 0.).rgb));
      vec3 wide = .5 * close + .25 * (squash(textureLod(scene, uv - dir * .5, 0.).rgb) + squash(textureLod(scene, uv + dir * .5, 0.).rgb));
      float lw = luma(wide);
      light = lw < low || lw > high ? close : wide;
    }
  }
  light = pow(light, vec3(1. / 2.2));

  vec3 halo = textureLod(scene, uv, 4.).rgb * .55 + textureLod(scene, uv, 5.5).rgb * .45;
  light += tone(halo * .05) * tone(halo * .05) * (1. - light);
  vec2 edge = uv - .5;
  light *= 1. - dot(edge, edge) * .22 * (1. - glow);
  // Последний кадр повторяет градиенты CSS-фона игры в NatureOfLightScene.vue.
  if (settle > 0.) {
    vec3 ice = mix(vec3(234., 245., 251.) / 255., vec3(174., 205., 221.) / 255., clamp(length(edge) / .7071, 0., 1.));
    ice = mix(ice, vec3(1.), .34 * max(0., 1. - length((uv - vec2(.86, .13)) / vec2(.45, .28))));
    ice = mix(ice, vec3(1.), .52 * max(0., 1. - length((uv - vec2(.15, .89)) / vec2(.52, .25))));
    light = mix(light, ice, settle);
  }
  // Зерно меняется от кадра к кадру: гасит полосы в тёмных градиентах и переживает сжатие
  vec3 q = fract(vec3(gl_FragCoord.xyx + seed * vec3(5.588, 11.13, 7.77)) * .1031);
  q += dot(q, q.yzx + 33.33);
  float a1 = fract((q.x + q.y) * q.z), a2 = fract((q.x + q.z) * q.y);
  colour = vec4(light + (a1 + a2 - 1.) * mix(2.2, 1., glow) * (1. - settle) / 255., 1.);
}`
