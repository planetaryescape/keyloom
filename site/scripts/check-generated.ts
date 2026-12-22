import { $ } from "bun";
import { join } from "node:path";

const site = join(import.meta.dir, "..");
const PATHS = ["src/generated", "src/content/docs/docs/reference/cli"];
await $`bun run gen`.cwd(site).quiet();
const drift = (await $`git status --porcelain -- ${PATHS}`.cwd(site).text()).trim();
if (drift !== "") {
  console.error(`Generated site files are out of date. Run \`bun run gen\` in site/ and commit the result:\n${drift}`);
  process.exit(1);
}
console.log("Generated site files match the CLI and the boards.");
