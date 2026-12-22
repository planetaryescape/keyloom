// R5-02: a build that fails the same way every time offers the last version that built and a question to keyloom, never Build again.
import { describe, expect, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { Build } from "../../src/api/http.ts";
import { ReleaseDialog } from "../../src/web/release/ReleaseDialog.tsx";
import { ApiError } from "../../src/web/api.ts";
import { buildFailureView, linuxBrowser, buildQuestion, cachePruneOutcome, goBackProblem, restartWaitText, shownGoBackProblem, wentBackSummary } from "../../src/web/release/build-failure-words.ts";
import { type Release, mayShowBuild } from "../../src/web/release/useRelease.ts";
import { LAYOUT_GONE, buildReadFailure, syncBuildReadFailure } from "../../src/web/release/flash-words.ts";

const lastBuilt = { revisionId: "rev_A", summary: "Moved Escape to the thumb" };

describe("buildFailureView", () => {
  test("a compile error or a firmware too big goes back to the last revision that built", () => {
    for (const errorCode of ["compile_error", "too_large"] as const) {
      const view = buildFailureView({ errorCode, lastBuilt }, false);
      expect(view).toMatchObject({ kind: "same_every_time", goBack: lastBuilt });
      expect(view.kind === "same_every_time" && view.next).toBe("Building it again fails the same way. The last version that built is “Moved Escape to the thumb”. Going back adds a new revision, so this one stays in History.");
    }
  });
  test("with no earlier revision that built, or a build of an earlier revision from History, there is nothing to go back to", () => {
    expect(buildFailureView({ errorCode: "compile_error", lastBuilt: null }, false)).toMatchObject({ kind: "same_every_time", goBack: null });
    expect(buildFailureView({ errorCode: "too_large", lastBuilt }, true)).toMatchObject({ kind: "same_every_time", goBack: null });
  });
  test("a layout keyloom can't write as source fails the same way every time, like a compile error (R7-02)", () => {
    expect(buildFailureView({ errorCode: "source_error", lastBuilt }, false)).toMatchObject({ kind: "same_every_time", goBack: lastBuilt });
  });
  test("a folder the engine doesn't share names the folder and where it is shared, never XDG_CACHE_HOME (R7-02)", () => {
    const folder = "/Volumes/cache/keyloom/build/zsa-moonlander";
    const desktop = buildFailureView({ errorCode: "folder_not_shared", folderNotShared: { folder, engine: "Docker Desktop" } }, false);
    expect(desktop).toEqual({ kind: "folder_not_shared", text: `Docker can't see the folder keyloom builds in (${folder}), so the build stopped before it started.`, next: "Add that folder in Docker Desktop's Settings, under Resources > File sharing, then build again.", openApp: "docker_desktop", helpUrl: null });
    expect(buildFailureView({ errorCode: "folder_not_shared", folderNotShared: { folder, engine: "Colima" } }, false)).toMatchObject({ openApp: null, helpUrl: "https://colima.run/docs/faq/#docker-bind-mount-showing-empty", next: expect.stringContaining("Colima's mounts") });
    expect(buildFailureView({ errorCode: "folder_not_shared", folderNotShared: null }, false)).toMatchObject({ openApp: null, text: expect.stringContaining("the folder keyloom builds in, so"), next: "Share that folder with your Docker engine, then build again." });
  });
  test("Docker is Docker's callout, and a failure that may pass keeps Build again", () => {
    expect(buildFailureView({ errorCode: "docker_unavailable" }, false)).toEqual({ kind: "docker" });
    expect(buildFailureView({ errorCode: null }, false)).toEqual({ kind: "may_pass" });
  });
});

describe("restartWaitText (R7-04)", () => {
  test("names the work it waits for, with the, and says the build follows", () => {
    expect(restartWaitText("Colima", ["a lab analysis"])).toBe("Restarts Colima when the lab analysis ends, then builds again.");
    expect(restartWaitText("Docker Desktop", ["a build", "an emulator run", "a keyboard write"])).toBe("Restarts Docker Desktop when the build, the emulator run and the keyboard write end, then builds again.");
    expect(restartWaitText(null, [])).toBe("Restarts Docker when that work ends, then builds again.");
  });
});

describe("buildQuestion", () => {
  test("says what failed and carries the log's newest lines in a fence", () => {
    const text = buildQuestion({ boardName: "Moonlander", error: "The generated firmware doesn't compile: 'KC_NOPE' undeclared", logTail: ["one", "two"] });
    expect(text).toStartWith("My firmware build for the Moonlander failed.");
    expect(text).toContain("keyloom said: The generated firmware doesn't compile: 'KC_NOPE' undeclared");
    expect(text).toEndWith("```\none\ntwo\n```");
  });
  test("a long log keeps its newest lines and fits the chat's 8000 characters", () => {
    const logTail = Array.from({ length: 200 }, (_, i) => `line ${i} ${"x".repeat(200)}`);
    const text = buildQuestion({ boardName: "Glove80", error: null, logTail });
    expect(text.length).toBeLessThanOrEqual(8000);
    expect(text).toContain("line 199");
    expect(text).not.toContain("line 100 ");
    expect(text).toEndWith("```");
  });
  test("one huge log line or a huge error never pushes the whole log out", () => {
    const hugeLine = buildQuestion({ boardName: "Glove80", error: "The build failed.", logTail: ["older", `error: ${"y".repeat(20000)}`] });
    expect(hugeLine.length).toBeLessThanOrEqual(8000);
    expect(hugeLine).toContain("```\nolder\nerror: yyy");
    const hugeError = buildQuestion({ boardName: "Glove80", error: "z".repeat(20000), logTail: ["make: *** [keymap.o] Error 1"] });
    expect(hugeError.length).toBeLessThanOrEqual(8000);
    expect(hugeError).toEndWith("```\nmake: *** [keymap.o] Error 1\n```");
    const hugeName = buildQuestion({ boardName: "b".repeat(20000), error: "z".repeat(20000), logTail: ["make: *** [keymap.o] Error 1"] });
    expect(hugeName.length).toBeLessThanOrEqual(8000);
    expect(hugeName).toEndWith("```\nmake: *** [keymap.o] Error 1\n```");
  });
});

const noop = () => {};
function release(build: Build, over: Partial<Release> = {}): Release {
  return {
    build, flash: null, starting: null, error: null, errorCode: null, errorGeneric: false, showBuild: noop, openingWrite: null, cancelRead: noop, freeCache: noop, cachePrune: { running: false, outcome: null }, needsBoardRevision: false, boardRevision: null, chooseBoardRevision: noop, buildNow: noop, flashNow: noop, retry: noop,
    docker: { readiness: { ok: true, version: "29.0", engine: "Colima", autoStart: true }, unanswered: false, starting: false, problem: null, problemCode: null, linkedFile: null, lastAction: null, start: noop, restart: noop, fixFiles: noop, refresh: noop },
    dockerInstall: { state: null, problem: null, start: noop, cancel: noop }, toolInstall: { state: null, problem: null, start: noop, cancel: noop },
    download: noop, reveal: noop, checkBuild: noop, fileProblem: null, cancelBuild: noop, stoppingBuild: false, buildCancelProblem: null,
    cancelFlash: noop, cancelling: false, cancelNote: null, checkKeyboard: noop, check: { running: false, found: null, problem: null }, openSettings: noop, settingsProblem: null,
    restartAndBuild: noop, engineRestart: { running: false, problem: null, again: true, waitingFor: null, log: [] }, cancelRestartWait: noop, ...over,
  } as Release;
}
function failedStep(errorCode: Build["errorCode"], over: Partial<Build> = {}, releaseOver: Partial<Release> = {}) {
  const build = {
    id: "bld", revisionId: "rev_B", status: "failed", error: "The generated firmware doesn't compile: 'KC_NOPE' undeclared", errorCode, lastBuilt,
    flashPlan: { manual: null, tool: null, canReveal: true }, startedAt: 0, finishedAt: 1, logTail: ["make: *** [keymap.o] Error 1"], artifactPath: null, logPath: "/tmp/x.log", ...over,
  } as Build;
  return renderToStaticMarkup(createElement(ReleaseDialog, {
    token: "t", open: true, onClose: noop, release: release(build, releaseOver), head: { id: "rev_B", summary: "Added a combo" }, boardName: "Moonlander", boardRevisions: [], layoutId: "lay",
    status: { label: "Build failed", tone: "error" } as never, now: 2, onGoBack: async () => {}, onShowLatest: async () => {}, onAskAboutBuild: noop,
  }));
}

describe("the failed build step", () => {
  test("a pending or unreadable write never offers to flash the previous build", () => {
    for (const openingWrite of ["reading", "unavailable"] as const) {
      const html = failedStep(null, { status: "succeeded", error: null }, { openingWrite });
      expect(html).toContain("Verify Moonlander");
      expect(html).not.toContain("Flash to keyboard");
      expect(html).not.toContain("Build firmware");
      expect(html).toContain(openingWrite === "reading" ? "Opening the saved write" : "Try again");
    }
  });

  test("a completed write shows a check and only the logs that exist", () => {
    const flash = { id: "fl_1", buildId: "bld", status: "failed" as const, errorCode: "not_confirmed" as const, error: "No reply", startedAt: 2, finishedAt: 3, instruction: null, note: null, verified: false, logTail: [], checkable: true };
    const html = failedStep(null, { status: "succeeded", error: null, logTail: [] }, { flash });
    expect(html).toContain("Check the keyboard again");
    expect(html).not.toContain("ready to flash");
    expect(html).not.toContain("Waiting for output");
    const withLogs = failedStep(null, { status: "succeeded", error: null }, { flash: { ...flash, logTail: ["Write complete"] } });
    expect(withLogs).toContain("Build log");
    expect(withLogs).toContain("Write complete");
  });

  test("a compile error offers Go back and Ask keyloom, and no Build again", () => {
    const html = failedStep("compile_error");
    expect(html).toContain("Go back to the last version that built");
    expect(html).toContain("Ask keyloom about this build");
    expect(html).toContain("Building it again fails the same way.");
    expect(html).not.toContain("Build again");
  });
  test("a layout keyloom can't write as source offers Go back and Ask keyloom, and no Build again (R7-02)", () => {
    const html = failedStep("source_error", { error: "This layout can't be written as QMK source: layer 9 has no name" });
    expect(html).toContain("Go back to the last version that built");
    expect(html).not.toContain("Build again");
  });
  test("a folder Docker Desktop doesn't share offers Open Docker Desktop and Build again, and no XDG advice (R7-02)", () => {
    // What Docker Desktop's refused mount leaves: its own words, then the probe's failure (probeFailure).
    const error = "Docker Desktop doesn't share /x. Allow that folder under Docker Desktop's Settings > Resources > File sharing, or set XDG_CACHE_HOME to a folder it can see.";
    const logTail = ["docker: Error response from daemon: Mounts denied: ", "The path /x is not shared from the host and is not known to Docker.", `keyloom: build failed: ${error}`];
    const html = failedStep("folder_not_shared", { error, folderNotShared: { folder: "/x", engine: "Docker Desktop" }, logTail });
    expect(html).toContain("Open Docker Desktop");
    expect(html).toContain(">Build again<");
    expect(html).toContain("Ask keyloom about this build");
    expect(html).not.toContain("XDG_CACHE_HOME");
    const colima = failedStep("folder_not_shared", { error, folderNotShared: { folder: "/x", engine: "Colima" } });
    expect(colima).not.toContain("Open Docker Desktop");
    expect(colima).toContain("Open Colima&#x27;s guide to mounts");
    expect(colima).toContain("Build again");
  });
  test("a failure that may pass keeps Build again beside Ask keyloom", () => {
    const html = failedStep(null, { error: "QMK's build failed (exit 2): network" });
    expect(html).toContain("Build again");
    expect(html).toContain("Ask keyloom about this build");
    expect(html).not.toContain("Go back to the last version that built");
  });
});

// PR #315 review: a re-read (after a flash tool's install) that finds the build gone says "Build the firmware again", so the step shows
// Build firmware in place of the old build's flash step.
describe("a build a re-read found gone", () => {
  test("the step offers Build firmware, not the old build's flash", () => {
    const gone = buildReadFailure("not_found");
    const html = failedStep(null, { status: "succeeded", error: null, errorCode: null, artifactPath: "/tmp/x.bin", flashPlan: { manual: null, tool: { name: "zapp", installed: false }, canReveal: true } } as never, { error: gone.text, errorCode: gone.code });
    expect(html).toContain("Build the firmware again");
    expect(html).toContain(">Build firmware<");
    expect(html).toContain("Available once the build succeeds.");
    expect(html).not.toContain("Install zapp");
  });
});

// R9-07: what the prune ended in names the engine's own settings, and a request that failed keeps its code.
describe("Free Docker's build cache: the outcomes", () => {
  const error = "Docker ran out of disk space. Free its build cache with `docker builder prune`, or raise its disk limit, then build again.";
  test("an empty cache on Docker Desktop offers Open Docker Desktop, where the disk limit is", () => {
    const desktop = cachePruneOutcome({ ok: true, freed: "0B" }, "Docker Desktop");
    expect(desktop.again).toBe(false);
    expect(desktop.openApp).toBe("docker_desktop");
    expect(desktop.text).toContain("Docker Desktop's Settings, under Resources");
    const html = failedStep("disk_full", { error }, { cachePrune: { running: false, outcome: desktop } });
    expect(html).toContain("Open Docker Desktop");
    expect(html).toContain(">Build again<");
    // Colima's limit is set when it starts, which keyloom doesn't do for the person; the words stay general and no app button shows.
    const colima = cachePruneOutcome({ ok: true, freed: "0B" }, "Colima");
    expect(colima.openApp).toBeUndefined();
    expect(failedStep("disk_full", { error }, { cachePrune: { running: false, outcome: colima } })).not.toContain("Open Docker Desktop");
    expect(cachePruneOutcome({ ok: false, reason: "Docker couldn't free its build cache: x." }, "Docker Desktop").openApp).toBe("docker_desktop");
  });
  test("a request that failed with an exception keeps the prune button and offers the log, not \"make room another way\"", () => {
    const internal = cachePruneOutcome({ ok: false, failure: { message: "keyloom hit a problem it didn't expect. The details are in keyloom's log.", code: "internal" } });
    expect(internal).toMatchObject({ again: true, text: "keyloom hit a problem it didn't expect. The details are in keyloom's log." });
    expect(internal.text).not.toContain("Make room");
    const html = failedStep("disk_full", { error }, { cachePrune: { running: false, outcome: internal } });
    expect(html).toContain("Free Docker&#x27;s build cache");
    // Show keyloom's log renders once it has read where the log is, which a static render doesn't reach; UnexpectedWayOut adds it for `internal`.
    expect(html).toContain("Restart keyloom");
  });
  test("an answer this page can't read drops the prune button for Restart keyloom", () => {
    const unreadable = cachePruneOutcome({ ok: false, failure: { message: "keyloom sent an answer this page can't read.", code: "unreadable" } });
    expect(unreadable.again).toBe(false);
    const html = failedStep("disk_full", { error }, { cachePrune: { running: false, outcome: unreadable } });
    expect(html).not.toContain("Free Docker&#x27;s build cache<");
    expect(html).toContain("Restart keyloom");
  });
  test("a route's own refusal is said in its words with the ways to make room", () => {
    expect(cachePruneOutcome({ ok: false, failure: { message: "This keyloom can't free Docker's build cache.", code: "prune_unavailable" } })).toMatchObject({ again: false, text: expect.stringContaining("Make room in Docker's disk another way") });
  });
});

// R8-04: a full Docker disk fills again on the next build, so the step frees Docker's build cache first, then builds again.
describe("a build that ran out of Docker's disk", () => {
  const error = "Docker ran out of disk space. Free its build cache with `docker builder prune`, or raise its disk limit, then build again.";
  test("offers Free Docker's build cache, says the next build takes longer, and never shows the command or Ask keyloom", () => {
    expect(buildFailureView({ errorCode: "disk_full" }, false)).toMatchObject({ kind: "disk_full", next: expect.stringContaining("the next build takes longer") });
    const html = failedStep("disk_full", { error, logTail: ["cp: write error: No space left on device", `keyloom: build failed: ${error}`] });
    expect(html).toContain("Docker ran out of disk space, so the build stopped.");
    expect(html).toContain("Free Docker&#x27;s build cache");
    expect(html).toContain(">Build again<");
    expect(html).not.toContain("docker builder prune");
    expect(html).not.toContain("Ask keyloom about this build");
  });
  test("after a prune, Build again is the way on and the button goes; a refusal that can pass keeps it", () => {
    const freed = cachePruneOutcome({ ok: true, freed: "1.2GB" });
    expect(freed).toEqual({ text: "Freed 1.2GB of Docker's build cache. Build again to continue; it takes longer this time.", again: false });
    const after = failedStep("disk_full", { error }, { cachePrune: { running: false, outcome: freed } });
    expect(after).not.toContain("Free Docker&#x27;s build cache<");
    expect(after).toContain('class="button button-primary">Build again<');
    expect(after).toContain("Freed 1.2GB");
    // Nothing to free says what else makes room, and building is still the way on once it has.
    expect(cachePruneOutcome({ ok: true, freed: "0B" })).toMatchObject({ again: false, text: expect.stringContaining("already empty") });
    expect(cachePruneOutcome({ ok: true, freed: null }).text).toBe("Docker freed its build cache. Build again to continue; it takes longer this time.");
    // A running build or flash, or a Docker start, ends by itself: the button stays with the reason.
    expect(cachePruneOutcome({ ok: false, code: "build_running", reason: "keyloom is running a build. Free Docker's build cache once it has finished." })).toMatchObject({ again: true });
    expect(cachePruneOutcome({ ok: false, code: "engine_busy", reason: "keyloom is starting Docker. Free Docker's build cache once that has finished." })).toMatchObject({ again: true });
    // The step's one button is Free Docker's build cache, so no words promise a Try again.
    expect(cachePruneOutcome({ ok: false, unreachable: true })).toEqual({ again: true, text: "keyloom didn't answer, so Docker's build cache may not have been freed. Free Docker's build cache again." });
    // Docker's own failure would fail again, so the button goes and Build again stays.
    expect(cachePruneOutcome({ ok: false, reason: "Docker couldn't free its build cache: `daemon` error" })).toMatchObject({ again: false, text: expect.not.stringContaining("`") });
    // R9-07: a stopped daemon only needs starting, and Build again starts it.
    expect(cachePruneOutcome({ ok: false, code: "docker_unavailable", reason: "Docker couldn't free its build cache: Cannot connect to the Docker daemon." })).toEqual({ again: false, text: "Docker isn't running, so its build cache wasn't freed. Build again starts Docker." });
    const refused = failedStep("disk_full", { error }, { cachePrune: { running: false, outcome: cachePruneOutcome({ ok: false, code: "build_running", reason: "A build runs." }) } });
    expect(refused).toContain("Free Docker&#x27;s build cache");
    expect(refused).toContain("A build runs.");
  });
});

// R8-03, R8-12: the dialog's own error keeps its code, so an answer no screen planned for gets Restart keyloom, and a file that is gone
// gets Build again, never a Try again that fails the same way.
describe("the dialog's error", () => {
  const withError = (errorCode: string | null, error = "keyloom hit a problem it didn't expect. The details are in keyloom's log.", errorGeneric = false) =>
    failedStep(null, { status: "succeeded", error: null }, { error, errorCode, errorGeneric });
  test("a server fault gets Try again and Restart keyloom; a missing route or an unreadable answer gets Restart keyloom alone", () => {
    const internal = withError("internal");
    expect(internal).toContain("Try again");
    expect(internal).toContain("Restart keyloom");
    for (const code of ["not_found", "unreadable"]) {
      const html = withError(code, "keyloom sent an answer this page can't read.", code === "not_found");
      expect(html).toContain("Restart keyloom");
      expect(html).not.toContain("Try again");
    }
    // A build whose layout was deleted elsewhere (the route's own not_found) gets its words and Restart keyloom alone (D-540).
    const gone = withError("not_found", LAYOUT_GONE);
    expect(gone).toContain("keyloom no longer has this layout.");
    expect(gone).toContain("Restart keyloom");
    expect(gone).not.toContain("Try again");
    // Any other refusal keeps its own sentence and Try again.
    expect(withError("usage", "flash flash_1 is already in progress; wait for it to finish")).toContain("Try again");
  });
  test("a build whose file is gone offers Build again, never Try again or the file's path", () => {
    const html = withError("build_file_gone", "build bld's file /Users/x/.cache/keyloom/bld.bin is gone; build it again");
    expect(html).toContain("This build&#x27;s firmware file is gone, so keyloom can&#x27;t flash it.");
    expect(html).toContain("Build again");
    expect(html).not.toContain("Try again");
    expect(html).not.toContain("/Users/x");
    // Flashing the same build again fails the same way, so its button waits for the new build.
    expect(html).not.toContain("Flash to keyboard");
    expect(html).toContain("Available once you build again.");
    // An earlier flash of the same build that failed keeps no Try again that would flash the missing file (PR #306 CodeRabbit).
    const earlier = { id: "fl_1", buildId: "bld", status: "failed", error: "zapp exited with code 1", startedAt: 0, finishedAt: 1, instruction: null, note: null, verified: false, logTail: [], errorCode: null };
    const again = failedStep(null, { status: "succeeded", error: null }, { error: "gone", errorCode: "build_file_gone", flash: earlier as never });
    expect(again).toContain("Available once you build again.");
    expect(again).not.toContain("zapp exited");
    expect(again).not.toContain(">Try again<");
  });
});

// PR #306 review: the dialog opened on a sync's failed build that it then couldn't read. Its words name only the buttons it has.
describe("a failed read of the sync's build", () => {
  test("a build that is gone points at Build firmware, with no Try again or Restart keyloom that can't bring it back", () => {
    const gone = syncBuildReadFailure("not_found");
    expect(gone.text).toBe("The build that failed is no longer there, so keyloom can't show it. Build the firmware again to put this layout on the keyboard.");
    const html = failedStep(null, {}, { build: null, error: gone.text, errorCode: gone.code });
    expect(html).toContain("no longer there");
    expect(html).toContain(">Build firmware<");
    expect(html).not.toContain("Try again");
    expect(html).not.toContain("Restart keyloom");
  });
  test("any other failure keeps its code and names only the buttons that code gets", () => {
    for (const code of [null, "unreachable", "internal"]) {
      const failed = syncBuildReadFailure(code);
      expect(failed).toEqual({ code, text: "keyloom couldn't read the build that failed. Try again to read it, or build the firmware again." });
      expect(failedStep(null, {}, { build: null, error: failed.text, errorCode: failed.code })).toContain(">Try again<");
    }
    // keyloom's catch-all is not a build that is gone: Restart keyloom, and Build firmware.
    const mismatch = syncBuildReadFailure("not_found", true);
    expect(mismatch).toMatchObject({ code: "not_found", generic: true });
    const mismatchHtml = failedStep(null, {}, { build: null, error: mismatch.text, errorCode: mismatch.code, errorGeneric: true });
    expect(mismatchHtml).toContain("Restart keyloom");
    expect(mismatchHtml).not.toContain("Try again");
    const unreadable = syncBuildReadFailure("unreadable");
    expect(unreadable.text).toBe("keyloom couldn't read the build that failed. Build the firmware again, or restart keyloom.");
    const html = failedStep(null, {}, { build: null, error: unreadable.text, errorCode: unreadable.code });
    expect(html).not.toContain("Try again");
    expect(html).toContain("Restart keyloom");
    expect(html).toContain(">Build firmware<");
  });
});

// R8-01: the dialog opens on a sync's failed build only where it says more than what is on screen.
describe("mayShowBuild", () => {
  test("a later write can open on the same build, but cannot replace a newer write or an active one", () => {
    const build = { id: "b", status: "succeeded", startedAt: 1 } as const;
    const flash = { id: "f", startedAt: 2 };
    const shown = { build, flash, flashActive: false };
    const next = { id: "g", startedAt: 3 };
    expect(mayShowBuild(shown, build, next)).toBe(true);
    expect(mayShowBuild(shown, build, flash)).toBe(false);
    expect(mayShowBuild({ ...shown, flash: next }, build, flash)).toBe(false);
    expect(mayShowBuild({ ...shown, flashActive: true }, build, next)).toBe(false);
    expect(mayShowBuild(shown, { id: "earlier", startedAt: 0 }, next)).toBe(false);
  });

  const at = (id: string, startedAt: number, status: "running" | "succeeded" | "failed" = "failed") => ({ id, startedAt, status });
  test("an empty dialog, or an older build, gives way to the sync's failed build", () => {
    expect(mayShowBuild({ build: null, flashActive: false }, { id: "b2" })).toBe(true);
    expect(mayShowBuild({ build: at("b1", 1), flashActive: false }, at("b2", 2))).toBe(true);
  });
  test("a running build, a flash under way, the same build or a newer one stays", () => {
    expect(mayShowBuild({ build: at("b1", 1, "running"), flashActive: false }, { id: "b2" })).toBe(false);
    expect(mayShowBuild({ build: at("b1", 1, "succeeded"), flashActive: true }, { id: "b2" })).toBe(false);
    expect(mayShowBuild({ build: at("b2", 2), flashActive: false }, at("b2", 2))).toBe(false);
    expect(mayShowBuild({ build: at("b3", 3, "succeeded"), flashActive: false }, at("b2", 2))).toBe(false);
  });
});

// R6-09, R6-17: a stale shared folder or a stuck container fails every build until the engine restarts.
describe("a build the engine's own state stopped", () => {
  const stale = "Docker still sees an old or missing copy of keymap.c after 30 s. This is a stale shared folder (Colima's sshfs mount); restart it with `colima restart`, or move XDG_CACHE_HOME to a folder it shares reliably, then build again.";
  test("a stale mount offers Restart Colima and build again, never the terminal advice or Build again", () => {
    const html = failedStep("stale_mount", { error: stale, restartEngine: "Colima", logTail: ["keyloom: the container sees a different copy of keymap.c; checking again", `keyloom: build failed: ${stale}`] });
    expect(html).toContain("Restart Colima and build again");
    expect(html).toContain("Docker kept showing the build an old copy of the files keyloom wrote");
    expect(html).not.toContain("XDG_CACHE_HOME");
    expect(html).not.toContain("colima restart");
    expect(html).not.toContain(">Build again<");
    expect(html).toContain("checking again");
  });
  test("a stuck container names the Mac app keyloom restarts", () => {
    const view = buildFailureView({ errorCode: "stuck_container", lastBuilt: null, restartEngine: "Docker Desktop" }, false);
    expect(view).toEqual({ kind: "restart_engine", text: expect.stringContaining("earlier keyloom left running"), next: expect.stringContaining("Restarting Docker Desktop clears this."), button: "Restart Docker Desktop and build again", busy: "Restarting Docker Desktop…", command: null });
  });
  // R11-10: on Linux keyloom restarts no engine but Colima, and the step said "Restart it" with nothing to press.
  test("on Linux, an engine keyloom can't restart is named with the line that restarts it", () => {
    const service = buildFailureView({ errorCode: "stale_mount", lastBuilt: null, restartEngine: null }, false, false, { linux: true, engine: "Docker", systemService: true });
    if (service.kind !== "restart_engine") throw new Error("expected restart_engine");
    expect(service.next).toStartWith("Restarting the Docker service clears this.");
    expect(service.next).not.toContain("Restart it, then");
    expect(service).toMatchObject({ button: null, command: "sudo systemctl restart docker" });
    expect(buildFailureView({ errorCode: "stale_mount", lastBuilt: null, restartEngine: null }, false, false, { linux: true, engine: "Docker Desktop" }))
      .toMatchObject({ command: "systemctl --user restart docker-desktop", next: expect.stringContaining("Restarting Docker Desktop clears this") });
    // A Mac, or Colima on Linux, keeps the restart button keyloom runs.
    expect(buildFailureView({ errorCode: "stale_mount", lastBuilt: null, restartEngine: "Colima" }, false, false, { linux: true, engine: "Colima" })).toMatchObject({ command: null, button: "Restart Colima and build again" });
    expect(buildFailureView({ errorCode: "stale_mount", lastBuilt: null, restartEngine: null }, false)).toMatchObject({ command: null });
  });

  // PR #318 review: Podman, rootless Docker, Lima, a remote context or an engine keyloom can't name all read as not the system service, and
  // `sudo systemctl restart docker` restarts nothing they use, or the wrong daemon.
  test("on Linux, the root command is only for the system Docker service readiness found; any other engine is named with no command", () => {
    const linux = (engine: string | null, systemService?: boolean) =>
      buildFailureView({ errorCode: "stale_mount", lastBuilt: null, restartEngine: null }, false, false, { linux: true, engine, ...(systemService === undefined ? {} : { systemService }) });
    for (const engine of ["Podman Desktop", "Rancher Desktop"]) {
      const view = linux(engine);
      expect(view).toMatchObject({ kind: "restart_engine", button: null, command: null });
      if (view.kind !== "restart_engine") throw new Error("expected restart_engine");
      expect(view.next).toContain(`Restart ${engine} the way you started it, then build again.`);
      expect(view.next).not.toContain("Docker service");
    }
    for (const view of [linux("Docker"), linux("Docker", false), linux(null)]) {
      expect(view).toMatchObject({ kind: "restart_engine", button: null, command: null });
      if (view.kind !== "restart_engine") throw new Error("expected restart_engine");
      expect(view.next).toBe("Restarting your Docker engine clears this, and keyloom doesn't restart it on Linux yet. Restart it the way you started it, then build again.");
    }
  });

  // R12-06: keyloom chooses not to restart these yet (D-563, no hardware evidence), so the words never say it can't.
  test("on Linux, an engine keyloom doesn't restart says it doesn't yet, never that it can't", () => {
    const linux = (engine: string | null) => buildFailureView({ errorCode: "stuck_container", lastBuilt: null, restartEngine: null }, false, false, { linux: true, engine });
    const desktop = linux("Docker Desktop");
    if (desktop.kind !== "restart_engine") throw new Error("expected restart_engine");
    expect(desktop.next).toBe("Restarting Docker Desktop clears this, and keyloom doesn't restart Docker Desktop on Linux yet. Run this in a terminal, then build again. It stops anything else Docker Desktop is running.");
    const podman = linux("Podman Desktop");
    if (podman.kind !== "restart_engine") throw new Error("expected restart_engine");
    expect(podman.next).toStartWith("Restarting Podman Desktop clears this, and keyloom doesn't restart Podman Desktop on Linux yet.");
    for (const view of [desktop, podman, linux(null)]) if (view.kind === "restart_engine") expect(view.next).not.toContain("can't restart");
  });

  test("the page tells a Linux browser from its user agent, never from the runtime that renders it", () => {
    expect(linuxBrowser("Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36")).toBe(true);
    expect(linuxBrowser("Mozilla/5.0 (X11; Ubuntu; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0")).toBe(true);
    expect(linuxBrowser("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko)")).toBe(false);
    expect(linuxBrowser("Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36")).toBe(false);
    // Bun's own user agent, as a server-side render in a test sees it on a Linux CI runner.
    expect(linuxBrowser("Bun/1.3.14")).toBe(false);
  });

  test("an engine keyloom can't restart says so and keeps Build again", () => {
    const html = failedStep("stale_mount", { error: stale, restartEngine: null });
    expect(html).toContain("Restarting your Docker engine clears this.");
    expect(html).toContain("Build again");
    expect(html).not.toContain("and build again</button>");
  });
  test("a restart waiting for work says what it waits for, offers Cancel restart, and no restart button (R7-04)", () => {
    const html = failedStep("stale_mount", { error: stale, restartEngine: "Colima" }, { engineRestart: { running: false, problem: null, again: true, waitingFor: ["a lab analysis"], log: [] } });
    expect(html).toContain("Restarts Colima when the lab analysis ends, then builds again.");
    expect(html).toContain("Cancel restart");
    expect(html).not.toContain("Restart Colima and build again");
  });
  test("a running restart shows its progress in the log tail (R7-04)", () => {
    const html = failedStep("stale_mount", { error: stale, restartEngine: "Colima" }, { engineRestart: { running: true, problem: null, again: true, waitingFor: null, log: ["keyloom: stopping Colima so it starts from scratch"] } });
    expect(html).toContain("Restarting Colima…");
    expect(html).toContain("keyloom: stopping Colima so it starts from scratch");
  });
  test("a restart that left a Mac app down offers the Docker callout's button (R7-03)", () => {
    const down = { ok: false as const, problem: "daemon-down" as const, reason: "Docker isn't answering.", engine: "Docker Desktop", canStart: true, autoStart: true, install: null, access: null, restartEngine: null, alternatives: [], engineAction: null };
    const html = failedStep("stale_mount", { error: stale, restartEngine: "Docker Desktop" }, {
      engineRestart: { running: false, problem: "Docker Desktop didn't come back.", again: false, waitingFor: null, log: [] },
      docker: { readiness: down, unanswered: false, starting: false, problem: null, problemCode: null, linkedFile: null, lastAction: null, start: noop, restart: noop, fixFiles: noop, refresh: noop },
    });
    expect(html).toContain("Build again starts Docker Desktop if it isn&#x27;t running.");
    expect(html).toContain("Start it now");
  });
  test("a restart refused while a build runs keeps the button with its reason; one that failed shows why and Build again", () => {
    const busy = failedStep("stale_mount", { error: stale, restartEngine: "Colima" }, { engineRestart: { running: false, problem: "keyloom is running a build, and restarting Docker now would stop it. Restart Docker once that has finished.", again: true, waitingFor: null, log: [] } });
    expect(busy).toContain("Restart Colima and build again");
    expect(busy).toContain("restarting Docker now would stop it");
    const failed = failedStep("stale_mount", { error: stale, restartEngine: "Colima" }, { engineRestart: { running: false, problem: "Colima didn't start: exit 1", again: false, waitingFor: null, log: [] } });
    expect(failed).not.toContain("Restart Colima and build again");
    expect(failed).toContain("Colima didn&#x27;t start");
    expect(failed).toContain("Build again");
    // The words match the button left: no "Restarting Colima clears this" beside a Build again that hits the same state (PR #297 review).
    // Build again starts the engine itself, so the words point at it, never at a terminal (R7-03).
    expect(failed).toContain("keyloom couldn&#x27;t restart Colima. Build again starts Colima if it isn&#x27;t running.");
    expect(failed).not.toContain("yourself");
    expect(failed).not.toContain("Restarting Colima clears this");
  });
});

describe("a refused Go back", () => {
  test("a request that never reached keyloom, or a server fault, keeps the button so it can be asked again", () => {
    expect(goBackProblem(new ApiError(0, "keyloom isn't answering.", { code: "unreachable" }), "bld")).toMatchObject({ retry: true, next: null, buildId: "bld" });
    expect(goBackProblem(new ApiError(500, "Internal error"), "bld")).toMatchObject({ retry: true });
  });
  test("a refusal about the revision itself hides the button, and a stale head offers the latest version", () => {
    expect(goBackProblem(new ApiError(409, "The rules refuse it.", { code: "invalid_change" }), "bld")).toMatchObject({ retry: false, next: null, text: "The rules refuse it." });
    expect(goBackProblem(new ApiError(409, "stale", { code: "stale_base" }), "bld")).toMatchObject({ retry: false, next: "reload" });
  });
  test("a refusal shows only on the build it was refused on", () => {
    const problem = goBackProblem(new ApiError(409, "The rules refuse it.", { code: "invalid_change" }), "bld_1");
    expect(shownGoBackProblem(problem, "bld_1")).toBe(problem);
    expect(shownGoBackProblem(problem, "bld_2")).toBeNull();
  });
});

describe("the line after a Go back", () => {
  const wentBack = { summary: "Moved Escape to the thumb", buildId: "bld_1", fromHead: "rev_B", toHead: "rev_C" };
  test("shows on the revision the Go back made, before a new build", () => {
    expect(wentBackSummary(wentBack, "bld_1", "rev_C")).toBe("Moved Escape to the thumb");
  });
  test("goes once the layout is edited again, or a new build runs, or the new head isn't read yet", () => {
    expect(wentBackSummary(wentBack, "bld_1", "rev_D")).toBeNull();
    expect(wentBackSummary(wentBack, "bld_2", "rev_C")).toBeNull();
    expect(wentBackSummary({ ...wentBack, toHead: null }, "bld_1", "rev_B")).toBeNull();
  });
});
