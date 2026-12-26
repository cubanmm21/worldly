/**
 * Walks the first half of the Prologue, `road` and `muster`, with the real
 * rules and the real data: the main story, and every side quest to each of
 * its ends.
 *
 * Depends on: vitest, gameData.ts, core/reducer.ts, core/state.ts,
 * core/places.ts, core/residents.ts, core/points.ts, core/handwork.ts, core/rng.ts,
 * core/testFixtures.ts.
 */
import { describe, expect, it } from 'vitest';
import { TEMPLATE_SEED } from '../core/handwork';
import { countOf } from '../core/keepsakes';
import { findPlace, type Place } from '../core/places';
import { pointPlaces } from '../core/points';
import { applyAction } from '../core/reducer';
import { residentPlaces } from '../core/residents';
import { seedRng } from '../core/rng';
import { createGame, type GameState } from '../core/state';
import { testCharacter } from '../core/testFixtures';
import { hoursUntil } from '../core/time';
import { realm } from '../core/world';
import { gameData } from './gameData';

/** Somebody who plays: a game, and short ways to act in it. */
class Player {
  game: GameState = createGame({ seed: TEMPLATE_SEED, character: testCharacter }, gameData);

  /** Goes to a spot in the world, without the way there. */
  stand({ x, z }: { x: number; z: number }): this {
    this.game = { ...this.game, position: { x, z } };
    this.game = applyAction(this.game, { type: 'walk', x, z }, gameData);
    return this;
  }

  goTo(place: Place): this {
    return this.stand(findPlace(this.game, gameData, place) ?? expect.fail('no such place'));
  }

  /** Lets the clock come to an hour. */
  at(hour: number): this {
    this.game = { ...this.game, hour: this.game.hour + hoursUntil(this.game.hour, hour) };
    return this;
  }

  /** Finds someone where they are now, and talks to them. */
  talk(residentId: string, ...choices: string[]): this {
    if (!this.game.party.includes(residentId)) {
      const them = residentPlaces(this.game, gameData).find((r) => r.resident.id === residentId);
      if (!them || them.indoors) expect.fail(`${residentId} cannot be met`);
      this.stand(them);
    }
    // Whoever hails the hero is talking already.
    if (!this.game.scene) {
      this.game = applyAction(this.game, { type: 'talk', residentId }, gameData);
    }
    return this.say(...choices);
  }

  /** Uses a point. */
  use(pointId: string, ...choices: string[]): this {
    const point = pointPlaces(this.game, gameData).find((p) => p.point.id === pointId);
    this.stand(point ?? expect.fail(`there is no ${pointId}`));
    this.game = applyAction(this.game, { type: 'use', pointId }, gameData);
    return this.say(...choices);
  }

  /**
   * Makes choices, one after the other. "lead>alone" is a test, tried with
   * other dice until it comes to the passage "alone".
   */
  say(...choices: string[]): this {
    for (const choice of choices) {
      const [choiceId = '', passage] = choice.split('>');
      // A paper that was handed over is laid aside first.
      if (this.game.reading !== null) {
        this.game = applyAction(this.game, { type: 'read', paperId: null }, gameData);
      }
      // A film is watched to its end before anyone speaks.
      while (this.game.film.length > 0) {
        this.game = applyAction(this.game, { type: 'watched' }, gameData);
      }
      const before = this.game;
      let after: GameState | undefined;
      for (let rng = 1; rng <= 400 && !after; rng++) {
        const from = passage === undefined ? before : { ...before, rng: seedRng(`${rng}`) };
        const to = applyAction(from, { type: 'choose', choiceId }, gameData);
        if (passage === undefined || to.scene?.passageId === passage) after = to;
      }
      this.game = after ?? expect.fail(`"${choiceId}" never comes to "${String(passage)}"`);
    }
    return this;
  }

  /** Expects the conversation to be over. */
  done(): this {
    expect(this.game.scene).toBeNull();
    return this;
  }

  quest(id: string): string {
    const quest = this.game.quests[id];
    return quest ? (quest.ended?.how ?? quest.stage) : 'unknown';
  }

  has(flag: string): boolean {
    return Object.hasOwn(this.game.flags, flag);
  }

  /** Comes home, with everything on the road behind. */
  home(): this {
    this.talk('idony-marsh', 'leave').talk('vane', 'name', 'yes', 'raids', 'on', 'yes', 'go');
    this.goTo({ settlement: 'ashfield', at: [0, -222] })
      .say('down')
      .done();
    // Into the square, so that everyone in the village is near.
    return this.goTo({ settlement: 'ashfield', thing: 'well' });
  }
}

