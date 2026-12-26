/**
 * The engraver: makes the ink drawings of the world map. A form is sculpted
 * as a formula (a signed distance field), lit, and then cut into lines the way
 * a copperplate engraver would: the lines run around the form, swell in the
 * shade, thin out in the light, and are crossed where it is darkest.
 *
 * For development only: the game loads the finished pictures from `assets/map/`
 * and never this file. See `plates.ts` for the drawings, and how to make them.
 *
 * Depends on: three.js.
 */
import {
  DataTexture,
  FloatType,
  GLSL3,
  Matrix3,
  Mesh,
  NearestFilter,
  NoBlending,
  OrthographicCamera,
  PlaneGeometry,
  RGBAFormat,
  Scene,
  ShaderMaterial,
  Vector2,
  WebGLRenderer,
  WebGLRenderTarget,
} from 'three';

/** Points along one spine, and how many spines a plate may have. */
const SPINE = 62;
const ROWS = 24;
/** Drawn this many times larger, then shrunk, for clean lines. */
const FINER = 2;
/** The plate is worked in tiles, so that no single step holds up the graphics card. */
const TILE = 256;

/** A point of a spine: where, and how thick the body is there. */
export type Knot = readonly [x: number, y: number, z: number, radius: number];

/** A line of the pen, in the plate's units, with y upward. */
export interface Stroke {
  readonly points: readonly (readonly [number, number])[];
  readonly width: number;
}

/** Everything one drawing is made from. */
export interface Plate {
  /** GLSL that defines `vec4 form(vec3 p)`: distance, hatching along, hatching around, kind of skin. */
  readonly form: string;
  /** Bodies along curved lines, from tail to head. The back is on the left of the way they go. */
  readonly spines?: readonly (readonly Knot[])[];
  /** Units across the picture, and its size in pixels. */
  readonly span: number;
  readonly width: number;
  readonly height: number;
  /** How the form is turned toward the viewer, in degrees: around, and tipped. */
  readonly turn?: readonly [number, number];
  /** Pixels between lines. */
  readonly pitch?: number;
  /** Pen lines behind and over the form. */
  readonly behind?: readonly Stroke[];
  readonly over?: readonly Stroke[];
}

/** Evenly spaced points along a smooth line through some knots. */
function follow(knots: readonly Knot[]): { points: Knot[]; along: number[] } {
  const at = (i: number): Knot => knots[Math.min(knots.length - 1, Math.max(0, i))] as Knot;
  const fine: Knot[] = [];
  const along: number[] = [];
  let sum = 0;
  for (let n = 0; n <= 600; n++) {
    const t = (n / 600) * (knots.length - 1);
    const i = Math.min(knots.length - 2, Math.floor(t));
    const f = t - i;
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const p = [0, 1, 2, 3].map((k) => {
      const [w, x, y, z] = [a[k], b[k], c[k], d[k]] as [number, number, number, number];
      return (
        0.5 *
        (2 * x +
          (y - w) * f +
          (2 * w - 5 * x + 4 * y - z) * f * f +
          (3 * x - w - 3 * y + z) * f ** 3)
      );
    }) as unknown as Knot;
    const last = fine[fine.length - 1];
    if (last) sum += Math.hypot(p[0] - last[0], p[1] - last[1], p[2] - last[2]);
    fine.push(p);
    along.push(sum);
  }
  const points: Knot[] = [];
  const lengths: number[] = [];
  for (let n = 0, k = 0; n < SPINE; n++) {
    const want = (n / (SPINE - 1)) * sum;
    while (k < 600 && (along[k] as number) < want) k++;
    points.push(fine[k] as Knot);
    lengths.push(want);
  }
  return { points, along: lengths };
}

/** The spines as a texture: a row of points, then a row of lengths. The last column holds a ball around all. */
function spineTexture(spines: readonly (readonly Knot[])[]): DataTexture {
  const data = new Float32Array(64 * ROWS * 2 * 4);
  spines.forEach((knots, row) => {
    const { points, along } = follow(knots);
    const middle = [0, 1, 2].map(
      (k) => points.reduce((s, p) => s + (p[k] as number), 0) / points.length,
    ) as [number, number, number];
    const reach = Math.max(
      ...points.map((p) => Math.hypot(p[0] - middle[0], p[1] - middle[1], p[2] - middle[2]) + p[3]),
    );
    points.forEach((p, i) => {
      data.set(p, (row * 128 + i) * 4);
      data.set(
        [along[i] as number, along[along.length - 1] as number, 0, 0],
        (row * 128 + 64 + i) * 4,
      );
    });
    data.set([...middle, reach], (row * 128 + 63) * 4);
  });
  const texture = new DataTexture(data, 64, ROWS * 2, RGBAFormat, FloatType);
  texture.needsUpdate = true;
  return texture;
}

