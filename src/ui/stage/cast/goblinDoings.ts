/**
 * What goblins do when nobody is there to fight (core/tableaux.ts): keep watch,
 * stir, scold, drum, and sleep. They are the same twitchy lot as in a battle, so
 * everything begins from the crouch of goblinDeeds.ts.
 *
 * Lengths are those of a figure 1.75 m tall; the goblin is made small. Whatever
 * is to stay on a thing (a hand on a ladle, a seat on a log) is given in the
 * space of the figure, by `brace`, and not from the shoulder.
 *
 * Depends on: core/tableaux.ts (types), figure (skeleton, stance), fight/goblinDeeds.ts.
 */
import type { CreatureDoing } from '../../../core/tableaux';
import { HIP_WIDE, JOINT, SIDES, type Side } from '../figure/skeleton';
import type { Stance } from '../figure/stance';
import {
  crouch,
  ease,
  fidget,
  handsUp,
  put,
  steps,
  swell,
  twitch,
  type GoblinDeed,
  type Scuttle,
  type Spot,
} from '../fight/goblinDeeds';

/** Seconds from one beat of the big drum to the next. The whole camp hears it. */
const BEAT = 0.62;
/** How high the hips are over the seat of whoever sits. */
const SEAT = 0.13;
/** How high the hips are when it lies on its hump. */
const LYING = 0.215;
/** When the sack leaves her hand, and how long the whole throw takes, in seconds. */
export const DROPS = { at: 0.42, lasts: 1.15 } as const;
/**
 * The pot of whoever stirs, in metres as things in the world are: how far before
 * its feet the middle is, how far over them the ladle dips, and the round it makes.
 */
export const POT = { ahead: 0.82, dips: 0.46, round: 0.1 } as const;
/** How fast the ladle goes round, in radians a second. */
const STIRS = 2.4;

/** Which way the ladle leans at a moment of the camp's time. */
export const stirred = (time: number): number => time * STIRS;

/** The time of the camp, the same for all in it, so that a foot swings to the drum. */
export interface CampClock {
  time: number;
}

type Write = GoblinDeed['write'];

/** Holds a wrist to a place in the space of the figure, whatever the body does. */
function brace(
  out: Stance,
  side: Side,
  spot: Spot,
  thumb: Spot,
  curl: number,
  elbow: Spot = [1, 0.1, -0.5],
): void {
  const arm = out.arms[side];
  arm.spot.set(...spot);
  arm.thumb.set(...thumb);
  arm.elbow.set(...elbow);
  arm.curl = curl;
  arm.brace = 1;
}

/** The crouch, with everything that only peaceful doings use put back first. */
function begin(out: Stance, now: Scuttle, low = 1): void {
  crouch(out, now, low);
  for (const side of SIDES) {
    out.arms[side].brace = 0;
    out.legs[side].limp = 0;
  }
}

/** Its own time, so that no two do the same at once. */
const own = ({ time, self }: Scuttle): number => time + self * 40;

/** On its feet and at ease, as far as a goblin ever is. */
const stand: Write = (out, more, now) => {
  const isChief = now.rank === 'chief';
  begin(out, now, isChief ? 0.72 : 0.95);
  handsUp(out, more, now);
  if (!isChief) {
    fidget(out, more, now, 0.7);
    return;
  }
  // She has no need to fidget. She looks from one to the next, and they feel it.
  out.look.y = twitch(own(now), 2.6, 1) * 0.6;
  more.ears = 0.15;
};

/** Leans on what it holds, looks about, and nods off for a moment now and then. */
const watch: Write = (out, more, now) => {
  begin(out, now, 0.85);
  const t = own(now);
  handsUp(out, more, now);
  if (now.rank === 'fork') {
    put(out, 'R', [0.1, -0.12, 0.3], [0.05, 1, -0.05], 1, [1, -0.2, -0.3]);
    out.join = 1;
    out.joinAt = 0.24;
  }
  const nod = swell(t % 11, 6, 8.6, 8.7, 8.9);
  out.look.y = Math.sin(t * 0.7) * 0.75 * (1 - nod) + twitch(t, 1.9, 2) * 0.12;
  out.look.x += nod * 0.6;
  out.lids = nod > 0.55 ? 1 : 0;
  out.hips.x = Math.sin(t * 0.5) * 0.03;
  out.tilt.z = -Math.sin(t * 0.5) * 0.06;
  more.ears = nod * 0.7 + Math.abs(twitch(t, 0.8, 4)) * 0.2;
};

