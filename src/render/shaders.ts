// Surfaces are drawn once into three textures (colour and light, normal and depth, details). One pass over those textures then paints the picture.

const NOISE = /* glsl */ `
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) { return noise(p) * .5 + noise(p * 2.1 + 7.) * .3 + noise(p * 4.3 + 3.) * .2; }
`

/** Between which distances from the camera plants lose detail, a little at a time. world/plants.ts swaps levels of detail once a change is done. */
export const CHANGES = { leaf: [25, 70], mid: [75, 180], far: [200, 420], vast: [450, 800], small: [75, 180] }
const range = ([a, b]: number[]) => `smoothstep(${a}., ${b}., far)`

// Each plant is a number, and its place is in a texture.
const PLANT = /* glsl */ `
#ifdef PLANT
in float which;
in vec4 to;
in vec3 bend;
uniform highp sampler2D tPlants;
uniform vec3 uEye;
/** Puts a point of a plant in the world. Returns a shade of its own for each plant. */
float grow(inout vec3 p, inout vec3 n) {
  int i = int(which + .5);
  ivec2 dot_ = ivec2(i % 512 * 2, i / 512);
  vec4 a = texelFetch(tPlants, dot_, 0), b = texelFetch(tPlants, dot_ + ivec2(1, 0), 0);
  float far = distance(a.xz, uEye.xz), k = 0.;
  if (to.w > 6.5) k = smoothstep(0., 25., far - ${CHANGES.leaf[0]}. - fract(to.w) * ${CHANGES.leaf[1] - CHANGES.leaf[0] - 25}.);
  else if (to.w > 5.5) k = ${range(CHANGES.small)};
  else if (to.w > 4.5) k = ${range(CHANGES.vast)};
  else if (to.w > 3.5) k = ${range(CHANGES.far)};
  else if (to.w > 2.5) k = ${range(CHANGES.mid)};
  else if (to.w > 1.5) k = ${range(CHANGES.leaf)};
  mat3 m = mat3(b.x * a.w, 0., -b.y * a.w, 0., b.z, 0., b.y * a.w, 0., b.x * a.w);
  p = m * mix(p, to.xyz, k) + a.xyz;
  n = m * mix(n, bend, k);
  return fract(a.x * .37 + a.z * .73);
}
#endif
`

// A tile of ground is a grid, and its heights and kinds are in a texture. See world/ground.ts.
const GROUND = /* glsl */ `
#ifdef GROUND
in vec4 tile;
in vec2 rise;
uniform highp usampler2D tGround;
/** Puts a point of the ground in the world. Returns its kind. */
int settle(inout vec3 p, out vec3 n) {
  int t = int(tile.w + .5);
  ivec2 at = ivec2(t % 44, t / 44) * 35 + ivec2(p.xy + .5) + 1;
  uvec4 here = texelFetch(tGround, at, 0);
  n.xz = vec2(here.ba) / 32767.5 - 1.;
  n.y = sqrt(max(1. - dot(n.xz, n.xz), 0.));
  p = vec3(tile.x + p.x * tile.z, rise.x + float(here.r) / 65535. * rise.y - p.z * tile.z, tile.y + p.y * tile.z);
  return int(here.g);
}
#endif
`

