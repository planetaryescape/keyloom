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
});
