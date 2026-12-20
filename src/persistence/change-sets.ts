// Repository for change sets (02#database). Ops are parsed with the zod schema on every read; a
// row that fails to parse is a bug and throws.
import type { Database } from "bun:sqlite";
import { z } from "zod";
import { expandKeyEdits, type HoldReads } from "../layout/apply-ops.ts";
import { type ChangeOp, ChangeOpSchema, DecisionDraftSchema, type Slot, SlotSchema } from "../layout/change.ts";
import type { Layout } from "../layout/schema.ts";
import { newId } from "./ids.ts";
import { findRevision } from "./layouts.ts";

export type ChangeSetStatus = "proposed" | "applied" | "rejected" | "superseded";
export type ChangeSetSource = "editor" | "agent";

const OpsSchema = z.array(ChangeOpSchema);
const StoredOpsSchema = z.array(ChangeOpSchema.and(z.object({
  tapSwap: z.enum(["first", "second"]).optional(),
  holdFrom: SlotSchema.optional(),
  holdRead: z.literal(true).optional(),
})));

function readOps(json: string): ChangeOp[] {
  const stored = StoredOpsSchema.parse(JSON.parse(json));
  const ops: ChangeOp[] = [];
  for (let i = 0; i < stored.length; i++) {
    const a = stored[i]!;
    if (a.holdRead) {
      if (ops.length || a.tapSwap || a.holdFrom || !["setBinding", "upsertHoldTapProfile", "setFirmwareSetting", "removeFirmwareSetting"].includes(a.op)) {
        throw new Error("Invalid hold check in saved change");
      }
      continue;
    }
    if (a.holdFrom) {
      if (a.op !== "setBinding" || a.tapSwap || a.binding.kind !== "holdTap") throw new Error("Invalid hold copy in saved change");
      ops.push({ op: "copyHold", from: a.holdFrom, to: a.at });
      continue;
    }
    if (!a.tapSwap) {
      ops.push(a);
      continue;
    }
    const b = stored[++i];
    if (a.op !== "setBinding" || a.tapSwap !== "first" || b?.op !== "setBinding" || b.tapSwap !== "second" || b.holdFrom || b.holdRead) {
      throw new Error("Incomplete tap swap in saved change");
    }
    ops.push({ op: "swapTaps", a: a.at, b: b.at });
  }
  if (stored[0]?.holdRead && !ops.some((op) => op.op === "copyHold")) throw new Error("Missing hold copy in saved change");
  return ops;
}

function checksForEarlierWriters(base: Layout, ops: ChangeOp[], timing: HoldReads) {
  const sources = new Map<string, Slot>();
  for (const op of ops) {
    if (op.op === "copyHold") sources.set(`${op.from.layerId}:${op.from.position}`, op.from);
  }
  const checks: ChangeOp[] = [];
  const layers = new Map(base.layers.map((layer) => [layer.id, layer.bindings]));
  for (const at of sources.values()) {
    const binding = layers.get(at.layerId)?.[at.position];
    if (binding) checks.push({ op: "setBinding", at, binding });
  }
  for (const profile of base.holdTapProfiles) {
    if (timing.profiles.has(profile.id)) checks.push({ op: "upsertHoldTapProfile", profile });
  }
  const settings = new Map(base.settings.filter((s) => s.firmware === "qmk").map((s) => [s.key, s]));
  for (const key of timing.settings) {
    const setting = settings.get(key);
    checks.push(setting ? { op: "setFirmwareSetting", setting } : { op: "removeFirmwareSetting", firmware: "qmk", key });
  }
  return checks.map((op) => ({ ...op, holdRead: true }));
}

function writeOps(db: Database, input: Pick<InsertChangeSetInput, "layoutId" | "baseRevisionId" | "ops" | "status">): string {
  const ops = OpsSchema.parse(input.ops);
  if (!ops.some((op) => op.op === "swapTaps" || op.op === "copyHold")) return JSON.stringify(ops);
  const base = findRevision(db, input.layoutId, input.baseRevisionId);
  if (!base) throw new Error("Missing base revision for key edit");
  const { edits, timing } = expandKeyEdits(base.layout, ops);
  if (input.status === "applied" || timing.profiles.size === 0) return JSON.stringify(edits);
  return JSON.stringify([...checksForEarlierWriters(base.layout, ops, timing), ...edits]);
}

const TradeoffsSchema = z.object({
  gains: z.array(z.string()),
  costs: z.array(z.string()),
  supersededDecisionIds: z.array(z.string()).optional(),
  /**
   * The change set this one revised (D-452). Kept here with the other ids of rows this one displaced, so no column is added: a keyloom
   * that predates it reads the row and ignores the key, where a migration would make it refuse the data directory (D-455).
   */
  supersedes: z.string().optional(),
});
export type Tradeoffs = z.infer<typeof TradeoffsSchema>;

export function recordSupersededDecisionIds(db: Database, changeSetId: string, touchedIds: readonly string[]): void {
  const cs = findChangeSet(db, changeSetId);
  if (!cs || touchedIds.length === 0) return;
  const tradeoffs = { ...cs.tradeoffs, supersededDecisionIds: [...new Set([...(cs.tradeoffs.supersededDecisionIds ?? []), ...touchedIds])] };
  db.query("UPDATE change_sets SET tradeoffs = ? WHERE id = ?").run(JSON.stringify(tradeoffs), changeSetId);
}

/** The draft plus the messages of BK's it answers, which become the decision's link back to the conversation (08). */
const StoredDraftSchema = DecisionDraftSchema.extend({ sourceMessageIds: z.array(z.string()).default([]) });
export type StoredDraft = z.infer<typeof StoredDraftSchema>;

