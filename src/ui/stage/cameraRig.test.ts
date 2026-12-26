/**
 * Tests that one scroll of the wheel leads from the hero up to the map and
 * down again, and that it never shows more than the party has explored.
 *
 * Depends on: vitest, three.js, cameraRig.ts, chart/sheet.ts,
 * talk/conversation.ts.
 */
import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CameraRig, CEILING, MAP_HEIGHT, USUAL_DISTANCE } from './cameraRig';
import { openArea, SHEET, type Area } from './chart/sheet';
import { cameraOf, type Shot } from './talk/conversation';

const FRAME = 1 / 60;
const HERO = new Vector3(5000, 0, 3200);
/** One notch of the wheel, outward and inward. */
const OUT = Math.exp(0.22);
const IN = 1 / OUT;
/** A new party's map: a small explored box around the hero, and what may be seen past it. */
const SMALL = openArea({ x: 4800, z: 3000, width: 400, height: 400 });

function newRig(open: Area = SHEET, aspect = 1.6): CameraRig {
  const rig = new CameraRig();
  rig.camera.aspect = aspect;
  rig.open = open;
  rig.jumpTo(HERO);
  run(rig, 0.1);
  return rig;
}

/** A rig that already rests over the map. */
function overMap(height = MAP_HEIGHT, open: Area = SHEET): CameraRig {
  const rig = newRig(open);
  rig.goTo(height, true);
  run(rig, 1);
  return rig;
}

/** Runs some seconds. `each` is called after every frame. */
function run(rig: CameraRig, seconds: number, each?: () => void): void {
  for (let i = 0; i < Math.round(seconds / FRAME); i++) {
    rig.update(FRAME, HERO, () => 0);
    each?.();
  }
}

/** Turns the wheel some notches, 20 a second, and waits until all is still. */
function scroll(rig: CameraRig, factor: number, notches: number, at = { x: 0, y: 0 }): void {
  for (let i = 0; i < notches; i++) {
    rig.zoom(factor, at);
    run(rig, 0.05);
  }
  run(rig, 5);
}

/** The spot of the map under a point of the screen. */
function under(rig: CameraRig, at: { x: number; y: number }): { x: number; z: number } {
  return {
    x: rig.focus.x + at.x * rig.half * rig.camera.aspect,
    z: rig.focus.z - at.y * rig.half,
  };
}

/** Lands on far land, away from the hero. */
function farAway(): CameraRig {
  const rig = overMap();
  scroll(rig, IN, 20, { x: 0.5, y: 0.4 });
  expect(rig.sight).toBe('away');
  return rig;
}

/** Expects the hero in sight, in the middle, with no cloud. */
function expectHome(rig: CameraRig): void {
  expect(rig.sight).toBe('hero');
  expect(rig.cloud).toBe(0);
  expect(rig.focus.distanceTo(HERO)).toBeLessThan(0.01);
}

describe('the way up and down', () => {
  it('leads from the hero to the map without a stop, and back to the hero', () => {
    const rig = newRig();
    const seen = [rig.sight];
    let height = rig.height;
    for (let i = 0; i < 40; i++) {
      rig.zoom(OUT);
      run(rig, 0.05, () => {
        expect(rig.height).toBeGreaterThanOrEqual(height);
        height = rig.height;
        if (rig.sight !== seen.at(-1)) seen.push(rig.sight);
      });
    }
    run(rig, 3);
    expect(seen).toEqual(['hero', 'map']);
    expect(rig.cloud).toBe(0);
    scroll(rig, IN, 40);
    expectHome(rig);
  });

  it('changes the view only behind full cloud', () => {
    const rig = newRig();
    let last = rig.sight;
    const watch = (): void => {
      if (rig.sight !== last) expect(rig.cloud).toBe(1);
      last = rig.sight;
    };
    rig.goTo(MAP_HEIGHT);
    run(rig, 4, watch);
    expect(last).toBe('map');
    rig.comeHome();
    run(rig, 4, watch);
    expect(last).toBe('hero');
  });

  it('never rests in thick cloud, whichever way it was going', () => {
    for (let notches = 1; notches < 60; notches++) {
      const up = newRig();
      up.zoom(Math.exp(notches * 0.06));
      run(up, 6);
      expect(up.cloud).toBeLessThan(0.5);
      const down = overMap(2500);
      down.zoom(Math.exp(notches * -0.06));
      run(down, 6);
      expect(down.cloud).toBeLessThan(0.5);
    }
  });

  it('waits behind cloud for the land to be ready, but not for long', () => {
    const rig = overMap();
    // Somewhere new, so nothing of it is built.
    rig.cutTo(HERO);
    rig.ready = false;
    rig.goTo(USUAL_DISTANCE);
    while (rig.sight === 'map') run(rig, FRAME);
    run(rig, 2);
    expect(rig.cloud).toBe(1);
    run(rig, 3);
    expect(rig.cloud).toBe(0);
  });

  it('parts the cloud soon once the land is ready', () => {
    const rig = overMap();
    rig.cutTo(HERO);
    rig.ready = false;
    rig.goTo(USUAL_DISTANCE);
    run(rig, 2);
    expect(rig.cloud).toBe(1);
    rig.ready = true;
    run(rig, 0.8);
    expect(rig.cloud).toBe(0);
  });
});

