import { expect, test } from "bun:test";
import type { DetectedKeyboard } from "../../src/api/detected-keyboards.ts";
import type { BoardChoice } from "../../src/api/http.ts";
import { welcomeLead } from "../../src/web/keyboards/onboarding-words.ts";
import { KeyboardWelcome } from "../../src/web/keyboards/KeyboardWelcome.tsx";
import { act, answerReads, mount, press, setUpDom } from "../helpers/dom.tsx";

await setUpDom();

const corne: BoardChoice = {
  id: "keebart/corne-choc-pro-bt", name: "Corne Choc Pro BT", vendor: "Keebart", firmware: "zmk", keyCount: 46, importers: ["zmk-keymap"],
};
const left: DetectedKeyboard = {
  device: { vendorId: "0x1d50", productId: "0x615e", product: "Corne Choc BT L", maker: "ZMK Project", bcdDevice: null, serial: null },
  status: "known", knownBoard: { id: corne.id, name: corne.name }, candidates: [], ambiguous: false, next: "",
};
const right = { ...left, device: { ...left.device, product: "Corne Choc BT R" } };

function welcome(setupBoards: DetectedKeyboard[], live = true, onMade: (id: string) => void = () => {}) {
  return <KeyboardWelcome token="t" sync={{ newKeyboards: [], setupBoards, live }}
    choices={[{ ...corne, id: "foostan/corne", keyCount: 42, name: "Corne", vendor: "foostan" }, corne]}
    sources={[]} onMade={onMade} onManage={() => {}} />;
}

test("Not now keeps the connected Corne visible and selectable in the catalogue", async () => {
  answerReads({ "/api/keyboards/collection": { keyboards: [] } });
  const page = await mount(welcome([left]));
  await press("Not now");
  expect(document.body.textContent).toContain("Corne Choc Pro BT is connected via USB");
  expect(document.body.textContent).not.toContain("Connect a keyboard or choose");
  const row = document.querySelector<HTMLButtonElement>(".onboarding-catalogue button");
  expect(row?.textContent).toContain("Corne Choc Pro BT");
  expect(row?.textContent).toContain("Keebart Connected");
  await act(async () => row?.click());
  expect(document.body.textContent).toContain("Connected via USB");
  expect(document.body.textContent).toContain("Set up your Corne Choc Pro BT");
  await press("Not now");
  await page.render(welcome([left, right]));
  expect(document.body.textContent).toContain("Corne Choc Pro BT is connected via USB");
  await page.render(welcome([right]));
  expect(document.body.textContent).toContain("Corne Choc Pro BT is connected via USB");
  await page.render(welcome([]));
  expect(document.body.textContent).not.toContain("Connected");
  expect(document.body.textContent).toContain("Connect a keyboard or choose");
  await page.render(welcome([left]));
  expect(document.body.textContent).toContain("Corne Choc Pro BT is connected via USB");
  expect(document.body.textContent).not.toContain("Set up your Corne Choc Pro BT");
});

test("setup follows live USB status even when opened from the catalogue before plugging in", async () => {
  answerReads({ "/api/keyboards/collection": { keyboards: [] } });
  const page = await mount(welcome([]));
  await act(async () => document.querySelector<HTMLButtonElement>(".onboarding-catalogue button:last-child")?.click());
  expect(document.body.textContent).toContain("Set up your Corne Choc Pro BT");
  expect(document.body.textContent).toContain("Set up a keyboard");
  await page.render(welcome([left]));
  expect(document.body.textContent).toContain("Connected via USB");
  await page.render(welcome([left], false));
  expect(document.body.textContent).not.toContain("Connected via USB");
  await page.render(welcome([left]));
  expect(document.body.textContent).toContain("Connected via USB");
  await page.render(welcome([]));
  expect(document.body.textContent).toContain("Set up a keyboard");
});

test("a Corne read survives the bootloader disconnect and can be cancelled", async () => {
  answerReads({ "/api/keyboards/collection": { keyboards: [] }, "/api/keyboards/read": { state: "manual" } });
  const marked = { ...left, buildKey: "123456ABCDEF", device: { ...left.device, serial: "keyloom/123456ABCDEF-L:PRIVATE" } };
  const page = await mount(welcome([marked]));
  expect(document.querySelector(".nb-transfer")?.hasAttribute("open")).toBe(false);
  await press("Read layout from keyboard");
  await page.render(welcome([]));
  expect(document.body.textContent).toContain("Press reset twice on the left half");
  expect(document.querySelector('[role="progressbar"]')?.hasAttribute("aria-valuenow")).toBe(false);
  await press("Cancel read");
  expect(document.querySelector('[role="progressbar"]')).toBeNull();
  expect(document.body.textContent).not.toContain("Waiting for");
  await page.render(welcome([marked]));
  expect(document.body.textContent).toContain("Read layout from keyboard");
});

