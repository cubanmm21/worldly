/**
 * Measures fights: how often a new hero of each class wins alone against groups
 * of enemies, how many rounds it takes, and how long minds take to decide. Run
 * `npm run fights` before and after changing a number in the data of weapons,
 * armour, abilities, or foes. `FIGHTS=1000 npm run fights` for numbers that a rerun
 * repeats within 3%. `GROUP=1,2` measures only those rows, so that several can run
 * at once in shells of their own, `RANK=2` heroes of that class rank, `SEED=other` other
 * fights, to see how much is luck, and `CLASS=ranger`
 * only that class.
 *
 * Depends on: vitest, the rules of fights and their robots.
 */
import { it } from 'vitest';
import { act, problemWith } from '../src/core/fight/acting';
import { currentFighter, type Fight } from '../src/core/fight/fight';
import { decide } from '../src/core/fight/minds';
import {
  clearing,
  EARLY_CLASSES,
  heroFighter,
  meeting,
  playFight,
} from '../src/core/fight/robots.testing';
import { testContent } from '../src/core/testFixtures';

const FIGHTS = Number(process.env['FIGHTS'] ?? 60);
const RANK = Number(process.env['RANK'] ?? 1);
const SEED = process.env['SEED'] ?? 'cost';
const ROWS = process.env['GROUP']?.split(',').map(Number);
const CLASSES = EARLY_CLASSES.filter((c) => (process.env['CLASS'] ?? c) === c);
const GROUPS = [
  ['bandit'],
  ['bandit', 'bandit-archer'],
  ['bandit', 'bandit-spearman'],
  ['bandit', 'bandit-archer', 'bandit-spearman'],
  ['bandit-captain'],
  ['wolf', 'wolf'],
  ['old-wolf', 'wolf', 'wolf'],
  ['scrattling', 'scrattling', 'scrattling-slinger'],
].filter((_, i) => !ROWS || ROWS.includes(i));
/** Prints rows as columns. Vitest keeps what `console` prints to itself. */
function print(rows: readonly (readonly string[])[]): void {
  const widths = (rows[0] ?? []).map((_, c) => Math.max(...rows.map((r) => (r[c] ?? '').length)));
  const lines = rows.map((r) => r.map((cell, c) => cell.padEnd(widths[c] ?? 0)).join('  '));
  process.stdout.write(`\n${lines.join('\n')}\n`);
}

const SPOT = { x: 0, z: 0 };

it('balance', { timeout: 600_000 }, () => {
  const field = clearing();
  const rows = GROUPS.map((foes) => {
    const row = [foes.join(' + ')];
    for (const classId of CLASSES) {
      let wins = 0;
      let rounds = 0;
      for (let i = 0; i < FIGHTS; i++) {
        const begun = meeting(`${SEED}-${i}`, field, [heroFighter(classId, SPOT, 0, RANK)], foes);
        const { fight } = playFight(begun, field, 'minds', { checks: false });
        if (fight.ending?.kind === 'won') wins += 1;
        rounds += fight.round;
      }
      row.push(`${Math.round((wins / FIGHTS) * 100)}% ${(rounds / FIGHTS).toFixed(1)}r`);
    }
    return row;
  });
  print([['Won, and rounds', ...CLASSES], ...rows]);
});

it.skipIf(ROWS)('speed of a decision, in milliseconds', { timeout: 60_000 }, () => {
  const field = clearing();
  const whole: number[] = [];
  const stretches: number[] = [];
  for (let i = 0; i < 20; i++) {
    const heroes = (['fighter', 'ranger', 'scholar'] as const).map((c, n) => ({
      ...heroFighter(c, SPOT, 1, 6),
      id: n === 0 ? 'player' : `friend-${n}`,
      hero: n === 0,
    }));
    const foes = ['bandit', 'bandit-archer', 'bandit-spearman', 'bandit-archer', 'wolf'];
    let fight: Fight = meeting(`speed-${i}`, field, heroes, foes).fight;
    while (!fight.ending) {
      const deciding = decide({ fight, field, content: testContent });
      const start = performance.now();
      let last = start;
      let step = deciding.next();
      for (;;) {
        const now = performance.now();
        stretches.push(now - last);
        last = now;
        if (step.done) break;
        step = deciding.next();
      }
      whole.push(last - start);
      const who = currentFighter(fight).id;
      for (const action of step.value) {
        if (fight.ending || currentFighter(fight).id !== who) break;
        if (problemWith({ fight, field, content: testContent }, action)) break;
        fight = act(fight, field, testContent, action).fight;
      }
    }
  }
  const row = (name: string, list: number[]): string[] => {
    const sorted = [...list].sort((a, b) => a - b);
    return [
      name,
      ...[
        list.reduce((sum, t) => sum + t, 0) / list.length,
        sorted[Math.floor(sorted.length * 0.99)] ?? 0,
        sorted[sorted.length - 1] ?? 0,
      ].map((t) => t.toFixed(2)),
    ];
  };
  print([
    ['Milliseconds', 'mean', '99 in 100 under', 'longest'],
    row('A decision', whole),
    row('Between pauses', stretches),
  ]);
});