const player = (): Player => new Player();

describe('the road', () => {
  it('begins outside of any town, on the way home through Aldermark', () => {
    const { game } = new Player();
    expect(game.inTown).toBe(false);
    expect(game.notices.join()).not.toContain('You reach');
    expect(realm(game.world).name).toBe('Aldermark');
    // On the crown of the old bridge, with the way home in sight.
    const bridge = findPlace(game, gameData, { site: 'old-bridge', spot: 'bridge-crown' })!;
    const { x, z } = game.position;
    expect(Math.hypot(x - bridge.x, z - bridge.z)).toBeLessThan(4);
  });

  it('says from the first moment who the hero is, and lets each be met in turn', () => {
    const p = player();
    expect(p.game.chapter).toBe('road');
    expect(p.quest('the-silent-village')).toBe('column');

    p.goTo({ settlement: 'ashfield', at: [0, -300] });
    expect(p.game.scene?.sceneId).toBe('road-home');
    p.say('earn', 'why', 'on', 'join', 'go').done();
    expect(p.game.party).toContain('idony-marsh');

    p.goTo({ settlement: 'ashfield', at: [-6, -289] });
    expect(p.game.scene?.sceneId).toBe('road-rider');
    p.say('straight', 'go').done();
    p.talk('udall', 'captain', 'what', 'go').done();
    expect(p.has('p-soldier-praise-vane')).toBe(true);

    p.goTo({ settlement: 'ashfield', at: [8, -262] });
    expect(p.game.scene?.sceneId).toBe('road-vane');
    p.say('both', 'on', 'elder', 'on', 'reward', 'on', 'thanks').done();
    expect(p.quest('the-silent-village')).toBe('rise');

    p.goTo({ settlement: 'ashfield', at: [0, -222] });
    expect(p.game.scene?.sceneId).toBe('road-rise');
    p.say('count', 'down').done();
    expect(p.game.chapter).toBe('muster');
    expect(p.quest('the-silent-village')).toBe('clerk');
  });
});

describe('the muster', () => {
  it('leads from the clerk to the last night, with everything Calt can be told', () => {
    const p = player().home();
    p.talk('checkpoint-sergeant', 'name', 'out', 'in').done();
    p.talk('ansel-pry', 'receipt', 'press>no', 'give', 'pass', 'go').done();
    p.at(16).talk('hest', 'ask', 'on', 'on', 'find', 'on', 'back', 'go').done();
    p.talk('calt', 'ground', 'job', 'rules', 'go').done();
    expect(p.quest('the-silent-village')).toBe('ready');

    p.use('field-prints', 'read>way', 'go').done();
    p.talk('mara-venn', 'sorry', 'on', 'go').talk('pell-harker', 'sixty', 'on', 'go');
    p.talk('joss-tilney', 'ask', 'true', 'on', 'go').talk('dorran-keck', 'shield', 'on', 'go');
    p.talk('wen-alder', 'dull', 'go').talk('hadley-roke', 'calt', 'go');
    p.talk('calt', 'prints', 'back', 'back', 'six', 'joss', 'back', 'cord', 'help', 'back');
    expect(countOf(p.game, gameData, 'a1-calt-bond')).toBe(3);
    p.say('why', 'back', 'ready', 'now', 'sleep').done();
    expect(p.has('a1-ready')).toBe(true);
    // The second half takes it from here (prologue.test.ts).
    expect(p.game.chapter).toBe('briefing');
    expect(p.quest('the-silent-village')).toBe('hear-the-records');
  });

  it('has an evening with the Captain, and what was asked for comes true', () => {
    const p = player().home().at(19);
    p.talk('vane', 'people', 'name', 'favour', 'chair', 'go', 'go').done();
    expect(p.has('a1-vane-names-learned')).toBe(true);
    p.talk('osric-wend', 'sorry', 'on');
    expect(p.has('a1-vane-favour-chair')).toBe(true);
    p.say('replies', 'read');
    expect(p.game.reading).toBe('form-reply');
  });

  it('gives Calt back the time to look at a field', () => {
    const p = player().home().talk('calt', 'ground', 'job', 'go').at(18);
    // He stands in the burnt field, and not at his fire.
    const field = findPlace(p.game, gameData, { settlement: 'ashfield', at: [-21.4, 132.8] })!;
    const calt = residentPlaces(p.game, gameData).find((r) => r.resident.id === 'calt')!;
    expect(Math.hypot(calt.x - field.x, calt.z - field.z)).toBeLessThan(2);
    p.talk('calt');
    expect(p.game.scene?.sceneId).toBe('muster-calt-field');
  });

  it.each([
    ['christian', ['both', 'on', 'calling', 'yes', 'go'], 'fighter'],
    ['jake', ['know', 'on', 'calling', 'yes', 'go'], 'scholar'],
    ['mara-venn', ['sorry', 'on', 'teach', 'yes', 'go'], 'ranger'],
  ] as const)('has %s teach a first calling', (teacher, choices, calling) => {
    const p = player().home().at(8);
    p.talk('ansel-pry', 'give', 'pass', 'go');
    expect(p.quest('a-pass-and-a-calling')).toBe('calling');
    p.talk(teacher, ...choices).done();
    expect(p.game.characters['player']?.classId).toBe(calling);
    expect(p.quest('a-pass-and-a-calling')).toBe('done');
  });

  it('lets a Wanderer stay one', () => {
    const p = player().home().at(8);
    p.talk('ansel-pry', 'give', 'pass', 'go').talk('miguel', 'trial', 'on', 'free', 'leave').done();
    expect(p.quest('a-pass-and-a-calling')).toBe('done');
    expect(p.game.characters['player']?.classId).toBe('wanderer');
  });
});

