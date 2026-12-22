// PR #365 review: the sync popover is a dialog of data-menu-item buttons (D-677). Opening it focused the first item even when that one was
// off, and a disabled button takes no focus, so focus stayed on the trigger.
import { expect, test } from "bun:test";
import { Menu } from "../../src/web/shell/Menu.tsx";
import { mount, press, setUpDom } from "../helpers/dom.tsx";

await setUpDom();

test("opening a popup focuses its first item that is on", async () => {
  await mount(
    <Menu label="Sync" popupRole="dialog" trigger="Sync">
      {() => (
        <>
          <button type="button" data-menu-item disabled>Sync now</button>
          <button type="button" data-menu-item>Pause auto-apply</button>
        </>
      )}
    </Menu>,
  );
  await press("Sync");
  expect(document.activeElement?.textContent).toBe("Pause auto-apply");
  const enter = (repeat: boolean) => new window.KeyboardEvent("keydown", { key: "Enter", repeat, bubbles: true, cancelable: true });
  expect(document.activeElement?.dispatchEvent(enter(true))).toBe(false);
  expect(document.activeElement?.dispatchEvent(enter(false))).toBe(true);
});

test("opening a menu focuses its first item, not the checked one further down (D-682)", async () => {
  await mount(
    <Menu label="More" trigger="More">
      {() => (
        <>
          <button type="button" role="menuitem">Undo</button>
          <button type="button" role="menuitemradio" aria-checked="false">Light</button>
          <button type="button" role="menuitemradio" aria-checked="true">Match system</button>
        </>
      )}
    </Menu>,
  );
  await press("More");
  expect(document.activeElement?.textContent).toBe("Undo");
});
