import { type ApplyRequest, ApplyRequestSchema, type CheckRequest, CheckRequestSchema, type LayoutDetail, type RevisionInfo, type UndoRequest, UndoRequestSchema } from "../../../src/api/http.ts";
import type { BoardDefinition, Geometry } from "../../../src/boards/schema.ts";
import type { Layout } from "../../../src/layout/schema.ts";
import type { ValidationResult } from "../../../src/validation/result.ts";
import { evaluate } from "../../../src/validation/validate.ts";

export const LAYOUT_ID = "try";
export const TOKEN = "try";

export interface Sample {
  document: Layout;
  board: BoardDefinition;
  geometry: Geometry;
}

type Revision = RevisionInfo & { document: Layout };
type Answer = { status: number; body: unknown };

const refused = (status: number, code: string, message: string, extra: { validation?: ValidationResult } = {}): Answer => ({ status, body: { error: { code, message }, ...extra } });

export class Library {
  private revisions: Revision[];
  private at = 0;
  private made = 0;
  private readonly watchers = new Set<() => void>();
  private shown: LayoutDetail;

  constructor(private readonly sample: Sample) {
    this.revisions = [this.start()];
    this.shown = this.detail();
  }

  readonly watch = (notify: () => void) => {
    this.watchers.add(notify);
    return () => void this.watchers.delete(notify);
  };

  readonly read = (): LayoutDetail => this.shown;

  get canRedo(): boolean {
    return this.at < this.revisions.length - 1;
  }

  step(by: -1 | 1): void {
    const to = this.at + by;
    if (this.revisions[to] === undefined) return;
    this.at = to;
    this.publish();
  }

  answer(action: string, json: string): Answer {
    if (action === "check") return { status: 200, body: { validation: this.judge(CheckRequestSchema.parse(JSON.parse(json))).result } };
    if (action === "apply") return this.apply(ApplyRequestSchema.parse(JSON.parse(json)));
    if (action === "undo") return this.undo(UndoRequestSchema.parse(JSON.parse(json)));
    if (action === "parse-binding") return { status: 200, body: { ok: false, message: "Reading firmware code needs the full app. Pick a key from the other tabs here." } };
    return refused(404, "not_found", "This page only edits keys.");
  }

  private judge({ ops }: CheckRequest) {
    return evaluate(this.sample.board, this.head.document, ops, { pinned: [], decisions: [] });
  }

  private apply(request: ApplyRequest): Answer {
    if (request.baseRevisionId !== this.head.id) return refused(409, "stale_base", "The layout changed since you opened it.");
    const { result, after } = this.judge(request);
    if (!result.ok || after === null) return refused(409, "validation_failed", result.errors[0]?.message ?? "This change isn't valid.", { validation: result });
    const parent = this.head.id;
    this.revisions = [...this.revisions.slice(0, this.at + 1), this.revision(after, request.summary, parent)];
    this.at += 1;
    this.publish();
    return { status: 200, body: { revisionId: this.head.id, changeSetId: `change-${this.made}`, validation: result, decisionId: null } };
  }

  private undo(request: UndoRequest): Answer {
    if (request.revisionId !== this.head.id) return refused(409, "stale_head", "The layout changed since you opened it.");
    if (this.at === 0) return refused(409, "not_undoable", "There is nothing to undo.");
    this.step(-1);
    return { status: 200, body: { revisionId: this.head.id } };
  }

  private get head(): Revision {
    const head = this.revisions[this.at];
    if (head === undefined) throw new Error("the sample layout has no revision");
    return head;
  }

  private start(): Revision {
    return this.revision(this.sample.document, "The layout you started with", null);
  }

  private revision(document: Layout, summary: string, parentId: string | null): Revision {
    this.made += 1;
    return { id: `revision-${this.made}`, parentId, origin: parentId === null ? "import" : "editor", summary, createdAt: Date.now(), undoable: parentId !== null, document };
  }

  private detail(): LayoutDetail {
    const { document, ...revision } = this.head;
    return { revision, document, board: this.sample.board, geometry: this.sample.geometry, upgrade: null };
  }

  private publish(): void {
    this.shown = this.detail();
    for (const notify of this.watchers) notify();
  }
}

export function answerRequests(library: Library, network: typeof fetch): typeof fetch {
  const path = new RegExp(`^/api/layouts/${LAYOUT_ID}/([a-z-]+)$`);
  return Object.assign(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : input, "https://page.invalid");
    if (!url.pathname.startsWith("/api/")) return network(input, init);
    init?.signal?.throwIfAborted();
    const action = path.exec(url.pathname)?.[1] ?? "";
    const { status, body } = library.answer(action, String(init?.body ?? ""));
    return Response.json(body, { status });
  }, network);
}
