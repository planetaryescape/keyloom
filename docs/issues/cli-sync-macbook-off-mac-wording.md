# `keyloom sync status` says "not connected" for the MacBook off a Mac

Status: fixed in `42632810` on `design/r2-fixes` (D-685), 2026-12-03. On Linux, against a scratch data dir with the synthetic Karabiner import, `keyloom --format table sync status` printed `apple/macbook-ansi  macbook-from-karabiner  needs a Mac: the MacBook keyboard needs keyloom running on a Mac. You can still read and edit its layout on this computer.`, and the JSON row has `"needs_mac": true`.

Found in design loop round 1 (2026-12-02). Out of that round's scope (web only).

The web sync line says "Needs a Mac" for the MacBook board when keyloom runs on Linux or Windows (D-673, `needsMac` on `BoardSyncView`). The CLI's `sync status` (`src/cli/commands/sync.ts`, `describeSync`) doesn't read `needsMac`, so it prints "not connected", which suggests a cable. On a Mac with kanata stopped, the web says "kanata isn't running" and the CLI also says "not connected".

Fix: the CLI prints the same state words as the web for a remapper board, `needsMac` first.
