// Шейдеры сцены. Свет комнаты приходит из снимка Blender, книга, стол и буквы освещаются здесь же
export const VERTEX = `
layout(location = 0) in vec3 position;
layout(location = 1) in vec3 normal;
layout(location = 2) in vec4 surface;
#ifdef LETTER
layout(location = 3) in mat4 place;
layout(location = 7) in vec2 look;
#endif
uniform mat4 viewProjection;
out vec3 P, N;
out vec4 S;
out float shine;
void main() {
#ifdef LETTER
  P = (place * vec4(position, 1.)).xyz;
  N = normalize(mat3(place) * normal);
  S = vec4(position.xy, 4., look.x);
  shine = look.y;
#else
  P = position;
  N = normal;
  S = surface;
  shine = 1.;
#endif
  gl_Position = viewProjection * vec4(P, 1.);
}
`

export const DEPTH = `
void main() {
}
`

export const COMMON = `
uniform vec3 eye;
uniform sampler2D around, front;
uniform float time, dark;
const vec3 LAMP = vec3(6.2, 3.4, 5.4);
vec3 open8(vec3 c) {
  c = pow(c, vec3(2.2));
  return c / max(1. - c, .015) * .25;
}
// Комната как коробка: луч доходит до настоящей стены, поэтому при движении камеры есть глубина
vec3 room(vec3 p, vec3 d, float lod) {
  vec3 lo = vec3(-32., -40., -10.), hi = vec3(32., 34., 30.);
  vec3 t = (mix(lo, hi, step(0., d)) - p) / (sign(d) * max(abs(d), 1e-4));
  float k = min(t.x, min(t.y, t.z));
  vec3 q = normalize(p + d * k - vec3(0., 0., 2.));
  vec3 c = open8(textureLod(around, vec2(.5 + atan(q.x, q.y) / 6.2831853, .5 + asin(clamp(q.z, -1., 1.)) / 3.1415927), lod).rgb);
  if (q.y > .05 && lod < 5.) {
    vec2 u = vec2(q.x / q.y, q.z / q.y / .5625);
    float e = max(abs(u.x), abs(u.y));
    if (e < 1.) {
      c = mix(c, open8(textureLod(front, .5 + .5 * u, lod + 1.6).rgb), smoothstep(1., .86, e));
    }
  }
  return c * mix(1., .26, smoothstep(1.15, 2.2, c.b / max(c.r, .001)));
}
float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * .1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2.*f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
`

export const ROOM_VERTEX = `
out vec2 uv;
void main() {
  uv = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.);
  gl_Position = vec4(uv, .99999, 1.);
}
`

export const ROOM = `
in vec2 uv;
out vec4 color;
uniform vec3 right, up, forward;
uniform vec2 lens;
uniform float blur;
void main() {
  vec3 d = normalize(forward + right * uv.x * lens.x + up * uv.y * lens.y);
  // Мягкая глубина резкости: диск из нескольких проб
  vec3 c = vec3(0.);
  float a = hash(gl_FragCoord.xy) * 6.28;
  for (int i = 0; i < ROOM_TAPS; i++) {
    float r = sqrt((float(i) + .5) / float(ROOM_TAPS)) * blur;
    float w = a + float(i) * 2.39996;
    c += min(room(eye, normalize(d + right * cos(w) * r + up * sin(w) * r), 2.), vec3(9.));
  }
  color = vec4(c / float(ROOM_TAPS) * 1.25 * (1. - dark), .6);
}
`

