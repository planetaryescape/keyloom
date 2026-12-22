import { roundedPath } from "../../../src/web/keyboard/case-shape.ts";
import { FINGERS, type Finger, type Rig, around, colourOf, fingerLine, strung } from "./bundle.ts";
import { type Finder, type Place, type Stitch, alike, finder, isBar, isLittleFingerBackspace } from "./thread.ts";
import type { Board, Dot, Key } from "./types.ts";

export type Pose = { from: number; to: number; along: number };
type Slot = { id: string; keys: (Key | null)[] };

const RADIUS = 0.14;
const REACH = 150;
const STRAND = 62;
const [FINEST, THICKEST] = [0.45, 1.3];
const TIP = 0.27;
const BAR_TIP = 0.1;
const f = (value: number) => Number(value.toFixed(3));
const mix = (a: number, b: number, along: number) => a + (b - a) * along;
const between = (a: Dot, b: Dot, along: number): Dot => [mix(a[0], b[0], along), mix(a[1], b[1], along)];

const identity = (key: Key) => (isLittleFingerBackspace(key) ? "FarBackspace" : key.code || key.tap);

export function slotsFor(boards: readonly Board[]): Slot[] {
  const slots: Slot[] = [];
  boards.forEach((board, index) => {
    const taken = new Set<Slot>();
    for (const key of board.keys) {
      const id = identity(key);
      const match = id === "" ? undefined : slots.find((slot) => slot.id === id && !taken.has(slot));
      const slot = match ?? { id, keys: boards.map(() => null) };
      if (match === undefined) slots.push(slot);
      taken.add(slot);
      slot.keys[index] = key;
    }
  });
  return slots;
}

function spread(points: readonly Dot[], count: number): Dot[] {
  const extra = count - points.length;
  return points.flatMap((point, index) => {
    const next = points[(index + 1) % points.length] ?? point;
    const added = Math.floor(extra / points.length) + (index < extra % points.length ? 1 : 0);
    return Array.from({ length: added + 1 }, (_, step) => between(point, next, step / (added + 1)));
  });
}

function outlineBetween(a: Key, b: Key, along: number): string {
  if (along === 0) return cap(a);
  if (along === 1) return cap(b);
  const count = Math.max(a.outline.length, b.outline.length);
  const [from, to] = [spread(a.outline, count), spread(b.outline, count)];
  return roundedPath(from.map((point, index) => { const [x, y] = between(point, to[index] ?? point, along); return { x, y }; }), RADIUS);
}

const cap = (key: Key) => roundedPath(key.outline.map(([x, y]) => ({ x, y })), RADIUS);

const wide = (key: Key) => Math.hypot((key.outline[1]?.[0] ?? 0) - (key.outline[0]?.[0] ?? 0), (key.outline[1]?.[1] ?? 0) - (key.outline[0]?.[1] ?? 0));
const fitted = (label: string, room: number, most: number) => f(Math.min(most, (room * 0.86) / Math.max(1, label.length * 0.54)));

const TURNED: Record<string, number> = { "←": -90, "→": 90 };

function legend(key: Key): string {
  const escape = (label: string) => label.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const room = wide(key);
  const bar = key.code === "Space" && isBar(key) ? " data-bar" : "";
  const turn = key.tap in TURNED ? ` transform="rotate(${TURNED[key.tap]})"` : "";
  const tap = key.tap === "" ? "" : `<text${bar} class="tap${key.tap.length > 1 ? " word" : ""}" font-size="${fitted(key.tap, room, key.tap.length > 1 ? 0.24 : 0.36)}" y="${key.hold ? -0.13 : 0}" dy="0.35em"${turn}>${escape(turn ? "↑" : key.tap)}</text>`;
  const hold = key.hold === "" ? "" : `<text class="word" font-size="${fitted(key.hold, room, 0.19)}" y="0.25" dy="0.35em">${escape(key.hold)}</text>`;
  return tap + hold;
}

