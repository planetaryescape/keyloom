// Drives the refine loop (D-452) through the real app in headless Chrome and screenshots each step, so the cards can be checked at the
// comp widths without a model or a keyboard:
//
//   bun scripts/refine-journey.ts [outDir]     # default docs/research/refine-loop
//
// For each theme and width it starts scripts/dev-command-shift.ts on a scratch data directory (scripted model, no build or flash routes),
// asks for one Command–Shift key, answers both questions, and shoots: after-first (one proposal, question 1 of 2), after-revised (the old
// card superseded, question 2 of 2), after-final, and after-quick (a request with nothing to ask). A run applies the final
// proposal and records the decision it wrote, from the scratch database, in journey-transcript.md; one applies the proposal question 1
// refines (after-skipped); one applies a proposal that question 2 does not refine (after-closed). Chrome gets its own profile and debugging port; it never touches
// another browser, a running keyloom, or a real data directory.
import { Database } from "bun:sqlite";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ANSWER_1, ANSWER_2, CLOSE_FOLLOWUP, QUICK_REQUEST, REQUEST } from "../test/helpers/refine-journey.ts";

const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const OUT = process.argv[2] ?? join(import.meta.dir, "..", "docs", "research", "refine-loop");
const APP_PORT = 4493;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
mkdirSync(OUT, { recursive: true });

const profile = mkdtempSync(join(tmpdir(), "refine-journey-chrome-"));
// Port 0 lets Chrome pick a free debugging port and write it to its own profile, so the script can only reach the Chrome it started,
// never another browser already listening on a fixed port.
const chrome = Bun.spawn([CHROME, "--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run", "--disable-gpu", "--hide-scrollbars", "about:blank"], { stdout: "ignore", stderr: "ignore" });
// The profile and every run's data directory live in $TMPDIR and nothing else would remove them. `cleanup` stops the subprocesses and waits
// for them to exit before it removes the directories they write into. It runs at the normal end, after a failure and on Ctrl-C.
const scratch: string[] = [profile];
let demoServer: Bun.Subprocess | undefined;
const removeScratch = (dir: string) => rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
async function stop(child: Bun.Subprocess | undefined) {
  if (child === undefined || child.exitCode !== null) return;
  child.kill("SIGTERM");
  // A child that ignores SIGTERM must not leave the directory in place for ever.
  const stuck = await Promise.race([child.exited.then(() => false), sleep(5000).then(() => true)]);
  if (stuck) {
    child.kill("SIGKILL");
    await child.exited;
  }
}
async function cleanup() {
  await Promise.all([stop(chrome), stop(demoServer)]);
  for (const dir of scratch.splice(0)) removeScratch(dir);
}
for (const [signal, code] of [["SIGINT", 130], ["SIGTERM", 143]] as const) {
  process.once(signal, () => void cleanup().finally(() => process.exit(code)));
}
let targets: Array<{ type: string; webSocketDebuggerUrl: string }> = [];
for (let i = 0; i < 50 && targets.length === 0; i++) {
  await sleep(200);
  try {
    const port = (await Bun.file(join(profile, "DevToolsActivePort")).text()).split("\n")[0];
    // SAFETY: /json/list is Chrome's own DevTools target list; each entry has a type and, for a page, a webSocketDebuggerUrl.
    targets = ((await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()) as typeof targets).filter((t) => t.type === "page");
  } catch { /* not up yet */ }
}
if (targets[0] === undefined) {
  await cleanup();
  throw new Error("Chrome did not open a page to drive");
}
const ws = new WebSocket(targets[0].webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0;
const pending = new Map<number, (v: any) => void>();
const waiters: Array<{ method: string; resolve: () => void }> = [];
ws.onmessage = (m) => {
  const d = JSON.parse(String(m.data));
  if (d.id && pending.has(d.id)) { pending.get(d.id)?.(d.result); pending.delete(d.id); }
  if (d.method) for (const w of waiters.filter((x) => x.method === d.method)) { waiters.splice(waiters.indexOf(w), 1); w.resolve(); }
};
const send = (method: string, params: object = {}) => new Promise<any>((resolve) => { const n = ++id; pending.set(n, resolve); ws.send(JSON.stringify({ id: n, method, params })); });
const once = (method: string) => new Promise<void>((resolve) => waiters.push({ method, resolve }));
const js = async (expression: string) => (await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true })).result.value;
await send("Page.enable");

