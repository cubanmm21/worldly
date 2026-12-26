/**
 * The drawings of the world map, for the engraver: sea beasts, a ship, and the
 * signs for land and settlements. To make them again, open the game in
 * development and run in the browser's console:
 *
 *   (await import('/src/ui/stage/chart/studio/plates.ts')).PLATES
 *
 * and give one to `engrave` (engraver.ts). The results are in `assets/map/`.
 *
 * Depends on: engraver.ts.
 */
import type { Knot, Plate, Stroke } from './engraver';

/** A small repeatable random number for a line of a drawing. */
const chance = (n: number): number => {
  const s = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return s - Math.floor(s);
};

/** Water around something: rows of long, broken ripples, closer together farther away. */
function water(from: number, to: number, top: number, rows: number, seed = 1): Stroke[] {
  const strokes: Stroke[] = [];
  for (let row = 0; row < rows; row++) {
    const y = top - row * (7 + row * 0.9);
    const bulge = Math.sin((Math.PI * (row + 0.8)) / (rows + 0.6));
    const [left, right] = [from + (1 - bulge) * 120, to - (1 - bulge) * 120];
    for (let x = left + chance(row * 7 + seed) * 50, k = 0; x < right; k++) {
      const long = 34 + chance(row * 31 + k * 3 + seed) * 120;
      const end = Math.min(right, x + long);
      const points: [number, number][] = [];
      for (let q = x; q <= end; q += 9) {
        const roll = q * 0.105 + row * 1.9 + chance(row + seed) * 5;
        points.push([
          q,
          y + Math.abs(Math.sin(roll)) * (3.2 + row * 0.35) + Math.sin(q * 0.023 + row) * 2.4,
        ]);
      }
      if (points.length > 2)
        strokes.push({ points, width: 1.2 + chance(k + row * 5) * 0.9 + row * 0.05 });
      x = end + 5 + chance(k * 13 + row + seed) * 38;
    }
  }
  return strokes;
}

/** GLSL: the head of a dragon, looking along +x, about 200 long. Its eyes, teeth, and ears are its own. */
const DRAGON_HEAD = /* glsl */ `
vec4 dragonHead(vec3 q) {
  vec3 m = vec3(q.xy, abs(q.z));
  float wrinkle = (fbm(vec2(q.x * 0.06, q.y * 0.09 + m.z * 0.05)) - 0.5) * 7.0;
  float folds = sin(q.x * 0.34 + q.y * 0.16 + fbm(q.xy * 0.03) * 6.0) * 1.3 * smoothstep(110.0, 20.0, q.x);
  // The skull and upper jaw.
  float d = ball(q - vec3(-6, 4, 0), vec3(58, 43, 41));
  d = soft(d, cone(q, vec3(22, 6, 0), vec3(120, -4, 0), 33.0, 19.0), 26.0);
  d = soft(d, ball(m - vec3(118, 2, 9), vec3(23, 17, 14)), 12.0);
  d = soft(d, cone(m, vec3(8, 27, 23), vec3(60, 25, 22), 13.0, 6.0), 9.0);
  d = soft(d, cone(m, vec3(-26, 2, 34), vec3(18, -14, 32), 17.0, 11.0), 16.0);
  d = soft(d, cone(m, vec3(54, 13, 15), vec3(112, 14, 9), 7.0, 5.0), 9.0);
  // Lips curl over the teeth.
  d = soft(d, cone(m, vec3(34, -17, 26), vec3(120, -17, 13), 6.0, 5.0), 6.0);
  d = cut(d, ball(m - vec3(131, 9, 14), vec3(8, 5, 5)), 4.0);
  d = cut(d, ball(m - vec3(37, 14, 36), vec3(17, 11, 12)), 6.0);
  d += (wrinkle * 0.35 + folds) * 0.6;
  // The lower jaw hangs open.
  vec3 j = q - vec3(6, -22, 0); j.xy = spin(0.4) * j.xy; vec3 k = vec3(j.xy, abs(j.z));
  float jaw = cone(j, vec3(-4, -4, 0), vec3(104, -4, 0), 21.0, 13.0);
  jaw = soft(jaw, cone(k, vec3(10, 6, 20), vec3(106, 7, 8), 6.0, 5.0), 6.0);
  jaw = cut(jaw, slab(j - vec3(62, 13, 0), vec3(56, 11, 13), 8.0), 5.0);
  jaw += folds * 0.5;
  d = soft(d, jaw, 11.0);
  vec4 h = vec4(d, q.x * 0.95 + q.y * 0.25, atan(q.z, q.y) * 38.0, 0.0);
  // Eyes, with slit pupils and heavy lids.
  float eye = length(m - vec3(37, 14, 33)) - 11.0;
  if (eye < 2.0) { vec2 look = m.xy - vec2(42, 14); gInk = max(gInk, smoothstep(1.0, 0.75, length(look / vec2(3.0, 8.0)))); gTone = max(gTone, -0.35); }
  h = join(h, vec4(eye, q.x, q.y, 1.0));
  h = join(h, vec4(min(cone(m, vec3(22, 24, 39), vec3(54, 21, 36), 5.0, 3.2), cone(m, vec3(25, 5, 40), vec3(50, 4, 38), 3.6, 2.6)), q.x, q.z, 0.0), 4.0);
  // Teeth, long in front.
  float teeth = 1e3;
  for (int i = 0; i < 9; i++) {
    float f = float(i), x = 42.0 + f * 10.4, tall = 11.0 + 5.0 * sin(f * 2.4) + (i > 6 ? 11.0 : 0.0);
    teeth = min(teeth, cone(m, vec3(x, -18, 24.0 - f * 1.35), vec3(x + 1.5, -20.0 - tall, 22.0 - f * 1.3), 4.0, 0.5));
    teeth = min(teeth, cone(k, vec3(x - 4.0, 6, 18.0 - f * 1.2), vec3(x - 2.0, 9.0 + tall * 0.85, 18.0 - f * 1.2), 3.8, 0.5));
  }
  if (teeth < 1.0) gTone = min(gTone, -0.3);
  h = join(h, vec4(teeth, q.y, q.x, 1.0));
  // Horns sweep back; frilled ears stand behind the cheeks.
  vec3 b = m - vec3(-22, 34, 22); float sweep = clamp(-b.x / 108.0, 0.0, 1.0);
  b.y -= 34.0 * sin(sweep * 2.4); b.z -= sweep * 20.0;
  float horn = (length(b.yz) - mix(11.0, 1.2, sweep) - 0.9 * sin(b.x * 0.75)) * 0.75; horn = max(horn, max(b.x - 6.0, -b.x - 108.0));
  h = join(h, vec4(horn, b.x * 1.1, atan(b.z, b.y) * 10.0, 1.0), 5.0);
  vec3 e = m - vec3(-30, -4, 32); e.xz = spin(-0.5) * e.xz;
  h = join(h, fan(vec3(-e.x, e.y, e.z), -0.75, 0.9, 86.0, 5.0, 0.42), 5.0);
  vec3 g = q - vec3(-6, -36, 0); 
  h = join(h, fan(vec3(-g.y, -g.x, g.z), -0.2, 1.0, 58.0, 4.0, 0.5), 6.0);
  return h;
}
`;

/** GLSL: a scaled body along a spine, with a ridge of spines on its back. */
const SCALED = /* glsl */ `
vec4 scaled(vec3 p, int row, float size, float ridge) {
  Along s = spine(p, row);
  if (s.d > 70.0 + ridge) return vec4(s.d - ridge * 1.3, 0, 0, 0);
  float a = abs(s.a), around = s.a * s.r;
  float girth = max(8.0, floor(6.2832 * s.r / size + 0.5));
  float skin;
  if (a < 2.05) skin = scales(vec2(-s.u / size * 1.12, s.a / 6.2832 * girth)) * 3.6;
  else { float plate = fract(-s.u / (size * 0.85)); skin = plate * 5.0; if (abs(s.d) < 6.0) gInk = max(gInk, smoothstep(0.9, 0.97, plate) * 0.9); }
  float d = (s.d - skin * clamp(s.r / 40.0, 0.2, 1.1)) * 0.8;
  vec4 h = vec4(d, s.u, around, 0.0);
  float ray = fract(s.u / (size * 1.75)); float high = ridge * (0.12 + 0.88 * pow(1.0 - ray, 1.25)) * smoothstep(0.0, 0.12, s.t) * smoothstep(1.0, 0.93, s.t);
  float fin = max(abs(s.side) - 2.6 * (1.0 - 0.6 * clamp((s.back - s.r) / max(high, 1.0), 0.0, 1.0)), max(s.back - s.r - high, s.r * 0.6 - s.back)) * 0.5;
  fin = max(fin, abs(s.u - s.t * s.len) - 5.0);
  if (fin < 1.0) { gInk = max(gInk, smoothstep(0.12, 0.04, ray) * 0.7); gTone = max(gTone, 0.12); }
  return join(h, vec4(fin, s.back, s.u * 0.6, 2.0), 3.0);
}
`;

