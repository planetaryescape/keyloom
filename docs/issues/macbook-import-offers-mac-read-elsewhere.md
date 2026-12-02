# The MacBook import card offers "Read it from this Mac" on other computers

Found in design loop round 1 (2026-12-02), left after D-673.

D-673 makes the MacBook board say "Needs a Mac" in sync when keyloom runs on Linux or Windows. The import screen doesn't follow it yet. `src/web/import/ImportScreen.tsx` shows "Read it from this Mac" whenever the board's guide sets `readFromMac` (`src/web/import/export-steps.ts`), with no check of the server's platform. On Linux the button reads a Karabiner file that can't exist there, and the guide's words say "this Mac".

Fix: offer the button only when the server is macOS, and say "drop a copy of karabiner.json" otherwise.
