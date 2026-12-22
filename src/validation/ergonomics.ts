import type { BoardDefinition } from "../boards/schema.ts";
import type { Slot } from "../layout/change.ts";
import { bindingFunctions } from "../layout/functions.ts";
import { keptDefinitions } from "../layout/kept-behaviours.ts";
import { type KeptBehaviorMap, nativeTapCode } from "../layout/native-tap.ts";
import type { Binding, Layout } from "../layout/schema.ts";
import { functionHomes, layerTargets, reachableLayers } from "./reachability.ts";

export type FingerLoad = {
  finger: string;
  hand: "left" | "right";
  sharePct: number;
};

export type SameFingerPair = {
  pair: string;
  finger: string;
  weightPct: number;
  slots: [Slot, Slot];
};

export type AwkwardShortcut = {
  shortcut: string;
  modifier: string;
  key: string;
  finger: string;
  slots: [Slot, Slot];
};

export type LayerUsageHeatmap = {
  layerId: string;
  layerName: string;
  layerSharePct: number;
  source: "estimated" | "observed";
  observedPresses?: number;
  keys: Record<string, number>;
};

export type StaticErgonomics = {
  leftHandPct: number;
  rightHandPct: number;
  pinkyPct: number;
  sameFingerBigramPct: number;
  fingers: FingerLoad[];
  topSameFingerPairs: SameFingerPair[];
  awkwardShortcuts: AwkwardShortcut[];
  layers: LayerUsageHeatmap[];
};

const ALPHABET = Array.from({ length: 26 }, (_, i) => String.fromCharCode(65 + i));
const MIN_TYPING_LETTERS = 18;

const KEY_WEIGHTS: Readonly<Record<string, number>> = {
  SPACE: 15.0,
  E: 10.4, T: 7.4, A: 6.7, O: 6.1, I: 5.7, N: 5.5, S: 5.2, H: 5.0, R: 4.9,
  D: 3.5, L: 3.3, C: 2.3, U: 2.3, M: 2.0, W: 1.9, F: 1.8, G: 1.7, Y: 1.6,
  P: 1.6, B: 1.2, V: 0.8, K: 0.6, J: 0.15, X: 0.15, Q: 0.1, Z: 0.08,
  BACKSPACE: 4.5, ENTER: 3.2, TAB: 1.4, ESCAPE: 1.0, DELETE: 0.6,
  COMMA: 1.5, DOT: 1.5, SLASH: 0.6, SEMICOLON: 0.6, QUOTE: 0.7, MINUS: 0.7,
  EQUAL: 0.5, LEFT_BRACKET: 0.4, RIGHT_BRACKET: 0.4, BACKSLASH: 0.25, GRAVE: 0.25,
  N0: 0.6, N1: 0.6, N2: 0.5, N3: 0.45, N4: 0.4, N5: 0.4, N6: 0.35, N7: 0.35, N8: 0.35, N9: 0.35,
  LEFT: 1.1, RIGHT: 1.1, UP: 0.9, DOWN: 0.9, HOME: 0.3, END: 0.3, PAGE_UP: 0.2, PAGE_DOWN: 0.2,
  LEFT_SHIFT: 3.0, RIGHT_SHIFT: 3.0, LEFT_GUI: 1.8, RIGHT_GUI: 1.2, LEFT_CTRL: 1.5, RIGHT_CTRL: 0.8,
  LEFT_ALT: 0.8, RIGHT_ALT: 0.6,
};

const MOD_WEIGHTS: Readonly<Record<string, number>> = {
  LSFT: 3.0, RSFT: 3.0,
  LGUI: 1.8, RGUI: 1.2,
  LCTL: 1.5, RCTL: 0.8,
  LALT: 0.8, RALT: 0.6,
};