/** Shapes and helpers for the forms. */
const SHAPES = /* glsl */ `
precision highp float; precision highp sampler2D;
uniform sampler2D uSpines;
float gInk; float gTone;
float hash(vec2 p) { p = fract(p * vec2(0.1234, 0.3456) * 7.7); p += dot(p, p + 34.23); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { return noise(p) * 0.5 + noise(p * 2.1 + 7.0) * 0.27 + noise(p * 4.3 + 3.0) * 0.15 + noise(p * 8.7) * 0.08; }
float noise3(vec3 p) { float i = floor(p.z), f = fract(p.z); f = f * f * (3.0 - 2.0 * f);
  return mix(noise(p.xy + i * 17.3), noise(p.xy + (i + 1.0) * 17.3), f); }
float fbm3(vec3 p) { return noise3(p) * 0.55 + noise3(p * 2.1 + 5.0) * 0.28 + noise3(p * 4.3) * 0.17; }
mat2 spin(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
float ball(vec3 p, vec3 r) { float k = length(p / r); return k * (k - 1.0) / max(length(p / (r * r)), 1e-4); }
float slab(vec3 p, vec3 b, float r) { vec3 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - r; }
float cone(vec3 p, vec3 a, vec3 b, float r0, float r1) { vec3 v = b - a; float h = clamp(dot(p - a, v) / dot(v, v), 0.0, 1.0); return length(p - a - v * h) - mix(r0, r1, h); }
float soft(float a, float b, float k) { float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
float cut(float a, float b, float k) { return -soft(-a, b, k); }
/** Joins two forms, with a smooth seam of width k. */
vec4 join(vec4 a, vec4 b, float k) { vec4 n = a.x < b.x ? a : b; n.x = soft(a.x, b.x, k); return n; }
vec4 join(vec4 a, vec4 b) { return a.x < b.x ? a : b; }

/** The nearest place on a spine. */
struct Along { float d; float u; float len; float a; float r; float back; float side; float t; };
Along spine(vec3 p, int row) {
  Along s; vec4 all = texelFetch(uSpines, ivec2(63, row * 2), 0);
  float outside = length(p - all.xyz) - all.w;
  if (outside > 60.0) { s.d = outside; s.u = 0.0; s.len = 1.0; s.a = 1.5; s.r = 1.0; s.back = 1e3; s.side = 0.0; s.t = 0.0; return s; }
  float best = 1e9; int at = 0; float part = 0.0; vec4 A = texelFetch(uSpines, ivec2(0, row * 2), 0);
  for (int i = 0; i < ${SPINE - 1}; i++) {
    vec4 B = texelFetch(uSpines, ivec2(i + 1, row * 2), 0);
    vec3 v = B.xyz - A.xyz; float h = clamp(dot(p - A.xyz, v) / dot(v, v), 0.0, 1.0);
    float d = length(p - A.xyz - v * h) - mix(A.w, B.w, h);
    if (d < best) { best = d; at = i; part = h; }
    A = B;
  }
  vec4 a = texelFetch(uSpines, ivec2(at, row * 2), 0), b = texelFetch(uSpines, ivec2(at + 1, row * 2), 0);
  vec4 a0 = texelFetch(uSpines, ivec2(max(at - 1, 0), row * 2), 0), b1 = texelFetch(uSpines, ivec2(min(at + 2, ${SPINE - 1}), row * 2), 0);
  vec3 way = normalize(mix(b.xyz - a0.xyz, b1.xyz - a.xyz, part));
  vec3 q = p - mix(a.xyz, b.xyz, part);
  vec3 side = normalize(vec3(0, 0, 1) - way * way.z); vec3 back = cross(way, side);
  s.back = dot(q, back); s.side = dot(q, side);
  s.a = atan(s.side, s.back); s.d = best; s.r = mix(a.w, b.w, part);
  vec2 l0 = texelFetch(uSpines, ivec2(at, row * 2 + 1), 0).xy; s.u = mix(l0.x, texelFetch(uSpines, ivec2(at + 1, row * 2 + 1), 0).x, part); s.len = l0.y; s.t = s.u / s.len; s.u += dot(q, way) * 0.5;
  return s;
}
/** Overlapping scales. Gives how high the skin is, from 0 to 1, and marks their edges. */
float scales(vec2 at) {
  float high = 0.0, edge = 9.0;
  for (int k = 0; k < 2; k++) {
    float row = floor(at.x) + float(k) ; float x = at.y + mod(row, 2.0) * 0.5;
    vec2 q = vec2((at.x - row) + 0.0, fract(x) - 0.5);
    float d = length(vec2(q.x, q.y * 1.75));
    if (d < 1.0 && float(k) < 0.5) { high = d * d; edge = d; }
  }
  gInk = max(gInk, smoothstep(0.84, 0.9, edge) * (1.0 - step(1.0, edge)) * 0.9);
  return edge > 8.0 ? 0.25 : high;
}
/** A fin: skin between spines that fan out from the origin, in the plane of x and y. */
vec4 fan(vec3 q, float from, float to, float reach, float rays, float ragged) {
  float r = length(q.xy), th = atan(q.y, q.x), t = (th - from) / (to - from);
  float rib = abs(cos(3.14159 * t * rays));
  float far = reach * (1.0 - ragged * (1.0 - pow(rib, 1.5)) ) * (0.8 + 0.2 * sin(3.14159 * clamp(t, 0.0, 1.0)));
  float beyond = max(max(-t, t - 1.0) * abs(to - from) * r, r - far);
  float thick = 2.2 + 3.4 * smoothstep(0.86, 1.0, rib) * (1.0 - r / reach) + 5.0 * exp(-r / 22.0);
  float d = max(abs(q.z) - thick, beyond) * 0.62;
  if (d < 1.5) { gInk = max(gInk, smoothstep(0.93, 0.985, rib) * 0.75 * step(0.0, t) * step(t, 1.0)); gTone = max(gTone, 0.16 * (1.0 - rib) + 0.2 * exp(-r / 40.0)); }
  return vec4(d, r * 1.05, th * reach * 0.7, 2.0);
}
`;

