// The kanata client keeps one connection per port (D-667): kanata 1.12.0 leaks a descriptor for every client that disconnects.
import { afterEach, describe, expect, test } from "bun:test";
import { join } from "node:path";
import { KanataConnectionError, fakeKeyNames, hello, layerNames } from "../../../src/firmware/kanata/client.ts";
import { type FakeKanata, startFakeKanata } from "../../helpers/fake-kanata.ts";

let fake: FakeKanata | undefined;
afterEach(() => fake?.stop());

describe("the kanata client", () => {
  test("requests to one port share one connection, as the sync poll's do", async () => {
    fake = startFakeKanata();
    const e = { port: fake.port };
    for (let i = 0; i < 5; i++) await Promise.all([fakeKeyNames(e), layerNames(e)]);
    expect(fake.commands).toHaveLength(10);
    expect(fake.opens()).toBe(1);
  });

  test("requests sent together each get their own answer", async () => {
    fake = startFakeKanata();
    const e = { port: fake.port };
    const [keys, names, hi] = await Promise.all([fakeKeyNames(e), layerNames(e), hello(e)]);
    expect(keys).toEqual([]);
    expect(names).toEqual(["base"]);
    expect(hi.version).toBe("1.12.0");
  });

  test("a kanata that restarts on the same port is reached on a new connection", async () => {
    fake = startFakeKanata();
    const port = fake.port;
    expect(await layerNames({ port })).toEqual(["base"]);
    fake.stop();
    await expect(layerNames({ port })).rejects.toMatchObject({ refused: true });
    fake = startFakeKanata({ port });
    expect(await layerNames({ port })).toEqual(["base"]);
    expect(fake.opens()).toBe(1);
  });

  test("after a request times out, the next one is answered on a fresh connection and not given the late answer", async () => {
    let opens = 0;
    const server = Bun.listen({
      hostname: "127.0.0.1",
      port: 0,
      socket: {
        open() {
          opens++;
        },
        data(s, chunk) {
          const cmd = JSON.parse(Buffer.from(chunk).toString("utf8").trim()) as Record<string, unknown>;
          // The first connection answers late, after the client gave up; a new one answers at once.
          const answer = () => s.write(`${JSON.stringify("RequestLayerNames" in cmd ? { LayerNames: { names: [`conn${opens}`] } } : { HelloOk: { version: "x" } })}\n`);
          if (opens === 1) setTimeout(answer, 300);
          else answer();
        },
      },
    });
    try {
      const e = { port: server.port };
      const late = await layerNames(e, 100).catch((err: Error) => err);
      expect(late).toBeInstanceOf(KanataConnectionError);
      expect((late as Error).message).toContain("within 100 ms");
      expect(await layerNames(e, 1000)).toEqual(["conn2"]);
      expect(opens).toBe(2);
    } finally {
      server.stop(true);
    }
  });

  test("an open connection doesn't keep a command running once its work is done", async () => {
    fake = startFakeKanata();
    const client = join(import.meta.dir, "..", "..", "..", "src", "firmware", "kanata", "client.ts");
    const script = `import { layerNames } from ${JSON.stringify(client)}; console.log(JSON.stringify(await layerNames({ port: ${fake.port} })));`;
    const started = Date.now();
    const p = Bun.spawn([process.execPath, "-e", script], { stdout: "pipe", stderr: "pipe" });
    const exited = await Promise.race([p.exited, Bun.sleep(5000).then(() => "hung" as const)]);
    if (exited === "hung") p.kill();
    expect(exited).toBe(0);
    expect((await new Response(p.stdout).text()).trim()).toBe('["base"]');
    expect(Date.now() - started).toBeLessThan(5000);
  }, 10_000);
});