const ENGLISH_BIGRAMS: ReadonlyArray<readonly [string, number]> = [
  ["TH", 3.56], ["HE", 3.07], ["IN", 2.43], ["ER", 2.05], ["AN", 1.99],
  ["RE", 1.85], ["ON", 1.76], ["AT", 1.49], ["EN", 1.45], ["ND", 1.35],
  ["TI", 1.34], ["ES", 1.34], ["OR", 1.28], ["TE", 1.20], ["OF", 1.17],
  ["ED", 1.17], ["IS", 1.13], ["IT", 1.12], ["AL", 1.09], ["AR", 1.07],
  ["ST", 1.05], ["TO", 1.04], ["NT", 1.04], ["NG", 0.95], ["SE", 0.93],
  ["HA", 0.93], ["AS", 0.87], ["OU", 0.87], ["IO", 0.83], ["LE", 0.83],
  ["VE", 0.83], ["CO", 0.79], ["ME", 0.79], ["DE", 0.76], ["HI", 0.76],
  ["RI", 0.73], ["RO", 0.73], ["IC", 0.70], ["NE", 0.69], ["EA", 0.69],
  ["RA", 0.69], ["CE", 0.65], ["LI", 0.62], ["CH", 0.60], ["BE", 0.58],
  ["MA", 0.57], ["SI", 0.55], ["OM", 0.55], ["UR", 0.54], ["CA", 0.53],
  ["EL", 0.53], ["TA", 0.53], ["LA", 0.53], ["NS", 0.51], ["DI", 0.50],
  ["FO", 0.49], ["HO", 0.48], ["EC", 0.48], ["PE", 0.47], ["TR", 0.43],
  ["UN", 0.40], ["LO", 0.39], ["RT", 0.36], ["OL", 0.36], ["FT", 0.22],
  ["GR", 0.20], ["SW", 0.15], ["MY", 0.10], ["NU", 0.10], ["RG", 0.10],
  ["JU", 0.06], ["WS", 0.04], ["TF", 0.04], ["YM", 0.04],
];

const SHORTCUT_KEYS: ReadonlyArray<readonly [string, string]> = [
  ["C", "Copy"],
  ["V", "Paste"],
  ["X", "Cut"],
  ["Z", "Undo"],
  ["A", "Select All"],
  ["S", "Save"],
  ["F", "Find"],
  ["W", "Close"],
  ["T", "New Tab"],
];

const round1 = (n: number) => Math.round(n * 10) / 10;
const round3 = (n: number) => Math.round(n * 1000) / 1000;

function baseBindingWeight(binding: Binding, doc: Layout, kept: KeptBehaviorMap): number {
  if (binding.kind === "none" || binding.kind === "transparent") return 0;
  let total = 0;
  for (const fn of bindingFunctions(binding, doc.tapDances)) {
    if (fn.startsWith("key:")) {
      const code = fn.slice(4).split("+")[0] ?? "";
      total += KEY_WEIGHTS[code] ?? 0.2;
    } else if (fn.startsWith("mod:")) {
      for (const mod of fn.slice(4).split("+")) total += MOD_WEIGHTS[mod] ?? 0.3;
    } else if (fn.startsWith("macro:")) {
      total += 0.5;
    } else if (fn.startsWith("native:")) {
      const tap = nativeTapCode(binding, kept);
      total += tap ? (KEY_WEIGHTS[tap] ?? 0.3) : 0.3;
    }
  }
  return total;
}

