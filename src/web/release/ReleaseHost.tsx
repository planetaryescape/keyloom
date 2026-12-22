import { useState, type ReactNode } from "react";
import type { BoardSync, Build, RevisionInfo } from "../../api/http.ts";
import { unconfirmedWrite } from "../sync/revision-sync.ts";
import { undoChange } from "../api-write.ts";
import type { BoardDefinition } from "../../boards/schema.ts";
import { ReleaseDialog } from "./ReleaseDialog.tsx";
import { releaseStatus, type ReleaseStatus } from "./status.ts";
import { useNow } from "./useNow.ts";
import { useRelease } from "./useRelease.ts";

/**
 * What the page needs of Build and flash: the header button's words and a way to open the dialog. `failedBuildId` opens it on a sync's
 * failed build, so that build's buttons (restart, Go back, Ask keyloom) show at once (R8-01).
 */
export type ReleaseHandle = { status: ReleaseStatus; open: (revision?: { id: string; summary: string }, failedBuildId?: string) => void };

type AutoSync = { on: boolean; paused: boolean; onPause: () => void; onResume?: () => void } | null;

/**
 * Build and flash for one layout: its builds, its flashes, the Docker it needs and the dialog. A board that is never built (the
 * MacBook keyboard, D-501) doesn't mount this, so it never asks for Docker's readiness or offers the dialog.
 */
export function ReleaseHost({ token, layoutId, head, boardName, boardRevisions, boardSync, autoSync, onChanged, onAskAboutBuild, children }: {
  token: string;
  layoutId: string;
  head: Pick<RevisionInfo, "id" | "summary">;
  boardName: string;
  boardRevisions: BoardDefinition["revisions"];
  boardSync?: BoardSync | undefined;
  autoSync: AutoSync;
  /** Reads the layout again, after Go back made a new revision. */
  onChanged: () => Promise<void>;
  /** Puts a question about a failed build in the chat (R5-02); the dialog closes first. */
  onAskAboutBuild: (build: Build) => void;
  children: (release: ReleaseHandle, dialog: ReactNode) => ReactNode;
}) {
  const release = useRelease(token, layoutId);
  const [open, setOpen] = useState(false);
  // History's "Flash this revision" builds an earlier revision instead of the head; null is the head.
  const [target, setTarget] = useState<{ id: string; summary: string } | null>(null);
  const releasing = release.build?.status === "running" || release.flash?.status === "waiting_for_bootloader" || release.flash?.status === "writing";
  const now = useNow(releasing);
  const status = releaseStatus(release.build, release.flash, head.id, now);
  const handle: ReleaseHandle = {
    status,
    open: (revision, failedBuildId) => {
      setTarget(revision === undefined || revision.id === head.id ? null : revision);
      const write = !revision && boardSync?.layoutId === layoutId && boardSync.headRevisionId === head.id ? unconfirmedWrite(boardSync) : null;
      if (write?.action && write.flashId && (!failedBuildId || failedBuildId === write.action.buildId)) release.showBuild(write.action.buildId, write.flashId);
      else if (failedBuildId !== undefined) release.showBuild(failedBuildId);
      setOpen(true);
    },
  };
  // A restart still waiting for work stops with the dialog, so it never stops Docker and builds with nothing on screen (PR #303 review).
  const close = () => {
    if (release.openingWrite) release.cancelRead();
    release.cancelRestartWait();
    setOpen(false);
  };
  const dialog = (
    <ReleaseDialog
      token={token}
      open={open}
      onClose={close}
      release={release}
      head={target ?? head}
      earlierRevision={target !== null}
      autoSync={autoSync}
      boardName={boardName}
      boardRevisions={boardRevisions}
      layoutId={layoutId}
      status={status}
      now={now}
      // The undo with `to` (D-170, D-502): a new revision checked against the rules, so the one that failed stays in History.
      onGoBack={async (to) => {
        await undoChange(token, layoutId, { revisionId: head.id, to });
      }}
      onShowLatest={onChanged}
      onAskAboutBuild={(build) => {
        close();
        onAskAboutBuild(build);
      }}
    />
  );
  return <>{children(handle, dialog)}</>;
}