export function markup(boards: readonly Board[], label: string): string {
  const slots = slotsFor(boards);
  const first = boards[0];
  if (first === undefined) throw new Error("there is no board to draw");
  const bodies = boards.map((board, index) => `<g class="body" style="opacity:${index === 0 ? 1 : 0}">${index === 0 ? board.body : ""}</g>`).join("");
  const caps = slots.map((slot) => {
    const key = slot.keys[0];
    const finger = slot.keys.find((each) => each !== null)?.finger ?? "";
    return `<path class="cap" data-finger="${colourOf(finger)}" data-key="${slot.id.replace(/"/g, "&quot;").replace(/&(?!quot;)/g, "&amp;")}" style="opacity:${key ? 1 : 0}" d="${key ? cap(key) : ""}"/>`;
  }).join("");
  const labels = slots.map(({ keys: [key] }) => `<g class="legend"${key ? ` transform="translate(${key.at.join(" ")})"` : ""} style="opacity:${key ? 1 : 0}">${key ? legend(key) : ""}</g>`).join("");
  const fingers = FINGERS.map((finger) => `<path class="finger" data-finger="${colourOf(finger)}" data-hand="${finger}" pathLength="1"/><circle class="tip" data-finger="${colourOf(finger)}" data-hand="${finger}" r="0"/>`).join("");
  return `<svg class="keys" viewBox="${first.box.join(" ")}" preserveAspectRatio="xMidYMax" role="img" aria-label="${label}"><g class="camera">${bodies}<g class="caps">${caps}</g><g class="thread"></g></g><g class="fingers" aria-hidden="true">${fingers}</g><g class="camera legends" aria-hidden="true">${labels}</g></svg>`;
}

const matches = (a: Stitch | undefined, b: Stitch | undefined) => a !== undefined && b !== undefined && alike(a, b);

const square = ([x, y]: Dot): Dot[] => [[x - 0.45, y - 0.45], [x + 0.45, y - 0.45], [x + 0.45, y + 0.45], [x - 0.45, y + 0.45]];
const ledge = ([x, y]: Dot): Dot[] => [[x - 0.45, y], [x + 0.45, y], [x + 0.45, y + 0.12], [x - 0.45, y + 0.12]];
const label = (place: Place) => ("home" in place ? place.home : place.code);
const settle = (value: number) => 1 - (1 - value) ** 3;

class Places {
  private readonly find: Finder;
  private readonly rims = new Map<string, Dot[] | null>();

  constructor(private readonly board: Board, fixed: boolean) {
    this.find = finder(board, fixed);
  }

  private keyAt(dot: Dot) {
    return this.board.keys.find(({ at }) => at[0] === dot[0] && at[1] === dot[1]);
  }

  rim(place: Place): Dot[] | null {
    const name = label(place);
    const known = this.rims.get(name);
    if (known !== undefined) return known;
    const [dot, tip] = [this.find(place), this.tip(place)];
    const made = dot === null || tip === null ? null : around(tip.size === BAR_TIP ? ledge(tip.at) : (this.keyAt(dot)?.outline ?? square(dot)));
    this.rims.set(name, made);
    return made;
  }

  tip(place: Place): { at: Dot; size: number } | null {
    const dot = this.find(place);
    if (dot === null) return null;
    const bar = this.board.keys.find((key) => key.code === "Space" && isBar(key));
    const onBar = "home" in place && bar !== undefined && dot[1] === bar.at[1];
    return onBar ? { at: [dot[0], Math.min(...bar.outline.map(([, y]) => y))], size: BAR_TIP } : { at: dot, size: TIP };
  }
}

type Hand = { finger: Finger; line: SVGPathElement; tip: SVGCircleElement; place: Place; before: { at: Dot; size: number } | null; since: number };
type Sewn = { stitch: Stitch; path: SVGPathElement; since: number };

export class Drawing {
  readonly slots: Slot[];
  private readonly caps: SVGPathElement[];
  private readonly legends: SVGGElement[];
  private readonly bodies: SVGGElement[];
  private readonly thread: SVGGElement;
  private readonly cameras: SVGGElement[];
  private readonly places: Places[];
  private readonly hands: Hand[];
  private frame: Dot = [1, 1];
  private lens = { x: 0, y: 0, scale: 1 };
  private rig: Rig | null = null;
  private stitches: Sewn[] = [];
  private pose: Pose = { from: 0, to: 0, along: 0 };
  private labelled: (Key | null | undefined)[] = [];
  private moving = 0;