async function until(what: string, expression: string, ms = 15_000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await js(expression)) return;
    await sleep(150);
  }
  const shot = await send("Page.captureScreenshot", { format: "png" });
  writeFileSync(join(OUT, "journey-failed.png"), Buffer.from(shot.data, "base64"));
  throw new Error(`timed out waiting for ${what}. The page said: ${String(await js("document.body.innerText")).slice(0, 1500)}`);
}
const clickText = (text: string) => js(`(() => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent.includes(${JSON.stringify(text)})); if (!b) return false; b.click(); return true; })()`);
async function press(key: "Enter" | "Escape" | "Backspace") {
  const windowsVirtualKeyCode = { Enter: 13, Escape: 27, Backspace: 8 }[key];
  for (const type of ["keyDown", "keyUp"]) {
    await send("Input.dispatchKeyEvent", { type, key, code: key, windowsVirtualKeyCode, text: key === "Enter" && type === "keyDown" ? "\r" : undefined });
  }
}

async function say(text: string) {
  await js("document.querySelector('textarea[aria-label=\"Message to keyloom\"]').focus()");
  await send("Input.insertText", { text });
  await press("Enter");
}
const idle = "!document.querySelector('.chat')?.dataset.streaming || document.querySelector('.chat').dataset.streaming === 'false'";
const chatText = () => js("document.querySelector('.chat')?.innerText ?? ''") as Promise<string>;

async function shoot(name: string, theme: string, width: number) {
  await sleep(500);
  const shot = await send("Page.captureScreenshot", { format: "png" });
  writeFileSync(join(OUT, `${name}-${theme}-${width}.png`), Buffer.from(shot.data, "base64"));
}

const transcript: string[] = [];

