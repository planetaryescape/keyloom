import { Bookmark, Check } from "lucide-react";
import { useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type CSSProperties, type ReactNode, type Ref } from "react";
import type { Legend } from "../../layout/legend.ts";
import type { KeycapColour } from "../../boards/schema.ts";
import { defaultShortLabel } from "../../layout/legend.ts";
import { CAP_INSET, fitLegend, HOLD_SIZE, isCondensed, planPrint, tapRange, type MeasureLegend, type PrintSurface } from "./fit.ts";
import { FRONT_INSET, frontWords, measureFront, type FrontMode } from "./front-words.ts";
import { measureText } from "./measure.ts";
import { roundedPath } from "./case-shape.ts";
import { KeySignal, type KeyStep } from "./KeySignal.tsx";

export type Tone = Legend["kind"];
type CapLegend = Pick<Legend, "tap" | "hold" | "double" | "tapHold" | "short"> & { kind?: Legend["kind"] };

interface CapProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "style"> {
  tone: Tone;
  legend: CapLegend;
  /** Plain tap legend when the full firmware print cannot fit. */
  compactTap?: string;
  /** Pixels per key unit. */
  unit: number;
  /** The smallest legend, in px; phones allow 10 (18#legends-stay-readable). */
  floorPx?: number;
  /** Key width in units; wider caps give their legend more room. */
  width: number;
  /** Which kind of element to draw: a real button on the board, a plain swatch elsewhere. */
  as?: "button" | "span";
  sample?: {
    "data-caps-room": "light" | "dark" | undefined;
    "data-surface": "slab" | "wells" | "deck" | "choc";
    "data-profile": "flat" | "homing" | undefined;
    "data-relief": true | undefined;
    "data-rotary": true | undefined;
    "data-hand": "left" | "right" | undefined;
  };
  /** Degrees to turn the legend back by, so a steeply rotated key still reads upright. */
  legendTurn?: number;
  /** With legendTurn: the upright box, in key units, the print is centred in, where the cap's own box would poke out of the cap. */
  printBox?: { w: number; h: number };
  /** A safe rectangle inside a curved control, in fractions of the drawn box. */
  printArea?: { x: number; y: number; w: number; h: number } | undefined;
  /** Key height in units, for fitting the tap above the front print. */
  height?: number;
  /** Where the hold prints: on a sculpted cap's skirt, or on a laptop key's face. */
  surface?: PrintSurface;
  /** Physical contours already include their gaps. */
  gap?: number;
  /** The key's LED colour on this layer as a hex: it bleeds onto the plate under the cap and tints the skirt (D-263). */
  led?: string | undefined;
  previousLed?: string | undefined;
  /** The physical keycap's colour (the Moonlander's red thumb keys). */
  keycap?: KeycapColour | undefined;
  /** For a key that reaches a layer: that layer's light, drawn as a dot on the front print. Null is a layer with no light. */
  reach?: string | null;
  /** The legend this key showed on the layer before, cross-faded out over `rippleMs` (D-265). */
  outgoing?: CapLegend | null;
  /** When this key's legend and light change after a layer switch, in ms, so the change ripples from the key that holds the layer. */
  rippleMs?: number;
  /** How a held modifier is printed on the front ("⌥ option", "option" or "⌥"): one choice for the whole board. */
  frontMode?: FrontMode;
  pending?: boolean;
  signal?: KeyStep | undefined;
  /** The remembered mark: keyloom keeps a reason for this key. */
  remembered?: boolean;
  /** Firmware names can be long (KC_BSPC), so Advanced view may break them at underscores. */
  breakable?: boolean;
  /** A cap that isn't a rectangle (board.json display.keyShapes): its outline in fractions of the cap, and the cap's size in px. */
  shape?: { outline: readonly (readonly [number, number])[]; w: number; h: number } | undefined;
  style?: CSSProperties;
  ref?: Ref<HTMLButtonElement>;
}

// An outline in fractions, drawn into a box of w by h px whose top-left sits at (x, y), with rounded corners.
export function shapePath(outline: readonly (readonly [number, number])[], x: number, y: number, w: number, h: number, radius: number): string {
  return roundedPath(outline.map(([fx, fy]) => ({ x: x + fx * w, y: y + fy * h })), radius);
}

