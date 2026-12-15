import { Archive, ArchiveRestore, Check, ChevronDown, ChevronRight, FileUp, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import type { ApiConfig } from "../../api/configs.ts";
import { formatWhen } from "../history/words.ts";
import { Menu } from "../shell/Menu.tsx";
import { RetryOrRestart } from "../shell/UnexpectedWayOut.tsx";
import type { PageFailure } from "../shell/unexpected.ts";
import { archiveWaits, configListWords } from "./config-list-words.ts";
import "./configs.css";

interface Props {
  live: readonly ApiConfig[];
  archived: readonly ApiConfig[];
  /** The config on screen, and its name for before the list arrives. */
  selectedId: string;
  verified?: { id: string; revisionId: string } | null;
  selectedName: string;
  /** "Moonlander", for "On your Moonlander". */
  boardName: string;
  onSelect: (id: string) => void;
  onNew: () => void;
  onRename: () => void;
  onArchive: () => void;
  onRestore: (id: string) => void;
  /** Deleting for good is offered for archived configs only (D-316); the dialog asks for the name. */
  onDelete: (config: ApiConfig) => void;
  onImport: () => void;
  /** The list couldn't be read (R11-07): the menu says so with a way to read it again, and Archive waits until it is read. */
  failure?: PageFailure | null;
  onReadAgain?: () => void;
  /** Whether the first read of the list has answered; until then the list is unknown too, and Archive waits with its reason. */
  loaded?: boolean;
  token?: string;
}

/** Where a config came from and when it was last edited, under its name; the one on the keyboard says only that. */
export function configLine(config: ApiConfig, now: number): string {
  const when = formatWhen(config.updatedAt, now).replace(/^(Today|Yesterday|Just now)/, (w) => w.toLowerCase());
  return config.copiedFrom === null ? `Edited ${when}` : `Copied from ${config.copiedFrom.layoutName ?? "a deleted config"} · edited ${when}`;
}

// The config switcher (D-315): the caption's layout menu, now this board's configs only (other boards are in the top bar's board
// switch). The one on the keyboard is marked green; New, Rename, Archive and the archived ones follow, then Import.
export function ConfigMenu({ live, archived, verified, selectedId, selectedName, boardName, onSelect, onNew, onRename, onArchive, onRestore, onDelete, onImport, failure = null, onReadAgain, loaded = true, token }: Props) {
  const [showArchived, setShowArchived] = useState(false);
  const now = Date.now();
  const selected = live.find((c) => c.id === selectedId);
  // The one on the keyboard first, then the rest newest edited first (the API's order).
  const ordered = [...live.filter((c) => c.onKeyboard), ...live.filter((c) => !c.onKeyboard)];
  const onKeyboard = selected?.onKeyboard === true;
  const archiveWhy = onKeyboard ? `Put another on your ${boardName} first` : archiveWaits(failure, boardName, loaded);
  return (
    <Menu
      label="Choose a config"
      triggerClassName="layout-trigger"
      trigger={
        <>
          <span className="layout-trigger-name">{selected?.name ?? selectedName}</span>
          <ChevronDown size={14} aria-hidden="true" />
        </>
      }
    >
      {(close) => (
        <div className="config-menu">
          <div role="group" aria-label={`${boardName} configs`} className="menu-group">
            <p className="menu-heading" aria-hidden="true">{boardName} configs</p>
            {ordered.map((config) => (
              <button
                key={config.id}
                type="button"
                role="menuitemradio"
                aria-checked={config.id === selectedId}
                className="menu-item config-item"
                data-on-keyboard={config.onKeyboard || undefined}
                onClick={() => {
                  close();
                  if (config.id !== selectedId) onSelect(config.id);
                }}
              >
                <span className="menu-item-label">
                  {config.name}
                  {config.onKeyboard ? (
                    verified?.id === config.id && verified.revisionId === config.headRevisionId
                      ? <span className="config-sub config-on"><i aria-hidden="true" />On your {boardName}</span>
                      : <span className="config-sub">Selected for your {boardName}</span>
                  ) : (
                    <span className="config-sub">{configLine(config, now)}</span>
                  )}
                </span>
                {config.id === selectedId ? <Check size={14} aria-hidden="true" /> : null}
              </button>
            ))}
            {failure === null ? null : (
              <div className="config-menu-problem" role="alert">
                <p>{configListWords(failure)}</p>
                {token === undefined || onReadAgain === undefined ? null : (
                  <div className="unexpected-actions"><RetryOrRestart token={token} failure={failure} onRetry={onReadAgain} retryLabel="Read them again" /></div>
                )}
              </div>
            )}
          </div>
          <div className="menu-separator" role="separator" />
          <button type="button" role="menuitem" className="menu-item" onClick={() => { close(); onNew(); }}>
            <Plus size={14} aria-hidden="true" />
            <span className="menu-item-label">New config…</span>
          </button>
          <button type="button" role="menuitem" className="menu-item" onClick={() => { close(); onRename(); }}>
            <Pencil size={14} aria-hidden="true" />
            <span className="menu-item-label">Rename {selected?.name ?? selectedName}…</span>
          </button>
          {/* The config on the keyboard can't be archived (the API refuses it), and an unread list can't say which that is (R11-07); the item says why instead of failing. */}
          <button type="button" role="menuitem" className="menu-item" disabled={archiveWhy !== null} onClick={() => { close(); onArchive(); }}>
            <Archive size={14} aria-hidden="true" />
            <span className="menu-item-label">
              Archive {selected?.name ?? selectedName}
              {archiveWhy === null ? null : <span className="config-sub">{archiveWhy}</span>}
            </span>
          </button>
          {archived.length === 0 ? null : (
            <>
              <button type="button" role="menuitem" className="menu-item" aria-expanded={showArchived} onClick={() => setShowArchived((v) => !v)}>
                {showArchived ? <ChevronDown size={14} aria-hidden="true" /> : <ChevronRight size={14} aria-hidden="true" />}
                <span className="menu-item-label">Archived ({archived.length})</span>
              </button>
              {showArchived
                ? archived.map((config) => (
                    <div key={config.id} role="group" aria-label={config.name} className="config-archived-group">
                      <button type="button" role="menuitem" className="menu-item config-archived" onClick={() => { close(); onRestore(config.id); }}>
                        <ArchiveRestore size={14} aria-hidden="true" />
                        <span className="menu-item-label">
                          Restore {config.name}
                          <span className="config-sub">Archived {formatWhen(config.archivedAt ?? config.updatedAt, now).toLowerCase()}</span>
                        </span>
                      </button>
                      <button type="button" role="menuitem" className="menu-item config-archived config-delete" onClick={() => { close(); onDelete(config); }}>
                        <Trash2 size={14} aria-hidden="true" />
                        <span className="menu-item-label">Delete {config.name}…</span>
                      </button>
                    </div>
                  ))
                : null}
            </>
          )}
          <div className="menu-separator" role="separator" />
          <button type="button" role="menuitem" className="menu-item" onClick={() => { close(); onImport(); }}>
            <FileUp size={14} aria-hidden="true" />
            <span className="menu-item-label">Import a layout…</span>
          </button>
        </div>
      )}
    </Menu>
  );
}
