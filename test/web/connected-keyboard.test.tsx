import { expect, test } from "bun:test";
import type { DetectedKeyboard } from "../../src/api/detected-keyboards.ts";
import type { BoardChoice } from "../../src/api/http.ts";
import { welcomeLead } from "../../src/web/keyboards/onboarding-words.ts";
import { KeyboardWelcome } from "../../src/web/keyboards/KeyboardWelcome.tsx";
import { act, answerReads, mount, press, setUpDom } from "../helpers/dom.tsx";

await setUpDom();

const corne: BoardChoice = {
  id: "keebart/corne-choc-pro-bt", name: "Corne Choc Pro BT", vendor: "Keebart", firmware: "zmk", keyCount: 42, importers: ["zmk-keymap"],
};
const left: DetectedKeyboard = {
  device: { vendorId: "0x1d50", productId: "0x615e", product: "Corne Choc BT L", maker: "ZMK Project", bcdDevice: null, serial: null },
  status: "known", knownBoard: { id: corne.id, name: corne.name }, candidates: [], ambiguous: false, next: "",
};
const right = { ...left, device: { ...left.device, product: "Corne Choc BT R" } };

function welcome(setupBoards: DetectedKeyboard[], live = true) {
  return <KeyboardWelcome token="t" sync={{ newKeyboards: [], setupBoards, live }}
    choices={[{ ...corne, id: "foostan/corne", name: "Corne", vendor: "foostan" }, corne]}
    sources={[]} onMade={() => {}} onManage={() => {}} />;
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
  expect(document.body.textContent).toContain("Your Corne Choc Pro BT has no config yet");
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
  expect(document.body.textContent).not.toContain("has no config yet");
});

test("setup follows live USB status even when opened from the catalogue before plugging in", async () => {
  answerReads({ "/api/keyboards/collection": { keyboards: [] } });
  const page = await mount(welcome([]));
  await act(async () => document.querySelector<HTMLButtonElement>(".onboarding-catalogue button:last-child")?.click());
  expect(document.body.textContent).toContain("Your Corne Choc Pro BT has no config yet");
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

test("the USB message never guesses one name for an unknown board or several boards", () => {
  const unknown: DetectedKeyboard = { ...left, status: "unknown", knownBoard: null };
  expect(welcomeLead(null, true, [unknown])).toContain("A keyboard is connected via USB");
  expect(welcomeLead(null, true, [left, unknown])).toContain("Keyboards are connected via USB");
});