export const SURFACE = `
in vec3 P, N;
in vec4 S;
in float shine;
out vec4 color;
// На телефоне обычная точность выборки низкая: по карте теней пошла бы рябь
uniform highp sampler2D shadow, mirror;
uniform sampler2D print, wood, cloth, weave, stamp, titles;
uniform mat4 lampView;
uniform vec2 screen;
uniform bool reflected;
uniform vec4 letters[6];
uniform vec3 ahead;
uniform vec4 foot;
uniform float opened, focus;
const vec3 WARM = vec3(1., .70, .40), PAPER = vec3(.96, .915, .825);
// Поворот на золотой угол вместо синусов в каждой пробе
const mat2 TURN = mat2(-.73737, .67549, -.67549, -.73737);
float lit(vec3 p, vec3 n) {
  vec4 q = lampView * vec4(p + n * .018, 1.);
  vec3 s = q.xyz / q.w * .5 + .5;
  if (s.x < 0. || s.x > 1. || s.y < 0. || s.y > 1.) return 1.;
  float a = fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584)))) * 6.2832, block = 0., n0 = 0.;
  float bias = .00045;
  vec2 o = vec2(cos(a), sin(a));
  for (int i = 0; i < BLOCKERS; i++, o = TURN * o) {
    float r = sqrt((float(i) + .5) / float(BLOCKERS)) * .045;
    float d = texture(shadow, s.xy + o * r).r;
    if (d < s.z - bias) {
      block += d;
      n0++;
    }
  }
  if (n0 < .5) return 1.;
  if (n0 > float(BLOCKERS) - .5 && block / n0 < s.z - .03) return 0.;
  // Размер полутени растёт с расстоянием до предмета, как у настоящей лампы
  float near = 2.2, far = 16.;
  float zr = near * far / (far - s.z * (far - near)), zb = near * far / (far - block / n0 * (far - near));
  float size = clamp((zr - zb) / zb * .36, .0012, .05), sum = 0.;
  for (int i = 0; i < TAPS; i++, o = TURN * o) {
    float r = sqrt((float(i) + .5) / float(TAPS)) * size;
    sum += step(s.z - bias - size * .012, texture(shadow, s.xy + o * r).r);
  }
  return sum / float(TAPS);
}
float ggx(float nh, float r) {
  float a = r * r;
  a *= a;
  float d = nh * nh * (a - 1.) + 1.;
  return a / (3.1416 * d * d);
}
vec3 bump(vec3 n, vec3 p, vec2 uv, float h) {
  vec3 px = dFdx(p), py = dFdy(p);
  float hx = dFdx(h), hy = dFdy(h);
  vec3 r1 = cross(py, n), r2 = cross(n, px);
  float d = dot(px, r1);
  return normalize(abs(d) * n - sign(d) * (hx * r1 + hy * r2));
}
float box(vec2 p, vec2 c, vec2 h, float r) {
  vec2 q = abs(p - c) - h + r;
  return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r;
}
void main() {
  // Номера — в sheet.ts. Программа собирается отдельно для каждого материала, лишние ветки в неё не попадают
  const int m = MATERIAL;
  if (reflected && P.z < -.05) discard;
  vec3 v = normalize(eye - P), g = normalize(N);
  bool verso = dot(g, v) < 0.;
  vec3 n = verso ? -g : g;
  vec3 base = PAPER;
  float rough = .85, metal = 0., ao = 1., thin = 0., spec = .35;
  vec3 extra = vec3(0.);
  if (m == 0) {
    vec2 uv = vec2(verso ? .5 - S.x * .5 : .5 + S.x * .5, S.y);
    vec2 q = vec2(S.x * 2.28, S.y * 3.23);
    float ink = texture(print, uv).r;
    float near = clamp(1. - fwidth(q.y) * 60., 0., 1.), fiber = .5;
    if (near > 0.) fiber = noise(q * vec2(46., 60.)) * .5 + noise(q * 150.) * .5;
    base *= .98 + .03 * fiber * near;
    base *= mix(vec3(1.), vec3(.965, .93, .87), smoothstep(.75, 1., max(S.x, abs(S.y * 2. - 1.))) * .7);
    n = bump(n, P, q, (fiber - .5) * .00035 * near + .004 * noise(q * 2.3));
    base = mix(base, vec3(.045, .032, .025), min((1. - ink) * 1.35, .94));
    float gutter = S.x * 2.28;
    ao = mix(1., .34 + .66 * smoothstep(-.02, .5, gutter), opened);
    thin = S.w;
  } else if (m == 1) {
    // Обрез: сотни тонких листов, вдаль линии сливаются в ровный тон
    float wave = .35 * noise(vec2(S.x * .9, S.y * 3.)) + .12 * noise(vec2(S.x * 5., S.y * 20.)), l = (S.y + wave * .02) * 150.;
    float fade = clamp(1. - fwidth(l) * .75, 0., 1.);
    float a = noise(vec2(l, S.x * .35)), b = noise(vec2(l * 2.7 + 9., S.x * .8)), c = noise(vec2(S.y * 11., S.x * .12));
    float line = mix(.5, a * .65 + b * .35, fade);
    base = vec3(.80, .715, .57) * (.66 + .50 * line + .16 * c);
    n = bump(n, P, S.xy, (line - .5) * .0045);
    ao = mix(.62, 1., smoothstep(0., .16, S.y)) * mix(1., mix(.3, 1., smoothstep(0., .5, S.x)), opened * step(S.x, 2.3));
    rough = .92;
  } else if (m == 2) {
    vec2 q = abs(g.z) > .6 || S.w > .5 ? P.xy : P.xz + P.y;
    if ((S.w > .5 && S.w < 1.5)) q = S.xy * vec2(2.35, 3.37);
    if (S.w > 1.5) q = S.xy * vec2(.8, 3.37);
    float w = texture(cloth, q * .95).r;
    vec3 nn = texture(weave, q * 1.15).xyz * 2. - 1.;
    base = mix(vec3(.016, .026, .050), vec3(.050, .074, .120), smoothstep(.12, .55, w));
    n = bump(n, P, q, (w - .35) * .010 + (nn.x + nn.y) * .0015);
    rough = .78;
    spec = .25;
    // Ткань светлеет у самого края взгляда
    extra += vec3(.05, .08, .14) * pow(1. - max(dot(n, v), 0.), 4.) * .5;
    float mask = (S.w > .5 && S.w < 1.5) ? texture(stamp, vec2(S.x * .86, S.y)).r : S.w > 1.5 ? texture(stamp, vec2(.86 + S.x * .14, S.y)).r : 0.;
    if (mask > .02) {
      float worn = smoothstep(.12, .4, w + noise(q * 9.) * .25);
      mask *= mix(.96, 1., worn);
      base = mix(base, vec3(.95, .66, .30), mask);
      metal = mask;
      rough = mix(rough, .34, mask);
      n = normalize(mix(n, verso ? -g : g, mask * .85));
    }
  } else if (m == 3) {
    base = vec3(.42, .35, .27) * (.93 + .1 * noise(P.xy * 30.));
  } else if (m == 4) {
    float k = S.w;
    base = mix(vec3(.045, .032, .025), vec3(1., .60, .19), k);
    metal = smoothstep(.1, .8, k);
    rough = mix(.8, .27, k);
    spec = .4;
    n = bump(n, P, S.xy, (noise(S.xy * 26.) + .5 * noise(S.xy * 70.)) * .0007 * k * clamp(1.4 - fwidth(S.x) * 60., 0., 1.));
  } else if (m == 6) {
    vec2 q = abs(g.x) > .6 ? P.yz : abs(g.y) > .6 ? P.xz : P.yx;
    base = pow(texture(wood, (abs(g.y) > .6 ? q : q.yx).yx * vec2(.16, .10) + .2).rgb, vec3(1.35)) * vec3(.95, .80, .70);
    rough = .46;
    ao = mix(.8, .2, S.w);
    spec = .4;
  } else if (m == 7) {
    // Корешки: тиснёная кожа с валиками и цветными наклейками или гладкая ткань
    int c = int(S.w + .001), book = int(fract(S.w + .001) * 100.);
    float own = float(book) / 40.;
    vec3 dye[6] = vec3[6](vec3(.17, .022, .016), vec3(.018, .034, .080), vec3(.016, .056, .032), vec3(.21, .080, .026), vec3(.070, .028, .016), vec3(.26, .19, .11));
    vec3 patch0[3] = vec3[3](vec3(.022, .014, .012), vec3(.15, .018, .014), vec3(.014, .040, .026));
    bool leather = c < 5;
    float y = S.y, x = .5 - .5 * cos(3.14159 * S.x), side = abs(x - .5), hub = 1.;
    for (int i = 0; i < 5; i++) hub = min(hub, abs(y - (i == 0 ? .12 : i == 1 ? .28 : i == 2 ? .46 : i == 3 ? .64 : .82)));
    float grain = noise(P.yz * 95.) * .5 + noise(P.yz * 210.) * .5, stain = noise(P.yz * vec2(9., 3.5) + own * 30.), thread = texture(cloth, P.yz * 1.6).r;
    base = dye[c] * (.75 + .5 * own) * (leather ? .82 + .16 * grain + .22 * stain : .55 + .9 * thread);
    // Кожа вытерта там, где её касаются: на валиках, кромках и по краям корешка
    float worn = smoothstep(.62, 1.1, stain * .6 + grain * .25 + (leather ? .4 * smoothstep(.007, .0, hub) : 0.) + .35 * smoothstep(.975, 1., y) + .3 * smoothstep(.41, .49, side));
    base = mix(base, base * 1.9 + vec3(.055, .034, .018), worn * .6);
    rough = leather ? .50 + .16 * grain : .85;
    spec = leather ? .26 : .12;
    n = bump(n, P, P.yz, leather ? (grain - .5) * .0009 : (thread - .35) * .004);
    float gold = 0.;
    if (leather) {
      gold = smoothstep(.0030, .0016, abs(hub - .018)) + .8 * smoothstep(.0020, .0010, abs(hub - .024));
      gold = max(gold, smoothstep(.0035, .002, abs(y - .035)) + smoothstep(.0035, .002, abs(y - .955)));
    } else {
      gold = smoothstep(.0035, .002, min(abs(y - .06), abs(y - .94)));
    }
    // Название — на верхней наклейке, автор — на нижней
    bool top = y > .55;
    float cell = (y - (top ? .73 : .37)) / .108 + .5;
    if (cell > 0. && cell < 1. && side < .47) {
      if (leather) base = mix(base, patch0[book % 3] * (.8 + .4 * grain), .94);
      int name = (book * 7 + c * 5) % 12;
      vec2 at = vec2((float(name % 4) + clamp((x - .5) * 1.06 + .5, .02, .98)) / 4., 1. - (float(name / 4 + (top ? 0 : 3)) + 1. - cell) / 6.);
      gold = max(gold, texture(titles, at).r * 1.1);
    }
    gold = clamp(gold, 0., 1.) * mix(1., .5, worn) * (.85 + .15 * smoothstep(.25, .5, grain));
    base = mix(base, vec3(.95, .64, .27), gold);
    metal = gold;
    rough = mix(rough, .33, gold);
    // Книги стоят вплотную: между ними и под полкой темно
    ao = mix(.12, 1., smoothstep(.5, .36, side)) * mix(.45, 1., smoothstep(1., .84, y)) * mix(.6, 1., smoothstep(0., .05, y));
    if (leather) ao *= mix(.7, 1., min(1., smoothstep(.010, .020, hub) + smoothstep(.009, .004, hub)));
  } else {
    vec2 q = P.yx * vec2(.105, .07) + vec2(.33, .1);
    base = pow(texture(wood, q).rgb, vec3(1.55));
    base = mix(vec3(dot(base, vec3(.3, .6, .1))), base, .72) * vec3(.78, .70, .66);
    float grain = dot(base, vec3(.4));
    rough = .26 + .12 * noise(P.xy * vec2(.8, 5.)) + .05 * noise(P.xy * 60.);
    n = normalize(vec3((noise(P.xy * vec2(1.1, 2.3)) - .5) * .010, (noise(P.yx * vec2(2.6, .8)) - .5) * .012, 1.));
    spec = 1.;
    float r = opened;
    float d0 = box(P.xy, vec2(foot.x + foot.z * .5, 0.), vec2(foot.z * .5, 1.68), .05), d1 = box(P.xy, vec2(foot.y, 0.), vec2(foot.w, 1.68), .05);
    float a0 = 1. - .86 * exp(-max(d0, 0.) * 3.4), a1 = 1. - .86 * exp(-max(d1, 0.) * 3.4);
    ao = min(a0, mix(1., a1, r));
  }
  vec3 L = LAMP - P;
  float d = length(L);
  L /= d;
  float nl = dot(n, L), geo = dot(verso ? -g : g, L), s = m >= 6 || m == 4 ? 1. : nl <= 0. && thin < .5 && m != 5 ? 0. : lit(P, (geo > 0. ? 1. : -1.) * (verso ? -g : g));
  vec3 lamp = WARM * (205. / (d * d)) * smoothstep(-.1, .75, dot(L, normalize(vec3(.72, .4, .75))));
  if (m == 6) lamp = WARM * .75;
  if (m == 7) lamp = WARM * vec3(1., .95, .9) * 1.15;
  vec3 h = normalize(L + v);
  float nv = max(dot(n, v), .02), nh = max(dot(n, h), 0.), vh = max(dot(v, h), 0.);
  vec3 f0 = mix(vec3(.04 * spec), base, metal), F = f0 + (1. - f0) * pow(1. - vh, 5.);
  vec3 diffuse = base * (1. - metal);
  if (m <= 1) diffuse *= vec3(1.18, 1.36, 1.62);
  vec3 light = diffuse * lamp * max(nl, 0.) * s * .3183;
  // Тонкий лист просвечивает тёплым
  if (thin > .5 && geo < 0.) light += diffuse * vec3(1., .72, .42) * lamp * (-geo) * s * ao * .11;
  float a2 = rough * .5 + .5;
  a2 = a2 * a2 * .5;
  float vis = 1. / ((nv * (1. - a2) + a2) * (max(nl, 0.) * (1. - a2) + a2) * 4.);
  light += F * ggx(nh, max(rough, .14)) * vis * lamp * max(nl, 0.) * s * (m == 5 ? .10 : .8) * (m == 5 ? vec3(1., .72, .45) : vec3(1.));
  // Мягкий свет комнаты, холодное окно и тёплый отсвет спереди
  vec3 amb = room(P, n, 6.2) * 1.5 + vec3(.026, .021, .016);
  vec3 win = normalize(vec3(17., 32., 11.) - P);
  amb += vec3(.12, .17, .28) * .26 * max(dot(n, win) * .75 + .25, 0.);
  amb += vec3(1., .80, .58) * .22 * max(dot(n, normalize(vec3(-.35, -.75, .62))) * .6 + .4, 0.);
  light += diffuse * amb * ao;
  for (int i = 0; i < 6; i++) {
    vec3 q = letters[i].xyz - P;
    float e = dot(q, q);
    light += diffuse * vec3(1., .58, .22) * letters[i].w * max(dot(n, normalize(q)), 0.) / (e * 3. + .35);
  }
  vec3 R = reflect(-v, n);
  vec3 Fe = f0 + (max(vec3(1. - rough), f0) - f0) * pow(1. - nv, 5.);
  if (m == 5) {
    // Лак: комната вытянута вниз бликами, книга отражается отдельным проходом
    vec3 e = vec3(0.);
    for (int i = 0; i < STREAKS; i++) {
      float k = float(i) / float(STREAKS - 1) * 2. - 1.;
      vec3 t = normalize(n + vec3(hash(gl_FragCoord.xy + float(i)) * .012 - .006, k * .055, 0.));
      e += min(room(P, reflect(-v, t), 2.6), vec3(6.));
    }
    e /= float(STREAKS);
    e *= mix(vec3(1.), vec3(.62, .55, .42), smoothstep(1.1, 2.2, e.b / max(e.r, .001)));
    vec2 w = gl_FragCoord.xy / screen + n.xy * .5;
    float far = smoothstep(0., 2.5, min(max(0., box(P.xy, vec2(foot.x + foot.z * .5, 0.), vec2(foot.z * .5, 1.68), .05)), 8.));
    vec4 b = textureLod(mirror, w, 1.5 + far * 2.2) * .6 + textureLod(mirror, w + vec2(0., .012), 3. + far) * .4;
    e = mix(e * 1.6, b.rgb / max(b.a, .001), clamp(b.a, 0., 1.));
    float fr = .045 + .70 * pow(1. - nv, 4.2);
    light = light * (1. - fr) + e * fr * (1. - rough * .7) * 1.25;
    vec3 lr = normalize(reflect(-v, n));
    vec3 tl = normalize(vec3(LAMP.xy, LAMP.z) - P);
    light += vec3(1., .50, .17) * 2.1 * pow(max(dot(lr, tl), 0.), 110.) * fr * 1.1 * mix(.25, 1., s);
  } else {
    vec3 e = min(room(P, R, 1. + rough * 6.), vec3(5.));
    if (m == 4 || metal > .02) {
      e = e * 3.4 + vec3(1., .82, .6) * (1.15 * pow(max(dot(R, normalize(vec3(-.45, -.62, .64))), 0.), 5.) + .10) + vec3(.35, .5, .9) * .55 * pow(max(dot(R, normalize(vec3(.45, .8, .35))), 0.), 6.);
    }
    light += Fe * e * ao * (metal > .02 ? 1. : .8);
  }
  color = vec4((light + extra * ao) * (m == 4 ? shine : 1. - dark), reflected ? 1. : clamp((1. / focus - 1. / dot(P - eye, ahead)) * (m >= 6 ? .8 : 10.), -1., 1.));
}
`