const serpent: Plate = {
  span: 1024,
  width: 1024,
  height: 900,
  spines: [
    [
      [36, -330, 0, 66],
      [-26, -190, 6, 68],
      [-72, -60, 14, 62],
      [-40, 70, 20, 54],
      [-62, 190, 26, 47],
      [-140, 262, 30, 43],
      [-206, 250, 34, 41],
    ],
    [
      [296, -340, -30, 56],
      [282, -180, -30, 60],
      [212, -52, -26, 63],
      [118, -44, -22, 64],
      [44, -170, -20, 64],
      [22, -340, -20, 62],
    ],
    [
      [456, -340, -50, 30],
      [446, -230, -50, 36],
      [394, -148, -46, 41],
      [326, -170, -42, 45],
      [290, -260, -40, 48],
      [282, -350, -40, 48],
    ],
    [
      [420, 6, -10, 3],
      [470, -70, -20, 9],
      [492, -160, -30, 15],
      [474, -260, -36, 21],
      [440, -350, -40, 26],
    ],
  ],
  form: /* glsl */ `
    ${DRAGON_HEAD}
    ${SCALED}
    vec4 form(vec3 p) {
      vec4 h = scaled(p, 0, 21.0, 40.0);
      h = join(h, scaled(p, 1, 21.0, 44.0));
      h = join(h, scaled(p, 2, 17.0, 34.0));
      h = join(h, scaled(p, 3, 12.0, 14.0));
      vec3 q = p - vec3(-236, 246, 38); q.xz = spin(0.32) * q.xz; q.x = -q.x; q.z = -q.z; q.xy = spin(0.16) * q.xy;
      float near = length(q - vec3(20, 0, 0)) - 190.0;
      h = near > 30.0 ? join(h, vec4(near, 0, 0, 0)) : join(h, dragonHead(q), 16.0);
      vec3 f = p - vec3(420, 6, -10); f.xy = spin(-0.5) * f.xy;
      h = join(h, fan(vec3(f.y, f.x, f.z), -1.25, 1.25, 92.0, 6.0, 0.45), 3.0);
      // The water's surface hides the rest.
      float sea = -232.0 + sin(p.x * 0.05) * 4.0;
      h.x = max(h.x, sea - p.y);
      return h;
    }`,
  over: water(-190, 512, -236, 11, 3),
};

/** Eight arms, each curling its own way: from the tip to the body. */
const ARMS: readonly (readonly Knot[])[] = [
  [
    [-318, 236, 40, 3],
    [-362, 270, 40, 6],
    [-398, 214, 34, 10],
    [-350, 130, 26, 16],
    [-300, 20, 30, 24],
    [-214, -78, 20, 34],
    [-70, -60, 0, 46],
  ],
  [
    [352, 292, -30, 3],
    [306, 268, -30, 6],
    [312, 200, -26, 10],
    [372, 140, -20, 15],
    [362, 30, 0, 23],
    [240, -66, 6, 34],
    [70, -60, 0, 46],
  ],
  [
    [-396, -176, 70, 3],
    [-352, -150, 76, 7],
    [-384, -92, 74, 11],
    [-452, -130, 66, 15],
    [-420, -242, 60, 22],
    [-270, -226, 56, 31],
    [-60, -90, 34, 44],
  ],
  [
    [436, -96, 60, 3],
    [398, -70, 64, 7],
    [372, -122, 66, 11],
    [430, -190, 60, 16],
    [360, -284, 56, 23],
    [220, -220, 50, 32],
    [56, -90, 34, 44],
  ],
  [
    [-196, -302, 120, 3],
    [-168, -270, 118, 7],
    [-212, -246, 116, 12],
    [-276, -306, 104, 17],
    [-222, -388, 98, 23],
    [-120, -290, 86, 31],
    [-24, -110, 60, 42],
  ],
  [
    [196, -396, 110, 3],
    [222, -362, 110, 7],
    [184, -334, 110, 12],
    [122, -384, 100, 17],
    [146, -430, 96, 21],
    [90, -286, 90, 31],
    [26, -110, 60, 42],
  ],
  [
    [-470, 60, -70, 3],
    [-440, 92, -70, 7],
    [-410, 50, -66, 11],
    [-440, -20, -60, 16],
    [-330, -100, -56, 26],
    [-180, -110, -50, 36],
    [-60, -60, -20, 44],
  ],
  [
    [474, 100, -70, 3],
    [446, 66, -70, 7],
    [476, 20, -66, 11],
    [440, -40, -60, 16],
    [320, -120, -56, 26],
    [180, -110, -50, 36],
    [60, -60, -20, 44],
  ],
];

const kraken: Plate = {
  span: 1024,
  width: 1024,
  height: 940,
  spines: ARMS,
  form: /* glsl */ `
    vec4 arm(vec3 p, int row) {
      Along s = spine(p, row);
      if (s.d > 60.0) return vec4(s.d, 0, 0, 0);
      float warts = pow(noise(vec2(s.u, s.a * s.r) * 0.13 + float(row) * 9.0), 3.0) * 5.0;
      float d = s.d + 1.5 - warts * clamp(s.r / 30.0, 0.0, 1.0);
      // Two rows of suckers along the underside, turned a little to the viewer.
      float under = row % 2 == 0 ? -1.0 : 1.0; float turned = s.a * under;
      float gap = 7.0 + s.r * 0.62; float k = floor(s.u / gap);
      vec2 cup = vec2((fract(s.u / gap) - 0.5) * gap, (abs(turned - 2.15) - 0.36) * s.r);
      float ring = length(cup), wide = min(gap * 0.46, s.r * 0.36);
      if (s.r > 5.0) { d -= 5.0 * smoothstep(wide, wide * 0.72, ring) * clamp(s.r / 22.0, 0.3, 1.0); d += 7.0 * smoothstep(wide * 0.55, wide * 0.3, ring) * clamp(s.r / 22.0, 0.3, 1.0);
        if (abs(s.d) < 9.0) { gInk = max(gInk, smoothstep(wide * 0.36, wide * 0.24, ring)); gTone -= 0.22 * smoothstep(wide, wide * 0.8, ring); } }
      return vec4(d * 0.75, s.u, s.a * s.r, 0.0);
    }
    vec4 form(vec3 p) {
      vec4 h = arm(p, 0);
      for (int i = 1; i < 8; i++) h = join(h, arm(p, i), 9.0);
      vec3 q = p; q.x += sin(p.y * 0.006) * 24.0; vec3 m = vec3(abs(q.x), q.yz);
      // The mantle: a wrinkled bag, above a broad head with two staring eyes.
      float d = ball(q - vec3(6, 232, -14), vec3(136, 190, 118));
      d = soft(d, ball(q - vec3(0, 30, 6), vec3(112, 92, 92)), 60.0);
      d = soft(d, ball(m - vec3(66, 40, 62), vec3(50, 44, 40)), 26.0);
      d = cut(d, ball(m - vec3(82, 44, 100), vec3(32, 26, 24)), 10.0);
      float folds = sin((q.y + fbm(q.xy * 0.012) * 90.0) * 0.12) * 2.4 * smoothstep(250.0, 60.0, abs(q.y - 60.0));
      float veins = abs(noise(vec2(q.x * 0.022, q.y * 0.011) + fbm(q.xy * 0.02) * 1.7) - 0.5);
      d += folds + 5.0 * smoothstep(0.06, 0.0, veins) - pow(noise3(p * 0.075), 3.0) * 13.0;
      h = join(h, vec4(d * 0.72, q.y + q.x * 0.1, atan(q.x, q.z) * 120.0, 0.0), 34.0);
      float eye = length(m - vec3(80, 42, 84)) - 25.0;
      if (eye < 2.0) { vec2 look = m.xy - vec2(84, 42); float l = length(look); gInk = max(gInk, max(smoothstep(1.0, 0.85, length(look / vec2(17.0, 6.5))), smoothstep(1.6, 0.6, abs(l - 19.0)))); gTone = max(gTone, 0.1 * step(l, 19.0)); if (length(look - vec2(-7, 8)) < 4.0) { gInk = 0.0; gTone = -1.0; } }
      h = join(h, vec4(eye * 0.9, m.x, m.y, 1.0));
      h = join(h, vec4(min(cone(m, vec3(46, 64, 96), vec3(112, 74, 82), 10.0, 7.0), cone(m, vec3(52, 16, 98), vec3(106, 18, 88), 6.0, 5.0)) + folds * 0.3, m.x, m.z, 0.0), 9.0);
      return h;
    }`,
};