  constructor(readonly svg: SVGSVGElement, private readonly boards: readonly Board[], isFixed: (board: number) => boolean, private readonly rigFor: (svg: SVGSVGElement) => Rig, private readonly onFit: () => void) {
    this.slots = slotsFor(boards);
    this.caps = [...svg.querySelectorAll<SVGPathElement>(".cap")];
    this.legends = [...svg.querySelectorAll<SVGGElement>(".legend")];
    this.bodies = [...svg.querySelectorAll<SVGGElement>(".body")];
    this.cameras = [...svg.querySelectorAll<SVGGElement>(".camera")];
    this.places = boards.map((board, index) => new Places(board, isFixed(index)));
    const thread = svg.querySelector<SVGGElement>(".thread");
    if (thread === null) throw new Error("the drawing has no thread");
    this.thread = thread;
    this.hands = FINGERS.map((finger) => {
      const line = svg.querySelector<SVGPathElement>(`.finger[data-hand="${finger}"]`);
      const tip = svg.querySelector<SVGCircleElement>(`.tip[data-hand="${finger}"]`);
      if (line === null || tip === null) throw new Error(`the drawing has no ${finger}`);
      return { finger, line, tip, place: { home: finger }, before: null, since: 0 };
    });
    boards.forEach((board, index) => {
      const body = this.bodies[index];
      if (body && body.childElementCount === 0) body.innerHTML = board.body;
    });
    new ResizeObserver(() => this.fit()).observe(svg);
    this.fit();
  }

  fit() {
    const { width, height } = this.svg.getBoundingClientRect();
    if (width === 0 || height === 0) return;
    this.frame = [width, height];
    this.svg.setAttribute("viewBox", `0 0 ${f(width)} ${f(height)}`);
    this.rig = this.rigFor(this.svg);
    this.aim();
    this.point(performance.now());
    this.onFit();
  }

  private aim() {
    const { from, to, along } = this.pose;
    const [a, b] = [this.boards[from]?.box, this.boards[to]?.box];
    if (a === undefined || b === undefined) return;
    const [frameWidth, frameHeight] = this.frame;
    const [x, y, width, height] = [mix(a[0], b[0], along), mix(a[1], b[1], along), mix(a[2], b[2], along), mix(a[3], b[3], along)];
    const scale = Math.min(frameWidth / width, frameHeight / height);
    this.lens = { x: (frameWidth - width * scale) / 2 - x * scale, y: frameHeight - height * scale - y * scale, scale };
    this.thread.style.strokeWidth = `${f(Math.min(THICKEST, Math.max(FINEST, scale / STRAND)))}px`;
    for (const camera of this.cameras) camera.setAttribute("transform", `translate(${f(this.lens.x)} ${f(this.lens.y)}) scale(${f(scale)})`);
  }

  boxOf(id: string): { left: number; top: number; width: number; height: number } | null {
    const outline = this.slots.find((slot) => slot.id === id)?.keys[this.pose.from]?.outline;
    if (outline === undefined) return null;
    const [xs, ys] = [outline.map(([x]) => x), outline.map(([, y]) => y)];
    const { x, y, scale } = this.lens;
    const [left, top] = [Math.min(...xs), Math.min(...ys)];
    return { left: x + left * scale, top: y + top * scale, width: (Math.max(...xs) - left) * scale, height: (Math.max(...ys) - top) * scale };
  }

  mark(id: string, state: "down" | "tone", value: string | null) {
    const index = this.slots.findIndex((slot) => slot.id === id);
    for (const part of [this.caps[index], this.legends[index]]) {
      if (value === null) delete part?.dataset[state];
      else if (part) part.dataset[state] = value;
    }
  }

  sew(stitches: readonly Stitch[], animate: boolean) {
    const now = performance.now();
    let kept = 0;
    while (kept < stitches.length && kept < this.stitches.length && matches(stitches[kept], this.stitches[kept]?.stitch)) kept += 1;
    for (const { path } of this.stitches.splice(kept)) path.remove();
    for (const stitch of stitches.slice(kept)) {
      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.dataset.finger = colourOf(stitch.finger);
      if (stitch.backspace) path.dataset.backspace = "true";
      this.thread.append(path);
      this.stitches.push({ stitch, path, since: animate ? now : -REACH });
    }
    this.string(now);
    if (animate) this.move();
  }