describe('landing somewhere else', () => {
  it('comes down on the explored spot under the pointer', () => {
    for (const at of [
      { x: 0.5, y: 0.4 },
      { x: -0.8, y: -0.7 },
    ]) {
      const rig = overMap();
      const spot = under(rig, at);
      scroll(rig, IN, 20, at);
      expect(rig.sight).toBe('away');
      expect(rig.cloud).toBe(0);
      expect(Math.hypot(rig.focus.x - spot.x, rig.focus.z - spot.z)).toBeLessThan(20);
    }
  });

  it('stays on the map over unexplored land', () => {
    const rig = overMap();
    rig.explored = () => false;
    scroll(rig, IN, 40, { x: 0.5, y: 0.4 });
    expect(rig.sight).toBe('map');
    expect(rig.cloud).toBeLessThan(0.01);
  });

  it('does not leave explored land when dragged', () => {
    const rig = farAway();
    const edge = rig.focus.x + 60;
    rig.explored = (x) => x < edge;
    const start = rig.focus.x;
    for (let i = 0; i < 200; i++) {
      rig.drag(-0.05, 0);
      run(rig, FRAME);
      expect(rig.focus.x).toBeLessThan(edge);
    }
    // It did move, up to the edge.
    expect(rig.focus.x).toBeGreaterThan(start + 30);
    expect(rig.sight).toBe('away');
  });
});

describe('the open part of the map', () => {
  it('sets how high the view goes', () => {
    const small = overMap(MAP_HEIGHT, SMALL);
    scroll(small, OUT, 40);
    expect(small.height).toBeLessThanOrEqual(small.highest * 1.0001);
    const wide = overMap();
    scroll(wide, OUT, 40);
    expect(wide.height).toBeLessThanOrEqual(wide.highest * 1.0001);
    expect(wide.height).toBeGreaterThan(small.height * 1.5);
  });

  it('holds the view inside it, however far it is dragged', () => {
    const rig = overMap(2500, SMALL);
    const [wide, high] = [rig.half * rig.camera.aspect, rig.half];
    for (const [right, down] of [
      [1, 1],
      [-1, -1],
    ] as const) {
      for (let i = 0; i < 30; i++) {
        rig.drag(right, down);
        run(rig, FRAME);
        expect(rig.focus.x - wide).toBeGreaterThanOrEqual(SMALL.x - 0.01);
        expect(rig.focus.x + wide).toBeLessThanOrEqual(SMALL.x + SMALL.width + 0.01);
        expect(rig.focus.z - high).toBeGreaterThanOrEqual(SMALL.z - 0.01);
        expect(rig.focus.z + high).toBeLessThanOrEqual(SMALL.z + SMALL.height + 0.01);
      }
    }
  });

  it('never leaves the sheet', () => {
    const [right, bottom] = [SHEET.x + SHEET.width, SHEET.z + SHEET.height];
    for (const explored of [
      { x: 0, z: 0, width: 40, height: 40 },
      { x: 9960, z: 6360, width: 40, height: 40 },
      { x: 0, z: 0, width: 10000, height: 6400 },
      { x: 5000, z: 3000, width: 400, height: 400 },
    ]) {
      const open = openArea(explored);
      expect(open.x).toBeGreaterThanOrEqual(SHEET.x);
      expect(open.z).toBeGreaterThanOrEqual(SHEET.z);
      expect(open.x + open.width).toBeLessThanOrEqual(right);
      expect(open.z + open.height).toBeLessThanOrEqual(bottom);
      // And all that is explored may be seen.
      expect(open.x).toBeLessThanOrEqual(explored.x);
      expect(open.x + open.width).toBeGreaterThanOrEqual(explored.x + explored.width);
    }
  });
});

