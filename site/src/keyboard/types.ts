export type Dot = readonly [x: number, y: number];
export type Cap = { at: Dot; outline: readonly Dot[] };
export type Key = Cap & { code: string; tap: string; hold: string; finger: string };
export type BoardName = "laptop" | "moonlander" | "corne" | "glove80";
export type Board = { name: string; box: readonly [x: number, y: number, width: number, height: number]; body: string; keys: readonly Key[] };