// KIND says what is being drawn: ground, tarmac, or things (everything else).
export const surfaceVertex = /* glsl */ `
${PLANT}${GROUND}
out vec3 vWorld, vNormal, vTone;
out vec4 vLook;
out vec2 vRoad;
out float vDepth, vId;
out vec2 vSort; // leaf, stone
uniform float uLeaf, uStone;
#if KIND == 0
uniform vec3 uTones[10];
#elif KIND == 1
in vec4 look;
#else
in vec2 info;
#ifdef MIXED
in vec3 paint;
in vec2 sort;
#define uColour paint
#else
uniform vec3 uColour;
#endif
#endif
void main() {
  vec3 at = position, n = normal;
  vSort = vec2(uLeaf, uStone);
#ifdef MIXED
  vSort = sort;
#endif
  vLook = vec4(0.); vRoad = uv; vId = 0.; vTone = vec3(1.);
#ifdef PLANT
  float own = grow(at, n);
#elif defined(GROUND)
  int kind = settle(at, n);
#else
  at = (modelMatrix * vec4(at, 1.)).xyz; n = mat3(modelMatrix) * n;
#endif
#if KIND == 0
  vTone = uTones[kind];
#elif KIND == 1
  vLook = look; vId = .5;
#else
  vTone = uColour * info.x; vId = info.y;
  #ifdef PLANT
  // Neighbouring plants differ a little in shade.
  vTone *= .86 + .28 * own; vId = info.y > 0. ? .1 + .8 * fract(info.y + own) : 0.;
  #endif
#endif
  vec4 view = viewMatrix * vec4(at, 1.);
  vWorld = at; vNormal = n; vDepth = -view.z;
  gl_Position = projectionMatrix * view;
}`

