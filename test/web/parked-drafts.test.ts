// Drafts kept when a key's card closes (D-317): kept by key, dropped once the key changes under them, and sent to the chat.
import { describe, expect, test } from "bun:test";
import type { Binding, Layout } from "../../src/layout/schema.ts";
import { draftFromBinding } from "../../src/web/editor/draft.ts";
import { draftsForChat, draftsOn, park, slotKey, stillApplying, unpark, type Parked } from "../../src/web/editor/parked-drafts.ts";

const layout = (b30: Binding): Layout => ({
  schemaVersion: 1, boardId: "zsa/moonlander", firmware: "qmk",
  layers: [{ id: "base", name: "Base", bindings: Array.from({ length: 72 }, (_, i) => (i === 30 ? b30 : { kind: "none" as const })) }],
  macros: [], tapDances: [], combos: [], conditionalLayers: [], holdTapProfiles: [], settings: [], passthrough: [],
});
const S: Binding = { kind: "key", code: "S" };
const entry = (position: number, binding: Binding | null): Parked => ({
  slot: { layerId: "base", position }, panel: draftFromBinding(S, layout(S), "base"), binding, original: S,
});

describe("kept drafts", () => {
  test("are kept by key, one per key, and taken off when the key opens", () => {
    let drafts = park(new Map(), entry(30, { kind: "key", code: "Q" }));
    drafts = park(drafts, entry(30, { kind: "key", code: "W" }));
    expect(drafts.size).toBe(1);
    expect(drafts.get(slotKey({ layerId: "base", position: 30 }))?.binding).toEqual({ kind: "key", code: "W" });
    expect(draftsOn(drafts, "base")).toEqual([30]);
    expect(unpark(drafts, { layerId: "base", position: 30 }).size).toBe(0);
  });

  test("a draft whose key changed under it is dropped; one whose key is as it was stays", () => {
    const drafts = park(new Map(), entry(30, { kind: "key", code: "Q" }));
    expect(stillApplying(drafts, layout(S)).dropped).toEqual([]);
    const after = stillApplying(drafts, layout({ kind: "key", code: "X" }));
    expect(after.dropped.length).toBe(1);
    expect(after.kept.size).toBe(0);
  });

  test("the reason stays with the key and only complete bindings go to the chat", () => {
    const kept = { ...entry(30, { kind: "key", code: "Q" }), reason: "Keep the hold", profileTouched: true };
    const drafts = park(park(new Map(), kept), entry(31, null));
    expect(stillApplying(drafts, layout(S)).kept.get(slotKey(kept.slot))?.reason).toBe("Keep the hold");
    expect(draftsForChat(drafts)).toEqual([{ layerId: "base", position: 30, binding: { kind: "key", code: "Q" } }]);
  });

  test("encoder drafts reach the agent and cannot overwrite turns changed while the card was closed", () => {
    const kept = entry(30, S);
    kept.panel.sensorBindings = [{ kind: "rotation", clockwise: { kind: "key", code: "A" }, counterclockwise: { kind: "none" } }];
    kept.panel.sensorBindingsOriginal = null;
    const drafts = park(new Map(), kept);
    expect(draftsForChat(drafts)[0]?.sensorBindings).toEqual(kept.panel.sensorBindings);
    expect(stillApplying(drafts, layout(S)).kept.size).toBe(1);
    const changed = layout(S);
    changed.layers[0]!.sensorBindings = [{ kind: "rotation", clockwise: { kind: "key", code: "B" }, counterclockwise: { kind: "none" } }];
    const checked = stillApplying(drafts, changed);
    expect(checked.kept.size).toBe(0);
    expect(checked.dropped).toEqual([kept]);
  });
});
