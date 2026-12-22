import { expect, test } from "bun:test";
import { z } from "zod";
import { join } from "node:path";
import { closeApp, importLayout, openApp } from "../../src/app/index.ts";
import { appEditorBackend } from "../../src/cli/editor-backend.ts";
import { appLayoutSource } from "../../src/cli/serve.ts";
import { FIXTURE_DIR } from "../helpers/board.ts";
import { setKey } from "../helpers/ops.ts";
import { runCli } from "../../src/cli/main.ts";
import { liveActions } from "../../src/cli/commands/live-actions.ts";
import { announceServer } from "../../src/server/running-server.ts";
import { startServer } from "../../src/server/start-server.ts";
import { tempDir } from "../helpers/tmp.ts";

declare const WebSocket: new (url: string, options: Bun.WebSocketOptions) => WebSocket;

async function cli(dir: string, ...args: string[]) {
  let out = "";
  let err = "";
  const code = await runCli(["--data-dir", dir, "live", ...args], {
    isTTY: false, out: t => { out += t; }, err: t => { err += t; },
  });
  return { code, out, err };
}

test("every JSON action explains its input offline", async () => {
  const dir = tempDir();
  for (const [name, [, path, input]] of Object.entries(liveActions)) {
    if (!(input instanceof z.ZodType)) continue;
    const result = await cli(dir, name, ...Array.from(path.matchAll(/:\w+/g), () => "id"), "--schema");
    expect(result.code).toBe(0);
    expect(JSON.parse(result.out).$schema).toContain("json-schema");
  }
  expect((await cli(dir, "layouts")).err).toContain("serve --no-open");
});

test("live commands use the selected server, preserve IDs and stream errors without exposing its token", async () => {
  const dir = tempDir();
  const seen: string[] = [];
  const server = startServer({ port: 0, source: { list: async () => [], get: async ref => { seen.push(ref); return null; } } });
  const forget = announceServer(dir, server.url, { version: "test", protocol: 1 });
  try {
    expect(JSON.parse((await cli(dir, "layouts")).out)).toEqual({ layouts: [] });
    const missing = await cli(dir, "layout", "a/b ?#");
    expect(seen).toEqual(["a/b ?#"]);
    expect(missing.code).toBe(3);
    expect(missing.err).not.toContain(server.token);
    expect((await cli(dir, "layout", "..")).code).toBe(2);
    const origin = new URL(server.url).origin;
    expect((await fetch(origin + "/api/windows")).status).toBe(401);
    expect((await fetch(origin + "/api/windows/connect?t=" + server.token, { headers: { origin: "https://example.org" } })).status).toBe(403);
    const socket = new WebSocket(origin.replace("http:", "ws:") + "/api/windows/connect?t=" + server.token, { headers: { origin } });
    try {
      await new Promise<void>((resolve, reject) => {
        socket.onopen = () => resolve();
        socket.onerror = () => reject(new Error("Window connection failed"));
      });
      socket.onmessage = e => {
        const { id, action } = JSON.parse(e.data);
        socket.send(JSON.stringify({ id, result: action }));
      };
      const [id] = JSON.parse((await cli(dir, "windows")).out).windows;
      const path = join(dir, "action.json");
      await Bun.write(path, '{"action":"inspect"}');
      expect(JSON.parse((await cli(dir, "window", id, "--input", path)).out)).toEqual({ action: "inspect" });
    } finally {
      socket.close();
    }
  } finally {
    forget();
    server.stop();
  }
});

test("live sends JSON and raw imports, saves binary replies once and streams events", async () => {
  const dir = tempDir();
  const file = join(dir, "input.json");
  const out = join(dir, "firmware.bin");
  await Bun.write(file, '{"name":"test"}');
  const server = Bun.serve({ hostname: "127.0.0.1", port: 0, async fetch(req) {
    const url = new URL(req.url);
    if (url.pathname === "/api/events") return new Response("data: ok\n\n", { headers: { "content-type": "text/event-stream" } });
    if (url.pathname.endsWith("/artifact")) return new Response(new Uint8Array([255, 0]), { headers: { "content-type": "application/octet-stream" } });
    return Response.json([req.method, url.pathname, url.searchParams.get("filename"), req.headers.get("content-type"), await req.text()]);
  } });
  const forget = announceServer(dir, server.url.origin + "/?t=test", { version: "test", protocol: 1 });
  try {
    expect(JSON.parse((await cli(dir, "config-rename", "one", "--input", file)).out)).toEqual(["POST", "/api/configs/one/rename", null, "application/json", '{"name":"test"}']);
    expect(JSON.parse((await cli(dir, "import", "--input", file, "--board", "a/b")).out)).toEqual(["POST", "/api/import", "input.json", "application/octet-stream", '{"name":"test"}']);
    expect((await cli(dir, "events")).out).toBe("data: ok\n\n");
    expect((await cli(dir, "artifact", "id", "--out", out)).code).toBe(0);
    expect((await cli(dir, "artifact", "id", "--out", out)).code).toBe(2);
    expect(await Bun.file(out).bytes()).toEqual(new Uint8Array([255, 0]));
  } finally {
    forget();
    server.stop(true);
  }
});

test("the live editor checks, applies, refuses a stale repeat and undoes through the same server", async () => {
  const dir = tempDir();
  const app = openApp({ dataDir: dir });
  const server = startServer({ port: 0, source: appLayoutSource(app), editor: appEditorBackend(app) });
  const forget = announceServer(dir, server.url, { version: "test", protocol: 1 });
  try {
    const { revisionId } = await importLayout(app, { board: "zsa/moonlander", source: FIXTURE_DIR });
    const file = join(dir, "edit.json");
    const send = (action: string) => cli(dir, action, "synchronized", "--input", file);
    const binding = async () => JSON.parse((await cli(dir, "layout", "synchronized")).out).document.layers[0].bindings[6];
    const edit = { baseRevisionId: revisionId, ops: setKey(6, "F17"), summary: "Use F17" };
    await Bun.write(file, JSON.stringify(edit));
    expect(JSON.parse((await send("check")).out).validation.ok).toBe(true);
    expect(await binding()).toEqual({ kind: "key", code: "F16" });
    const applied = JSON.parse((await send("apply")).out);
    expect(await binding()).toEqual({ kind: "key", code: "F17" });
    expect((await send("apply")).code).toBe(5);
    await Bun.write(file, JSON.stringify({ revisionId: applied.revisionId }));
    expect((await send("undo")).code).toBe(0);
    expect(await binding()).toEqual({ kind: "key", code: "F16" });
  } finally {
    forget();
    server.stop();
    closeApp(app);
  }
});
