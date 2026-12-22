import { basename } from "node:path";
import { writeFile } from "node:fs/promises";
import type { Command } from "commander";
import { z } from "zod";
import { UsageError, dataDir, boardDevView } from "../../app/index.ts";
import { processAlive, readRecord } from "../../server/running-server.ts";
import { EXIT } from "../errors.ts";
import type { Io } from "../output.ts";
import { liveActions } from "./live-actions.ts";

function connection(dir: string) {
  const record = readRecord(dir);
  if (!record || !processAlive(record.pid)) {
    throw new UsageError("Start keyloom serve --no-open with the same --data-dir in another terminal.");
  }
  const url = URL.parse(record.url);
  const token = url?.searchParams.get("t");
  if (!url || url.protocol !== "http:" || url.hostname !== "127.0.0.1" || !url.port || !token || url.username || url.password) {
    throw new UsageError("Invalid local server record. Restart keyloom.");
  }
  return { origin: url.origin, token };
}

async function readInput(file: string, upload: boolean) {
  try {
    const source = file === "-" ? Bun.stdin : Bun.file(file);
    if (upload) return await source.arrayBuffer();
    const text = await source.text();
    JSON.parse(text);
    return text;
  } catch {
    throw new UsageError(upload ? "Cannot read the upload." : "Cannot read JSON. Supply a JSON file or use --input - for stdin.");
  }
}

async function output(response: Response, io: Io, out?: string): Promise<number> {
  if (!response.ok) {
    const text = await response.text();
    io.err(text + "\n");
    if (response.status === 404) return EXIT.notFound;
    if (response.status === 409) return text.includes('"stale_base"') ? EXIT.staleBase : EXIT.validation;
    return response.status >= 500 ? EXIT.bug : EXIT.usage;
  }
  if (out) {
    if (!["application/octet-stream", "application/zip"].includes(response.headers.get("content-type") ?? "")) throw new UsageError("Expected a file.");
    const bytes = await response.bytes();
    try {
      await writeFile(out, bytes, { flag: "wx" });
    } catch {
      throw new UsageError("Cannot save the artifact. Choose a new file in a writable directory.");
    }
    io.out(JSON.stringify({ path: out, bytes: bytes.length }) + "\n");
  } else if (response.headers.get("content-type")?.startsWith("text/event-stream") && response.body) {
    const decoder = new TextDecoder();
    for await (const chunk of response.body) io.out(decoder.decode(chunk, { stream: true }));
    io.out(decoder.decode());
  } else {
    io.out(response.status === 204 ? "{}\n" : JSON.stringify(await response.json()) + "\n");
  }
  return EXIT.ok;
}

export function registerLiveCommands(program: Command, io: Io, state: { exitCode: number }) {
  const live = program.command("live").description("control the desktop app or keyloom serve in this data directory (JSON or event stream)");
  live.addHelpText("after", "\nUse --input <file|-> for JSON. Use --schema on a JSON action to see its fields.\nStart with live layouts or live windows. A write can trigger automatic sync.");
  live.command("actions").description("list live server commands and their arguments as JSON").action(() => {
    io.out(JSON.stringify(Object.entries(liveActions).map(([name, [method, path, input]]) => ({
      name, method, path, input: input instanceof z.ZodType ? "json" : input === "upload" ? "file" : null,
      output: input === "download" || name === "keyboard-contribute" ? "file"
        : ["events", "agent-events", "chat"].includes(name) ? "stream" : "json",
    }))) + "\n");
  });
  live.command("board-dev <dir>").description("read the board development view from disk").action(async (dir: string) => {
    io.out(JSON.stringify(await boardDevView(dir)) + "\n");
  });
  for (const [name, [method, pattern, input]] of Object.entries(liveActions)) {
    const [path = "", query] = pattern.split("?");
    const keys = query?.split("&") ?? [];
    const download = input === "download" || name === "keyboard-contribute";
    const cmd = live.command(name).description(method + " /api/" + path + (input instanceof z.ZodType ? " (--schema for JSON fields)" : ""));
    for (const [param] of path.matchAll(/:\w+/g)) cmd.argument("<" + param.slice(1) + ">");
    for (const key of keys) cmd.option("--" + key + " <value>", "set " + key);
    if (input instanceof z.ZodType) cmd.option("--schema", "print the JSON input schema and exit").option("--input <file>", "read JSON from a file or - for stdin");
    if (input === "upload") cmd.requiredOption("--input <file>", "upload a file or - for stdin");
    if (download) cmd.option("--out <file>", "save to a new file");
    cmd.action(async () => {
      const opts = cmd.opts();
      if (input instanceof z.ZodType && opts.schema) {
        io.out(JSON.stringify(z.toJSONSchema(input, { io: "input" })) + "\n");
        return;
      }
      if (download && !opts.out) throw new UsageError("Supply --out <file>.");
      if (input instanceof z.ZodType && !opts.input && !input.safeParse({}).success) {
        throw new UsageError("Supply --input <file|->. Use --schema to see the JSON fields.");
      }
      const body = opts.input ? await readInput(opts.input, input === "upload")
        : input === "cancel" ? '{"version":1}' : method === "POST" ? "{}" : undefined;
      const { origin, token } = connection(dataDir(program.opts().dataDir));
      let i = 0;
      const route = path.replace(/:\w+/g, () => {
        const id = cmd.args[i++];
        if (!id || id === "." || id === "..") throw new UsageError("Supply a valid ID.");
        return encodeURIComponent(id);
      });
      const url = new URL("/api/" + route, origin);
      if (input === "upload" && opts.input !== "-" && !opts.filename) opts.filename = basename(opts.input);
      for (const key of keys) if (opts[key] !== undefined) url.searchParams.set(key, opts[key]);
      const headers = new Headers({ "x-keyloom-token": token });
      if (body !== undefined) headers.set("content-type", input === "upload" ? "application/octet-stream" : "application/json");
      const init: RequestInit = { method, headers, redirect: "error" };
      if (body !== undefined) init.body = body;
      try {
        const response = await fetch(url, init);
        state.exitCode = await output(response, io, opts.out);
      } catch (err) {
        if (err instanceof UsageError) throw err;
        throw new UsageError("No complete reply from keyloom. Check the server and the action status before trying again.");
      }
    });
  }
}
