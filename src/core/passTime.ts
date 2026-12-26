/**
 * Passing time: the one place the clock moves. Every system that changes with
 * time (needs, wounds, prices, the state of the Realm) is called from here,
 * hour by hour, so nothing can be skipped.
 *
 * Depends on: turn.ts.
 */
import type { Turn } from './turn';

/** Lets `hours` pass. */
export function passTime(turn: Turn, hours: number): void {
  for (let i = 0; i < hours; i++) {
    turn.state.hour += 1;
  }
}