test("a read previews the config before saving and hides the read action for the wrong half", async () => {
  const marked = { ...left, buildKey: "123456ABCDEF", device: { ...left.device, serial: "keyloom/123456ABCDEF-L:PRIVATE" } };
  const layout = { schemaVersion: 1, boardId: corne.id, firmware: "zmk", layers: [{ id: "base", name: "Everyday", bindings: Array(46).fill({ kind: "none" }) }], combos: [], macros: [], tapDances: [], holdTapProfiles: [], conditionalLayers: [], settings: [], passthrough: [] };
  answerReads({ "/api/keyboards/collection": { keyboards: [] }, "/api/keyboards/read": { state: "ready", previewId: crypto.randomUUID(), layout }, "/api/keyboards/read/save": { layoutId: "home", revisionId: "rev", name: "Recovered Corne" } });
  const page = await mount(welcome([{ ...marked, device: { ...right.device, serial: "keyloom/123456ABCDEF-R" } }]));
  expect(document.body.textContent).not.toContain("Read layout from keyboard");
  const saved: string[] = [];
  await page.render(welcome([marked], true, id => saved.push(id)));
  await press("Read layout from keyboard");
  await page.render(welcome([], true, id => saved.push(id)));
  expect(document.body.textContent).toContain("Everyday");
  expect(document.body.textContent).toContain("Save layout");
  expect(document.body.textContent).toContain("46 keys per layer");
  expect(document.body.textContent).toContain("Your keyboard stays as it is.");
  expect(saved).toEqual([]);
  await press("Save layout");
  expect(saved).toEqual(["home"]);
  expect(document.body.textContent).not.toContain("Import a layout");
});

test("step one resumes the saved selection or starts another layout for the same board", async () => {
  answerReads({ "/api/keyboards/collection": { keyboards: [] } });
  const resumed: string[] = [];
  const marked = { ...left, buildKey: "123456ABCDEF", device: { ...left.device, serial: "keyloom/123456ABCDEF-L" } };
  await mount(<KeyboardWelcome token="t" choices={[corne]} sync={{ newKeyboards: [], setupBoards: [marked], live: true }}
    sources={[{ id: "home", name: "Home", boardId: corne.id, boardName: corne.name, note: null }]}
    guide={{ id: "home", resume: id => resumed.push(id) }} onMade={() => {}} onManage={() => {}} />);
  expect(document.body.textContent).toContain("Corne Choc Pro BT · Home · Selected");
  expect(document.body.textContent).not.toContain("Read layout from keyboard");
  await press("Continue");
  expect(resumed).toEqual(["home"]);
  await act(async () => document.querySelector<HTMLButtonElement>(".onboarding-catalogue button")?.click());
  expect(document.body.textContent).toContain("Import a layout");
  expect(document.body.textContent).toContain("Read layout from keyboard");
});

test("a live build offers the exact layout from the original computer without showing the device serial", async () => {
  answerReads({ "/api/keyboards/collection": { keyboards: [] } });
  const marked = { ...left, buildKey: "123456ABCDEF", device: { ...left.device, serial: "keyloom/123456ABCDEF-L:PRIVATE" } };
  const page = await mount(welcome([marked, { ...right, buildKey: marked.buildKey }]));
  expect(document.body.textContent).toContain("Your Corne Choc Pro BT is running a keyloom layout");
  expect(document.body.textContent).toContain("123456ABCDEF");
  expect(document.body.textContent).toContain("More → Keyboards → Export by code");
  expect(document.body.textContent).not.toContain("PRIVATE");
  expect(document.body.textContent).not.toContain("has no config");
  await page.render(welcome([marked, { ...right, buildKey: "ABCDEF123456" }]));
  expect(document.body.textContent).not.toContain("123456ABCDEF");
  await page.render(welcome([marked, right]));
  expect(document.body.textContent).not.toContain("123456ABCDEF");
  await page.render(welcome([marked], false));
  expect(document.body.textContent).not.toContain("123456ABCDEF");
  await page.render(welcome([left]));
  expect(document.body.textContent).toContain("on this computer");
  expect(document.body.textContent).not.toContain("running a keyloom layout");
});

test("the USB message never guesses one name for an unknown board or several boards", () => {
  const unknown: DetectedKeyboard = { ...left, status: "unknown", knownBoard: null };
  expect(welcomeLead(null, true, [unknown])).toContain("A keyboard is connected via USB");
  expect(welcomeLead(null, true, [left, unknown])).toContain("Keyboards are connected via USB");
});