/** Tells somebody something, with its hands, and then hears something back, with its ears. */
const talk: Write = (out, more, now) => {
  begin(out, now, 0.92);
  const t = own(now);
  fidget(out, more, now, 0.5);
  handsUp(out, more, now);
  out.stowed = 1;
  const says = ease(Math.sin(t * 0.9), -0.15, 0.25);
  const flap = Math.max(0, Math.sin(t * 13) * Math.sin(t * 3.1));
  for (const s of SIDES) {
    const wide = 0.5 + twitch(t, 0.55, s === 'L' ? 11 : 12) * 0.5;
    put(
      out,
      s,
      [0.1 + wide * 0.2, -0.08 + wide * 0.16, 0.24],
      [0.1, 0.9, 0.35],
      0.15,
      [1, -0.1, -0.5],
      says,
    );
  }
  out.look.x += (1 - says) * Math.max(0, Math.sin(t * 5)) * 0.2;
  out.tilt.z += twitch(t, 1.1, 13) * 0.08;
  more.jaw = 0.08 + flap * 0.5 * says;
  more.ears = (1 - says) * -0.25;
};

/** Shows somebody how it is done: a claw jabs, a foot stamps, and the jaw never stops. */
const scold: Write = (out, more, now) => {
  begin(out, now, 0.95);
  const t = own(now);
  handsUp(out, more, now);
  out.stowed = 1;
  // Three bouts of it, and then a moment with both hands on its head.
  const round = t % 7;
  const despair = swell(round, 4.8, 5.1, 6.4, 6.8);
  const jab = Math.max(0, Math.sin(t * 8.5)) * (1 - despair);
  const stamp = Math.max(0, Math.sin(t * 4.25)) * (1 - despair);
  out.tilt.x += 0.12 * (1 - despair);
  out.look.x += 0.12;
  out.look.z = Math.sin(t * 4.25) * 0.14;
  put(out, 'R', [0.04, -0.02 - jab * 0.05, 0.27 + jab * 0.13], [-0.1, 0.5, 0.8], 0.55);
  put(out, 'L', [0.2, 0.12 + jab * 0.08, 0.14], [0, 1, 0.1], 0.9, [1, -0.5, -0.2]);
  for (const s of SIDES) {
    put(out, s, [-0.02, 0.25, 0.08], [-0.7, 0.5, -0.2], 0.25, [1, 0.35, 0.2], despair);
  }
  out.legs.R.foot.y += stamp * 0.1;
  out.legs.R.pitch = stamp * 0.3;
  out.hips.y += stamp * 0.02;
  more.jaw = 0.1 + Math.max(0, Math.sin(t * 15)) * 0.45 * (1 - despair) + despair * 0.25;
  more.ears = -0.3 + despair * 1.1;
};

/** Both hands on the ladle, round and round, and one eye on whoever knows better. */
const stir =
  (clock: CampClock): Write =>
  (out, more, now) => {
    begin(out, now, 0.8);
    const turn = stirred(clock.time);
    const [x, z] = [Math.sin(turn) * 0.045, Math.cos(turn) * 0.045];
    const thumb: Spot = [0, 0.5, -0.86];
    out.hips.x = x * 0.5;
    out.hips.z += 0.05 + z * 0.4;
    out.twist.y = x * 1.6;
    brace(out, 'R', [0.05 - x, 0.98, 0.45 + z], thumb, 1, [1, 0.25, -0.2]);
    brace(out, 'L', [0.02 + x, 1.06, 0.31 + z], thumb, 1, [1, 0.3, -0.3]);
    const t = own(now);
    const glance = swell(t % 5, 2.6, 2.75, 4, 4.15);
    out.look.x += 0.3 * (1 - glance);
    out.look.y = glance * 0.95;
    out.look.z = twitch(t, 1.3, 2) * 0.12;
    more.ears = 0.2 + glance * 0.75;
    more.jaw = 0.06 + glance * 0.12;
  };

