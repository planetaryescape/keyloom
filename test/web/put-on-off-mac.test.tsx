// PR #365 review: off a Mac the MacBook's checklist says only that it needs a Mac (D-673), so the put-on dialog around it must not say
// "kanata isn't running" and "Finish these steps" above a checklist with no steps.
import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { PutOnKanataSetup } from "../../src/web/sync/RemapperSetup.tsx";
import type { SyncApi } from "../../src/web/sync/useSync.ts";
import { NEEDS_MAC } from "../../src/web/sync/words.ts";

const never = () => new Promise<never>(() => {});
const remapperSetup = { status: never, installKanata: never, cancelInstall: never, startKanata: never, restartKanata: never, kanataLog: never, openSettings: never };
const sync = (needsMac: boolean) => ({ token: "t", remapperSetup, boards: [{ boardId: "apple/macbook-ansi", ...(needsMac ? { needsMac: true } : {}) }] }) as unknown as SyncApi;
const block = (needsMac: boolean) =>
  renderToStaticMarkup(<PutOnKanataSetup sync={sync(needsMac)} boardId="apple/macbook-ansi" configName="Travel" waitsForKanata />).replaceAll("&#x27;", "'");

test("off a Mac, the put-on dialog says the MacBook needs a Mac, with no kanata steps", () => {
  const html = block(true);
  expect(html).toContain(NEEDS_MAC.detail ?? "missing words");
  expect(html).not.toContain("kanata isn't running");
  expect(html).not.toContain("Finish these steps");
});

test("with kanata stopped and the board not marked needsMac, it says so and offers the checklist", () => {
  const html = block(false);
  expect(html).toContain("kanata isn't running, so keyloom can't load Travel yet.");
  expect(html).toContain("Finish these steps. Put it on comes back when keyloom sees kanata running.");
  expect(html).toContain("Checking what kanata needs");
});
