/**
 * The clock: turns the game's hour counter into a day, season, and time of
 * day. The rules are in docs/design/world.md.
 *
 * Depends on: nothing.
 */

/** The hour of the day at which the game starts: dusk, as in the first scene. */
const START_HOUR = 17;
/** Hours in a day. */
export const DAY = 24;
/** The first and last hours of night: from 21:00 up to 05:00. */
export const NIGHTFALL = 21;
/** See `NIGHTFALL`. */
export const DAWN = 5;
/** Days in a season. */
const SEASON_DAYS = 30;

/** The seasons, in order. The game starts in spring. */
export const SEASONS = ['spring', 'summer', 'autumn', 'winter'] as const;
/** A season. */
export type Season = (typeof SEASONS)[number];

/** A moment in the game, read off the hour counter. */
export interface Clock {
  /** Days since the start, counting from 1. */
  readonly day: number;
  /** The hour of the day, 0 to 23. */
  readonly hour: number;
  readonly season: Season;
  /** The day of the season, 1 to 30. */
  readonly dayOfSeason: number;
  /** The year, counting from 1. */
  readonly year: number;
  readonly isNight: boolean;
}

/** Reads the clock at an hour of the game. */
export function clockAt(gameHour: number): Clock {
  const total = gameHour + START_HOUR;
  const dayIndex = Math.floor(total / DAY);
  const hour = total % DAY;
  const seasonIndex = Math.floor(dayIndex / SEASON_DAYS);
  return {
    day: dayIndex + 1,
    hour,
    // Safe: the index is always 0 to 3.
    season: SEASONS[seasonIndex % SEASONS.length] as Season,
    dayOfSeason: (dayIndex % SEASON_DAYS) + 1,
    year: Math.floor(seasonIndex / SEASONS.length) + 1,
    isNight: hour >= NIGHTFALL || hour < DAWN,
  };
}

/** The hours of the day spent at work. The evening comes after, then the night. */
const WORK_FROM = 7;
const WORK_UNTIL = 18;
const BED_FROM = 23;

/** Which part of the day people live by: work from 7 to 18, the evening until 23, and the night. */
export function shiftOf(gameHour: number): 'day' | 'evening' | 'night' {
  const { hour } = clockAt(gameHour);
  if (hour >= WORK_FROM && hour < WORK_UNTIL) return 'day';
  return hour >= WORK_UNTIL && hour < BED_FROM ? 'evening' : 'night';
}

/** Hours from a moment until the clock next shows `hourOfDay` (1 to 24). */
export function hoursUntil(gameHour: number, hourOfDay: number): number {
  const wait = (hourOfDay - clockAt(gameHour).hour + DAY) % DAY;
  return wait === 0 ? DAY : wait;
}

/** The time of day in words, e.g. "morning". */
export function partOfDay(hour: number): string {
  if (hour < DAWN) return 'the dead of night';
  if (hour < 8) return 'early morning';
  if (hour < 12) return 'morning';
  if (hour < 14) return 'midday';
  if (hour < 18) return 'afternoon';
  if (hour < NIGHTFALL) return 'evening';
  return 'night';
}
