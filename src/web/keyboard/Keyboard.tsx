import { useEffect, useId, useImperativeHandle, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type Ref } from "react";
import type { BoardDefinition, GeometryKey, KeycapColour } from "../../boards/schema.ts";
import type { Legend } from "../../layout/legend.ts";
import type { KeyDescription } from "../../layout/describe.ts";
import { Cap } from "./Cap.tsx";
import { ComboLines, type ComboLine } from "./ComboLines.tsx";
import { MoveArrows } from "./MoveArrows.tsx";
import { TouchChooser } from "./TouchChooser.tsx";
import { touchGroups } from "./touch-groups.ts";
import { LEGEND_FLOOR_PX, tapsFit } from "./fit.ts";
import { useKeyDrag } from "./useKeyDrag.ts";
import { COARSE, PHONE, useMediaQuery } from "../shell/useMediaQuery.ts";
import { GAP, canvasAround } from "./canvas.ts";
import { caseParts } from "./case-shape.ts";
import { frontMode, WIDEST_WITH_SYMBOL, WIDEST_WORD } from "./front-words.ts";
import { measureText } from "./measure.ts";
import { keyCenter, keyRect, type Bounds, type KeyRect } from "./geometry.ts";
import { neighbour, type Direction } from "./navigate.ts";
import { minUnit, useFitUnit } from "./useFitUnit.ts";
import { colourwayAttributes, type Tones } from "./colourway.ts";
import { useRoom } from "../shell/theme.ts";
import "./keyboard.css";
import "./colourway.css";
import { materialStyle } from "./materials.ts";

export { GAP };
export { MARGIN } from "./canvas.ts";
const ARROWS: Record<string, Direction> = {
  ArrowLeft: "left",
  ArrowRight: "right",
  ArrowUp: "up",
  ArrowDown: "down",
};

export interface KeyboardHandle {
  focusKey: (index: number) => void;
  /** Scrolls a key into view in the stage, leaving room for the bottom sheet (18#phones). */
  scrollKeyIntoView: (index: number) => void;
}

