import { roundedPath } from "../../../src/web/keyboard/case-shape.ts";
import { type Finder, type Stitch, alike, curve, isLittleFingerBackspace } from "./thread.ts";
import type { Board, Dot, Key } from "./types.ts";

export type Pose = { from: number; to: number; along: number };
type Slot = { id: string; keys: (Key | null)[] };

const RADIUS = 0.14;
const MOST_AIR = 16;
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

function legend(key: Key): string {
  const escape = (label: string) => label.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const room = wide(key);
  const tap = key.tap === "" ? "" : `<text class="tap${key.tap.length > 1 ? " word" : ""}" font-size="${fitted(key.tap, room, key.tap.length > 1 ? 0.24 : 0.36)}" y="${key.hold ? -0.13 : 0}" dy="0.35em">${escape(key.tap)}</text>`;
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
    return `<path class="cap" data-key="${slot.id.replace(/"/g, "&quot;").replace(/&(?!quot;)/g, "&amp;")}" style="opacity:${key ? 1 : 0}" d="${key ? cap(key) : ""}"/>`;
  }).join("");
  const labels = slots.map(({ keys: [key] }) => `<g class="legend"${key ? ` transform="translate(${key.at.join(" ")})"` : ""} style="opacity:${key ? 1 : 0}">${key ? legend(key) : ""}</g>`).join("");
  return `<svg class="keys" viewBox="${first.box.join(" ")}" preserveAspectRatio="xMidYMin" role="img" aria-label="${label}"><g class="camera">${bodies}<g class="caps">${caps}</g><g class="thread"></g><g class="legends" aria-hidden="true">${labels}</g></g></svg>`;
}

const matches = (a: Stitch | undefined, b: Stitch | undefined) => a !== undefined && b !== undefined && alike(a, b);

export class Drawing {
  readonly slots: Slot[];
  private readonly caps: SVGPathElement[];
  private readonly legends: SVGGElement[];
  private readonly bodies: SVGGElement[];
  private readonly thread: SVGGElement;
  private readonly camera: SVGGElement;
  private frame: Dot = [1, 1];
  private stitches: { stitch: Stitch; path: SVGPathElement }[] = [];
  private pose: Pose = { from: 0, to: 0, along: 0 };
  private labelled: (Key | null | undefined)[] = [];

  constructor(readonly svg: SVGSVGElement, private readonly boards: readonly Board[], private readonly finders: readonly Finder[]) {
    this.slots = slotsFor(boards);
    this.caps = [...svg.querySelectorAll<SVGPathElement>(".cap")];
    this.legends = [...svg.querySelectorAll<SVGGElement>(".legend")];
    this.bodies = [...svg.querySelectorAll<SVGGElement>(".body")];
    const thread = svg.querySelector<SVGGElement>(".thread");
    if (thread === null) throw new Error("the drawing has no thread");
    this.thread = thread;
    const camera = svg.querySelector<SVGGElement>(".camera");
    if (camera === null) throw new Error("the drawing has no camera");
    this.camera = camera;
    boards.forEach((board, index) => {
      const body = this.bodies[index];
      if (body && body.childElementCount === 0) body.innerHTML = board.body;
    });
    new ResizeObserver(() => this.fit()).observe(svg);
    this.fit();
  }

  private fit() {
    const { width, height } = this.svg.getBoundingClientRect();
    if (width === 0 || height === 0) return;
    this.frame = [width, height];
    this.svg.setAttribute("viewBox", `0 0 ${f(width)} ${f(height)}`);
    this.aim();
  }

  private aim() {
    const { from, to, along } = this.pose;
    const [a, b] = [this.boards[from]?.box, this.boards[to]?.box];
    if (a === undefined || b === undefined) return;
    const [frameWidth, frameHeight] = this.frame;
    const [x, y, width, height] = [mix(a[0], b[0], along), mix(a[1], b[1], along), mix(a[2], b[2], along), mix(a[3], b[3], along)];
    const scale = Math.min(frameWidth / width, frameHeight / height);
    const left = (frameWidth - width * scale) / 2;
    const top = Math.min(MOST_AIR, (frameHeight - height * scale) / 2);
    this.camera.setAttribute("transform", `translate(${f(left - x * scale)} ${f(top - y * scale)}) scale(${f(scale)})`);
  }

  mark(id: string, state: "down" | "tone", value: string | null) {
    const index = this.slots.findIndex((slot) => slot.id === id);
    for (const part of [this.caps[index], this.legends[index]]) {
      if (value === null) delete part?.dataset[state];
      else if (part) part.dataset[state] = value;
    }
  }

  sew(stitches: readonly Stitch[], animate: boolean) {
    let kept = 0;
    while (kept < stitches.length && kept < this.stitches.length && matches(stitches[kept], this.stitches[kept]?.stitch)) kept += 1;
    for (const { path } of this.stitches.splice(kept)) path.remove();
    for (const stitch of stitches.slice(kept)) {
      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("pathLength", "1");
      if (animate) path.classList.add("fresh");
      if (stitch.backspace) path.dataset.backspace = "true";
      this.thread.append(path);
      this.stitches.push({ stitch, path });
    }
    this.string();
  }

  private string() {
    const { from, to, along } = this.pose;
    const [a, b] = [this.finders[from], this.finders[to]];
    if (a === undefined || b === undefined) return;
    for (const { stitch, path } of this.stitches) {
      const ends = [stitch.from, stitch.to].map((place) => {
        const [start, end] = [a(place), b(place)];
        return start && end ? between(start, end, along) : null;
      });
      const [start, end] = ends;
      path.setAttribute("d", start && end ? curve(start, end, stitch.turn) : "");
    }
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
    this.string();
  }
}
