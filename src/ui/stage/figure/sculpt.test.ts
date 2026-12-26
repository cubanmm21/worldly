/**
 * Tests that a sculpted figure leaves out what nobody can see: the faces
 * under a closed layer, and the pixels that only they would have shown.
 *
 * Depends on: vitest, sculpt.ts, skeleton.ts.
 */
import { describe, expect, it } from 'vitest';
import { patch, Sculpt } from './sculpt';
import { createRig } from './skeleton';

/** A tube around the trunk from one height to another, counting how often it is painted. */
function tube(s: Sculpt, wide: number, low: number, high: number): () => number {
  let dabs = 0;
  const painter = (): [number, number, number] => {
    dabs++;
    return [200, 40, 40];
  };
  const rings = Array.from({ length: 11 }, (_, i) => ({
    y: low + ((high - low) * i) / 10,
    x: wide,
    z: wide,
  }));
  s.loft(rings, {
    around: 12,
    hang: 'chest',
    patch: patch(40, 40, painter),
    layer: { around: 'torso', thick: () => wide },
  });
  return () => dabs;
}

const THICKER = { around: 'torso', thick: (): number => 0.2 };

describe('what lies under a layer', () => {
  it('is neither made nor painted where the layer hides all of it', () => {
    const s = new Sculpt(createRig(0.17));
    const under = tube(s, 0.1, 1.1, 1.2);
    s.cover(THICKER, 0.9, 1.4);
    const over = tube(s, 0.2, 0.9, 1.4);
    const { geometry, packed } = s.finish();
    expect(under()).toBe(0);
    expect(over()).toBeGreaterThan(0);
    expect(packed.places.size).toBe(1);
    expect(geometry.index?.count).toBe(10 * 12 * 6);
  });

  it('keeps what stands out of it, and paints no more than that', () => {
    const s = new Sculpt(createRig(0.17));
    const under = tube(s, 0.1, 1.0, 1.5);
    s.cover(THICKER, 0.9, 1.3);
    const { packed } = s.finish();
    const [place] = [...packed.places.values()];
    expect(under()).toBeGreaterThan(0);
    expect(place?.width).toBe(40);
    expect(place?.height).toBeGreaterThan(10);
    expect(place?.height).toBeLessThan(25);
  });

  it('gives the coarser version the same picture', () => {
    const build = (share: number): Sculpt => {
      const s = new Sculpt(createRig(0.17), share);
      tube(s, 0.1, 1.1, 1.2);
      s.cover(THICKER, 0.9, 1.4);
      tube(s, 0.2, 0.9, 1.4);
      return s;
    };
    const { packed } = build(1).finish();
    const uv = build(0.5).shape(packed).getAttribute('uv');
    for (let i = 0; i < uv.count; i++) {
      expect(uv.getX(i)).toBeGreaterThanOrEqual(0);
      expect(uv.getX(i)).toBeLessThanOrEqual(1);
      expect(uv.getY(i)).toBeGreaterThanOrEqual(0);
      expect(uv.getY(i)).toBeLessThanOrEqual(1);
    }
  });
});
