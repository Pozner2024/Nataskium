export const SCENE_VERTEX = `#version 300 es
precision highp float;
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in float material;
uniform mat4 view;
uniform mat4 model;
uniform vec3 eye;
uniform float mirror;
uniform float pixel;
out vec3 world;
out vec3 n;
flat out int kind;

void main() {
  kind = int(material + .5);
  world = (model * vec4(position, 1.)).xyz;
  n = mat3(model) * normal;
  // Проволока не тоньше пикселя: иначе на телефоне она мерцает
  if (kind == 5) world += n * max(0., .7 * pixel * distance(eye, world) - .006);
  gl_Position = view * vec4(world.x, world.y * mirror, world.z, 1.);
}`

export const DEPTH_FRAGMENT = `#version 300 es
precision mediump float;
void main() {}`

export const SCREEN_VERTEX = `#version 300 es
precision highp float;
out vec2 uv;
void main() {
  vec2 corner = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  uv = corner;
  gl_Position = vec4(corner * 2. - 1., 0., 1.);
}`

// Общая часть: свет, тени и окружение, которое отражается в металле
const LIGHTING = `
precision highp float;
precision highp int;
precision highp sampler2DShadow;
uniform vec3 eye;
uniform mat4 keyView;
uniform mat4 lampView;
uniform sampler2DShadow keyMap;
uniform sampler2DShadow lampMap;
uniform vec3 lampAt;
uniform float lamp;
const int BALLS = 8;
uniform vec4 spheres[BALLS];
uniform float detail;

const float PI = 3.14159265;
// Выше этой высоты предметы в столе не отражаются
const float MIRROR_TOP = 2.6;
const vec3 KEY = normalize(vec3(-.42, .86, .52));
const vec3 KEY_COLOR = vec3(.93, .97, 1.06);
const vec3 LAMP_COLOR = vec3(1., .70, .40);

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * .1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

// Зал тёмный, пока лампа не горит, общий свет чуть уступает ей
float keyLevel() { return mix(.8, .62, lamp); }

float softShadow(sampler2DShadow map, vec4 clip, float spread, float bias) {
  if (detail < 0.) return 1.;
  vec3 p = clip.xyz / clip.w * .5 + .5;
  if (clip.w <= 0. || any(lessThan(p.xy, vec2(0.))) || any(greaterThan(p.xy, vec2(1.)))) return 1.;
  int taps = detail > .75 ? 12 : detail > .25 ? 7 : 4;
  float sum = 0.;
  for (int i = 0; i < taps; i++) {
    float a = float(i) * 2.39996;
    sum += texture(map, vec3(p.xy + vec2(cos(a), sin(a)) * spread * sqrt((float(i) + .5) / float(taps)), p.z - bias));
  }
  // У границы карты тень сходит на нет, иначе там видна прямая линия
  vec2 inside = smoothstep(vec2(0.), vec2(.14), min(p.xy, 1. - p.xy));
  return mix(1., sum / float(taps), inside.x * inside.y);
}
float keyShadow(vec3 p, float spread) { return softShadow(keyMap, keyView * vec4(p, 1.), spread, .0022); }
float lampShadow(vec3 p, float spread) { return lamp <= 0. ? 1. : softShadow(lampMap, lampView * vec4(p, 1.), spread, .0009); }

// Затенение шарами: мягкая тень в месте касания
float sphereOcclusion(vec3 p, vec3 normal, int self) {
  float open = 1.;
  for (int i = 0; i < BALLS; i++) {
    if (i == self) continue;
    vec3 d = spheres[i].xyz - p;
    float l = length(d);
    float ratio = spheres[i].w / l;
    open *= 1. - clamp(dot(normal, d / l) * .6 + .4, 0., 1.) * min(ratio * ratio, 1.);
  }
  return open;
}

float panel(vec2 p, vec2 centre, vec2 size, float soft) {
  vec2 d = abs(p - centre) - size;
  vec2 edge = 1. - smoothstep(vec2(-soft), vec2(soft), d);
  return edge.x * edge.y;
}

vec3 lampLight(vec3 p, vec3 normal, out vec3 direction, out float level) {
  vec3 d = lampAt - p;
  float l2 = dot(d, d);
  direction = d / sqrt(l2);
  level = lamp * 24. / (l2 + 2.4);
  return LAMP_COLOR * level * max(dot(normal, direction), 0.);
}

// Задник: тёмная стена с редкими вертикальными рёбрами
vec3 wall(vec3 p) {
  const float STEP = 1.35;
  float cell = fract(p.x / STEP) - .5;
  float width = fwidth(p.x) / STEP + .012;
  float groove = 1. - smoothstep(.022, .022 + width, abs(cell));
  vec2 pool = vec2(p.x + .2, p.y - 3.2) / vec2(8.4, 4.8);
  float wash = exp(-dot(pool, pool) * 1.7);
  vec3 color = vec3(.019, .032, .057) * (.14 + 1.25 * wash) * keyLevel();
  vec3 d = lampAt - p;
  float l2 = dot(d, d);
  float warm = lamp * 2.9 / (1. + l2 * .13) * (-lampAt.z + 5.2) / sqrt(l2);
  color += LAMP_COLOR * warm * .062;
  color *= 1. - .30 * groove;
  color *= 1. + .05 * (cell + .5);
  return color;
}

// Что видно из точки p в направлении d: потолочный софтбокс, две боковые световые панели, стена, пол и лампа
vec3 environment(vec3 p, vec3 d, float rough) {
  float soft = .4 + rough * 3.;
  float up = d.y * .5 + .5;
  vec3 color = mix(vec3(.030, .032, .037), vec3(.155, .167, .19), smoothstep(.3, 1., up)) * (.35 + .65 * keyLevel());
  // Свет лампы, рассеянный стенами: верх и низ отражения одного тона
  color += LAMP_COLOR * lamp * .045 * (1.2 - up);
  float key = keyLevel();
  if (d.y > .02) {
    vec2 hit = p.xz + d.xz * (7.2 - p.y) / d.y;
    color += vec3(2.1, 2.2, 2.35) * key * panel(hit, vec2(-1.6, 2.6), vec2(4.2, 2.1), soft) * smoothstep(.05, .55, d.y);
  }
  if (d.x < -.02) {
    vec2 hit = p.yz + d.yz * (-8. - p.x) / d.x;
    color += vec3(.7, 1.1, 1.65) * key * panel(hit, vec2(3.4, .6), vec2(3.2, 1.5), soft);
  }
  if (d.x > .02) {
    vec2 hit = p.yz + d.yz * (8. - p.x) / d.x;
    color += vec3(1.3, .88, .52) * key * panel(hit, vec2(3.2, -.2), vec2(3.1, 1.1), soft);
  }
  if (d.y < 0.) {
    vec3 hit = p - d * p.y / d.y;
    float near = exp(-dot(hit.xz, hit.xz) * .02);
    vec3 ground = vec3(.034, .036, .041) * key * near;
    vec3 lampRay = lampAt - hit;
    ground += LAMP_COLOR * lamp * near * .5 / (1. + dot(lampRay, lampRay) * .16);
    color = mix(color, ground, smoothstep(-.04, .5, -d.y));
  }
  vec3 toLamp = lampAt - p;
  float range = length(toLamp);
  float angle = acos(clamp(dot(d, toLamp / range), -1., 1.));
  float size = .18 / range;
  color += LAMP_COLOR * lamp * (9. * (1. - smoothstep(size, size + .02 + rough * .5, angle)) / (1. + rough * 18.) + .55 * exp(-angle * range * 2.1));
  return color;
}

float highlight(vec3 normal, vec3 view, vec3 light, float rough) {
  vec3 h = normalize(view + light);
  float a = rough * rough;
  float a2 = a * a;
  float nh = max(dot(normal, h), 0.);
  float d = nh * nh * (a2 - 1.) + 1.;
  float k = (rough + 1.) * (rough + 1.) / 8.;
  float nv = max(dot(normal, view), .05);
  float nl = max(dot(normal, light), 0.);
  return a2 / (PI * d * d) * nl / (4. * (nv * (1. - k) + k) * (nl * (1. - k) + k));
}

// Кинематографичная кривая и дизеринг: тёмные градиенты без полос
vec3 grade(vec3 color, vec2 pixelAt) {
  color *= 1.28;
  color = color * (2.51 * color + .03) / (color * (2.43 * color + .59) + .14);
  color = pow(clamp(color, 0., 1.), vec3(1. / 2.2));
  return color + (hash(pixelAt) - .5) / 128.;
}
`