export const surfaceFragment = /* glsl */ `
layout(location = 0) out vec4 oColour;
layout(location = 1) out vec4 oNormal;
layout(location = 2) out vec4 oInfo;
in vec3 vWorld, vNormal, vTone;
in vec4 vLook;
in vec2 vRoad;
in float vDepth, vId;
in vec2 vSort;
uniform vec3 uTarmac, uFresh, uSett, uLine, uDry, uEarth, uRock;
uniform float uCross[CROSSINGS];
uniform float uLit;
${NOISE}
/** Uneven cells: how far a point is from the edge of its cell, and a number for the cell. */
vec2 cells(vec2 p) {
  vec2 i = floor(p), f = fract(p), at = vec2(0.);
  float first = 9., second = 9.;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) {
    vec2 c = vec2(x, y);
    float d = length(c + .15 + .7 * vec2(hash(i + c), hash(i + c + 57.)) - f);
    if (d < first) { second = first; first = d; at = i + c; } else second = min(second, d);
  }
  return vec2(second - first, hash(at + 13.));
}
/** A painted line of the given half width, still visible when it is thinner than a pixel. */
float stroke(float d, float half_) { float w = max(fwidth(d), .004); return clamp((half_ - abs(d)) / w + .5, 0., 1.) * min(1., 2. * half_ / w); }
void main() {
  vec3 n = normalize(gl_FrontFacing || vSort.x > .5 ? vNormal : -vNormal), colour = vTone;
  float fine = 1. - smoothstep(18., 60., vDepth);
#if KIND == 0 || defined(VERGE)
  // Dry patches in the grass, bare earth on steep banks, rock on the steepest.
  float patch_ = fbm(vWorld.xz * .11) + .25 * (noise(vWorld.xz * 1.3) - .5) * fine;
  colour = mix(colour, mix(colour, uDry, .55), smoothstep(.5, .54, patch_));
  colour *= 1. - .12 * smoothstep(.64, .67, noise(vWorld.xz * 2.7)) * fine;
#endif
#ifdef VERGE
  // Gravel along the tarmac, wide in some places and hardly any in others.
  float gravel = .1 + 1.1 * smoothstep(.42, .72, fbm(vec2(vRoad.x * .035, vRoad.y * .01 + 4.))) + .35 * (noise(vWorld.xz * 1.6) - .5);
  colour = mix(uDry, colour, smoothstep(gravel - .04, gravel + .04, abs(vRoad.y)));
#endif
#if KIND == 0
  float steep = 1. - n.y + .1 * (noise(vWorld.xz * .9 + vWorld.y * 1.7) - .5);
  // Dry grass covers most of a bank, and earth shows in between.
  colour = mix(colour, mix(uEarth, mix(colour, uDry, .5) * .93, smoothstep(.4, .44, fbm(vWorld.xz * .4 + vWorld.y * .3))), smoothstep(.17, .19, steep));
  float rock = smoothstep(.4, .42, steep);
  if (rock > 0.) {
    // Slanting joints split the face into uneven blocks.
    vec2 joint = cells(vec2((vWorld.x + vWorld.z) * .5 + vWorld.y * .35, vWorld.y * 1.1));
    colour = mix(colour, uRock * mix(1., (.86 + .26 * joint.y) * (1. - .35 * smoothstep(.09, .03, joint.x)), fine), rock);
  }
#elif KIND == 1
  float s = vRoad.x, u = vRoad.y, half_ = vLook.w, old = 1. - max(vLook.z, 0.), own = step(half_, 50.); // own is 0 in the open middle of a junction
  colour = mix(uTarmac, uFresh, max(vLook.z, 0.));
  // Old tarmac: paler wheel tracks, repairs along the lane, and crazed patches.
  colour *= 1. + own * old * .05 * (cos(u * 4.2) - .5);
  colour *= 1. - old * .1 * smoothstep(.66, .67, noise(vec2(s * .09, floor(u * .55 + 9.) * 7.3)));
  float crazed = old * fine * smoothstep(.5, .62, fbm(vec2(s * .06, u * .35)));
  if (crazed > 0.) colour *= 1. - .2 * crazed * smoothstep(.09, .03, cells(vec2(s * 3.6, u * 4.6) + noise(vec2(s, u) * 3.)).x) * smoothstep(.3, .5, noise(vec2(s, u) * 1.9));
  float seam = abs(u - .25 * noise(vec2(s * .12, 3.)) - .1);
  colour *= 1. - .2 * own * old * fine * smoothstep(.035, .012, seam) * step(.45, noise(vec2(s * .04, 8.)));
  // Dust and grit creep in from the verge.
  colour = mix(colour, uDry * .95, own * old * .6 * smoothstep(half_ - .35, half_ - .15, abs(u) + .5 * (noise(vec2(s * .7, sign(u) * 5.)) - .5)));
  float worn = .75 + .5 * noise(vec2(s, u) * 5.), dash = smoothstep(0., .1, 3. - mod(s, 7.) ) ;
  float painted = max(vLook.x * stroke(abs(u) - (half_ - .5), .06), vLook.y * dash * stroke(u, .06));
  if (vLook.z < -.5) {
    // Small grey stones, a hand wide, laid in bent rows. Dirt has two bare tracks and grass between.
    old = 0.; painted = 0.;
    vec2 set_ = cells(vec2(s * 7. + .6 * sin(u * 2.2), u * 7.));
    colour = vLook.z < -1.5 ? mix(uEarth, uDry, smoothstep(.35, .6, noise(vec2(s, u) * .8) + .3 * cos(u * 3.4) * own)) : uSett * mix(1., (.88 + .24 * set_.y) * (1. - .3 * smoothstep(.16, .05, set_.x)), fine);
  }
  for (int i = 0; i < CROSSINGS; i++) painted = max(painted, .8 * own * step(abs(s - uCross[i]), 1.6) * step(abs(u), half_ - .4) * stroke(mod(u, 1.) - .5, .24));
  colour = mix(colour, uLine, clamp(painted * mix(worn, 1., step(.95, max(vLook.x, vLook.y))), 0., 1.));
#else
  if (vSort.y > .5 && n.y < .8) {
    // Dry stone: courses of uneven blocks.
    vec2 stone = cells(vec2(dot(vWorld.xz, normalize(vec2(-n.z, n.x))) * 2.1, vWorld.y * 3.6));
    colour *= mix(1., (.86 + .24 * stone.y) * (1. - .4 * smoothstep(.1, .04, stone.x)), fine);
  }
#endif
  oColour = vec4(colour, 1.);
  oNormal = vec4(n, vDepth);
  oInfo = vec4(vId, vId == 0. ? vSort.x : vSort.x * .5, uLit, 1.); // 1 is grass, which gets no lines at all
}`

export const shadowVertex = /* glsl */ `
${PLANT}${GROUND}
void main() {
  vec3 at = position;
#ifdef PLANT
  vec3 n = normal;
  grow(at, n);
#elif defined(GROUND)
  vec3 n;
  settle(at, n);
#else
  at = (modelMatrix * vec4(at, 1.)).xyz;
#endif
  gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.);
}`
export const shadowFragment = /* glsl */ `out vec4 o; void main() { o = vec4(1.); }`

