import type { BoardSync } from "../../api/http.ts";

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
  if (state.kind !== "in_sync" && state.kind !== "behind") return null;
  if (headRevisionId !== revisionId) return { kind: "checking", detail: "Checking the latest change." };
  return state.kind === "in_sync" ? { kind: "confirmed" } : null;
}
