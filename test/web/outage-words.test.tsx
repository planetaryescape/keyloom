import { expect, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { UNREACHABLE } from "../../src/web/api.ts";
import { Validation } from "../../src/web/editor/Validation.tsx";
import { ServerGoneContext } from "../../src/web/shell/ServerGone.tsx";
import { undoOff, undoWhy } from "../../src/web/shell/TopBar.tsx";
import { tinyLayout } from "../helpers/workload.ts";

function card(connection: { gone: boolean; tokenRejected: boolean }): string {
  const validation = createElement(Validation, {
    token: "t",
    layout: tinyLayout(),
    idleNote: "",
    state: { status: "error", stale: false, message: UNREACHABLE, code: "unreachable" },
    onRecheck: () => {},
  });
  return renderToStaticMarkup(createElement(ServerGoneContext.Provider, { value: connection }, validation));
}

test("a key card's lost check names the restart once keyloom is back on a new link (R1-16)", () => {
  const down = card({ gone: true, tokenRejected: false });
  expect(down).toContain("reconnects by itself");
  expect(down).toContain("Check again");
  const restarted = card({ gone: true, tokenRejected: true });
  expect(restarted).toContain("keyloom restarted, so this page&#x27;s link no longer works. Open keyloom again from the app, or open the new link its terminal printed.");
  expect(restarted).not.toContain("keyloom serve");
  expect(restarted).not.toContain("reconnects by itself");
  expect(restarted).not.toContain("Check again");
});

test("a turned-off Undo or Redo in the More menu says why (R1-14)", () => {
  expect(undoWhy({ busy: false, blockedReason: null }, true, "Nothing to redo.")).toBeNull();
  expect(undoWhy({ busy: false, blockedReason: null }, false, "Nothing to redo.")).toBe("Nothing to redo.");
  expect(undoWhy({ busy: true, blockedReason: null }, true, "Nothing to redo.")).toBe("Wait for the last change to finish.");
  expect(undoWhy({ busy: false, blockedReason: "Apply or reset the key you are editing first" }, true, "x")).toBe("Apply or reset the key you are editing first");
});

test("under the outage banner, Undo and Redo stay off without a reason of their own (D-678)", () => {
  const blocked = { busy: false, blockedReason: "Apply or reset the key you are editing first" };
  expect(undoWhy(blocked, true, "x", true)).toBeNull();
  expect(undoWhy({ busy: false, blockedReason: null }, false, "Nothing to redo.", true)).toBeNull();
  expect(undoOff(blocked, true)).toBe(true);
  expect(undoOff({ busy: true, blockedReason: null }, true)).toBe(true);
  expect(undoOff({ busy: false, blockedReason: null }, false)).toBe(true);
  expect(undoOff({ busy: false, blockedReason: null }, true)).toBe(false);
});

test("in the desktop app, a key card's lost check says to quit and open keyloom again (R1-16)", () => {
  const host = globalThis as { __TAURI_INTERNALS__?: unknown };
  host.__TAURI_INTERNALS__ = {};
  try {
    const restarted = card({ gone: true, tokenRejected: true });
    expect(restarted).toContain("keyloom restarted, so this page&#x27;s link no longer works. Quit keyloom and open it again.");
    expect(restarted).not.toContain("terminal printed");
  } finally {
    delete host.__TAURI_INTERNALS__;
  }
});