export const screenVertex = /* glsl */ `out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`

const CAMERA = /* glsl */ `
uniform sampler2D tNormal;
uniform mat4 uUnproject, uCamera;
uniform vec3 uEye;
vec3 rayAt(vec2 uv) { vec4 p = uUnproject * vec4(uv * 2. - 1., 1., 1.); p.xyz /= p.w; return mat3(uCamera) * (p.xyz / -p.z); }
`

/** Every fourth depth, on a small texture that is quick to look things up in. */
export const depthFragment = /* glsl */ `
out vec4 o;
uniform highp sampler2D tNormal;
void main() { o = vec4(texelFetch(tNormal, ivec2(gl_FragCoord.xy) * 2, 0).w); }`

export const aoFragment = /* glsl */ `
in vec2 vUv; out vec4 o;
uniform mat4 uViewProjection;
uniform highp sampler2D tDepth;
${CAMERA}
void main() {
  vec4 nd = texture(tNormal, vUv);
  if (nd.w == 0. || nd.w > 120.) { o = vec4(1.); return; }
  vec3 p = uEye + rayAt(vUv) * nd.w;
  float radius = 1.1, hidden = 0.;
  vec2 cell = mod(floor(gl_FragCoord.xy), 4.);
  float turn = (cell.x * 4. + cell.y) / 16.;
  for (int i = 0; i < 12; i++) {
    float k = (float(i) + .5) / 12., phi = 2.39996 * float(i) + turn * 6.2832, z = 1. - 2. * k;
    vec3 d = vec3(sqrt(1. - z * z) * vec2(cos(phi), sin(phi)), z);
    d = normalize(d + nd.xyz * 1.02) * radius * mix(.15, 1., fract(k * 7. + turn));
    vec4 c = uViewProjection * vec4(p + d, 1.);
    float there = texture(tDepth, c.xy / c.w * .5 + .5).r, gap = c.w - there;
    if (there > 0. && gap > .01 + c.w * .002) hidden += smoothstep(1., .3, gap / (radius * 1.6));
  }
  o = vec4(1. - hidden / 12. * smoothstep(120., 60., nd.w));
}`

