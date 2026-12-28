// Уровень детализации подставляется при сборке: OCTAVES — слои облачков в кристалле, TAPS — выборки размытия
export type Detail = { octaves: number; taps: number }
export const withDetail = (source: string, { octaves, taps }: Detail) => source.replace('precision highp float;', `precision highp float;\nprecision highp sampler2D;\n#define OCTAVES ${octaves}\n#define TAPS ${taps}`)

// Фон — снимок лаборатории из Blender, наложенный на стол и стену; свет и отражения — панорама оттуда же
const COMMON = `#version 300 es
precision highp float;
uniform sampler2D plate, around;
uniform vec3 eye;
uniform float shift;      // сдвиг света при ускоренной съёмке
const float PI = 3.14159265;
vec3 linear(vec3 c, float gain) { return pow(c, vec3(2.2)) * gain; }
vec3 env(vec3 d, float lod) {
  float a = atan(d.x, d.y) + shift;
  return linear(textureLod(around, vec2(.5 + a / (2. * PI), .5 + asin(clamp(d.z, -1., 1.)) / PI), lod).rgb, 16.);
}
vec3 room(vec3 from, vec3 d, float lod) {
  float down = d.z < -1e-4 ? -from.z / d.z : 1e5;
  float back = d.y > 1e-4 ? (17. - from.y) / d.y : 1e5;
  if (min(down, back) > 9e4) return env(d, 2.);
  vec3 p = from + d * min(down, back) - vec3(0., -26., 11.);
  float z = dot(p, vec3(0., .99570, -.09262));
  vec2 at = vec2(p.x, dot(p, vec3(0., .09262, .99570))) / max(z, .1) / vec2(1., .75);
  float inside = (1. - smoothstep(.9, 1., max(abs(at.x), abs(at.y)))) * step(.1, z);
  return mix(env(d, 3.), linear(textureLod(plate, at * .5 + .5, lod).rgb, 4.), inside);
}
`
export const SCREEN_VERTEX = `#version 300 es
out vec2 at;
void main() { at = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.); gl_Position = vec4(at, 1., 1.); }`

export const ROOM_FRAGMENT = COMMON + `
in vec2 at;
uniform vec3 right, up, ahead;
uniform float lod;
out vec4 color;
void main() {
  vec3 d = normalize(ahead + right * at.x + up * at.y);
  vec3 c = room(eye, d, lod);
  // Тень чашки на столе и тёмное дно под раствором
  if (d.z < 0.) { float r = length((eye - d * (eye.z / d.z)).xy); c *= mix(.42, 1., smoothstep(8.8, 11.6, r));
    // Отражения ламп на столе не спорят с чашкой
    float glare = max(c.r, max(c.g, c.b)); c *= mix(1., .16 / max(glare, .16) + .12 * step(.16, glare), 1. - smoothstep(2., 8., (eye - d * (eye.z / d.z)).y)); }
  color = vec4(c, 1.);
}`

export const CRYSTAL_VERTEX = `#version 300 es
layout(location=0) in vec3 place;
layout(location=1) in vec3 normal;
layout(location=2) in float rim;
uniform mat4 view;
uniform vec4 body;        // место на дне и размер
out vec3 p, local;
flat out vec3 n;
out float edge;
void main() {
  p = body.xyz + place * body.w; local = place + body.xyz; n = normal; edge = rim * body.w;
  gl_Position = view * vec4(p, 1.);
}`

// Дальние грани: нормаль и расстояние до камеры
export const BACK_FRAGMENT = `#version 300 es
precision highp float;
in vec3 p, local; flat in vec3 n; in float edge;
uniform vec3 eye;
out vec4 color;
void main() { color = vec4(n * .5 + .5, clamp(length(p - eye) / 64., .004, 1.)); }`