const leviathan: Plate = {
  span: 1120,
  width: 1024,
  height: 760,
  turn: [14, 6],
  spines: [
    [
      [446, 150, 0, 15],
      [414, 60, 0, 28],
      [330, -30, 0, 58],
      [190, -70, 0, 112],
      [40, -66, 0, 152],
      [-120, -52, 0, 166],
      [-260, -52, 0, 150],
      [-330, -60, 0, 128],
    ],
    [
      [-470, 104, 96, 3],
      [-498, 40, 104, 11],
      [-468, -34, 104, 18],
      [-400, -76, 96, 23],
      [-340, -84, 84, 26],
    ],
    [
      [-440, 86, 60, 3],
      [-450, 30, 66, 9],
      [-420, -20, 70, 14],
      [-370, -50, 70, 18],
      [-330, -62, 60, 20],
    ],
  ],
  form: /* glsl */ `
    vec4 form(vec3 p) {
      Along s = spine(p, 0); vec3 m = vec3(p.xy, abs(p.z));
      float rough = fbm(vec2(s.u * 0.03, s.a * s.r * 0.03)) * 8.0 + pow(noise(vec2(s.u, s.a * s.r) * 0.09), 4.0) * 9.0;
      float below = smoothstep(1.75, 1.95, abs(s.a)) * smoothstep(0.35, 0.55, s.t);
      float groove = pow(abs(sin(s.a * 21.0)), 0.4) * 8.0 * below;
      float d = s.d - rough * 0.5 + groove * -0.5;
      if (s.d < 12.0) { gInk = max(gInk, below * smoothstep(0.24, 0.1, abs(sin(s.a * 21.0))) * 0.9); gTone -= below * 0.12; }
      // A blunt brow over a gaping mouth.
      d = soft(d, ball(m - vec3(-318, 40, 0), vec3(120, 92, 118)), 60.0);
      d = soft(d, cone(m, vec3(-330, 58, 70), vec3(-230, 66, 118), 26.0, 20.0), 24.0);
      vec3 j = p - vec3(-330, -92, 0); j.xy = spin(-0.16) * j.xy;
      float gape = slab(j - vec3(-70, 10, 0), vec3(170, 34, 104), 34.0);
      d = cut(d, gape, 14.0);
      vec4 h = vec4(d * 0.74, s.u, s.a * s.r, 0.0);
      if (gape < 5.0) gTone += 0.45;
      float tongue = ball(j - vec3(-30, -24, 0), vec3(110, 17, 56)); h = join(h, vec4(tongue, j.x, j.z, 0.0), 8.0);
      float teeth = 1e3;
      for (int i = 0; i < 11; i++) {
        float a = 1.5 * float(i) / 10.0; vec3 q = vec3(j.xy, abs(j.z)); vec2 rim = vec2(-70.0 - 0.0 * a, 0.0);
        vec3 at = vec3(-60.0 - cos(a) * 58.0 + (i > 7 ? float(i - 7) * 34.0 : 0.0), 0.0, sin(a) * 92.0);
        teeth = min(teeth, cone(q, at + vec3(0, 46, 0), at + vec3(-3, 12.0 - 9.0 * sin(float(i) * 2.2), 0), 9.0, 0.8));
        teeth = min(teeth, cone(q, at + vec3(8, -30, 0), at + vec3(4, 4.0 + 8.0 * sin(float(i) * 1.7), 0), 8.0, 0.8));
      }
      if (teeth < 1.0) gTone = -0.35;
      h = join(h, vec4(teeth, p.y, p.x, 1.0));
      // Tusks, eyes under heavy lids, and a pair of flippers.
      for (int i = 1; i < 3; i++) { Along t = spine(p, i); if (t.d < 6.0) gTone = -0.2; h = join(h, vec4(t.d - 0.7 * sin(t.u * 0.6), t.u, t.a * t.r, 1.0), 5.0); }
      float eye = length(m - vec3(-262, 34, 122)) - 17.0;
      if (eye < 2.0) { float l = length(m.xy - vec2(-266, 33)); gInk = max(gInk, max(smoothstep(8.0, 6.5, l), smoothstep(1.4, 0.5, abs(l - 11.5)))); gTone = -0.1; }
      h = join(h, vec4(eye, p.x, p.y, 1.0));
      float lids = 1e3; for (int i = 0; i < 4; i++) { float f = float(i); lids = min(lids, cone(m, vec3(-290.0 - f * 5.0, 42.0 + f * 11.0, 128.0 - f * 5.0), vec3(-234.0 + f * 7.0, 44.0 + f * 11.0, 130.0 - f * 7.0), 6.5, 5.0)); lids = min(lids, i < 3 ? cone(m, vec3(-286.0 - f * 4.0, 21.0 - f * 9.0, 130), vec3(-238.0 + f * 5.0, 20.0 - f * 9.0, 132), 4.4, 3.6) : 1e3); }
      h = join(h, vec4(lids, p.x, p.y, 0.0), 8.0);
      vec3 f = m - vec3(-120, -120, 118); f.yz = spin(-0.75) * f.yz; f.xy = spin(0.5) * f.xy;
      h = join(h, fan(vec3(-f.y, f.x, f.z), -0.35, 0.95, 178.0, 6.0, 0.16), 20.0);
      // The tail's two flukes.
      vec3 t = p - vec3(444, 138, 0); t.xy = spin(-0.5) * t.xy; vec3 w = vec3(abs(t.z), t.y, t.x);
      t = vec3(t.y, abs(t.z), t.x); h = join(h, fan(vec3(t.x, t.y, t.z), 0.12, 1.45, 128.0, 6.0, 0.22), 12.0);
      vec3 b = p - vec3(120, 60, 0); h = join(h, fan(vec3(b.y, b.x, b.z), -0.2, 0.95, 92.0, 5.0, 0.35), 14.0);
      h.x = max(h.x, -168.0 + sin(p.x * 0.04) * 5.0 - p.y);
      return h;
    }`,
  behind: [-2.2, -1.5, -0.8, -0.2, 0.4, 1, 1.7, 2.3].flatMap((k, i) => [
    {
      points: [
        [-206, 120],
        [-208 + k * 14, 214 + (i % 3) * 14],
        [-206 + k * 40, 268 - Math.abs(k) * 12],
        [-204 + k * 66, 226 - Math.abs(k) * 22],
        [-204 + k * 78, 170 - Math.abs(k) * 8],
      ],
      width: 3.4,
    },
    {
      points: [
        [-206, 130],
        [-206 + k * 9, 196],
        [-206 + k * 25, 240 - Math.abs(k) * 8],
        [-206 + k * 44, 214 - Math.abs(k) * 14],
      ],
      width: 2.2,
    },
  ]),
  over: water(-420, 440, -172, 10, 9),
};