describe('coming home', () => {
  it('ends at the hero from anywhere on the map', () => {
    const rig = overMap();
    for (let i = 0; i < 5; i++) rig.drag(-0.5, 0.3);
    run(rig, 0.5);
    expect(rig.focus.distanceTo(HERO)).toBeGreaterThan(1000);
    rig.comeHome();
    run(rig, 5);
    expectHome(rig);
  });

  it('ends at the hero from far land', () => {
    const rig = farAway();
    rig.comeHome();
    run(rig, 5);
    expectHome(rig);
    expect(rig.height).toBeCloseTo(USUAL_DISTANCE, 0);
  });
});

describe('coming down with pauses and drags', () => {
  it('lands on what was under the pointer, also when scrolling slowly', () => {
    for (const height of [2000, 3000, 4200]) {
      const rig = overMap(height);
      const at = { x: 0.5, y: 0.4 };
      const spot = under(rig, at);
      for (let i = 0; i < 25 && rig.sight === 'map'; i++) {
        rig.zoom(IN, at);
        run(rig, 0.8);
      }
      expect(rig.sight).toBe('away');
      expect(Math.hypot(rig.focus.x - spot.x, rig.focus.z - spot.z)).toBeLessThan(30);
    }
  });

  it('never lands on unexplored land, however the map is dragged on the way down', () => {
    const edge = HERO.x + 1500;
    for (let notches = 3; notches < 14; notches++) {
      const rig = overMap(4000);
      rig.explored = (x) => x < edge;
      const at = { x: 0.8, y: 0 };
      for (let i = 0; i < notches; i++) {
        rig.zoom(IN, at);
        run(rig, 0.05);
      }
      for (let i = 0; i < 60; i++) {
        rig.drag(-0.05, 0);
        run(rig, FRAME);
        if (rig.sight === 'away') expect(rig.focus.x).toBeLessThan(edge);
      }
      run(rig, 5, () => {
        if (rig.sight === 'away') expect(rig.focus.x).toBeLessThan(edge);
      });
      expect(rig.cloud).toBeLessThan(0.5);
    }
  });
});