interface KeyboardProps {
  /** Already has display rotation applied, so keys[i] is the i-th binding's key. */
  keys: readonly GeometryKey[];
  hands: { left: readonly number[]; right: readonly number[] };
  /** Physical keycap colours by key position, where a cap is not the usual colour (the Moonlander's red thumb keys). */
  keycaps?: Readonly<Record<string, KeycapColour>> | undefined;
  /** One description per key, for the current layer. */
  descriptions: readonly (KeyDescription | null)[];
  /** Finger names by key position, for accessible names. */
  fingers: Readonly<Record<string, string>>;
  layerName: string;
  selected: number | null;
  /** Keys that are chord partners of the inspected key. */
  partners: ReadonlySet<number>;
  /** Keys that belong to a combo active on this layer. */
  comboKeys: ReadonlySet<number>;
  onSelect: (index: number | null) => void;
  onHover: (index: number | null) => void;
  /** A click or Enter on a key. Whether it opens the key's panel or adds it to the chat is the caller's rule (D-099). */
  onPress: (index: number, via: "pointer" | "keyboard", extend?: boolean) => void;
  /** The key whose panel is open, drawn with an outline; `selected` still decides the one tab stop. */
  current?: number | null;
  /**
   * Replaces a key's legend, for the Advanced view's firmware names. `short` is the tap every key shows instead when any override's tap
   * would be cut at the drawn size, such as a new board's finger letters on a phone.
   */
  legendOverrides?: readonly ({ tap: string; hold?: string; short?: string } | undefined)[] | undefined;
  /** Key position -> the hex its LED shows on this layer (D-192). */
  ledColors?: ReadonlyMap<number, string> | undefined;
  /** The key whose draft is not applied yet, drawn with a pending mark. */
  pendingIndex?: number | null;
  /** The keys just changed by an apply, which press down once together (a proposal can change several). */
  appliedKeys?: ReadonlySet<number>;
  /** Keys changed since the keyboard last had the layout: an amber dot until it does (D-263, P3 review). */
  unsynced?: ReadonlySet<number>;
  /** Counts applies, so applying the same key twice presses it twice (D-268). */
  pressSeq?: number;
  /** Keys in the chat's "Asking about" chips. */
  chatSelected?: ReadonlySet<number>;
  /** Keys a hovered proposal changes, and where a displaced function lands. */
  marks?: ReadonlyMap<number, "changed" | "home" | "draft">;
  /** Keys where keyloom remembers a reason: an earlier decision a previewed change would override, or one being pointed at. */
  remembered?: ReadonlySet<number>;
  /** Arrows from a displaced function's old key to its new home, for the hovered proposal. */
  arrows?: ReadonlyArray<{ from: number; to: number }>;
  handle?: Ref<KeyboardHandle>;
  /** On a phone a split board shows one hand at a time; null or absent shows the whole board. */
  half?: "left" | "right" | null;
  /** A horizontal swipe on the board, for the phone's half switcher. */
  onSwipe?: (direction: "left" | "right") => void;
  /** The smallest key size the board fits down to before it scrolls; the pointer's own minimum when absent (useFitUnit). */
  fitMin?: number;
  onStage?: (stage: { width: number; height: number }) => void;
  /** Lines between the keys of combos, with their outputs (16#combos-are-made-from-a-selection). */
  comboLines?: readonly ComboLine[];
  /** The combo being pointed at, and the keys that makes light up. */
  comboHovered?: string | null;
  comboLit?: ReadonlySet<number>;
  /** Keys the library is pointing at (a macro's or a tap dance's users), drawn with an outline. */
  highlighted?: ReadonlySet<number>;
  onComboHover?: (id: string | null) => void;
  onComboOpen?: (id: string) => void;
  /** Combos switched on: each output in its chip, not just a dot (D-311). */
  comboLabels?: boolean;
  /** Whether a key can be dragged onto another, and what dropping does (swap, or copy with Option). */
  dragEnabled?: boolean;
  onDropKey?: (from: number, to: number, copy: boolean) => void;
  /** The board's display hints: rotation modules and the case's surface. */
  display?: BoardDefinition["display"];
  /** Which layer is on screen; a change of it ripples the legends and the light (D-265). */
  layerKey?: string;
  /** The layer's light as a CSS colour, or null when it is unlit: the underglow (D-263). */
  light?: string | null;
  /** Key position -> the light of the layer that key reaches; null for a layer with none. */
  reach?: ReadonlyMap<number, string | null>;
  /** The key the light change starts from: the key that holds the layer. */
  rippleFrom?: number | null;
  /** A key the person just pressed on the real keyboard, lit for a moment so it can be found. */
  found?: number | null;
  /** The typing lab (D-314): keys pressed just now, keys a finding is about (rose), and a heat 0..1 per key from below. */
  lab?: { lit?: ReadonlySet<number>; findings?: ReadonlySet<number>; heat?: ReadonlyMap<number, number> } | undefined;
  /** The board review (D-340): keys a problem is about (rose) and keys a hint is about (a faint dot). */
  review?: { problems: ReadonlySet<number>; hints: ReadonlySet<number> } | undefined;
  /** Compare with now (D-315): what each marked key printed in the version being compared, drawn as a small "then" tag. */
  then?: ReadonlyMap<number, string> | undefined;
  /** Inspect: kinds tinted, inherited legends and combo dots shown (D-264). */
  inspect?: boolean;
  /** How far the board slides sideways to make room for the key card, in px (P2). */
  shiftPx?: number;
  /** The halves part for the key card: which hand slides, and by how far in px (BK: "halves part only when needed"). */
  part?: { hand: "left" | "right"; px: number } | null;
  /** A proposal is on the board: keys it doesn't touch step back, so the change is what's seen (comp d). */
  previewing?: boolean;
  /** The case and cap tones BK pinned the board to (D-395, D-319); a null part, or none, follows the theme. */
  colourway?: Tones | null;
  /** The board's scale about its centre, below 1 while a parted board would otherwise run off the stage. */
  scale?: number;
}

function ariaLabel(index: number, description: KeyDescription, finger: string | undefined, pending: boolean, mark: "changed" | "home" | "draft" | undefined, remembered = false, unsynced = false): string {
  // The headline carries the meaning in words; the printed legend can be a symbol a screen
  // reader says badly.
  const parts = [`Key ${index + 1}`, description.headline];
  if (finger !== undefined) parts.push(`${finger.replace("-", " ")} finger`);
  const combos = description.combos.filter((combo) => combo.activeHere).map((combo) => combo.name);
  if (combos.length > 0) parts.push(`In ${combos.join(", ")}`);
  if (pending) parts.push("Draft change, not applied yet");
  if (mark === "changed") parts.push("Proposed change, not applied yet");
  if (mark === "home") parts.push("Where a moved function would go");
  if (mark === "draft") parts.push("Draft kept, not applied yet");
  if (unsynced && !pending && mark === undefined) parts.push("Saved to the layout. Sync not confirmed yet");
  if (remembered) parts.push("keyloom remembers why this key is set up this way");
  return parts.join(". ");
}

