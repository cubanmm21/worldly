/**
 * The workbench of the World room: what is picked, what is being put down,
 * what the mouse and the keys do, and saving. It joins the draft (draft.ts),
 * which knows what was changed, to the picture (placeStage.ts), which shows it.
 *
 * Only what is already picked is moved by dragging. Dragging anything else
 * moves the view, so nothing is ever moved by mistake.
 *
 * Depends on: Svelte's runes, content/gameData.ts, core/handwork.ts, the
 * editor's files.ts, and the files beside this one.
 */
import type { Vector3 } from 'three';
import { drawnLayouts, gameData, handworks } from '../../../content/gameData';
import { noHandwork, type Handwork } from '../../../core/handwork';
import { firstLayout } from '../../../core/land';
import type { Box } from '../../../core/townPlan';
import { saveFile } from '../files';
import { another, shelvesOf, type Offer } from './catalogue';
import {
  add,
  begin,
  canCopy,
  change,
  countOf,
  did,
  redo,
  remove,
  undo,
  type Change,
  type Edit,
  type History,
} from './draft';
import { DraftLand } from './draftLand';
import {
  degreesOf,
  inWorld,
  isSameRef,
  itemsOf,
  mapOf,
  nameOf,
  onItsMap,
  troublesOf,
  wayOf,
  type At,
  type Item,
  type Maps,
  type Placed,
  type Ref,
  type Ways,
} from './items';
import { findKept, isSameWork, keep } from './keeping';
import { PlaceStage } from './placeStage';

/** Pixels a press may move and still be a click. */
const CLICK_SLOP = 5;
/** Metres and degrees that Shift snaps to. */
const GRID = 1;
const SNAP_TURN = 15;
/** Degrees that Q and E turn by, and with Alt. */
const KEY_TURN = 15;
const FINE_TURN = 1;
/** Milliseconds within which turns by key count as one act. */
const ONE_GESTURE = 900;
/** How much the wheel zooms for each step of it. */
const ZOOM = 0.0011;
/** Past this far from the middle the land is another one in every world, in metres. */
const SAME_LAND = 165;
/** The radius of a new clearing changes by this much with each key, in metres. */
const WIDER = 1;

/** What the pointer is doing. */
type Doing =
  | { readonly what: 'pan'; readonly held: Vector3 | undefined }
  | { readonly what: 'turn view' }
  | { readonly what: 'move'; readonly item: Item; readonly from: Box; readonly held: Vector3 }
  | { readonly what: 'turn'; readonly item: Item; readonly from: Box };

/** What was said last, below the picture. */
export interface Message {
  readonly text: string;
  readonly isBad: boolean;
}

const layout = firstLayout(drawnLayouts);
const TAKEN = layout.buildings.map((b) => b.id);

/** What outlives the room, so that going to the other room and back loses nothing. */
let left: { readonly saved: Handwork; readonly history: History } | undefined;

/** Everything the World room does. */
export class Workbench {
  readonly shelves = shelvesOf(layout);
  history = $state.raw<History>(begin(noHandwork(layout.id)));
  /** The handwork as the file has it. */
  saved = $state.raw<Handwork>(noHandwork(layout.id));
  picked = $state.raw<Item | undefined>();
  /** What would be put down by a click, and which offer it came from. */
  placing = $state.raw<{ readonly item: Item; readonly offer: string } | undefined>();
  /** What is wrong with where the picked thing stands. */
  troubles = $state.raw<readonly string[]>([]);
  /** Everything changed by hand that has something wrong with it. */
  flagged = $state.raw<readonly { readonly item: Item; readonly troubles: readonly string[] }[]>(
    [],
  );
  /** Changes whose thing is no longer in the layout. */
  lost = $state(0);
  message = $state.raw<Message | undefined>();
  saving = $state(false);
  /** The mouse cursor that says what a press would do. */
  cursor = $state('default');
  hour = $state(15);
  readonly isDirty = $derived(!isSameWork(this.history.now.work, this.saved));
  readonly count = $derived(countOf(this.history.now.work));