const boarfish: Plate = {
  span: 1024,
  width: 1024,
  height: 760,
  turn: [-10, 5],
  spines: [
    [
      [330, 30, 0, 24],
      [270, 22, 0, 36],
      [160, 6, 0, 82],
      [20, -4, 0, 128],
      [-120, -4, 0, 136],
      [-230, 0, 0, 112],
      [-300, -2, 0, 84],
    ],
    [
      [-444, -6, 24, 2],
      [-430, -46, 34, 8],
      [-392, -66, 38, 12],
      [-352, -58, 36, 14],
    ],
  ],
  form: /* glsl */ `
    vec4 form(vec3 p) {
      vec3 flat3 = vec3(p.xy, p.z * 1.55); Along s = spine(flat3, 0); vec3 m = vec3(p.xy, abs(p.z));
      float size = 30.0, girth = 26.0, head = smoothstep(0.735, 0.75, s.t + 0.03 * cos(s.a));
      float skin = head > 0.5 ? fbm(vec2(s.u, s.a * 60.0) * 0.05) * 6.0 : scales(vec2(-s.u / size, s.a / 6.2832 * girth)) * 6.5;
      if (head > 0.5) gInk *= 0.0;
      float d = (s.d - skin * clamp(s.r / 70.0, 0.25, 1.0)) / 1.3;
      // Gill covers, in ridges.
      float gill = (s.t - 0.735 + 0.03 * cos(s.a)) * 300.0; d -= 9.0 * exp(-gill * gill / 60.0) + 4.0 * exp(-(gill - 18.0) * (gill - 18.0) / 30.0);
      // The snout of a boar.
      d = soft(d, cone(p, vec3(-300, 0, 0), vec3(-404, 8, 0), 66.0, 40.0), 40.0);
      d = soft(d, ball(p - vec3(-420, 12, 0), vec3(17, 40, 38)), 10.0);
      d = cut(d, ball(m - vec3(-436, 16, 14), vec3(9, 11, 8)), 4.0);
      vec3 j = p - vec3(-360, -44, 0); j.xy = spin(-0.2) * j.xy; d = cut(d, slab(j - vec3(-20, 0, 0), vec3(76, 7, 60), 7.0), 6.0);
      d += sin((p.x + p.y * 0.3) * 0.22) * 1.8 * smoothstep(-300.0, -350.0, p.x);
      vec4 h = vec4(d * 0.7, s.u, s.a * s.r, 0.0);
      Along t = spine(m, 1); if (t.d < 5.0) gTone = -0.25; h = join(h, vec4(t.d, t.u, t.a * t.r, 1.0), 4.0);
      float eye = length(m - vec3(-300, 38, 48)) - 21.0;
      if (eye < 2.0) { float l = length(m.xy - vec2(-303, 38)); gInk = max(gInk, max(smoothstep(9.0, 7.5, l), smoothstep(1.5, 0.5, abs(l - 14.0)))); gTone = -0.1; }
      h = join(h, vec4(eye, p.x, p.y, 1.0));
      h = join(h, vec4(min(cone(m, vec3(-330, 60, 52), vec3(-268, 62, 58), 8.0, 6.0), cone(m, vec3(-324, 14, 56), vec3(-274, 16, 60), 5.0, 4.0)), p.x, p.y, 0.0), 8.0);
      // Ears, a back full of spears, and fins.
      vec3 e = m - vec3(-250, 72, 44); e.xy = spin(-0.6) * e.xy; h = join(h, vec4(ball(e - vec3(26, 14, 0), vec3(46, 17, 8)), e.x, e.y, 0.0), 10.0);
      float ray = fract(s.u / 34.0); float high = 128.0 * (0.5 + 0.5 * pow(1.0 - ray, 2.2)) * smoothstep(0.16, 0.5, s.t) * smoothstep(0.86, 0.6, s.t);
      float fin = max(abs(s.side) - 2.5 - 2.0 * smoothstep(0.16, 0.0, ray), max(s.back - s.r - high, s.r * 0.6 - s.back)) * 0.42;
      fin = max(fin, abs(s.u - s.t * s.len) - 46.0);
      if (fin < 1.0) { gInk = max(gInk, smoothstep(0.1, 0.04, ray) * 0.8); gTone = max(gTone, 0.12); }
      h = join(h, vec4(fin, s.back, s.u * 0.6, 2.0), 3.0);
      vec3 q = p - vec3(316, 30, 0); h = join(h, fan(q, -1.05, 1.05, 178.0, 9.0, 0.3), 12.0);
      q = m - vec3(-96, -44, 82); q.xz = spin(0.5) * q.xz; h = join(h, fan(vec3(q.x, -q.y, q.z), -0.25, 0.95, 156.0, 7.0, 0.3), 14.0);
      q = p - vec3(-40, -96, 0); h = join(h, fan(vec3(q.x, -q.y, q.z), 0.3, 1.2, 150.0, 6.0, 0.35), 14.0);
      q = p - vec3(180, -56, 0); h = join(h, fan(vec3(q.x, -q.y, q.z), 0.2, 1.1, 96.0, 5.0, 0.35), 12.0);
      return h;
    }`,
  over: [0, 1, 2, 3].map((i) => ({
    points: [
      [-392 + i * 14, -62 - i * 3],
      [-404 + i * 13, -104],
      [-388 + i * 16, -140 - i * 8],
      [-410 + i * 18, -170 - i * 12],
    ],
    width: 3,
  })),
};

const wyrm: Plate = {
  span: 1024,
  width: 1024,
  height: 900,
  turn: [0, 16],
  spines: [
    [
      [470, -60, 20, 3],
      [420, -170, 60, 13],
      [300, -250, 110, 25],
      [110, -290, 150, 37],
      [-130, -286, 150, 47],
      [-300, -220, 60, 54],
      [-290, -130, -90, 58],
      [-90, -110, -160, 62],
      [140, -120, -110, 64],
      [214, -110, 10, 64],
      [110, -70, 90, 62],
      [-60, -30, 70, 60],
      [-110, 80, 20, 54],
      [-40, 190, 20, 48],
      [-90, 290, 40, 43],
      [-170, 300, 50, 40],
    ],
  ],
  form: /* glsl */ `
    ${DRAGON_HEAD}
    ${SCALED}
    vec4 form(vec3 p) {
      vec4 h = scaled(p, 0, 20.0, 40.0);
      vec3 q = p - vec3(-198, 300, 54); q.xz = spin(0.4) * q.xz; q.x = -q.x; q.z = -q.z; q.xy = spin(0.3) * q.xy;
      float near = length(q - vec3(20, 0, 0)) - 190.0;
      h = near > 30.0 ? join(h, vec4(near, 0, 0, 0)) : join(h, dragonHead(q), 16.0);
      vec3 f = p - vec3(466, -66, 20); f.xy = spin(-1.9) * f.xy; h = join(h, fan(vec3(-f.x, f.y, f.z), -0.7, 0.7, 84.0, 4.0, 0.5), 3.0);
      // Broken ground beneath it.
      float ground = p.y + 338.0 - fbm(p.xz * 0.018) * 34.0 + length(p.xz * vec2(0.8, 1.3)) * 0.05; float rim = length(p.xz * vec2(0.82, 1.55)) - 400.0 + fbm(vec2(atan(p.x, p.z) * 4.0, 1.0)) * 120.0;
      h = join(h, vec4(max(ground, max(rim, -p.y - 372.0)) * 0.6, p.x * 0.4 + p.z, p.x, 3.0), 4.0);
      return h;
    }`,
};

const turtle: Plate = {
  span: 1024,
  width: 1024,
  height: 760,
  turn: [28, 24],
  spines: [
    [
      [-190, -40, 0, 66],
      [-260, -20, 0, 56],
      [-320, 26, 0, 50],
      [-366, 62, 0, 48],
    ],
  ],
  form: /* glsl */ `
    vec3 hexes(vec2 p) {
      vec2 r = vec2(1.0, 1.732), a = mod(p, r) - r * 0.5, b = mod(p - r * 0.5, r) - r * 0.5, g = dot(a, a) < dot(b, b) ? a : b;
      vec2 k = abs(g); return vec3(0.5 - max(dot(k, normalize(r)), k.x), p - g);
    }
    vec4 form(vec3 p) {
      vec3 m = vec3(p.xy, abs(p.z)); vec3 q = p - vec3(40, -70, 0);
      float dome = ball(q, vec3(286, 210, 224)); vec2 flat2 = q.xz / (1.0 + max(q.y, 0.0) * 0.0021) / 118.0;
      vec3 x = hexes(flat2 + vec2(0.06, 0.0)); float plate = smoothstep(0.0, 0.09, x.x);
      if (abs(dome) < 26.0) { gInk = max(gInk, smoothstep(0.035, 0.015, x.x)); float rings = fract(x.x * 13.0); gInk = max(gInk, smoothstep(0.16, 0.05, rings) * 0.55 * step(0.04, x.x) * step(x.x, 0.42)); }
      dome -= plate * 13.0 + smoothstep(0.1, 0.5, x.x) * 22.0;
      dome = max(dome, -q.y - 6.0); float under = ball(q + vec3(0, 6, 0), vec3(262, 66, 200));
      float rim = length(vec2(ball(vec3(q.x, 0, q.z), vec3(290, 1e3, 228)), q.y + 8.0)) - 17.0 - 5.0 * abs(sin(atan(q.z, q.x) * 13.0));
      vec4 h = join(vec4(dome * 0.6, length(q.xz) * 0.9, atan(q.z, q.x) * 200.0, 0.0), vec4(min(rim * 0.7, under), atan(q.z, q.x) * 220.0, q.y, 0.0), 6.0);
      // An island has grown on its back: rocks, and a few bent pines.
      float hill = q.y - 205.0 - 74.0 * exp(-dot(q.xz - vec2(20, -10), q.xz - vec2(20, -10)) / 7000.0) - fbm(q.xz * 0.03) * 46.0 + 14.0; hill = max(hill, length((q.xz - vec2(16, 0)) * vec2(0.9, 1.2)) - 118.0); hill = max(hill, 120.0 - q.y);
      h = join(h, vec4(hill * 0.5, q.y * 0.9 + q.x * 0.3, q.x, 3.0), 10.0);
      for (int i = 0; i < 6; i++) {
        float f = float(i); vec3 t = q - vec3(-66.0 + f * 31.0, 226.0 + 48.0 * sin(f * 0.62), 40.0 * sin(f * 2.7)); float s = 0.8 + 0.35 * sin(f * 4.1 + 1.0);
        t /= s; t.x += t.y * 0.1; float tier = fract(t.y / 19.0); float wide = (30.0 - t.y * 0.36) * (1.05 - tier * 0.75);
        float tree = (length(t.xz) - wide + noise3(t * 0.4) * 6.0) * 0.42; tree = max(tree, max(-t.y + 8.0, t.y - 82.0));
        h = join(h, vec4(min(tree, max(length(t.xz) - 4.0, abs(t.y) - 14.0)) * s, t.y * 2.0 + t.x, t.x * 3.0, 3.0));
      }
      // Neck, head, and flippers.
      Along s = spine(p, 0); float fold = sin(s.u * 0.3 + fbm(p.xy * 0.03) * 3.0) * 2.6;
      float cells = hexes(vec2(s.u, s.a * s.r) / 21.0).x; if (abs(s.d) < 6.0) gInk = max(gInk, smoothstep(0.07, 0.03, cells) * 0.55);
      vec4 b = vec4((s.d + fold) * 0.8, s.u, s.a * s.r, 0.0);
      vec3 k = m - vec3(-398, 82, 0); float d = ball(k, vec3(66, 47, 46)); d = soft(d, cone(k, vec3(-30, -6, 0), vec3(-70, -20, 0), 32.0, 15.0), 18.0);
      d = soft(d, cone(k, vec3(-34, 26, 26), vec3(18, 30, 30), 13.0, 10.0), 12.0); d = cut(d, slab(k - vec3(-50, -20, 0), vec3(46, 2.6, 60), 2.0), 4.0);
      d += (fbm(k.xy * 0.07) - 0.5) * 5.0; b = join(b, vec4(d * 0.8, k.x, k.y, 0.0), 14.0);
      float eye = length(k - vec3(-26, 12, 38)) - 11.0; if (eye < 2.0) { float l = length(k.xy - vec2(-28, 12)); gInk = max(gInk, smoothstep(6.0, 4.6, l)); gTone = -0.1; } b = join(b, vec4(eye, k.x, k.y, 1.0));
      h = join(h, b, 16.0);
      for (int i = 0; i < 2; i++) {
        vec3 f = m - (i == 0 ? vec3(-130, -76, 176) : vec3(230, -78, 150)); f.xz = spin(i == 0 ? -0.9 : -0.35) * f.xz; f.xy = spin(0.0) * f.xy; f.yz = spin(0.22) * f.yz;
        vec3 l = vec3(f.z, f.x, f.y); float reach = i == 0 ? 190.0 : 120.0; float bend = l.y - l.x * l.x * 0.0022 * (i == 0 ? 1.0 : -0.6);
        float leg = ball(vec3(l.x - reach * 0.42, bend, l.z), vec3(reach * 0.62, reach * 0.24, 21)); float c2 = hexes(vec2(l.x, bend) / 23.0).x;
        if (abs(leg) < 8.0) gInk = max(gInk, smoothstep(0.08, 0.03, c2) * 0.6); h = join(h, vec4((leg - smoothstep(0.0, 0.2, c2) * 3.0) * 0.75, l.x, bend, 0.0), 12.0);
      }
      return h;
    }`,
};