/** On top of the big drum: its feet beat that, and the sticks beat its own, twice as fast. */
const drum =
  (clock: CampClock): Write =>
  (out, more, now) => {
    begin(out, now, 0.95);
    const beat = clock.time / BEAT;
    const step = beat % 2;
    for (const s of SIDES) {
      const at = s === 'L' ? step : (step + 1) % 2;
      const up = Math.sin(Math.PI * ease(at, 0.9, 2)) * (at > 0.9 ? 1 : 0);
      out.legs[s].foot.y += up * 0.17;
      out.legs[s].foot.x = HIP_WIDE + 0.1;
      out.legs[s].pitch = up * 0.4;
      const tap = Math.max(0, Math.cos((beat * 2 + (s === 'L' ? 1 : 0)) * Math.PI));
      put(
        out,
        s,
        [0.07 + tap * 0.05, 0.0 + tap * 0.2, 0.27 - tap * 0.04],
        [-0.35, tap * 1.1 - 0.05, 0.9 - tap * 0.5],
        1,
        [1, 0.3, -0.3],
      );
    }
    const sway = Math.sin(beat * Math.PI);
    out.hips.x = sway * 0.045;
    out.hips.y -= Math.abs(Math.cos(beat * Math.PI)) * 0.045;
    out.tilt.z = -sway * 0.1;
    out.look.z = sway * 0.22;
    out.look.x += Math.abs(Math.cos(beat * Math.PI)) * 0.16;
    more.jaw = 0.12 + Math.abs(sway) * 0.16;
    more.ears = -sway * 0.25;
  };

/** On its bottom, with its knees up beside its ears. `bow` is how far it is bent over them. */
function seat(out: Stance, now: Scuttle, bow: number): void {
  begin(out, now);
  const breath = Math.sin(now.time * 2.2 + now.self * 9) * 0.012;
  out.hips.set(0, SEAT - JOINT.pelvis, -0.14);
  out.tilt.set(0.05, 0, 0);
  out.twist.set(0.42 + bow + breath, 0, 0);
  out.look.set(-0.34, 0, 0);
  for (const side of SIDES) {
    const leg = out.legs[side];
    leg.foot.set(HIP_WIDE + 0.09, JOINT.ankle, side === 'L' ? 0.25 : 0.21);
    leg.knee.set(0.55, 1, 0.3);
    leg.yaw = 0.45;
  }
}

/** Holds its shins, and rocks, and looks at nothing for a long while. */
const sit: Write = (out, more, now) => {
  const t = own(now);
  const rock = Math.sin(t * 1.1);
  const low = 0.5 + Math.sin(t * 0.23) * 0.5;
  seat(out, now, 0.16 + rock * 0.05);
  out.tilt.x += rock * 0.06;
  out.stowed = 1;
  out.look.x += low * 0.4;
  out.look.y = twitch(t, 3.4, 1) * 0.5 * (1 - low * 0.6);
  for (const side of SIDES) {
    const over = side === 'L' ? 0.03 : 0;
    brace(out, side, [0.03, 0.25 + over, 0.34], [-0.9, 0.3, 0.1], 0.55, [1, 0.2, 0.1]);
  }
  more.ears = 0.35 + low * 0.5;
  // A sigh, now and then.
  more.jaw = 0.06 + swell(t % 8, 0, 0.6, 0.9, 1.8) * 0.25;
  more.slingY = -0.12;
  more.slingZ = 1;
};

