/**
 * Tests that models made outside the game can be read, and that broken ones
 * are turned away.
 *
 * Depends on: vitest, assets.ts, model.ts.
 */
import { describe, expect, it } from 'vitest';
import { assetModel, manifest } from './assets';
import { readModel } from './model';

const models = manifest.assets.filter(({ path }) => path.startsWith('models/'));

describe('models', () => {
  it('can all be read, and are plainer from afar', () => {
    expect(models.length).toBeGreaterThan(0);
    for (const { id } of models) {
      const { parts } = assetModel(id);
      const count = (range: 'near' | 'far'): number =>
        parts.reduce((sum, part) => sum + part[range].faces.length / 3, 0);
      // A whole suit is one model; what a figure may have in all is tested in figure.test.ts.
      expect(count('near'), id).toBeLessThanOrEqual(2000);
      expect(count('far'), id).toBeLessThan(count('near') / 3);
    }
  });

  it('are read once', () => {
    expect(assetModel('model.longsword')).toBe(assetModel('model.longsword'));
    expect(() => assetModel('app-icon')).toThrow(/not a model/);
  });

  it('are turned away when their lists do not fit together', () => {
    const shape = {
      points: btoa('\0'.repeat(12)),
      normals: btoa('\0\0\0'),
      places: btoa('\0\0\0\0'),
    };
    const part = {
      name: 'a',
      material: 0,
      width: 1,
      height: 1,
      tones: btoa('\0'),
      leans: btoa('\0\0'),
    };
    const whole = (faces: string, more = {}): unknown => {
      const made = { ...shape, faces: btoa(faces) };
      return {
        materials: [{ name: 'steel', metal: 1, rough: 0.3 }],
        parts: [{ ...part, near: made, far: made, ...more }],
      };
    };
    expect(readModel(whole('\0\0\0\0\0\0')).parts).toHaveLength(1);
    expect(() => readModel(whole('\0\0\0\0\x05\0'))).toThrow(/fit together/);
    expect(() => readModel(whole('', { width: 2 }))).toThrow(/size/);
    expect(() => readModel(whole('', { material: 1 }))).toThrow(/nothing/);
  });
});