export function Keyboard({
  keys,
  keycaps,
  hands,
  descriptions,
  fingers,
  layerName,
  selected,
  partners,
  comboKeys,
  onSelect,
  onHover,
  onPress,
  current = null,
  legendOverrides,
  ledColors,
  pendingIndex = null,
  appliedKeys,
  unsynced,
  pressSeq = 0,
  chatSelected,
  marks,
  remembered,
  arrows = [],
  handle,
  half = null,
  onSwipe,
  fitMin,
  onStage,
  comboLines = [],
  comboHovered = null,
  comboLit,
  highlighted,
  onComboHover,
  onComboOpen,
  comboLabels = false,
  dragEnabled = false,
  onDropKey,
  display,
  layerKey,
  light = null,
  reach,
  rippleFrom = null,
  found = null,
  inspect = false,
  lab,
  review,
  then,
  shiftPx = 0,
  part = null,
  scale = 1,
  previewing = false,
  colourway = null,
}: KeyboardProps) {
  const room = useRoom();
  const handOf = useMemo(() => {
    const map = new Map<number, "left" | "right">();
    for (const p of hands.left) map.set(p, "left");
    for (const p of hands.right) map.set(p, "right");
    return map;
  }, [hands]);
  // A phone draws the board small, so its legend floor is 10 px; everywhere else 11 (18#legends-stay-readable).
  const floorPx = useMediaQuery(PHONE) ? PHONE_FLOOR_PX : LEGEND_FLOOR_PX;
  const { drag, onPointerDown: dragStart, wasDrag } = useKeyDrag({ enabled: dragEnabled, onDrop: (from, to, copy) => onDropKey?.(from, to, copy) });
  // One hand's keys, when only one is shown. The canvas, the trays, the caps and the arrow keys all follow it.
  const visible = useMemo(() => (half === null ? null : new Set(hands[half])), [half, hands]);
  const shownKeys = useMemo(() => (visible === null ? keys : keys.filter((_, index) => visible.has(index))), [keys, visible]);
  const parts = useMemo(() => caseParts(keys, hands, display, half), [keys, hands, display, half]);
  const canvas = canvasAround(shownKeys, parts);
  const { ref, unit: fitUnit, overflowing, available } = useFitUnit({ width: canvas.width, height: canvas.height }, fitMin);
  useEffect(() => {
    onStage?.(available);
  }, [available, onStage]);
  // A parted board that is too wide for the stage is drawn at a smaller unit, never with a CSS scale: every legend is then fitted at
  // the size it is drawn, so the 11 px floor still holds (P2 review).
  // Never below a fingertip's 44 px for a parting (or below the unit the window already gave): smaller keys take the 10 px floor, and
  // the card shouldn't be what shrinks the legends.
  const unit = scale === 1 ? fitUnit : Math.max(Math.min(fitUnit, Math.max(44, minUnit())), Math.floor(fitUnit * scale));
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const shapes = display?.keyShapes;
  const caseId = useId().replace(/:/g, "");
  const generatedBody = (display?.case?.length ?? 0) === 0 && parts.some((part) => part.kind === "body");
  const physicalMaterials = display?.materials !== undefined;
  const { delays, outgoing, origin: rippleOrigin } = useRipple(keys, canvas, layerKey, descriptions, legendOverrides, rippleFrom);
  // Only a board whose case is in two pieces can part; a laptop's keys belong to hands but sit on one deck.
  const parts2 = parts.some((part) => part.hand !== null);
  // Measured once the web font is in, since the fallback font is a different width.
  const [fontsReady, setFontsReady] = useState(false);
  useEffect(() => {
    let live = true;
    void document.fonts?.ready.then(() => live && setFontsReady(true));
    return () => {
      live = false;
    };
  }, []);
  // A key under a fingertip's 44 px (a short window with a mouse) allows the phone's 10 px legend floor, so words aren't cut.
  const legendFloor = unit < 44 ? PHONE_FLOOR_PX : floorPx;
  const symbols = useMemo(() => {
    const font = `560 condensed ${Math.max(legendFloor, unit * 0.15)}px "Instrument Sans"`;
    const both = fontsReady ? measureText(WIDEST_WITH_SYMBOL, font) : null;
    const word = fontsReady ? measureText(WIDEST_WORD, font) : null;
    return frontMode(unit, both === null || word === null ? null : { both, word }, GAP, legendFloor);
  }, [unit, legendFloor, fontsReady]);
  // A legend is never cut by its cap (18#legends-stay-readable): when one override's tap doesn't fit, every key takes its short form.
  const shortTaps = keys.flatMap((key, index) => {
    const override = legendOverrides?.[index];
    if (override?.short === undefined || (visible !== null && !visible.has(index))) return [];
    return [{ text: override.tap, width: tapWidth(key, canvas) }];
  });
  const short = shortTaps.length > 0 && !tapsFit(shortTaps, { unit, floor: legendFloor });
  // Shift-, Cmd- or Ctrl-click adds a key to the selection. The focus that the press causes must not move the open panel to that key first.
  const extendNext = useRef(false);
  // On a touch screen, keys under 24 px that touch share one target that opens a chooser (D-687); a mouse and the keyboard reach each key.
  const coarse = useMediaQuery(COARSE);
  const groups = coarse ? touchGroups(keys, canvas, unit, display, visible) : [];
  const choose = (index: number) => {
    extendNext.current = false;
    buttons.current[index]?.focus({ preventScroll: true });
    onSelect(index);
    onPress(index, "pointer");
  };
  // A phone shows one hand, so a combo is drawn only when all its keys are on it.
  const visibleLines = visible === null ? comboLines : comboLines.filter((line) => line.positions.every((position) => visible.has(position)));
  useImperativeHandle(
    handle,
    () => ({
      focusKey: (index) => buttons.current[index]?.focus(),
      scrollKeyIntoView: (index) => buttons.current[index]?.scrollIntoView({ block: "nearest", inline: "nearest" }),
    }),
    [],
  );

  // One tab stop for the whole board; arrow keys move within it. A key on the hand that isn't showing can't be the stop.
  const tabStop = selected !== null && (visible === null || visible.has(selected)) ? selected : (visible === null ? 0 : (hands[half ?? "left"][0] ?? 0));

  // A swipe is a mostly sideways drag of a finger. Mouse drags are left to text selection and the caps' clicks.
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const swipeStart = (event: PointerEvent) => {
    swipe.current = event.pointerType === "touch" ? { x: event.clientX, y: event.clientY } : null;
  };
  const swipeEnd = (event: PointerEvent) => {
    const from = swipe.current;
    swipe.current = null;
    if (from === null || onSwipe === undefined) return;
    const dx = event.clientX - from.x;
    const dy = event.clientY - from.y;
    if (Math.abs(dx) >= SWIPE_PX && Math.abs(dx) > 2 * Math.abs(dy)) onSwipe(dx < 0 ? "left" : "right");
  };

  function onKeyDown(event: KeyboardEvent<HTMLElement>, index: number) {
    if (event.key === "Enter") {
      // Stops the button's own click, so Enter presses the key once.
      event.preventDefault();
      onPress(index, "keyboard");
      return;
    }
    const direction = ARROWS[event.key];
    if (direction === undefined) return;
    event.preventDefault();
    const next = neighbour(keys, index, direction, visible);
    if (next !== null) buttons.current[next]?.focus();
  }

  return (
    <div ref={ref} className="keyboard-well" data-overflowing={overflowing} data-half={half ?? undefined} onPointerDown={swipeStart} onPointerUp={swipeEnd} onPointerCancel={() => { swipe.current = null; }}>
      {/* The light is the row's background, not part of the board: a glow larger than the board would make the row scroll. */}
      <Underglow light={light} />
      <div
        className="keyboard"
        data-inspect={inspect}
        data-previewing={previewing}
        data-surface={display?.surface ?? "slab"}
        data-materials={physicalMaterials || undefined}
        {...colourwayAttributes(colourway, room)}
        role="group"
        aria-label={`Keyboard, ${layerName}. Arrow keys move between keys.`}
        data-part={part === null || part.px === 0 ? undefined : part.hand}
        style={{ ...materialStyle(display?.materials), width: canvas.width * unit, height: canvas.height * unit, transform: shiftPx === 0 ? undefined : `translateX(${shiftPx}px)`, "--part": `${part?.px ?? 0}px`, "--part-units": `${(part?.px ?? 0) / unit}` } as CSSProperties}
      >
        <span className="keyboard-contact" aria-hidden="true" />
        <svg className="keyboard-case" aria-hidden="true" viewBox={`${canvas.minX} ${canvas.minY} ${canvas.width} ${canvas.height}`} data-surface={display?.surface ?? "slab"}>
          {generatedBody || physicalMaterials ? <defs><linearGradient id={`${caseId}-body`} x1="0" y1="0" x2={physicalMaterials ? "0.65" : "0.2"} y2="1"><stop offset="0" className="case-top-hi" /><stop offset="1" className="case-top-lo" /></linearGradient><pattern id={`${caseId}-grain`} width={0.035} height={0.035} patternUnits="userSpaceOnUse"><path d="M0,0.0175 H0.035" stroke="#603600" strokeOpacity="0.08" strokeWidth={0.007} /></pattern></defs> : null}
          {/* Shared materials (D-674): every board's case is lit from above with a bright top edge, a display cover is glass, and a leg or
              knob is turned metal. Bounding-box gradients, so one set lights any part of any board. */}
          <defs>
            <linearGradient id={`${caseId}-lit`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" className="mat-lit-hi" /><stop offset="1" className="mat-lit-lo" /></linearGradient>
            {parts.some((part) => part.kind === "inset") ? (
              <linearGradient id={`${caseId}-inset`} x2="0.65" y2="1">
                <stop className="mat-inset-hi" />
                <stop offset="1" className="mat-inset-lo" />
              </linearGradient>
            ) : null}
            <linearGradient id={`${caseId}-alu`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" className="mat-alu-hi" /><stop offset="1" className="mat-alu-lo" /></linearGradient>
            <linearGradient id={`${caseId}-rim`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" className="mat-rim-hi" /><stop offset="0.45" className="mat-rim-lo" /></linearGradient>
            <linearGradient id={`${caseId}-screen`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" className="mat-screen-hi" /><stop offset="1" className="mat-screen-lo" /></linearGradient>
            <linearGradient id={`${caseId}-glass`} x1="0" y1="0" x2="1" y2="0.6">
              <stop offset="0.28" stopColor="white" stopOpacity="0" />
              <stop offset="0.4" stopColor="white" stopOpacity="0.13" />
              <stop offset="0.5" stopColor="white" stopOpacity="0.04" />
              <stop offset="0.56" stopColor="white" stopOpacity="0" />
            </linearGradient>
            <linearGradient id={`${caseId}-bolt-left`} href={`#${caseId}-knob`} x1="0.3" y1="0.24" x2="0.7" y2="0.76" />
            <linearGradient id={`${caseId}-bolt-right`} href={`#${caseId}-knob`} x1="0.7" y1="0.24" x2="0.3" y2="0.76" />
            <linearGradient id={`${caseId}-leg`}>
              <stop className="mat-metal-edge" />
              <stop offset="0.19" className="mat-metal-hi" />
              <stop offset="0.43" className="mat-metal-mid" />
              <stop offset="0.76" className="mat-metal-lo" />
              <stop offset="0.86" className="mat-metal-mid" />
              <stop offset="1" className="mat-metal-edge" />
            </linearGradient>
            <linearGradient id={`${caseId}-hinge`} x2="0" y2="1">
              <stop className="mat-metal-hi" />
              <stop offset="0.26" className="mat-metal-mid" />
              <stop offset="0.71" className="mat-metal-lo" />
              <stop offset="1" className="mat-metal-mid" />
            </linearGradient>
            <radialGradient id={`${caseId}-foot`} cx="25%" cy="16%" r="87%">
              <stop className="mat-rubber-hi" />
              <stop offset="0.74" className="mat-rubber-lo" />
              <stop offset="1" className="mat-rubber-edge" />
            </radialGradient>
            <linearGradient id={`${caseId}-knob`} x2="0" y2="1">
              <stop className="mat-knob-lo" />
              <stop offset="0.24" className="mat-knob-hi" />
              <stop offset="0.63" className="mat-knob-lo" />
              <stop offset="0.85" className="mat-knob-hi" />
              <stop offset="1" className="mat-knob-lo" />
            </linearGradient>
          </defs>
          {parts.some((part) => part.kind === "grille" || part.kind === "ball") ? (
            <defs>
              {/* A speaker grille's holes, as a pattern in key units: drawn one by one they would be a thousand paths. */}
              <pattern id={`${caseId}-grille`} width={0.09} height={0.09} patternUnits="userSpaceOnUse">
                <circle className="case-grille-hole" cx={0.045} cy={0.045} r={0.022} />
              </pattern>
              {/* A trackball's shading, in the ball's own box so one gradient lights any size of ball from the same side. */}
              <radialGradient id={`${caseId}-ball`} cx="0.36" cy={physicalMaterials ? "0.28" : "0.3"} r={physicalMaterials ? "0.73" : "0.75"} fx={physicalMaterials ? "0.3" : "0.32"} fy={physicalMaterials ? "0.24" : "0.26"}>
                <stop offset="0" className="case-ball-hi" />
                {physicalMaterials ? <stop offset="0.46" stopColor="var(--ball-lo)" /> : null}
                {physicalMaterials ? <stop offset="0.8" stopColor="#080b69" /> : null}
                <stop offset="1" className="case-ball-lo" />
              </radialGradient>
              <radialGradient id={`${caseId}-reflection`} cx="0.3" cy="0.22" r="0.7">
                <stop offset="0" stopColor="white" stopOpacity="0.88" />
                <stop offset="0.045" stopColor="white" stopOpacity="0.8" />
                <stop offset="0.1" stopColor="#b5e4ff" stopOpacity="0.25" />
                <stop offset="0.3" stopColor="#8ecbff" stopOpacity="0.13" />
                <stop offset="0.6" stopColor="white" stopOpacity="0" />
              </radialGradient>
            </defs>
          ) : null}
          {parts.map((part, i) =>
            (generatedBody && part.kind === "body") || (physicalMaterials && (part.kind === "body" || part.kind === "module")) ? (
              <g key={i} data-hand={part.hand ?? undefined}>
                <path className="case-edge" d={part.d} transform="translate(0 0.12)" />
                <path className="case-body" d={part.d} style={{ fill: `url(#${caseId}-body)` }} />
                {physicalMaterials ? <path d={part.d} fill={`url(#${caseId}-grain)`} /> : null}
              </g>
            ) : part.kind === "ball" ? (
              <g key={i} data-hand={part.hand ?? undefined}>
                <path className="case-ball-socket" d={part.d} />
                <path className="case-ball" d={part.d} style={{ fill: `url(#${caseId}-ball)` }} />
                {physicalMaterials ? <path d={part.d} fill={`url(#${caseId}-reflection)`} /> : null}
                <path className="case-ball-rim" d={part.d} />
              </g>
            ) : part.kind === "body" || part.kind === "module" || part.kind === "plate" || part.kind === "deck" ? (
              // A drawn case piece: its sidewall below, the top lit from above, and a bright edge where the light catches it (D-674).
              <g key={i} data-hand={part.hand ?? undefined}>
                <path className="case-side" d={part.d} transform={`translate(0 ${part.kind === "deck" ? 0.1 : 0.08})`} />
                <path className={`case-${part.kind}`} d={part.d} style={{ fill: `url(#${caseId}-${part.kind === "deck" ? "alu" : "lit"})` }} />
                <path className="case-rimlight" d={part.d} style={{ stroke: `url(#${caseId}-rim)` }} />
              </g>
            ) : part.kind === "screen" ? (
              <g key={i} data-hand={part.hand ?? undefined}>
                <path className="case-screen" d={part.d} style={{ fill: `url(#${caseId}-screen)` }} />
                <path className="case-glass" d={part.d} style={{ fill: `url(#${caseId}-glass)` }} />
              </g>
            ) : (
              <path key={i} className={`case-${part.kind}`} d={part.d} data-hand={part.hand ?? undefined} style={part.kind === "bolt" ? { fill: `url(#${caseId}-bolt-${part.hand ?? "left"})` } : ["grille", "leg", "hinge", "foot", "knob", "inset"].includes(part.kind) ? { fill: `url(#${caseId}-${part.kind})` } : undefined} />
            ),
          )}
          {(display?.statusLeds ?? []).map((led, i) => {
            // The LEDs change with the ripple, at the delay a key in their place would have.
            const delay = rippleOrigin === null ? 0 : Math.hypot(led.x - canvas.minX - rippleOrigin.x, led.y - canvas.minY - rippleOrigin.y) * RIPPLE_MS_PER_UNIT;
            const ledHand = parts2 ? statusLedHand(led.x, keys, hands) : null;
            return <circle key={`led-${i}`} data-hand={ledHand ?? undefined} className="case-led" data-lit={light !== null} cx={led.x} cy={led.y} r={0.055} style={{ "--led-colour": light ?? "transparent", "--ripple": `${Math.round(delay)}ms` } as CSSProperties} />;
          })}
        </svg>
        {keys.map((geometryKey, index) => {
          const description = descriptions[index];
          if (description === undefined || description === null) return null;
          if (visible !== null && !visible.has(index)) return null;
          const rect = keyRect(geometryKey, canvas);
          const gap = shapes?.[String(index)]?.profile === "flat" ? 0 : GAP;
          const style = keyStyle(rect, unit, gap);
          if (display?.surface === "choc") Object.assign(style, { "--column": geometryKey.x });
          return (
            <Cap
              key={index}
              ref={(element) => {
                buttons.current[index] = element;
              }}
              data-rotary={shapes?.[String(index)]?.kind === "rotary-encoder" || undefined}
              data-profile={shapes?.[String(index)]?.profile}
              printArea={shapes?.[String(index)]?.printArea}
              gap={gap}
              tone={description.kind}
              {...(keycaps?.[String(index)] === undefined ? {} : { keycap: keycaps[String(index)] as KeycapColour })}
              legend={overrideLegend(legendOverrides?.[index], short) ?? description.legend}
              breakable={legendOverrides?.[index] !== undefined}
              compactTap={description.legend.tap}
              {...(ledColors?.has(index) ? { led: ledColors.get(index) as string } : {})}
              {...(reach?.has(index) ? { reach: reach.get(index) ?? null } : {})}
              outgoing={outgoing?.[index] ?? null}
              frontMode={symbols}
              rippleMs={delays?.[index] ?? 0}
              {...(appliedKeys?.has(index) ? { pressed: pressSeq } : {})}
              pending={pendingIndex === index || marks?.get(index) === "changed" || unsynced?.has(index) === true}
              remembered={remembered?.has(index) ?? false}
              title={description.headline}
              unit={unit}
              floorPx={legendFloor}
              width={geometryKey.w}
              height={geometryKey.h}
              surface={display?.surface === "deck" ? "deck" : "sculpted"}
              {...(shapes?.[String(index)]?.outline === undefined ? {} : { shape: { outline: shapes[String(index)]?.outline ?? [], w: (rect.width - gap) * unit, h: (rect.height - gap) * unit } })}
              // The Moonlander's thumbs tilt a little and read fine; the Glove80's fan out to 60 degrees.
              {...(Math.abs(rect.rotate) > UPRIGHT_ABOVE_DEG ? { legendTurn: -rect.rotate, ...uprightBox(rect) } : {})}
              style={style}
              tabIndex={index === tabStop ? 0 : -1}
              aria-label={ariaLabel(index, description, fingers[String(index)], pendingIndex === index, marks?.get(index), remembered?.has(index), unsynced?.has(index))}
              // Pressed means "in the chat's Asking about chips"; `data-current` is the key whose panel is open.
              aria-pressed={chatSelected?.has(index) ?? false}
              data-current={current === index}
              data-partner={partners.has(index)}
              data-pending={pendingIndex === index || marks?.get(index) === "changed"}
              data-home={marks?.get(index) === "home"}
              data-draft={marks?.get(index) === "draft"}
              data-applied={appliedKeys?.has(index) ?? false}
              data-unsynced={unsynced?.has(index) ?? false}
              data-found={found === index}
              data-lab-lit={lab?.lit?.has(index) ?? false}
              data-lab-finding={lab?.findings?.has(index) ?? false}
              {...(lab?.heat?.has(index) ? { "data-lab-heat": "true", style: { ...style, "--heat": String(lab.heat.get(index)) } as CSSProperties } : {})}
              {...(then?.has(index) ? { "data-then": `then: ${then.get(index) || "nothing"}` } : {})}
              data-review={review?.problems.has(index) ? "problem" : review?.hints.has(index) ? "hint" : undefined}
              data-key-index={index}
              data-hand={parts2 ? handOf.get(index) : undefined}
              data-combo-hover={comboLit?.has(index) ?? false}
              data-highlight={highlighted?.has(index) ?? false}
              data-dragging={drag?.from === index}
              data-drop={drag !== null && drag.over === index}
              onPointerDown={(event) => {
                extendNext.current = event.shiftKey || event.metaKey || event.ctrlKey;
                dragStart(event, index);
              }}
              onFocus={() => {
                if (!extendNext.current) onSelect(index);
              }}
              onClick={(event) => {
                const extend = extendNext.current || event.shiftKey || event.metaKey || event.ctrlKey;
                extendNext.current = false;
                if (wasDrag()) return;
                // Safari doesn't focus a button on click, so the click selects as well as the focus.
                if (!extend) onSelect(index);
                onPress(index, "pointer", extend);
              }}
              onKeyDown={(event) => {
                extendNext.current = false;
                onKeyDown(event, index);
              }}
              onPointerEnter={(event) => {
                if (event.pointerType === "mouse") onHover(index);
              }}
              onPointerLeave={() => onHover(null)}
            />
          );
        })}
        <MoveArrows keys={keys} canvas={canvas} unit={unit} arrows={arrows} />
        {groups.length === 0 ? null : (
          <TouchChooser
            groups={groups}
            board={{ width: canvas.width * unit, height: canvas.height * unit }}
            describe={(index) => {
              const description = descriptions[index];
              if (description === undefined || description === null) return null;
              return { legend: overrideLegend(legendOverrides?.[index], short)?.tap ?? description.legend.tap, headline: description.headline };
            }}
            onChoose={choose}
          />
        )}
        <ComboLines keys={keys} canvas={canvas} unit={unit} lines={visibleLines} hovered={comboHovered} onHover={(id) => onComboHover?.(id)} onOpen={(id) => onComboOpen?.(id)} labels={comboLabels} />
      </div>
      {drag === null ? null : (
        <div className="key-ghost" role="status" style={{ left: drag.x, top: drag.y }}>
          {drag.over === null ? "Drop on a key" : `${drag.copy ? "Copy to" : "Swap with"} key ${drag.over + 1}`}
        </div>
      )}
    </div>
  );
}

// A status LED belongs to the hand whose keys it sits over, so it parts with that half.
function statusLedHand(x: number, keys: readonly GeometryKey[], hands: { left: readonly number[]; right: readonly number[] }): "left" | "right" | null {
  const xs = (positions: readonly number[]) => positions.flatMap((p) => (keys[p] === undefined ? [] : [(keys[p] as GeometryKey).x]));
  const leftMax = Math.max(...xs(hands.left), Number.NEGATIVE_INFINITY);
  const rightMin = Math.min(...xs(hands.right), Number.POSITIVE_INFINITY);
  if (!Number.isFinite(leftMax) || !Number.isFinite(rightMin)) return null;
  return x <= (leftMax + rightMin + 1) / 2 ? "left" : "right";
}

// A long cap turned steeply (the Moonlander's 1.5u thumbs at 51 degrees) would swing the corners of an upright print out of the cap, and
// the front word with them. Its print gets the widest upright box of PRINT_DEPTH units that fits inside the turned cap instead. A
// square cap keeps its own box: its corners stay close enough (the Glove80's thumbs).
const PRINT_DEPTH = 0.6;
/** A key's override as its cap prints it: the short form when the board uses short forms (see `short` in Keyboard). */
function overrideLegend(override: { tap: string; hold?: string; short?: string } | undefined, short: boolean): { tap: string; hold?: string } | undefined {
  if (override === undefined) return undefined;
  if (short && override.short !== undefined) return { tap: override.short };
  return override.hold === undefined ? { tap: override.tap } : { tap: override.tap, hold: override.hold };
}

/** The width in key units a key's tap is printed across: the cap's, or a steeply turned key's upright print box (Cap's `printBox`). */
export function tapWidth(key: GeometryKey, canvas: Bounds): number {
  const rect = keyRect(key, canvas);
  return Math.abs(rect.rotate) > UPRIGHT_ABOVE_DEG ? (uprightBox(rect).printBox?.w ?? key.w) : key.w;
}

/** The box a key's print is fitted in, in key units: its cap's body, or a steeply turned cap's upright box. */
export function printBoxOf(key: GeometryKey, canvas: Bounds): { w: number; h: number } {
  const rect = keyRect(key, canvas);
  const upright = Math.abs(rect.rotate) > UPRIGHT_ABOVE_DEG ? uprightBox(rect).printBox : undefined;
  return upright ?? { w: key.w, h: key.h - GAP };
}

function uprightBox(rect: KeyRect): { printBox?: { w: number; h: number } } {
  const w = rect.width - GAP;
  const h = rect.height - GAP;
  if (Math.abs(w - h) < 0.01) return {};
  const c = Math.abs(Math.cos((rect.rotate * Math.PI) / 180));
  const s = Math.abs(Math.sin((rect.rotate * Math.PI) / 180));
  const across = Math.min(w, h, (w - PRINT_DEPTH * s) / c, (h - PRINT_DEPTH * c) / s);
  return across > 0 ? { printBox: { w: across, h: PRINT_DEPTH } } : {};
}

// Real caps print their legends turned with the cap; the Moonlander's 30 degree thumbs read fine that way. Past this, the
// Glove80's fan, the legend is turned back upright.
const UPRIGHT_ABOVE_DEG = 32;
// The ripple's speed, in ms per key unit of distance from the key the layer change starts at (D-265).
const RIPPLE_MS_PER_UNIT = 18;
// How long the outgoing legend is kept, past the last key's delay, for it to fade.
const RIPPLE_TAIL_MS = 320;

type Print = Pick<Legend, "tap" | "hold" | "double" | "tapHold">;

// When the layer changes, each key's new legend and light arrive after a delay that grows with its distance from the key that holds
// the layer, and the old legend fades out at the same moment. Keys never move. With reduced motion every delay is zero.
function useRipple(
  keys: readonly GeometryKey[],
  canvas: Bounds,
  layerKey: string | undefined,
  descriptions: readonly (KeyDescription | null)[],
  overrides: KeyboardProps["legendOverrides"],
  from: number | null,
): { delays: readonly number[] | null; outgoing: readonly (Print | null)[] | null; origin: { x: number; y: number } | null } {
  const shownPrints = descriptions.map((description, index) => overrides?.[index] ?? description?.legend ?? null);
  // What the previous render drew, and for which layer; read before this render's values replace it.
  const last = useRef<{ key: string | undefined; prints: (Print | null)[] }>({ key: layerKey, prints: shownPrints });
  const timer = useRef<number | undefined>(undefined);
  const [ripple, setRipple] = useState<{ delays: number[]; outgoing: (Print | null)[]; origin: { x: number; y: number } } | null>(null);
  useEffect(() => {
    const before = last.current;
    last.current = { key: layerKey, prints: shownPrints };
    if (before.key === layerKey) return;
    if (typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const origin = from !== null && keys[from] !== undefined ? keyCenter(keys[from] as GeometryKey, canvas) : { x: canvas.width / 2, y: canvas.height };
    const delays = keys.map((key) => {
      const c = keyCenter(key, canvas);
      return Math.hypot(c.x - origin.x, c.y - origin.y) * RIPPLE_MS_PER_UNIT;
    });
    setRipple({ delays, outgoing: before.prints, origin });
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setRipple(null), Math.max(0, ...delays) + RIPPLE_TAIL_MS);
  });
  useEffect(() => () => window.clearTimeout(timer.current), []);
  // The legend a key keeps showing while its delay runs is the one it had; the same legend on both layers needs no fade.
  const outgoing = ripple === null ? null : ripple.outgoing.map((old, i) => (old !== null && !samePrint(old, shownPrints[i] ?? null) ? old : null));
  return { delays: ripple?.delays ?? null, outgoing, origin: ripple?.origin ?? null };
}

const samePrint = (a: Print, b: Print | null) => b !== null && a.tap === b.tap && a.hold === b.hold && a.double === b.double && a.tapHold === b.tapHold;

// The board's own light, cast on the backdrop below it. Two layers cross-fade so one colour gives way to the next.
function Underglow({ light }: { light: string | null }) {
  const [shown, setShown] = useState<{ a: string | null; b: string | null; front: "a" | "b" }>({ a: light, b: null, front: "a" });
  useEffect(() => {
    setShown((current) => {
      const lit = current.front === "a" ? current.a : current.b;
      if (lit === light) return current;
      return current.front === "a" ? { a: current.a, b: light, front: "b" } : { a: light, b: current.b, front: "a" };
    });
  }, [light]);
  return (
    <>
      <span className="keyboard-glow" aria-hidden="true" data-on={shown.front === "a" && shown.a !== null} style={{ "--glow-colour": shown.a ?? "transparent" } as CSSProperties} />
      <span className="keyboard-glow" aria-hidden="true" data-on={shown.front === "b" && shown.b !== null} style={{ "--glow-colour": shown.b ?? "transparent" } as CSSProperties} />
    </>
  );
}
const PHONE_FLOOR_PX = 10;
const SWIPE_PX = 48;

// The gap shrinks each box and keeps the rotation origin on the same point, because the
// origin is measured from the box's top-left.
export function keyStyle(rect: KeyRect, unit: number, gap = GAP): CSSProperties {
  return {
    position: "absolute",
    left: (rect.left + gap / 2) * unit,
    top: (rect.top + gap / 2) * unit,
    width: (rect.width - gap) * unit,
    height: (rect.height - gap) * unit,
    transform: rect.rotate === 0 ? undefined : `rotate(${rect.rotate}deg)`,
    transformOrigin: `${(rect.originX - gap / 2) * unit}px ${(rect.originY - gap / 2) * unit}px`,
  };
}