export const DUST_VERTEX = `
layout(location = 0) in vec4 seed;
uniform mat4 viewProjection;
uniform float time, scale, dark;
uniform vec3 eye;
out float glow;
void main() {
  vec3 p = vec3(seed.x * 13. - 5., seed.y * 12. - 5., seed.z * 4.6 + .2);
  p += .35 * vec3(sin(time * .31 + seed.w * 40.), cos(time * .27 + seed.x * 50.), sin(time * .22 + seed.y * 60.));
  vec3 l = vec3(6.2, 3.4, 5.4) - p;
  float cone = smoothstep(.35, .95, dot(normalize(l), normalize(vec3(.72, .4, .75))));
  float d = distance(eye, p), blur = abs(1. / d - 1./7.4) * 60.;
  gl_Position = viewProjection * vec4(p, 1.);
  gl_PointSize = scale * (1.6 + blur * 1.1) * (.6 + .8 * seed.w);
  glow = cone * (.55 + .45 * sin(time * 1.3 + seed.w * 90.)) * .55 / (1. + blur * blur * 1.6) * (9. / (4. + dot(l, l) * .25)) * (1. - dark);
}
`

export const DUST = `
in float glow;
out vec4 color;
void main() {
  float r = length(gl_PointCoord - .5) * 2.;
  float a = smoothstep(1., .2, r) * glow;
  color = vec4(vec3(1., .74, .45) * a, 0.);
}
`