export type ChangeSetRow = {
  id: string;
  layoutId: string;
  baseRevisionId: string;
  proposalGroup: string | null;
  source: ChangeSetSource;
  ops: ChangeOp[];
  explanation: string;
  tradeoffs: Tradeoffs;
  /** What to remember when this is applied; null for a change set that carries no reason (08). */
  decisionDraft: StoredDraft | null;
  /** The ValidationResult JSON as stored. src/app parses it; persistence may not import src/validation (01). */
  validation: unknown;
  status: ChangeSetStatus;
  conversationId: string | null;
  /** The proposal card's heading; null for editor change sets. */
  title: string | null;
  createdAt: number;
  decidedAt: number | null;
};

type Db = {
  id: string; layout_id: string; base_revision_id: string; proposal_group: string | null; source: ChangeSetSource;
  ops: string; explanation: string; tradeoffs: string; decision_draft: string | null; validation: string; status: ChangeSetStatus;
  conversation_id: string | null; title: string | null; created_at: number; decided_at: number | null;
};

const toRow = (r: Db): ChangeSetRow => ({
  id: r.id,
  layoutId: r.layout_id,
  baseRevisionId: r.base_revision_id,
  proposalGroup: r.proposal_group,
  source: r.source,
  ops: readOps(r.ops),
  explanation: r.explanation,
  tradeoffs: TradeoffsSchema.parse(JSON.parse(r.tradeoffs)),
  decisionDraft: r.decision_draft === null ? null : StoredDraftSchema.parse(JSON.parse(r.decision_draft)),
  validation: JSON.parse(r.validation),
  status: r.status,
  conversationId: r.conversation_id,
  title: r.title,
  createdAt: r.created_at,
  decidedAt: r.decided_at,
});

export type InsertChangeSetInput = {
  layoutId: string;
  baseRevisionId: string;
  source: ChangeSetSource;
  ops: ChangeOp[];
  explanation: string;
  validation: unknown;
  /** `applied` for the editor path, which proposes and applies in one step. */
  status: "proposed" | "applied";
  proposalGroup?: string;
  tradeoffs?: Tradeoffs;
  decisionDraft?: StoredDraft;
  title?: string;
  conversationId?: string;
  now?: number;
};

export function insertChangeSet(db: Database, input: InsertChangeSetInput): ChangeSetRow {
  const now = input.now ?? Date.now();
  const id = newId("cs");
  db.query(
    `INSERT INTO change_sets (id, layout_id, base_revision_id, proposal_group, source, ops, explanation, tradeoffs, decision_draft, validation, status, conversation_id, title, created_at, decided_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id, input.layoutId, input.baseRevisionId, input.proposalGroup ?? null, input.source, writeOps(db, input), input.explanation,
    JSON.stringify(input.tradeoffs ?? { gains: [], costs: [] }), input.decisionDraft ? JSON.stringify(input.decisionDraft) : null, JSON.stringify(input.validation), input.status, input.conversationId ?? null, input.title ?? null, now, input.status === "applied" ? now : null,
  );
  return findChangeSet(db, id) as ChangeSetRow;
}

export function findChangeSet(db: Database, id: string): ChangeSetRow | undefined {
  const row = db.query("SELECT * FROM change_sets WHERE id = ?").get(id) as Db | null;
  return row ? toRow(row) : undefined;
}

/** Newest first, with the ID as the tiebreak for two created in one millisecond. */
export function listChangeSets(db: Database, layoutId: string, opts: { status?: ChangeSetStatus } = {}): ChangeSetRow[] {
  const rows = opts.status
    ? db.query("SELECT * FROM change_sets WHERE layout_id = ? AND status = ? ORDER BY created_at DESC, id DESC").all(layoutId, opts.status)
    : db.query("SELECT * FROM change_sets WHERE layout_id = ? ORDER BY created_at DESC, id DESC").all(layoutId);
  return (rows as Db[]).map(toRow);
}

/** Oldest first. The conversation's proposals, for the chat panel's cards. */
export function listConversationChangeSets(db: Database, conversationId: string): ChangeSetRow[] {
  const rows = db.query("SELECT * FROM change_sets WHERE conversation_id = ? ORDER BY created_at ASC, id ASC").all(conversationId);
  return (rows as Db[]).map(toRow);
}

/** Marks a proposed change set applied, keeping the validation it was applied under, and supersedes the rest of its proposal group. */
export function markApplied(db: Database, cs: ChangeSetRow, validation: unknown, now = Date.now()): void {
  const edits = cs.ops.some((op) => op.op === "copyHold") ? writeOps(db, { ...cs, status: "applied" }) : null;
  db.query("UPDATE change_sets SET status = 'applied', validation = ?, decided_at = ?, ops = COALESCE(?, ops) WHERE id = ?").run(JSON.stringify(validation), now, edits, cs.id);
  if (cs.proposalGroup !== null) {
    db.query("UPDATE change_sets SET status = 'superseded', decided_at = ? WHERE proposal_group = ? AND id != ? AND status = 'proposed'").run(now, cs.proposalGroup, cs.id);
  }
}

/** Sets a proposed change set aside because a revision replaced it. Only a `proposed` one: anything else was already decided. */
export function markSuperseded(db: Database, id: string, now = Date.now()): boolean {
  return db.query("UPDATE change_sets SET status = 'superseded', decided_at = ? WHERE id = ? AND status = 'proposed'").run(now, id).changes === 1;
}

export function markRejected(db: Database, id: string, now = Date.now()): void {
  db.query("UPDATE change_sets SET status = 'rejected', decided_at = ? WHERE id = ?").run(now, id);
}
