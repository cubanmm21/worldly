/**
 * Tests that everything a figure can hold, or wear as armour, counts for
 * something in a fight, and that foes wear only what a figure can show. Here
 * and not in core, which does not know the pieces.
 *
 * Depends on: vitest, content/gameData.ts, core/appearance.ts, the pieces.
 */
import { describe, expect, it } from 'vitest';
import { gameData } from '../../../content/gameData';
import type { OutfitSlot } from '../../../core/appearance';
import { PIECES } from './pieces';

describe('gear in a fight', () => {
  it('has numbers for every weapon, shield, and piece of armour', () => {
    const counted = { ...gameData.weapons, ...gameData.armour };
    for (const slot of ['mainHand', 'armour', 'padding'] as const) {
      for (const id of Object.keys(PIECES[slot])) expect(counted, id).toHaveProperty(id);
    }
  });

  it('is only what a figure can show, except for teeth and the like', () => {
    for (const a of Object.values(gameData.armour)) expect(PIECES[a.slot]).toHaveProperty(a.id);
    for (const w of Object.values(gameData.weapons)) {
      if (!w.natural) expect({ ...PIECES.mainHand, ...PIECES.belt1 }).toHaveProperty(w.id);
    }
  });

  it('dresses foes in pieces that exist', () => {
    for (const f of Object.values(gameData.foes)) {
      for (const [slot, worn] of Object.entries(f.outfit)) {
        expect(PIECES[slot as OutfitSlot], f.id).toHaveProperty(worn.piece);
      }
    }
  });
});