describe('the companions', () => {
  it('join, are brought to Calt, leave, and come back', () => {
    const p = player().home().at(9);
    p.talk('calt', 'ground', 'job', 'go').talk('calt', 'more', 'back', 'go');
    p.talk('nell-ketch', 'truth', 'on', 'yes', 'join', 'yes', 'go').done();
    expect(p.quest('more-hands')).toBe('tell');
    p.talk('calt', 'nell', 'back', 'go').done();
    expect(p.quest('more-hands')).toBe('done');

    p.talk('garrick-stoll', 'hero', 'come', 'yes', 'go').done();
    p.talk('sela-thorne', 'who', 'fine', 'help', 'told', 'go').done();
    p.game = { ...p.game, silver: 60 };
    p.talk('ansel-pry', 'give', 'go').talk('ansel-pry', 'fine', 'pay', 'go', 'go');
    p.talk('sela-thorne', 'paid', 'no', 'north', 'yes', 'go').done();
    expect(p.quest('sela-s-fine')).toBe('done');
    expect(p.game.party).toEqual(['player', 'nell-ketch', 'garrick-stoll', 'sela-thorne']);

    // The party is full: Idony can be talked to, and does not come.
    p.talk('idony-marsh');
    expect(() => p.say('join')).toThrow();
    p.say('go');

    p.talk('garrick-stoll', 'trial', 'back', 'teach', 'back', 'part', 'go').done();
    expect(p.game.party).not.toContain('garrick-stoll');
    p.talk('garrick-stoll', 'join', 'go').done();
    p.talk('sela-thorne', 'wood', 'back', 'back', 'part', 'go').done();
    p.talk('sela-thorne', 'join', 'go').done();
    p.talk('nell-ketch', 'old', 'back', 'part', 'go').done();
    p.talk('nell-ketch', 'join', 'yes', 'go').done();
    expect(p.game.party).toHaveLength(4);
  });

  it('may all be refused', () => {
    const p = player().home().at(9);
    p.talk('nell-ketch', 'truth', 'on', 'yes', 'go').done();
    p.talk('garrick-stoll', 'hero', 'come', 'go').done();
    p.talk('sela-thorne', 'go').done();
    expect(p.game.party).toEqual(['player']);
  });
});