  readonly #land = new DraftLand(layout, Object.values(gameData.cultures));
  readonly #stage: PlaceStage;
  #maps: Maps;
  #ways: Ways;
  #placed: readonly Placed[] = [];
  // eslint-disable-next-line svelte/prefer-svelte-reactivity -- nothing on the page shows them
  readonly #keys = new Set<string>();
  #doing: Doing | undefined;
  /** Where the press began, and whether it has become a drag. */
  #pressed: { readonly x: number; readonly y: number } | undefined;
  #isDrag = false;
  /** Where the pointer is, and whether the view under it changed since it was last looked at. */
  #pointer: { readonly x: number; readonly y: number } | undefined;
  #looksAgain = false;
  /** Where what is carried is now. */
  #carriedTo: Box | undefined;
  #turned = { at: -Infinity, gesture: 0 };

  constructor(host: HTMLElement, onError: (error: unknown) => void) {
    this.saved = left?.saved ?? handworks[layout.id] ?? noHandwork(layout.id);
    this.history = left?.history ?? begin(this.saved);
    if (!left) this.#takeUpKept();
    const { plan } = this.#land.planWith(this.history.now.work);
    this.#land.lay(plan);
    this.#maps = this.#land.mapsOf(plan);
    this.#ways = this.#land.waysOf(plan);
    this.#stage = new PlaceStage(host, this.#land, { onError, onFrame: (s) => this.#onFrame(s) });
    this.#refresh(undefined);
  }

  /** The picture, for measuring from the browser's console. */
  get stage(): PlaceStage {
    return this.#stage;
  }

  dispose(): void {
    left = { saved: this.saved, history: this.history };
    this.#stage.dispose();
  }

  // --- What the panels ask for ---

  undo(): void {
    this.#stop();
    this.#go(undo(this.history));
  }

  redo(): void {
    this.#stop();
    this.#go(redo(this.history));
  }

  /** Goes back to what is saved. It can be undone like anything else. */
  revert(): void {
    this.#stop();
    this.#go(did(this.history, { work: this.saved }));
  }

  /** Saves the draft into the repository. */
  async save(): Promise<void> {
    if (this.saving) return;
    this.saving = true;
    const { work } = this.history.now;
    const all = Object.values({ ...handworks, [work.id]: work });
    const problem = await saveFile('handwork', {
      $schema: './handwork.schema.json',
      handwork: all,
    });
    this.saving = false;
    if (problem !== undefined) {
      this.message = { text: `${problem} Your work is still here.`, isBad: true };
      return;
    }
    this.saved = work;
    this.#keep();
    const changes = countOf(work) === 1 ? '1 change' : `${countOf(work)} changes`;
    this.message = { text: `Saved, with ${changes} in all.`, isBad: false };
  }

  /** Changes the picked thing. Changes of one gesture are undone together. */
  change(by: Change, gesture?: string): void {
    const item = this.picked;
    if (item) this.#did(change(this.history.now.work, item, by), gesture);
  }