  reach(out: { finger: string; place: Place } | null, animate: boolean) {
    const now = performance.now();
    for (const hand of this.hands) {
      const place = out?.finger === hand.finger ? out.place : { home: hand.finger };
      if (label(place) === label(hand.place)) continue;
      hand.before = this.tipOf(hand, now);
      hand.place = place;
      hand.since = animate ? now : -REACH;
    }
    this.point(now);
    if (animate) this.move();
  }

  private move() {
    if (this.moving !== 0) return;
    const frame = (now: number) => {
      this.string(now);
      this.point(now);
      const busy = this.hands.some(({ since }) => now - since < REACH) || this.stitches.some(({ since }) => now - since < REACH);
      this.moving = busy ? requestAnimationFrame(frame) : 0;
    };
    this.moving = requestAnimationFrame(frame);
  }

  private string(now: number) {
    const { from, to, along } = this.pose;
    const [a, b] = [this.places[from], this.places[to]];
    if (a === undefined || b === undefined) return;
    for (const { stitch, path, since } of this.stitches) {
      const [start, end] = [stitch.from, stitch.to].map((place) => {
        const [before, after] = [a.rim(place), b.rim(place)];
        if (before === null || after === null || along === 0) return before;
        return before.map((point, index) => between(point, after[index] ?? point, along));
      });
      path.setAttribute("d", start && end ? strung(start, end, stitch.turn, settle(Math.min(1, Math.max(0, (now - since) / REACH)))) : "");
    }
  }

  private tipOf(hand: Hand, now: number): { at: Dot; size: number } | null {
    const { from, to, along } = this.pose;
    const [a, b] = [this.places[from]?.tip(hand.place), this.places[to]?.tip(hand.place)];
    if (!a || !b) return a ?? b ?? null;
    const goal = { at: between(a.at, b.at, along), size: mix(a.size, b.size, along) };
    const done = settle(Math.min(1, Math.max(0, (now - hand.since) / REACH)));
    return hand.before === null || done === 1 ? goal : { at: between(hand.before.at, goal.at, done), size: mix(hand.before.size, goal.size, done) };
  }

  private point(now: number) {
    const { rig, lens } = this;
    if (rig === null) return;
    this.hands.forEach((hand, index) => {
      const tip = this.tipOf(hand, now);
      if (tip === null) return;
      const at: Dot = [lens.x + tip.at[0] * lens.scale, lens.y + tip.at[1] * lens.scale];
      hand.line.setAttribute("d", fingerLine(index, at, rig));
      hand.tip.setAttribute("cx", String(f(at[0])));
      hand.tip.setAttribute("cy", String(f(at[1])));
      hand.tip.setAttribute("r", String(f(tip.size * lens.scale)));
    });
  }

  stand(pose: Pose) {
    if (pose.from === this.pose.from && pose.to === this.pose.to && pose.along === this.pose.along) return;
    this.pose = pose;
    const { from, to, along } = pose;
    const [a, b] = [this.boards[from], this.boards[to]];
    if (a === undefined || b === undefined) return;
    this.aim();
    this.bodies.forEach((body, index) => {
      const shown = from === to ? Number(index === from) : index === from ? Math.max(0, 1 - along * 2.5) : index === to ? Math.max(0, along * 2.5 - 1.5) : 0;
      body.style.opacity = String(f(shown));
    });
    this.slots.forEach((slot, index) => {
      const [before, after] = [slot.keys[from] ?? null, slot.keys[to] ?? null];
      const path = this.caps[index];
      const group = this.legends[index];
      const key = before ?? after;
      if (path === undefined || group === undefined) return;
      const shown = before && after ? 1 : before ? Math.max(0, 1 - along * 2) : after ? Math.max(0, along * 2 - 1) : 0;
      path.style.opacity = group.style.opacity = String(f(shown));
      if (key === null || shown === 0) return;
      path.setAttribute("d", before && after ? outlineBetween(before, after, along) : cap(key));
      const [x, y] = before && after ? between(before.at, after.at, along) : key.at;
      group.setAttribute("transform", `translate(${f(x)} ${f(y)})`);
      const label = along < 0.5 ? (before ?? after) : (after ?? before);
      if (this.labelled[index] !== label && label) {
        group.innerHTML = legend(label);
        this.labelled[index] = label;
      }
    });
    const now = performance.now();
    this.string(now);
    this.point(now);
  }
}