export const POST = `
in vec2 uv;
out vec4 color;
uniform highp sampler2D image;
uniform float time;
uniform bool blurred;
uniform vec2 screen;
float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * .1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
vec3 soft(vec2 u, float l) {
  vec2 p = exp2(l) / screen * .75;
  return (textureLod(image, u + p * vec2(1, 1), l).rgb + textureLod(image, u + p * vec2(-1, 1), l).rgb + textureLod(image, u + p * vec2(1, -1), l).rgb + textureLod(image, u - p, l).rgb) * .25;
}
vec3 agx(vec3 c) {
  c = mat3(.842479062, .0423282422, .0423756549, .0784336, .878468636, .0784336, .0792237451, .0791661274, .879142974) * c;
  c = clamp((log2(max(c, 1e-10)) + 12.47393) / 16.5, 0., 1.);
  vec3 a = c * c, b = a * a;
  c = 15.5 * b * a - 40.14 * b * c + 31.96 * b - 6.868 * a * c + .4298 * a + .1191 * c - .00232;
  float l = dot(c, vec3(.2126, .7152, .0722));
  c = pow(max(c, 0.), vec3(1.22));
  c = l + (c - l) * 1.22;
  return clamp(mat3(1.196879, -.0528968518, -.0529716355, -.0980208811, 1.15190313, -.0980434501, -.099029744, -.0989611768, 1.15107367) * c, 0., 1.);
}
// Резкость объектива: в альфе лежит, насколько точка не в фокусе. Резкое не затекает на размытое
vec3 lens(vec2 u) {
  vec4 a = textureLod(image, u, 0.);
  vec3 sum = a.rgb;
  float n = 1.;
  vec4 around3 = textureLod(image, u, 3.);
  if (LENS_TAPS <= 10 && abs(a.a) < .12 && abs(around3.a - a.a) < .15) return a.rgb;
  if (dot(around3.rgb + textureLod(image, u, 5.).rgb, vec3(1.)) < .002) return a.rgb;
  float own = abs(a.a), soft0 = .0125 * min(1., screen.x / screen.y * 1.1), r = max(own, .35) * soft0, t = hash(gl_FragCoord.xy) * 6.283;
  for (int i = 0; i < LENS_TAPS; i++) {
    float k = sqrt((float(i) + .5) / float(LENS_TAPS)), w = t + float(i) * 2.39996;
    vec4 b = textureLod(image, u + vec2(cos(w) * screen.y / screen.x, sin(w)) * k * r, max(0., log2(r * screen.y * .28)));
    float reach = b.a > a.a + .02 ? own : abs(b.a);
    float m = smoothstep(k * r - .0012, k * r + .0006, reach * soft0);
    sum += min(b.rgb, vec3(6.)) * m;
    n += m;
  }
  return sum / n;
}
void main() {
  vec2 u = uv * .5 + .5;
  vec3 c = blurred ? lens(u) : textureLod(image, u, 0.).rgb;
  vec3 b = soft(u, 3.) * .4 + soft(u, 4.5) * .35 + soft(u, 6.) * .25;
  c += max(b - .18, 0.) * .16;
  vec2 q = uv * vec2(.82, .9);
  c *= mix(1., .42, smoothstep(.45, 1.75, dot(q, q)));
  c = agx(c * 2.15);
  c += (hash(gl_FragCoord.xy + fract(time) * 91.) - .5) * .018;
  color = vec4(c, 1.);
}
`
