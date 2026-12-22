import { need } from "./page.ts";

const header = need(".top");
const bands = [...document.querySelectorAll<HTMLElement>("main > [data-way]")];
const metas = document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]');
const UNDER = 36;

function follow() {
  const under = bands.findLast((band) => band.getBoundingClientRect().top <= UNDER) ?? bands[0];
  const way = under?.dataset.way;
  if (way === undefined || way === header.dataset.way) return;
  header.dataset.way = way;
  const ground = getComputedStyle(header).getPropertyValue("--paper");
  if (ground !== "") for (const meta of metas) meta.content = ground;
}

let queued = false;
addEventListener("scroll", () => {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    follow();
  });
}, { passive: true });
document.addEventListener("recolour", follow);
follow();
