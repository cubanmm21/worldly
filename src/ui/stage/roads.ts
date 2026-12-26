/**
 * What roads need besides the ground: bridges where they cross water, and the
 * lines that stand for them when the world is seen as a map.
 *
 * Depends on: three.js, core/land.ts, look.ts, pixels.ts, random.ts.
 */
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  ShaderMaterial,
  type Texture,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ROAD_HALF_WIDTH, type Land } from '../../core/land';
import { dress, LOOK_GLSL, type Look } from './look';
import { Painting, rgb, shade, tilingNoise } from './pixels';
import { hash } from './random';

/** Weathered planks. */
function planks(): Texture {
  const p = new Painting(64, 64);
  const shades = ['#5a4431', '#6b523a', '#7a5f44', '#8a6d4f'].map(rgb);
  p.fill((x, y) =>
    y % 8 === 0
      ? rgb('#3a2b1f')
      : shade(
          shades,
          tilingNoise(x / 9, y / 2, 32, Math.floor(y / 8)) * 0.6 + hash(Math.floor(y / 8), 3) * 0.4,
        ),
  );
  return p.toTexture();
}

/** Every bridge in the world, as one model near each crossing. */
export function buildBridges(land: Land, look: Look): Group {
  const group = new Group();
  const material = dress(new MeshStandardMaterial({ map: planks(), roughness: 0.95 }), look, {
    neverHides: true,
  });
  for (const road of land.roads) {
    const half = ROAD_HALF_WIDTH[road.kind];
    let run: (typeof road.points)[number][] = [];
    road.points.forEach((p, i) => {
      const next = road.points[i + 1];
      if (p.bridge || next?.bridge || road.points[i - 1]?.bridge) run.push(p);
      if ((!next || !(p.bridge || next.bridge)) && run.length > 0) {
        if (run.length > 1) group.add(bridge(run, half, material));
        run = [];
      }
    });
  }
  return group;
}

/** One bridge along some points: a deck of planks, beams, posts, and rails. */
function bridge(
  points: readonly { x: number; z: number; height: number }[],
  half: number,
  material: MeshStandardMaterial,
): Mesh {
  // Safe: a bridge has at least two points.
  const origin = points[0] as { x: number; z: number; height: number };
  const pieces: BufferGeometry[] = [];
  const box = (
    size: [number, number, number],
    at: [number, number, number],
    turn: number,
    tilt = 0,
  ): void => {
    const piece = new BoxGeometry(...size);
    // Textures keep their scale however long the piece is.
    const uv = piece.getAttribute('uv');
    const span = Math.max(size[0], size[2]);
    for (let i = 0; i < uv.count; i++)
      uv.setXY(i, (uv.getX(i) * span) / 3, (uv.getY(i) * Math.min(size[0], size[2])) / 3);
    piece
      .rotateX(-tilt)
      .rotateY(turn)
      .translate(...at);
    pieces.push(piece);
  };
  points.forEach((p, i) => {
    const next = points[i + 1];
    if (!next) return;
    const length = Math.hypot(next.x - p.x, next.z - p.z);
    const turn = Math.atan2(next.x - p.x, next.z - p.z);
    const tilt = Math.atan2(next.height - p.height, length);
    const at = (t: number, side: number, up: number): [number, number, number] => [
      p.x + (next.x - p.x) * t + Math.cos(turn) * side - origin.x,
      p.height + (next.height - p.height) * t + up - origin.height,
      p.z + (next.z - p.z) * t - Math.sin(turn) * side - origin.z,
    ];
    const boards = Math.max(1, Math.round(length / 0.42));
    for (let b = 0; b < boards; b++) {
      const wobble = (hash(i, b, 5) - 0.5) * 0.03;
      box(
        [half * 2 + 0.3 + hash(i, b, 6) * 0.25, 0.12, 0.37],
        at((b + 0.5) / boards, 0, -0.05 + wobble),
        turn,
        tilt,
      );
    }
    for (const side of [-half, half]) {
      box([0.24, 0.3, length + 0.1], at(0.5, side * 0.8, -0.26), turn, tilt);
      box([0.11, 0.11, length + 0.12], at(0.5, side, 0.95), turn, tilt);
      box([0.08, 0.08, length + 0.12], at(0.5, side, 0.52), turn, tilt);
      for (const t of [0, 0.5]) {
        box([0.17, 1.2, 0.17], at(t, side, 0.5), turn);
        box([0.26, 3.4, 0.26], at(t, side * 0.85, -1.9), turn);
      }
    }
  });
  const mesh = new Mesh(mergeGeometries(pieces), material);
  mesh.position.set(origin.x, origin.height, origin.z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** Roads as ink lines of a steady width on the screen, seen only from high above. */
export function buildRoadLines(land: Land, look: Look): Mesh {
  const positions: number[] = [];
  const sides: number[] = [];
  const index: number[] = [];
  for (const road of land.roads) {
    // Every fourth point is plenty from so far away.
    const points = road.points.filter((_, i) => i % 4 === 0 || i === road.points.length - 1);
    let along = 0;
    points.forEach((p, i) => {
      const a = points[Math.max(0, i - 1)] ?? p;
      const b = points[Math.min(points.length - 1, i + 1)] ?? p;
      const length = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      const nx = -(b.z - a.z) / length;
      const nz = (b.x - a.x) / length;
      along += Math.hypot(p.x - a.x, p.z - a.z);
      const n = positions.length / 3;
      for (const side of [-1, 1]) {
        positions.push(p.x, p.height + 6, p.z);
        sides.push(nx * side, nz * side, along, road.kind === 'road' ? 1 : 0);
      }
      if (i > 0) index.push(n - 2, n - 1, n, n - 1, n + 1, n);
    });
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('aSide', new BufferAttribute(new Float32Array(sides), 4));
  geometry.setIndex(index);
  const material = new ShaderMaterial({
    transparent: true,
    depthTest: false,
    depthWrite: false,
    side: 2,
    uniforms: { ...look },
    vertexShader: /* glsl */ `
      attribute vec4 aSide;
      varying vec3 vWorld; varying vec2 vLine;
      void main() {
        float width = distance(position, cameraPosition) * mix(0.0009, 0.0015, aSide.w);
        vWorld = position + vec3(aSide.x, 0.0, aSide.y) * width;
        vLine = vec2(aSide.z / width, aSide.w);
        gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vWorld; varying vec2 vLine;
      ${LOOK_GLSL}
      void main() {
        // Tracks are dashed; roads are solid.
        if (vLine.y < 0.5 && fract(vLine.x / 9.0) > 0.6) discard;
        vec2 at = vWorld.xz / vec2(10000.0, 6400.0);
        float seen = smoothstep(0.45, 0.8, texture2D(uSeen, at).r);
        gl_FragColor = vec4(vec3(0.075, 0.04, 0.022), 0.78 * uMap * max(seen, 1.0 - uShroud));
      }`,
  });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  return mesh;
}
