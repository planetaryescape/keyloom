import { need, still } from "./page.ts";

const POINTS = 160;
const OUTER_LEG = 330 + Math.PI * 75;
const path = need<SVGPathElement>("#wire");
const box = need(".paperclip");
const total = path.getTotalLength();
const bent = Array.from({ length: POINTS + 1 }, (_, index) => path.getPointAtLength((total * index) / POINTS));
const angles = bent.slice(1).map((point, index) => Math.atan2(point.y - (bent[index]?.y ?? 0), point.x - (bent[index]?.x ?? 0)));
for (let index = 1; index < angles.length; index += 1) {
  const previous = angles[index - 1] ?? 0;
  let angle = angles[index] ?? 0;
  while (angle - previous > Math.PI) angle -= 2 * Math.PI;
  while (angle - previous < -Math.PI) angle += 2 * Math.PI;
  angles[index] = angle;
}
const leg = Math.round((OUTER_LEG / total) * POINTS);
const straight = angles[leg] ?? 0;
const reach = total / POINTS;

function unbend(amount: number) {
  let [x, y] = [0, 0];
  const points = angles.map((angle, index) => {
    const now = index < leg ? angle + (straight - angle) * amount : angle;
    x += Math.cos(now) * reach;
    y += Math.sin(now) * reach;
    return [x, y] as const;
  });
  const all = [[0, 0] as const, ...points];
  const [xs, ys] = [all.map(([px]) => px), all.map(([, py]) => py)];
  const [dx, dy] = [150 - (Math.min(...xs) + Math.max(...xs)) / 2, 320 - (Math.min(...ys) + Math.max(...ys)) / 2];
  path.setAttribute("d", all.map(([px, py], index) => `${index === 0 ? "M" : "L"}${(px + dx).toFixed(1)} ${(py + dy).toFixed(1)}`).join(""));
}

if (!still.matches) {
  let shown = -1;
  const update = () => {
    const { top, height } = box.getBoundingClientRect();
    const middle = (top + height / 2) / innerHeight;
    const amount = Math.min(1, Math.max(0, (0.95 - middle) / 0.55)) * 0.97;
    if (Math.abs(amount - shown) < 0.002) return;
    shown = amount;
    unbend(amount);
  };
  new IntersectionObserver(([entry]) => {
    if (entry?.isIntersecting) {
      addEventListener("scroll", update, { passive: true });
      update();
    } else removeEventListener("scroll", update);
  }).observe(box);
}