const ship: Plate = {
  span: 1024,
  width: 1024,
  height: 1000,
  turn: [-24, 7],
  form: /* glsl */ `
    /** A sail full of wind: a curved sheet hung from a yard. */
    vec4 sail(vec3 p, vec3 at, vec2 half2, float belly, float cross2) {
      vec3 q = p - at; vec2 k = q.zy / half2; float full = belly * (1.0 - k.x * k.x * 0.75) * (1.0 - 0.75 * pow(abs(k.y + 0.18), 2.4));
      float edge = max(abs(k.x) - 1.0 + 0.1 * (1.0 - k.y * k.y) + 0.07 * k.y, abs(k.y) - 1.0 + 0.08 * (k.y < 0.0 ? 1.0 - k.x * k.x : 0.0)) * min(half2.x, half2.y);
      float crease = sin(k.x * 9.0 + sin(k.y * 3.0) * 1.3) * 2.8 * smoothstep(0.0, 1.0, k.y * 0.6 + 0.5);
      float d = max(abs(q.x + full + crease) - 2.2, edge) * 0.55;
      if (d < 2.0) { float seam = abs(fract(k.x * 3.5) - 0.5); gInk = max(gInk, smoothstep(0.03, 0.012, seam) * 0.6); gTone -= 0.12;
        if (cross2 > 0.5) { vec2 c = abs(k - vec2(0, 0.02)); float arm = min(max(c.x - 0.1 - c.y * 0.22, c.y - 0.62), max(c.y - 0.075 - c.x * 0.16, c.x - 0.6)); gTone += 0.62 * step(arm, 0.0); gInk = max(gInk, smoothstep(0.016, 0.006, abs(arm))); } }
      return vec4(d, q.y + q.z * 0.35, q.z, 2.0);
    }
    vec4 form(vec3 p) {
      // The hull, seen along x: bow at -x.
      vec3 q = p - vec3(0, -230, 0); float along = q.x / 300.0; float sheer = 58.0 + 74.0 * along * along * (along > 0.0 ? 1.5 : 1.0);
      float beam = 104.0 * pow(max(1.0 - pow(abs(along), along < 0.0 ? 2.2 : 3.4), 0.0), 0.6) * (0.55 + 0.45 * smoothstep(-130.0, 40.0, q.y)) * mix(1.0, 0.8, smoothstep(50.0, 160.0, q.y));
      float hull = max(max(abs(q.z) - beam, q.y - sheer), -q.y - 118.0 + 60.0 * along * along) * 0.6;
      float plank = fract((q.y - 60.0 * along * along) / 15.0); float butt = fract(q.x / 88.0 + floor((q.y - 60.0 * along * along) / 15.0) * 0.37);
      if (hull < 3.0) { gInk = max(gInk, max(smoothstep(0.1, 0.03, plank), smoothstep(0.02, 0.008, butt)) * 0.85); }
      hull = max(hull, abs(q.x) - 292.0); if (hull < 3.0) gTone -= 0.16;
      hull = max(hull, -max(abs(q.z) - beam + 9.0, -(q.y - sheer + 22.0)) * 0.6);
      vec4 h = vec4(hull, q.y * 0.5 + q.x * 0.75, q.y, 4.0);
      for (int i = 0; i < 4; i++) { float f = float(i); float y = -40.0 + f * 30.0 + 60.0 * along * along; float w = max(abs(q.y - y) - 3.6, abs(abs(q.z) - beam) - 4.6); h = join(h, vec4(max(w, abs(q.x) - 292.0) * 0.55, q.x, q.y, 4.0)); }
      // Castles fore and aft, with battlements and shields.
      for (int i = 0; i < 2; i++) {
        vec3 c = i == 0 ? q - vec3(214, 176, 0) : q - vec3(-226, 146, 0); vec3 b = i == 0 ? vec3(92, 46, 80) : vec3(62, 34, 62);
        float box = slab(c, b, 5.0); float notch = max(abs(fract((c.x + c.z) / 27.0) - 0.5) * 27.0 - 6.0, b.y - 17.0 - c.y); box = max(box, -notch);
        box = max(box, -slab(c - vec3(0, 24, 0), b - vec3(8, 6, 8), 2.0)); float rail = fract((c.y) / 16.0); if (box < 2.0) gInk = max(gInk, smoothstep(0.1, 0.03, rail) * 0.8);
        h = join(h, vec4(box * 0.7, c.x + c.z + c.y * 0.3, c.y, 4.0));
        vec3 a = vec3(mod(c.x + 14.0, 28.0) - 14.0, c.y + 6.0, abs(c.z) - b.z - 3.0); float disc = max(length(a.xy) - 11.0, abs(a.z) - 4.0); if (disc < 1.0) { gInk = max(gInk, smoothstep(1.6, 0.6, abs(length(a.xy) - 5.0))); gTone += 0.12; } disc = max(disc, abs(c.x) - b.x + 8.0); h = join(h, vec4(disc, a.x, a.y, 1.0));
      }
      // Masts, yards, sails, and the crow's nests.
      vec4 wood = vec4(1e3, 0, 0, 4.0);
      wood.x = min(cone(p, vec3(-10, -260, 0), vec3(-10, 440, 0), 13.0, 5.0), cone(p, vec3(-214, -160, 0), vec3(-222, 262, 0), 10.0, 4.0));
      wood.x = min(wood.x, cone(p, vec3(206, -120, 0), vec3(212, 270, 0), 9.0, 4.0)); wood.x = min(wood.x, cone(p, vec3(-270, -110, 0), vec3(-452, 44, 0), 10.0, 5.0));
      vec3 mz = vec3(p.xy, abs(p.z)); wood.x = min(wood.x, min(cone(mz, vec3(-22, 262, 0), vec3(-22, 256, 214), 8.0, 4.0), cone(mz, vec3(-228, 160, 0), vec3(-228, 156, 140), 6.0, 3.0)));
      wood.x = min(wood.x, cone(p, vec3(150, 20, 0), vec3(280, 268, 0), 5.0, 3.0));
      for (int i = 0; i < 2; i++) { vec3 c = p - (i == 0 ? vec3(-10, 330, 0) : vec3(-220, 200, 0)); float r = length(c.xz), w = (i == 0 ? 25.0 : 17.0) + c.y * 0.3; float nest = max(abs(r - w) - 3.0, abs(c.y) - (i == 0 ? 17.0 : 12.0)); nest = min(nest, max(r - w, abs(c.y + (i == 0 ? 15.0 : 10.0)) - 3.0)); if (nest < 1.0) gInk = max(gInk, smoothstep(0.15, 0.05, fract(atan(c.z, c.x) * 3.0)) * 0.7); wood.x = min(wood.x, nest); }
      wood.y = p.y * 0.8 + p.x * 0.6; wood.z = p.x; h = join(h, wood);
      h = join(h, sail(p, vec3(-26, 116, 0), vec2(208, 142), 92.0, 1.0));
      h = join(h, sail(p, vec3(-232, 62, 0), vec2(134, 96), 58.0, 0.0));
      { vec3 k = p - vec3(214, 108, 0); float belly = 30.0 * (1.0 - pow(abs(k.y / 130.0), 2.0)); float tri = max(max(k.y * 0.47 - k.x - 60.0 + 58.0, k.x * 0.9 + k.y * 0.52 - 86.0), -k.y - 88.0); float d = max(abs(k.z - belly) - 2.2, tri) * 0.6; if (d < 2.0) { gInk = max(gInk, smoothstep(0.05, 0.02, abs(fract((k.x - k.y * 0.4) / 34.0) - 0.5)) * 0.55); gTone -= 0.1; } h = join(h, vec4(d, k.y + k.x * 0.4, k.x, 2.0)); }
      // Pennants.
      for (int i = 0; i < 3; i++) { vec3 k = p - (i == 0 ? vec3(-10, 424, 0) : i == 1 ? vec3(-222, 250, 0) : vec3(212, 258, 0)); float l = i == 0 ? 150.0 : 86.0; float t = -k.x / l; k.z += sin(t * 8.0) * 9.0 * t; k.y += sin(t * 6.0 + 1.0) * 8.0 * t; float w = 15.0 * (1.0 - t * 0.8); if (t > 0.6) w = 15.0 * (1.0 - t * 0.8); float d = max(max(abs(k.z) - 1.8, abs(k.y) - w), max(-t, t - 1.0) * l) * 0.55; if (d < 1.0) gTone += 0.35; h = join(h, vec4(d, k.x, k.y, 2.0)); }
      h.x = max(h.x, -306.0 + sin(p.x * 0.045) * 6.0 - p.y);
      return h;
    }`,
  over: water(-400, 400, -304, 15, 21),
};

