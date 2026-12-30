import type { Command } from "commander";
import {
  type HandsFreeOverrides,
  type SetupDeps,
  dockerReadiness,
  listBoardDefinitions,
  listLayouts,
  newBlankConfig,
  providerStatus,
  realSetupDeps,
  remapperSetupStatus,
  startDocker,
} from "../../app/index.ts";
import type { CliContext } from "./context.ts";
import { type Io, print } from "../output.ts";
import { installDockerWithProgress } from "../install-docker.ts";
import { SetupStoppedError } from "../errors.ts";
import { untilInterrupted } from "./firmware.ts";
import { runGuidedRemapSetup } from "./remap.ts";

export type SetupCommandDeps = CliContext & {
  handsFree?: HandsFreeOverrides;
  remapperSetup?: SetupDeps;
};

type NextStep = { id: string; title: string; command: string };

async function askLine(io: Io, promptText: string): Promise<string> {
  if (!io.isTTY || !io.prompt) return "";
  return (await io.prompt(promptText)).trim();
}

async function askYesNo(io: Io, question: string, defaultYes: boolean): Promise<boolean> {
  const raw = (await askLine(io, `${question} ${defaultYes ? "[Y/n]" : "[y/N]"} `)).toLowerCase();
  if (raw === "") return defaultYes;
  return raw === "y" || raw === "yes";
}

