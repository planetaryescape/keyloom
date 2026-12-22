import { buildProgram } from "../../src/cli/main.ts";
import { writeSite } from "./generated.ts";

type Command = ReturnType<typeof buildProgram>["commands"][number];
type Option = Command["options"][number];

const ROOT = "src/content/docs/docs/reference/cli";
let captured = "";
const program = buildProgram(
  { out: (text) => void (captured += text), err: () => {}, isTTY: false },
  { exitCode: 0, dataDir: "" },
);

const outsideCode = (text: string, change: (part: string) => string) => text.split(/(`[^`]*`)/).map((part, index) => (index % 2 === 1 ? part : change(part))).join("");
const prose = (text: string) => outsideCode(text, (part) => part.replace(/</g, "&lt;").replace(/\{/g, "&#123;")).trim();
const cell = (text: string) => prose(text.replace(/\s+/g, " ").replace(/\|/g, "\\|"));
const sentence = (text: string) => {
  const trimmed = prose(text);
  if (trimmed === "") return "";
  return `${trimmed.charAt(0).toUpperCase()}${trimmed.slice(1)}${/[.!?]$/.test(trimmed) ? "" : "."}`;
};
const visible = (command: Command) => command.createHelp().visibleCommands(command).filter((sub) => sub.name() !== "help");
const path = (command: Command): string => (command.parent === null ? command.name() : `${path(command.parent)} ${command.name()}`);

function usage(command: Command): string {
  return `${path(command)} ${command.usage().replace(/\s*\[command\]$/, " <command>")}`.trim();
}

function choices(option: Option): string {
  const parts = [cell(option.description)];
  if (option.argChoices !== undefined) parts.push(`One of ${option.argChoices.map((choice) => `\`${choice}\``).join(", ")}.`);
  if (option.defaultValue !== undefined && option.defaultValue !== false) parts.push(`Default: \`${String(option.defaultValueDescription ?? option.defaultValue)}\`.`);
  if (option.mandatory) parts.push("Required.");
  return parts.filter(Boolean).join(" ");
}

function afterHelp(command: Command): string {
  captured = "";
  command.outputHelp();
  const lines = captured.split("\n");
  const help = lines.findIndex((line) => /^\s+-h, --help/.test(line));
  if (help === -1) return "";
  const blank = lines.findIndex((line, index) => index > help && line.trim() === "");
  if (blank === -1) return "";
  const rest = lines.slice(blank).join("\n").trim();
  return rest.startsWith("Commands:") ? "" : rest;
}

function body(command: Command): string {
  const out: string[] = [];
  const text = sentence(command.description());
  if (text) out.push(text);
  out.push(`\`\`\`sh\n${usage(command)}\n\`\`\``);
  const args = command.registeredArguments.filter((arg) => arg.description);
  if (args.length > 0) out.push(["| Argument | Description |", "|---|---|", ...args.map((arg) => `| \`${arg.name()}\` | ${cell(arg.description)} |`)].join("\n"));
  const options = command.createHelp().visibleOptions(command).filter((option) => option.long !== "--help");
  if (options.length > 0) out.push(["| Option | Description |", "|---|---|", ...options.map((option) => `| \`${option.flags.replace(/\|/g, "\\|")}\` | ${choices(option)} |`)].join("\n"));
  const after = afterHelp(command);
  if (after) out.push(`\`\`\`text\n${after}\n\`\`\``);
  return out.join("\n\n");
}

function sections(command: Command, depth: number): string[] {
  return visible(command).flatMap((sub) => [`${"#".repeat(Math.min(depth, 4))} ${path(sub)}`, body(sub), ...sections(sub, depth + 1)]);
}

function table(command: Command): string {
  const rows = visible(command).map((sub) => {
    const args = sub.registeredArguments.map((arg) => (arg.required ? `<${arg.name()}>` : `[${arg.name()}]`));
    const flags = sub.createHelp().visibleOptions(sub).filter((option) => option.long !== "--help").map((option) => `\`${option.flags.replace(/\|/g, "\\|")}\``);
    return `| \`${[sub.name(), ...args].join(" ")}\` | ${cell(sub.description().replace(/ \(--schema for JSON fields\)$/, ""))} | ${flags.join("<br>")} |`;
  });
  return ["| `keyloom live …` | What it calls | Options |", "|---|---|---|", ...rows].join("\n");
}

const frontmatter = (fields: Record<string, string>, extra = "") =>
  `---\n${Object.entries(fields).map(([key, value]) => `${key}: ${JSON.stringify(value)}`).join("\n")}\neditUrl: false\n${extra}---`;
const plain = (text: string) => text.replace(/\s+/g, " ").trim();

const commands = visible(program);
for (const command of commands) {
  writeSite(
    `${ROOT}/${command.name()}.md`,
    `${[
      frontmatter({ title: `keyloom ${command.name()}`, description: plain(command.description()) }, `sidebar:\n  label: ${JSON.stringify(command.name())}\n`),
      body(command),
      ...(command.name() === "live"
        ? ["Commands that take `--schema` print the JSON fields they accept. `--input <file>` reads that JSON from a file, or from standard input with `-`. For `import`, `--input` is the layout file itself.", "## Every live command", table(command)]
        : sections(command, 2)),
    ].join("\n\n")}\n`,
  );
}

const globals = program.createHelp().visibleOptions(program);
writeSite(
  `${ROOT}/index.md`,
  `${[
    frontmatter({ title: "All commands", description: "Every keyloom command, generated from the CLI itself." }, "sidebar:\n  label: All commands\n  order: 0\n"),
    "Run `keyloom <command> --help` to see the same text in your terminal. For output formats, exit codes and scratch libraries, read [Use the CLI](/docs/reference/use-the-cli/).",
    ["| Command | What it does |", "|---|---|", ...commands.map((command) => `| [\`${command.name()}\`](/docs/reference/cli/${command.name()}/) | ${sentence(command.description()).replace(/\s+/g, " ").replace(/\|/g, "\\|")} |`)].join("\n"),
    "## Global options",
    "Put these before the command: `keyloom --format json layout list`.",
    ["| Option | Description |", "|---|---|", ...globals.map((option) => `| \`${option.flags}\` | ${choices(option)} |`)].join("\n"),
  ].join("\n\n")}\n`,
);

const count = (command: Command): number => visible(command).reduce((sum, sub) => sum + (visible(sub).length === 0 ? 1 : count(sub)), 0);
console.log(`${commands.length} pages, ${count(program)} commands`);