export const ROOM_FRAGMENT = `#version 300 es
${LIGHTING}
in vec2 uv;
uniform vec3 right;
uniform vec3 upward;
uniform vec3 forward;
uniform vec2 tangent;
uniform sampler2D reflection;
out vec4 result;

void main() {
  vec2 screen = uv * 2. - 1.;
  vec3 ray = normalize(forward + right * screen.x * tangent.x + upward * screen.y * tangent.y);
  const float BACK = -5.2;
  float toFloor = ray.y < -.0001 ? -eye.y / ray.y : 1e5;
  float toWall = (BACK - eye.z) / min(ray.z, -.0001);
  vec3 atWall = eye + ray * toWall;
  vec3 back = wall(vec3(atWall.x, max(atWall.y, 0.), BACK));
  vec3 color = back;
  if (toFloor < toWall) {
    vec3 p = eye + ray * toFloor;
    float open = sphereOcclusion(p, vec3(0., 1., 0.), -1);
    float pool = exp(-dot(p.xz * vec2(.17, .28), p.xz * vec2(.17, .28)));
    vec3 light = KEY_COLOR * keyLevel() * (.10 + 1.0 * KEY.y * keyShadow(p, .021)) * (.12 + .88 * pool);
    vec3 direction;
    float level;
    vec3 warm = lampLight(p, vec3(0., 1., 0.), direction, level);
    light += warm * lampShadow(p, .017) * 1.5;
    vec3 diffuse = vec3(.051, .053, .057) * light * open;
    float fresnel = .055 + .62 * pow(1. - max(-ray.y, 0.), 5.);
    vec3 bounced = reflect(ray, vec3(0., 1., 0.));
    vec3 far = wall(p + bounced * (BACK - p.z) / min(bounced.z, -.0001));
    // Чем выше отражённая точка над столом, тем сильнее она размыта. Механизмы стоят в плоскости z = 0
    float above = max(p.z, 0.) * bounced.y / max(-bounced.z, .05);
    vec4 seen = vec4(0.);
    if (above < MIRROR_TOP) {
      vec2 size = vec2(textureSize(reflection, 0));
      float perUnit = size.y / (2. * tangent.y * toFloor);
      float blur = max((.045 + .11 * above) * perUnit, 2.8);
      float lod = log2(blur);
      seen = textureLod(reflection, uv, lod);
      for (int i = 0; i < 3; i++) {
        float a = float(i) * PI * 2. / 3. + .4;
        seen += textureLod(reflection, uv + vec2(cos(a), sin(a)) * blur * 1.1 / size, lod);
      }
      seen *= (1. - smoothstep(MIRROR_TOP - .8, MIRROR_TOP, above)) / 4.;
    }
    vec3 shine = far * (1. - seen.a) + seen.rgb * seen.rgb * 4.;
    color = diffuse + shine * min(fresnel * 4., .8);
    color = mix(color, back, smoothstep(.55, 1., toFloor / toWall));
  }
  float vignette = dot(screen, screen);
  color *= 1. - .20 * vignette;
  result = vec4(grade(color, gl_FragCoord.xy), 1.);
}`