/** Finds the form behind every pixel, and how it is lit. */
const SCULPT = /* glsl */ `
layout(location = 0) out vec4 oForm; layout(location = 1) out vec4 oCut;
uniform vec2 uSize; uniform float uSpan; uniform mat3 uTurn;
void main() {
  vec2 at = (gl_FragCoord.xy - 0.5 * uSize) * uSpan / uSize.x;
  vec3 eye = uTurn * vec3(at, 900.0), way = uTurn * vec3(0, 0, -1), sun = normalize(uTurn * vec3(-0.55, 0.66, 0.52));
  float t = 0.0; bool hit = false; vec4 h;
  for (int i = 0; i < 190; i++) {
    h = form(eye + way * t);
    if (h.x < 0.35) { hit = true; break; }
    t += h.x * 0.62; if (t > 1800.0) break;
  }
  if (!hit) { oForm = vec4(0, 0, 0, -1e4); oCut = vec4(0); return; }
  vec3 p = eye + way * t;
  gInk = 0.0; gTone = 0.0; h = form(p); float ink = gInk, tone = gTone;
  vec3 n = vec3(0);
  for (int i = 0; i < 4; i++) { vec3 e = 0.5773 * (2.0 * vec3((((i + 3) >> 1) & 1), ((i >> 1) & 1), (i & 1)) - 1.0); n += e * form(p + e * 0.9).x; }
  n = normalize(n);
  float open = 0.0, lit = 1.0, s = 14.0;
  for (int i = 0; i < 6; i++) { float r = 4.0 + float(i) * float(i) * 2.6; open += clamp((r - form(p + n * r).x) / r, 0.0, 1.0) * (1.0 - float(i) * 0.12); }
  for (int i = 0; i < 40; i++) { float d = form(p + n * 7.0 + sun * s).x; lit = min(lit, 0.35 + 9.0 * d / s); s += clamp(d, 4.0, 26.0); if (lit < 0.05 || s > 420.0) break; }
  float light = dot(n, sun);
  float dark = 0.86 - 1.04 * max(light, 0.0) * mix(0.3, 1.0, clamp(lit, 0.0, 1.0)) + 0.2 * max(-light, 0.0) + open * 0.15 + tone;
  oForm = vec4(transpose(uTurn) * n, -t); oCut = vec4(h.y, h.z, dark, ink);
}`;