export const styleFragment = /* glsl */ `
in vec2 vUv; out vec4 o;
uniform sampler2D tColour, tInfo, tAo, tNear, tFar;
uniform mat4 uNear, uFar;
uniform vec2 uSize;
uniform float uPx;
uniform vec3 uSunDir, uDiscDir;
uniform vec3 cTop, cLow, cSun, cShade, cInk, cLight, cDim;
uniform mat4 uCar; // from the world to the car with its headlights on
uniform vec3 uLamp; // its left headlight
uniform float uBeam;
uniform vec3 uFire, uPipes[2]; // light of fire from the exhaust, and where that is
${CAMERA}${NOISE}
const float SHADE = .8, AO = .3, BANDS = 8., LINE = 1.1, DISC = .1;
const vec3 BEAM = vec3(1., .84, .56);

float band(float x, float n, float soft) { x *= n; return (floor(x) + smoothstep(.5 - soft, .5 + soft, fract(x))) / n; }

vec3 sky(vec3 ray) {
  vec3 d = normalize(ray);
  float t = pow(smoothstep(-.02, .62, d.y), .75);
  vec3 c = mix(cLow, cTop, mix(t, band(t, BANDS, .04), .65));
  float away = acos(clamp(dot(d, normalize(uDiscDir)), -1., 1.));
  c = mix(c, cLight, .5 * exp(-away * 3.2));
  return mix(c, cLight, smoothstep(DISC + .002, DISC - .002, away));
}

/** How much of the air lies between the eye and a point. */
float haze(float far) { return .82 * (1. - exp(-far / 2600.)); }

float lit(sampler2D map, vec3 c, float radius) {
  float sum = 0.;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) sum += step(c.z, texture(map, c.xy + vec2(x, y) * radius).r);
  return sum / 9.;
}
/** How much sun reaches a point. */
float sunlit(vec3 p, vec3 n, float leaf) {
  vec3 a = (uNear * vec4(p + n * (.05 + leaf * .4), 1.)).xyz * .5 + .5, b = (uFar * vec4(p + n * (.35 + leaf * .6), 1.)).xyz * .5 + .5;
  vec2 ia = abs(a.xy - .5);
  // Sharp shadows melt into the coarse ones, and those into none, by distance, as the coarse ones move in steps.
  float far = smoothstep(.4, .49, max(ia.x, ia.y)), none = smoothstep(140., 200., distance(p, uEye)), sun = 0.;
  if (far < 1.) sun += (1. - far) * lit(tNear, a, .0004);
  if (far > 0.) sun += far * (none < 1. ? mix(lit(tFar, b, .0003), 1., none) : 1.);
  return sun;
}

/**
 * How much the headlights light a point: a wide, flat cone from each.
 * shortcut: they shine through things, upgrade to a shadow map when lit ground behind a wall shows.
 */
float beamed(vec3 p, vec3 n) {
  vec3 q = (uCar * vec4(p, 1.)).xyz, m = mat3(uCar) * n;
  float sum = 0.;
  for (float s = -1.; s < 2.; s += 2.) {
    vec3 d = q - vec3(s * uLamp.x, uLamp.yz);
    if (d.z <= 0.) continue;
    float off = length(vec2(d.x / .5, d.y / (d.y > 0. ? .17 : .4)) / d.z);
    // The road is lit at a very flat angle, so anything that faces the lamps at all counts in full.
    sum += smoothstep(1., .45, off) * smoothstep(-.02, .02, dot(m, -normalize(d))) * smoothstep(95., 45., d.z) / (1. + d.z * d.z / 700.);
  }
  return sum;
}
/** The beams as they show in the air, by where the line of sight passes closest to the middle of each. */
float haloed(vec3 ray, float far) {
  vec3 e = (uCar * vec4(uEye, 1.)).xyz, r = mat3(uCar) * ray;
  float sum = 0.;
  for (float s = -1.; s < 2.; s += 2.) {
    vec3 d = e - vec3(s * uLamp.x, uLamp.yz), q = d + r * clamp(-dot(d.xy, r.xy) / max(dot(r.xy, r.xy), 1e-6), 0., far);
    sum += pow(smoothstep(1., 0., length(q.xy) / (.14 + .16 * max(q.z, 0.))), 2.) * smoothstep(-.05, .1, q.z) * exp(-max(q.z, 0.) / 6.);
  }
  return sum;
}

/** How much the fire at the exhaust lights a point. shortcut: like the headlights, it shines through things. */
float fired(vec3 p, vec3 n) {
  float sum = 0.;
  for (int i = 0; i < 2; i++) { vec3 d = uPipes[i] - p; float far = length(d); sum += (.35 + .65 * max(dot(n, d / far), 0.)) * smoothstep(16., 2., far) / (1. + far * far * .3); }
  return sum;
}
/** Its glow in the air, by how close the line of sight passes. */
float glowing(vec3 ray, float far) {
  float sum = 0.;
  for (int i = 0; i < 2; i++) { vec3 d = uPipes[i] - uEye; sum += exp(-length(d - ray * clamp(dot(d, ray) / dot(ray, ray), 0., far)) * 3.2); }
  return sum;
}

/** Colour of the scene at a point before any marks are drawn. */
vec3 paint(vec2 uv, vec4 nd) {
  vec3 ray = rayAt(uv);
  if (nd.w == 0.) return sky(ray);
  vec4 base = texture(tColour, uv);
  vec3 n = nd.xyz;
  vec2 q = 2. / uSize;
  float open = (texture(tAo, uv + q * vec2(.5, .5)).r + texture(tAo, uv + q * vec2(-1.5, .5)).r + texture(tAo, uv + q * vec2(.5, -1.5)).r + texture(tAo, uv + q * vec2(-1.5, -1.5)).r) / 4.;
  open = mix(1., pow(open, 1.6), AO);
  float facing = max(dot(n, uSunDir), 0.), level = smoothstep(.1, .13, facing);
  if (level > 0.) level *= smoothstep(.3, .7, sunlit(uEye + ray * nd.w, n, min(texture(tInfo, uv).g * 2., 1.)));
  vec3 tint = mix(vec3(1.), cShade, SHADE);
  vec3 c = base.rgb * mix(tint, mix(vec3(1.), cSun, .5), level) * mix(vec3(1.), tint, (1. - open) * .8);
  // Slopes that face away a little are a shade darker, so hills read from far off.
  c *= mix(1., .93 + .07 * smoothstep(.35, .4, facing), level);
  c *= cDim;
  if (uBeam > 0.) c += base.rgb * BEAM * uBeam * beamed(uEye + ray * nd.w, n);
  if (uFire != vec3(0.)) c += base.rgb * 1.6 * uFire * fired(uEye + ray * nd.w, n);
  c = mix(c, base.rgb, texture(tInfo, uv).b);
  return mix(c, mix(cLow, cLight, .12), haze(nd.w));
}

/** How strongly an outline passes here. Inverse depth is linear on a flat surface, so only real edges count. */
float edge(vec2 uv, float w, vec4 c) {
  vec2 q = w / uSize;
  vec4 l = texture(tNormal, uv - vec2(q.x, 0)), r = texture(tNormal, uv + vec2(q.x, 0)), d = texture(tNormal, uv - vec2(0, q.y)), u = texture(tNormal, uv + vec2(0, q.y));
  float ic = c.w > 0. ? 1. / c.w : 1e-5;
  vec4 i = vec4(l.w > 0. ? 1. / l.w : 1e-5, r.w > 0. ? 1. / r.w : 1e-5, d.w > 0. ? 1. / d.w : 1e-5, u.w > 0. ? 1. / u.w : 1e-5);
  float jump = (abs(i.x + i.y - 2. * ic) + abs(i.z + i.w - 2. * ic)) / max(ic, max(max(i.x, i.y), max(i.z, i.w)));
  float bend = max(max(1. - dot(c.xyz, l.xyz), 1. - dot(c.xyz, r.xyz)), max(1. - dot(c.xyz, d.xyz), 1. - dot(c.xyz, u.xyz)));
  vec2 info = texture(tInfo, uv).rg;
  float other = max(max(abs(info.r - texture(tInfo, uv - vec2(q.x, 0)).r), abs(info.r - texture(tInfo, uv + vec2(q.x, 0)).r)), max(abs(info.r - texture(tInfo, uv - vec2(0, q.y)).r), abs(info.r - texture(tInfo, uv + vec2(0, q.y)).r)));
  // Leaves are drawn as one clump, not one by one.
  float leaf = max(info.g, max(max(texture(tInfo, uv - vec2(q.x, 0)).g, texture(tInfo, uv + vec2(q.x, 0)).g), max(texture(tInfo, uv - vec2(0, q.y)).g, texture(tInfo, uv + vec2(0, q.y)).g)));
  if (leaf > .75) return 0.;
  if (leaf > 0.) { jump *= step(.002, other); bend = 0.; }
  // Far away, lines crowd together: keep only silhouettes there, and let those fade into the air.
  float far = 1. / max(max(ic, 1e-5), max(max(i.x, i.y), max(i.z, i.w))), near = smoothstep(45., 12., far);
  return max(smoothstep(.02, .06, jump) * mix(.25, 1., smoothstep(400., 40., far)) * (1. - haze(far)), near * max(smoothstep(.12, .45, bend), .75 * smoothstep(.002, .006, other)));
}

void main() {
  vec2 p = vUv * uSize / uPx;
  vec4 nd = texture(tNormal, vUv);
  vec3 c = paint(vUv, nd);
  c = mix(c, mix(cInk, c * c * .45, .25), edge(vUv, LINE * uPx * .62, nd));
  if (uBeam > 0.) c += .3 * BEAM * uBeam * haloed(rayAt(vUv), nd.w > 0. ? nd.w : 1e4);
  if (uFire != vec3(0.)) c += .3 * uFire * glowing(rayAt(vUv), nd.w > 0. ? nd.w : 1e4);
  c *= 1. + .18 * (.16 * (noise(p * 1.3) - .5) + .12 * (hash(floor(p * uPx)) - .5) + .07 * (fbm(p * .05) - .5));
  o = vec4(max(c, 0.), 1.);
}`