/** Gnaws at a bone held in both hands, tears a piece off, and sees whether anybody wants it. */
const eat: Write = (out, more, now) => {
  const t = own(now);
  const round = t % 4.2;
  const tear = swell(round, 1.6, 1.75, 1.8, 2.05);
  const wary = swell(round, 2.4, 2.6, 3.5, 3.8);
  const gnaw = Math.sin(t * 15) * (1 - wary);
  seat(out, now, 0.2);
  out.stowed = 1;
  out.look.x += 0.3 - tear * 0.35 - wary * 0.25 + gnaw * 0.03;
  out.look.y = tear * 0.3 + wary * twitch(t, 0.7, 3) * 0.9;
  for (const s of SIDES) {
    put(
      out,
      s,
      [-0.075, -0.05 - wary * 0.06 - tear * 0.04, 0.235 + tear * 0.05],
      [-1, 0.15, 0.1],
      0.95,
      [1, -0.3, 0],
    );
  }
  more.jaw = 0.1 + Math.max(0, gnaw) * 0.28 + tear * 0.3;
  more.ears = wary * 0.7;
};

/** On the edge of a floor in a tree, a crossbow in its lap, and one foot swinging to the drum. */
const dangle =
  (clock: CampClock): Write =>
  (out, more, now) => {
    const t = own(now);
    seat(out, now, 0.02);
    const swing = Math.sin((clock.time / BEAT) * Math.PI);
    out.hips.z = -0.2;
    for (const side of SIDES) {
      const leg = out.legs[side];
      const far = side === 'R' ? swing : Math.sin(t * 0.6) * 0.12;
      leg.foot.set(HIP_WIDE + 0.05, -0.2 + Math.abs(far) * 0.03, 0.2 + far * 0.17);
      leg.knee.set(0.25, 1, 0.75);
      leg.limp = 1;
      leg.pitch = 0.35;
      leg.yaw = 0.2;
    }
    brace(out, 'R', [0.12, 0.33, 0.12], [-1, 0.12, 0.1], 1, [1, 0, -0.6]);
    brace(out, 'L', [0.24, 0.05, -0.12], [0, 0, 1], 0.1, [1, 0.2, -0.8]);
    out.look.x += 0.12;
    out.look.y = Math.sin(t * 0.4) * 0.5 + twitch(t, 2.1, 5) * 0.12;
    out.look.z = swing * 0.1;
    more.ears = 0.1 - swing * 0.12;
  };

/** On its back, mouth open, one knee up, and whatever it was to guard with on its belly. */
const sleep: Write = (out, more, now) => {
  begin(out, now);
  const breath = Math.sin(own(now) * 1.7);
  const twitches = swell(own(now) % 9, 0, 0.08, 0.1, 0.5);
  out.stowed = now.rank === 'bow' ? 0 : 1;
  out.hips.set(0, LYING - JOINT.pelvis, -0.06);
  out.tilt.set(-1.62, 0, 0.06);
  out.twist.set(0.12 + breath * 0.03, 0, 0.1);
  out.look.set(-0.12 + breath * 0.02, 0.45, 0.2);
  out.lids = 1;
  const [flat, up] = [out.legs.L, out.legs.R];
  flat.foot.set(HIP_WIDE + 0.12, 0.1, 0.6);
  flat.knee.set(1, 0.7, 0);
  flat.limp = 1;
  flat.pitch = 0.1;
  up.foot.set(HIP_WIDE + 0.08, JOINT.ankle, 0.36 + twitches * 0.04);
  up.knee.set(0.35 + breath * 0.02, 1, 0.1);
  up.yaw = 0.35;
  const [belly, flung] = [out.arms.R, out.arms.L];
  belly.hand.set(-0.02, -0.24, 0.17 + breath * 0.008);
  belly.thumb.set(-0.9, 0.4, 0.05);
  belly.elbow.set(1, -0.2, -0.1);
  belly.curl = 0.9;
  flung.hand.set(0.33, 0.12, -0.07);
  flung.thumb.set(0.1, 1, 0.1);
  flung.elbow.set(0.4, -0.8, -0.1);
  flung.curl = 0.35;
  more.jaw = 0.34 + breath * 0.16;
  more.ears = -0.6;
  more.slingX = -0.9;
  more.slingY = -0.2;
};

