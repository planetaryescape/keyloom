// Flashing is only ever tested against a temporary directory standing in for /Volumes. A real flash
// is BK's done-check, never a test (and test/helpers/no-real-flash.ts makes sure of it).
import { describe, expect, test } from "bun:test";
import { chmodSync, existsSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import type { FlashState } from "../../../src/firmware/toolchain/flash-state.ts";
import { LogSink } from "../../../src/firmware/toolchain/run.ts";
import { keyboardWriteInProgress } from "../../../src/firmware/toolchain/write-guard.ts";
import { zmkRevision } from "../../../src/firmware/zmk/board-config.ts";
import { flashUf2Drives } from "../../../src/firmware/zmk/flash.ts";
import * as volumes from "../../../src/firmware/zmk/volumes.ts";
import { combinedUf2, glove80, uf2Image } from "../../helpers/zmk.ts";
import { tempDir } from "../../helpers/tmp.ts";

const steps = zmkRevision((await glove80()).definition).flash.steps;
const [RIGHT, LEFT] = steps.map((s) => s.volume) as [string, string];

/**
 * A fake bootloader: when keyloom writes a .uf2 into a volume, the volume goes away after `delayMs`, the
 * way a real UF2 bootloader unmounts itself. `stays` leaves one mounted, as a bootloader that refused the file would.
 */
function fakeBootloader(root: string, opts: { delayMs?: number; stays?: string[] } = {}) {
  const written: string[] = [];
  const timer = setInterval(() => {
    for (const name of readdirSync(root)) {
      const file = join(root, name, "glove80.uf2");
      if (existsSync(file) && !written.includes(name)) {
        written.push(name);
        if (!opts.stays?.includes(name)) setTimeout(() => rmSync(join(root, name), { recursive: true, force: true }), opts.delayMs ?? 30);
      }
    }
  }, 10);
  return { written, stop: () => clearInterval(timer) };
}

const mount = (root: string, label: string, after = 0) => setTimeout(() => mkdirSync(join(root, label), { recursive: true }), after);

async function setup(bytes: Uint8Array = combinedUf2()) {
  const dir = tempDir();
  const root = join(dir, "Volumes");
  mkdirSync(root);
  const artifact = join(dir, "glove80.uf2");
  await Bun.write(artifact, bytes);
  const states: Array<[FlashState, string | null]> = [];
  const lines: string[] = [];
  const log = new LogSink(join(dir, "flash.log"));
  const flash = (over: Partial<Parameters<typeof flashUf2Drives>[0]> = {}) =>
    flashUf2Drives({
      artifactPath: artifact, steps, findVolume: volumes.volumeFinderAt(root), log, onState: (s, i) => states.push([s, i]), onLine: (l) => lines.push(l),
      pollMs: 10, bootloaderWaitMs: 1500, unmountWaitMs: 500, ...over,
    });
  return { dir, root, artifact, states, lines, log, flash };
}

describe("flashUf2Drives (a temporary directory for /Volumes)", () => {
  test("flashes the right half, then the left, each when its drive appears, and succeeds when both drives unmount", async () => {
    const s = await setup();
    const boot = fakeBootloader(s.root);
    mount(s.root, RIGHT, 50);
    mount(s.root, LEFT, 600);
    const r = await s.flash();
    boot.stop();
    expect(r).toMatchObject({ state: "succeeded", error: null });
    expect(boot.written).toEqual([RIGHT, LEFT]);
    expect(s.states.map(([st]) => st)).toEqual(["waiting_for_bootloader", "writing", "waiting_for_bootloader", "writing", "succeeded"]);
    // What the person is asked to do changes with the half.
    expect(s.states[0]?.[1]).toContain("Flash the right half (1 of 2). With the right half switched off");
    expect(s.states[2]?.[1]).toContain("Flash the left half (2 of 2). With the left half switched off");
    expect(s.states[1]?.[1]).toContain("Don't unplug");
  });

  test("the file written to each drive is the artifact, byte for byte", async () => {
    const s = await setup();
    mount(s.root, RIGHT, 20);
    const seen: Uint8Array[] = [];
    const expected = combinedUf2();
    // setInterval doesn't wait for an async tick, so under load two ticks could both read the same drive before either removed it.
    let busy = false;
    const timer = setInterval(async () => {
      if (busy) return;
      busy = true;
      try {
        const f = Bun.file(join(s.root, RIGHT, "glove80.uf2"));
        if (f.size === expected.byteLength) {
          seen.push(new Uint8Array(await f.arrayBuffer()));
          rmSync(join(s.root, RIGHT), { recursive: true, force: true });
          mount(s.root, LEFT, 10);
        }
        const l = Bun.file(join(s.root, LEFT, "glove80.uf2"));
        if (l.size === expected.byteLength) {
          seen.push(new Uint8Array(await l.arrayBuffer()));
          rmSync(join(s.root, LEFT), { recursive: true, force: true });
        }
      } finally {
        busy = false;
      }
    }, 10);
    const r = await s.flash();
    clearInterval(timer);
    expect(r.state).toBe("succeeded");
    expect(seen).toHaveLength(2);
    for (const bytes of seen) expect(bytes).toEqual(expected);
  });

  test("nothing appearing within the wait fails with nothing flashed, and the left half is never reached", async () => {
    const s = await setup();
    const r = await s.flash({ bootloaderWaitMs: 150 });
    expect(r.state).toBe("failed");
    expect(r.error).toContain(`${RIGHT} didn't appear within`);
    expect(r.error).toContain("Nothing was flashed");
    expect(s.states.map(([st]) => st)).toEqual(["waiting_for_bootloader", "failed"]);
  });

  test("a locked Mac refuses before restarting a half or writing a drive", async () => {
    const s = await setup();
    let restarts = 0;
    const r = await s.flash({
      screenLocked: async () => true,
      hooks: { enterBootloader: async () => { restarts++; return { ok: true }; } },
      writeImage: async () => { throw new Error("must not write"); },
    });
    expect(r.state).toBe("failed");
    expect(r.error).toBe("Unlock your Mac first: macOS doesn't mount the keyboard's boot drive while the screen is locked.");
    expect(restarts).toBe(0);
    expect(readdirSync(s.root)).toEqual([]);
  });

  test("a drive mounted while the lock probe is pending can still be written", async () => {
    const s = await setup();
    const boot = fakeBootloader(s.root);
    let checks = 0;
    const locked = async () => {
      if (++checks === 1) mkdirSync(join(s.root, RIGHT));
      if (checks === 2) mkdirSync(join(s.root, LEFT));
      return true;
    };
    const r = await s.flash({ screenLocked: locked });
    boot.stop();
    expect(r.state).toBe("succeeded");
    expect(boot.written).toEqual([RIGHT, LEFT]);
  });

  test("a drive already mounted while locked is written without probing the screen state", async () => {
    const s = await setup();
    const boot = fakeBootloader(s.root);
    mkdirSync(join(s.root, RIGHT));
    let checks = 0;
    const r = await s.flash({ steps: [steps[0]!], screenLocked: async () => { checks++; return true; } });
    boot.stop();
    expect(r.state).toBe("succeeded");
    expect(checks).toBe(0);
    expect(boot.written).toEqual([RIGHT]);
  });

  test("a lock during the wait changes the instruction and a later unlock lets the flash continue", async () => {
    const s = await setup();
    const boot = fakeBootloader(s.root);
    let checks = 0;
    const locked = async () => {
      checks++;
      if (checks === 8) {
        mkdirSync(join(s.root, RIGHT));
        mkdirSync(join(s.root, LEFT));
      }
      return checks >= 3 && checks < 8;
    };
    const r = await s.flash({ screenLocked: locked });
    boot.stop();
    expect(r.state).toBe("succeeded");
    expect(s.states.some(([, instruction]) => instruction?.startsWith("Unlock your Mac first:"))).toBe(true);
    expect(s.states.at(-1)?.[0]).toBe("succeeded");
  });

  test("a wait that expires while locked reports the unlock instruction", async () => {
    const s = await setup();
    const r = await s.flash({ screenLocked: async () => true, bootloaderWaitMs: 100 });
    expect(r.state).toBe("failed");
    expect(r.error).toContain("Unlock your Mac first: macOS doesn't mount the keyboard's boot drive while the screen is locked.");
    expect(r.error).not.toContain("didn't appear");
  });

  test("a Mac that locks after the last poll still gets the unlock reason at the timeout", async () => {
    const s = await setup();
    const start = Date.now();
    const r = await s.flash({ screenLocked: async () => Date.now() >= start + 200, bootloaderWaitMs: 300, pollMs: 1000 });
    expect(r.state).toBe("failed");
    expect(r.error).toContain("Unlock your Mac first:");
    expect(r.error).not.toContain("didn't appear");
  });

  test("the hands-free unlock announcement asks for a hand", async () => {
    const s = await setup();
    const notes: Array<[string, unknown]> = [];
    await s.flash({
      bootloaderWaitMs: 50,
      onState: (state, instruction, note) => { if (instruction?.startsWith("Unlock your Mac first:")) notes.push([state, note]); },
      hooks: { enterBootloader: async (_step, _i, announce) => { announce("Unlock your Mac first: macOS doesn't mount the keyboard's boot drive while the screen is locked."); return { ok: false, reason: "locked" }; } },
    });
    expect(notes[0]).toEqual(["waiting_for_bootloader", { needsHand: true }]);
  });

  test("a throwing lock probe fails open", async () => {
    const s = await setup();
    const r = await s.flash({ screenLocked: async () => { throw new Error("probe failed"); }, bootloaderWaitMs: 100 });
    expect(r.state).toBe("failed");
    expect(r.error).toContain("didn't appear");
    expect(r.output.join("\n")).toContain("couldn't read the macOS screen-lock state; continuing");
  });

  test("the right half flashed and the left never appearing says which half is on the new firmware", async () => {
    const s = await setup();
    const boot = fakeBootloader(s.root);
    mount(s.root, RIGHT, 20);
    const r = await s.flash({ bootloaderWaitMs: 400 });
    boot.stop();
    expect(r.state).toBe("failed");
    expect(r.error).toContain("The right half was flashed and the left half was not");
  });

  test("a drive that stays mounted after the copy means the bootloader didn't take the file", async () => {
    const s = await setup();
    const boot = fakeBootloader(s.root, { stays: [RIGHT] });
    mount(s.root, RIGHT, 20);
    const r = await s.flash({ unmountWaitMs: 200 });
    boot.stop();
    expect(r.state).toBe("failed");
    expect(r.error).toContain(`${RIGHT} was still mounted`);
    expect(r.error).toContain("The right half was not flashed");
    expect(boot.written).toEqual([RIGHT]);
  });

  test("a copy that fails while the drive is still there fails the flash with the reason", async () => {
    const s = await setup();
    // A directory where the file must go makes the copy fail without the drive going away.
    mkdirSync(join(s.root, RIGHT, "glove80.uf2"), { recursive: true });
    const r = await s.flash();
    expect(r.state).toBe("failed");
    expect(r.error).toContain("Copying to");
    expect(r.error).toContain("The right half was not flashed");
  });

  test("a drive keyloom may not write to says how to allow it", async () => {
    const s = await setup();
    mkdirSync(join(s.root, RIGHT), { recursive: true });
    chmodSync(join(s.root, RIGHT), 0o555);
    try {
      const r = await s.flash({ writeRetryMs: 100 });
      expect(r.state).toBe("failed");
      expect(r.error).toContain("EACCES");
      expect(r.error).toContain("The right half was not flashed. keyloom wasn't allowed to write to the drive.");
      expect(r.error).toContain("Files & Folders");
    } finally {
      chmodSync(join(s.root, RIGHT), 0o755);
    }
  });

  test("on macOS a refused write carries the Files and Folders code, so the page can open that pane (D-501)", async () => {
    const s = await setup();
    mkdirSync(join(s.root, RIGHT), { recursive: true });
    chmodSync(join(s.root, RIGHT), 0o555);
    try {
      const mac = await s.flash({ writeRetryMs: 50, platform: "darwin" });
      expect(mac).toMatchObject({ state: "failed", errorCode: "permission_files_and_folders" });
      // Elsewhere there is no such pane to open, so there is no code; the sentence still says what happened.
      const linux = await s.flash({ writeRetryMs: 50, platform: "linux" });
      expect(linux.state).toBe("failed");
      expect(linux.errorCode).toBeUndefined();
    } finally {
      chmodSync(join(s.root, RIGHT), 0o755);
    }
  });

  test("a copy that fails for another reason carries no permission code", async () => {
    const s = await setup();
    mkdirSync(join(s.root, RIGHT, "glove80.uf2"), { recursive: true });
    const r = await s.flash({ platform: "darwin" });
    expect(r.state).toBe("failed");
    expect(r.errorCode).toBeUndefined();
  });

  test("a freshly mounted drive that refuses the write at first is written once it allows it", async () => {
    const s = await setup();
    mkdirSync(join(s.root, RIGHT), { recursive: true });
    chmodSync(join(s.root, RIGHT), 0o555);
    // The drive starts refusing, then allows the write, and the bootloader takes the drive away once the file lands.
    setTimeout(() => chmodSync(join(s.root, RIGHT), 0o755), 120);
    const watch = setInterval(() => {
      if (existsSync(join(s.root, RIGHT, "glove80.uf2"))) {
        clearInterval(watch);
        rmSync(join(s.root, RIGHT), { recursive: true, force: true });
      }
    }, 10);
    const r = await s.flash({ steps: [steps[0] as (typeof steps)[number]], writeRetryMs: 2000 });
    clearInterval(watch);
    expect(r.state).toBe("succeeded");
    expect(s.lines.some((l) => l.includes("refused the write (EACCES); trying again"))).toBe(true);
  });

  test("a copy that errors because the bootloader took the drive away mid-write counts as written", async () => {
    const s = await setup();
    for (const label of [RIGHT, LEFT]) mkdirSync(join(s.root, label), { recursive: true });
    const r = await s.flash({
      // Disappear during the write, rather than on the second finder call: safety probes must still see the drive.
      writeImage: async (path) => {
        rmSync(dirname(path), { recursive: true });
        throw Object.assign(new Error("ENXIO: drive rebooted during write"), { code: "ENXIO" });
      },
    });
    expect(r.state).toBe("succeeded");
    expect(s.lines.some((l) => l.includes(`${RIGHT} has unmounted, so the write is taken as done`))).toBe(true);
  });

  test("a drive that goes away when the open fails got nothing, so keyloom waits for it to mount again and writes it then", async () => {
    // BK's Corne right half, 2026-11-11: EINTR on the open, the boot drive unmounted, and the half stayed in its bootloader.
    const s = await setup();
    const boot = fakeBootloader(s.root);
    for (const label of [RIGHT, LEFT]) mkdirSync(join(s.root, label), { recursive: true });
    let opens = 0;
    const r = await s.flash({
      writeImage: async (path, bytes) => {
        opens += 1;
        if (opens === 1) {
          rmSync(dirname(path), { recursive: true });
          mount(s.root, RIGHT, 100);
          throw Object.assign(new Error(`EINTR: interrupted system call, open '${path}'`), { code: "EINTR", syscall: "open" });
        }
        await Bun.write(path, bytes);
      },
      remountWaitMs: 1000,
    });
    boot.stop();
    expect(r).toMatchObject({ state: "succeeded", error: null });
    expect(boot.written).toEqual([RIGHT, LEFT]);
    expect(s.lines.some((l) => l.includes(`${RIGHT} went away before the file was opened (EINTR), so nothing was written`))).toBe(true);
    expect(s.lines.some((l) => l.includes("taken as done"))).toBe(false);
  });

  test("a drive that goes away when the open fails and never comes back fails the flash instead of calling it written", async () => {
    const s = await setup();
    for (const label of [RIGHT, LEFT]) mkdirSync(join(s.root, label), { recursive: true });
    const r = await s.flash({
      writeImage: async (path) => {
        rmSync(dirname(path), { recursive: true });
        throw Object.assign(new Error(`EINTR: interrupted system call, open '${path}'`), { code: "EINTR", syscall: "open" });
      },
      remountWaitMs: 200,
    });
    expect(r.state).toBe("failed");
    expect(r.error).toContain("so nothing was written. The right half was not flashed");
    expect(s.lines.some((l) => l.includes("taken as done"))).toBe(false);
  });

  test("a drive that comes back at another path is written at that path", async () => {
    const s = await setup();
    const real = volumes.volumeFinderAt(s.root);
    const moved = join(s.root, `${RIGHT} 1`);
    let away = false;
    const paths: string[] = [];
    mkdirSync(join(s.root, RIGHT), { recursive: true });
    const r = await s.flash({
      steps: [steps[0] as (typeof steps)[number]],
      findVolume: async (label) => (label === RIGHT && away ? (existsSync(moved) ? moved : null) : real(label)),
      writeImage: async (path, bytes) => {
        paths.push(path);
        if (paths.length === 1) {
          rmSync(dirname(path), { recursive: true });
          away = true;
          setTimeout(() => mkdirSync(moved, { recursive: true }), 100);
          throw Object.assign(new Error(`EINTR: interrupted system call, open '${path}'`), { code: "EINTR", syscall: "open" });
        }
        await Bun.write(path, bytes);
        setTimeout(() => rmSync(moved, { recursive: true, force: true }), 30);
      },
      remountWaitMs: 1000,
    });
    expect(r).toMatchObject({ state: "succeeded", error: null });
    expect(paths).toEqual([join(s.root, RIGHT, "glove80.uf2"), join(moved, "glove80.uf2")]);
  });

  test("a failed open of the sync after a full write is not taken as nothing written", async () => {
    const s = await setup();
    const real = volumes.volumeFinderAt(s.root);
    mkdirSync(join(s.root, RIGHT), { recursive: true });
    let wrote = false;
    let looksAfter = 0;
    const r = await s.flash({
      steps: [steps[0] as (typeof steps)[number]],
      // The write lands but leaves no file, so the sync's open fails; the drive is gone by the time the error is read.
      writeImage: async () => { wrote = true; },
      findVolume: async (label) => (wrote && ++looksAfter > 1 ? null : real(label)),
    });
    expect(r).toMatchObject({ state: "succeeded", error: null });
    expect(s.lines.some((l) => l.includes("so the write is taken as done"))).toBe(true);
    expect(s.lines.some((l) => l.includes("nothing was written"))).toBe(false);
  });

  test("a shared drive that comes back is refused unless every other half is seen running", async () => {
    const s = await setup();
    const shared = steps.map((step) => ({ ...step, volume: "KEEBART" }));
    mount(s.root, "KEEBART", 50);
    const r = await s.flash({
      steps: shared,
      // The other half is not on USB: enough for a drive that appears after the prompt, not for one that came back.
      hooks: { peersRunning: async (_step, strict) => strict !== true },
      writeImage: async (path) => {
        rmSync(dirname(path), { recursive: true });
        mount(s.root, "KEEBART", 100);
        throw Object.assign(new Error(`EINTR: interrupted system call, open '${path}'`), { code: "EINTR", syscall: "open" });
      },
      remountWaitMs: 1000,
    });
    expect(r.state).toBe("failed");
    expect(r.error).toContain("Not writing to KEEBART: it went away and mounted again");
  });

  test("an interrupted open on a drive that is still mounted is tried again", async () => {
    const s = await setup();
    const boot = fakeBootloader(s.root);
    mount(s.root, RIGHT, 20);
    mount(s.root, LEFT, 300);
    let opens = 0;
    const r = await s.flash({
      writeImage: async (path, bytes) => {
        opens += 1;
        if (opens === 1) throw Object.assign(new Error(`EINTR: interrupted system call, open '${path}'`), { code: "EINTR", syscall: "open" });
        await Bun.write(path, bytes);
      },
    });
    boot.stop();
    expect(r).toMatchObject({ state: "succeeded", error: null });
    expect(s.lines.some((l) => l.includes(`opening the file on ${RIGHT} was interrupted; trying again`))).toBe(true);
  });

  test("a device-gone write error while the drive is still listed waits for it to unmount, then counts as written", async () => {
    const s = await setup();
    // BK's Glove80 left half, 2026-10-16: the bootloader rebooted on the last block, the write failed with ENXIO, and macOS still
    // listed the drive for a moment. The half came back running the new build.
    for (const label of [RIGHT, LEFT]) mkdirSync(join(s.root, label), { recursive: true });
    const real = volumes.volumeFinderAt(s.root);
    const looks = new Map<string, number>();
    const r = await s.flash({
      writeImage: async () => {
        throw Object.assign(new Error("ENXIO: no such device or address, write"), { code: "ENXIO" });
      },
      findVolume: async (label) => {
        const n = (looks.get(label) ?? 0) + 1;
        looks.set(label, n);
        return n <= 4 ? real(label) : null;
      },
      goneWaitMs: 1000,
    });
    expect(r.state).toBe("succeeded");
    expect(s.lines.some((l) => l.includes("ENXIO") && l.includes(`${RIGHT} has unmounted, so the write is taken as done`))).toBe(true);
  });

  test("a device-gone write error on a drive that stays mounted still fails, after the wait", async () => {
    const s = await setup();
    for (const label of [RIGHT, LEFT]) mkdirSync(join(s.root, label), { recursive: true });
    const r = await s.flash({
      writeImage: async () => {
        throw Object.assign(new Error("ENXIO: no such device or address, write"), { code: "ENXIO" });
      },
      goneWaitMs: 100,
    });
    expect(r.state).toBe("failed");
    expect(r.error).toContain("The right half was not flashed");
  });

  test("an artifact that isn't a Glove80 UF2 is refused before any drive is looked at", async () => {
    const one = await setup(uf2Image(0x9807b007, 3));
    expect((await one.flash()).error).toContain("Not flashing: it holds 1 UF2 image");
    const missing = await setup();
    rmSync(missing.artifact);
    expect((await missing.flash()).error).toContain("doesn't exist; build it again");
    expect(missing.states.map(([st]) => st)).toEqual(["failed"]);
  });

  test("cancelling while waiting stops without writing anything", async () => {
    const s = await setup();
    const c = new AbortController();
    setTimeout(() => c.abort(), 80);
    const r = await s.flash({ signal: c.signal, bootloaderWaitMs: 5000 });
    expect(r).toMatchObject({ state: "failed", error: "Cancelled. Nothing was flashed." });
  });

  test("a stop that comes while keyloom restarts a half is refused: the half is written, and so is the rest (D-506)", async () => {
    const s = await setup();
    const boot = fakeBootloader(s.root);
    const c = new AbortController();
    const notes: unknown[] = [];
    // A Ctrl-C or a sync's stop lands while the restart is under way; the drive then mounts, as a restarted half's does.
    const r = await s.flash({
      signal: c.signal, bootloaderWaitMs: 5000,
      onState: (_state, _instruction, note) => notes.push(note),
      hooks: {
        enterBootloader: async (step) => {
          c.abort();
          mkdirSync(join(s.root, step.volume), { recursive: true });
          return { ok: true };
        },
      },
    });
    boot.stop();
    expect(notes).toContainEqual({ inBootloader: true });
    expect(r.state).toBe("succeeded");
    expect(boot.written).toEqual([RIGHT, LEFT]);
  });

  test("a half that was already in its bootloader is not committed: a stop before its drive appears still stops the flash", async () => {
    const s = await setup();
    const c = new AbortController();
    const notes: unknown[] = [];
    const r = await s.flash({
      signal: c.signal, bootloaderWaitMs: 5000,
      onState: (_state, _instruction, note) => notes.push(note),
      hooks: { enterBootloader: async () => { c.abort(); return { ok: true, alreadyThere: true }; } },
    });
    expect(notes).not.toContainEqual({ inBootloader: true });
    expect(r.error).toBe("Cancelled. Nothing was flashed.");
  });

  test("after a committed half, a stop that comes later while the next half waits for a hand still stops the flash", async () => {
    const s = await setup();
    const boot = fakeBootloader(s.root);
    const c = new AbortController();
    const r = await s.flash({
      signal: c.signal, bootloaderWaitMs: 5000,
      onState: (state) => {
        // The left half is waiting for its key combo: nothing is being written to it.
        if (state === "waiting_for_bootloader" && boot.written.includes(RIGHT)) setTimeout(() => c.abort(), 30);
      },
      hooks: {
        enterBootloader: async (step) => {
          if (step.volume === LEFT) return { ok: false, reason: "no serial port" };
          mkdirSync(join(s.root, step.volume), { recursive: true });
          return { ok: true };
        },
      },
    });
    boot.stop();
    expect(boot.written).toEqual([RIGHT]);
    expect(r.error).toContain("The halves flashed so far keep the new firmware");
  });

  test("cancelling before the left half says the right is already flashed", async () => {
    const s = await setup();
    const boot = fakeBootloader(s.root);
    mount(s.root, RIGHT, 20);
    const c = new AbortController();
    setTimeout(() => c.abort(), 400);
    const r = await s.flash({ signal: c.signal, bootloaderWaitMs: 5000 });
    boot.stop();
    expect(r.error).toContain("The halves flashed so far keep the new firmware");
  });
});

describe("a stop never cuts off a half's write (D-506)", () => {
  test("a cancel while keyloom checks the halves restarts nothing, so the keyboard keeps typing", async () => {
    const s = await setup();
    const c = new AbortController();
    let restarts = 0;
    const finder = volumes.volumeFinderAt(s.root);
    const r = await s.flash({
      signal: c.signal, bootloaderWaitMs: 5000,
      // The cancel lands while keyloom is still looking at the drives, before it would restart the half.
      findVolume: async (label) => {
        c.abort();
        return finder(label);
      },
      hooks: { enterBootloader: async () => { restarts++; return { ok: true }; } },
    });
    expect(r).toMatchObject({ state: "failed", error: "Cancelled. Nothing was flashed." });
    expect(restarts).toBe(0);
  });

  test("a restart refused because of a cancel ends the flash as cancelled, not with a request to press a key", async () => {
    const s = await setup();
    const c = new AbortController();
    const r = await s.flash({
      signal: c.signal, bootloaderWaitMs: 5000,
      hooks: { enterBootloader: async () => { c.abort(); return { ok: false, reason: "the flash was cancelled before keyloom restarted the right half" }; } },
    });
    expect(r).toMatchObject({ state: "failed", error: "Cancelled. Nothing was flashed." });
  });

  test("a stop after keyloom sent the restart, which then failed, says the half may be in its bootloader, not that nothing happened", async () => {
    const s = await setup();
    const c = new AbortController();
    const r = await s.flash({
      signal: c.signal, bootloaderWaitMs: 5000,
      hooks: {
        enterBootloader: async (_step, _i, announce) => {
          announce("keyloom is restarting the right half into its bootloader. Don't touch the keyboard.");
          c.abort();
          return { ok: false, reason: `${RIGHT} didn't appear within 15 seconds of restarting the right half`, touched: true };
        },
      },
    });
    expect(r.state).toBe("failed");
    expect(r.error).not.toBe("Cancelled. Nothing was flashed.");
    expect(r.error).toContain("keyloom had already sent a restart to the right half");
    expect(r.error).toContain(`${RIGHT} didn't appear within 15 seconds`);
    expect(r.error).toContain("flash again");
  });

  test("a stop as the drive mounts says the half is in its bootloader now, not that nothing happened", async () => {
    const s = await setup();
    const c = new AbortController();
    const finder = volumes.volumeFinderAt(s.root);
    let looks = 0;
    const r = await s.flash({
      signal: c.signal, bootloaderWaitMs: 5000,
      // The person presses the key combo just as the stop lands: the drive mounts after the wait's last look.
      findVolume: async (label) => {
        if (++looks === 2) {
          mkdirSync(join(s.root, RIGHT), { recursive: true });
          c.abort();
          return null;
        }
        return finder(label);
      },
    });
    expect(r.error).not.toBe("Cancelled. Nothing was flashed.");
    expect(r.error).toContain("the right half is in its bootloader now");
    expect(r.error).toContain("flash again");
  });

  test("keyloom holds the write guard from the moment the hook restarts a half until it returns, so a second Ctrl-C waits", async () => {
    const s = await setup();
    const boot = fakeBootloader(s.root);
    const seen: boolean[] = [];
    const r = await s.flash({
      bootloaderWaitMs: 5000,
      hooks: {
        enterBootloader: async (step, _i, announce) => {
          seen.push(keyboardWriteInProgress());
          announce(`keyloom is restarting the ${step.label} into its bootloader. Don't touch the keyboard.`);
          seen.push(keyboardWriteInProgress());
          await Bun.sleep(20);
          seen.push(keyboardWriteInProgress());
          mkdirSync(join(s.root, step.volume), { recursive: true });
          return { ok: true };
        },
      },
    });
    boot.stop();
    expect(r.state).toBe("succeeded");
    // Before the announce nothing is restarted, so a second Ctrl-C can still end keyloom.
    expect(seen).toEqual([false, true, true, false, true, true]);
    expect(keyboardWriteInProgress()).toBe(false);
  });

  test("a stop during a half's copy lets its drive take the file, then stops before the next half", async () => {
    const s = await setup();
    const boot = fakeBootloader(s.root, { delayMs: 100 });
    mount(s.root, RIGHT, 20);
    const c = new AbortController();
    const during: boolean[] = [];
    const r = await s.flash({
      signal: c.signal, bootloaderWaitMs: 5000, unmountWaitMs: 2000,
      writeImage: async (path, bytes) => {
        during.push(keyboardWriteInProgress());
        await Bun.write(path, bytes);
        c.abort();
      },
    });
    boot.stop();
    expect(boot.written).toEqual([RIGHT]);
    expect(during).toEqual([true]);
    expect(keyboardWriteInProgress()).toBe(false);
    expect(r.error).not.toContain("didn't take the file");
    expect(r.error).toContain("The halves flashed so far keep the new firmware");
  });
});

describe("volumes", () => {
  test("a volume is a directory under the root named by its label", async () => {
    const root = tempDir();
    mkdirSync(join(root, RIGHT));
    await Bun.write(join(root, LEFT), "a file, not a drive");
    const find = volumes.volumeFinderAt(root);
    expect(await find(RIGHT)).toBe(join(root, RIGHT));
    expect(await find(LEFT)).toBeNull();
    expect(await find("OTHER")).toBeNull();
  });

  test("under test the machine's own mount root can't be resolved, whichever way it is asked for", () => {
    expect(() => volumes.defaultVolumesRoot()).toThrow(/tests must flash into a temporary directory/);
    expect(() => volumes.defaultVolumeFinder()).toThrow(/tests must flash/);
    expect(() => volumes.lsblkFinder()).toThrow(/tests must flash/);
    for (const real of ["/Volumes", "/Volumes/", "/run/media/bk", "/media", "/mnt/x", "/Volumes/../Volumes"]) {
      expect(() => volumes.volumeFinderAt(real)).toThrow(/tests must flash/);
    }
    expect(() => volumes.volumeFinderAt(tempDir())).not.toThrow();
  });
});
