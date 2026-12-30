import type { BoardSync } from "../../api/http.ts";

export function unconfirmedWrite(board: BoardSync) {
  const { last, state } = board;
  if (board.remapper || board.needsMac || state.kind !== "behind" || state.why !== "failed" ||
      last?.status !== "failed" || last.finishedAt === null || last.revisionId !== board.headRevisionId ||
      last.failure !== "flash" || last.errorCode !== "not_confirmed") return null;
  const action = last.buildId && last.flashId ? { id: "open_release" as const, buildId: last.buildId, label: "Verify…", verify: true as const } : null;
  return { action, flashId: last.flashId };
}

type Progress =
  | { kind: "checking"; detail: string }
  | { kind: "syncing"; step: Extract<BoardSync["state"], { kind: "syncing" }>["step"] }
  | { kind: "confirmed" };

export function revisionSync(board: BoardSync | undefined, layoutId: string, revisionId: string | undefined): Progress | null {
  if (!board || board.layoutId !== layoutId || revisionId === undefined || board.needsMac) return null;
  const { state, last, headRevisionId } = board;
  if (state.kind === "syncing") {
    if (last?.id !== state.syncId || last.finishedAt !== null || (last.status !== "building" && last.status !== "flashing")) {
      return { kind: "checking", detail: "Checking which version is syncing." };
    }
    if (headRevisionId !== revisionId || last.revisionId !== revisionId) {
      return { kind: "checking", detail: "An earlier version is still syncing." };
    }
    return { kind: "syncing", step: state.step };
  }
  if (state.kind !== "in_sync" && state.kind !== "behind" && state.kind !== "recovered") return null;
  if (headRevisionId !== revisionId) return { kind: "checking", detail: "Checking the latest change." };
  return state.kind === "in_sync" ? { kind: "confirmed" } : null;
}