describe('the side quests', () => {
  it('blue wheel: Jory tells, whichever way he is asked', () => {
    for (const way of [
      ['cart>cart', 'spoke', 'promise', 'go'],
      ['work', 'cart', 'honest', 'go'],
      ['cart>nocart', 'work', 'cart', 'promise', 'go'],
    ]) {
      const p = player().home().at(9).talk('nell-ketch', 'truth', 'on', 'yes', 'go');
      expect(p.quest('blue-wheel')).toBe('ask');
      p.talk('jory-ketch', ...way).done();
      expect(p.quest('blue-wheel')).toBe('look');
      expect(p.has('a1-ketch-cart-known')).toBe(true);
    }
  });

  it('the goats of Kingstead: said, sold, or seen', () => {
    const begun = () =>
      player()
        .home()
        .at(9)
        .talk('calt', 'ground', 'job', 'go')
        .talk('bryony', 'why', 'where', 'ask', 'go');
    const said = begun().talk('wymond-pyke', 'goats', 'told', 'soft', 'next', 'speak>spoke', 'go');
    expect(said.quest('the-goats-of-kingstead')).toBe('tell');
    said.talk('hest', 'fair', 'on', 'goats', 'back', 'go').done();
    expect(said.quest('the-goats-of-kingstead')).toBe('done');

    const sold = begun().talk('wymond-pyke', 'goats', 'told', 'next', 'sell', 'go').done();
    expect(sold.has('kingstead-paid')).toBe(true);
    expect(sold.quest('the-goats-of-kingstead')).toBe('done');

    const seen = begun().talk('wymond-pyke', 'goats', 'told', 'next', 'track', 'go');
    expect(seen.quest('the-goats-of-kingstead')).toBe('stake');
    seen.use('goat-stake', 'bell', 'prints>herd', 'go').done();
    expect(seen.quest('the-goats-of-kingstead')).toBe('done');
    seen.talk('bryony', 'go').done();
  });

  it('Sela’s fine: by the articles, too', () => {
    const p = player().home().at(9).talk('sela-thorne', 'who', 'seen', 'fine', 'know', 'pay', 'go');
    p.talk('ansel-pry', 'give', 'go').talk('ansel-pry', 'fine', 'law>law', 'go', 'go');
    p.talk('sela-thorne', 'struck', 'know', 'go').done();
    expect(p.quest('sela-s-fine')).toBe('done');
  });

  it('pigs at prayer: by the Captain’s own order, a lie, silver, or a receipt', () => {
    for (const [way, end] of [
      [['order', 'go'], 'done'],
      [['lie>hamo', 'go'], 'done'],
      [['lie>nohamo', 'buy', 'go'], 'done'],
      [['tell', 'go'], 'failed'],
    ] as const) {
      const p = player().home().at(9).use('notice-board', 'go');
      p.talk('pellam', 'how', 'yes', 'go')
        .talk('sibley', 'pigs', ...way)
        .done();
      expect(p.quest('pigs-at-prayer')).toBe(end);
      p.talk('pellam', 'go').done();
    }
  });

  it('a fourth bearer: Dorran, a friend, or nobody', () => {
    const begun = () => player().home().at(9).talk('edda-attwood', 'help', 'go');
    const dorran = begun().talk('dorran-keck', 'ask', 'go').talk('edda-attwood', 'on', 'go').done();
    expect(dorran.quest('a-fourth-bearer')).toBe('done');
    for (const passage of ['alone', 'stumble']) {
      const p = begun().talk('edda-attwood', `lead>${passage}`, 'on', 'go').done();
      expect(p.quest('a-fourth-bearer')).toBe('done');
    }
    const nell = begun().talk('calt', 'ground', 'job', 'go');
    nell.talk('nell-ketch', 'truth', 'on', 'yes', 'join', 'yes', 'go');
    nell.talk('edda-attwood', 'nell', 'on', 'go').done();
    expect(nell.quest('a-fourth-bearer')).toBe('done');
    nell.talk('nell-ketch', 'laugh', 'back', 'go').done();
  });

  it('the boundary stone: by the charter, or into the lane', () => {
    const p = player().home().at(20);
    p.talk('avice-dunmore', 'help', 'whose', 'charter', 'go').done();
    p.talk('osric-wend', 'sorry', 'on', 'stone', 'back', 'go');
    p.talk('avice-dunmore', 'go').done();
    expect(p.quest('the-boundary-stone')).toBe('done');

    const lane = player().home().at(20);
    lane.talk('avice-dunmore', 'help', 'whose', 'road>heavy', 'back', 'charter', 'go');
    lane.talk('avice-dunmore', 'lane>moved', 'go').done();
    expect(lane.quest('the-boundary-stone')).toBe('done');
  });

  it('a letter for Joan: the truth, or a kinder one', () => {
    const begun = () => player().home().at(9);
    const truth = begun().talk('joan-tull', 'read', 'sit', 'show', 'go').done();
    truth.talk('dispatch-rider', 'letter', 'who>refused', 'start', 'go').done();
    expect(truth.quest('a-letter-for-joan')).toBe('done');

    const kind = begun().talk('joan-tull', 'read', 'kind>kind', 'go').done();
    kind.talk('dispatch-rider', 'east', 'letter', 'know', 'go').done();
    expect(kind.quest('a-letter-for-joan')).toBe('done');
    kind.talk('joan-tull', 'go').done();

    const caught = begun().talk('joan-tull', 'read', 'kind>caught', 'true', 'wait', 'go').done();
    expect(caught.quest('a-letter-for-joan')).toBe('answer');
  });
});