/** Very much at work, on anything: it lifts, turns, and puts down, and looks who sees it. */
const busy: Write = (out, more, now) => {
  begin(out, now, 1.35);
  const t = own(now);
  const look = swell(t % 3.6, 2.2, 2.35, 3, 3.15);
  out.stowed = 1;
  out.tilt.x = 0.72;
  out.hips.y = -0.32;
  out.hips.z = -0.16;
  out.look.x = -0.3 - look * 0.75;
  out.look.y = look * (Math.sin(Math.floor(t / 3.6) * 2.3) > 0 ? 0.9 : -0.9);
  for (const s of SIDES) {
    const work = Math.max(0, Math.sin(t * 6.5 + (s === 'L' ? Math.PI : 0))) * (1 - look);
    brace(
      out,
      s,
      [0.1 + work * 0.05, 0.16 + work * 0.2, 0.4 - work * 0.06],
      [-0.4, 0.2, 0.9],
      0.2 + work * 0.7,
      [1, 0.35, -0.3],
    );
  }
  more.ears = 0.3 + look * 0.6;
  more.slingY = -0.2;
  more.slingZ = 1;
};

/** Where the hand is that has a sack over the shoulder, from that shoulder. */
const OVER: Spot = [-0.03, 0.03, 0.17];

/** She walks as if the ground owed her something. With a `load`, that hangs over her left shoulder. */
const tread =
  (load: boolean): Write =>
  (out, more, now) => {
    begin(out, now, 0.7);
    handsUp(out, more, now);
    steps(out, now, 0.075, 0.1);
    const wave = now.stride * Math.PI * 2;
    out.hips.x = Math.sin(wave + 0.9) * 0.05;
    out.hips.y += Math.cos(wave * 2) * 0.024;
    out.tilt.z = Math.sin(wave + 0.9) * 0.09;
    out.twist.y = Math.cos(wave) * 0.2;
    out.look.y = -Math.cos(wave) * 0.16;
    if (load) carried(out, 1);
    more.ears = 0.2;
  };

/** One hand for the blade on her shoulder, and the other for the sack. */
function carried(out: Stance, share: number): void {
  out.join *= 1 - share;
  put(out, 'R', [0.1, -0.12, 0.2], [0.12, 0.9, -0.42], 1, [1, -0.3, -0.2], share);
  put(out, 'L', OVER, [0, 0.6, -0.8], 1, [0.8, -0.8, 0.3], share);
}

/** Swings the sack off her shoulder and lets go of it, while she looks elsewhere. */
const drop: Write = (out, more, now) => {
  stand(out, more, now);
  const t = now.age;
  carried(out, 1 - ease(t, 0.75, DROPS.lasts));
  const swings = ease(t, 0, DROPS.at) - ease(t, 0.6, 1);
  put(
    out,
    'L',
    [0.26, -0.16, 0.24],
    [0.2, -0.5, 0.85],
    1 - ease(t, 0.36, 0.44),
    [1, 0, -0.5],
    swings,
  );
  out.twist.y = swings * 0.35;
  out.tilt.z = -swings * 0.08;
  out.look.y = -0.75 * ease(t, 0, 0.3);
};

const kept = (write: Write, blend = 0.35): GoblinDeed => ({
  timing: { lasts: 0, lands: 0 },
  then: null,
  write,
  blend,
});

/** How goblins do each thing, in a camp with a clock of its own. */
export function peacefulDoings(clock: CampClock): Readonly<Record<CreatureDoing, GoblinDeed>> {
  return {
    stand: kept(stand),
    watch: kept(watch),
    talk: kept(talk),
    scold: kept(scold),
    stir: kept(stir(clock)),
    drum: kept(drum(clock)),
    dangle: kept(dangle(clock)),
    sit: kept(sit),
    eat: kept(eat),
    sleep: kept(sleep),
    busy: kept(busy, 0.22),
    // What remains of it once the sack has been dropped.
    haul: kept(stand, 0.5),
  };
}

/** How the warchief walks, with a sack and without. The others walk as they always do. */
export const TREAD = { laden: kept(tread(true)), free: kept(tread(false)) } as const;
/** How a sack is dropped at the end of a haul. */
export const DROP: GoblinDeed = kept(drop, 0.15);