export function registerSetupCommand(program: Command, deps: SetupCommandDeps): void {
  const { io, format, withApp, handsFree } = deps;

  program
    .command("setup")
    .alias("init")
    .description("guided first-time setup: choose a keyboard, update tools, connect a model, and get ready to edit")
    .option("-y, --yes", "accept recommended tool installs and updates without prompting")
    .action(async (opts: { yes?: boolean }) => {
      const fmt = format();
      const yes = opts.yes === true;
      const interactive = fmt === "table" && io.isTTY && io.prompt !== undefined;
      const setupDeps = deps.remapperSetup ?? realSetupDeps(handsFree?.remapper ?? {});

      let layouts = await withApp((app) => listLayouts(app));
      let providers = await withApp((app) => providerStatus(app.dataDir));
      const readyModel = providers.active !== null && providers.providers.some((p) => p.id === providers.active?.provider && p.ready) ? providers.active : null;
      const docker = await dockerReadiness();
      const boards = listBoardDefinitions();
      const macbookStatus = setupDeps.platform === "darwin"
        ? await remapperSetupStatus("apple/macbook-ansi", setupDeps).catch(() => null)
        : null;

      if (interactive) {
        io.out("keyloom setup\n\n");

        if (layouts.length === 0) {
          io.out("1. Choose your first keyboard:\n");
          boards.forEach((b, idx) => {
            io.out(`   ${idx + 1}. ${b.definition.name} (${b.definition.id})\n`);
          });
          io.out("   0. Skip (import a layout later with `keyloom import --board <id> <file>`)\n");
          const pick = await askLine(io, "Choose a number [0]: ");
          const index = Number.parseInt(pick, 10);
          if (Number.isInteger(index) && index >= 1 && index <= boards.length) {
            const chosen = boards[index - 1]!;
            const created = await withApp((app) => newBlankConfig(app, { board: chosen.definition.id, name: `${chosen.definition.name} blank` }));
            io.out(`Created ${created.config.name} (${created.config.id}).\n\n`);
            layouts = await withApp((app) => listLayouts(app));
          } else {
            io.out("Skipped keyboard creation. Run `keyloom import --board <id> <file>` or open `keyloom web` to add one.\n\n");
          }
        } else {
          io.out(`1. Keyboards: ${layouts.length} saved layout${layouts.length === 1 ? "" : "s"} (${[...new Set(layouts.map((l) => l.boardId))].join(", ")}).\n\n`);
        }

        const hasMacBook = layouts.some((l) => l.boardId === "apple/macbook-ansi");
        const hasHardwareBoard = layouts.some((l) => l.boardId !== "apple/macbook-ansi");

        io.out("2. Tools and drivers:\n");
        if (setupDeps.platform === "darwin" && (hasMacBook || layouts.length === 0)) {
          const macNeedsWork = macbookStatus !== null && macbookStatus.findings.some((f) => f.status === "fail" || f.status === "warn");
          if (macNeedsWork) {
            if (yes || await askYesNo(io, "Set up or update the MacBook keyboard tools (kanata, driver, background service)?", hasMacBook)) {
              await runGuidedRemapSetup({
                board: "apple/macbook-ansi",
                io,
                yes,
                noRun: false,
                printCommand: false,
                over: handsFree?.remapper ?? {},
                setupDeps,
              });
            }
          } else if (macbookStatus !== null) {
            io.out("   MacBook remapper tools look ready.\n");
          }
        }

        if (hasHardwareBoard) {
          if (docker.ok) {
            io.out(`   Docker is running (${docker.engine}).\n`);
          } else if (docker.canStart) {
            if (yes || await askYesNo(io, `Docker is not running (${docker.reason}). Start Docker now so firmware builds work?`, true)) {
              const started = await startDocker({ onProgress: (l) => io.err(`${l}\n`) });
              io.out(started.ok ? "   Docker is running.\n" : `   Could not start Docker: ${started.reason}\n`);
            }
          } else if (docker.problem === "not-installed" && docker.install?.canInstall) {
            if (yes || await askYesNo(io, "Docker is not installed (needed to build QMK/ZMK firmware). Install Colima + Docker with Homebrew now?", false)) {
              const installed = await untilInterrupted((signal) => installDockerWithProgress((l) => io.err(`${l}\n`), {}, signal));
              if (!installed.ok && installed.code === "cancelled") throw new SetupStoppedError("setup");
              io.out(installed.ok ? "   Docker is installed and running.\n" : "   Skipped Docker install; run `keyloom doctor --install-docker` later.\n");
            }
          } else {
            io.out(`   Docker: ${docker.reason}\n`);
          }
        }
        io.out("\n");

        io.out("3. Chat provider (optional):\n");
        if (readyModel !== null) {
          io.out(`   Ready: ${readyModel.provider} (${readyModel.model}).\n\n`);
        } else {
          io.out("   No provider is connected yet. You can edit keys by hand without one.\n");
          io.out("   To connect one without echoing your key to the terminal:\n");
          const paste = setupDeps.platform === "darwin" ? "pbpaste" : process.env.WAYLAND_DISPLAY ? "wl-paste" : "xclip -o -selection clipboard";
          io.out(`     Anthropic:   ${paste} | keyloom provider key set anthropic\n`);
          io.out(`     OpenRouter:  ${paste} | keyloom provider key set openrouter\n`);
          io.out("     ChatGPT:     codex login\n");
        }
        io.out("   Choose a provider and model in Settings or run these commands with your model ID.\n");
        io.out("     keyloom provider models codex\n");
        io.out("     keyloom provider use codex --model MODEL\n");
        io.out("     keyloom provider use openai --base-url http://localhost:11434/v1 --model MODEL\n");
        io.out("   Add --backup PROVIDER only if you want another provider to answer after a limit.\n\n");

        io.out("Setup complete. Run `keyloom web` to open the editor.\n");
        return;
      }

      const nextSteps: NextStep[] = [];
      if (layouts.length === 0) {
        nextSteps.push({ id: "add_keyboard", title: "Add or import your first keyboard", command: "keyloom web" });
      }
      if (macbookStatus !== null && macbookStatus.findings.some((f) => f.status === "fail" || f.status === "warn")) {
        nextSteps.push({ id: "remap_setup", title: "Set up or update MacBook kanata and VirtualHID driver", command: "keyloom remap setup" });
      }
      if (!docker.ok && docker.problem === "not-installed") {
        nextSteps.push({ id: "install_docker", title: "Install Docker for QMK/ZMK firmware builds", command: "keyloom doctor --install-docker" });
      } else if (!docker.ok && docker.canStart) {
        nextSteps.push({ id: "start_docker", title: "Start Docker for QMK/ZMK firmware builds", command: "keyloom doctor --start-docker" });
      }
      if (readyModel === null) {
        nextSteps.push({ id: "connect_provider", title: "Connect a chat provider (optional)", command: "keyloom provider status" });
      }
      nextSteps.push({ id: "open_app", title: "Open the keyloom editor", command: "keyloom web" });

      const macNeedsAttention = macbookStatus === null
        ? null
        : macbookStatus.findings.filter((f) => f.status === "fail" || f.status === "warn").map((f) => ({ code: f.code, name: f.name, status: f.status, detail: f.detail }));

      print(io, fmt, {
        json: {
          layouts_count: layouts.length,
          boards: [...new Set(layouts.map((l) => l.boardId))],
          provider: readyModel === null ? null : { provider: readyModel.provider, model: readyModel.model },
          docker: docker.ok
            ? { state: "running", engine: docker.engine, detail: `Docker ${docker.version}` }
            : { state: docker.problem, engine: docker.engine, detail: docker.reason },
          macbook: macbookStatus === null ? null : {
            kanata_version: macbookStatus.kanata.version,
            kanata_wanted: macbookStatus.kanata.wanted,
            driver_wanted: macbookStatus.driverVersion,
            attention: macNeedsAttention,
          },
          next_steps: nextSteps,
        },
        table: [
          "keyloom setup status",
          "",
          `Keyboards:  ${layouts.length === 0 ? "none yet" : `${layouts.length} layout${layouts.length === 1 ? "" : "s"} (${[...new Set(layouts.map((l) => l.boardId))].join(", ")})`}`,
          `Provider:   ${readyModel === null ? "not configured (optional)" : `${readyModel.provider} (${readyModel.model})`}`,
          `Docker:     ${docker.ok ? `running (${docker.engine})` : `${docker.problem} (${docker.reason})`}`,
          ...(macbookStatus === null ? [] : [
            `MacBook:    kanata ${macbookStatus.kanata.version ?? "missing"} (target ${macbookStatus.kanata.wanted}), driver target ${macbookStatus.driverVersion ?? "8.9.0"}`,
          ]),
          "",
          "Next steps:",
          ...nextSteps.map((s, i) => `  ${i + 1}. ${s.title}: ${s.command}`),
        ].join("\n"),
      });
    });
}
