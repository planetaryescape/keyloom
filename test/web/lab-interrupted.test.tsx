import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { LabStage } from "../../src/web/lab/LabScreens.tsx";
import type { Lab } from "../../src/web/lab/useLab.ts";
import { labApplyFailure, labCancelCode, labFixClosed, labFixes, labProblemCode, labProblemText } from "../../src/web/lab/lab-words.ts";
import { ApiError, UNREACHABLE } from "../../src/web/api.ts";
import { INTERNAL_WORDS, NOT_FOUND_WORDS, UNREADABLE_WORDS } from "../../src/web/shell/unexpected.ts";

const fixes = { onSync: () => {}, onOpenRelease: () => {}, onOpenInputMonitoring: () => {} };
const baseLab = (over: Partial<Lab>): Lab => ({
  token: "t", phase: { kind: "start" }, passages: [], canRecord: { ok: true, why: null }, sessions: [], problem: null, problemCode: null, loadFailed: false, reload: () => {},
  startPending: false, discardPending: false, deleting: null, start: async () => {}, retry: async () => {}, stop: async () => {}, cancel: async () => {},
  showSession: async () => {}, remove: async () => {}, openFinding: () => {}, tryFix: () => {}, again: () => {}, readAgain: null, ...over,
});

test("a focused exercise only preselects a passage and explains a missing exercise", () => {
  const starter = { id: "starter", title: "Starter", why: "Try several keys", text: "starter" };
  const rolls = { id: "home-row-rolls", title: "Home row rolls", why: "Try one hand", text: "asas" };
  const show = (offered: boolean) => renderToStaticMarkup(<LabStage lab={baseLab({ passages: offered ? [starter, rolls] : [starter] })} initialPassage="home-row-rolls" boardName="Corne" phone={false} onClose={() => {}} onType={() => {}} fixes={fixes} />);
  const present = show(true);
  expect(present).toMatch(/<input[^>]*(?:checked=""[^>]*value="home-row-rolls"|value="home-row-rolls"[^>]*checked="")/);
  expect(present).toContain("Start listening");
  expect(present).toContain("Your recording stays on this computer");
  expect(present).not.toContain("Choose another passage");
  expect(show(false)).toContain("Choose another passage");
});

for (const phone of [false, true]) {
  test(`saved incomplete recording remains visible on ${phone ? "phone" : "desktop"}`, () => {
    const lab = baseLab({ problem: "This recording is incomplete. Start a new recording; the partial recording is still saved." });
    const html = renderToStaticMarkup(<LabStage lab={lab} boardName="Moonlander" phone={phone} onClose={() => {}} onType={() => {}} fixes={fixes} />);
    expect(html).toContain('role="alert"');
    expect(html).toContain("This recording is incomplete.");
    expect(html).toContain("partial recording is still saved");
    if (phone) expect(html).not.toContain("Start listening");
    else expect(html).toContain("Start listening");
  });
}

test("a keyboard whose firmware can't stream offers Sync now and Build and flash beside the problem (R1-19)", () => {
  expect(labFixes("needs_sync", false).map((f) => f.label)).toEqual(["Sync now", "Build and flash…"]);
  expect(labFixes("usage", false)).toEqual([]);
  const html = renderToStaticMarkup(<LabStage lab={baseLab({ problem: "the connected ZSA keyboard isn't running a keyloom build", problemCode: "needs_sync" })} boardName="Moonlander" phone={false} onClose={() => {}} onType={() => {}} fixes={fixes} />);
  expect(html).toContain("Sync now");
  expect(html).toContain("Build and flash…");
});

test("a lab that failed to load says so with Try again (R1-28)", () => {
  expect(labFixes(null, true)).toEqual([{ id: "reload", label: "Try again" }]);
  const html = renderToStaticMarkup(<LabStage lab={baseLab({ problem: "keyloom couldn't load the typing lab.", loadFailed: true })} boardName="Moonlander" phone={false} onClose={() => {}} onType={() => {}} fixes={fixes} />);
  expect(html).toContain("Try again");
});

test("firmware keyloom didn't build offers Build and flash only, never a Sync now that would be refused (R1-19)", () => {
  expect(labFixes("foreign_firmware", false)).toEqual([{ id: "open_release", label: "Build and flash…" }]);
  const html = renderToStaticMarkup(<LabStage lab={baseLab({ problem: "the connected ZSA keyboard isn't running a keyloom build", problemCode: "foreign_firmware" })} boardName="Moonlander" phone={false} onClose={() => {}} onType={() => {}} fixes={fixes} />);
  expect(html).toContain("Build and flash…");
  expect(html).not.toContain("Sync now");
});