export const SCENE_FRAGMENT = `#version 300 es
${LIGHTING}
in vec3 world;
in vec3 n;
flat in int kind;
uniform mat4 model;
uniform int self;
uniform float rise;
uniform vec2 strip;
uniform bool reflected;
out vec4 result;

// Один отскок луча: в полированном шаре видны соседние шары и пол с тенями
vec3 mirrorTrace(vec3 p, vec3 d) {
  float best = 1e5;
  int hit = -1;
  for (int i = 0; i < BALLS; i++) {
    if (i == self) continue;
    vec3 o = p - spheres[i].xyz;
    float b = dot(o, d);
    float h = b * b - dot(o, o) + spheres[i].w * spheres[i].w;
    if (h < 0.) continue;
    float t = -b - sqrt(h);
    if (t > .001 && t < best) { best = t; hit = i; }
  }
  vec3 color = environment(p, d, 0.);
  if (d.y < -.02) {
    vec3 q = p - d * p.y / d.y;
    color *= .35 + .65 * sphereOcclusion(q, vec3(0., 1., 0.), -1);
  }
  if (hit < 0) return color;
  // Дальние шары в отражении — россыпь точек, похожая на дефект: видны только соседи
  float near = smoothstep(.24, .5, spheres[hit].w / best);
  if (near <= 0.) return color;
  vec3 q = p + d * best;
  vec3 normal = (q - spheres[hit].xyz) / spheres[hit].w;
  return mix(color, environment(q, reflect(d, normal), .03) * .72 * sphereOcclusion(q, normal, hit), near);
}

vec3 polished(vec3 p, vec3 normal, vec3 view, vec3 tint, float rough) {
  float facing = max(dot(normal, view), 0.);
  vec3 f = tint + (1. - tint) * pow(1. - facing, 5.);
  vec3 bounced = reflect(-view, normal);
  vec3 seen = reflected || rough > .04 ? environment(p, bounced, rough) : mirrorTrace(p, bounced);
  // Контровой свет: край шара отделяется от тёмного зала
  vec3 rim = vec3(.21, .29, .41) * keyLevel() * pow(1. - facing, 2.4) * smoothstep(-1.1, .1, normal.y);
  return (f * seen + rim) * mix(.45, 1., sphereOcclusion(p, normal, self));
}

vec3 surface(vec3 albedo, vec3 tint, float rough, float metal, vec3 p, vec3 normal, vec3 view) {
  float shade = keyShadow(p + normal * .012, .007);
  float open = sphereOcclusion(p, normal, self);
  vec3 key = KEY_COLOR * keyLevel() * 2.1;
  vec3 light = key * max(dot(normal, KEY), 0.) * shade;
  light += mix(vec3(.030, .032, .036), vec3(.16, .17, .19), normal.y * .5 + .5) * keyLevel() * open;
  vec3 direction;
  float level;
  vec3 warm = lampLight(p, normal, direction, level);
  float warmShade = lampShadow(p + normal * .012, .006);
  light += warm * warmShade + LAMP_COLOR * lamp * .05 * open;
  vec3 color = albedo * light * (1. - metal);
  color += tint * key * highlight(normal, view, KEY, rough) * shade;
  color += tint * LAMP_COLOR * level * highlight(normal, view, direction, rough) * warmShade;
  float facing = max(dot(normal, view), 0.);
  vec3 f = tint + (max(vec3(1. - rough), tint) - tint) * pow(1. - facing, 5.);
  color += f * environment(p, reflect(-view, normal), rough) * open * mix(.55, 1., metal);
  return color;
}

void main() {
  // Не discard: он отключил бы раннюю проверку глубины и для основного кадра
  if (reflected && world.y > MIRROR_TOP) {
    result = vec4(0.);
    return;
  }
  vec3 view = normalize(eye - world);
  vec3 normal = normalize(n);
  vec3 color;
  if (kind <= 1) {
    vec4 sphere = spheres[self];
    normal = normalize(world - sphere.xyz);
    vec3 metal = kind == 0 ? vec3(.96, .51, .19) : vec3(.72, .81, .93);
    color = polished(world, normal, view, metal, 0.);
    if (kind == 0) {
      // Гравировка на шаре: по ней видно, что он катится, а не скользит
      vec3 local = transpose(mat3(model)) * normal;
      float edge = fwidth(local.x) + .004;
      float band = 1. - smoothstep(.115, .115 + edge, abs(local.x));
      float lines = 1. - smoothstep(.012, .012 + edge, abs(abs(local.x) - .135));
      vec3 satin = surface(vec3(.2), vec3(.73, .36, .12), .34, .9, world, normal, view);
      color = mix(color, satin, band * .85);
      color *= 1. - .75 * lines;
    }
  } else if (kind == 2) {
    color = surface(vec3(.30), vec3(.62, .63, .65), .26, .85, world, normal, view);
  } else if (kind == 3) {
    color = surface(vec3(.030, .031, .034), vec3(.045), .46, 0., world, normal, view);
  } else if (kind == 4) {
    color = surface(vec3(.42, .43, .44), vec3(.05), .52, 0., world, normal, view);
  } else if (kind == 5) {
    // Нить тоньше ячейки карты теней и пикселя: своя тень и блик по нормали превращали бы её в пунктир
    vec3 direction;
    float level;
    lampLight(world, vec3(0.), direction, level);
    color = vec3(.17, .18, .195) * keyLevel() + LAMP_COLOR * level * .10;
  } else if (kind == 6) {
    // Свет поднимается от кнопки к лампе
    float front = mix(strip.x - .1, strip.y + .1, rise);
    float lit = (1. - smoothstep(front - .05, front + .05, world.y)) * step(.001, rise);
    float head = exp(-abs(world.y - front) * 7.) * (1. - lamp) * step(.001, rise);
    color = vec3(.018) + LAMP_COLOR * lit * (.75 + 1.4 * head);
  } else if (kind == 7) {
    color = surface(vec3(.52, .52, .51), vec3(.04), .5, 0., world, normal, view);
    color += mix(LAMP_COLOR, vec3(1., .86, .68), .7) * lamp * (3. + 5. * max(dot(normal, view), 0.));
  } else {
    color = surface(vec3(.022), vec3(.03), .7, 0., world, normal, view);
  }
  if (reflected) {
    // Блики тонких стержней и лампа в столе читались бы как огоньки: яркость ограничена, с высотой отражение тает
    float peak = max(color.r, max(color.g, color.b));
    float limit = kind <= 1 ? .7 : .16;
    color *= limit / (limit + peak) * 1.35;
    float fade = exp(-world.y * .75);
    // В буфере отражения 8 бит: корень сохраняет тени без ступенек
    result = vec4(sqrt(min(color, 4.) * .25) * fade, fade);
    return;
  }
  result = vec4(grade(color, gl_FragCoord.xy), 1.);
}`

