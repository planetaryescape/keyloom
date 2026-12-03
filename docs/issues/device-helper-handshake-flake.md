# The device-helper parallel handshake test times out on the Apple Silicon runner

Found in design loop round 4 (R4-03), 2026-12-03.

`test/firmware/toolchain/device-helper.test.ts`, "parallel independent handshakes accept fragmented/reordered metadata without prototype pollution", fails now and then in the `device-helper (macos-15, aarch64-apple-darwin, bun-darwin-arm64)` job. The job name says macos-15, but runs started by BK go to the self-hosted `keyloom-builder` runner (`.github/workflows/ci.yml`, the job's `runs-on`). All four attempts below ran on `bk-m3max-keyloom` (labels `self-hosted, macOS, ARM64, keyloom-builder`).

The test starts 8 synthetic helpers at once (`synthetic` in the same file, each a `bun` child process) and runs the handshake against them, three times in a row (modes `fragment`, `order` and `proto`). It uses bun's default 5 s test timeout. The client gives each exchange 2 s (`deadline` in `src/firmware/toolchain/device-helper/client.ts`).

| Run | Head | Attempt | Result |
|---|---|---|---|
| [47081027218](https://github.com/planetaryescape/keyloom/actions/runs/47081027218) | `2e271af6` (design/r3-fixes, push) | 1 | Failed: the test hit bun's 5 s timeout (5007.77 ms). |
| 47081027218 | `2e271af6` | 2 | Failed: `HelperFailure: timeout` from the client's 2 s deadline (2014.39 ms). |
| [47098487423](https://github.com/planetaryescape/keyloom/actions/runs/47098487423) | `2b8bbcc0` (release PR, dispatched) | 1 | Failed: `HelperFailure: timeout` (2013.52 ms). |
| 47098487423 | `2b8bbcc0` | 2 | Passed on rerun. |

Run 47081027218 did not pass on rerun. The next pushes to the same branch, `c6d9ddf5` (run 47092996229) and `f109d74a` (run 47096543298), passed, and neither changed the device helper or its tests. In every failure, every other test in the job passed, the job's other platforms passed, and no change touched the helper. So the failures correlate with this runner. That is a hypothesis, not a cause: the same runner passed on rerun, and an intermittent helper defect that shows only on this platform is not ruled out.

Not observed: what else ran on the Mac at those times, or how long each child took to start. The logs don't record either.

## What would settle it

Time each synthetic child's spawn and first reply in the test, and record the runner's load. If spawning 8 `bun` children at once on a busy Mac takes over 2 s, the test measures the machine, not the client. Then the fix is a smaller batch or a test-only deadline, not a change to the client's 2 s.
