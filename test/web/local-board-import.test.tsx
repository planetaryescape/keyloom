import { afterEach, describe, expect, test } from "bun:test";
import { previewLocalBoardFile } from "../../src/app/index.ts";
import { LocalBoardImport } from "../../src/web/keyboards/LocalBoardImport.tsx";
import { act, button, mount, press, setUpDom, type } from "../helpers/dom.tsx";

await setUpDom();

const board = (name: string, keys: number): string =>
  JSON.stringify({ keyboard_name: name, layouts: { LAYOUT: { layout: Array.from({ length: keys }, (_, i) => ({ x: i % 6, y: Math.floor(i / 6), matrix: [Math.floor(i / 6), i % 6] })) } } });

type Sent = { path: string; body: Record<string, unknown> };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const settle = () => act(async () => { await Bun.sleep(5); });
const text = () => document.body.textContent ?? "";

let restore: (() => void) | undefined;
afterEach(() => restore?.());

function serve(answer: (sent: Sent) => Promise<Response> | Response): Sent[] {
  const real = globalThis.fetch;
  restore = () => { globalThis.fetch = real; };
  const sent: Sent[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const one = { path: new URL(String(input), "http://127.0.0.1/").pathname, body: JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown> };
    sent.push(one);
    return answer(one);
  }) as typeof fetch;
  return sent;
}

const isPreview = (sent: Sent) => sent.path.endsWith("/preview");
const previewOf = (sent: Sent) => json(previewLocalBoardFile(sent.body as Parameters<typeof previewLocalBoardFile>[0]));

async function choose(file: { name: string; text: () => Promise<string> }): Promise<void> {
  const field = document.querySelector<HTMLInputElement>("input[type=file]");
  if (field === null) throw new Error("no file field");
  Object.defineProperty(field, "files", { configurable: true, value: [file] });
  await act(async () => { field.dispatchEvent(new window.Event("change", { bubbles: true })); });
  await settle();
}

const file = (name: string, content: string) => ({ name, text: async () => content });

describe("adding a keyboard from a layout file", () => {
  test("a failed variant change keeps the previous keyboard and a working selector", async () => {
    const layouts = { small: JSON.parse(board("Pad", 18)).layouts.LAYOUT, large: JSON.parse(board("Pad", 24)).layouts.LAYOUT };
    let fail = true;
    serve(one => {
      if (one.body.layout === "large" && fail) return json({ error: { code: "usage", message: "Could not read this variant." } }, 400);
      return previewOf(one);
    });
    await mount(<LocalBoardImport token="t" onBack={() => undefined} onAdded={() => {}} />);
    await choose(file("info.json", JSON.stringify({ keyboard_name: "Pad", layouts })));
    const selector = document.querySelector<HTMLSelectElement>(".local-board-fields select")!;
    const change = async (value: string) => {
      await act(() => { selector.value = value; selector.dispatchEvent(new Event("change", { bubbles: true })); });
      await settle();
    };
    await change("small");
    await change("large");
    expect(text()).toContain("Could not read this variant.");
    expect(selector.isConnected).toBe(true);
    expect(selector.value).toBe("small");
    fail = false;
    await change("large");
    expect(text()).toContain("24 keys · QMK");
  });

  test("Replace sends the board that was refused, and typing another name takes Replace away", async () => {
    const sent = serve((one) => {
      if (isPreview(one)) return previewOf(one);
      return one.body.force === true
        ? json({ boardId: "local/pad", name: "Pad", displayName: "Pad", warnings: [] })
        : json({ error: { code: "board_known", message: "Pad is already stored as local/pad. Pass --force to replace it." } }, 409);
    });
    let added: { id: string; name: string } | undefined;
    await mount(<LocalBoardImport token="t" onBack={() => undefined} onAdded={(got) => { added = got; }} />);
    await choose(file("info.json", board("Pad", 18)));
    expect(text()).toContain("keyloom can't build this board's firmware.");
    await press("Add keyboard");
    await settle();
    expect(text()).toContain("You already have a keyboard called Pad.");
    expect(text()).not.toContain("--force");
    await type("input.nb-blank-input", "Pad two");
    expect(button("Replace existing board")).toBeUndefined();
    await type("input.nb-blank-input", "Pad");
    await press("Add keyboard");
    await settle();
    await press("Replace existing board");
    await settle();
    expect(added).toEqual({ id: "local/pad", name: "Pad" });
    const [refused, forced] = sent.filter((one) => !isPreview(one)).slice(-2);
    expect(forced?.body).toEqual({ ...refused?.body, force: true });
  });

  test("a file chosen later wins, even when the earlier one takes longer to read", async () => {
    serve(previewOf);
    let release!: (content: string) => void;
    await mount(<LocalBoardImport token="t" onBack={() => undefined} onAdded={() => undefined} />);
    await choose({ name: "slow.json", text: () => new Promise<string>((resolve) => (release = resolve)) });
    await choose(file("fast.json", board("Fast", 18)));
    expect(text()).toContain("Fast");
    await act(async () => release(board("Slow", 24)));
    await settle();
    expect(text()).toContain("18 keys");
    expect(text()).not.toContain("Slow");
  });

  test("a file the browser can't read says so", async () => {
    serve(previewOf);
    await mount(<LocalBoardImport token="t" onBack={() => undefined} onAdded={() => undefined} />);
    await choose({ name: "gone.json", text: async () => { throw new Error("NotReadableError"); } });
    expect(text()).toContain("Your browser couldn't read gone.json. Choose it again.");
    expect(button("Choose a file")?.disabled).toBe(false);
  });
});
