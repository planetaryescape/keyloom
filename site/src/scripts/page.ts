const video = document.querySelector<HTMLVideoElement>("#launch");
const play = document.querySelector<HTMLButtonElement>("#play");
if (video && play) {
  video.controls = false;
  play.hidden = false;
  play.addEventListener("click", () => {
    play.hidden = true;
    video.controls = true;
    video.focus();
    void video.play().catch(() => undefined);
  });
}

for (const button of document.querySelectorAll<HTMLButtonElement>("[data-copy]")) {
  const label = button.querySelector("[role=status]");
  const idle = label?.textContent ?? "";
  button.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(button.dataset.copy ?? "");
      button.dataset.copied = "true";
      if (label) label.textContent = "Copied";
    } catch {
      if (label) label.textContent = "Couldn't copy. Select the command and copy it yourself.";
      const code = button.previousElementSibling;
      if (code) getSelection()?.selectAllChildren(code);
    }
    setTimeout(() => {
      delete button.dataset.copied;
      if (label) label.textContent = idle;
    }, 2400);
  });
}

const HELD = 215;
const LEAST = 100;
const MOST = 300;
const term = document.querySelector<HTMLInputElement>("#term");
const odd = document.querySelector<HTMLElement>("#odd");
const lanes = document.querySelector<HTMLElement>(".lanes");
const output = document.querySelector<HTMLOutputElement>("#term-out");
const verdict = document.querySelector<HTMLElement>("#verdict");
if (term && odd && lanes && output && verdict) {
  const show = () => {
    const limit = Math.min(MOST, Math.max(LEAST, term.valueAsNumber));
    if (limit !== term.valueAsNumber) term.value = String(limit);
    const misfired = limit <= HELD;
    lanes.style.setProperty("--limit", String(limit));
    lanes.dataset.bad = String(misfired);
    output.textContent = `${limit} ms`;
    odd.textContent = misfired ? "∂" : "sd";
    odd.dataset.bad = String(misfired);
    const words = misfired
      ? `You held S for ${HELD} ms. Past ${limit}, the keyboard decides you meant Option.`
      : `You held S for ${HELD} ms and the limit is ${limit}. That's a tap, so you get an S.`;
    if (verdict.textContent !== words) verdict.textContent = words;
  };
  term.addEventListener("input", show);
  show();
}

const tabs = [...document.querySelectorAll<HTMLButtonElement>("[role=tab]")];
const panels = [...document.querySelectorAll<HTMLElement>("[role=tabpanel]")];
function select(index: number, focus: boolean) {
  tabs.forEach((tab, at) => {
    tab.ariaSelected = String(at === index);
    tab.tabIndex = at === index ? 0 : -1;
  });
  panels.forEach((panel, at) => {
    panel.hidden = at !== index;
  });
  if (focus) tabs[index]?.focus();
}
tabs.forEach((tab, index) => {
  tab.addEventListener("click", () => select(index, false));
  tab.addEventListener("keydown", (event) => {
    const next = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: tabs.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    event.stopPropagation();
    select((next + tabs.length) % tabs.length, true);
  });
});