const compass: Plate = {
  span: 1060,
  width: 1024,
  height: 1024,
  form: /* glsl */ `
    float points(vec2 p, float n, float turn, float reach, float waist, out float side) {
      float step2 = 6.28318 / n, a = atan(p.x, p.y) - turn; a = mod(a + step2 * 0.5, step2) - step2 * 0.5; float r = length(p); vec2 q = vec2(abs(sin(a) * r), cos(a) * r); side = sin(a);
      vec2 w = vec2(sin(step2 * 0.5), cos(step2 * 0.5)) * waist; vec2 e = vec2(0, reach) - w; return (q.x - w.x) * (e.y) / length(e) - (q.y - w.y) * e.x / length(e);
    }
    vec4 star(vec3 p, float n, float turn, float reach, float waist, float lift, bool dark) {
      float side; float d = points(p.xy, n, turn, reach, waist, side); float high = lift - 0.0 + min(-d, 40.0) * 0.55;
      if (d < 2.0) { gTone += side > 0.0 ? (dark ? 0.5 : 0.28) : -0.3; gInk = max(gInk, 0.0); }
      return vec4(max(p.z - high, max(d, -p.z)) * 0.7, length(p.xy) * 0.4 + p.x * 0.8, p.y, 1.0);
    }
    vec4 form(vec3 p) {
      float r = length(p.xy), a = atan(p.x, p.y); vec4 h = vec4(max(r - 372.0, abs(p.z) - 4.0), 0, 0, 1.0);
      if (h.x < 2.0) { gTone -= 0.75; float tick = abs(fract(a / 6.28318 * 32.0 + 0.5) - 0.5) * 6.28318 / 32.0 * r, fine = abs(fract(a / 6.28318 * 128.0 + 0.5) - 0.5) * 6.28318 / 128.0 * r;
        gInk = max(gInk, step(fine, 1.1) * step(346.0, r)); gInk = max(gInk, step(tick, 2.2) * step(326.0, r)); for (int i = 0; i < 3; i++) gInk = max(gInk, smoothstep(2.2, 1.2, abs(r - (i == 0 ? 324.0 : i == 1 ? 346.0 : 232.0)))); gInk = max(gInk, step(fract(a / 6.28318 * 32.0), 0.5) * step(abs(r - 335.0), 7.5)); }
      float ring = length(vec2(r - 372.0, p.z)) - 9.0 - 1.6 * sin(a * 60.0); h = join(h, vec4(ring * 0.7, a * 360.0, r, 1.0));
      h = join(h, star(p, 16.0, 0.19635, 232.0, 60.0, 5.0, false)); 
      { float t = gTone, k = gInk; gTone = 0.0; vec4 s = star(p, 8.0, 0.3927, 318.0, 76.0, 14.0, false); if (s.x < h.x) h = s; else { gTone = t; gInk = k; } }
      { float t = gTone, k = gInk; gTone = 0.0; vec4 s = star(p, 4.0, 0.7854, 372.0, 86.0, 26.0, false); if (s.x < h.x) h = s; else { gTone = t; gInk = k; } }
      { float t = gTone, k = gInk; gTone = 0.0; vec4 s = star(p, 4.0, 0.0, 452.0, 96.0, 40.0, true); if (s.x < h.x) h = s; else { gTone = t; gInk = k; } }
      { float t = gTone; gTone = 0.0; float b = ball(p - vec3(0, 0, 56), vec3(35, 35, 24)); vec3 m = vec3(abs(p.x), p.yz);
        // A lily marks the north.
        vec3 l = p - vec3(0, 462, 30); float d = max(ball(l - vec3(0, 14, 0), vec3(15, 38, 12)), -60.0); vec3 k = vec3(abs(l.x), l.y, l.z); d = min(d, length(vec2(length(k.xy - vec2(27, 4)) - 15.0, k.z)) - 6.5); d = max(d, 0.0) == d && k.x > 27.0 && k.y < -4.0 ? d : d; d = min(d, slab(l - vec3(0, -18, 0), vec3(30, 5, 8), 4.0));
        vec4 s = vec4(min(b, d), p.x + p.y * 0.5, p.y, 1.0); if (s.x < h.x) h = s; else gTone = t; }
      return h;
    }`,
};

