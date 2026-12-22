// Board definition and generated geometry (docs/blueprint/04-boards-and-contributions.md).
import { z } from "zod";
import { FirmwareSchema } from "../layout/schema.ts";
import { BuildRecipeSchema, DeviceMatcherSchema, FlashRecipeSchema } from "./recipes.ts";

// One key in binding order, in key units. Generated from the pinned firmware tree (D-045).
export const GeometryKeySchema = z.object({
  x: z.number(),
  y: z.number(),
  w: z.number().positive(),
  h: z.number().positive(),
  r: z.number(),
  rx: z.number(),
  ry: z.number(),
});
export type GeometryKey = z.infer<typeof GeometryKeySchema>;

// A firmware board's geometry is derived from a pinned file in its firmware tree. A software remapper's keyboard has no
// such file, so its geometry is written by hand and says so, including whether anyone has measured it against the device.
export const FirmwareGeometrySourceSchema = z.object({ repo: z.string().url(), sha: z.string().regex(/^[0-9a-f]{40}$/), path: z.string().min(1) });
export const HandAuthoredGeometrySourceSchema = z.strictObject({
  kind: z.literal("hand-authored"),
  note: z.string().min(1),
  /** False until the key order and widths have been confirmed on the device (S36). */
  verified: z.boolean(),
});
export type HandAuthoredGeometrySource = z.infer<typeof HandAuthoredGeometrySourceSchema>;

export const GeometrySchema = z.object({
  schemaVersion: z.literal(1),
  source: z.union([FirmwareGeometrySourceSchema, HandAuthoredGeometrySourceSchema]),
  keys: z.array(GeometryKeySchema).min(1),
});
export type Geometry = z.infer<typeof GeometrySchema>;
export type FirmwareGeometry = Geometry & { source: z.infer<typeof FirmwareGeometrySourceSchema> };

export const isHandAuthored = (g: Geometry): g is Geometry & { source: HandAuthoredGeometrySource } => "kind" in g.source;

/** The ids `importLayout` can run (src/app/layouts.ts); the first two read QMK sources, the next two ZMK ones, and `karabiner-json` reads a Karabiner-Elements config. */
export const IMPORTER_IDS = ["oryx-source", "qmk-keymap", "zmk-layout-editor-keymap", "zmk-keymap", "karabiner-json"] as const;

const positions = z.array(z.number().int().nonnegative());

export const RevisionSchema = z.strictObject({
  id: z.string().min(1),
  // How Build and flash names this revision when it has to ask which one the keyboard is, and how to tell (D-506). The ID otherwise.
  label: z.string().min(1).optional(),
  hint: z.string().min(1).optional(),
  source: z.strictObject({
    repo: z.string().url(),
    ref: z.string().min(1),
    sha: z.string().regex(/^[0-9a-f]{40}$/),
  }),
  qmkTarget: z.string().min(1).optional(),
  layoutOnly: z.literal(true).optional(),
  build: BuildRecipeSchema,
  flash: FlashRecipeSchema,
  // The running firmware's USB product ID, and the product strings that identify it among hardware sharing those IDs,
  // and its vendor ID where the board is not ZSA's (the Moonlander's check assumes ZSA's; D-237).
  detect: z.object({ products: z.array(z.string().min(1)).min(1).optional(), usbProductId: z.string().regex(/^0x[0-9a-f]{4}$/i), usbVendorId: z.string().regex(/^0x[0-9a-f]{4}$/i).optional() }).nullable(),
  // How a software remapper finds the keyboard it should take; the built-in keyboard has no USB IDs (21). Absent on firmware boards.
  device: DeviceMatcherSchema.optional(),
});
export type BoardRevision = z.infer<typeof RevisionSchema>;

export const KEYCAP_COLOURS = ["red"] as const;
export type KeycapColour = (typeof KEYCAP_COLOURS)[number];