describe('a conversation', () => {
  it('is seen from the side, higher on the screen, and then leaves the view as it was', () => {
    const rig = newRig();
    rig.goTo(USUAL_DISTANCE, true);
    run(rig, 0.5);
    const row = (x: number, z: number) => new Vector3(x, 1, z).project(rig.camera);
    const other = { x: HERO.x, z: HERO.z - 1.9 };
    rig.converse(other);
    run(rig, 4);
    expect(rig.height).toBeLessThan(USUAL_DISTANCE * 0.6);
    const [hero, them] = [row(HERO.x, HERO.z), row(other.x, other.z)];
    expect(hero.y).toBeGreaterThan(0.15);
    expect(them.y).toBeLessThan(0.75);
    // Side by side, not one behind the other.
    expect(Math.abs(hero.x - them.x)).toBeGreaterThan(0.1);

    rig.converse(undefined);
    run(rig, 4);
    expect(rig.height).toBeCloseTo(USUAL_DISTANCE, 1);
    expect(rig.yaw).toBeCloseTo(0, 2);
    expect(row(HERO.x, HERO.z).y).toBeCloseTo(0, 1);
  });

  const OTHER = { x: HERO.x, z: HERO.z - 1.9 };
  const SHOT: Shot = {
    aim: { x: HERO.x, y: 1.4, z: HERO.z - 1 },
    yaw: 0.5,
    tilt: 0.07,
    distance: 4.5,
  };

  /** A conversation that has come down to its view. */
  function closeBy(): CameraRig {
    const rig = newRig();
    rig.goTo(USUAL_DISTANCE, true);
    rig.converse(OTHER);
    rig.frame({ shot: SHOT, change: 'glide' }, 0.4);
    run(rig, 3);
    return rig;
  }

  it('comes down to the view it is given without a jump, and goes back up the same way', () => {
    const rig = newRig();
    rig.goTo(USUAL_DISTANCE, true);
    run(rig, 0.5);
    let last = rig.camera.position.clone();
    let fastest = 0;
    const measure = (): void => {
      fastest = Math.max(fastest, rig.camera.position.distanceTo(last) / FRAME);
      last = rig.camera.position.clone();
      // The picture is never squeezed.
      expect(rig.camera.aspect).toBe(1.6);
    };
    rig.converse(OTHER);
    rig.frame({ shot: SHOT, change: 'glide' }, 0.4);
    run(rig, 3, measure);
    const goal = cameraOf(SHOT);
    expect(rig.camera.position.distanceTo(new Vector3(goal.x, goal.y, goal.z))).toBeLessThan(0.01);
    // The words cover 0.4 of the picture, so its middle is at 0.2 above the middle of the window.
    const { x, y, z } = SHOT.aim;
    expect(new Vector3(x, y, z).project(rig.camera).y).toBeCloseTo(0.4, 2);
    expect(rig.close).toBe(1);

    rig.converse(undefined);
    run(rig, 3, measure);
    expect(rig.close).toBe(0);
    expect(rig.distance).toBeCloseTo(USUAL_DISTANCE, 1);
    expect(rig.focus.distanceTo(HERO)).toBeLessThan(0.05);
    expect(fastest).toBeLessThan(USUAL_DISTANCE * 2.5);
  });

  it('cuts at once when the way is not free, and stays above the ground', () => {
    const rig = closeBy();
    const other: Shot = { ...SHOT, yaw: -2.6 };
    rig.frame({ shot: other, change: 'cut' }, 0.4);
    run(rig, FRAME);
    const { x, z } = cameraOf(other);
    expect(Math.hypot(rig.camera.position.x - x, rig.camera.position.z - z)).toBeLessThan(0.01);
    rig.update(FRAME, HERO, () => 3);
    expect(rig.camera.position.y).toBeGreaterThan(3.2);
  });

  it("is the player's for the rest of the conversation once they scroll or turn", () => {
    for (const move of [
      (rig: CameraRig) => rig.zoom(OUT),
      (rig: CameraRig) => {
        rig.turn(0.4);
      },
    ]) {
      const rig = closeBy();
      move(rig);
      expect(rig.isTaken).toBe(true);
      for (let i = 0; i < 200; i++) {
        rig.frame({ shot: SHOT, change: 'none' }, 0.4);
        run(rig, FRAME);
      }
      expect(rig.close).toBe(0);
      expect(rig.camera.position.y).toBeGreaterThan(5);
      // The next conversation is shown again.
      rig.converse(undefined);
      rig.converse({ ...OTHER });
      expect(rig.isTaken).toBe(false);
    }
  });
});

describe('the highest view of the land', () => {
  it('is where scrolling out ends, however fast the wheel turns', () => {
    for (const notches of [6, 10, 20]) {
      const rig = newRig();
      for (let i = 0; i < notches; i++) {
        rig.zoom(OUT);
        run(rig, FRAME);
      }
      run(rig, 3);
      expect(rig.sight).toBe('hero');
      expect(rig.cloud).toBeCloseTo(0, 5);
      expect(rig.height).toBeCloseTo(CEILING, 0);
    }
  });

  it('leads into the clouds after a second or so of scrolling on, and draws them back before', () => {
    /** Scrolls on at the ceiling for some seconds. */
    const pushFor = (seconds: number): CameraRig => {
      const rig = newRig();
      rig.goTo(CEILING, true);
      run(rig, 1);
      for (let t = 0; t < seconds; t += 0.1) {
        rig.zoom(OUT);
        run(rig, 0.1);
      }
      return rig;
    };
    const early = pushFor(0.8);
    expect(early.cloud).toBeGreaterThan(0.3);
    run(early, 2);
    expect(early.sight).toBe('hero');
    expect(early.cloud).toBeCloseTo(0, 5);
    expect(early.height).toBeCloseTo(CEILING, 0);
    const through = pushFor(1.3);
    run(through, 4);
    expect(through.sight).toBe('map');
    expect(through.cloud).toBe(0);
  });
});