/** GLSL: houses, towers, and walls, in units of about one metre to six. */
const BUILDINGS = /* glsl */ `
vec4 house(vec3 p, vec3 at, float turned, vec3 b) {
  vec3 q = p - at; q.xz = spin(turned) * q.xz; if (length(q) > 160.0) return vec4(length(q) - 130.0, 0, 0, 0);
  float walls = slab(q - vec3(0, b.y, 0), b, 1.0); vec3 r = q - vec3(0, b.y * 2.0, 0); vec2 g = normalize(vec2(1.05, 1.0));
  float roof = max(max(dot(vec2(abs(r.z), r.y), g) - (b.z + 7.0) * g.x, -r.y - 7.0), abs(r.x) - b.x - 6.0);
  roof = max(roof, -(dot(vec2(abs(r.z), r.y), g) - (b.z - 1.0) * g.x) * 1.0);
  float gable = max(max(dot(vec2(abs(r.z), r.y), g) - b.z * g.x, -r.y), abs(r.x) - b.x);
  float d = min(walls, gable); vec4 h = vec4(d, q.y * 0.4 + q.x + q.z, q.y, 0.0);
  if (d < 1.5) { vec2 w = abs(r.x) < b.x - 1.0 ? vec2(mod(q.x + 13.0, 26.0) - 13.0, q.y - b.y * 1.15) : vec2(q.z, q.y - b.y * 1.1); if (abs(w.x) < 4.5 && abs(w.y) < 6.5) gInk = 1.0; gTone -= 0.12; if (abs(q.z) < b.z - 1.0 && abs(q.z) < 6.0 && q.y < b.y * 0.95 && q.x > b.x - 2.0) gInk = 1.0; }
  if (roof < d) { h = vec4(roof * 0.8, r.y * 1.5 + abs(r.z) * 0.6, r.x, 0.0); gInk = max(0.0, smoothstep(0.3, 0.1, fract(r.y / 9.0)) * 0.85); gTone = 0.24; }
  float stack = slab(r - vec3(b.x * 0.55, b.z * 0.85, 0), vec3(5, 15, 5), 1.0); return join(h, vec4(stack, r.y, r.x, 0.0));
}
vec4 tower(vec3 p, vec3 at, float r, float high, bool spire) {
  vec3 q = p - at; float l = length(q.xz); if (l > 150.0) return vec4(l - 120.0, 0, 0, 0);
  float a = atan(q.z, q.x); float d = max(l - r, abs(q.y - high * 0.5) - high * 0.5); float top = max(l - r - 5.0, abs(q.y - high + 3.0) - 8.0); top = max(top, -max(max(l - r + 2.0, -(q.y - high - 0.0)), -(abs(fract(a * 1.2732) - 0.5) - 0.2) * -1.0)); d = min(d, top);
  vec4 h = vec4(d, q.y * 0.35 + a * r, a * r, 0.0);
  if (d < 1.5) { float slit = max(abs(fract(a * 0.9549 + 0.3) - 0.5) * r * 1.05 - 2.6, abs(mod(q.y, 46.0) - 24.0) - 8.0); if (slit < 0.0 && q.y < high - 14.0) gInk = 1.0; gTone -= 0.08; }
  if (spire) { float c = (l - (r + 8.0) * (1.0 - (q.y - high - 4.0) / (r * 3.1))) * 0.9; c = max(c, high + 4.0 - q.y); if (c < d) { h = vec4(c, q.y * 1.3, a * 30.0, 0.0); gInk = smoothstep(0.3, 0.1, fract(q.y / 9.0)) * 0.8; gTone = 0.24; } }
  return h;
}
vec4 wall(vec3 p, vec2 a, vec2 b, float high) {
  vec2 v = b - a, k = p.xz - a; float t = clamp(dot(k, v) / dot(v, v), 0.0, 1.0); float d = max(length(k - v * t) - 7.0, abs(p.y - high * 0.5) - high * 0.5 - (fract(t * length(v) / 15.0) < 0.55 ? 8.0 : 0.0)) * 0.8;
  if (d < 1.0) { gInk = max(0.0, 0.6 * smoothstep(0.12, 0.04, fract(p.y / 11.0))); gTone = -0.05; } return vec4(d, t * length(v) + p.y * 0.4, p.y, 0.0);
}
vec4 pick(vec4 a, vec4 b, float ink, float tone) { if (a.x < b.x) { gInk = ink; gTone = tone; return a; } return b; }
#define ADD(shape) { float i0 = gInk, t0 = gTone; gInk = 0.0; gTone = 0.0; h = pick(h, shape, i0, t0); }
`;

/** What the small signs have in common: 512 pixels, shrunk to a quarter of their area on the sheet. */
const sign = (
  form: string,
  turn: readonly [number, number] = [0, 24],
  over: Stroke[] = [],
): Plate => ({
  span: 512,
  width: 512,
  height: 512,
  pitch: 7.5,
  turn,
  form,
  over,
});
const EMPTY = 'vec4 form(vec3 p) { return vec4(p.y + 1e4, 0, 0, 0); }';

/** A mountain: ridges run down from its peaks. */
const mountain = (
  seed: number,
  peaks: readonly (readonly [number, number, number, number])[],
): Plate =>
  sign(
    /* glsl */ `
    float land(vec2 p) {
      float high = 0.0; vec2 w = p + (vec2(noise(p * 0.018 + ${seed.toFixed(1)}), noise(p * 0.018 + 31.0 + ${seed.toFixed(1)})) - 0.5) * 46.0;
      ${peaks
        .map(
          ([
            x,
            z,
            tall,
            wide,
          ]) => `{ vec2 q = w - vec2(${x.toFixed(1)}, ${z.toFixed(1)}); float r = length(q) / ${wide.toFixed(1)}; float a = atan(q.y, q.x);
        float ridge = 1.0 - abs(noise(vec2(a * 2.3 + ${seed.toFixed(1)}, r * 1.6)) * 2.0 - 1.0); ridge += 0.5 * (1.0 - abs(noise(vec2(a * 5.5 + ${seed.toFixed(1)}, r * 3.4)) * 2.0 - 1.0));
        high = max(high, ${tall.toFixed(1)} * (pow(max(1.0 - r, 0.0), 1.55) + (ridge - 0.75) * 0.2 * smoothstep(0.0, 0.25, r) * smoothstep(1.0, 0.6, r))); }`,
        )
        .join('\n')}
      return high + (fbm(p * 0.05) - 0.5) * 12.0 * smoothstep(0.0, 30.0, high);
    }
    vec4 form(vec3 p) {
      p.y += 150.0; float high = land(p.xz); float d = max((p.y - high) * 0.36, (6.0 - high) * 0.5);
      if (p.y - high < 2.0) gTone -= 0.12;
      return vec4(max(d, -p.y), p.y * 0.85 + p.x * 0.55, p.x - p.z * 0.5, 0.0);
    }`,
    [0, 27],
  );

const hills = (seed: number, tops: readonly (readonly [number, number, number, number])[]): Plate =>
  sign(
    /* glsl */ `
    vec4 form(vec3 p) {
      p.y += 90.0; float high = 0.0;
      ${tops.map(([x, z, tall, wide]) => `{ float r = length((p.xz - vec2(${x.toFixed(1)}, ${z.toFixed(1)})) * vec2(1.0, 1.25)) / ${wide.toFixed(1)}; high = max(high, ${tall.toFixed(1)} * (1.0 - r * r) * exp(-r * 0.4)); }`).join('\n')}
      high += (fbm(p.xz * 0.02 + ${seed.toFixed(1)}) - 0.5) * 16.0 * smoothstep(0.0, 30.0, high); if (p.y - high < 2.0) gTone -= 0.24;
      return vec4(max(max((p.y - high) * 0.5, (4.0 - high) * 0.6), -p.y), p.y * 1.5 + p.x * 0.5, p.x, 0.0);
    }`,
    [0, 26],
  );

/** A wood: each tree is a place on the ground and a height. */
const wood = (leafy: boolean, trees: readonly (readonly [number, number, number])[]): Plate =>
  sign(
    /* glsl */ `
    vec4 tree(vec3 q, float s, float n) {
      q /= s; if (length(q - vec3(0, 60, 0)) > 120.0) return vec4((length(q - vec3(0, 60, 0)) - 90.0) * s, 0, 0, 0);
      float d;
      ${
        leafy
          ? `d = 1e3; for (int i = 0; i < 7; i++) { float f = float(i); vec3 c = vec3(sin(f * 2.4 + n) * 25.0, 74.0 + cos(f * 1.7 + n) * 20.0, cos(f * 2.4 + n) * 21.0); d = soft(d, length(q - c) - 25.0, 7.0); }
             d -= (noise3(q * 0.17 + n) - 0.5) * 13.0 + (noise3(q * 0.42 + n) - 0.5) * 6.0; d *= 0.6; if (d < 1.5) gInk = max(gInk, smoothstep(0.6, 0.7, noise3(q * 0.42 + n)) * 0.0); `
          : `float tier = fract(q.y / 21.0 + 0.1), a = atan(q.z, q.x); float wide = (43.0 - q.y * 0.33) * (1.12 - tier * 0.72) + sin(a * 9.0 + floor(q.y / 21.0) * 2.0) * 2.6; d = (length(q.xz) - wide + noise3(q * 0.3 + n) * 7.0) * 0.5; d = max(d, max(16.0 - q.y, q.y - 132.0));`
      }
      float trunk = max(length(q.xz) - 5.0 - 3.0 * smoothstep(12.0, 0.0, q.y), abs(q.y - 25.0) - 26.0); if (d < 2.0) gTone += 0.08;
      return join(vec4(d * s, q.y * ${leafy ? '0.9 + q.x * 0.5' : '1.5 + q.x * 0.4'}, q.x, 0.0), vec4(trunk * s, q.y, q.x * 2.0, 0.0));
    }
    vec4 form(vec3 p) {
      p.y += 100.0; vec4 h = vec4(1e3, 0, 0, 0);
      ${trees.map(([x, z, s], i) => `h = join(h, tree(p - vec3(${x.toFixed(1)}, 0.0, ${z.toFixed(1)}), ${s.toFixed(2)}, ${(i * 1.9).toFixed(1)}));`).join('\n')}
      return h;
    }`,
    [0, 26],
  );

/** Blades that fan out of a spot, for reeds and tufts of grass. */
const blades = (x: number, y: number, tall: number, count: number, width: number): Stroke[] =>
  Array.from({ length: count }, (_, i) => {
    const lean = (i / (count - 1) - 0.5) * 2;
    const high = tall * (1 - lean * lean * 0.45) * (0.85 + chance(i + x) * 0.3);
    return {
      points: [
        [x + lean * tall * 0.13, y],
        [x + lean * tall * 0.28, y + high * 0.55],
        [x + lean * tall * 0.62, y + high],
      ],
      width,
    };
  });
