import { expect, test } from "bun:test";
import { useEffect, useRef } from "react";
import { SidePanel, type PanelMode } from "../../src/web/shell/SidePanel.tsx";
import { SheetHead } from "../../src/web/shell/Sheet.tsx";
import { mount, setUpDom } from "../helpers/dom.tsx";

await setUpDom();

function OwnFocus({ name, shown }: { name: string; shown: boolean }) {
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (shown) field.current?.focus();
  }, [shown]);
  return (
    <section>
      <SheetHead title={name} closeLabel={`Close ${name}`} onClose={() => {}} />
      <input ref={field} aria-label={name} />
    </section>
  );
}

const panel = (mode: PanelMode) => (
  <>
    <button type="button">History</button>
    <SidePanel
      mode={mode}
      summary={null}
      key_={<OwnFocus name="Key" shown={mode === "key"} />}
      chat={<OwnFocus name="Chat" shown={mode === "chat"} />}
      repeat={null}
      history={mode === "history" ? <section><SheetHead title="History" closeLabel="Close the history" onClose={() => {}} /></section> : null}
      combo={null}
      library={null}
      settings={null}
      size="half"
      viewportHeight={800}
      onSize={() => {}}
    />
  </>
);

test("opening a right sheet moves focus to its heading, and closing it returns focus to the opener (D-682)", async () => {
  const { render } = await mount(panel("summary"));
  const opener = [...document.querySelectorAll("button")].find((b) => b.textContent === "History");
  opener?.focus();
  await render(panel("history"));
  expect(document.activeElement?.tagName).toBe("H2");
  expect(document.activeElement?.textContent).toBe("History");
  expect(document.activeElement?.getAttribute("tabindex")).toBe("-1");
  await render(panel("summary"));
  expect(document.activeElement).toBe(opener ?? null);
});

test("the key card and the chat keep their own focus: the panel moves neither to its heading (D-682)", async () => {
  const { render } = await mount(panel("summary"));
  for (const mode of ["key", "chat", "key"] as const) {
    await render(panel(mode));
    expect(document.activeElement?.getAttribute("aria-label")).toBe(mode === "key" ? "Key" : "Chat");
    expect(document.activeElement?.tagName).toBe("INPUT");
  }
});