export function buildLayerHeatmaps(
  board: BoardDefinition,
  doc: Layout,
  observedBaseCounts?: ReadonlyMap<number, number>,
): LayerUsageHeatmap[] {
  const kept = keptDefinitions(doc.passthrough);
  const rawByLayer = new Map<string, number[]>();
  const layerTotals = new Map<string, number>();

  for (const layer of doc.layers) {
    const weights = Array.from({ length: board.keyCount }, (_, position) => {
      const binding = layer.bindings[position];
      return binding ? baseBindingWeight(binding, doc, kept) : 0;
    });
    rawByLayer.set(layer.id, weights);
    layerTotals.set(layer.id, weights.reduce((sum, value) => sum + value, 0));
  }

  for (const layer of doc.layers) {
    const weights = rawByLayer.get(layer.id);
    if (!weights) continue;
    for (let position = 0; position < board.keyCount; position++) {
      const binding = layer.bindings[position];
      if (!binding) continue;
      for (const target of layerTargets(binding, doc)) {
        if (target.layerId === layer.id) continue;
        const targetLoad = layerTotals.get(target.layerId) ?? 0;
        weights[position] = (weights[position] ?? 0) + Math.max(0.4, targetLoad * 0.35);
      }
    }
    layerTotals.set(layer.id, weights.reduce((sum, value) => sum + value, 0));
  }

  const grandTotal = [...layerTotals.values()].reduce((sum, value) => sum + value, 0) || 1;
  const observedTotal = observedBaseCounts ? [...observedBaseCounts.values()].reduce((sum, value) => sum + value, 0) : 0;

  return doc.layers.map((layer, index) => {
    const weights = rawByLayer.get(layer.id) ?? [];
    const useObserved = index === 0 && observedBaseCounts !== undefined && observedTotal >= 20;
    const keys: Record<string, number> = {};
    if (useObserved) {
      const maxCount = Math.max(1, ...observedBaseCounts.values());
      for (const [position, count] of observedBaseCounts) {
        if (position >= 0 && position < board.keyCount && count > 0) {
          keys[String(position)] = round3(count / maxCount);
        }
      }
    } else {
      const maxWeight = Math.max(0, ...weights);
      if (maxWeight > 0) {
        for (let position = 0; position < weights.length; position++) {
          const weight = weights[position] ?? 0;
          if (weight > 0) keys[String(position)] = round3(weight / maxWeight);
        }
      }
    }
    return {
      layerId: layer.id,
      layerName: layer.name,
      layerSharePct: round1(((layerTotals.get(layer.id) ?? 0) / grandTotal) * 100),
      source: useObserved ? "observed" : "estimated",
      ...(useObserved ? { observedPresses: observedTotal } : {}),
      keys,
    };
  });
}

function handOf(board: BoardDefinition, position: number): "left" | "right" | undefined {
  if (board.hands.left.includes(position)) return "left";
  if (board.hands.right.includes(position)) return "right";
  return undefined;
}

function fingerOf(board: BoardDefinition, position: number): string | undefined {
  return board.fingers[String(position)];
}

