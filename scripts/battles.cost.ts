/**
 * Measures the battles of a story: how often a party wins with the help of its
 * friends, how long each stage takes, how spent everyone is after it, who falls,
 * and how long minds take to decide in a crowd. Run `npm run battles` before and
 * after changing a number in battles.json or foes.json. `FIGHTS=200`, `LEVEL=2`,
 * `WAY=dawn`, and `CLASS=ranger` as for `npm run fights`.
 *
 * Depends on: vitest, the rules of fights and their robots.
 */
import { it } from 'vitest';
import { openedBattle, company, openGround } from '../src/core/fight/battles.testing';
import { act, problemWith } from '../src/core/fight/acting';
import { currentFighter, isPlayed } from '../src/core/fight/fight';
import { over } from '../src/core/fight/ground';
import { decide } from '../src/core/fight/minds';
import { EARLY_CLASSES, playFight } from '../src/core/fight/robots.testing';
import { testContent } from '../src/core/testFixtures';

const FIGHTS = Number(process.env['FIGHTS'] ?? 40);
const LEVEL = Number(process.env['LEVEL'] ?? 1);
/** How the party plays: "minds", or "ordinary" for somebody who makes mistakes (robots.testing.ts). */
const HOW = process.env['HOW'] === 'ordinary' ? 'ordinary' : 'minds';
const CLASSES = EARLY_CLASSES.filter((c) => (process.env['CLASS'] ?? c) === c);
const BATTLES = Object.values(testContent.battles).flatMap((b) =>
  b.ways
    .map((w) => ({ id: b.id, way: w.id }))
    .filter((b) => (process.env['WAY'] ?? b.way) === b.way),
);

/** Prints one line. Vitest keeps what `console` prints to itself. */
const say = (line: string): void => void process.stdout.write(`${line}\n`);
const share = (part: number, whole: number): string =>
  `${Math.round((part / Math.max(1, whole)) * 100)}%`;

it('balance', { timeout: 3_600_000 }, () => {
  const field = openGround();
  for (const { id, way } of BATTLES) {
    for (const classId of CLASSES) {
      let won = 0;
      let rounds = 0;
      let turns = 0;
      const lost = new Map<string, number>();
      const reached = new Map<string, { times: number; round: number; health: number }>();
      const sum = { health: 0, downed: 0, dead: 0, heroDead: 0, saved: 0 };
      for (let i = 0; i < FIGHTS; i++) {
        const party = company(classId, LEVEL);
        const begun = openedBattle(`${way}-${i}`, field, id, way, party);
        const { fight, events } = playFight(begun, field, HOW, { checks: false });
        // Follows the health of the party, to know it at the start of each stage.
        const health = new Map(party.map((f) => [f.id, f.health]));
        const whole = party.reduce((all, f) => all + f.maxHealth, 0);
        let round = 1;
        let stage = 'first';
        for (const event of events) {
          if (event.type === 'round') round = event.round;
          if (event.type === 'turn') turns += 1;
          if ('healthLeft' in event) {
            const who = 'target' in event ? event.target : event.who;
            if (health.has(who)) health.set(who, event.healthLeft);
          }
          if (event.type === 'breathed' || event.type === 'ended') {
            const left = [...health.values()].reduce((a, b) => a + b, 0) / whole;
            const seen = reached.get(stage) ?? { times: 0, round: 0, health: 0 };
            reached.set(stage, {
              times: seen.times + 1,
              round: seen.round + round,
              health: seen.health + left,
            });
          }
          if (event.type === 'breathed') {
            for (const { id: who, health: now } of event.rested) {
              if (health.has(who)) health.set(who, now);
            }
          }
          if (event.type === 'stage') ({ stage } = event);
        }
        rounds += fight.round;
        const mine = fight.fighters.filter(isPlayed);
        if (fight.ending?.kind === 'won') won += 1;
        else lost.set(stage, (lost.get(stage) ?? 0) + 1);
        sum.health += mine.reduce((all, f) => all + f.health, 0) / whole;
        sum.downed += mine.filter((f) => f.state === 'downed').length;
        sum.dead += mine.filter((f) => f.state === 'dead').length;
        sum.heroDead += mine.some((f) => f.hero && f.state === 'dead') ? 1 : 0;
        sum.saved += fight.ground.props.filter((p) => p.state === 'safe').length;
      }
      say(
        `\n${id}, ${way}, ${classId}: won ${share(won, FIGHTS)}, hero dead ${share(sum.heroDead, FIGHTS)}, ` +
          `${(rounds / FIGHTS).toFixed(1)} rounds, ${(turns / FIGHTS).toFixed(0)} turns; at the end ` +
          `${share(sum.health, FIGHTS)} health, ${(sum.downed / FIGHTS).toFixed(1)} down, ` +
          `${(sum.dead / FIGHTS).toFixed(1)} dead, ${(sum.saved / FIGHTS).toFixed(1)} saved`,
      );
      for (const [name, r] of reached) {
        say(
          `  ${name}: reached its end ${r.times} times, by round ${(r.round / r.times).toFixed(1)}, ` +
            `party at ${share(r.health, r.times)}, lost in it ${lost.get(name) ?? 0}`,
        );
      }
    }
  }
});

it('speed of a decision in a crowd, in milliseconds', { timeout: 600_000 }, () => {
  const field = openGround();
  const whole: number[] = [];
  const slices: number[] = [];
  for (const { id, way } of BATTLES) {
    let { fight } = openedBattle(`${way}-speed`, field, id, way, company('fighter', LEVEL));
    let plan: ReturnType<typeof decide> extends Generator<void, infer A, void> ? A : never = [];
    for (let i = 0; i < 1500 && !fight.ending; i++) {
      const bout = { fight, field: over(field, fight, testContent.props), content: testContent };
      let action = plan.shift();
      if (!action || problemWith(bout, action)) {
        const deciding = decide(bout);
        let sum = 0;
        for (;;) {
          const from = performance.now();
          const step = deciding.next();
          const took = performance.now() - from;
          slices.push(took);
          sum += took;
          if (step.done) {
            plan = step.value;
            break;
          }
        }
        whole.push(sum);
        action = plan.shift() ?? { type: 'end' };
      }
      const actor = currentFighter(fight).id;
      ({ fight } = act(fight, field, testContent, action));
      if (!fight.ending && currentFighter(fight).id !== actor) plan = [];
    }
  }
  for (const [name, list] of [
    ['whole', whole],
    ['between pauses', slices],
  ] as const) {
    const sorted = [...list].sort((a, b) => a - b);
    const at = (part: number): string => (sorted[Math.floor(sorted.length * part)] ?? 0).toFixed(2);
    say(`${name}: ${list.length}, usual ${at(0.5)}, 99% under ${at(0.99)}, longest ${at(0.9999)}`);
  }
});