export const BoardDefinitionSchema = z.strictObject({
  schemaVersion: z.literal(1),
  id: z.string().regex(/^[a-z0-9-]+\/[a-z0-9-]+$/),
  name: z.string().min(1),
  vendor: z.string().min(1),
  firmware: FirmwareSchema,
  keyCount: z.number().int().positive(),
  // Each firmware sensor's press position. Alternative footprints may share one knob.
  sensorPositions: z.array(z.number().int().nonnegative()).optional(),
  revisions: z.array(RevisionSchema).min(1),
  hands: z.object({ left: positions, right: positions }),
  fingers: z.record(z.string(), z.string().min(1)),
  rows: z.record(z.string(), positions),
  // The key each position is on the device, in binding order: KeyCode names, plus "FN" for the Apple fn/globe key, which has no KeyCode.
  // A software remapper needs it because it grabs physical keys by name (`defsrc`); a firmware board's keymap needs no such list.
  physicalKeys: z.array(z.string().min(1)).optional(),
  // Positions where a layer or hold key lands first when the board it came from had more thumb keys than this one has, best first (D-234:
  // Space-hold, then Caps Lock, right Command, right Option, left Option and fn on the MacBook). The key keeps its own tap; BK picks among them (D-019's "make room").
  holdKeyPreference: z.array(z.number().int().nonnegative()).optional(),
  // Keys a layer may be held from once the preferred ones are used, so no layer is left with no way in: less-used letters, such as ; and ' on a MacBook.
  holdKeyFallback: z.array(z.number().int().nonnegative()).optional(),
  // A firmware board's keys come in mirrored pairs; a staggered laptop keyboard has none, so a software board may leave this empty.
  mirror: z.record(z.string(), z.number().int().nonnegative()),
  importers: z.array(z.enum(IMPORTER_IDS)).min(1),
  // Per-key RGB (D-190): `ledPositions[i]` is the key position LED number i sits under. Absent means the board has no per-key lighting keyloom writes.
  lighting: z.strictObject({ ledPositions: z.array(z.number().int().nonnegative()).min(1) }).optional(),
  // Why the board lacks something people ask for, in one sentence they can read (20#capabilities). The agent and the validator quote it
  // instead of offering what the board cannot do. Only `lighting` for now: it is absent exactly when `lighting` above is.
  limits: z.strictObject({ lighting: z.string().min(1) }).optional(),
  // The firmware has lighting control keys (QMK `RGB_*`, ZMK `&rgb_ug …`) even though keyloom writes no per-key colours for it, such as the
  // Glove80's underglow. It admits those keys with no layout evidence (D-453). Absent means no evidence; a derived board never sets it.
  lightingControls: z.boolean().optional(),
  // Where this board differs from the firmware's own default for a setting on the settings page, such as mouse keys on a Moonlander.
  settingDefaults: z.record(z.string(), z.union([z.number(), z.boolean()])).optional(),
  // Display-only rotation; never affects positions or generation (04).
  display: z
    .strictObject({
      // Physical material colours stay fixed while the room follows the theme.
      materials: z.strictObject({
        case: z.strictObject({ light: z.string().regex(/^#[0-9a-f]{6}$/i), dark: z.string().regex(/^#[0-9a-f]{6}$/i) }).optional(),
        caps: z.strictObject({ light: z.string().regex(/^#[0-9a-f]{6}$/i), dark: z.string().regex(/^#[0-9a-f]{6}$/i), legend: z.string().regex(/^#[0-9a-f]{6}$/i) }).optional(),
        ball: z.strictObject({ light: z.string().regex(/^#[0-9a-f]{6}$/i), dark: z.string().regex(/^#[0-9a-f]{6}$/i) }).optional(),
      }).optional(),
      rotate: z.array(z.strictObject({ positions, r: z.number(), rx: z.number(), ry: z.number() })).optional(),
      // Slides keys sideways, in key units, after rotation. QMK's Moonlander halves are 4u apart, too close for the thumb clusters to tilt inward without meeting.
      // dy moves keys down, for a row drawn taller than the geometry has it (a MacBook Pro's full-height function row).
      shift: z.array(z.strictObject({ positions, dx: z.number(), dy: z.number().optional() })).optional(),
      // The physical keycap's colour where it is not the board's usual one (the Moonlander's red thumb keys), by position.
      keycaps: z.record(z.string().regex(/^\d+$/), z.enum(KEYCAP_COLOURS)).optional(),
      // How the case under the keys is drawn (D-266): "wells" sinks each column into a sculpted well (the Glove80), "deck" is a laptop's
      // aluminium deck with the keys in a recess. Absent is a flat slab.
      surface: z.enum(["wells", "deck", "choc"]).optional(),
      // Status LEDs on the case, in key units after rotation and shift (the Moonlander's three per half). They light in the layer's colour.
      statusLeds: z.array(z.strictObject({ x: z.number(), y: z.number() })).optional(),
      // The case hugs the keys instead of wrapping them in one outline, reaching this far past each key, in key units (the Glove80's
      // stepped columns and curved thumb band). Keys turned about a shared point make a curved band around that point.
      caseHug: z.number().positive().max(1).optional(),
      // A drawn key whose cap isn't the geometry's rectangle (the Moonlander's red "house" thumb cap): a box that replaces the key's own,
      // in the same unrotated units, and the cap's outline as points in fractions of that box. Binding order and position never change.
      keyShapes: z
        .record(
          z.string().regex(/^\d+$/),
          z.strictObject({
            kind: z.literal("rotary-encoder").optional(),
            profile: z.enum(["flat", "homing"]).optional(),
            // Safe legend rectangle inside a curved button, in fractions of its drawn box.
            printArea: z.strictObject({ x: z.number().min(0).max(1), y: z.number().min(0).max(1), w: z.number().positive().max(1), h: z.number().positive().max(1) }).refine((a) => a.x + a.w <= 1 && a.y + a.h <= 1, "print area must fit inside the control").optional(),
            x: z.number().optional(),
            y: z.number().optional(),
            w: z.number().positive().optional(),
            h: z.number().positive().optional(),
            outline: z.array(z.tuple([z.number().min(0).max(1), z.number().min(0).max(1)])).min(3).optional(),
          }),
        )
        .optional(),
      // The case drawn from the real object instead of computed from the keys (D-277): SVG paths in key units after rotation and shift.
      // Kinds: body and module are the case, deck and recess a laptop's top case and keyboard well, screen a display's dark cover,
      // grille a speaker grille, sensor a fingerprint key, leg and knob metal tenting parts, knurl fine lines (a knob's knurling, a sensor's ring), hole a pinhole,
      // ball a trackball (its outline; the editor draws the socket and the shading).
      case: z
        .array(
          z.strictObject({
            hand: z.enum(["left", "right"]).nullable(),
            kind: z.enum(["body", "module", "inset", "deck", "recess", "screen", "grille", "sensor", "leg", "foot", "hinge", "bolt", "knob", "knurl", "hole", "ball"]),
            d: z.string().min(1),
          }),
        )
        .optional(),
      // The case and keycap colours the maker sells, each pinned on its own in Settings so the drawn board can match the one on the
      // desk (D-395, split by D-319). Absent means the board follows the theme only (D-262).
      colourways: z
        .strictObject({
          defaultCase: z.string().optional(),
          cases: z
            .array(
              z.strictObject({
                id: z.string().regex(/^[a-z0-9-]+$/),
                // What the setting says: "Black", "Grey", "White".
                name: z.string().min(1),
                // The maker's own name for it, where it differs ("Dark Matter").
                maker: z.string().min(1).optional(),
                // grey is a charcoal case, lighter than black, that matches neither room (MoErgo's grey Glove80).
                tone: z.enum(["dark", "grey", "light"]),
                // The caps this case is sold with, by id: what an older single colourway choice of this case meant for the caps.
                stockCaps: z.string().min(1),
              }),
            )
            .min(2),
          caps: z
            .array(
              z.strictObject({
                id: z.string().regex(/^[a-z0-9-]+$/),
                name: z.string().min(1),
                maker: z.string().min(1).optional(),
                tone: z.enum(["dark", "light"]),
              }),
            )
            .min(2),
        })
        .refine((c) => c.defaultCase === undefined || c.cases.some((k) => k.id === c.defaultCase), { message: "defaultCase must name a listed case" })
        .refine((c) => c.cases.every((k) => c.caps.some((cap) => cap.id === k.stockCaps)), { message: "a case's stockCaps names caps the board doesn't list" })
        .optional(),
    })
    .optional(),
});
export type Colourways = NonNullable<NonNullable<BoardDefinition["display"]>["colourways"]>;
export type CaseColour = Colourways["cases"][number];
export type CapColour = Colourways["caps"][number];
export type BoardDefinition = z.infer<typeof BoardDefinitionSchema>;

/** A board whose "firmware" is a software remapper's config file: nothing to build in Docker or flash (21). */
export const isRemapperBoard = (def: Pick<BoardDefinition, "firmware">): boolean => def.firmware === "kanata";