/** Cuts the lit form into lines. */
const ENGRAVE = /* glsl */ `
precision highp float; precision highp sampler2D;
uniform sampler2D tForm; uniform sampler2D tCut; uniform vec2 uSize; uniform float uPitch; uniform float uFine;
out vec4 oColour;
float hash(vec2 p) { p = fract(p * vec2(0.1234, 0.3456) * 7.7); p += dot(p, p + 34.23); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float lines(float along, float width) {
  if (width < 0.03) return 0.0;
  float grown = max(length(vec2(dFdx(along), dFdy(along))), 1e-4);
  // Where the form turns away, every other line stops, as an engraver would lift the tool.
  float pitch = uPitch; if (grown > 1.9) pitch *= 2.0; if (grown > 3.8) pitch *= 2.0;
  float f = abs(fract(along / pitch) - 0.5) * 2.0;
  return clamp((width - f) * pitch * 0.5 / grown + 0.5, 0.0, 1.0);
}
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy); vec2 px = gl_FragCoord.xy / uFine;
  vec4 F = texelFetch(tForm, at, 0), C = texelFetch(tCut, at, 0);
  bool body = F.w > -9000.0;
  float shade = body ? C.z : 0.6, edge = 0.0;
  for (int i = 0; i < 16; i++) {
    float a = float(i) * 0.3927; vec2 way = vec2(cos(a), sin(a));
    for (int k = 1; k <= 4; k++) {
      float r = float(k) * 0.72 * uFine;
      vec4 G = texelFetch(tForm, clamp(at + ivec2(round(way * r)), ivec2(0), ivec2(uSize) - 1), 0);
      bool other = G.w > -9000.0;
      float jump = body != other ? 1.0 : smoothstep(9.0, 16.0, abs(G.w - F.w) - r * 1.5);
      if (body && other) jump = max(jump, k > 1 ? 0.0 : 0.7 * smoothstep(0.35, -0.1, dot(F.xyz, G.xyz)));
      // Outlines are heavier on the side away from the light.
      float heavy = 1.0 + 2.0 * smoothstep(-0.5, 0.9, dot(way, vec2(-0.6, 0.75)) * (body ? 1.0 : -1.0)) * smoothstep(0.2, 0.9, shade + (body ? 0.0 : 0.3));
      if (float(k) * 0.72 <= heavy) edge = max(edge, jump);
    }
  }
  float ink = 0.0;
  if (body) {
    float d = clamp(shade, 0.0, 1.25);
    float shake = (noise(px * 0.045) - 0.5) * uPitch * 1.1 + (noise(px * 0.18) - 0.5) * uPitch * 0.22;
    float u = C.x * uFine + shake, v = C.y * uFine + shake;
    ink = lines(u, clamp((d - 0.16) * 0.86, 0.0, 0.76));
    ink = max(ink, lines(u * 0.62 + v * 0.8, clamp((d - 0.56) * 0.95, 0.0, 0.6)));
    ink = max(ink, lines(v * 0.8 - u * 0.62, clamp((d - 0.88) * 1.2, 0.0, 0.55)));
    ink = max(ink, C.w);
  }
  ink = max(ink, edge);
  ink *= 0.84 + 0.2 * noise(px * 0.6) - 0.16 * smoothstep(0.62, 0.8, noise(px * 0.21 + 9.0));
  vec3 paper = vec3(0.925, 0.85, 0.685) * (1.0 - 0.13 * smoothstep(0.35, 1.0, shade));
  vec3 colour = mix(body ? paper : vec3(0.19, 0.125, 0.08), vec3(0.19, 0.125, 0.08), ink);
  float alpha = body ? max(0.9, ink) : ink;
  oColour = vec4(colour * alpha, alpha);
}`;

const VERTEX = 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }';

let renderer: WebGLRenderer | undefined;

/** Draws a line as a nib does: thin where it starts and ends. */
function ink(g: CanvasRenderingContext2D, plate: Plate, { points, width }: Stroke): void {
  const scale = plate.width / plate.span;
  const smooth = follow(points.map(([x, y]) => [x, y, 0, 0] as const)).points;
  g.fillStyle = 'rgb(48, 32, 20)';
  const left: [number, number][] = [];
  const right: [number, number][] = [];
  smooth.forEach((p, i) => {
    const a = smooth[Math.max(0, i - 1)] as Knot;
    const b = smooth[Math.min(smooth.length - 1, i + 1)] as Knot;
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const t = i / (smooth.length - 1);
    const half =
      width * (0.18 + 0.82 * Math.sin(Math.PI * Math.min(1, Math.max(0, t))) ** 0.6) * 0.5;
    const nx = (-(b[1] - a[1]) / long) * half;
    const ny = ((b[0] - a[0]) / long) * half;
    const put = (x: number, y: number): [number, number] => [
      plate.width / 2 + x * scale,
      plate.height / 2 - y * scale,
    ];
    left.push(put(p[0] + nx, p[1] + ny));
    right.unshift(put(p[0] - nx, p[1] - ny));
  });
  g.beginPath();
  [...left, ...right].forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.fill();
}