const reeds = (spots: readonly (readonly [number, number])[]): Plate =>
  sign(
    EMPTY,
    [0, 0],
    spots.flatMap(([x, y]) => [
      ...blades(x, y, 118, 9, 6),
      ...[-0.5, 0.15, 0.7].flatMap((k): Stroke[] => [
        {
          points: [
            [x + k * 26, y],
            [x + k * 40, y + 80],
            [x + k * 52, y + 146],
          ],
          width: 4.5,
        },
        {
          points: [
            [x + k * 46, y + 118],
            [x + k * 50, y + 136],
            [x + k * 54, y + 158],
          ],
          width: 15,
        },
      ]),
      ...[0, 1, 2].map((k): Stroke => ({
        points: [
          [x - 92 + k * 20, y - 6 - k * 15],
          [x - 20, y - 12 - k * 15],
          [x + 30, y - 5 - k * 15],
          [x + 92 - k * 18, y - 10 - k * 15],
        ],
        width: 5,
      })),
    ]),
  );
const tufts = (spots: readonly (readonly [number, number])[]): Plate =>
  sign(
    EMPTY,
    [0, 0],
    spots.flatMap(([x, y]) => blades(x, y, 50, 6, 5)),
  );
const waves = (spots: readonly (readonly [number, number])[]): Plate =>
  sign(
    EMPTY,
    [0, 0],
    spots.flatMap(([x, y]) =>
      [0, 1].map((k): Stroke => ({
        points: [-2, -1, 0, 1, 2].map(
          (q) => [x + q * (30 - k * 9) + k * 6, y - k * 17 + (q % 2 === 0 ? -9 : 9)] as const,
        ),
        width: 6 - k * 1.5,
      })),
    ),
  );

const village = sign(
  /* glsl */ `${BUILDINGS}
  vec4 form(vec3 p) { p.y += 60.0; vec4 h = vec4(1e3, 0, 0, 0);
    ADD(house(p, vec3(-92, 0, 10), 0.35, vec3(50, 24, 33))) ADD(house(p, vec3(66, 0, -70), -0.3, vec3(46, 26, 32))) ADD(house(p, vec3(84, 0, 74), 0.2, vec3(54, 23, 34))) ADD(tower(p, vec3(-16, 0, -84), 19.0, 96.0, true))
    return h; }`,
  [0, 30],
);
const town = sign(
  /* glsl */ `${BUILDINGS}
  vec4 form(vec3 p) { p.y += 76.0; vec4 h = vec4(1e3, 0, 0, 0);
    ADD(tower(p, vec3(-8, 0, -74), 27.0, 168.0, true)) ADD(house(p, vec3(40, 0, -66), 0.0, vec3(48, 40, 30))) ADD(house(p, vec3(-104, 0, -58), 0.3, vec3(44, 30, 30))) ADD(house(p, vec3(134, 0, -44), -0.35, vec3(42, 30, 30)))
    ADD(house(p, vec3(-128, 0, 44), 0.15, vec3(46, 26, 30))) ADD(house(p, vec3(-22, 0, 34), -0.12, vec3(44, 30, 29))) ADD(house(p, vec3(84, 0, 46), 0.25, vec3(44, 27, 30))) ADD(house(p, vec3(-66, 0, 122), 0.05, vec3(44, 24, 29))) ADD(house(p, vec3(44, 0, 126), -0.2, vec3(44, 24, 29)))
    return h; }`,
  [0, 32],
);
const city = sign(
  /* glsl */ `${BUILDINGS}
  vec4 form(vec3 p) { p.y += 80.0; vec4 h = vec4(1e3, 0, 0, 0);
    ADD(tower(p, vec3(-6, 0, -86), 34.0, 214.0, true)) ADD(tower(p, vec3(-66, 0, -76), 21.0, 152.0, true)) ADD(tower(p, vec3(58, 0, -80), 21.0, 164.0, true)) ADD(house(p, vec3(0, 0, -40), 0.0, vec3(60, 48, 32)))
    ADD(house(p, vec3(-128, 0, -16), 0.3, vec3(38, 32, 27))) ADD(house(p, vec3(126, 0, -20), -0.3, vec3(38, 32, 27))) ADD(house(p, vec3(-72, 0, 44), 0.1, vec3(40, 30, 27))) ADD(house(p, vec3(22, 0, 46), -0.1, vec3(38, 32, 27))) ADD(house(p, vec3(106, 0, 48), 0.2, vec3(36, 28, 26)))
    ADD(wall(p, vec2(-206, 26), vec2(-122, 116), 54.0)) ADD(wall(p, vec2(-122, 116), vec2(122, 116), 54.0)) ADD(wall(p, vec2(122, 116), vec2(206, 26), 54.0))
    ADD(tower(p, vec3(-206, 0, 26), 21.0, 84.0, false)) ADD(tower(p, vec3(-122, 0, 116), 23.0, 88.0, false)) ADD(tower(p, vec3(122, 0, 116), 23.0, 88.0, false)) ADD(tower(p, vec3(206, 0, 26), 21.0, 84.0, false)) ADD(tower(p, vec3(-30, 0, 120), 19.0, 94.0, true)) ADD(tower(p, vec3(30, 0, 120), 19.0, 94.0, true))
    return h; }`,
  [0, 32],
);
const anchor = sign(
  /* glsl */ `
  vec4 form(vec3 p) {
    vec3 m = vec3(abs(p.x), p.yz); float d = cone(p, vec3(0, 104, 0), vec3(0, -120, 0), 11.0, 15.0); d = min(d, length(vec2(length(p.xy - vec2(0, 134)) - 24.0, p.z)) - 7.0);
    d = min(d, cone(m, vec3(0, 78, 0), vec3(74, 78, 0), 11.0, 7.0)); vec2 q = m.xy - vec2(0, 6); float arc = length(vec2(length(q) - 128.0, p.z)) - mix(15.0, 8.0, clamp(q.x / 128.0, 0.0, 1.0)); arc = max(arc, q.y + 34.0);
    d = min(d, arc); vec3 f = m - vec3(120, -40, 0); f.xy = spin(0.5) * f.xy; d = min(d, max(max(abs(f.z) - 6.0, abs(f.x) + f.y * 0.62 - 30.0), -f.y - 26.0) * 0.7);
    return vec4(d * 0.9, p.y + p.x * 0.6, p.x, 0.0); }`,
  [18, 6],
);

/**
 * The signs, in the order of the sheet: eight across. The chart's shader knows
 * these places. `engraveSigns` puts them on one picture.
 */
export const SIGNS: readonly (Plate | undefined)[] = [
  mountain(3.1, [
    [-34, -20, 250, 170],
    [84, 40, 150, 120],
  ]),
  mountain(11.7, [[0, 0, 290, 190]]),
  mountain(23.3, [
    [20, -40, 262, 160],
    [-92, 30, 178, 126],
    [116, 46, 140, 104],
  ]),
  hills(2, [
    [-70, 0, 104, 150],
    [86, 34, 82, 124],
  ]),
  hills(7, [[0, 0, 112, 176]]),
  wood(false, [
    [-104, -70, 1],
    [0, -92, 1.18],
    [100, -66, 1.05],
    [-140, 20, 1.02],
    [-46, -2, 1.24],
    [58, 4, 1.12],
    [142, 26, 0.98],
    [-84, 84, 1.12],
    [18, 92, 1.2],
    [104, 98, 1.02],
  ]),
  wood(false, [
    [-72, -30, 1.25],
    [66, -44, 1.4],
    [-6, 62, 1.35],
    [118, 58, 1.08],
  ]),
  wood(false, [[0, 0, 1.6]]),
  wood(true, [
    [-104, -70, 1],
    [0, -92, 1.14],
    [100, -66, 1.05],
    [-140, 20, 1.06],
    [-46, -2, 1.2],
    [58, 4, 1.12],
    [142, 26, 1],
    [-84, 84, 1.14],
    [18, 92, 1.18],
    [104, 98, 1.04],
  ]),
  wood(true, [
    [-74, -20, 1.3],
    [70, -36, 1.42],
    [2, 66, 1.36],
  ]),
  reeds([
    [-84, 34],
    [80, -56],
  ]),
  reeds([[0, -20]]),
  tufts([
    [-110, 60],
    [84, -10],
    [-50, -96],
  ]),
  tufts([
    [0, 24],
    [-110, -60],
  ]),
  waves([
    [-60, 50],
    [70, -54],
  ]),
  waves([[0, 0]]),
  village,
  town,
  city,
  undefined,
  anchor,
];

/** Every drawing with a file of its own, by its name. */
export const PLATES: Readonly<Record<string, Plate>> = {
  serpent,
  kraken,
  leviathan,
  boarfish,
  wyrm,
  turtle,
  ship,
  compass,
};