export const CRYSTAL_FRAGMENT = COMMON + `
in vec3 p, local; flat in vec3 n; in float edge;
uniform sampler2D backs, behind;
uniform mat4 view;
uniform float level, mirrored, size;
uniform vec3 centre;
out vec4 color;
float hash(vec3 q) { q = fract(q * .3183099 + .1); q *= 17.; return fract(q.x * q.y * q.z * (q.x + q.y + q.z)); }
float noise(vec3 q) {
  vec3 i = floor(q), f = fract(q); f = f * f * (3. - 2. * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float cloud(vec3 q) {
  float sum = 0., all = 0., weight = .5;
  for (int i = 0; i < OCTAVES; i++) { sum += noise(q) * weight; all += weight; weight *= .54; q *= 2.1; }
  return sum / all;
}
vec2 screen(vec3 q) { vec4 c = view * vec4(q, 1.); return c.xy / max(c.w, .01) * .5 + .5; }
// Что видно по лучу за кристаллом: уже нарисованный кадр, а за его краем — панорама
vec3 beyond(vec3 q, vec3 d) {
  vec2 at = screen(q + d * 7.);
  vec2 side = min(at, 1. - at);
  float inside = smoothstep(0., .08, min(side.x, side.y)) * step(.0, dot(d, normalize(q - eye)) - .3) * (1. - mirrored);
  return mix(env(d, 1.), textureLod(behind, clamp(at, .002, .998), 0.).rgb, inside);
}
void main() {
  if (mirrored > .5 && p.z < level) discard;
  vec3 v = normalize(p - eye);
  // В растворе грани почти не видны: показатели преломления близки
  float wet = 1. - smoothstep(level - .015, level + .015, p.z);
  float ior = mix(1.456, 1.12, wet);
  vec3 in1 = refract(v, n, 1. / ior);
  vec4 far = mirrored > .5 ? vec4(0.) : texture(backs, screen(p));
  float thick = far.a > 0. ? max(far.a * 64. - length(p - eye), 0.) : size;
  vec3 q = p + in1 * thick;
  vec4 there = mirrored > .5 ? vec4(0.) : texture(backs, screen(q));
  if (there.a > 0.) far = there;
  vec3 m = far.a > 0. ? normalize(far.xyz * 2. - 1.) : -n;
  vec3 out1 = refract(in1, -m, ior);
  vec3 through;
  if (dot(out1, out1) > .01) through = beyond(q, out1) * (1. - pow(1. - clamp(dot(in1, m), 0., 1.), 5.));
  else {
    // Полное внутреннее отражение: луч уходит к другой грани, её и ищем в том же снимке
    vec3 in2 = reflect(in1, -m), q2 = q + in2 * size * .9;
    vec4 next = mirrored > .5 ? vec4(0.) : texture(backs, screen(q2));
    vec3 m2 = next.a > 0. ? normalize(next.xyz * 2. - 1.) : normalize(in2 + vec3(0., 0., .35));
    if (dot(m2, in2) < 0.) m2 = reflect(m2, in2);
    vec3 out2 = refract(in2, -m2, ior);
    through = dot(out2, out2) > .01 ? env(out2, 1.5) : env(reflect(in2, -m2), 2.5) * .9;
    through += vec3(.014, .019, .03);
  }
  // Вплотную к грани снимок слишком крупный: яркие лампы дали бы рваные пятна
  through = mix(through, min(through, vec3(.2, .24, .3)), 1. - smoothstep(2., 4., length(p - eye)));
  float facing = clamp(dot(-v, n), 0., 1.);
  float f0 = mix(.036, .006, wet);
  float shine = f0 + (1. - f0) * pow(1. - facing, 5.);
  vec3 c = mix(through * vec3(.97, .985, 1.), env(reflect(v, n), .5), shine);
  // Включения и мельчайшие неровности настоящего кристалла
  vec3 sky = env(normalize(n + vec3(0., 0., .6)), 6.);
  float milk = .16 * (1. - smoothstep(.6, 1.6, size));
  if (mirrored > .5) milk += .3 * noise(local * 2.3);
  else milk += smoothstep(.38, .72, cloud(local * 2.3 + in1 * .35)) * .55 + smoothstep(.45, .75, cloud((p + in1 * thick * .5) * 1.9 + 7.)) * .45;
  c = mix(c, sky * .7 + vec3(.17, .185, .215) * (.75 + .5 * max(n.z, 0.)), milk * .8 * (1. - .25 * wet));
  // Скруглённое ребро ловит свет окружения
  float bevel = 1. - smoothstep(.0, max(.012 * size, fwidth(edge) * 1.2), edge);
  vec3 bent = normalize(n + normalize(p - centre) * .8);
  c = mix(c, env(reflect(v, bent), 2.) + .06, bevel * mix(.55, .2, wet));
  // Лампа, отражённая целой гранью, засветила бы раствор
  if (mirrored > .5) c = min(c, vec3(.2, .23, .28));
  color = vec4(c, 1.);
}`