/** One fresh server and page: ask for the key, answer both questions, and (when `apply`) apply the final proposal and read the decision. */
async function journey(theme: string, width: number, height: number, record: boolean, apply: boolean, skip = false, close = false) {
  const dataDir = mkdtempSync(join(tmpdir(), "keyloom-refine-"));
  scratch.push(dataDir);
  const server = Bun.spawn(["bun", join(import.meta.dir, "dev-command-shift.ts"), String(APP_PORT), dataDir, ...(close ? ["close"] : [])], { stdout: "pipe", stderr: "inherit" });
  demoServer = server;
  const reader = server.stdout.getReader();
  const started = new TextDecoder().decode((await reader.read()).value);
  if (!started.includes(String(APP_PORT))) throw new Error(`the demo server did not start: ${started}`);
  const open = async () => {
    const loaded = once("Page.loadEventFired");
    await send("Page.navigate", { url: `http://127.0.0.1:${APP_PORT}/?t=dev-token` });
    await loaded;
    await until("the board", "!!document.querySelector('.peg-open, .topbar-ask')");
    await js("document.querySelector('.peg-open')?.click()");
    await until("the editor", "!!document.querySelector('.topbar-ask')");
    await js("document.querySelector('.topbar-ask')?.click()");
    await until("the message box", "!!document.querySelector('textarea[aria-label=\"Message to keyloom\"]')");
  };
  try {
    await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 600 });
    await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: theme }] });
    await open();
    if (!apply && !skip && !close) {
      await until("model and prompts", "!!document.querySelector('.chat-model') && !!document.querySelector('.chat-empty .prompt')");
      await until("empty composer has a disabled send button", "!!document.querySelector('.composer-submit:disabled')");
      await shoot("empty", theme, width);
      for (const [command, target] of [["settings", ".settings-agent"], ["history", ".history-panel"], ["library", ".library"], ["combos", ".combo-pane"], ["review", ".br-panel"], ["proposals", ".nb-proposals"]] as const) {
        if (command === "history") {
          await js("document.querySelector('.chat textarea').focus()");
          await send("Input.insertText", { text: command });
          await until("composer offers local history", "document.querySelector('.composer-submit')?.ariaLabel === 'History'");
          await js("document.querySelector('.composer-submit').click()");
        } else await say(command);
        await until(command, `!!document.querySelector('${target}')`);
        await shoot(command, theme, width);
        await press("Escape");
        await until("Escape closes " + command, `!document.querySelector('${target}')`);
        await js("document.querySelector('.topbar-ask').click()");
        await until("return to chat", "!!document.querySelector('.chat-model') && !!document.querySelector('.chat-empty .prompt')");
      }
      await js("document.querySelector('.chat textarea').focus()");
      await send("Input.insertText", { text: "Why is typing slow?" });
      await until("question stays in chat", "document.querySelector('.bar-commands [aria-selected=true] .bar-command-label')?.textContent === 'Ask keyloom'");
      await shoot("question", theme, width);
      await js("document.querySelector('.chat textarea').select()");
      await press("Backspace");
      await until("question cleared", "document.querySelector('.chat textarea')?.value === ''");
      await js("document.querySelector('.chat-model').click()");
      await until("model picker", "!!document.querySelector('.provider-picker')");
      await press("Escape");
      await until("focus returns to model", "document.activeElement?.matches('.chat-model')");
      await js("document.querySelector('.chat .bar-more').click()");
      await until("model menu item", "Array.from(document.querySelectorAll('[role=menuitem]')).some(b => b.textContent.includes('Model'))");
      await js("Array.from(document.querySelectorAll('[role=menuitem]')).find(b => b.textContent.includes('Model')).click()");
      await until("picker from More", "!!document.querySelector('.provider-picker')");
      await press("Escape");
      await until("focus returns to More", "document.activeElement?.matches('.bar-more')");
      await js("document.querySelector('.stage button.cap')?.click()");
      await until("selected key suggestions", "document.querySelector('.prompt')?.innerText.includes('Explain this key')");
      await until("selected prompts fit above the composer", "Array.from(document.querySelectorAll('.chat-empty .prompt')).every(p => p.getBoundingClientRect().bottom <= document.querySelector('.composer').getBoundingClientRect().top && p.getBoundingClientRect().height >= 44)");
      await shoot("selected", theme, width);
      await js("document.querySelector('.prompt').click()");
      await until("editable draft", "document.querySelector('.chat textarea')?.value.includes('this key') && !document.querySelector('.chat-empty .prompt')");
      await js("document.querySelector('.chip-remove')?.click()");
      await until("selection removed, draft kept", "!document.querySelector('.chip-remove') && document.querySelector('.chat textarea')?.value.includes('this key')");
      await js("document.querySelector('.chat textarea').select()");
      await press("Backspace");
      await until("empty draft", "document.querySelector('.chat textarea')?.value === ''");
    }

    if (close) {
      // A proposal, then a question that refines none of the proposals. Applying the proposal closes the question.
      await say(QUICK_REQUEST);
      await until("the proposal", "document.body.innerText.includes('F16 is now Command')", 30_000);
      await until("the reply to end", idle);
      await say(CLOSE_FOLLOWUP);
      await until("the question", "document.body.innerText.includes('Backspace was placed on purpose')", 30_000);
      await until("the reply to end", idle);
      await clickText("Apply");
      await sleep(1000);
      await js("document.querySelector('.topbar-ask')?.click()");
      await until("Closed", "document.body.innerText.includes('Closed, you applied another proposal')", 20_000);
      await shoot("after-closed", theme, width);
      transcript.push(`## Applying a proposal that the open question does not refine\n${await chatText()}`);
      return;
    }
    if (apply) {
      await js("document.querySelector('.chat textarea').focus()");
      await send("Input.insertText", { text: REQUEST });
      await until("send the request", "document.querySelector('.composer-submit:enabled')?.ariaLabel === 'Send message'");
      await js("document.querySelector('.composer-submit').click()");
    } else await say(REQUEST);
    await until("question 1 of 2", "/question 1 of 2/i.test(document.body.innerText)", 30_000);
    await until("the reply to end", idle);
    if (!apply && !skip) await shoot("after-first", theme, width);
    if (record) transcript.push(`## After the request\n${await chatText()}`);
    if (skip) {
      // Applying the proposal question 1 refines closes the question as skipped.
      await clickText("Apply");
      // The bar closes after an apply; the thread is there when it is opened again.
      await sleep(1000);
      await js("document.querySelector('.topbar-ask')?.click()");
      await until("Skipped", "document.body.innerText.includes('Skipped, you applied the proposal')", 20_000);
      await shoot("after-skipped", theme, width);
      transcript.push(`## Applying while question 1 is open\n${await chatText()}`);
      return;
    }

    await clickText("No, keep them where they are");
    await until("question 2 of 2", "/question 2 of 2/i.test(document.body.innerText)", 30_000);
    await until("the reply to end", idle);
    if (!apply) await shoot("after-revised", theme, width);
    if (!apply) {
      // The card the revision replaced is above the fold in a long thread; bring it into view.
      await js("(() => { const log = document.querySelector('.chat-log'); const card = document.querySelector('.proposal-superseded'); if (log && card) log.scrollTop += card.getBoundingClientRect().top - log.getBoundingClientRect().top - 8; })()");
      await shoot("after-revised-superseded", theme, width);
      await js("document.querySelector('.chat-log').scrollTop = document.querySelector('.chat-log').scrollHeight");
    }
    if (record) transcript.push(`## After answer 1 (${ANSWER_1})\n${await chatText()}`);

    await clickText("Yes, F16");
    await until("the final proposal", "document.body.innerText.includes('Command–Shift is on the F16 key')", 30_000);
    await until("the reply to end", idle);
    await until("the proposed key change is visible without opening Details", "document.querySelector('.proposal-compact[data-status=proposed] > .proposal-chips')?.innerText.includes('F16')");
    await until("completed reply has a copy action", "!!document.querySelector('.msg-assistant:last-of-type .reply-copy')");
    if (!apply) await shoot("after-final", theme, width);
    if (record) transcript.push(`## After answer 2 (${ANSWER_2})\n${await chatText()}`);

    if (apply) {
      // Apply the final proposal, then read what it wrote from the scratch database.
      await clickText("Apply");
      await until("Applied", "document.body.innerText.includes('Applied')", 20_000);
      const db = new Database(join(dataDir, "keyloom.db"), { readonly: true });
      const rows = db.query("SELECT status, goal, choice, reason, source_message_ids FROM decisions WHERE kind = 'choice'").all();
      const sets = db.query("SELECT title, status, tradeoffs FROM change_sets ORDER BY created_at").all();
      db.close();
      transcript.push(`## The decision applying wrote\n${JSON.stringify(rows, null, 2)}\n\n## The change sets (status; the revision chain is in tradeoffs.supersedes)\n${JSON.stringify(sets, null, 2)}`);
    } else {
      // A new conversation (the bar's More menu): a request with nothing to ask. A reload would reopen this thread, where the earlier
      // proposal is still open and a proposal would have to declare supersedes.
      await js("document.querySelector('.chat .bar-more')?.click()");
      await sleep(300);
      await clickText("New conversation");
      await sleep(400);
      await say(QUICK_REQUEST);
      await until("the quick proposal", "document.querySelectorAll('.proposal-group').length === 1 && document.body.innerText.includes('Drops F16') && document.body.innerText.includes('F16 is now Command')", 30_000);
      await until("the reply to end", idle);
      if (process.env.JOURNEY_DEBUG) console.log(await js("JSON.stringify([...document.querySelectorAll('.proposal-group')].map((g) => [g.className, g.innerText.slice(0, 60), JSON.stringify(g.getBoundingClientRect())]))"));
      await shoot("after-quick", theme, width);
      if (record) transcript.push(`## A request with nothing to ask\n${await chatText()}`);
    }
  } finally {
    await stop(server);
    removeScratch(dataDir);
    if (scratch.includes(dataDir)) scratch.splice(scratch.indexOf(dataDir), 1);
  }
}

try {
  // JOURNEY_ONLY="light:390" runs one combination and skips the apply and skip runs, for a quick look.
  const only = process.env.JOURNEY_ONLY;
  for (const theme of ["light", "dark"]) for (const [width, height] of [[1440, 900], [390, 844]] as const) {
    if (only !== undefined && only !== `${theme}:${width}`) continue;
    await journey(theme, width, height, theme === "light" && width === 1440, false);
  }
  if (only === undefined) {
    await journey("light", 1440, 900, true, true);
    await journey("light", 1440, 900, false, false, true);
    await journey("light", 1440, 900, false, false, false, true);
  }
  writeFileSync(join(OUT, "journey-transcript.md"), `# The refine journey through the real app\n\nScripted model, scratch data directory, headless Chrome 1440x900, light theme. Text is the chat column's innerText after each step.\n\n${transcript.join("\n\n")}\n`);
} finally {
  ws.close();
  await cleanup();
}
console.log("done");
