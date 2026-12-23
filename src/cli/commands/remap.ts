import { driverNeedsKanataUpgrade } from "../../api/system-remapper.ts";
import type { HandsFreeOverrides, SetupDeps } from "../../app/index.ts";
import type { KanataInstallAction } from "../../app/remapper-setup.ts";
import { SetupStoppedError } from "../errors.ts";
import { untilInterrupted } from "./firmware.ts";
import {
  EXIT_CHORD_WINDOW_MS,
  ROOT_KANATA_PATH,
  applyToRemapper,
  confirmExitChord,
  disableRemapperFor,
  installKanata,
  installKarabinerDriver,
  lookAtRemapper,
  noteKanataSeen,
  openSettingsPane,
  realSetupDeps,
  remapperDoctor,
  remapperEnv,
  remapperSetupStatus,
  requireMacRemapper,
  setupRemapper,
  startKanataDaemon,
  UsageError,
} from "../../app/index.ts";
import type { Command } from "commander";
import type { CliContext } from "./context.ts";
import { type Io, print } from "../output.ts";
import { commandArg } from "../../app/command-words.ts";

const DEFAULT_BOARD = "apple/macbook-ansi";

export type RemapCommandDeps = CliContext & { handsFree?: HandsFreeOverrides; remapperSetup?: SetupDeps; givenDataDir?: () => string | undefined };

async function askYesNo(io: Io, question: string, defaultYes: boolean): Promise<boolean> {
  if (!io.isTTY || !io.prompt) return false;
  const suffix = defaultYes ? " [Y/n] " : " [y/N] ";
  const raw = (await io.prompt(`${question}${suffix}`)).trim().toLowerCase();
  if (raw === "") return defaultYes;
  return raw === "y" || raw === "yes";
}