test("macOS's refusal opens Input Monitoring and offers Try again, in the page's own words (R3-09)", () => {
  expect(labFixes("permission_input_monitoring", false).map((f) => f.label)).toEqual(["Open Input Monitoring settings", "Try again"]);
  const server = "macOS didn't let keyloom read the keyboard. Allow keyloom in System Settings > Privacy & Security > Input Monitoring, then try again.";
  const html = renderToStaticMarkup(<LabStage lab={baseLab({ problem: server, problemCode: "permission_input_monitoring" })} boardName="Moonlander" phone={false} onClose={() => {}} onType={() => {}} fixes={fixes} />);
  expect(html).toContain("Open Input Monitoring settings");
  expect(html).not.toContain("System Settings &gt;");
});

test("a failed Apply of a lab fix says why and how to go on (R3-02)", () => {
  expect(labApplyFailure({ code: "stale_base", message: "x" }).next).toBe("again");
  expect(labApplyFailure({ code: "validation_failed", message: "x" }).next).toBe("again");
  expect(labApplyFailure({ message: "Failed to fetch" })).toEqual({ text: "keyloom couldn't apply this fix. Failed to fetch", next: "retry" });
  // The server's sentence names a change-set ID; a fix that is no longer proposed fails the same way every time, so the way on is Type again.
  const closed = labApplyFailure({ code: "not_open", message: "change set cs_1 is applied, not proposed" });
  expect(closed.next).toBe("again");
  expect(closed.text).not.toContain("cs_1");
  expect(labApplyFailure({ code: "usage", message: "x" }).next).toBe("again");
  // R9-05: an exception keeps Try again and adds Restart keyloom with the log; an answer that fails the same way gets Restart keyloom only.
  expect(labApplyFailure({ code: "internal", message: "keyloom hit a problem it didn't expect." })).toMatchObject({ next: "retry", failure: { code: "internal" } });
  expect(labApplyFailure({ code: "unreadable", message: "x" }).next).toBe("restart");
  expect(labApplyFailure({ code: "not_found", message: "x", generic: true }).next).toBe("restart");
});

test("a past session's fix that is no longer proposed says why instead of offering Apply", () => {
  expect(labFixClosed("proposed")).toBeNull();
  for (const status of ["applied", "superseded", "rejected"] as const) expect(labFixClosed(status)).toContain("Type again");
  expect(labFixClosed("applied")).toContain("applied already");
});

test("a keyboard connection that stopped answering offers Try again, which gets a new one (R4-03)", () => {
  expect(labFixes("connection_lost", false)).toEqual([{ id: "retry", label: "Try again" }]);
});

test("a connection only a restart clears offers Restart keyloom, never Try again (R5-15)", () => {
  expect(labFixes("restart_required", false)).toEqual([{ id: "restart", label: "Restart keyloom" }]);
  expect(labProblemText("restart_required", "Quit keyloom and open it again, then try again.")).toContain("only restarting keyloom clears it");
  const html = renderToStaticMarkup(<LabStage lab={baseLab({ problem: "stuck", problemCode: "restart_required" })} boardName="Moonlander" phone={false} onClose={() => {}} onType={() => {}} fixes={fixes} />);
  // Rendered before the server says how keyloom was started: the button waits for that answer.
  expect(html).toContain("Restart keyloom");
  expect(html).not.toContain("Try again");
});

test("an incomplete recording in Earlier sessions says why it can't be read and is no button; a whole one opens (R4-14)", () => {
  const session = (id: string, incomplete: boolean) => ({ id, layoutId: "lay", passageId: "p", startedAt: 1, endedAt: 60_001, eventCount: 3, analysed: false, warnings: [], incomplete });
  const html = renderToStaticMarkup(<LabStage lab={baseLab({ sessions: [session("a", true), session("b", false)] })} boardName="Moonlander" phone={false} onClose={() => {}} onType={() => {}} fixes={fixes} />);
  expect(html).toContain("incomplete, so it can&#x27;t be read");
  expect(html).toMatch(/<span class="lab-past-row" data-incomplete="true" tabindex="-1">/);
  expect(html).toMatch(/<button type="button" class="lab-past-row">/);
});