export const finishFragment = /* glsl */ `
in vec2 vUv; out vec4 o;
uniform sampler2D tImage;
uniform vec2 uSize;
uniform float uTilt, uRush, uTime;
float luma(vec3 c) { return dot(sqrt(c), vec3(.3, .6, .1)); }
vec3 smoothEdges(vec2 uv) {
  vec2 q = 1. / uSize;
  vec3 m = textureLod(tImage, uv, 0.).rgb;
  float a = luma(textureLod(tImage, uv + q * vec2(-1, -1), 0.).rgb), b = luma(textureLod(tImage, uv + q * vec2(1, -1), 0.).rgb), c = luma(textureLod(tImage, uv + q * vec2(-1, 1), 0.).rgb), d = luma(textureLod(tImage, uv + q, 0.).rgb), e = luma(m);
  float lo = min(e, min(min(a, b), min(c, d))), hi = max(e, max(max(a, b), max(c, d)));
  if (hi - lo < .06) return m;
  vec2 dir = vec2(-((a + b) - (c + d)), (a + c) - (b + d));
  dir = clamp(dir / (min(abs(dir.x), abs(dir.y)) + max((a + b + c + d) * .03, .008)), -6., 6.) * q;
  vec3 near = .5 * (textureLod(tImage, uv - dir / 6., 0.).rgb + textureLod(tImage, uv + dir / 6., 0.).rgb);
  vec3 wide = near * .5 + .25 * (textureLod(tImage, uv - dir * .5, 0.).rgb + textureLod(tImage, uv + dir * .5, 0.).rgb);
  float l = luma(wide);
  return l < lo || l > hi ? near : wide;
}
float hash(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
// Like a lens that is tilted: sharp in a band across the middle, where the car is, and softer above and below. Speed smears along a line as well.
vec3 soften(vec2 uv, float radius, vec2 smear) {
  vec3 sum = vec3(0);
  for (int i = 0; i < 64; i++) {
    float a = float(i) * 2.39996, r = radius * sqrt((float(i) + .5) / 64.);
    sum += min(textureLod(tImage, uv + r * vec2(cos(a), sin(a)) / uSize - smear * fract(float(i) * .618034), 0.).rgb, 1.);
  }
  return sum / 64.;
}
void main() {
  float radius = uTilt * .015 * uSize.y * smoothstep(.1, .5, abs(vUv.y - .46));
  // Away from where the road goes, and none on the car.
  vec2 out_ = vUv - vec2(.5, .55), wide = out_ * vec2(uSize.x / uSize.y, 1.);
  float off = length(out_ * vec2(1.7, 1.5)), edge = smoothstep(.32, .95, off);
  vec2 smear = out_ * .16 * uRush * edge;
  vec3 c = clamp(radius < .7 && length(smear * uSize) < 1. ? smoothEdges(vUv) : soften(vUv, radius, smear), 0., 1.);
  if (uRush > .02) {
    // Lines of wind, each in its own place for a moment.
    float turn = atan(wide.y, wide.x) * 22., cell = floor(turn), when = floor(uTime * 16. + hash(cell) * 7.), one = hash(cell + when * 61.);
    float line = smoothstep(.5, .1, abs(fract(turn) - .5) / (.12 + .3 * edge)) * smoothstep(.5 + .4 * hash(one * 91.), 1.1, off) * step(.78, one);
    c = mix(c, vec3(1.), clamp(.3 * uRush, 0., .45) * line);
  }
  o = vec4(mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)), 1.);
}`
