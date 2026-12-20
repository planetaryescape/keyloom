import type { BoardSync } from "../../api/http.ts";
import { afterApply, type AfterApply } from "../release/flash-words.ts";
import { revisionSync, unconfirmedWrite } from "./revision-sync.ts";
import { syncDuration, syncLine } from "./words.ts";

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
  const progress = revisionSync(sync, layoutId, revisionId);
  if (progress?.kind === "checking") return pending;
  if (progress?.kind === "syncing") {
    const writing = board.firmware === "kanata"
      ? { building: "Preparing the layout", restarting: "Restarting kanata", writing: "Applying the layout", verifying: "Checking the remap" }
      : { building: "Building firmware", restarting: `Restarting your ${board.name}`, writing: `Writing to your ${board.name}`, verifying: `Checking your ${board.name}` };
    return { phase: progress.step, title, detail: writing[progress.step], action: null };
  }
  if (progress?.kind === "confirmed") {
    const duration = syncDuration(sync);
    return { phase: "confirmed", title: "Verified", detail: duration ? `On your ${board.name} in ${duration}.` : note.toast, action: null };
  }
  if (state.kind === "needs_hand") {
    return { phase: "attention", title, detail: `Your ${board.name} needs a hand.`, action: { id: "open_status", label: "Show steps" } };
  }
  if (state.kind === "behind" && state.why === "failed") {
    if (sync.last?.status === "failed" && sync.last.revisionId !== revisionId) {
      return { phase: "attention", title, detail: "An earlier sync failed.", action: { id: "open_status", label: "Show steps" } };
    }
    if (unconfirmedWrite(sync)) return { ...pending, phase: "attention" };
    if (!sync.remapper && sync.last?.failure === "verify") {
      return { phase: "attention", title, detail: "Couldn't verify the firmware.", action: { id: "open_status", label: "Show steps" } };
    }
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