export const GLASS_FRAGMENT = `#version 300 es
${LIGHTING}
in vec3 world;
in vec3 n;
flat in int kind;
uniform vec4 ramp;
uniform vec2 slab;
out vec4 result;

void main() {
  vec3 view = normalize(eye - world);
  vec3 normal = normalize(n);
  bool globe = kind == 10;
  float facing = dot(normal, view);
  if (globe && facing < 0.) discard;
  if (facing < 0.) { normal = -normal; facing = -facing; }
  float fresnel = .04 + .96 * pow(1. - facing, 5.);
  vec3 seen = environment(world, reflect(-view, normal), .01);
  vec3 color = seen * fresnel;
  float alpha = fresnel * .8;
  if (globe) {
    float rim = pow(1. - facing, 3.);
    color += LAMP_COLOR * lamp * (.10 + .55 * rim) + vec3(.05, .055, .06) * rim;
    alpha = clamp(alpha + rim * .10, 0., 1.);
  } else {
    // Стекло почти невидимо, форму держат кромки: на них собирается свет зала и тёплый блик лампы
    bool side = abs(n.y) < .6;
    float height = dot(world.xy - ramp.xy, ramp.zw);
    float edge = side ? min(-height, height + slab.x) : slab.y - abs(world.z);
    float width = fwidth(edge) * .8 + .002;
    float rim = 1. - smoothstep(.0, width + .006, abs(edge));
    float near = lamp * 5. / (3. + dot(lampAt - world, lampAt - world));
    float copper = exp(-4. * abs(world.x - spheres[BALLS - 1].x));
    color += vec3(1., .42, .1) * copper * (rim * .42 + .05);
    color += vec3(.48, .76, 1.) * keyLevel() * (rim * .20 + (side ? .016 : .005));
    color += LAMP_COLOR * near * (rim * .42 + (side ? .010 : .003));
    alpha += rim * .22 + (side ? .06 : .02);
  }
  vec3 graded = grade(color, gl_FragCoord.xy);
  result = vec4(graded, alpha);
}`

export const GLOW_FRAGMENT = `#version 300 es
${LIGHTING}
in vec2 uv;
uniform vec2 centre;
uniform vec2 tangent;
uniform float range;
out vec4 result;

// Ореол лампы в воздухе зала
void main() {
  vec2 d = (uv * 2. - 1. - centre) * tangent * range;
  float l = length(d);
  float halo = .42 * exp(-l * 2.3) + .13 * exp(-l * .62);
  vec3 color = mix(LAMP_COLOR, vec3(1., .84, .66), exp(-l * 3.)) * halo * lamp;
  result = vec4(color + (hash(gl_FragCoord.xy) - .5) / 128. * lamp, 0.);
}`