export async function runGuidedRemapSetup(opts: {
  board: string;
  io: Io;
  yes: boolean;
  noRun: boolean;
  printCommand: boolean;
  over: HandsFreeOverrides["remapper"];
  setupDeps?: SetupDeps;
  givenDataDir?: string;
}): Promise<{ plistPath: string; kanataPath: string | null; rootCommand: string | null; blocked: { code: string; reason: string } | null; applied: boolean }> {
  const { board, io, yes, noRun, printCommand, over, givenDataDir } = opts;
  const deps: SetupDeps = opts.setupDeps ?? realSetupDeps(over ?? {});
  requireMacRemapper({ ...(over ?? {}), ...(opts.setupDeps ? { platform: deps.platform } : {}) });
  if (givenDataDir !== undefined) {
    const dir = remapperEnv(board, over ?? {}).paths.dir;
    io.err(`Note: --data-dir does not change kanata's folder; writing kanata files to ${dir}\n`);
  }
  const interactive = (io.isTTY && io.prompt !== undefined) || yes;

  if (!printCommand && !noRun && deps.platform === "darwin" && interactive) {
    let status = await remapperSetupStatus(board, deps);
    const find = (code: string) => status.findings.find((f) => f.code === code);
    const kanataMissing = find("kanata_missing");
    const kanataVersion = find("kanata_version");
    const kanataOutdated = kanataVersion !== undefined && kanataVersion.status !== "ok";

    if (kanataMissing !== undefined || kanataOutdated) {
      const action = kanataMissing
        ? (status.canInstall ? "install" : status.canDownload ? "download" : null)
        : (status.kanata.update === "brew" ? "upgrade" : status.canDownload ? "download" : null);
      if (action !== null) {
        const label = kanataMissing
          ? `kanata ${status.kanata.wanted} is not installed.`
          : `kanata ${status.kanata.version ?? "unknown"} is installed; keyloom targets ${status.kanata.wanted}.`;
        io.out(`${label}\n`);
        const verb = action === "upgrade" ? `Update kanata to ${status.kanata.wanted} with Homebrew`
          : action === "install" ? `Install kanata ${status.kanata.wanted} with Homebrew`
            : `Download verified kanata ${status.kanata.wanted} into keyloom's folder`;
        if (yes || await askYesNo(io, `${verb}?`, true)) {
          const wanted = status.kanata.wanted;
          const install = async (chosen: KanataInstallAction) => {
            const got = await untilInterrupted((signal) => installKanata(deps, chosen, { signal, onLine: (l) => io.err(`${l}\n`) }));
            if (!got.ok && got.code === "cancelled") throw new SetupStoppedError("remap setup");
            return got;
          };
          let res = await install(action);
          status = await remapperSetupStatus(board, deps);
          if (action !== "download" && status.kanata.version !== wanted && status.canDownload) {
            io.out(res.ok ? `Homebrew has nothing newer than kanata ${status.kanata.version ?? "unknown"}.\n` : `warning: ${res.reason}\n`);
            if (yes || await askYesNo(io, `Download verified kanata ${wanted} into keyloom's folder?`, true)) {
              res = await install("download");
              status = await remapperSetupStatus(board, deps);
            }
          }
          if (!res.ok) io.err(`warning: ${res.reason}\n`);
          else if (status.kanata.version === wanted) io.out(`kanata ${wanted} is ready.\n`);
          else io.err(`warning: keyloom still finds kanata ${status.kanata.version ?? "unknown"}${status.kanata.path === null ? "" : ` at ${status.kanata.path}`}, not ${wanted}.\n`);
        }
      }
    }

    const driver = find("driver_missing") ?? find("driver_mismatch");
    if (driver !== undefined && driver.status !== "ok") {
      const targetDriver = status.driverVersion ?? "8.9.0";
      if (driverNeedsKanataUpgrade(status.kanata.version, targetDriver)) {
        io.out(`Update kanata to ${status.kanata.wanted} first before installing Karabiner VirtualHID driver ${targetDriver} (kanata ${status.kanata.version} cannot use driver ${targetDriver}).\n`);
      } else {
        const missing = driver.code === "driver_missing";
        io.out(missing ? `Karabiner VirtualHID driver ${targetDriver} is not installed.\n` : `Karabiner VirtualHID driver does not match kanata ${status.kanata.wanted} (${driver.detail}).\n`);
        const prompt = missing
          ? `Download and install verified Karabiner VirtualHID driver ${targetDriver} now?`
          : `Update Karabiner VirtualHID driver to verified ${targetDriver} now?`;
        if (yes || await askYesNo(io, prompt, true)) {
          const res = await installKarabinerDriver(deps, (l) => io.err(`${l}\n`));
          if (!res.ok) io.err(`warning: ${res.reason}\n`);
          else io.out(`Installed Karabiner VirtualHID driver ${targetDriver}.\n`);
        }
      }
    }
  }

  const r = await setupRemapper(board, over ?? {});
  io.out(`wrote ${r.plistPath}\n`);
  io.out(r.wroteConfig ? "wrote an identity keyloom.kbd and safe.kbd (nothing remapped) so the daemon has a config to start with\n" : "keyloom.kbd already exists; it was left alone\n");

  if (r.blocked?.code === "no_kanata") {
    io.out("kanata isn't installed yet: brew install kanata (or keyloom doctor --download kanata), then run `keyloom remap setup` again\n");
    return { plistPath: r.plistPath, kanataPath: null, rootCommand: null, blocked: r.blocked, applied: false };
  }
  if (r.kanataPath) io.out(`kanata: ${r.kanataPath}\n`);

  if (r.rootCommand === null) {
    io.out(`\nno root command: ${r.blocked?.reason ?? "keyloom couldn't prepare one"}\n`);
    return { plistPath: r.plistPath, kanataPath: r.kanataPath ?? null, rootCommand: null, blocked: r.blocked, applied: false };
  }

  if (printCommand) {
    io.out([
      "",
      `Read the file, then run this once as an administrator. It copies kanata to ${ROOT_KANATA_PATH}, checks the copy is`,
      "the kanata keyloom checked, installs the same plist text (carried encoded), and starts the daemon. Run it again after you upgrade kanata.",
      `  ${r.rootCommand}`,
      "",
      "Then prove the way out before you rely on it: once kanata runs, run `keyloom remap confirm-exit-chord`, hold Left Control + Space + Escape until kanata stops, and run it again.",
    ].join("\n") + "\n");
    return { plistPath: r.plistPath, kanataPath: r.kanataPath ?? null, rootCommand: r.rootCommand, blocked: null, applied: false };
  }

  io.out([
    "",
    "Administrator setup will:",
    `  1. Copy the verified kanata binary to ${ROOT_KANATA_PATH} (root-owned)`,
    "  2. Install /Library/LaunchDaemons/dev.keyloom.kanata.plist (with safe.kbd registered)",
    "  3. Create root-only log /var/log/keyloom-kanata.log and start dev.keyloom.kanata",
  ].join("\n") + "\n");

  let applied = false;
  if (!noRun && deps.platform === "darwin" && interactive) {
    const latest = await remapperSetupStatus(board, deps);
    const mismatch = latest.findings.find((f) => f.code === "driver_mismatch");
    if (mismatch?.status === "fail") {
      const reason = `Installed Karabiner VirtualHID driver is incompatible with the selected kanata (${mismatch.detail}).`;
      io.err(`\nSkipped administrator setup: ${reason} Update kanata and the driver so they match, then run \`keyloom remap setup\` again.\n`);
      return { plistPath: r.plistPath, kanataPath: r.kanataPath ?? null, rootCommand: r.rootCommand, blocked: { code: "driver_mismatch", reason }, applied: false };
    }
    if (yes || await askYesNo(io, "Run this administrator setup now (opens macOS password prompt)?", true)) {
      const started = await startKanataDaemon(board, deps);
      if (started.ok) {
        applied = true;
        io.out("\nkanata's background service is installed.\n");
      } else {
        io.err(`\n${started.reason}\n`);
        io.out("Run `keyloom remap setup --print-command` if you want to inspect or run the raw sudo command manually.\n");
      }
    } else {
      io.out("\nSkipped administrator setup. Run `keyloom remap setup --yes` when ready, or `keyloom remap setup --print-command` to inspect the raw sudo command.\n");
    }
  } else {
    io.out("\nRun `keyloom remap setup --yes` to install through the macOS password prompt, or `keyloom remap setup --print-command` to inspect and run the raw sudo command.\n");
  }

  io.out([
    "",
    "Next in System Settings:",
    "  1. General > Login Items & Extensions: approve Karabiner VirtualHIDDevice if macOS asks",
    `  2. Privacy & Security > Input Monitoring and Accessibility: allow ${ROOT_KANATA_PATH}`,
    "",
    "Then prove the exit chord before turning auto-apply on:",
    "  Run `keyloom remap confirm-exit-chord`, hold Left Control + Space + Escape until kanata stops, and run it again.",
  ].join("\n") + "\n");

  if (applied && deps.platform === "darwin" && io.isTTY && io.prompt && !yes) {
    if (await askYesNo(io, "Open System Settings (Login Items & Extensions and Input Monitoring) now?", false)) {
      await openSettingsPane("login_items", deps);
      await openSettingsPane("input_monitoring", deps);
    }
  }

  return { plistPath: r.plistPath, kanataPath: r.kanataPath ?? null, rootCommand: r.rootCommand, blocked: null, applied };
}

