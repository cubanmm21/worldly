/**
 * A fight as far as it has been shown. Core works out a whole action at once,
 * and the stage then takes seconds to play it; in the meantime this keeps what
 * the player may know: health, conditions, places, and whose turn it is.
 *
 * Depends on: core/fight (types).
 */
import type { Fight, Fighter, FightEvent } from '../../../core/fight';

/** Changes a private copy of a fight to how it is after an event. */
export function showEvent(fight: Fight, event: FightEvent): void {
  const who = (id: string): Fighter | undefined => fight.fighters.find((f) => f.id === id);
  const put = (id: string, change: Partial<Fighter>): void => {
    const fighter = who(id);
    if (fighter) Object.assign(fighter, change);
  };
  switch (event.type) {
    case 'began':
      fight.order = event.order.map((o) => o.id);
      fight.turn = 0;
      return;
    case 'round':
      fight.round = event.round;
      return;
    case 'turn':
    case 'turn-lost':
      fight.turn = Math.max(0, fight.order.indexOf(event.who));
      return;
    case 'moved':
    case 'pushed': {
      const end = event.way.at(-1);
      if (end) put(event.who, { x: end.x, z: end.z });
      return;
    }
    case 'fell':
    case 'splashed':
      put(event.who, { x: event.at.x, z: event.at.z });
      return;
    case 'struck':
      put(event.target, { health: event.healthLeft });
      return;
    case 'hurt':
    case 'healed':
      put(event.who, { health: event.healthLeft });
      return;
    case 'condition': {
      const fighter = who(event.who);
      if (!fighter) return;
      const others = fighter.conditions.filter((c) => c.id !== event.condition);
      fighter.conditions = event.gained ? [...others, { id: event.condition, turns: 1 }] : others;
      return;
    }
    case 'switched':
      put(event.who, { grip: event.grip });
      return;
    case 'downed':
      put(event.who, { state: 'downed', health: 0, conditions: [] });
      return;
    case 'bled':
      put(event.who, { bleedTurns: event.turnsLeft });
      return;
    case 'steadied':
      if (event.worked) put(event.who, { steadied: true });
      return;
    case 'rose':
      put(event.who, { state: 'standing', health: event.healthLeft, ...place(event.at) });
      return;
    case 'died':
      put(event.who, { state: 'dead', health: 0, conditions: [] });
      return;
    case 'yielded':
      put(event.who, { state: 'yielded', conditions: [] });
      return;
    case 'escaped':
      put(event.who, { state: 'escaped', conditions: [] });
      return;
    case 'entered': {
      // Someone who got away can be called back.
      const { id } = event.fighter;
      const at = fight.fighters.findIndex((f) => f.id === id);
      if (at < 0) fight.fighters.push(structuredClone(event.fighter));
      else fight.fighters[at] = structuredClone(event.fighter);
      if (!fight.order.includes(id)) fight.order.push(id);
      return;
    }
    case 'ground':
      fight.ground = structuredClone(event.ground);
      return;
    case 'breathed':
      for (const { id, health, stamina } of event.rested) put(id, { health, stamina });
      return;
    case 'ended':
      fight.ending = event.ending;
  }
}

const place = ({ x, z }: { readonly x: number; readonly z: number }): { x: number; z: number } => ({
  x,
  z,
});