export function analyseErgonomics(
  board: BoardDefinition,
  doc: Layout,
  observedBaseCounts?: ReadonlyMap<number, number>,
): StaticErgonomics | null {
  const reachable = reachableLayers(doc);
  const homes = functionHomes(doc, reachable);
  const reachableLetters = ALPHABET.filter((letter) => homes.has(`key:${letter}`)).length;
  if (reachableLetters < MIN_TYPING_LETTERS) return null;

  const base = doc.layers[0];
  if (!base) return null;

  const kept = keptDefinitions(doc.passthrough);
  const fingerWeights = new Map<string, number>();
  let leftWeight = 0;
  let rightWeight = 0;

  for (const layer of doc.layers) {
    if (!reachable.has(layer.id)) continue;
    const scale = layer.id === base.id ? 1 : 0.35;
    for (let position = 0; position < board.keyCount; position++) {
      const binding = layer.bindings[position];
      if (!binding) continue;
      const weight = baseBindingWeight(binding, doc, kept) * scale;
      if (weight <= 0) continue;
      const finger = fingerOf(board, position);
      if (finger) fingerWeights.set(finger, (fingerWeights.get(finger) ?? 0) + weight);
      const hand = handOf(board, position);
      if (hand === "left") leftWeight += weight;
      else if (hand === "right") rightWeight += weight;
    }
  }

  const totalFingerWeight = [...fingerWeights.values()].reduce((sum, value) => sum + value, 0) || 1;
  const totalHandWeight = leftWeight + rightWeight || 1;

  const fingers: FingerLoad[] = [...fingerWeights.entries()]
    .map(([finger, weight]) => ({
      finger,
      hand: (finger.startsWith("right") ? "right" : "left") as "left" | "right",
      sharePct: round1((weight / totalFingerWeight) * 100),
    }))
    .sort((a, b) => b.sharePct - a.sharePct || a.finger.localeCompare(b.finger));

  const pinkyWeight = (fingerWeights.get("left-pinky") ?? 0) + (fingerWeights.get("right-pinky") ?? 0);
  const pinkyPct = round1((pinkyWeight / totalFingerWeight) * 100);
  const leftHandPct = round1((leftWeight / totalHandWeight) * 100);
  const rightHandPct = round1(100 - leftHandPct);

  const letterSlots = new Map<string, Slot[]>();
  for (const letter of ALPHABET) {
    const slots = homes.get(`key:${letter}`) ?? [];
    const baseSlots = slots.filter((s) => s.layerId === base.id);
    if (baseSlots.length > 0) letterSlots.set(letter, baseSlots);
    else if (slots.length > 0) letterSlots.set(letter, slots);
  }

  let sfbTotal = 0;
  const pairs: SameFingerPair[] = [];
  for (const [pair, weight] of ENGLISH_BIGRAMS) {
    const a = pair[0];
    const b = pair[1];
    if (!a || !b || a === b) continue;
    const slotsA = letterSlots.get(a);
    const slotsB = letterSlots.get(b);
    if (!slotsA?.length || !slotsB?.length) continue;
    const hasCrossFinger = slotsA.some((sa) =>
      slotsB.some((sb) => {
        const fa = fingerOf(board, sa.position);
        const fb = fingerOf(board, sb.position);
        return fa !== undefined && fb !== undefined && fa !== fb;
      }),
    );
    if (hasCrossFinger) continue;
    const sa = slotsA[0]!;
    const sb = slotsB[0]!;
    if (sa.position === sb.position) continue;
    const finger = fingerOf(board, sa.position);
    if (!finger || finger !== fingerOf(board, sb.position)) continue;
    sfbTotal += weight;
    pairs.push({ pair, finger, weightPct: round1(weight), slots: [sa, sb] });
  }
  pairs.sort((a, b) => b.weightPct - a.weightPct || a.pair.localeCompare(b.pair));

  const awkwardShortcuts: AwkwardShortcut[] = [];
  const modGroups: ReadonlyArray<{ label: string; left: string[]; right: string[] }> = [
    { label: "Command", left: ["mod:LGUI", "key:LEFT_GUI"], right: ["mod:RGUI", "key:RIGHT_GUI"] },
    { label: "Control", left: ["mod:LCTL", "key:LEFT_CTRL"], right: ["mod:RCTL", "key:RIGHT_CTRL"] },
  ];
  const slotsOfMod = (fns: readonly string[]): Slot[] => {
    const out: Slot[] = [];
    for (const [fn, slots] of homes) {
      if (fns.some((wanted) => fn === wanted || (fn.startsWith("mod:") && wanted.startsWith("mod:") && fn.slice(4).split("+").includes(wanted.slice(4))))) {
        out.push(...slots);
      }
    }
    return out;
  };
  for (const group of modGroups) {
    const leftSlots = slotsOfMod(group.left).filter((s) => s.layerId === base.id);
    const rightSlots = slotsOfMod(group.right).filter((s) => s.layerId === base.id);
    const soloSlots = leftSlots.length > 0 && rightSlots.length === 0 ? leftSlots
      : rightSlots.length > 0 && leftSlots.length === 0 ? rightSlots
        : [];
    if (soloSlots.length === 0) continue;
    const modFingers = new Set(soloSlots.map((s) => fingerOf(board, s.position)).filter((f): f is string => f !== undefined));
    if (modFingers.size !== 1) continue;
    const modSlot = soloSlots[0]!;
    const modFinger = fingerOf(board, modSlot.position)!;
    for (const [code, label] of SHORTCUT_KEYS) {
      const targetSlots = letterSlots.get(code) ?? [];
      if (targetSlots.length === 0) continue;
      if (targetSlots.some((s) => fingerOf(board, s.position) !== modFinger)) continue;
      const targetSlot = targetSlots[0]!;
      if (targetSlot.position === modSlot.position) continue;
      awkwardShortcuts.push({
        shortcut: `${group.label}+${code} (${label})`,
        modifier: group.label,
        key: code,
        finger: modFinger,
        slots: [modSlot, targetSlot],
      });
    }
  }

  return {
    leftHandPct,
    rightHandPct,
    pinkyPct,
    sameFingerBigramPct: round1(sfbTotal),
    fingers,
    topSameFingerPairs: pairs.slice(0, 5),
    awkwardShortcuts: awkwardShortcuts.slice(0, 4),
    layers: buildLayerHeatmaps(board, doc, observedBaseCounts),
  };
}
