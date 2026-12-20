import { useCallback, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ChangeOp, Slot } from "../../layout/change.ts";
import type { Binding } from "../../layout/schema.ts";
import type { ValidationResult } from "../../validation/result.ts";
import { ApiError } from "../api.ts";
import { checkChange } from "../api-write.ts";
import { LAYOUT_GONE } from "../release/flash-words.ts";
import { type PageFailure, pageFailure } from "../shell/unexpected.ts";

export type CheckState =
  | { status: "idle" }
  | { status: "checking" }
  | { status: "done"; result: ValidationResult }
  | ({ status: "error"; stale: boolean } & PageFailure);

/**
 * A check that failed, as the box shows it (R9-02). It keeps the failure's code, so the box picks its buttons with `wayOutFor`: an
 * answer that fails the same way every time never gets Check again alone. The route's own `not_found` is a layout deleted in another
 * window, which the box says in its own words, because checking again can't bring it back (D-540).
 */
export function checkFailed(error: unknown): Extract<CheckState, { status: "error" }> {
  const stale = error instanceof ApiError && error.status === 409 && error.code?.startsWith("stale") === true;
  const failure = pageFailure(error, "The check failed.");
  const gone = failure.code === "not_found" && failure.generic !== true;
  return { status: "error", ...failure, ...(gone ? { message: LAYOUT_GONE } : {}), stale };
}

const DEBOUNCE_MS = 250;
const IDLE: CheckState = { status: "idle" };
const CHECKING: CheckState = { status: "checking" };

interface OpsCheckInput {
  token: string;
  layoutRef: string;
  revisionId: string;
  immediate?: boolean;
  /** Null while there is nothing to check: an incomplete or unchanged draft. */
  ops: ChangeOp[] | null;
}

// Asks the server's validator about the draft as it changes, so errors show before Apply.
// A later draft cancels the earlier request, so a slow answer can never describe an old draft.
export function useOpsCheck({ token, layoutRef, revisionId, ops, immediate = false }: OpsCheckInput) {
  const [attempt, setAttempt] = useState(0);
  const key = ops === null ? null : JSON.stringify(ops);
  const request = useMemo(() => ({ token, layoutRef, revisionId, key, attempt }), [token, layoutRef, revisionId, key, attempt]);
  const [answer, setAnswer] = useState<{ request: typeof request; state: CheckState } | null>(null);
  const readOps = useEffectEvent(() => ops);
  const pending = useRef<(() => Promise<ValidationResult | null>) | null>(null);
  const state = key === null ? IDLE : answer?.request === request ? answer.state : CHECKING;

  useLayoutEffect(() => {
    const changes = readOps();
    if (changes === null) return;
    const body = { baseRevisionId: request.revisionId, ops: changes };
    const controller = new AbortController();
    const { signal } = controller;
    const validate = async () => {
      try {
        const result = await checkChange(request.token, request.layoutRef, body, signal);
        if (signal.aborted) return null;
        setAnswer({ request, state: { status: "done", result } });
        return result;
      } catch (error) {
        if (!signal.aborted) setAnswer({ request, state: checkFailed(error) });
        return null;
      }
    };
    let running: Promise<ValidationResult | null> | undefined;
    const start = () => running ??= validate();
    pending.current = start;
    const timer = immediate ? null : window.setTimeout(start, DEBOUNCE_MS);
    if (immediate) void start();
    return () => {
      pending.current = null;
      if (timer !== null) window.clearTimeout(timer);
      controller.abort();
    };
  }, [request, immediate]);

  const checkNow = useCallback(async () => {
    const start = pending.current;
    const result = await start?.();
    return start === pending.current ? result ?? null : null;
  }, []);
  const recheck = useCallback(() => setAttempt((n) => n + 1), []);
  const show = useCallback((result: ValidationResult) => setAnswer({ request, state: { status: "done", result } }), [request]);
  return { state, recheck, show, checkNow };
}

interface CheckInput {
  token: string;
  layoutRef: string;
  revisionId: string;
  slot: Slot;
  /** Null while the draft is incomplete or unchanged: nothing to check. */
  binding: Binding | null;
}

/** The editor's check: one key set to the draft binding. */
export function useCheck({ token, layoutRef, revisionId, slot, binding }: CheckInput) {
  const { layerId, position } = slot;
  const bindingKey = binding === null ? null : JSON.stringify(binding);
  const ops = useMemo<ChangeOp[] | null>(
    () => (bindingKey === null ? null : [{ op: "setBinding", at: { layerId, position }, binding: JSON.parse(bindingKey) as Binding }]),
    [bindingKey, layerId, position],
  );
  return useOpsCheck({ token, layoutRef, revisionId, ops });
}