export const GLASS_VERTEX = `#version 300 es
layout(location=0) in vec3 place;
layout(location=1) in vec3 normal;
uniform mat4 view;
uniform vec4 body;
out vec3 p, n;
void main() { p = body.xyz + place * body.w; n = normal; gl_Position = view * vec4(p, 1.); }`

export const GLASS_FRAGMENT = COMMON + `
in vec3 p, n;
uniform sampler2D behind;
uniform vec2 canvas;
uniform vec3 tint;        // вид края, насколько преломляет, контровой свет
out vec4 color;
void main() {
  vec3 v = normalize(p - eye), m = normalize(n);
  if (dot(m, v) > 0.) m = -m;
  float facing = clamp(dot(-v, m), 0., 1.);
  float shine = .05 + .95 * pow(1. - facing, mix(2.2, 4., tint.x));
  vec3 bend = refract(v, m, 1. / 1.33) - v;
  vec2 at = gl_FragCoord.xy / canvas + vec2(bend.x, bend.z) * tint.y;
  vec3 through = textureLod(behind, clamp(at, .002, .998), 0.).rgb * mix(1., .6, (1. - facing) * (1. - facing));
  vec3 c = mix(through, env(reflect(v, m), 1.), shine);
  // Тонкое стекло и капля читаются по светлому краю, как в контровом свете
  c += vec3(.5, .58, .7) * tint.z * smoothstep(.55, .95, 1. - facing);
  color = vec4(c, 1.);
}`

export const LIQUID_VERTEX = `#version 300 es
layout(location=0) in vec2 place;
uniform mat4 view;
uniform float level;
out vec3 p;
void main() { p = vec3(place, level); gl_Position = view * vec4(p, 1.); }`

export const LIQUID_FRAGMENT = COMMON + `
in vec3 p;
uniform sampler2D mirror, behind;
uniform vec2 canvas;
uniform vec4 ripple;      // место капли, время после касания, сила
out vec4 color;
void main() {
  vec3 v = normalize(p - eye);
  vec2 away = p.xy - ripple.xy;
  float r = length(away) + 1e-3, front = ripple.z * 7.;
  // Пакет волн расходится от капли и затухает
  // pow от отрицательного числа не определён: на Metal это чёрные пятна
  float k = (r - front * .62) / (.6 + front * .3);
  float slope = ripple.w * sin((r - front) * 6.) * exp(-k * k) / (1. + r * .35);
  float wall = smoothstep(8.7, 9.3, length(p.xy));
  vec3 n = normalize(vec3(-away / r * slope - normalize(p.xy + 1e-3) * wall * wall * .5, 1.));
  float shine = .035 + .965 * pow(1. - clamp(dot(-v, n), 0., 1.), 5.);
  vec2 at = gl_FragCoord.xy / canvas;
  vec4 image = texture(mirror, clamp(vec2(at.x, at.y) + n.xy * .12, .002, .998));
  vec3 up = reflect(v, n); up.z = abs(up.z);
  vec3 c = mix(room(p, up, 2.), image.rgb, image.a);
  vec3 below = textureLod(behind, clamp(at + n.xy * vec2(.05, .05), .002, .998), 0.).rgb * vec3(.93, .97, 1.);
  color = vec4(mix(below, c, min(1., shine * 2.2)), 1.);
}`