test("a read-out Docker stopped shows the Docker callout, never \"internal error\" (R6-02)", () => {
  const html = renderToStaticMarkup(<LabStage lab={baseLab({ problem: "Docker is not on this computer.", problemCode: "docker_unavailable", readAgain: () => undefined })} boardName="Moonlander" phone={false} onClose={() => {}} onType={() => {}} fixes={fixes} />);
  expect(html).toContain("in Docker, and Docker isn&#x27;t ready on this computer. Your recording is saved.");
  expect(html).not.toContain("internal error");
  // No Try again: the callout's own Install or Start is the way on, and Read it again appears once Docker answers.
  expect(html).not.toContain("Try again");
});

test("any other replay failure says so in words, keeps the recording, and offers Read it again (R6-02)", () => {
  expect(labFixes("replay_failed", false)).toEqual([{ id: "read_again", label: "Read it again" }]);
  expect(labProblemText("replay_failed", "The firmware replay stopped with an error. The details are in keyloom's log.")).toBe("keyloom couldn't play your recording back through the board's firmware. The details are in keyloom's log. Your recording is saved.");
  const html = renderToStaticMarkup(<LabStage lab={baseLab({ problem: "the emulator image didn't download", problemCode: "replay_failed", readAgain: () => undefined })} boardName="Moonlander" phone={false} onClose={() => {}} onType={() => {}} fixes={fixes} />);
  expect(html).toContain("Read it again");
  // With no session to read again, the button would do nothing, so it isn't offered.
  const none = renderToStaticMarkup(<LabStage lab={baseLab({ problem: "x", problemCode: "replay_failed" })} boardName="Moonlander" phone={false} onClose={() => {}} onType={() => {}} fixes={fixes} />);
  expect(none).not.toContain("Read it again");
});

test("a Cancel that failed, or a start refused because a recording runs, offers to stop and discard that recording, never Try again (R6-20)", () => {
  for (const code of ["cancel_failed", "recording_running"]) expect(labFixes(code, false)).toEqual([{ id: "stop_recording", label: "Stop and discard that recording" }]);
  // Another app holding the keyboard is not a recording keyloom can stop: it keeps Try again.
  expect(labFixes("busy", false)).toEqual([{ id: "retry", label: "Try again" }]);
  expect(labProblemText("cancel_failed", "The server didn't answer.")).toBe("keyloom couldn't stop listening, so it may still be recording your keyboard. The server didn't answer. Stopping it discards what it heard.");
  // The stop is the cancel route, which keeps nothing; the words say so before the press (D-528).
  expect(labProblemText("recording_running", "A recording is already running. Stop it first.")).toContain("nothing from it is saved");
  const html = renderToStaticMarkup(<LabStage lab={baseLab({ problem: "A recording is already running. Stop it first.", problemCode: "recording_running" })} boardName="Moonlander" phone={false} onClose={() => {}} onType={() => {}} fixes={fixes} />);
  expect(html).toContain("Stop and discard that recording");
  expect(html).not.toContain("Try again");
});

test("no keyboard to listen to says to plug it in, with Try again (R7-07)", () => {
  expect(labFixes("not_connected", false)).toEqual([{ id: "retry", label: "Try again" }]);
  const text = labProblemText("not_connected", "no ZSA keyboard is connected", "Moonlander");
  expect(text).toBe("keyloom can't find your Moonlander. Plug it into this computer with a USB cable, then try again.");
  const html = renderToStaticMarkup(<LabStage lab={baseLab({ problem: "no ZSA keyboard is connected", problemCode: "not_connected" })} boardName="Moonlander" phone={false} onClose={() => {}} onType={() => {}} fixes={fixes} />);
  expect(html).toContain("Plug it into this computer");
  expect(html).toContain("Try again");
  expect(html).not.toContain("no ZSA keyboard is connected");
});

test("a computer that refused the keyboard says so with the platform's step and Try again (R7-07)", () => {
  expect(labFixes("permission_denied", false)).toEqual([{ id: "retry", label: "Try again" }]);
  expect(labProblemText("permission_denied", "Join the group owning the port, log out and back in, then try again.", "Corne"))
    .toBe("Your computer didn't let keyloom read your Corne. Join the group owning the port, log out and back in, then try again.");
});

