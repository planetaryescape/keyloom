# `keyloom remap setup` writes outside `--data-dir`, on any operating system

Status: open.

Found 2026-12-22 on 0.98.0 while checking the documentation's commands on Linux against a scratch data directory.

`keyloom --data-dir <scratch> remap setup` created `~/Library/Application Support/kanata` on Linux and wrote `keyloom.kbd`, `safe.kbd` and `dev.keyloom.kanata.plist` into it. `remapperPaths` (`src/firmware/kanata/paths.ts`) always uses the home directory, and `setupRemapper` does not check the platform.

- On a Mac, a person who uses `--data-dir` to try things safely can still change the live kanata config.
- On Linux and Windows the command makes a folder nothing reads, and the MacBook keyboard can't be remapped there anyway.

Possible fix: refuse `remap setup`, `disable` and `confirm-exit-chord` off macOS with the "needs a Mac" words that `sync status` uses. On a Mac, name the folder it will write when `--data-dir` is set. The website's docs warn about it until then.