describe('coming down to the land', () => {
  it('stops at the highest view first, with the clouds gone soon, then goes on nearer', () => {
    const rig = newRig();
    run(rig, 1);
    rig.goTo(MAP_HEIGHT);
    run(rig, 4);
    // Plants still grow in at the edges of the view. That is no reason to wait.
    rig.ready = false;
    let hidden = 0;
    for (let i = 0; i < 30; i++) {
      rig.zoom(IN);
      run(rig, 0.05, () => {
        if (rig.sight === 'hero' && rig.cloud > 0.5) hidden += FRAME;
        if (rig.cloud > 0.4) expect(rig.height).toBeGreaterThan(CEILING * 0.98);
      });
    }
    expect(rig.sight).toBe('hero');
    expect(hidden).toBeLessThan(0.7);
    const down = newRig();
    down.goTo(MAP_HEIGHT, true);
    run(down, 1);
    scroll(down, IN, 14);
    expect(down.sight).toBe('hero');
    expect(down.height).toBeCloseTo(CEILING, 0);
    scroll(down, IN, 4);
    expect(down.height).toBeLessThan(CEILING * 0.5);
  });

  it('goes back to the view there was before when a key opened the map', () => {
    const rig = newRig();
    rig.goTo(15);
    run(rig, 2);
    rig.goTo(MAP_HEIGHT);
    run(rig, 4);
    rig.comeHome();
    run(rig, 4);
    expect(rig.height).toBeCloseTo(15, 0);
  });
});

describe('a film', () => {
  const view = {
    from: new Vector3(HERO.x + 5, 4, HERO.z + 40),
    aim: new Vector3(HERO.x, 2, HERO.z - 60),
    lens: 18,
    drift: 0.5,
  };

  it('stands where it wants, moves slowly aside, and gives the camera back', () => {
    const rig = newRig();
    rig.film(view);
    run(rig, 2);
    expect(rig.isFilming).toBe(true);
    expect(rig.camera.fov).toBe(18);
    expect(rig.camera.position.distanceTo(view.from)).toBeCloseTo(1, 1);
    const seen = view.aim.clone().project(rig.camera);
    expect(Math.hypot(seen.x, seen.y)).toBeLessThan(0.01);
    rig.film(undefined);
    run(rig, 3);
    expect(rig.camera.fov).toBe(28);
    expectHome(rig);
  });

  it('is hidden by clouds on the way there and back', () => {
    const rig = newRig();
    run(rig, 1);
    rig.cutTo(view.aim, view);
    expect(rig.isFilming).toBe(false);
    run(rig, 3);
    expect(rig.isFilming).toBe(true);
    expect(rig.cloud).toBe(0);
    rig.cutTo(new Vector3(HERO.x, 0, HERO.z));
    run(rig, 3);
    expect(rig.isFilming).toBe(false);
  });

  it('opens on the second picture if the first was passed over behind the clouds', () => {
    const rig = newRig();
    run(rig, 1);
    rig.cutTo(view.aim, view);
    const second = { ...view, lens: 40 };
    rig.followWith(view.aim, second);
    run(rig, 3);
    expect(rig.camera.fov).toBe(40);
    rig.followWith(view.aim, view);
    expect(rig.camera.fov).toBe(18);
  });
});

describe('looking at something', () => {
  const PLACE = { x: HERO.x + 60, z: HERO.z + 90 };

  it('turns to it with the hero in the picture, leads the keys that way, and keeps facing it', () => {
    const rig = newRig();
    rig.look(PLACE, 'grand');
    run(rig, 3);
    const seen = new Vector3(PLACE.x, 2, PLACE.z).project(rig.camera);
    expect(Math.abs(seen.x)).toBeLessThan(0.1);
    // Between the black bars.
    expect(Math.abs(seen.y)).toBeLessThan(0.7);
    const hero = new Vector3(HERO.x, 1, HERO.z).project(rig.camera);
    expect(Math.abs(hero.x)).toBeLessThan(0.1);
    // Forward is now toward the place, and stays so without a jump.
    const toward = Math.atan2(HERO.x - PLACE.x, HERO.z - PLACE.z);
    expect(rig.heading).toBeCloseTo(toward, 3);
    let before = rig.heading;
    rig.look(undefined);
    run(rig, 3, () => {
      expect(rig.heading).toBeCloseTo(before, 3);
      before = rig.heading;
    });
    expectHome(rig);
    expect(rig.distance).toBeCloseTo(USUAL_DISTANCE, 1);
  });

  it('ends as soon as the player moves the camera', () => {
    const moves: ((rig: CameraRig) => void)[] = [
      (rig) => rig.zoom(OUT),
      (rig) => rig.turn(0.2),
      (rig) => rig.goTo(MAP_HEIGHT),
    ];
    for (const move of moves) {
      const rig = newRig();
      rig.look(PLACE);
      expect(rig.looking).toBe('glance');
      move(rig);
      expect(rig.looking).toBeUndefined();
    }
  });
});
