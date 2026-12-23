// keyloom remap and keyloom sync on the MacBook (21): setup without root, the doctor, apply through sync, Disable remapping and the
// exit-chord proof, against a fake kanata and a temporary home folder.
import { afterEach, describe, expect, test } from "bun:test";
import { existsSync, lstatSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { SetupDeps } from "../../src/app/index.ts";
import { runGuidedRemapSetup } from "../../src/cli/commands/remap.ts";
import { runCli } from "../../src/cli/main.ts";
import type { Io } from "../../src/cli/output.ts";
import type { DoctorProbe } from "../../src/firmware/kanata/doctor.ts";
import { getBoardSync } from "../../src/persistence/syncs.ts";
import { MAC, remapperWorld } from "../helpers/remapper-world.ts";
import { fileSha256 } from "../../src/firmware/kanata/binary.ts";
import { writeFakeKanataBinary } from "../helpers/fake-kanata.ts";
import { tempDir } from "../helpers/tmp.ts";
import { kanataZip, serving, testPins } from "../helpers/tool-download.ts";

// The real kanata folder, as it is before these tests run. BK's own install may live there, so the check is that nothing changed, not
// that it is empty: every path with its size and mtime, compared at the end.
const REAL_KANATA = join(process.env.HOME ?? "", "Library", "Application Support", "kanata");

function snapshot(dir: string): Record<string, string> {
  if (!existsSync(dir)) return {};
  const out: Record<string, string> = {};
  const walk = (at: string) => {
    for (const name of readdirSync(at)) {
      const path = join(at, name);
      const stat = lstatSync(path);
      out[path] = `${stat.isDirectory() ? "dir" : stat.isSymbolicLink() ? "link" : "file"} ${stat.size} ${stat.mtimeMs}`;
      if (stat.isDirectory()) walk(path);
    }
  };
  out[dir] = `dir ${lstatSync(dir).mtimeMs}`;
  walk(dir);
  return out;
}

const realKanataBefore = snapshot(REAL_KANATA);

let w: ReturnType<typeof remapperWorld> | undefined;
afterEach(async () => {
  await w?.stopAll();
  w = undefined;
});

async function cli(world: ReturnType<typeof remapperWorld>, args: string[], probe?: DoctorProbe) {
  let out = "";
  let err = "";
  const io: Io = { out: (t) => void (out += t), err: (t) => void (err += t), isTTY: false };
  const code = await runCli([...args, "--data-dir", world.app.dataDir], io, {}, { remapper: { ...world.over, ...(probe ? { probe } : {}) } }, world.deps);
  return { code, out, err };
}

const machine = (over: Partial<Record<string, { code: number; out: string }>> = {}): DoctorProbe => ({
  kanataBin: () => undefined,
  kanataVersion: async () => undefined,
  exec: async (cmd) => over[cmd[0] as string] ?? { code: 1, out: "" },
  exists: () => false,
  readText: async () => undefined,
  hello: async () => {
    throw new Error("connection refused");
  },
});

describe("keyloom remap", () => {
  test("setup writes the plist and an identity config in keyloom's folder, and prints the one root command without running it", async () => {
    const world = (w = remapperWorld());
    const r = await cli(world, ["remap", "setup", "--format", "json"]);
    expect(r.code).toBe(0);
    const out = JSON.parse(r.out);
    // The same script the app runs (D-498): kanata copied to its root-owned place, checked by hash, then the plist carried encoded.
    expect(out.root_command).toStartWith(`sudo sh -c 'fail() { printf "keyloom setup stopped (%s): %s\\n" "$1" "$2" >&2; exit 1; }; mkdir -p '\\''/Library/Application Support/keyloom'\\''`);
    // Each failure says why in the terminal, and the daemon's log is made root's before it starts (review of #279).
    expect(out.root_command).toContain("fail kanata_swapped '\\''kanata at ");
    expect(out.root_command).toContain("chmod 600 '\\''/var/log/keyloom-kanata.log'\\''");
    // No reason carries an apostrophe, so the printed command has one level of quoting to read.
    expect(out.root_command).not.toContain(`'\\''\\'\\'''\\''`);
    expect(out.root_command).toContain(`= ${await fileSha256(world.kanataBin)} ]`);
    expect(out.root_command).toContain("launchctl bootstrap system");
    expect(out.root_command).not.toContain(world.home);
    expect(out.blocked).toBeNull();
    expect(out.plist_path.startsWith(world.home)).toBe(true);
    const plist = readFileSync(out.plist_path, "utf8");
    expect(plist).toContain("127.0.0.1:5829");
    expect(plist).toContain("safe.kbd");
    expect(plist).toContain("--release-grab-on-lock");
    // Stopped by the exit chord stays stopped: launchd restarts only after a crash.
    expect(plist).toMatch(/<key>SuccessfulExit<\/key>\s*<false\/>/);
    expect(plist).toMatch(/<key>SoftResourceLimits<\/key>\s*<dict>\s*<key>NumberOfFiles<\/key>\s*<integer>4096<\/integer>/);
    // Errors and panics are kept; the driver's once-a-second status line is not (D-668).
    expect(plist).toMatch(/<key>StandardOutPath<\/key>\s*<string>\/dev\/null<\/string>/);
    expect(plist).toMatch(/<key>StandardErrorPath<\/key>\s*<string>\/var\/log\/keyloom-kanata\.log<\/string>/);
    expect(plist).not.toMatch(/cmd|danger-enable/);
    expect(plist).toContain("<string>/Library/Application Support/keyloom/kanata</string>");
  });

  test("setup with a kanata that can run programs prints no root command, and says why", async () => {
    const world = (w = remapperWorld());
    const withCmd = writeFakeKanataBinary(tempDir(), "cmd");
    let out = "";
    const io: Io = { out: (t) => void (out += t), err: () => {}, isTTY: false };
    const code = await runCli(["remap", "setup", "--format", "json", "--data-dir", world.app.dataDir], io, {}, { remapper: { ...world.over, kanataBin: () => withCmd } }, world.deps);
    expect(code).toBe(0);
    expect(JSON.parse(out)).toMatchObject({ root_command: null, blocked: { code: "kanata_allows_cmd" } });
  });

  const guided = async (over: Partial<SetupDeps>, versions: () => string) => {
    const world = (w = remapperWorld());
    let out = "";
    let err = "";
    const asked: string[] = [];
    const io: Io = { out: (t) => void (out += t), err: (t) => void (err += t), isTTY: true, prompt: async (q) => { asked.push(q); return q.includes("driver") ? "n" : "y"; } };
    const probe: DoctorProbe = { ...machine(), kanataBin: () => world.kanataBin, kanataVersion: async () => versions() };
    const remapper = { ...world.over, probe };
    const setupDeps: SetupDeps = {
      run: async () => ({ code: 0, out: "" }), stream: async () => ({ code: 0, aborted: false }), platform: "darwin",
      brew: () => "/opt/homebrew/bin/brew", kanata: () => world.kanataBin, remapper, ...over,
    };
    const done = runGuidedRemapSetup({ board: MAC, io, yes: false, noRun: false, printCommand: false, over: remapper, setupDeps });
    await done.catch(() => undefined);
    return { done, asked, text: () => out + err };
  };

  test("guided setup never calls kanata ready when Homebrew had nothing newer; it offers keyloom's own download instead", async () => {
    const dir = tempDir();
    const pins = testPins();
    let version = "1.12.0";
    const fetch = async (url: string) => {
      const response = await serving(kanataZip).fetch(url, { redirect: "manual" });
      version = "1.13.0";
      return response;
    };
    const got = await guided({ run: async (cmd) => ({ code: 0, out: cmd.includes("--prefix") ? "/opt/homebrew" : "" }), download: { fetch, dir, arch: "arm64", pins } }, () => version);
    const words = got.text();
    expect(got.asked.some((q) => q.startsWith("Download verified kanata 1.13.0"))).toBe(true);
    expect(words).toContain("kanata 1.13.0 is ready.");
    const refused = await guided({ download: { fetch: serving(kanataZip).fetch, dir: tempDir(), arch: "arm64", pins } }, () => "1.12.0");
    expect(refused.text()).not.toContain("kanata 1.13.0 is ready.");
    expect(refused.text()).toContain("keyloom still finds kanata 1.12.0");
    expect(refused.asked.some((q) => q.includes("driver"))).toBe(false);
    expect(refused.text()).toContain("Update kanata to 1.13.0 first before installing Karabiner VirtualHID driver");
  });

  test("Ctrl-C while kanata installs stops the guided setup", async () => {
    const got = await guided({ download: { fetch: async (_url, init) => {
      process.emit("SIGINT");
      init.signal?.throwIfAborted();
      return new Response(null, { status: 500 });
    }, dir: tempDir(), arch: "arm64", pins: testPins() }, brew: () => undefined }, () => "1.12.0");
    await expect(got.done).rejects.toThrow("Setup stopped.");
    expect(got.asked.some((q) => q.includes("driver"))).toBe(false);
  });

  test("guided setup skips replacing the daemon when an incompatible driver remains installed", async () => {
    const world = (w = remapperWorld());
    let out = "";
    let err = "";
    const ran: (readonly string[])[] = [];
    const io: Io = { out: (t) => void (out += t), err: (t) => void (err += t), isTTY: true, prompt: async (q) => (q.includes("driver") ? "n" : "y") };
    const probe: DoctorProbe = {
      ...machine({ pkgutil: { code: 0, out: "version: 6.5.0\n" } }),
      kanataBin: () => world.kanataBin,
      kanataVersion: async () => "1.13.0",
    };
    const remapper = { ...world.over, probe };
    const setupDeps: SetupDeps = {
      run: async (cmd) => { ran.push(cmd); return { code: 0, out: "" }; },
      stream: async () => ({ code: 0, aborted: false }),
      platform: "darwin",
      brew: () => "/opt/homebrew/bin/brew",
      kanata: () => world.kanataBin,
      remapper,
    };
    const res = await runGuidedRemapSetup({ board: MAC, io, yes: false, noRun: false, printCommand: false, over: remapper, setupDeps });
    expect(res.applied).toBe(false);
    expect(res.blocked?.code).toBe("driver_mismatch");
    expect(ran.some((cmd) => cmd[0] === "osascript")).toBe(false);
    expect(out + err).toContain("Skipped administrator setup");
  });

  test("the doctor on a machine with nothing installed says what is missing and prints the root command", async () => {
    const world = (w = remapperWorld());
    const r = await cli(world, ["remap", "doctor", "--format", "json"], machine());
    const out = JSON.parse(r.out);
    const byName = Object.fromEntries(out.findings.map((f: { name: string; status: string }) => [f.name, f.status]));
    expect(byName["kanata"]).toBe("fail");
    expect(byName["Karabiner VirtualHID driver"]).toBe("fail");
    expect(byName["LaunchDaemon"]).toBe("fail");
    expect(out.root_command).toContain("launchctl bootstrap system");
  });

  test("setup in table mode prints a plain summary instead of a base64 sudo command, and --print-command prints the raw sudo command", async () => {
    const world = (w = remapperWorld());
    const plain = await cli(world, ["remap", "setup", "--format", "table", "--no-run"]);
    expect(plain.code).toBe(0);
    expect(plain.out).toContain("Administrator setup will:");
    expect(plain.out).toContain("Login Items & Extensions");
    expect(plain.out).not.toContain("base64 --decode");

    const raw = await cli(world, ["remap", "setup", "--format", "table", "--print-command"]);
    expect(raw.code).toBe(0);
    expect(raw.out).toContain("sudo sh -c");
    expect(raw.out).toContain("base64 --decode");
  });

  test("the doctor accepts kanata 1.13 with driver 8.9 and Karabiner-Elements 16.x, and warns on Karabiner-Elements 15.x", async () => {
    const world = (w = remapperWorld());
    const probe16: DoctorProbe = {
      ...machine({ pkgutil: { code: 0, out: "version: 8.9.0\n" }, ioreg: { code: 0, out: '"Product" = "Apple Internal Keyboard / Trackpad"' } }),
      kanataBin: () => "/opt/homebrew/bin/kanata",
      kanataVersion: async () => "1.13.0",
      readText: async (p) => (p.endsWith("Info.plist") ? "<key>CFBundleShortVersionString</key>\n<string>16.3.0</string>" : undefined),
    };
    const r16 = await cli(world, ["remap", "doctor", "--format", "json"], probe16);
    const f16 = JSON.parse(r16.out).findings as Array<{ name: string; status: string; detail: string }>;
    expect(f16.find((x) => x.name === "kanata")?.status).toBe("ok");
    expect(f16.find((x) => x.name === "Karabiner VirtualHID driver")).toMatchObject({ status: "ok" });
    expect(f16.find((x) => x.name === "Karabiner-Elements")).toMatchObject({ status: "ok" });
    expect(f16.find((x) => x.name === "built-in keyboard")?.status).toBe("ok");

    const probe15: DoctorProbe = {
      ...probe16,
      readText: async (p) => (p.endsWith("Info.plist") ? "<key>CFBundleShortVersionString</key>\n<string>15.3.0</string>" : undefined),
    };
    const r15 = await cli(world, ["remap", "doctor", "--format", "json"], probe15);
    const f15 = JSON.parse(r15.out).findings as Array<{ name: string; status: string; detail: string }>;
    expect(f15.find((x) => x.name === "Karabiner-Elements")?.detail).toContain("can't use");
  });

  // R10-14: ioreg exits 0 with nothing printed when no built-in keyboard matches the class, as on a Mac mini.
  test("the doctor tells a Mac with no built-in keyboard from one whose keyboard has another name", async () => {
    const world = (w = remapperWorld());
    const keyboard = async (out: string) => {
      const probe: DoctorProbe = { ...machine({ ioreg: { code: 0, out } }), kanataBin: () => "/k", kanataVersion: async () => "1.12.0" };
      return (JSON.parse((await cli(world, ["remap", "doctor", "--format", "json"], probe)).out).findings as Array<{ name: string; status: string; detail: string }>).find((x) => x.name === "built-in keyboard");
    };
    expect(await keyboard("\n")).toMatchObject({ status: "fail", detail: "this Mac has no built-in keyboard" });
    expect(await keyboard('"Product" = "Apple Internal Keyboard"')).toMatchObject({ status: "warn" });
  });

  test("a driver of the wrong protocol is a failure that names both protocols", async () => {
    const world = (w = remapperWorld());
    const probe: DoctorProbe = { ...machine({ pkgutil: { code: 0, out: "version: 8.5.0\n" } }), kanataBin: () => "/k", kanataVersion: async () => "1.12.0" };
    const f = JSON.parse((await cli(world, ["remap", "doctor", "--format", "json"], probe)).out).findings as Array<{ name: string; status: string; detail: string }>;
    expect(f.find((x) => x.name === "Karabiner VirtualHID driver")).toMatchObject({ status: "fail", detail: expect.stringContaining("protocol 7") });
  });

  test("sync puts the head on kanata and says it verified; Disable remapping and sync turn it off and on", async () => {
    const world = (w = remapperWorld());
    const sync = await cli(world, ["sync", world.layoutId, "--format", "json"]);
    expect(sync.code).toBe(0);
    expect(JSON.parse(sync.out)).toMatchObject({ status: "synced", board_id: MAC });
    expect(readFileSync(world.paths.kbd, "utf8")).toContain("keyloom-rev_");
    const off = await cli(world, ["remap", "disable", "--format", "json"]);
    expect(off.code).toBe(0);
    expect(world.fake.running()).toBe(world.paths.safe);
    const status = await cli(world, ["sync", "status", "--format", "json"]);
    expect(JSON.parse(status.out).boards[0]).toMatchObject({ state: "behind", why: "remapping_off" });
    const on = await cli(world, ["sync", world.layoutId, "--format", "json"]);
    expect(on.code).toBe(0);
    expect(world.fake.running()).toBe(world.paths.kbd);
  });

  test("confirm-exit-chord is what lets auto-apply turn on", async () => {
    const world = (w = remapperWorld());
    expect((await cli(world, ["autosync", "on", MAC])).code).not.toBe(0);
    // kanata still answers, so the chord didn't stop it: nothing is recorded (D-497). The run is the first step, not a failure.
    const early = await cli(world, ["remap", "confirm-exit-chord", "--format", "json"]);
    expect(early.code).toBe(0);
    expect(JSON.parse(early.out)).toMatchObject({ ok: true, recorded: false, next: "hold_exit_chord" });
    expect(getBoardSync(world.app.db, MAC).provenAt).toBeNull();
    world.fake.stop();
    expect((await cli(world, ["remap", "confirm-exit-chord"])).code).toBe(0);
    expect(getBoardSync(world.app.db, MAC).provenAt).not.toBeNull();
    expect((await cli(world, ["autosync", "on", MAC])).code).toBe(0);
  });

  test("confirm-exit-chord records nothing for a kanata keyloom never saw running (R3-00, D-509)", async () => {
    const world = (w = remapperWorld());
    // Never started: the port refuses as it would after the chord, but nothing shows the chord stopped it.
    world.fake.stop();
    const r = await cli(world, ["remap", "confirm-exit-chord"]);
    expect(r.code).not.toBe(0);
    expect(r.err).toContain("hasn't seen it run keyloom's config");
    expect(getBoardSync(world.app.db, MAC).provenAt).toBeNull();
    expect((await cli(world, ["autosync", "on", MAC])).code).not.toBe(0);
  });

  test("disable with kanata not running fails with the way out", async () => {
    const world = (w = remapperWorld());
    world.fake.stop();
    const r = await cli(world, ["remap", "disable"]);
    expect(r.code).not.toBe(0);
    expect(r.err).toContain("Left Control + Space + Escape");
  });

  test("remap setup, disable, and confirm-exit-chord refuse off macOS without writing kanata files", async () => {
    const world = (w = remapperWorld());
    const freshHome = tempDir();
    for (const args of [["remap", "setup"], ["remap", "setup", "--format", "json"], ["remap", "disable"], ["remap", "confirm-exit-chord"]]) {
      let out = "";
      let err = "";
      const io: Io = { out: (t) => void (out += t), err: (t) => void (err += t), isTTY: false };
      const code = await runCli([...args, "--data-dir", world.app.dataDir], io, {}, { remapper: { ...world.over, home: freshHome, platform: "linux" } }, world.deps);
      expect(code).not.toBe(0);
      expect(err).toContain("needs a Mac: the MacBook keyboard needs keyloom running on a Mac.");
      expect(existsSync(join(freshHome, "Library"))).toBe(false);
    }
  });

  test("remap setup with --data-dir on macOS names the kanata folder it writes", async () => {
    const world = (w = remapperWorld());
    const r = await cli(world, ["remap", "setup", "--no-run"]);
    expect(r.code).toBe(0);
    expect(r.err).toContain("--data-dir does not change kanata's folder");
    expect(r.err).toContain(world.paths.dir);
  });

  test("nothing in these tests touched the real home folder", () => {
    expect(snapshot(REAL_KANATA)).toEqual(realKanataBefore);
  });
});
