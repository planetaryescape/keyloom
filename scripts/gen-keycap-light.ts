import { zlibSync } from "fflate";

const size = 112;
const pitches = [-1, -0.6, -0.25, 0, 0.25, 0.6, 1];

function clamp(value: number) {
  return Math.min(1, Math.max(0, value));
}

function smoothStep(low: number, high: number, value: number) {
  const t = clamp((value - low) / (high - low));
  return t * t * (3 - 2 * t);
}

function roundCorner(a: number, b: number, radius: number) {
  return Math.max(a, b) + Math.max(0, radius - Math.abs(a - b)) ** 2 / (4 * radius);
}

function height(x: number, y: number, pitch: number) {
  const halfWidth = 0.399 * (1 - 0.038 * pitch * pitch) + 0.038 * pitch * (y - 0.5);
  const back = 0.077 + 0.08 * Math.max(0, -pitch);
  const front = 0.19 + 0.095 * Math.max(0, pitch) - 0.032 * Math.max(0, -pitch);
  const halfDepth = (1 - back - front) / 2;
  const u = (x - 0.5) / halfWidth;
  const v = (y - back - halfDepth) / halfDepth;
  const across = (Math.abs(x - 0.5) - halfWidth) / (0.5 - halfWidth);
  const along = Math.max((back - y) / back, (y - (1 - front)) / front);
  const edge = roundCorner(across, along, 1.57);
  const skirt = 0.219 - 0.192 * edge - 0.03 * Math.max(0, edge) ** 5;
  const dish = 0.22 - 0.036 * (1 - u * u) - 0.02 * (1 - v * v);
  return -roundCorner(-dish, -skirt, 0.081);
}

function normal(x: number, y: number, pitch: number) {
  const d = 0.0007;
  const dx = (height(x - d, y, pitch) - height(x + d, y, pitch)) / (2 * d);
  const dy = (height(x, y - d, pitch) - height(x, y + d, pitch)) / (2 * d);
  const length = Math.hypot(dx, dy, 1);
  const angle = pitch * 0.365;
  return {
    nx: dx / length,
    ny: (dy * Math.cos(angle) - Math.sin(angle)) / length,
    nz: (dy * Math.sin(angle) + Math.cos(angle)) / length,
  };
}

function grain(x: number, y: number) {
  const seed = Math.imul(x + 97, 1103515245) ^ Math.imul(y + 271, 2747636419);
  return (((Math.imul(39511, seed) >>> 0) % 15817) / 15817 - 0.5) * 0.006;
}

function lighting(col: number, row: number, pitch: number) {
  const x = (col + 0.5) / size;
  const y = (row + 0.5) / size;
  const { nx, ny, nz } = normal(x, y, pitch);
  const ray = (a: number, b: number, c: number) => clamp((a * nx + b * ny + c * nz) / Math.hypot(a, b, c));
  const diffuse = 0.23 + 0.401 * ray(-0.37, -0.5, 0.81) + 0.09 * ray(0, -0.75, 0.3)
    + 0.082 * ray(-0.91, 0.2, 0.25) + 0.107 * ray(0.76, -0.32, 0.53) + 0.19 * ray(-0.05, 0.15, 1);
  const window = (ray(-0.27, -0.39, 0.91) ** 22 + 0.35 * ray(0.17, -0.33, 0.85) ** 21) * smoothStep(0.55, 0.98, nz);
  const gloss = 0.103 * ray(-0.22, -0.18, 1) ** 38 + 0.037 * ray(0.18, 0.17, 1) ** 34
    + 0.162 * ray(-0.9, -0.45, 0.42) ** 16 + 0.135 * ray(0.35, -0.93, 0.38) ** 7
    + 0.21 * ray(0.46, -0.16, 0.85) ** 33 + 0.3 * ray(-0.32, -0.6, 0.8) ** 37
    + 0.14 * window + 0.115 * ray(-0.61, 0.07, 0.76) ** 23;
  const occlusion = 0.76 + 0.24 * smoothStep(-0.015, 0.17, height(x, y, pitch));
  const texture = grain(col, row);
  const graphite = clamp((0.21 * diffuse + 0.96 * gloss + texture) * occlusion);
  const ivory = clamp((0.54 + 0.436 * diffuse + 0.45 * gloss + texture) * occlusion);
  const wash = 0.125 * Math.max(0, 0.6 * (1 - y / 0.25), (y - 0.73) / 0.27);
  const darkLimit = (0.367 - wash) / (1 - wash);
  const lightLimit = 0.6 / (1 - wash);
  const bevel = 1 - smoothStep(0, 0.035, Math.min(x, 1 - x, y, 1 - y));
  const rim = bevel * (0.64 - y) * (1 - x * 0.79);
  const dark = -roundCorner(-(graphite * 1.13 - 0.012), -darkLimit, 0.043) + rim * 0.46;
  const light = roundCorner(0.12 * graphite + 0.88 * ivory, lightLimit, 0.04) + Math.min(0, rim * 0.34);
  const blackPlastic = 0.188;
  const whitePlastic = 0.885;
  const alpha = Math.max(0.01, clamp(1 - (light - dark) / (whitePlastic - blackPlastic)));
  const gray = clamp((dark - blackPlastic * (1 - alpha)) / alpha);
  return { gray: Math.round(42 * gray) * 6, alpha: Math.round(63 * alpha) * 4 };
}

function uint32(n: number) {
  const data = Buffer.alloc(4);
  data.writeUInt32BE(n);
  return data;
}

function chunk(type: string, data: Uint8Array) {
  const body = Buffer.concat([Buffer.from(type), data]);
  return Buffer.concat([uint32(data.length), body, uint32(Bun.hash.crc32(body))]);
}

const rows = size * pitches.length;
const pixels = Buffer.alloc(rows * (1 + size * 2));
let offset = 0;
for (const pitch of pitches) {
  for (let row = 0; row < size; row++) {
    pixels[offset++] = 0;
    for (let col = 0; col < size; col++) {
      const { gray, alpha } = lighting(col, row, pitch);
      pixels[offset++] = gray;
      pixels[offset++] = alpha;
    }
  }
}

const png = Buffer.concat([
  Buffer.from("89504e470d0a1a0a", "hex"),
  chunk("IHDR", Buffer.concat([uint32(size), uint32(rows), Buffer.from([8, 4, 0, 0, 0])])),
  chunk("IDAT", zlibSync(pixels, { level: 9 })),
  chunk("IEND", Buffer.alloc(0)),
]);
await Bun.write(new URL("../src/web/keyboard/keycap-light.png", import.meta.url), png);