/** Makes a drawing. */
export async function engrave(plate: Plate): Promise<HTMLCanvasElement> {
  renderer ??= new WebGLRenderer({
    alpha: true,
    premultipliedAlpha: true,
    preserveDrawingBuffer: true,
  });
  const [w, h] = [plate.width * FINER, plate.height * FINER];
  renderer.setPixelRatio(1);
  renderer.setSize(w, h, false);
  const size = new Vector2(w, h);
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const [around, tipped] = (plate.turn ?? [0, 0]).map((a) => (a * Math.PI) / 180) as [
    number,
    number,
  ];
  const [ca, sa, ct, st] = [Math.cos(around), Math.sin(around), Math.cos(tipped), Math.sin(tipped)];
  const turn = new Matrix3().set(ca, -sa * st, sa * ct, 0, ct, st, -sa, -ca * st, ca * ct);
  const target = new WebGLRenderTarget(w, h, {
    count: 2,
    type: FloatType,
    minFilter: NearestFilter,
    magFilter: NearestFilter,
    depthBuffer: false,
  });
  const make = (
    fragmentShader: string,
    uniforms: Record<string, { value: unknown }>,
  ): ShaderMaterial =>
    new ShaderMaterial({
      glslVersion: GLSL3,
      vertexShader: VERTEX,
      fragmentShader,
      uniforms,
      blending: NoBlending,
      depthTest: false,
    });
  const spines = spineTexture(plate.spines ?? []);
  const sculpt = make(`${SHAPES}\n${plate.form}\n${SCULPT}`, {
    uSpines: { value: spines },
    uSize: { value: size },
    uSpan: { value: plate.span },
    uTurn: { value: turn },
  });
  const cut = make(ENGRAVE, {
    tForm: { value: target.textures[0] },
    tCut: { value: target.textures[1] },
    uSize: { value: size },
    uFine: { value: FINER },
    uPitch: { value: (plate.pitch ?? 4.2) * FINER },
  });
  const quad = new Mesh(new PlaneGeometry(2, 2), sculpt);
  quad.frustumCulled = false;
  const scene = new Scene();
  scene.add(quad);
  target.scissorTest = true;
  for (let y = 0; y < h; y += TILE) {
    for (let x = 0; x < w; x += TILE) {
      target.scissor.set(x, y, TILE, TILE);
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      renderer.getContext().finish();
    }
    await new Promise((done) => setTimeout(done, 0));
  }
  quad.material = cut;
  renderer.setRenderTarget(null);
  renderer.render(scene, camera);

  const canvas = document.createElement('canvas');
  canvas.width = plate.width;
  canvas.height = plate.height;
  const g = canvas.getContext('2d');
  if (!g) throw new Error('No canvas.');
  g.imageSmoothingQuality = 'high';
  for (const stroke of plate.behind ?? []) ink(g, plate, stroke);
  g.drawImage(renderer.domElement, 0, 0, plate.width, plate.height);
  for (const stroke of plate.over ?? []) ink(g, plate, stroke);
  for (const each of [target, spines, sculpt, cut, quad.geometry]) each.dispose();
  return canvas;
}

/** Engraves signs side by side on one sheet, eight across and four down, each `size` pixels wide. */
export async function engraveSigns(
  signs: readonly (Plate | undefined)[],
  size = 256,
): Promise<HTMLCanvasElement> {
  const sheet = document.createElement('canvas');
  sheet.width = size * 8;
  sheet.height = size * 4;
  const pen = sheet.getContext('2d');
  if (!pen) throw new Error('This browser cannot draw.');
  pen.imageSmoothingQuality = 'high';
  for (const [i, sign] of signs.entries()) {
    if (!sign) continue;
    pen.drawImage(await engrave(sign), (i % 8) * size, Math.floor(i / 8) * size, size, size);
  }
  return sheet;
}
