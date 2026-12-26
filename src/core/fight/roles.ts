/**
 * Roles: what makes a surgeon, a shield bearer, or an archer of a mind. minds.ts
 * decides what to do and where; this file says what each role adds to that: whom
 * it would rather help than strike, and which places it likes.
 *
 * Friends who fight by themselves and enemies have the same roles, so a goblin
 * band with a healer would need no new code.
 *
 * Depends on: field.ts, fight.ts, foes.ts (types), ground.ts, moving.ts,
 * tricks.ts of this folder.
 */
import type { FightAction } from './acting';
import { apart, type Spot } from './field';
import { has, isPlayed, standing, weaponOf, type Bout, type Fighter } from './fight';
import type { ROLES } from './foes';
import { isBurning } from './ground';
import { isFree, type Reach } from './moving';
import { ARM_REACH } from './tricks';

/** What someone does in a fight beyond striking at whoever is nearest. */
export type Role = (typeof ROLES)[number];

/** What a place is worth, in points of health. */
const LIKES = {
  /** A place on fire. */
  burning: -9,
  /** A shield: standing by a friend who is pressed. */
  bySide: 3,
  /** An archer: each metre that an enemy is nearer than `room`. */
  crowded: -1.1,
  /** A burner: for each friend whom the fire would catch, and each more enemy. */
  friendCaught: -9,
  enemyCaught: 3,
} as const;
/** How near a shield bearer stays to a friend, and from how far an enemy presses them, in metres. */
const SHIELD = { stays: 2.4, pressed: 7 } as const;
/** How much room an archer likes, in metres. */
const ROOM = 6;
/** How far a thrown fire reaches, in metres. */
const CATCHES = 1.9;
/** A surgeon gives a draught to a friend who has less than this share of their health. */
const NEEDS_DRAUGHT = 0.4;

/** The role of a fighter. Characters of the game have none of their own. */
export function roleOf({ content }: Bout, who: Fighter): Role {
  return (who.foeId === null ? undefined : content.foes[who.foeId]?.role) ?? 'line';
}

/** Whether a drum beats for someone's side: then nobody of it runs. */
export function hearsDrum(bout: Bout, me: Fighter): boolean {
  return standing(bout.fight, me.side).some((f) => has(f, 'drumming'));
}

/** Whether a mind may trouble itself with the fallen: it can help, and they need it. */
function wantsHelp(me: Fighter, isSurgeon: boolean, friend: Fighter): boolean {
  if (friend.side !== me.side || friend.id === me.id) return false;
  if (friend.state === 'downed') {
    if (me.draughts > 0) return true;
    return !friend.steadied && (isSurgeon || me.bandages > 0);
  }
  return (
    isSurgeon &&
    friend.state === 'standing' &&
    me.draughts > 0 &&
    friend.health < friend.maxHealth * NEEDS_DRAUGHT
  );
}

/**
 * Helping a friend who has fallen, if one can be reached this turn. A surgeon
 * always does so; others only for the hero and companions, whose death is for good.
 */
export function helpFriend(bout: Bout, me: Fighter, reach: Reach): FightAction[] | undefined {
  const isSurgeon = roleOf(bout, me) === 'surgeon';
  // Enemies have nothing to help with, and beasts would not know how.
  if (!me.action || me.bandages + me.draughts === 0) return undefined;
  const friends = bout.fight.fighters
    .filter((f) => wantsHelp(me, isSurgeon, f) && (isSurgeon || isPlayed(f)))
    .map((friend) => {
      const beside = reach.spots.find(
        (s) =>
          apart(s, friend) <= ARM_REACH &&
          (s.cost === 0 || isFree(bout, me, s)) &&
          !isBurning(bout.fight.ground, bout.content.props, s),
      );
      const urgent =
        (friend.state === 'downed' ? 4 : 0) + (friend.hero ? 2 : 0) + (isPlayed(friend) ? 1 : 0);
      return { friend, beside, urgent };
    })
    .filter((f) => f.beside)
    .sort((a, b) => b.urgent - a.urgent || (a.beside?.cost ?? 0) - (b.beside?.cost ?? 0));
  const [first] = friends;
  if (!first?.beside) return undefined;
  const { friend, beside } = first;
  const help: FightAction =
    me.draughts > 0
      ? { type: 'give', targetId: friend.id }
      : { type: 'steady', targetId: friend.id, bandage: me.bandages > 0 };
  return beside.cost === 0 ? [help] : [{ type: 'move', to: { x: beside.x, z: beside.z } }, help];
}

/** What a role thinks of each place, in points of health. */
export function likes(bout: Bout, me: Fighter, enemies: readonly Fighter[]): (at: Spot) => number {
  const { fight, content } = bout;
  const role = roleOf(bout, me);
  const pressed =
    role === 'shield'
      ? standing(fight, me.side).filter(
          (f) =>
            f.id !== me.id &&
            f.armour < me.armour &&
            enemies.some((e) => apart(e, f) <= SHIELD.pressed),
        )
      : [];
  return (at) => {
    let value = isBurning(fight.ground, content.props, at) ? LIKES.burning : 0;
    if (pressed.some((f) => apart(f, at) <= SHIELD.stays)) value += LIKES.bySide;
    if (role === 'archer' || role === 'burner') {
      const nearest = Math.min(ROOM, ...enemies.map((e) => apart(e, at)));
      value += (ROOM - nearest) * LIKES.crowded;
    }
    return value;
  };
}

/** What it is worth to throw fire at someone, beyond the blow, with all it would catch. */
export function fireWorth(bout: Bout, me: Fighter, target: Fighter): number {
  if (!weaponOf(bout.content, me)?.ignites) return 0;
  return bout.fight.fighters.reduce((sum, f) => {
    if (f.id === target.id || f.state !== 'standing' || apart(f, target) > CATCHES) return sum;
    return sum + (f.side === me.side ? LIKES.friendCaught : LIKES.enemyCaught);
  }, 0);
}