  /** Turns the picked thing, or what is about to be put down, clockwise. */
  turn(degrees: number): void {
    const { placing } = this;
    if (placing) {
      const { item } = placing;
      this.placing = { ...placing, item: { ...item, faces: turned(item.faces, degrees) } };
      this.#follow();
      return;
    }
    if (!this.picked || !canTurn(this.picked)) return;
    const now = performance.now();
    if (now - this.#turned.at > ONE_GESTURE) this.#turned.gesture += 1;
    this.#turned.at = now;
    this.change({ faces: turned(this.picked.faces, degrees) }, `turn ${this.#turned.gesture}`);
  }

  /** Gives the picked thing, or what is about to be put down, another look. */
  look(): void {
    const variety = Math.floor(Math.random() * 1000);
    if (this.placing) this.#place({ ...this.placing.item, variety }, this.placing.offer);
    else if (this.picked && hasLooks(this.picked)) this.change({ variety });
  }

  /** Takes the picked thing away. */
  remove(): void {
    const item = this.picked;
    if (!item) return;
    const { work } = this.history.now;
    this.#pick(undefined);
    this.#did(remove(work, item));
    const uses = this.#land.planWith(this.history.now.work).plan.buildings.map((b) => b.use);
    const isLast = item.kind === 'building' && !uses.some((use) => use === item.what);
    this.message = {
      text: `${'grown' in item.ref ? 'Cut down' : 'Removed'}: ${nameOf(item)}. Ctrl+Z brings it back.${
        isLast ? ' It was the last of its kind here, and people of the story may need it.' : ''
      }`,
      isBad: isLast,
    };
  }

  /** Has the next click put down another one like the picked thing. */
  copy(): void {
    const item = this.picked;
    if (!item || !canCopy(item)) return;
    const box = inWorld(this.#maps, item);
    this.picked = undefined;
    this.#place({ ...withoutPlace(item), ...onItsMap(this.#maps.village, box) }, 'copy');
  }

  /** Has the next click put down something from the list. The same again: stops. */
  offer({ id, item }: Offer): void {
    if (this.placing?.offer === id) {
      this.#stop();
      return;
    }
    this.picked = undefined;
    this.#place(another(item, Math.random), id);
  }

  /** Changes the size of what is about to be put down. */
  resize(by: Pick<Change, 'size' | 'scale'>): void {
    if (this.placing) this.#place({ ...this.placing.item, ...by }, this.placing.offer);
  }

  /** Picks something and brings it into view. */
  show(item: Item): void {
    this.#stop();
    this.#pick(item);
    const { x, z } = inWorld(this.#maps, item);
    this.#stage.eye.lookAt(x, z, 45);
  }

  goHome(): void {
    this.#stage.eye.goHome();
  }

  // --- The mouse ---

  /** A button of the mouse went down on the picture. */
  press(event: PointerEvent): void {
    if (this.#doing) return;
    const { clientX: x, clientY: y } = event;
    // A touch, or the first press on the page, comes without a move before it.
    this.#pressed = this.#pointer = { x, y };
    this.#isDrag = false;
    if (event.button !== 0) {
      this.#doing = { what: 'turn view' };
      return;
    }
    const { item, ground } = this.#stage.hit(x, y);
    const picked = this.picked;
    if (picked && !this.placing) {
      const from = inWorld(this.#maps, picked);
      if (this.#stage.onHandle(x, y)) {
        this.#doing = { what: 'turn', item: picked, from };
        return;
      }
      const isIn = picked.kind === 'camp' && item?.camp === picked.what;
      if (ground && ((item && isSameRef(item.ref, picked.ref)) || isIn)) {
        this.#doing = { what: 'move', item: picked, from, held: ground };
        return;
      }
    }
    this.#doing = { what: 'pan', held: ground };
  }

  /** The pointer moved. */
  move(event: PointerEvent): void {
    const { clientX: x, clientY: y } = event;
    const before = this.#pointer;
    this.#pointer = { x, y };
    this.#looksAgain = true;
    const doing = this.#doing;
    if (!doing || !this.#pressed || !before) return;
    if (!this.#isDrag) {
      if (Math.hypot(x - this.#pressed.x, y - this.#pressed.y) < CLICK_SLOP) return;
      this.#isDrag = true;
      if (doing.what === 'move' || doing.what === 'turn') this.#lift(doing.item, doing.from);
    }
    if (doing.what === 'turn view') this.#stage.eye.turn(x - before.x, y - before.y);
    else if (doing.what === 'pan') {
      if (doing.held) this.#stage.pull(doing.held, x, y);
    } else this.#drag(doing, event.shiftKey);
  }

  /** The button came up again. */
  release(event: PointerEvent): void {
    const doing = this.#doing;
    this.#doing = undefined;
    this.#pressed = undefined;
    if (!doing) return;
    if (this.#isDrag) {
      this.#isDrag = false;
      if (doing.what === 'move' || doing.what === 'turn') this.#drop(doing.item);
      return;
    }
    if (event.button === 2 && this.placing) this.#stop();
    if (event.button !== 0) return;
    this.#pointer = { x: event.clientX, y: event.clientY };
    if (this.placing) this.#putDown();
    else this.#pick(this.#stage.hit(event.clientX, event.clientY).item);
  }

  /** The press was broken off by the browser: everything goes back. */
  cancel(): void {
    if (this.#isDrag && (this.#doing?.what === 'move' || this.#doing?.what === 'turn')) {
      this.#stage.putDown(false);
      this.#refresh(this.picked?.ref);
    }
    this.#doing = this.#pressed = undefined;
    this.#isDrag = false;
  }

  leave(): void {
    if (this.#doing) return;
    this.#pointer = undefined;
    this.#stage.hover(undefined);
  }

  zoom(event: WheelEvent): void {
    const lines = event.deltaMode === 1 ? 33 : 1;
    const by = Math.max(-0.4, Math.min(0.4, event.deltaY * lines * ZOOM));
    this.#stage.eye.zoom(by, this.#stage.groundUnder(event.clientX, event.clientY));
    this.#looksAgain = true;
  }

  // --- The keys ---

  /** A key went down. True if it did something. */
  key(event: KeyboardEvent): boolean {
    const key = event.key.toLowerCase();
    if (event.ctrlKey || event.metaKey) {
      if (key === 'y' || (key === 'z' && event.shiftKey)) this.redo();
      else if (key === 'z') this.undo();
      else if (key === 's') void this.save();
      else if (key === 'c' || key === 'd') this.copy();
      else return false;
      return true;
    }
    if (WALKS.has(event.code)) {
      this.#keys.add(event.code);
      return true;
    }
    const step = event.altKey ? FINE_TURN : KEY_TURN;
    if (key === 'q') this.turn(-step);
    else if (key === 'e') this.turn(step);
    else if (key === 'delete' || key === 'backspace') this.remove();
    else if (key === 'c') this.copy();
    else if (key === 'l') this.look();
    else if (key === 'f' && this.picked) this.show(this.picked);
    else if (key === 'h') this.goHome();
    else if (key === '[' || key === ']') this.#widen(key === ']' ? 1 : -1);
    else if (key === 'escape') {
      if (this.#isDrag) this.cancel();
      else if (this.placing) this.#stop();
      else this.#pick(undefined);
    } else return false;
    return true;
  }

  keyUp(event: KeyboardEvent): void {
    this.#keys.delete(event.code);
  }

  /** The window lost the keys: none is held any more. */
  forgetKeys(): void {
    this.#keys.clear();
  }

  // --- How it works inside ---

  #onFrame(seconds: number): void {
    this.#stage.hour = this.hour;
    const held = (...codes: string[]): number => (codes.some((c) => this.#keys.has(c)) ? 1 : 0);
    const ahead = held('KeyW', 'ArrowUp') - held('KeyS', 'ArrowDown');
    const aside = held('KeyD', 'ArrowRight') - held('KeyA', 'ArrowLeft');
    if (ahead !== 0 || aside !== 0) {
      const pace = this.#keys.has('ShiftLeft') || this.#keys.has('ShiftRight') ? 2.5 : 1;
      this.#stage.eye.go(ahead * pace, aside * pace, seconds);
      this.#looksAgain = true;
    }
    if (!this.#looksAgain || !this.#pointer || this.#doing) return;
    this.#looksAgain = false;
    if (this.placing) this.#follow();
    else this.#look();
  }

  /** Shows what the pointer is on. */
  #look(): void {
    if (!this.#pointer) return;
    const { x, y } = this.#pointer;
    const { item } = this.#stage.hit(x, y);
    const isPicked = item && this.picked && isSameRef(item.ref, this.picked.ref);
    // Whole fields and camps would light up all the time.
    const shows = item && !isPicked && item.kind !== 'field' && item.kind !== 'camp';
    this.#stage.hover(shows ? this.#at(item) : undefined);
    this.cursor = isPicked || this.#stage.onHandle(x, y) ? 'grab' : shows ? 'pointer' : 'default';
  }

  #at(item: Item): Placed {
    return { item, box: inWorld(this.#maps, item) };
  }

  /** Takes note of an act and shows it. */
  #did({ work, ref }: Edit, gesture?: string): void {
    this.message = undefined;
    // Put back where it was: nothing was done, but it must be shown again.
    if (isSameWork(work, this.history.now.work)) this.#refresh(ref);
    else this.#go(did(this.history, { work, ref }, gesture));
  }

  #go(history: History): void {
    if (history.now === this.history.now) return;
    this.history = history;
    this.#keep();
    // What is new is known by its number in a list, which an undone act may have given to another.
    const picked = this.picked?.ref;
    this.#refresh(history.now.ref ?? (picked && 'target' in picked ? picked : undefined));
  }

  #keep(): void {
    if (keep(localStorage, this.saved, this.history.now.work)) return;
    this.message = {
      text: 'This browser keeps no unsaved work. Save often.',
      isBad: true,
    };
  }

  /** Goes on with unsaved work from last time, if there is any. */
  #takeUpKept(): void {
    const kept = findKept(localStorage, this.saved);
    if (!kept) return;
    this.history = did(this.history, { work: kept.work });
    this.message = kept.isBehind
      ? {
          text: 'Your unsaved work from last time is here, but the saved file has changed since. Saving replaces that. Undo shows the saved file.',
          isBad: true,
        }
      : { text: 'Your unsaved work from last time is here. Undo takes it away.', isBad: false };
  }

  /** Works out the plan of the draft anew and shows it, with something picked. */
  #refresh(ref: Ref | undefined): void {
    const { work } = this.history.now;
    const { plan, lost } = this.#land.planWith(work);
    this.lost = lost.length;
    this.#maps = this.#land.mapsOf(plan);
    this.#ways = this.#land.waysOf(plan);
    this.#placed = itemsOf(layout, work, this.#land.clutterOf(plan)).map((i) => this.#at(i));
    this.#stage.show(plan, this.#placed);
    const isChanged = ({ ref }: Item): boolean =>
      'own' in ref ||
      ('target' in ref && work.moved.some((m) => isSameRef({ target: m.target }, ref)));
    this.flagged = this.#placed
      .filter(({ item }) => isChanged(item))
      .map((one) => ({ item: one.item, troubles: this.#troublesOf(one) }))
      .filter(({ troubles }) => troubles.length > 0);
    this.#pick(ref && this.#placed.find(({ item }) => isSameRef(item.ref, ref))?.item);
    this.#looksAgain = true;
  }

  #pick(item: Item | undefined): void {
    this.picked = item;
    if (!item) {
      this.troubles = [];
      this.#stage.outline(undefined, false, false);
      return;
    }
    this.#outline(this.#at(item));
    this.#stage.hover(undefined);
  }

  /** Draws around something that is picked or carried, and says what is wrong with its place. */
  #outline(one: Placed): void {
    this.troubles = this.#troublesOf(one);
    this.#stage.outline(one, canTurn(one.item) && !this.placing, this.troubles.length > 0);
  }

  #troublesOf(one: Placed): string[] {
    const { x, z } = this.#maps.village;
    const isFar = Math.hypot(one.box.x - x, one.box.z - z) > SAME_LAND;
    const isOwn = 'own' in one.item.ref || 'grown' in one.item.ref;
    return [
      ...troublesOf(one, this.#placed, this.#ways),
      ...(isFar && isOwn && one.item.camp === undefined
        ? ['So far from the village the land is different in every world.']
        : []),
    ];
  }

  /** Takes something up to move or turn it. The rest is shown without it. */
  #lift(item: Item, from: Box): void {
    this.#stage.hover(undefined);
    this.#stage.carry({ item, box: from });
    this.#carriedTo = from;
    const { work } = remove(this.history.now.work, item);
    const { plan } = this.#land.planWith(work);
    const placed = itemsOf(layout, work, this.#land.clutterOf(plan));
    this.#placed = placed.map((i) => this.#at(i));
    this.#stage.show(plan, this.#placed, true);
    this.cursor = 'grabbing';
  }

  /** Moves or turns what is carried after the pointer. */
  #drag(doing: Extract<Doing, { item: Item }>, snaps: boolean): void {
    if (!this.#pointer) return;
    const ground = this.#stage.groundUnder(this.#pointer.x, this.#pointer.y);
    if (!ground) return;
    const { item, from } = doing;
    let to: Box;
    if (doing.what === 'move') {
      const x = from.x + ground.x - doing.held.x;
      const z = from.z + ground.z - doing.held.z;
      to = { ...from, x, z };
    } else {
      const [dx, dz] = [ground.x - from.x, ground.z - from.z];
      const away = Math.hypot(dx, dz);
      if (away < 0.3) return;
      to = { ...from, faceX: dx / away, faceZ: dz / away };
    }
    to = snaps ? this.#snap(item, to, doing.what) : to;
    this.#carriedTo = to;
    this.#stage.move(to);
    this.#outline({ item, box: to });
  }

  /** The nearest place on the grid, or the nearest usual angle, on the map of an item. */
  #snap(item: Item, box: Box, what: 'move' | 'turn'): Box {
    const { at, faces } = onItsMap(mapOf(this.#maps, item.camp), box);
    const snapped: { at: At; faces: At } =
      what === 'move'
        ? { at: [Math.round(at[0] / GRID) * GRID, Math.round(at[1] / GRID) * GRID], faces }
        : { at, faces: wayOf(Math.round(degreesOf(faces) / SNAP_TURN) * SNAP_TURN) };
    return inWorld(this.#maps, { ...item, ...snapped });
  }

  /** Lets go of what was carried, where it is now. */
  #drop(item: Item): void {
    const to = this.#carriedTo;
    this.#carriedTo = undefined;
    this.#stage.putDown(item.kind === 'plant');
    if (!to) return;
    this.#did(change(this.history.now.work, item, onItsMap(mapOf(this.#maps, item.camp), to)));
    this.cursor = 'grab';
  }

  /** Begins to put something down: it hangs on the pointer. */
  #place(item: Item, offer: string): void {
    this.placing = { item, offer };
    this.#pick(undefined);
    this.#stage.hover(undefined);
    this.#stage.carry(this.#at(item));
    this.cursor = 'copy';
    this.#follow();
  }

  /** Brings what is about to be put down to the pointer. */
  #follow(): void {
    const { placing } = this;
    if (!placing) return;
    const ground = this.#pointer && this.#stage.groundUnder(this.#pointer.x, this.#pointer.y);
    const { village } = this.#maps;
    const { x, z } = ground ?? this.#stage.eye.target;
    let box: Box = { ...inWorld(this.#maps, placing.item), x, z };
    const isShift = this.#keys.has('ShiftLeft') || this.#keys.has('ShiftRight');
    if (isShift) box = this.#snap(placing.item, box, 'move');
    this.placing = { ...placing, item: { ...placing.item, ...onItsMap(village, box) } };
    this.#stage.move(box);
    this.#outline({ item: placing.item, box });
  }

  /** Puts down what hangs on the pointer, and takes the next one. */
  #putDown(): void {
    const { placing } = this;
    if (!placing || !this.#pointer) return;
    this.#follow();
    const { item, offer } = this.placing ?? placing;
    this.#stage.putDown(item.kind === 'plant');
    const { work } = add(this.history.now.work, item, TAKEN);
    this.#did({ work });
    this.#place(another(item, Math.random), offer);
  }

  /** Stops putting things down, or carrying something, which goes back. */
  #stop(): void {
    if (this.#isDrag) this.cancel();
    if (!this.placing) return;
    this.placing = undefined;
    this.#stage.putDown(false);
    this.#stage.outline(undefined, false, false);
    this.troubles = [];
    this.cursor = 'default';
    this.#looksAgain = true;
  }

  /** Makes a clearing wider or narrower. */
  #widen(steps: number): void {
    const item = this.placing?.item ?? this.picked;
    if (item?.kind !== 'clearing') return;
    const across = Math.max(1, item.size[0] + steps * WIDER * 2);
    if (this.placing) this.resize({ size: [across, across] });
    else this.change({ size: [across, across] }, 'widen');
  }
}

/** The keys that move the view. */
const WALKS: ReadonlySet<string> = new Set([
  ...['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'ShiftRight'],
  ...['ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight'],
]);

/** Whether turning something makes a difference. */
export const canTurn = ({ kind }: Item): boolean => kind !== 'clearing';
/** Whether something has several looks. */
export const hasLooks = ({ kind }: Item): boolean => kind !== 'clearing' && kind !== 'camp';

const turned = (faces: At, degrees: number): At => wayOf(degreesOf(faces) + degrees);

/** An item as something new, without what ties it to where it was. */
function withoutPlace(item: Item): Item {
  const fresh: { -readonly [K in keyof Item]: Item[K] } = {
    ...item,
    ref: { own: 'things', index: -1 },
  };
  delete fresh.camp;
  delete fresh.id;
  delete fresh.first;
  return fresh;
}
