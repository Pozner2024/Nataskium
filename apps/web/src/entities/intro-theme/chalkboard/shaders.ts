import { RADIUS } from './motion'

const SHADOW_RAY_X = 0.34
const SHADOW_RAY_Y = 0.94
const SHADOW_START = 2.4
const SHADOW_OFFSET = RADIUS * 0.81
const SHADOW_LENGTH = RADIUS * 7.9
const SHADOW_HEIGHT = RADIUS * 8.5
const SHADOW_EDGE = 4.8
const SHADOW_SPREAD = 0.39
const SHADOW_CORE = RADIUS * 1.06
const SHADOW_CONTACT = RADIUS * 1.65
const SHADOW_MARGIN = 2

// Границы ненулевой альфы: используем те же размеры, что и GLSL, с запасом на края пикселей.
export function shadowBounds(x: number, y: number, lift: number, cosine: number, sine: number, tiltCosine: number, tiltSine: number) {
  const ax = x + SHADOW_RAY_X * (lift + SHADOW_START) + SHADOW_OFFSET * cosine
  const ay = y + SHADOW_RAY_Y * (lift + SHADOW_START) + SHADOW_OFFSET * sine
  const bx = ax + (cosine * tiltCosine + SHADOW_RAY_X * tiltSine) * SHADOW_LENGTH
  const by = ay + (sine * tiltCosine + SHADOW_RAY_Y * tiltSine) * SHADOW_LENGTH
  const gap = lift + Math.max(0, tiltSine) * SHADOW_HEIGHT
  const border = Math.max(SHADOW_CORE + SHADOW_EDGE + gap * SHADOW_SPREAD, SHADOW_CONTACT + lift) + SHADOW_MARGIN
  return { left: Math.min(ax, bx) - border, right: Math.max(ax, bx) + border, top: Math.min(ay, by) - border, bottom: Math.max(ay, by) + border }
}

const VIEW = `
uniform vec4 view;
uniform vec2 turn;
uniform float pixels;
uniform float seconds;

vec2 orient(vec2 p) {
  return mat2(turn, -turn.y, turn.x) * p;
}

vec4 project(vec2 p) {
  return vec4((p - view.xy) / view.zw * vec2(1., -1.), 0., 1.);
}
`

const TOOL = `
uniform vec4 pose;
uniform vec3 tip;
const float radius = ${RADIUS.toFixed(1)};
`

const MATERIAL = `
uniform sampler2D grain;
const vec3 whiteChalk = vec3(242., 240., 232.) / 255.;
const vec3 greyChalk = vec3(215., 221., 213.) / 255.;
float rough(vec2 p) {
  return clamp(0.5 + (texture(grain, p).g - 0.53) * 5.8, 0., 1.);
}
`

export const BOARD_VERTEX = `
${VIEW}
out vec2 world;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2. - 1.;
  gl_Position = vec4(p, 0., 1.);
  world = view.xy + p * vec2(1., -1.) * view.zw;
}
`

export const BOARD_FRAGMENT = `
${TOOL}
${MATERIAL}
in vec2 world;
uniform sampler2D board;
uniform vec2 boardSize;
uniform float closeup;
out vec4 color;

float shadow(vec2 p) {
  vec2 ray = vec2(${SHADOW_RAY_X}, ${SHADOW_RAY_Y});
  vec2 a = tip.xy + ray * (tip.z + ${SHADOW_START}) + ${SHADOW_OFFSET} * pose.xy;
  vec2 axis = (pose.xy * pose.z + ray * pose.w) * ${SHADOW_LENGTH};
  float u = clamp(dot(p - a, axis) / dot(axis, axis), 0., 1.);
  float gap = tip.z + u * pose.w * ${SHADOW_HEIGHT};
  float edge = ${SHADOW_EDGE} + gap * ${SHADOW_SPREAD};
  float d = length(p - a - u * axis);
  float core = radius * (0.66 + 0.4 * smoothstep(0., 0.21, u));
  float penumbra = (1. - smoothstep(core - edge, core + edge, d)) * 0.49 / (1. + 0.017 * gap);
  float contact = 1. - smoothstep(1., ${SHADOW_CONTACT} + tip.z, length(p - a));
  return max(penumbra, 0.52 * contact / (1. + 0.18 * tip.z));
}

void main() {
  #ifdef SHADOW_ONLY
  color = vec4(0., 0., 0., tip.z >= 0. ? shadow(world) : 0.);
  #else
  vec2 uv = world / boardSize + 0.5;
  float edge = smoothstep(0.22, 0.58, length(uv - 0.5));
  vec3 slate = texture(board, uv, 1.45 * closeup * edge).rgb;
  float tooth = rough(world * 0.0048) - 0.5;
  slate += closeup * (0.053 * tooth - 0.022 * edge);
  if (tip.z >= 0.) slate *= 1. - shadow(world);
  color = vec4(slate, 1.);
  #endif
}
`