// Глубина резкости, тон и переход сквозь грань к фону задания
export const FINAL_FRAGMENT = COMMON + `
in vec2 at;
uniform sampler2D image, depth;
uniform vec4 lens;        // фокус, сила размытия, ближняя и дальняя границы
uniform vec2 canvas;
uniform vec4 game;        // часть снимка для фона задания и доля картинки в кадре
uniform float beyond, flash;
out vec4 color;
float distanceAt(vec2 q) { float z = textureLod(depth, q, 0.).r * 2. - 1.; return 2. * lens.z * lens.w / (lens.w + lens.z - z * (lens.w - lens.z)); }
float circle(float far) { return clamp(abs(1. - lens.x / far) * lens.y, 0., 1.); }
vec3 tone(vec3 x) { x *= flash; return pow(clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.), vec3(1. / 2.2)); }
// Мелкий уровень снимка, растянутый на экран кубическим сплайном: обычное растяжение видно клетками
vec3 soft(vec2 q) {
  vec2 size = vec2(textureSize(plate, 5)), i = floor(q * size - .5), f = q * size - .5 - i, g = 1. - f;
  vec2 w0 = g * g * g / 6., w1 = (4. - 6. * f * f + 3. * f * f * f) / 6., w3 = f * f * f / 6., w2 = 1. - w0 - w1 - w3;
  vec2 low = w0 + w1, high = w2 + w3, a = (i - .5 + w1 / low) / size, b = (i + 1.5 + w3 / high) / size;
  return (textureLod(plate, a, 5.).rgb * low.x + textureLod(plate, vec2(b.x, a.y), 5.).rgb * high.x) * low.y
       + (textureLod(plate, vec2(a.x, b.y), 5.).rgb * low.x + textureLod(plate, b, 5.).rgb * high.x) * high.y;
}
vec3 squeezed(vec2 q) { vec3 c = textureLod(image, q, 0.).rgb; return c / (1. + max(c.r, max(c.g, c.b))); }
// Лесенка на резких рёбрах: усреднение вдоль ребра, найденного по яркости соседей (FXAA)
vec3 crisp(vec2 q) {
  const vec3 LUMA = vec3(.299, .587, .114);
  vec2 px = 1. / canvas;
  vec3 own = squeezed(q);
  float m = dot(own, LUMA), a = dot(squeezed(q + px * vec2(-1, 1)), LUMA), b = dot(squeezed(q + px), LUMA), c = dot(squeezed(q - px), LUMA), d = dot(squeezed(q + px * vec2(1, -1)), LUMA);
  float low = min(m, min(min(a, b), min(c, d))), high = max(m, max(max(a, b), max(c, d)));
  vec3 found = own;
  if (high - low > max(.02, high * .1)) {
    vec2 along = vec2((c + d) - (a + b), (b + d) - (a + c));
    along = clamp(along / (min(abs(along.x), abs(along.y)) + max((a + b + c + d) * .03, .008)), -6., 6.) * px;
    vec3 close = .5 * (squeezed(q - along / 6.) + squeezed(q + along / 6.));
    vec3 wide = close * .5 + .25 * (squeezed(q - along * .5) + squeezed(q + along * .5));
    float light = dot(wide, LUMA);
    found = light < low || light > high ? close : wide;
  }
  return found / max(1. - max(found.r, max(found.g, found.b)), .004);
}
vec3 scene(vec2 q) {
  float own = distanceAt(q), blur = circle(own) * canvas.y * .03;
  if (blur <= .6) return crisp(q);
  vec3 c = textureLod(image, q, 0.).rgb;
  float lod = max(0., log2(blur * .45 * sqrt(14. / float(TAPS)))), all = 1.;
  for (int i = 0; i < TAPS; i++) {
    float a = float(i) * 2.399963, r = sqrt((float(i) + .5) / float(TAPS)) * blur;
    vec2 s = q + vec2(cos(a), sin(a)) * r / canvas;
    float there = distanceAt(s);
    // Резкий передний план не растекается по размытому заднему
    float w = there < own - .6 ? circle(there) + .02 : 1.;
    c += textureLod(image, s, lod).rgb * w; all += w;
  }
  return c / all;
}
void main() {
  vec3 c = vec3(0.);
  if (beyond > 0.) {
    c = linear(soft(vec2(.5, .56) + at * game.xy), 4.) * .42;
    c += vec3(.006, .009, .016);
  }
  if (beyond < 1.) c = mix(scene(at * .5 + .5), c, beyond);
  // Затемнение углов приходит к тому же, что в картинке фона
  vec2 corner = at * mix(vec2(1.), game.zw, beyond);
  c *= 1. - .15 * dot(corner, corner);
  color = vec4(tone(c), 1.);
}`