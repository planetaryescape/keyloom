# Ten kanata tests fail on BK's Linux machine

Seen on 2026-12-02 at origin/main `605e01ad` and on `design/r1-fixes`, on Linux (Omarchy), bun 1.4.3.

- `test/app/remapper-setup.test.ts`, the nine "quoting" tests: the install script runs `shasum -a 256` (`src/firmware/kanata/daemon-install.ts`), and this machine has no `shasum`. The script prints `shasum: command not found` and stops with `kanata_swapped`, so each test sees the wrong code.
- `test/firmware/kanata/apply.test.ts`, "writes, checks, reloads and verifies": the test asserts that its temp folder isn't under `$HOME`. Here `TMPDIR` is `/home/bk/.cache/tmp`, so the temp folder is under `$HOME`.

Neither is a product fault: the daemon install runs only on macOS, which ships `shasum`. The same tests pass in CI (`ci.yml` on ubuntu-latest, run on `605e01ad` succeeded).

Fix: skip the quoting tests where `shasum` is missing, and make the apply test compare against the real home it must not touch, not a prefix of `$HOME`.