export function registerRemapCommands(program: Command, deps: RemapCommandDeps): void {
  const { io, format, withApp, handsFree } = deps;
  const over = handsFree?.remapper ?? {};
  const remap = program.command("remap").description("the MacBook's built-in keyboard through kanata: setup, doctor, disable, and the exit-chord proof");

  remap
    .command("setup")
    .description("prepare kanata's LaunchDaemon, update kanata/driver if needed, and run administrator setup after confirmation")
    .option("--board <board>", "board ID", DEFAULT_BOARD)
    .option("-y, --yes", "run recommended updates and administrator setup without prompting")
    .option("--no-run", "write files only without running updates or administrator setup")
    .option("--print-command", "print the raw sudo sh -c command instead of running administrator setup")
    .action(async (opts: { board: string; yes?: boolean; run?: boolean; printCommand?: boolean }) => {
      const fmt = format();
      const givenDataDir = deps.givenDataDir?.();
      if (fmt !== "table") {
        const r = await setupRemapper(opts.board, over);
        if (givenDataDir !== undefined) {
          io.err(`Note: --data-dir does not change kanata's folder; writing kanata files to ${r.dir}\n`);
        }
        print(io, fmt, {
          json: { plist_path: r.plistPath, kanata_path: r.kanataPath ?? null, root_command: r.rootCommand, blocked: r.blocked },
          table: "",
        });
        return;
      }
      await runGuidedRemapSetup({
        board: opts.board,
        io,
        yes: opts.yes === true,
        noRun: opts.run === false,
        printCommand: opts.printCommand === true,
        over,
        ...(givenDataDir === undefined ? {} : { givenDataDir }),
        ...(deps.remapperSetup ? { setupDeps: deps.remapperSetup } : {}),
      });
    });

  remap
    .command("doctor")
    .description("read-only check of kanata, the driver, the daemon and the port")
    .option("--board <board>", "board ID", DEFAULT_BOARD)
    .option("--print-command", "include the raw sudo sh -c command when root setup is needed")
    .action(async (opts: { board: string; printCommand?: boolean }) => {
      const r = await remapperDoctor(opts.board, over);
      print(io, format(), {
        json: { findings: r.findings, root_command: r.rootCommand, blocked: r.blocked },
        table: [
          ...r.findings.map((f) => `${f.status.toUpperCase().padEnd(7)} ${f.name}: ${f.detail}${f.fix ? `\n        fix: ${f.fix}` : ""}`),
          ...(r.rootCommand
            ? opts.printCommand
              ? ["", "Run once as an administrator after `keyloom remap setup`:", `  ${r.rootCommand}`]
              : ["", "Run `keyloom remap setup` to install or update the background service (pass --print-command to inspect the raw sudo command)."]
            : []),
          ...(r.blocked !== null && r.blocked.code !== "no_kanata" ? ["", `no root command: ${r.blocked.reason}`] : []),
        ].join("\n"),
      });
    });

  remap
    .command("apply")
    .description("write, check and reload one layout now, without the sync engine; --overwrite replaces a keyloom.kbd keyloom didn't write, keeping a copy")
    .argument("<layout>", "layout ID or name")
    .option("--overwrite", "replace a keyloom.kbd keyloom didn't write")
    .action(async (ref: string, opts: { overwrite?: boolean }) => {
      const r = await withApp((app) => applyToRemapper(app, ref, undefined, over, opts.overwrite ? { overwriteForeign: true } : {}));
      if (!r.ok) throw new UsageError(remapApplyFailure(r.step, r.error, ref));
      print(io, format(), { json: { ok: true, revision_id: r.revisionId, ms: r.ms }, table: `applied ${r.revisionId} in ${r.ms} ms; kanata reports it` });
    });

  remap
    .command("disable")
    .description("Disable remapping: load the identity map so the built-in keyboard types plainly. No sudo; `keyloom sync <layout>` turns it back on")
    .option("--board <board>", "board ID", DEFAULT_BOARD)
    .action(async (opts: { board: string }) => {
      const r = await disableRemapperFor(opts.board, over);
      if (!r.ok) throw new UsageError(`couldn't disable remapping: ${r.error}. If kanata is stuck, hold Left Control + Space + Escape to stop it`);
      print(io, format(), { json: { ok: true }, table: "remapping is off: kanata is running the identity map. `keyloom sync <layout>` turns it back on." });
    });

  remap
    .command("confirm-exit-chord")
    .description("record that you held Left Control + Space + Escape and saw kanata stop; run it once while kanata runs, then again after the chord. Auto-apply can turn on after this")
    .option("--board <board>", "board ID", DEFAULT_BOARD)
    .action(async (opts: { board: string }) => {
      const minutes = EXIT_CHORD_WINDOW_MS / 60_000;
      const look = await lookAtRemapper(opts.board, over);
      if (look === "keyloom") {
        await withApp((app) => noteKanataSeen(app, opts.board));
        print(io, format(), {
          json: { ok: true, recorded: false, next: "hold_exit_chord", within_minutes: minutes },
          table: `keyloom saw kanata running its config. Hold Left Control + Space + Escape until the MacBook keyboard types plainly, then run this again within ${minutes} minutes.`,
        });
        return;
      }
      if (look === "other") throw new UsageError("kanata is still running a config keyloom didn't write. The proof counts only for a kanata keyloom saw running its own config: `keyloom remap apply <layout> --overwrite` puts one on, then run this again");
      if (look === "unreadable") throw new UsageError("keyloom couldn't tell whether kanata stopped: its port didn't answer either way. Nothing was recorded; run this again in a moment");
      const outcome = await withApp((app) => confirmExitChord(app, opts.board));
      if (outcome === "not_seen") {
        throw new UsageError(`kanata isn't running, but keyloom hasn't seen it run keyloom's config in the last ${minutes} minutes, so this doesn't show the chord stopped it. Nothing was recorded. Start kanata (\`keyloom remap doctor\` says how), run this while it runs, then hold the chord and run this again`);
      }
      print(io, format(), { json: { ok: true, recorded: true }, table: "recorded. `keyloom autosync on apple/macbook-ansi` can turn auto-apply on." });
    });
}

export function remapApplyFailure(step: string, error: string, ref: string): string {
  const next = step === "not_keyloom" ? ` To replace it and keep a copy, run \`keyloom remap apply ${commandArg(ref)} --overwrite\`.` : "";
  return `${step}: ${error}${next}`;
}
