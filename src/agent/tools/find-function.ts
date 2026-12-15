import { z } from "zod";
import type { AgentPorts } from "../ports.ts";
import { keyName } from "../../boards/key-names.ts";
import { gestureName, layerAccess, normalizeFunction } from "../layout-facts.ts";
import { defineTool } from "./define.ts";
import { PublicToolError } from "./public-error.ts";
import { withSensorDefaults } from "../../boards/sensors.ts";
import { locateFunctions } from "../../layout/locations.ts";

const InputSchema = z.object({
  function: z
    .string()
    .min(1)
    .describe('A function id such as "mod:LALT" (Option), "mod:LSFT+LGUI", "key:A" or "layer:momentary:layer-1". A bare "LALT" or "A" also works.'),
});

export const findFunctionTool = (ports: AgentPorts) =>
  defineTool({
    name: "find_function",
    description:
      'Find keys, tap dances, combos and encoder turns that produce a function, and how their layers are reached. Use it to answer "where is Option now?" instead of reading grids. A hold-tap produces two functions: its tap half and its hold half.',
    inputSchema: InputSchema,
    run: ({ function: requested }) => {
      const fn = normalizeFunction(requested);
      if (fn === null) throw new PublicToolError("function_id", `"${requested}" is not a function id; use forms like mod:LALT, key:A, layer:momentary:layer-1 or macro:<id>. Firmware aliases (C_VOL_UP, KC_VOLU) and labels (Volume up) also work. Call get_layout for encoder turns; a failed lookup is not evidence that the keyboard cannot do something.`);
      const { document, board } = ports.snapshot();
      const { keys, turns, combos } = locateFunctions(withSensorDefaults(board.definition, document), [fn]);
      if (!keys.length && !turns.length && !combos.length) return `${fn} is produced by no key, combo or modelled encoder turn on any layer. Check imported behaviours with get_layout.`;

      const names = new Map(document.layers.map((layer) => [layer.id, layer.name]));
      const lines = keys.map(({ layerId, position, gesture, binding }) => {
        const action = gestureName[gesture];
        const what = binding.kind === "holdTap" ? `${action} half of hold-tap` : binding.kind === "tapDance" ? `${action} of tap dance` : action;
        const name = keyName(board.definition, document, { layerId, position }, { geometry: board.geometry, withLayer: false });
        return `- ${layerId} (${names.get(layerId)}) position ${position}: ${name}, ${what}`;
      });
      const sensors = turns.map(({ layerId, sensor, direction }) =>
        `- ${layerId} (${names.get(layerId)}) sensor ${sensor}, ${direction}, press position ${board.definition.sensorPositions?.[sensor] ?? "not recorded"}`);
      const chords = combos.map(({ combo, gesture }) =>
        `- ${combo.name} (${combo.id}), positions ${combo.positions.join(" + ")}, ${combo.layerIds === "all" ? "all layers" : combo.layerIds.join(", ")}, ${gestureName[gesture]}`);
      const plain = keys.filter((k) => k.gesture === "press").length;
      const layers = new Set([...keys, ...turns].map((hit) => hit.layerId));
      for (const { combo } of combos) if (combo.layerIds !== "all") for (const id of combo.layerIds) layers.add(id);
      const access = [...layers].map((id) => `- ${id}: ${layerAccess(document, board.definition, id).join("; ")}`);
      return [
        `Matches for ${fn}:`, ...lines,
        ...(sensors.length ? ["Encoder turns:", ...sensors] : []),
        ...(chords.length ? ["Combos:", ...chords] : []),
        plain === 0 ? "No key produces it as a plain press." : `${plain} plain source${plain === 1 ? "" : "s"}.`,
        ...(access.length ? ["How those layers are reached:", ...access] : []),
      ].join("\n");
    },
  });
