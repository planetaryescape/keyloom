import { z } from "zod";

const target = z.number().int().positive();
const modifiers = { shiftKey: z.boolean().optional(), altKey: z.boolean().optional(), ctrlKey: z.boolean().optional(), metaKey: z.boolean().optional() };
export const WindowActionSchema = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("inspect") }),
  z.strictObject({ action: z.enum(["click", "hover", "leave", "focus", "blur", "contextmenu"]), target, ...modifiers }),
  z.strictObject({ action: z.literal("fill"), target, value: z.string() }),
  z.strictObject({ action: z.literal("key"), target, key: z.string(), code: z.string().optional(), ...modifiers }),
  z.strictObject({ action: z.literal("drag"), target, to: target, ...modifiers }),
]);
export type WindowAction = z.infer<typeof WindowActionSchema>;
