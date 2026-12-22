import { expect, test } from "bun:test";
import { join } from "node:path";
import { z } from "zod";
import { ChangeOpSchema } from "../../src/layout/change.ts";
import { BindingSchema } from "../../src/layout/schema.ts";

const page = await Bun.file(join(import.meta.dir, "../src/content/docs/docs/reference/change-ops.md")).text();
const literals = (schema: z.ZodType, field: string) =>
  ((z.toJSONSchema(schema, { io: "input" }).oneOf ?? []) as { properties: Record<string, { const?: string }> }[]).map((option) => option.properties[field]?.const ?? "");

test("the page names every operation", () => {
  const names = literals(ChangeOpSchema, "op");
  expect(names.length).toBeGreaterThan(20);
  expect(names.filter((name) => !page.includes(`\`${name}\``) && !page.includes(`"op": "${name}"`))).toEqual([]);
});

test("the page lists every key action", () => {
  const kinds = literals(BindingSchema, "kind");
  expect(kinds.length).toBeGreaterThan(5);
  expect(kinds.filter((kind) => !page.includes(`| \`${kind}\` |`))).toEqual([]);
});

test("every JSON example is a valid operation", () => {
  const examples = [...page.matchAll(/```json\n([\s\S]*?)```/g)].flatMap((match) => [JSON.parse(match[1] ?? "") as unknown].flat());
  expect(examples.length).toBeGreaterThan(5);
  for (const example of examples) expect(ChangeOpSchema.safeParse(example).error?.message).toBeUndefined();
});

test("every key action example is a valid binding", () => {
  const examples = [...page.matchAll(/^\| `\w+` \| `(\{ "kind".*?\})`/gm)].map((match) => JSON.parse(match[1] ?? "") as unknown);
  expect(examples).toHaveLength(literals(BindingSchema, "kind").length);
  for (const example of examples) expect(BindingSchema.safeParse(example).error?.message).toBeUndefined();
});
