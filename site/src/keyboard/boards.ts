import data from "../generated/boards.json";
import type { Board, BoardName } from "./types.ts";

const drawn = data.boards as unknown as Record<BoardName, Board>;
const stock: Board = { ...drawn.laptop, keys: drawn.laptop.keys.map((key, position) => ({ ...key, ...data.stock[position] })) };

export const BOARDS: readonly Board[] = [stock, drawn.laptop, drawn.moonlander, drawn.corne, drawn.glove80];
export const STOCK = 0;
export const FIXED = 1;
export const SCRIPT = ["my keyboard is perfect", "my keyboard is fine", "my keyboard is the problem"] as const;
