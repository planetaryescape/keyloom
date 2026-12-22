import { describe, expect, test } from "bun:test";
import { runCli } from "../../src/cli/main.ts";
import type { Io } from "../../src/cli/output.ts";
import { tempDir } from "../helpers/tmp.ts";

describe("keyloom setup", () => {
  test("prints structured JSON readiness status and next steps when empty", async () => {
    const dir = tempDir();
    let out = "";
    let err = "";
    const io: Io = { out: (t) => void (out += t), err: (t) => void (err += t), isTTY: false };
    const code = await runCli(["setup", "--format", "json", "--data-dir", dir], io);
    expect(code).toBe(0);
    const body = JSON.parse(out);
    expect(body.layouts_count).toBe(0);
    expect(body.boards).toEqual([]);
    expect(Array.isArray(body.next_steps)).toBe(true);
    expect(body.next_steps.some((s: { id: string }) => s.id === "add_keyboard")).toBe(true);
    expect(body.next_steps.some((s: { id: string }) => s.id === "open_app")).toBe(true);
  });

  test("init alias prints readable table summary", async () => {
    const dir = tempDir();
    let out = "";
    const io: Io = { out: (t) => void (out += t), err: () => {}, isTTY: false };
    const code = await runCli(["init", "--format", "table", "--data-dir", dir], io);
    expect(code).toBe(0);
    expect(out).toContain("keyloom setup status");
    expect(out).toContain("Next steps:");
  });

  test("interactive TTY setup can create a MacBook starter layout and skip optional steps", async () => {
    const dir = tempDir();
    let out = "";
    const answers = ["", "3"];
    const io: Io = {
      out: (t) => void (out += t),
      err: () => {},
      isTTY: true,
      prompt: async () => answers.shift() ?? "",
    };
    const code = await runCli(["setup", "--format", "table", "--data-dir", dir], io);
    expect(code).toBe(0);
    expect(out).toContain("keyloom setup");
    expect(out).toContain("1. Choose your first keyboard:");
    expect(out).toContain("Setup complete. Run `keyloom web` to open the editor.");
  });
});
