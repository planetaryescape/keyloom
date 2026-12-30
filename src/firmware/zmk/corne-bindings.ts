import { consumerUsageName, keyboardKeyName, modsOf } from "../emulate/hid-usage.ts";
import { ZMK_BEHAVIOR_LABELS } from "../../layout/firmware-names.ts";
import { checkImage, type CorneImage } from "./corne-image.ts";
import { keyExprText } from "./key-expr.ts";

const direct = new Map(Object.entries({
  none: "none", transparent: "trans", bootload: "bootloader", sysreset: "sys_reset", caps_word: "caps_word",
}));
const layers = new Map(Object.entries({ momentary_layer: "mo", sticky_layer: "sl", toggle_layer: "tog", to_layer: "to" }));
const rgb = "TOG ON OFF HUI HUD SAI SAD BRI BRD SPI SPD EFF EFR".split(" ");
const flavors = ["hold-preferred", "balanced", "tap-preferred", "tap-unless-interrupted"];

function key(value: number) {
  const page = (value >>> 16) & 255;
  checkImage(page === 7 || page === 12);
  const code = (page === 7 ? keyboardKeyName : consumerUsageName)(value & 65535);
  return keyExprText({ code, mods: modsOf(value >>> 24) });
}

export function corneBindings(image: CorneImage) {
  const { u, name, device, config, ref, count, data } = image;
  const behaviors: string[] = [];
  const macros: string[] = [];
  const overrides: string[] = [];
  const defined = new Map<string, (x: number, y: number) => string>();
  const resolving = new Set<string>();

  function binding(p: number): string {
    const id = name(p);
    const x = u(p + 4);
    const y = u(p + 8);
    if (direct.has(id) && !x && !y) return "&" + direct.get(id);
    if (layers.has(id) && x < count && !y) return "&" + layers.get(id) + " " + x;
    if (id === "key_press" && !y) return "&kp " + key(x);
    if (id === "sticky_key" && !y) return "&sk " + key(x);
    if (id === "enc_key_press") return "&inc_dec_kp " + key(x) + " " + key(y);
    if (id === "bluetooth" && x <= 5 && (x === 3 || x === 5 || !y)) {
      return "&bt BT_" + ["CLR", "NXT", "PRV", "SEL " + y, "CLR_ALL", "DISC " + y][x];
    }
    if (id === "outputs" && !y && x <= 2) return "&out OUT_" + ["TOG", "USB", "BLE"][x];
    if ((id === "klrgb" || id === "klfx") && rgb[x] && !y) return "&rgb_ug RGB_" + rgb[x];
    checkImage(/^[a-zA-Z_]\w{0,63}$/.test(id) && !resolving.has(id) && resolving.size < 12 && defined.size < 256);
    if (!defined.has(id)) {
      resolving.add(id);
      defined.set(id, define(id));
      resolving.delete(id);
    }
    return defined.get(id)!(x, y);
  }

  function define(id: string): (x: number, y: number) => string {
    const p = config(id);
    const label = id.toLowerCase();
    checkImage(!ZMK_BEHAVIOR_LABELS.has(label) && ![...defined.keys()].some(other => other.toLowerCase() === label));
    function node(kind: string, cells: number, fields: string[]) {
      const lines = ['compatible = "zmk,behavior-' + kind + '"', "#binding-cells = <" + cells + ">"];
      if (label !== id) lines.push('label = "' + id + '"');
      const body = [...lines, ...fields].map(field => "    " + field + ";").join("\n");
      (kind === "macro" ? macros : behaviors).push(label + ": " + label + " {\n" + body + "\n};");
    }
    const builtin = id === "mod_tap" ? "mt" : id === "layer_tap" ? "lt" : null;
    const call = "&" + (builtin ?? label);
    const term = u(p);
    if (p < data && name(p + 4) && name(p + 8) === "key_press") {
      const hold = name(p + 4);
      const behavior = hold === "key_press" ? "kp" : layers.get(hold);
      const flavor = flavors[image.flash[p + 20]!];
      const n = u(p + 28);
      checkImage(behavior !== undefined && flavor !== undefined && term > 0 && term <= 60000 && n <= 46);
      const fields = ['flavor = "' + flavor + '"', "tapping-term-ms = <" + term + ">", "bindings = <&" + behavior + ">, <&kp>"];
      for (const [i, field] of ["quick-tap-ms", "require-prior-idle-ms"].entries()) {
        const ms = u(p + 12 + i * 4);
        if (ms !== 0xffffffff) fields.push(field + " = <" + ms + ">");
      }
      for (const [i, flag] of ["hold-while-undecided", "hold-while-undecided-linger", "retro-tap", "hold-trigger-on-release"].entries()) {
        const bit = image.flash[p + 21 + i];
        checkImage(bit === 0 || bit === 1);
        if (bit) fields.push(flag);
      }
      const positions = Array.from({ length: n }, (_, i) => u(p + 32 + 4 * i));
      checkImage(positions.every(k => k < 46));
      if (n) fields.push("hold-trigger-key-positions = <" + positions.join(" ") + ">");
      if (builtin) {
        checkImage(behavior === (builtin === "mt" ? "kp" : "mo"));
        overrides.push(call + " { " + fields.filter(field => !field.startsWith("bindings")).join("; ") + "; };");
      } else node("hold-tap", 2, fields);
      return (x, y) => {
        checkImage(behavior === "kp" || x < count);
        return call + " " + (behavior === "kp" ? key(x) : x) + " " + key(y);
      };
    }
    if (p < data && ["sticky_key", "key_press"].includes(name(p + 8))) {
      const flags = u(p + 4);
      checkImage((flags & ~0x010101) === 0 && u(p + 12) === 0 && u(p + 16) === 0);
      const fields = ["release-after-ms = <" + term + ">", "bindings = <&" + (name(p + 8) === "sticky_key" ? "sk" : "kp") + ">"];
      ["quick-release", "lazy", "ignore-modifiers"].forEach((flag, i) => { if (flags & (1 << (8 * i))) fields.push(flag); });
      node("sticky-key", 1, fields);
      return (x, y) => { checkImage(!y); return call + " " + key(x); };
    }
    checkImage(p >= data && term <= 60000);
    const dance = u(p + 8) >= 0x20000000 && ref(p + 8) === p + 12;
    const length = u(p + (dance ? 4 : 8));
    checkImage(length > 0 && length <= 64 && (dance || u(p + 4) <= 60000));
    const entries = Array.from({ length }, (_, i) => "<" + binding(p + 12 + i * 12) + ">");
    const fields = dance ? ["tapping-term-ms = <" + term + ">"] : ["wait-ms = <" + term + ">", "tap-ms = <" + u(p + 4) + ">"];
    node(dance ? "tap-dance" : "macro", 0, [...fields, "bindings = " + entries.join(", ")]);
    return (x, y) => { checkImage(!x && !y); return call; };
  }

  function combos() {
    const encoder = device("enc_key_press");
    const start = ref(encoder + 8) + 20;
    const hasDance = u(encoder + 28) === image.map - 40;
    if (image.map - start === (hasDance ? 48 : 20)) return [];
    const end = image.map - (hasDance ? 44 : 16);
    const first = start + 8;
    checkImage(first < end && image.findWords(first, 0x26000, start).length > 0);
    const outputs: string[] = [];
    for (let keys = 2; keys <= 46; keys++) {
      const stride = keys * 4 + 28;
      const total = (end - first) / stride;
      if (!Number.isInteger(total) || total > 256) continue;
      const nodes: string[] = [];
      let longest = 0;
      for (let index = 0; index < total; index++) {
        const p = first + index * stride;
        const meta = p + keys * 4;
        const length = u(meta) & 65535;
        longest = Math.max(longest, length);
        if (length < 2 || length > keys || u(meta) >>> 16 !== 65535 || u(meta + 24) !== 0 || !name(meta + 12)) break;
        const positions = Array.from({ length }, (_, i) => u(p + 4 * i));
        if (!positions.every(k => k < 46) || new Set(positions).size !== length) break;
        const mask = u(meta + 8);
        const ids = Array.from({ length: count }, (_, i) => i).filter(i => mask & (1 << i));
        const timeout = u(meta + 4);
        checkImage(timeout > 0 && timeout <= 65535 && (mask === 0xffffffff || mask < 2 ** count));
        const scope = mask && mask !== 0xffffffff ? "layers = <" + ids.join(" ") + ">;" : "";
        nodes.push("combo_" + (index + 1) + " { key-positions = <" + positions.join(" ") + ">; timeout-ms = <" + timeout + ">; " + scope + " bindings = <" + binding(meta + 12) + ">; };");
      }
      if (nodes.length === total && longest === keys) outputs.push(nodes.join("\n"));
    }
    checkImage(outputs.length === 1);
    return ['combos { compatible = "zmk,combos";', ...outputs, "};"];
  }
  return { binding, combos, behaviors, macros, overrides };
}
