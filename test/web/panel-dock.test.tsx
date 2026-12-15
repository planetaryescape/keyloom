import { expect, test } from "bun:test";
import { useState } from "react";
import { createPanelDock } from "../../src/web/shell/panel-dock.tsx";
import { act, mount, setUpDom } from "../helpers/dom.tsx";

await setUpDom();

function Editor() {
  const [key, setKey] = useState("Q");
  return <><button type="button" onClick={() => setKey("R")}>{key}</button><input aria-label="Why this change" /></>;
}

function Workspace({ narrow, revision = "one" }: { narrow: boolean; revision?: string }) {
  const [dock] = useState(createPanelDock);
  return (
    <main>
      <section>{narrow ? null : dock.outlet}</section>
      <aside>{narrow ? dock.outlet : null}</aside>
      {dock.render(<Editor key={revision} />)}
    </main>
  );
}

test("moving a key between the sheet and the floating card keeps the editor, focus and reason until the revision changes", async () => {
  const root = await mount(<Workspace narrow />);
  const reason = document.querySelector("aside input") as HTMLInputElement;
  await act(() => document.querySelector("button")?.click());
  reason.value = "Keep both letters";
  reason.focus();
  reason.setSelectionRange(5, 9);
  for (const narrow of [false, true]) {
    await root.render(<Workspace narrow={narrow} />);
    const parent = narrow ? "aside" : "section";
    expect(document.querySelector(`${parent} button`)?.textContent).toBe("R");
    expect(document.querySelector(`${parent} input`)).toBe(reason);
    expect(document.activeElement).toBe(reason);
    expect(reason.value).toBe("Keep both letters");
    expect([reason.selectionStart, reason.selectionEnd]).toEqual([5, 9]);
  }
  await root.render(<Workspace narrow revision="two" />);
  expect(document.querySelector("button")?.textContent).toBe("Q");
  expect(document.querySelector("input")?.value).toBe("");
});
