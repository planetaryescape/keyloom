import { expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { fakeBinDir } from "../helpers/fake-bin.ts";
import { tempDir } from "../helpers/tmp.ts";

const script = fileURLToPath(new URL("../../scripts/ci-bun-install.sh", import.meta.url));
const integrityError = "error: IntegrityCheckFailed extracting tarball from tree-sitter-c";
const install = "install --frozen-lockfile";

function runInstall(error = "", firstExit = 0, retryExit = 0) {
  const calls = join(tempDir(), "bun.calls");
  const bin = fakeBinDir({
    bun: `printf '%s\\n' "$*" >> "$KEYLOOM_BUN_CALLS"
if [ "$#" -eq 2 ]; then
  printf '%s\\n' "$KEYLOOM_BUN_ERROR" >&2
  exit "$KEYLOOM_BUN_FIRST_EXIT"
fi
cache=\${3#--cache-dir=}
[ ! -e "$cache" ] && mkdir "$cache" || exit 90
if [ "$KEYLOOM_BUN_RETRY_EXIT" -ne 0 ]; then
  printf '%s\\n' "$KEYLOOM_BUN_ERROR" >&2
fi
exit "$KEYLOOM_BUN_RETRY_EXIT"`,
  });
  const result = Bun.spawnSync(["bash", script], {
    env: {
      ...process.env, PATH: `${bin}:${process.env.PATH ?? "/usr/bin:/bin"}`,
      KEYLOOM_BUN_CALLS: calls, KEYLOOM_BUN_ERROR: error,
      KEYLOOM_BUN_FIRST_EXIT: String(firstExit), KEYLOOM_BUN_RETRY_EXIT: String(retryExit),
    },
  });
  return { result, calls: readFileSync(calls, "utf8").trimEnd().split("\n") };
}

test("a successful install runs once", () => {
  const { result, calls } = runInstall();
  expect(result.exitCode).toBe(0);
  expect(calls).toEqual([install]);
});

test("an unrelated install failure keeps its exit code and runs once", () => {
  const error = "error: lockfile had changes, but lockfile is frozen";
  const { result, calls } = runInstall(error, 7);
  expect(result.exitCode).toBe(7);
  expect(result.stdout.toString()).toContain(error);
  expect(calls).toEqual([install]);
});

test.each([0, 8])("an integrity failure retries once with an empty cache and exits with code %i", (retryExit) => {
  const { result, calls } = runInstall(integrityError, 1, retryExit);
  expect(result.exitCode).toBe(retryExit);
  expect(result.stdout.toString()).toContain(integrityError);
  expect(calls).toHaveLength(2);
  expect(calls[0]).toBe(install);
  const retry = calls[1]!;
  const prefix = install + " --cache-dir=";
  expect(retry.startsWith(prefix)).toBe(true);
  expect(existsSync(retry.slice(prefix.length))).toBe(false);
});