export const MARK_VERTEX = `
${VIEW}
layout(location = 0) in vec4 mark;
out vec2 center;
out float size;
void main() {
  center = orient(mark.xy);
  size = mark.z * 4.15;
  gl_PointSize = size * pixels;
  gl_Position = project(center);
}
`

export const MARK_FRAGMENT = `
${MATERIAL}
in vec2 center;
in float size;
out vec4 color;
float grainAt(vec2 uv) {
  float grainy = texture(grain, uv).g - textureLod(grain, uv, 4.).g;
  return clamp(0.54 + 10. * grainy, 0., 1.);
}
void main() {
  vec2 q = gl_PointCoord - 0.5;
  vec2 p = center + q * size;
  float fleck = grainAt(p * 0.0063);
  float groove = grainAt(p * vec2(0.00155, 0.0058) + 0.21);
  float density = 0.80 * fleck + 0.20 * groove;
  float d = length(q * vec2(4.0, 4.38));
  float body = 1. - smoothstep(0.64, 1.04 + (groove - 0.5) * 0.46 + (fleck - 0.5) * 0.29, d);
  float powder = smoothstep(0.62, 1., fleck) * (1. - smoothstep(0.95, 1.93, d));
  float opacity = (0.29 * body + 0.11 * powder) * (0.11 + 0.89 * smoothstep(0.03, 0.63, density));
  color = vec4(mix(greyChalk, whiteChalk, density), opacity);
}
`

export const DUST_VERTEX = `
${VIEW}
layout(location = 0) in vec4 particle;
layout(location = 1) in vec4 flight;
out float opacity;
out float seed;
out float cloud;
void main() {
  float t = seconds - particle.w;
  float u = clamp(t / flight.z, 0., 1.);
  cloud = step(10., particle.z);
  seed = flight.w;
  vec2 drift = flight.xy * t * (1. - 0.5 * u);
  drift.y += 126. * t * t;
  drift.x += sin(u * 5. + 6.28 * seed) * 2.4 * u;
  vec2 p = orient(particle.xy) + drift;
  float diameter = particle.z * mix(1., 0.58 + 1.06 * u, cloud);
  gl_PointSize = max(1., pixels * diameter);
  gl_Position = t < 0. || u >= 1. ? vec4(3., 3., 0., 1.) : project(p);
  float envelope = 1. - smoothstep(0.12, 1., u);
  opacity = mix(0.35 + 0.48 * seed, 0.12 * smoothstep(0., 0.14, u), cloud) * envelope;
}
`

export const DUST_FRAGMENT = `
${MATERIAL}
in float opacity;
in float seed;
in float cloud;
out vec4 color;
void main() {
  vec2 p = (gl_PointCoord - 0.5) * 2.;
  float d = dot(p, p);
  float a = 1. - smoothstep(0.04, 0.94, d);
  if (cloud > 0.5) {
    float wisp = rough(p * vec2(0.27, 0.39) + seed);
    float fringe = 1. - smoothstep(0.12, 0.9, dot(p * vec2(0.85, 1.18), p * vec2(0.85, 1.18)) + 0.22 * (0.5 - wisp));
    a = fringe * fringe * (0.2 + 0.75 * wisp);
  }
  color = vec4(greyChalk, opacity * a);
}
`

export const CHALK_VERTEX = `
${VIEW}
${TOOL}
layout(location = 0) in vec3 position;
layout(location = 1) in vec3 normal;
out vec3 local;
out vec3 n;
out float height;
void main() {
  vec2 e = pose.xy;
  mat3 basis = mat3(vec3(-e.y, e.x, 0.), vec3(-e * pose.w, pose.z), vec3(e * pose.z, pose.w));
  local = position * 10.;
  vec3 v = basis * (local - vec3(0., 0.68, 0.37)) * radius;
  height = v.z + tip.z;
  n = basis * normal;
  gl_Position = project(tip.xy + v.xy * (1. + height * 0.00057));
  gl_Position.z = -height / 512.;
}
`

export const CHALK_FRAGMENT = `
${MATERIAL}
in vec3 local;
in vec3 n;
in float height;
out vec4 color;
void main() {
  vec2 uv = (local.xz + local.y * vec2(0.76, 0.4)) * 0.15;
  float pore = texture(grain, uv).g - textureLod(grain, uv, 4.).g;
  vec3 normal = normalize(n);
  vec3 light = normalize(vec3(-0.34, -0.94, 0.48));
  float key = dot(normal, light);
  float diffuse = smoothstep(-0.5, 1.12, key);
  vec3 fill = vec3(0.53, 0.57, 0.55);
  float occlusion = 0.78 + 0.22 * smoothstep(0., 24., height);
  vec3 base = whiteChalk * mix(fill, vec3(1.01), diffuse) * occlusion;
  float relief = pore * 1.32 - 0.08 * (1. - smoothstep(-0.101, -0.057, pore));
  color = vec4(base + relief, 1.);
}
`
