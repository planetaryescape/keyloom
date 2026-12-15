import { motion, useReducedMotion } from "motion/react";
import { useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import type { BoardDefinition, GeometryKey } from "../../boards/schema.ts";
import { capEdge, endOnEdge, maskFor, type Anchor } from "./cap-edge.ts";
import { seatCard, type Box, type Seat } from "./card-seat.ts";

export interface BoardLayout {
  shift: number;
  part: Seat["part"];
  scale: number;
}

interface Props {
  light: "pending" | "ok" | undefined;
  keys: readonly GeometryKey[];
  display: BoardDefinition["display"];
  /** The stage the card floats in, with the board's row and keys inside it. */
  stage: RefObject<HTMLElement | null>;
  /** The key the card belongs to. */
  position: number;
  exchange: number | undefined;
  /** Changes when the key or its layer does, so the card is seated again. */
  placeKey: string;
  /** How the board is moved now, and how to move it. */
  layout: BoardLayout;
  onLayout: (layout: BoardLayout) => void;
  children: ReactNode;
}

const px = (value: string): number => {
  const n = Number.parseFloat(value);
  return Number.isFinite(n) ? n : 0;
};

function threadTo(card: { x: number; y: number; width: number }, key: Anchor, height = key.y) {
  const x1 = key.x < card.x ? card.x : card.x + card.width;
  const y1 = Math.max(card.y + 28, Math.min(height, card.y + 120));
  const edge = endOnEdge(key, { x: x1, y: y1 });
  return { x1, y1, x2: edge.x, y2: edge.y };
}

interface BoardMotion {
  /** The board's rendered centre, its slide and its scale, read from computed style. */
  cx: number;
  cy: number;
  tx: number;
  scale: number;
  /** Key units to px for the case's own translate, unscaled. */
  caseUnit: number;
}

// Each element's box where it would be with the board unmoved: its rendered box with the board's slide, scale and its half's parting
// taken off, all read from computed style so an animation in flight doesn't feed back into the decision.
function unmoved(element: Element, origin: DOMRect, m: BoardMotion): Box {
  const rect = element.getBoundingClientRect();
  const translate = getComputedStyle(element).translate;
  const own = translate === "none" || translate === "" ? 0 : px(translate.split(" ")[0] ?? "0") * (element instanceof SVGElement ? m.caseUnit : 1);
  const x = m.cx - m.tx + (rect.left - m.cx - own) / m.scale;
  const y = m.cy + (rect.top - m.cy) / m.scale;
  return { x: x - origin.left, y: y - origin.top, w: rect.width / m.scale, h: rect.height / m.scale };
}

// The key card floats in the stage and never covers the board (BK, P2: the halves part only when needed). A spotlight dims the board
// around the key, a thread runs from the card to the key, and the card springs in as the halves part.
export function FloatingCard({ light, stage, keys, display, position, exchange, placeKey, layout, onLayout, children }: Props) {
  const threadMask = useId();
  const card = useRef<HTMLDivElement>(null);
  // The content at its own height (capped by the stage); the card springs to it, so a picker opening grows the card instead of
  // jumping it in one frame (BK, 2026-10-16: "it sorta flickers or flashes").
  const content = useRef<HTMLDivElement>(null);
  const surface = useRef<HTMLDivElement>(null);
  const shown = useRef(false);
  const [seat, setSeat] = useState<{ x: number; y: number; width: number; maxH: number; from: number; cutouts: string; key: Anchor; visible: Map<number, Anchor> } | null>(null);
  const reduce = useReducedMotion() === true;
  const latest = useRef(layout);
  useLayoutEffect(() => { latest.current = layout; }, [layout]);

  // The seat last chosen, so the card growing (a picker opening) keeps it instead of choosing again: a new choice moved the card and
  // the board out from under the pointer (BK, 2026-10-16).
  const chosen = useRef<{ x: number; y: number; areaH: number } | null>(null);

  useLayoutEffect(() => {
    chosen.current = null;
    // Only the card changed size: stay put, and rise just enough to keep its foot inside the stage. Its body scrolls past maxH.
    const settle = () => {
      const element = content.current;
      const seated = chosen.current;
      if (!element || !seated) return;
      const margin = 16;
      const y = Math.max(margin, Math.min(seated.y, seated.areaH - element.offsetHeight - margin));
      if (Math.abs(y - seated.y) < 1) return;
      chosen.current = { ...seated, y };
      setSeat((previous) => (previous === null ? previous : { ...previous, y }));
    };
    const place = () => {
      const root = stage.current;
      const element = card.current;
      const well = root?.querySelector<HTMLElement>(".keyboard-well");
      const board = root?.querySelector<HTMLElement>(".keyboard");
      const keyEl = root?.querySelector<HTMLElement>(`.keyboard button.cap[data-key-index="${position}"]`);
      const svg = root?.querySelector<SVGSVGElement>(".keyboard-case");
      if (!root || !element || !well || !board || !keyEl) return;
      const origin = root.getBoundingClientRect();
      const matrix = getComputedStyle(board).transform;
      const dm = matrix === "none" ? null : new DOMMatrixReadOnly(matrix);
      const br = board.getBoundingClientRect();
      const fitUnit = Number(board.dataset.fitUnit);
      const unit = Number(board.dataset.unit);
      const scaleNow = (dm?.a ?? 1) * unit / fitUnit;
      const motion: BoardMotion = {
        cx: br.left + br.width / 2,
        cy: br.top + br.height / 2,
        tx: dm === null ? 0 : dm.e,
        scale: scaleNow,
        caseUnit: svg === null || svg === undefined || svg.viewBox.baseVal.width === 0 ? unit : svg.getBoundingClientRect().width / (dm?.a ?? 1) / svg.viewBox.baseVal.width,
      };
      const boardBox = { x: motion.cx - motion.tx - br.width / scaleNow / 2 - origin.left, y: motion.cy - br.height / scaleNow / 2 - origin.top, w: br.width / scaleNow, h: br.height / scaleNow };
      const parts = [...board.querySelectorAll(".keyboard-case [data-hand], button.cap[data-hand]"), ...board.querySelectorAll(".keyboard-case path:not([data-hand]):not([data-hand] path), button.cap:not([data-hand])")];
      const left: Box[] = [];
      const right: Box[] = [];
      const caps = new Map<number, { box: Box; hand: string | null }>();
      for (const part of parts) {
        const box = unmoved(part, origin, motion);
        const hand = part.getAttribute("data-hand");
        (hand === "right" ? right : left).push(box);
        if (part instanceof HTMLButtonElement) caps.set(Number(part.dataset.keyIndex), { box, hand });
      }
      const key = caps.get(position)?.box;
      if (!key) return;
      const w = well.getBoundingClientRect();
      // The card may use the stage's whole height, from under the top bar to the strip: the gap between parted halves is free above
      // and below the board (P2 review). It keeps clear of the layer's title.
      const floor = root.querySelector<HTMLElement>(".stage-floor")?.getBoundingClientRect();
      const bottom = floor?.top ?? w.bottom;
      const area = { x: 0, y: 0, w: origin.width, h: bottom - origin.top };
      const title = root.querySelector<HTMLElement>(".caption")?.getBoundingClientRect();
      const avoid = title === undefined ? [] : [{ x: title.left - origin.left, y: title.top - origin.top, w: title.width, h: title.height }];
      const hand = keyEl.dataset.hand;
      const keyHand = hand === "left" || hand === "right" ? hand : null;
      // The card's natural height, before any cap, so a short window caps it and its body scrolls.
      const natural = content.current?.scrollHeight ?? element.scrollHeight;
      const seated = seatCard({ area, key, keyHand, left, right, board: boardBox, fitUnit, avoid, card: { w: element.offsetWidth, h: natural } });
      // Where the key ends up: scaled about the board's centre, slid, and parted with its half.
      const bcx = boardBox.x + boardBox.w / 2;
      const bcy = boardBox.y + boardBox.h / 2;
      const visible = new Map<number, Anchor>();
      const selected = getComputedStyle(keyEl);
      const lift = px(selected.getPropertyValue("--cap-lift"));
      const zoom = px(selected.getPropertyValue("--cap-zoom")) || 1;
      let anchor: Anchor | undefined;
      let cutouts = "";
      for (const [index, { box, hand }] of caps) {
        const geometry = keys[index];
        if (!geometry) continue;
        const part = seated.part?.hand === hand ? seated.part.px : 0;
        const x = bcx + (box.x - bcx) * seated.scale + seated.shift + part;
        const y = bcy + (box.y - bcy) * seated.scale;
        const width = box.w * seated.scale;
        const height = box.h * seated.scale;
        const center = { x: x + width / 2, y: y + height / 2 };
        const at = capEdge(center, geometry, display, index, fitUnit * seated.scale, index === position ? lift : 0, index === position ? zoom : 1);
        cutouts += index === position || geometry.r !== 0 || display?.keyShapes?.[String(index)]
          ? maskFor(at)
          : `M${x},${y}h${width}v${height}h${-width}Z`;
        if (index === position) anchor = at;
        if (x >= 0 && x + width <= area.w && y >= 0 && y + height <= area.h) visible.set(index, at);
      }
      if (!anchor) return;
      setSeat({ cutouts, x: seated.x, y: seated.y, width: element.offsetWidth, maxH: area.h - 32, from: seated.x > anchor.x ? -14 : 14, key: anchor, visible });
      chosen.current = { x: seated.x, y: seated.y, areaH: area.h };
      const now = latest.current;
      const samePart = (now.part?.hand ?? null) === (seated.part?.hand ?? null) && Math.abs((now.part?.px ?? 0) - (seated.part?.px ?? 0)) < 1;
      if (!samePart || Math.abs(now.shift - seated.shift) > 1 || Math.abs(now.scale - seated.scale) > 0.005) onLayout({ shift: seated.shift, part: seated.part, scale: seated.scale });
    };
    place();
    let height = content.current?.offsetHeight ?? 0;
    let stretch: Animation | undefined;
    let reveal: Animation | undefined;
    const observer = new ResizeObserver((entries) => {
      const paper = surface.current;
      const body = content.current;
      if (paper && body && paper.animate && shown.current && !reduce && height > 0 && body.offsetHeight > 0 && height !== body.offsetHeight) {
        const transform = getComputedStyle(paper).transform;
        const start = transform === "none" ? height : height * new DOMMatrixReadOnly(transform).m22;
        const end = body.offsetHeight;
        stretch?.cancel();
        reveal?.cancel();
        const timing = { duration: 232, easing: getComputedStyle(paper).getPropertyValue("--ease-out").trim() };
        stretch = paper.animate([{ transform: `scaleY(${start / end})` }, { transform: "scaleY(1)" }], timing);
        if (end > start) {
          const radius = getComputedStyle(paper).borderRadius;
          reveal = body.animate([
            { clipPath: `inset(0 0 ${end - start}px round ${radius})` },
            { clipPath: `inset(0 0 0 round ${radius})` },
          ], timing);
        }
      }
      height = body?.offsetHeight ?? 0;
      // The stage resizing (a window change) seats the card afresh; the card alone resizing only settles it.
      if (chosen.current === null || entries.some((entry) => entry.target !== content.current)) place();
      else settle();
    });
    if (stage.current !== null) observer.observe(stage.current);
    const board = stage.current?.querySelector(".keyboard");
    if (board) observer.observe(board);
    if (content.current !== null) observer.observe(content.current);
    return () => {
      observer.disconnect();
      stretch?.cancel();
      reveal?.cancel();
    };
    // Seated again when the key or its layer changes, and once more after the board is redrawn at a new scale, on its real geometry.
    // The observer covers size changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [placeKey, reduce, keys, display]);

  const thread = seat && threadTo(seat, seat.key);
  const partner = exchange === undefined ? undefined : seat?.visible.get(exchange);
  const second = seat && thread && partner && threadTo(seat, partner, thread.y1 > seat.y + 74 ? thread.y1 - 46 : thread.y1 + 46);
  const spot: CSSProperties & Record<`--${string}`, string> = seat ? { "--sx": `${seat.key.x}px`, "--sy": `${seat.key.y}px` } : { opacity: 0 };
  if (partner) spot.maskImage = `radial-gradient(circle at ${partner.x}px ${partner.y}px, transparent 32px, black 160px)`;

  return (
    <>
      <div className="card-spotlight" aria-hidden="true" style={spot} />
      {thread === null ? null : (
        <svg className="card-thread" aria-hidden="true">
          <defs>
            <mask id={threadMask} maskUnits="userSpaceOnUse" x="0" y="0" width="100%" height="100%">
              <rect width="100%" height="100%" fill="white" />
              <path d={seat?.cutouts} fill="black" />
            </mask>
          </defs>
          <motion.line
            mask={`url(#${threadMask})`}
            x1={thread.x1}
            y1={thread.y1}
            x2={thread.x2}
            y2={thread.y2}
            initial={reduce ? false : { pathLength: 0, opacity: 0 }}
            animate={{ pathLength: 1, opacity: 1 }}
            transition={reduce ? { duration: 0 } : { duration: 0.3, delay: 0.12 }}
          />
          {reduce || light === undefined ? null : <line key={light} className="thread-pulse" {...thread} mask={`url(#${threadMask})`} pathLength={1} opacity={0} />}
          <circle cx={thread.x2} cy={thread.y2} r={3} />
          {second && <g key={exchange}>
            <line className="exchange-thread" {...second} mask={`url(#${threadMask})`} pathLength={1} />
            <circle cx={second.x2} cy={second.y2} r={3} />
          </g>}
        </svg>
      )}
      <motion.div
        ref={card}
        className="floating-card"
        data-landing={seat?.y}
        style={{ left: seat?.x ?? 0, top: 0, maxHeight: seat?.maxH, pointerEvents: seat === null ? "none" : "auto" }}
        initial={reduce ? false : { opacity: 0, scale: 0.97, x: seat?.from ?? 0 }}
        animate={{ opacity: seat === null ? 0 : 1, scale: 1, x: 0, y: seat?.y ?? 0 }}
        transition={
          reduce
            ? { duration: 0 }
            : {
                type: "spring",
                stiffness: 520,
                damping: 34,
                mass: 0.8,
                // The first seat is taken at once; after that the card glides to a new height and top.
                y: shown.current ? { type: "spring", stiffness: 420, damping: 38 } : { duration: 0 },
              }
        }
        onAnimationComplete={() => {
          if (seat !== null) shown.current = true;
        }}
      >
        <div ref={surface} className="floating-card-surface" aria-hidden="true" />
        <div ref={content} className="floating-card-content" style={{ maxHeight: seat?.maxH }}>
          {children}
        </div>
      </motion.div>
    </>
  );
}