test("a Stop after another tab ended the recording says the passage was lost and offers Start listening again (R7-07)", () => {
  expect(labFixes("not_recording", false)).toEqual([{ id: "retry", label: "Start listening again" }]);
  expect(labProblemText("not_recording", "No recording is running.")).toContain("the passage you typed was lost");
  const html = renderToStaticMarkup(<LabStage lab={baseLab({ problem: "No recording is running.", problemCode: "not_recording" })} boardName="Moonlander" phone={false} onClose={() => {}} onType={() => {}} fixes={fixes} />);
  expect(html).toContain("Start listening again");
});

test("a lab failure no screen planned for offers Restart keyloom, never a bare \"internal error\" (R7-01)", () => {
  expect(labFixes("internal", false)).toEqual([{ id: "restart", label: "Restart keyloom" }]);
  expect(labFixes("unreadable", false)).toEqual([{ id: "restart", label: "Restart keyloom" }]);
  const html = renderToStaticMarkup(<LabStage lab={baseLab({ problem: "keyloom hit a problem it didn't expect. The details are in keyloom's log.", problemCode: "internal" })} boardName="Moonlander" phone={false} onClose={() => {}} onType={() => {}} fixes={fixes} />);
  expect(html).toContain("Restart keyloom");
  expect(html).not.toContain("internal error");
  // A list keyloom can't read the same way again gets the restart, not a Try again; any other failed load keeps Try again.
  expect(labFixes("unreadable", true)).toEqual([{ id: "restart", label: "Restart keyloom" }]);
  expect(labFixes("internal", true)).toEqual([{ id: "reload", label: "Try again" }]);
});

test("a session another tab deleted reads the sessions again, and the load failure keeps its own sentence", () => {
  expect(labFixes("not_found", false)).toEqual([{ id: "reload", label: "Read the sessions again" }]);
  const html = renderToStaticMarkup(<LabStage lab={baseLab({ problem: "keyloom couldn't load the typing lab. keyloom hit a problem it didn't expect.", problemCode: "not_found", loadFailed: true })} boardName="Moonlander" phone={false} onClose={() => {}} onType={() => {}} fixes={fixes} />);
  expect(html).toContain("keyloom couldn&#x27;t load the typing lab.");
  expect(html).not.toContain("find that session");
});

// R10-07: keyloom's catch-all 404 names no session, so it never says one was deleted in another tab, and a cancel that would fail the same
// way again offers Restart keyloom, not Stop again.
test("keyloom's catch-all 404 gets Restart keyloom, never 'deleted in another tab'", () => {
  const code = labProblemCode(new ApiError(404, NOT_FOUND_WORDS, { code: "not_found", generic: true }));
  expect(labFixes(code, false).map((f) => f.id)).toEqual(["restart"]);
  expect(labProblemText(code, NOT_FOUND_WORDS)).toBe(NOT_FOUND_WORDS);
  expect(labProblemText(code, NOT_FOUND_WORDS)).not.toContain("another tab");
  // A session deleted elsewhere keeps its own words and Read the sessions again.
  const own = labProblemCode(new ApiError(404, "no session", { code: "not_found" }));
  expect(labProblemText(own, "no session")).toContain("deleted in another tab");
  expect(labFixes(own, false).map((f) => f.id)).toEqual(["reload"]);
});

test("a cancel that fails the same way again gets Restart keyloom; one that can pass keeps Stop and discard", () => {
  const stuck = labCancelCode(new ApiError(400, UNREADABLE_WORDS, { code: "unreadable" }));
  expect(stuck).toBe("cancel_stuck");
  expect(labFixes(stuck, false).map((f) => f.id)).toEqual(["restart"]);
  expect(labProblemText(stuck, UNREADABLE_WORDS)).toContain("couldn't stop listening");
  expect(labProblemText(stuck, UNREADABLE_WORDS)).not.toContain("Stopping it discards");
  for (const error of [new ApiError(0, UNREACHABLE, { code: "unreachable" }), new ApiError(500, INTERNAL_WORDS, { code: "internal" })]) {
    expect(labFixes(labCancelCode(error), false).map((f) => f.id)).toEqual(["stop_recording"]);
  }
});

// #313 review: a catch-all 404 on Start listening, while a list read had failed earlier, still offers Restart keyloom straight away.
test("keyloom's catch-all 404 gets Restart keyloom even after a list failed to load", () => {
  const code = labProblemCode(new ApiError(404, NOT_FOUND_WORDS, { code: "not_found", generic: true }));
  expect(labFixes(code, true).map((f) => f.id)).toEqual(["restart"]);
});
