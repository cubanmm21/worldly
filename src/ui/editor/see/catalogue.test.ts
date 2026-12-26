/**
 * Tests the catalogue: that nothing of the game is missing from it or in it
 * twice, that every asset can be marked, shown, and found.
 */
import { describe, expect, it } from 'vitest';
import { manifest } from '../../../content/assets';
import { gameData } from '../../../content/gameData';
import { BUILDING_USES } from '../../../core/townPlan';
import { PIECES } from '../../stage/figure/pieces';
import { marksFileSchema } from '../marks';
import { ASSETS, CATALOGUE, fits, KIND_IDS, KINDS } from './catalogue';
import { further, isListed } from './filters';
import { makerOf } from './makers';
import { choicesFor, optionsOf } from './options';

const keysOf = (...kinds: string[]): string[] =>
  CATALOGUE.filter(({ kind }) => kinds.includes(kind)).map(({ key }) => key);

describe('the catalogue', () => {
  it.each(KIND_IDS)('names every %s of its source exactly once', (kind) => {
    const source = KINDS[kind].list().map(({ key }) => key);
    expect(source.length).toBeGreaterThan(0);
    expect(keysOf(kind)).toEqual(source);
  });

  it('gives every asset an ID of its own that a mark can have', () => {
    expect(ASSETS.size).toBe(CATALOGUE.length);
    const marks = CATALOGUE.map(({ id }) => ({
      asset: id,
      verdict: 'good',
      note: '',
      on: '2026-12-26',
    }));
    expect(marksFileSchema.safeParse({ marks }).success).toBe(true);
  });

  it('has every file of the manifest', () => {
    const files = manifest.assets.map(({ id }) => id);
    expect(keysOf('model', 'picture').sort()).toEqual(files.sort());
  });

  it('has every piece a figure can wear or hold', () => {
    const all = Object.values(PIECES).flatMap((table) => Object.keys(table));
    const listed = new Set(CATALOGUE.map(({ key }) => key));
    expect([...new Set(all)].filter((key) => !listed.has(key))).toEqual([]);
  });

  it('has every weapon and armour of the rules that can be seen', () => {
    const gear = CATALOGUE.filter(({ kind }) => KINDS[kind].group === 'Gear');
    const listed = new Set(gear.map(({ key }) => key));
    const unseen = Object.keys({ ...gameData.weapons, ...gameData.armour })
      .filter((key) => !listed.has(key))
      .sort();
    // Goblins are sculpted with what they hold (goblinGear.ts), so it is seen with its bearer.
    const goblins = [
      'drumsticks',
      'firePots',
      'goblinCrossbow',
      'pitchfork',
      'ploughblade',
      'sickle',
      'twinCleavers',
    ];
    // These are part of a body, or thrown.
    expect(unseen).toEqual(['claws', 'fists', 'jaws', 'stones', ...goblins].sort());
  });

  it('has every building of every culture', () => {
    const count = Object.keys(gameData.cultures).length * BUILDING_USES.length;
    expect(keysOf('building')).toHaveLength(count);
  });
});

describe('what can be chosen', () => {
  it('starts with something that is among the choices', () => {
    for (const asset of CATALOGUE) {
      const options = optionsOf(asset, {});
      expect(new Set(options.map(({ id }) => id)).size, asset.id).toBe(options.length);
      for (const { id, choices, usual } of options) {
        expect(
          choices.map(({ value }) => value),
          `${asset.id} ${id}`,
        ).toContain(usual);
      }
    }
  });

  it('keeps what was picked only where it is offered', () => {
    const sword = ASSETS.get('weapon/longsword');
    const oak = ASSETS.get('tree/oak');
    if (!sword || !oak) throw new Error('The game has a longsword and an oak.');
    const picks = { shown: 'worn', wearer: 'knight', size: 'nonsense' };
    expect(choicesFor(sword, picks)).toMatchObject({ shown: 'worn', wearer: 'knight' });
    expect(choicesFor(oak, picks)).toMatchObject({ size: 'usual' });
    expect(choicesFor(oak, picks)).not.toHaveProperty('wearer');
  });

  it('finds a maker for everything but pictures, signs, and music', () => {
    const flat = CATALOGUE.filter((asset) => makerOf(asset, choicesFor(asset, {})) === null);
    expect(new Set(flat.map(({ kind }) => kind))).toEqual(new Set(['picture', 'icon', 'music']));
  });
});

describe('the list', () => {
  const sword = ASSETS.get('weapon/longsword');
  if (!sword) throw new Error('The game has a longsword.');
  const every = { search: '', kind: 'all', mark: 'all' } as const;

  it('finds an asset by any words of its name or kind', () => {
    expect(fits(sword, 'LONG weap')).toBe(true);
    expect(fits(sword, 'long shield')).toBe(false);
  });

  it('filters by kind, by group, and by mark', () => {
    expect(isListed(sword, every, undefined)).toBe(true);
    expect(isListed(sword, { ...every, kind: 'group:Gear' }, undefined)).toBe(true);
    expect(isListed(sword, { ...every, kind: 'shield' }, undefined)).toBe(false);
    expect(isListed(sword, { ...every, mark: 'none' }, 'good')).toBe(false);
    expect(isListed(sword, { ...every, mark: 'good' }, 'good')).toBe(true);
  });

  it('goes on from an asset that has just left the list, and round at the end', () => {
    const [a, b, c, d] = CATALOGUE;
    if (!a || !b || !c || !d) throw new Error('The catalogue is not empty.');
    const all = [a, b, c, d];
    const listed = new Set([a, c]);
    expect(further(all, listed, b, 1)).toBe(c);
    expect(further(all, listed, b, -1)).toBe(a);
    expect(further(all, listed, c, 1)).toBe(a);
    expect(further(all, new Set(), a, 1)).toBeUndefined();
  });
});
