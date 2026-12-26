/**
 * Passing time: the one place the clock moves. Every system that changes with
 * time (needs, wounds, prices, the state of the Realm) is called from here,
 * hour by hour, so nothing can be skipped.
 *
 * Depends on: medicine.ts, turn.ts.
 */
import { healForAnHour } from './medicine';
import type { Turn } from './turn';

/** Real seconds in one hour of the game. The stage uses it to run the clock. */
export const SECONDS_PER_HOUR = 40;
/** The most minutes one `pass-time` action may add. */
export const MAX_MINUTES = 60;

/** Lets whole hours pass. */
export function passTime(turn: Turn, hours: number): void {
  for (let i = 0; i < hours; i++) {
    turn.state.hour += 1;
    healForAnHour(turn);
  }
}

/** Lets some minutes pass. Throws if that is not a sensible amount. */
export function passMinutes(turn: Turn, minutes: number): void {
  if (!(minutes >= 0 && minutes <= MAX_MINUTES)) throw new Error('That is not a length of time.');
  const { state } = turn;
  state.minute += minutes;
  state.remarks.waited += minutes;
  while (state.minute >= 60) {
    state.minute -= 60;
    passTime(turn, 1);
  }
}
