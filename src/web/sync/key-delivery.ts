import type { BoardSync } from "../../api/http.ts";
import { afterApply, syncingAnotherRevision, type AfterApply } from "../release/flash-words.ts";
import { syncLine } from "./words.ts";

interface Delivery {
  phase: "local" | "building" | "restarting" | "writing" | "verifying" | "confirmed" | "attention" | "offline";
  title: string;
  detail: string;
  action: AfterApply["action"];
}

export function keyDelivery(board: { name: string; firmware: string }, sync: BoardSync | undefined, layoutId: string, revisionId: string, live = true): Delivery {
  const title = "Saved here";
  if (!live) return { phase: "offline", title, detail: "Waiting for keyloom to reconnect.", action: null };
  const note = afterApply(board, sync, layoutId, revisionId);
  const pending: Delivery = { phase: "local", title, detail: note.toast, action: note.action };
  if (!sync || layoutId !== sync.layoutId) return pending;
  if (sync.needsMac) return { phase: "attention", title, detail: "Open keyloom on your Mac to use this layout.", action: null };
  const state = sync.state;
  const current = revisionId === sync.headRevisionId;
  if (state.kind === "syncing") {
    if (!current || syncingAnotherRevision(sync, revisionId)) {
      return { phase: "local", title, detail: "An earlier version is still syncing.", action: null };
    }
    const writing = board.firmware === "kanata"
      ? { building: "Preparing the layout", restarting: "Restarting kanata", writing: "Applying the layout", verifying: "Checking the remap" }
      : { building: "Building firmware", restarting: `Restarting your ${board.name}`, writing: `Writing to your ${board.name}`, verifying: `Checking your ${board.name}` };
    return { phase: state.step, title, detail: writing[state.step], action: null };
  }
  if (!current) return state.kind === "in_sync" || (state.kind === "behind" && state.why === "waiting")
    ? { phase: "local", title, detail: "Checking the latest change.", action: null }
    : pending;
  if (state.kind === "in_sync") return { phase: "confirmed", title: "Verified", detail: note.toast, action: null };
  if (state.kind === "needs_hand") {
    return { phase: "attention", title, detail: `Your ${board.name} needs a hand.`, action: { id: "open_status", label: "Show steps" } };
  }
  if (state.kind === "behind" && state.why === "failed") {
    const line = syncLine(sync, layoutId);
    if (line.action?.id === "open_settings" || line.action?.id === "undo_change") {
      return { phase: "attention", title, detail: line.label, action: { id: "open_status", label: "Show steps" } };
    }
    if (line.action?.id === "sync_now" && sync.auto.proven && board.firmware !== "kanata") {
      return { phase: "attention", title, detail: "Sync failed. Your edit is safe.", action: { id: "apply_now", label: "Retry sync" } };
    }
    const what = board.firmware === "kanata" ? "Remap" : sync.last?.failure === "build" ? "Build" : "Sync";
    return { ...pending, phase: "attention", detail: `${what} failed. Check keyboard status for details.` };
  }
  if (state.kind === "behind" && (state.why === "auto_off" || state.why === "paused") && sync.auto.proven && board.firmware !== "kanata" && syncLine(sync, layoutId).action?.id === "sync_now") {
    return { phase: "local", title, detail: state.why === "paused" ? "Auto-sync is paused." : "Auto-sync is off.", action: { id: "apply_now", label: "Sync now" } };
  }
  return pending;
}
