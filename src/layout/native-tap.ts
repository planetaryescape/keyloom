import { type KeptCall, type KeptDefinition, parseCalls } from "./kept-behaviours.ts";
import { fromQmk, fromZmk } from "./keycodes.ts";
import type { Binding } from "./schema.ts";

export type KeptBehaviorMap = ReadonlyMap<string, KeptDefinition | null>;

function normaliseKeyCode(code: string | undefined): string | undefined {
  if (!code) return undefined;
  return code === "RETURN" || code === "KP_ENTER" ? "ENTER" : code;
}

function zmkTapCode(call: KeptCall, kept: KeptBehaviorMap, depth: number): string | undefined {
  if (depth > 4) return undefined;
  if (call.name === "kp") return normaliseKeyCode(fromZmk(call.params[0] ?? "")?.name);
  if (call.name === "mt" || call.name === "lt") return normaliseKeyCode(fromZmk(call.params[1] ?? "")?.name);
  const def = kept.get(call.name);
  if (!def) return undefined;
  if (def.compatible === "zmk,behavior-hold-tap" && def.cells.length === 2) {
    const tapCell = def.cells[1];
    const inner = tapCell?.length === 1 ? tapCell[0] : undefined;
    if (!inner) return undefined;
    const forwarded = call.params[1];
    return zmkTapCode(
      forwarded !== undefined && inner.params.length === 0 ? { name: inner.name, params: [forwarded] } : inner,
      kept,
      depth + 1,
    );
  }
  if ((def.compatible === "zmk,behavior-mod-morph" || def.compatible === "zmk,behavior-tap-dance") && def.cells.length >= 1) {
    const first = def.cells[0];
    const inner = first?.length === 1 ? first[0] : undefined;
    return inner ? zmkTapCode(inner, kept, depth + 1) : undefined;
  }
  return undefined;
}

function qmkTapCode(source: string): string | undefined {
  const trimmed = source.trim();
  const direct = fromQmk(trimmed);
  if (direct) return normaliseKeyCode(direct.name);
  const wrapped = /^(?:LT|MT)\([^,]+,\s*([A-Z0-9_]+)\)$/.exec(trimmed)
    ?? /^[A-Z0-9_]+_T\(\s*([A-Z0-9_]+)\s*\)$/.exec(trimmed);
  return wrapped?.[1] ? normaliseKeyCode(fromQmk(wrapped[1])?.name) : undefined;
}

export function nativeTapCode(binding: Binding, kept: KeptBehaviorMap): string | undefined {
  if (binding.kind !== "native") return undefined;
  if (binding.firmware === "zmk") {
    const calls = parseCalls(binding.source);
    if (!calls || calls.length !== 1 || !calls[0]) return undefined;
    return zmkTapCode(calls[0], kept, 0);
  }
  if (binding.firmware === "qmk") return qmkTapCode(binding.source);
  return undefined;
}

export function nativeHoldTapInfo(binding: Binding | undefined, kept: KeptBehaviorMap): { isHoldTap: true; termMs?: number } | undefined {
  if (!binding || binding.kind !== "native" || binding.firmware !== "zmk") return undefined;
  const calls = parseCalls(binding.source);
  if (!calls || calls.length !== 1 || !calls[0]) return undefined;
  const call = calls[0];
  if (call.name === "mt" || call.name === "lt") return { isHoldTap: true, termMs: 200 };
  const def = kept.get(call.name);
  if (!def || def.compatible !== "zmk,behavior-hold-tap") return undefined;
  return { isHoldTap: true, ...(def.tappingTermMs !== undefined ? { termMs: def.tappingTermMs } : {}) };
}
