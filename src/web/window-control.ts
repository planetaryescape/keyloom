import type { WindowAction } from "../api/window.ts";

const selector = 'button,a[href],input,textarea,select,summary,[role],[tabindex],[draggable=true],[contenteditable=true]';

function visible(el: HTMLElement) {
  return el.isConnected && el.getClientRects().length > 0 && getComputedStyle(el).visibility === "visible" && !el.closest("[inert]");
}

function point(el: HTMLElement) {
  const rect = el.getBoundingClientRect();
  return { clientX: rect.left + rect.width / 2, clientY: rect.top + rect.height / 2 };
}

function fill(el: HTMLElement, value: string) {
  if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement)
    || el.matches('[readonly],[type="file"]')) throw new Error("Choose an editable field.");
  let proto = Object.getPrototypeOf(el);
  let setter: ((value: string) => void) | undefined;
  while (proto && !setter) {
    setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
    proto = Object.getPrototypeOf(proto);
  }
  if (!setter) throw new Error("Cannot edit this field.");
  setter.call(el, value);
  el.dispatchEvent(new window.Event("input", { bubbles: true }));
  el.dispatchEvent(new window.Event("change", { bubbles: true }));
}

export function windowDriver() {
  const controls = new Map<number, HTMLElement>();
  let next = 0;
  function find(target: number) {
    const el = controls.get(target);
    if (!el || !visible(el) || el.matches(':disabled,[aria-disabled="true"]')) throw new Error("Control unavailable. Inspect the window again.");
    return el;
  }
  return async (action: WindowAction, expiresAt: number) => {
    if (!(Date.now() < expiresAt)) throw new Error("Window action expired. Inspect the window again.");
    if (action.action === "inspect") {
      controls.clear();
      const items = Array.from(document.querySelectorAll<HTMLElement>(selector)).filter(visible).map((el) => {
        const target = ++next;
        controls.set(target, el);
        return {
          target, tag: el.localName, role: el.getAttribute("role"), label: el.getAttribute("aria-label") || el.title || el.innerText,
          disabled: el.matches(':disabled,[aria-disabled="true"]'), pressed: el.getAttribute("aria-pressed"),
          selected: el.getAttribute("aria-selected"), checked: el instanceof HTMLInputElement ? el.checked : el.getAttribute("aria-checked"),
          keyIndex: el.dataset.keyIndex, placeholder: el.getAttribute("placeholder"),
          options: el instanceof HTMLSelectElement ? Array.from(el.options, o => ({ label: o.label, value: o.value, selected: o.selected })) : undefined,
        };
      });
      return { text: document.body.innerText, controls: items };
    }
    const el = find(action.target);
    el.scrollIntoView({ block: "nearest", inline: "nearest" });
    if (action.action === "fill") {
      fill(el, action.value);
      return { dispatched: true };
    }
    const { altKey = false, ctrlKey = false, shiftKey = false, metaKey = false } = action;
    const mouse = { altKey, ctrlKey, shiftKey, metaKey, ...point(el), bubbles: true, cancelable: true, pointerType: "mouse", isPrimary: true };
    switch (action.action) {
      case "focus": el.focus(); break;
      case "key":
        el.focus();
        el.dispatchEvent(new KeyboardEvent("keydown", { ...mouse, key: action.key, code: action.code ?? "" }));
        el.dispatchEvent(new KeyboardEvent("keyup", { ...mouse, key: action.key, code: action.code ?? "" }));
        break;
      case "leave":
        el.dispatchEvent(new window.PointerEvent("pointerout", mouse));
        el.dispatchEvent(new window.MouseEvent("mouseout", mouse));
        break;
      case "blur": el.blur(); break;
      case "hover":
        el.dispatchEvent(new window.PointerEvent("pointerover", mouse));
        el.dispatchEvent(new window.PointerEvent("pointermove", mouse));
        el.dispatchEvent(new window.MouseEvent("mouseover", mouse));
        break;
      case "click":
      case "contextmenu":
        el.dispatchEvent(new window.PointerEvent("pointerdown", { ...mouse, buttons: 1 }));
        if (el.dispatchEvent(new window.MouseEvent("mousedown", { ...mouse, buttons: 1 }))) el.focus();
        el.dispatchEvent(new window.PointerEvent("pointerup", mouse));
        el.dispatchEvent(new window.MouseEvent("mouseup", mouse));
        el.dispatchEvent(new window.MouseEvent(action.action, { ...mouse, detail: 1 }));
        break;
      case "drag": {
        const to = find(action.to);
        if (el.draggable) {
          const init = { ...mouse, dataTransfer: new DataTransfer() };
          el.dispatchEvent(new DragEvent("dragstart", init));
          await new Promise(resolve => setTimeout(resolve, 0));
          to.dispatchEvent(new DragEvent("dragover", { ...init, ...point(to) }));
          to.dispatchEvent(new DragEvent("drop", { ...init, ...point(to) }));
          el.dispatchEvent(new DragEvent("dragend", init));
        } else {
          el.dispatchEvent(new window.PointerEvent("pointerdown", { ...mouse, buttons: 1 }));
          to.scrollIntoView({ block: "nearest" });
          to.dispatchEvent(new window.PointerEvent("pointermove", { ...mouse, ...point(to), buttons: 1 }));
          to.dispatchEvent(new window.PointerEvent("pointerup", { ...mouse, ...point(to) }));
        }
        break;
      }
    }
    return { dispatched: true };
  };
}

export function connectWindow(token: string, delay = 1000) {
  const url = new URL("/api/windows/connect", location.href);
  url.protocol = "ws:";
  url.searchParams.set("t", token);
  const socket = new WebSocket(url);
  const drive = windowDriver();
  socket.onmessage = async event => {
    const { id, action, expiresAt } = JSON.parse(event.data);
    try {
      const result = await drive(action, expiresAt);
      if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ id, result }));
    } catch (err) {
      if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ id, error: err instanceof Error ? err.message : "Action failed." }));
    }
  };
  socket.onopen = () => { delay = 1000; };
  socket.onclose = () => setTimeout(() => connectWindow(token, Math.min(delay * 2, 60000)), delay);
}