// A zero-width space after each underscore, plus and bracket lets a firmware name wrap at its own seams.
const breakAtSeams = (text: string) => text.replace(/[_+(]/g, (seam) => `${seam}​`);
// U+2423 is drawn in CSS, so it matches the legend's stroke in any font.
const withSpaceMark = (text: string): ReactNode[] =>
  text.split("␣").flatMap((part, i) => (i === 0 ? [part] : [<span key={i} className="spc" aria-hidden="true" />, part]));

// Whether a front word fits the cap at the smallest size it would be drawn: measured in the loaded font where there is a canvas, since
// fit.ts's estimate runs wide for condensed text and would shorten words that fit (D-274 measures the same way).
function frontFits(text: string, width: number, px: { unit: number; floor?: number }): boolean {
  const measured = measureFront(text, px.unit, px.floor);
  if (measured === null) return fitLegend(text, width, HOLD_SIZE, px, true).fits;
  return measured <= (width - FRONT_INSET) * px.unit;
}

// A tap measured the way .cap-tap draws it: 480 weight, or 500 at the condensed width.
const measureTap: MeasureLegend = (text, sizePx, condensed) => measureText(text, `${condensed ? "500 condensed" : "480"} ${sizePx}px "Instrument Sans"`);

function shortenToFit(text: string | null, width: number, px: { unit: number; floor?: number }): string | null {
  if (text === null || frontFits(text, width, px)) return text;
  const words = text.split(" ");
  // "⌥ option" keeps its symbol; a single word keeps its first three letters.
  const last = words.at(-1) ?? text;
  const short = last.length > 4 ? last.slice(0, 3) : last;
  const candidate = [...words.slice(0, -1), short].join(" ");
  if (frontFits(candidate, width, px)) return candidate;
  // A numbered layer keeps its letter, so "Layer 1" is "L1", not a bare "1".
  return /^layer\s+\d+$/i.test(text) ? defaultShortLabel(text) : short;
}

/** The printing on one cap: the tap on the top face, the hold (or a tap dance's double tap) printed on the front skirt. */
function Print({ legend, compactTap, unit, width, height, surface, short, floorPx, reach, breakable, symbols, className }: { legend: CapLegend; compactTap?: string | undefined; unit: number; width: number; height: number | null; surface: PrintSurface; short: string | undefined; floorPx: number | undefined; reach: string | null | undefined; breakable: boolean; symbols: FrontMode; className: string }) {
  const printRef = useRef<HTMLSpanElement>(null);
  const [detail, setDetail] = useState(false);
  const [compactFits, setCompactFits] = useState(false);
  useLayoutEffect(() => {
    const print = printRef.current;
    if (!breakable || print === null) { setDetail(false); return; }
    const tap = print.querySelector<HTMLElement>(".cap-tap:not(.cap-compact-probe)");
    const face = print.querySelector<HTMLElement>(".cap-face");
    const front = print.querySelector<HTMLElement>(".cap-front");
    const compact = print.querySelector<HTMLElement>(".cap-compact-probe");
    const homing = print.closest('[data-profile="homing"]') !== null;
    const check = () => {
      if (homing && tap !== null) {
        tap.toggleAttribute("data-firmware-line", tap.offsetHeight <= Math.ceil(Number.parseFloat(getComputedStyle(tap).lineHeight)));
      }
      setCompactFits(compact !== null && face !== null && compact.scrollWidth <= face.clientWidth + 1 && compact.offsetHeight <= face.clientHeight + 1);
      setDetail(
        (tap !== null && face !== null && (tap.scrollWidth > face.clientWidth + 1 || tap.offsetHeight > face.clientHeight + 1)) ||
        (front !== null && front.scrollWidth > front.clientWidth + 1) ||
        (tap !== null && face !== null && front !== null && face.offsetTop + tap.offsetTop + tap.offsetHeight > front.offsetTop + 1),
      );
    };
    check();
    const observer = new ResizeObserver(check);
    for (const element of [print, face, tap, front, compact]) if (element !== null) observer.observe(element);
    return () => {
      observer.disconnect();
      if (homing) tap?.removeAttribute("data-firmware-line");
    };
  }, [breakable, legend.tap, legend.hold, legend.double, compactTap, unit, width, floorPx]);
  const floor = floorPx === undefined ? {} : { floor: floorPx };
  const tap = fitLegend(legend.tap, width, tapRange(legend.tap), { unit, ...floor }, isCondensed(legend.tap));
  const compactFit = fitLegend(compactTap ?? "…", width, tapRange(compactTap ?? "…"), { unit, ...floor }, isCondensed(compactTap ?? "…"));
  const holdText = legend.hold === undefined ? null : frontWords(legend.hold, symbols);
  const doubleText = legend.double === undefined ? null : `2× ${legend.double}`;
  // The front carries the hold; a tap dance with no hold prints its double tap there instead, and with a hold, in the top corner.
  // A word too long for the front even at the floor is shortened the way layer keys are ("Numbers" is "Num"), never cut by the cap's
  // edge (P3 review: "…mbers").
  const front = breakable ? (holdText ?? doubleText) : shortenToFit(holdText ?? doubleText, width, { unit, ...floor });
  const corner = holdText !== null && doubleText !== null ? doubleText : null;
  const DOT_PX = 5;
  const DOT_GAP_UNITS = 0.05;
  const dotRoom = DOT_PX / unit + DOT_GAP_UNITS;
  const besideDot = (text: string) => fitLegend(text, width - dotRoom, HOLD_SIZE, { unit, ...floor }, true);
  const fitsBesideDot = (text: string) => frontFits(text, width - dotRoom, { unit, ...floor });
  const shortBesideDot = breakable || front === null || reach === undefined || fitsBesideDot(front) ? null : shortenToFit(front, width - dotRoom, { unit, ...floor });
  const dotted = front === null || reach === undefined ? null : fitsBesideDot(front) ? front : shortBesideDot !== null && fitsBesideDot(shortBesideDot) ? shortBesideDot : null;
  const printed = dotted ?? front;
  const showDot = dotted !== null;
  const frontSize = printed === null ? 0 : (showDot ? besideDot(printed) : fitLegend(printed, width, HOLD_SIZE, { unit, ...floor }, true)).size;
  // A tap that can't sit on one line above the front takes its short form, then prints alone (R1-01, D-676). Advanced view's firmware
  // names and flat controls have their own fallbacks (D-603, D-609).
  const plan = breakable || height === null ? null : planPrint({ tap: legend.tap, short }, front === null ? null : frontSize, { w: width, h: height }, { unit, ...floor }, surface, measureTap);
  const tapText = plan?.tap ?? legend.tap;
  const tapSize = plan?.fit.size ?? tap.size;
  const showFront = printed !== null && (plan === null || plan.front);
  const stretch = isCondensed(tapText) ? "condensed" : undefined;
  const dot = reach === undefined ? null : <i className="cap-dot" data-unlit={reach === null} style={reach === null ? undefined : ({ "--dot": reach } as CSSProperties)} />;
  const tapPx = measureTap(tapText, tapSize * unit, isCondensed(tapText)) ?? fitLegend(tapText, Number.POSITIVE_INFINITY, tapRange(tapText)).size * unit * [...tapText].length;
  const dotOnFace = dot !== null && printed !== null && !showFront && legend.tap !== "" && height !== null
    && ((width * unit - tapPx) / 2 >= DOT_PX + 2 || ((height - tapSize) * unit) / 2 >= DOT_PX);
  return (
    <span ref={printRef} className={className} data-detail={detail} data-firmware={breakable}>
      <span className="cap-face">
        {breakable && compactTap !== undefined ? <span className="cap-tap cap-compact-probe" data-stretch={isCondensed(compactTap) ? "condensed" : undefined} style={{ fontSize: compactFit.size * unit }} aria-hidden="true">{withSpaceMark(compactTap)}</span> : null}
        {detail ? <span className="cap-detail" style={compactFits ? { fontSize: compactFit.size * unit } : undefined} data-stretch={isCondensed(compactTap ?? "") ? "condensed" : undefined} aria-hidden="true">{compactFits && compactTap !== undefined ? withSpaceMark(compactTap) : "…"}</span> : null}
        {legend.tap === "" ? null : (
          <span className="cap-tap" data-stretch={stretch} data-one-line={plan?.fit.fits === true || undefined}
            style={{ fontSize: tapSize * unit, translate: plan?.tapLift ? `0 ${-plan.tapLift * unit}px` : undefined }}>
            {breakable ? breakAtSeams(legend.tap) : withSpaceMark(tapText)}
          </span>
        )}
        {dotOnFace ? dot : null}
        {corner === null ? null : <span className="cap-corner">{withSpaceMark(corner)}</span>}
        {legend.tapHold === true ? <span className="cap-corner cap-corner-start" aria-hidden="true">tap+hold</span> : null}
      </span>
      {printed === null || !showFront ? null : (
        <span className="cap-front" style={{ fontSize: frontSize * unit }}>
          {showDot ? dot : null}
          {breakable ? breakAtSeams(printed) : withSpaceMark(printed)}
        </span>
      )}
    </span>
  );
}

// One keycap, built in layers like a real one (23#the-keycap): the LED's bleed on the plate, the skirt, the dished top face, and
// the legends printed on the top and the front. Kind is not drawn at rest; Inspect tints the face by kind (D-264). The selection,
// draft and remembered marks are each their own element so they can show together.
export function Cap({
  tone, legend, compactTap, unit, floorPx, width, height = 1, surface = "sculpted", as = "button", legendTurn, printBox, printArea, gap = 0.09, keycap, led, reach, outgoing = null,
  previousLed, rippleMs = 0, frontMode = "both", pending = false, signal, remembered = false, breakable = false, shape, style, sample, ...rest
}: CapProps) {
  const turn = legendTurn === undefined ? undefined : ({ "--turn": `${legendTurn}deg`, ...(printBox === undefined ? {} : { "--print-w": `${printBox.w * unit}px`, "--print-h": `${printBox.h * unit}px` }) } as CSSProperties);
  const print = (value: CapLegend, className: string) => (
    <Print legend={value} compactTap={value === legend ? compactTap : undefined} unit={unit} width={printArea === undefined ? (printBox?.w ?? width) : (width - gap) * printArea.w + CAP_INSET} height={printArea === undefined ? (printBox?.h ?? height - gap) : null} surface={surface} short={value.kind === undefined && tone === "layer" ? defaultShortLabel(value.tap) : value.short} floorPx={floorPx} reach={reach} breakable={breakable} symbols={frontMode} className={className} />
  );
  const selected = rest["aria-pressed"] === true;
  const source = breakable ? [legend.tap, legend.hold, legend.double].filter((text) => text !== undefined).join(" / ") : null;
  const sourceTitle = source === null ? rest.title : `${rest.title ?? ""}\n${source}\nOpen the key card for the full firmware name.`;
  // A shaped cap is clipped to its outline: the body, its dished top (inset as .cap-top is) and the light under it. Rings can't be a
  // box-shadow on a clipped body, so the outline is also drawn as a line for the focus and selection states to colour.
  const clip = (x: number, y: number, w: number, h: number, r: number) => (shape === undefined ? undefined : `path("${shapePath(shape.outline, x, y, w, h, r)}")`);
  const ring = shape === undefined ? null : shapePath(shape.outline, 0, 0, shape.w, shape.h, unit * 0.13);
  const bleedPad = unit * 0.03;
  const oldLight = previousLed && previousLed !== led ? previousLed : null;
  const bleedShape = shape === undefined ? null : <span className="cap-bleed-shape" style={{ clipPath: clip(0, 0, shape.w + 2 * bleedPad, shape.h + 2 * bleedPad, unit * 0.16) }} />;
  const children = (
    <>
      <span className="cap-seat" aria-hidden="true" />
      {oldLight === null ? null : <span key={oldLight} className="cap-bleed light-out" aria-hidden="true" style={{ "--led": oldLight } as CSSProperties}>{bleedShape}</span>}
      {led === undefined && oldLight === null ? null : (
        <span key={oldLight && led ? `incoming-${led}` : undefined} className="cap-bleed" data-fade={oldLight !== null && led !== undefined || undefined} aria-hidden="true">{bleedShape}</span>
      )}
      <span className="cap-body" style={shape === undefined ? turn : { ...turn, clipPath: clip(0, 0, shape.w, shape.h, unit * 0.13) }}>
        <span
          className="cap-top"
          aria-hidden="true"
          style={shape === undefined ? undefined : { clipPath: clip(0, 0, shape.w - unit * 0.15, shape.h - unit * 0.24, unit * 0.1) }}
        />
        {outgoing === null ? null : print(outgoing, "cap-print cap-out")}
        {print(legend, outgoing === null ? "cap-print" : "cap-print cap-in")}
        {signal && <KeySignal step={signal} outline={ring} />}
        {tone === "macro" ? <span className="cap-kind-mark" aria-hidden="true">▸</span> : null}
      </span>
      {ring === null || shape === undefined ? null : (
        <svg className="cap-outline" aria-hidden="true" viewBox={`0 0 ${shape.w} ${shape.h}`} width={shape.w} height={shape.h}>
          <path d={ring} />
        </svg>
      )}
      {selected ? (
        <span className="cap-mark cap-mark-selected" aria-hidden="true">
          <Check size={10} strokeWidth={3} />
        </span>
      ) : null}
      {pending ? <span className="cap-mark cap-mark-draft" aria-hidden="true" /> : null}
      {remembered ? (
        <span className="cap-mark cap-mark-remembered" aria-hidden="true">
          <Bookmark size={10} strokeWidth={2.5} />
        </span>
      ) : null}
    </>
  );
  const capStyle = { "--u": `${unit}px`, "--ripple": `${Math.round(rippleMs)}ms`, ...(printArea === undefined ? {} : { "--print-x": `${printArea.x * 100}%`, "--print-y": `${printArea.y * 100}%`, "--print-width": `${printArea.w * 100}%`, "--print-height": `${printArea.h * 100}%` }), ...(led === undefined ? {} : { "--led": led }), ...style } as CSSProperties;
  if (as === "span") {
    return (
      // A swatch only illustrates; whatever it sits beside carries the words.
      <span className="cap" data-tone={tone} data-led={led !== undefined} data-keycap={keycap} data-shaped={shape !== undefined} style={capStyle} aria-hidden="true" {...sample}>
        {children}
      </span>
    );
  }
  return (
    <button type="button" className="cap" data-tone={tone} data-led={led !== undefined} data-keycap={keycap} data-shaped={shape !== undefined} data-upright={legendTurn !== undefined} style={capStyle} {...rest} title={sourceTitle} aria-description={source ?? rest["aria-description"]}>
      {children}
    </button>
  );
}
