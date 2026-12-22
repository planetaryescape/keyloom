import { afterAll, describe, expect, test } from "bun:test";
import { existsSync, mkdirSync, readFileSync, readdirSync, readlinkSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { tempDir } from "../helpers/tmp.ts";

const INSTALL = resolve(import.meta.dir, "../../install.sh");
const sha = (text: string): string => new Bun.CryptoHasher("sha256").update(text).digest("hex");
const CLI = "#!/bin/sh\necho fake keyloom\n";
const ZIP = "fake app archive";

const server = Bun.serve({
  port: 0,
  fetch(request) {
    const name = new URL(request.url).pathname.split("/").at(-1) ?? "";
    if (name === "SHA256SUMS") return new Response(`${sha(CLI)}  keyloom-linux-x64\n`);
    if (name === "keyloom-linux-x64") return new Response(CLI);
    if (name.endsWith(".app.zip.sha256")) return new Response(`${sha(ZIP)}  x.zip\n`);
    if (name.endsWith(".app.zip")) return new Response(ZIP);
    return new Response("missing", { status: 404 });
  },
});
afterAll(() => server.stop(true));

type Options = { cwd?: string; installDir?: string; appDir?: string; shell?: string; desktop?: boolean; tools?: Record<string, string> };

async function install(options: Options) {
  const bin = tempDir("keyloom-install-tools-");
  const machine = options.desktop ? { s: "Darwin", m: "arm64" } : { s: "Linux", m: "x86_64" };
  const tools = {
    uname: `#!/bin/sh\n[ "$1" = -s ] && echo ${machine.s} || echo ${machine.m}\n`,
    ditto: '#!/bin/sh\nmkdir -p "$4/keyloom.app/Contents/MacOS" && echo new > "$4/keyloom.app/Contents/MacOS/keyloom"\n',
    ...options.tools,
  };
  for (const [name, text] of Object.entries(tools)) writeFileSync(join(bin, name), text, { mode: 0o755 });
  const child = Bun.spawn(["/bin/sh", INSTALL, "--version", "v9.9.9", ...(options.desktop ? ["--desktop"] : [])], {
    cwd: options.cwd ?? bin,
    env: {
      PATH: `${bin}:/usr/bin:/bin`, HOME: bin, SHELL: options.shell ?? "/bin/bash", KEYLOOM_DOWNLOAD_BASE: `http://127.0.0.1:${server.port}`,
      ...(options.installDir === undefined ? {} : { KEYLOOM_INSTALL_DIR: options.installDir }),
      ...(options.appDir === undefined ? {} : { KEYLOOM_APP_DIR: options.appDir }),
    },
    stdout: "pipe", stderr: "pipe",
  });
  const [out, err, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
  return { out, err, code, home: bin };
}

const hintIn = (out: string): string => out.split("\n").find((line) => /bashrc|zshrc|fish_add_path/.test(line))?.trim() ?? "";

describe.skipIf(process.platform === "win32")("install.sh", () => {
  test("a plain folder gets a plain line, and pasting it puts keyloom on PATH", async () => {
    const dir = join(tempDir(), "bin");
    const { out, code, home } = await install({ installDir: dir });
    expect(code).toBe(0);
    expect(readFileSync(join(dir, "keyloom"), "utf8")).toBe(CLI);
    expect(hintIn(out)).toBe(`printf "%s\\n" 'export PATH="${dir}:$PATH"' >> ~/.bashrc && . ~/.bashrc`);
    const run = Bun.spawnSync(["/bin/sh", "-c", `${hintIn(out)}\nkeyloom`], { env: { PATH: "/usr/bin:/bin", HOME: home } });
    expect(run.stdout.toString()).toBe("fake keyloom\n");
  });

  test("a folder with quotes, spaces and shell syntax in its name is only ever a folder name", async () => {
    const root = tempDir();
    const dir = join(root, "it's $(touch pwned) `touch pwned` \"b\"");
    const { out, code, home } = await install({ installDir: dir });
    expect(code).toBe(0);
    const run = Bun.spawnSync(["/bin/sh", "-c", `${hintIn(out)}\nkeyloom`], { cwd: root, env: { PATH: "/usr/bin:/bin", HOME: home } });
    expect(run.stdout.toString()).toBe("fake keyloom\n");
    expect(existsSync(join(root, "pwned"))).toBe(false);
    const fish = await install({ installDir: join(root, "it's"), shell: "/usr/bin/fish" });
    expect(hintIn(fish.out)).toBe(`fish_add_path '${root}/it\\'s'`);
  });

  test("relative folders still give a link that works from anywhere", async () => {
    const cwd = tempDir();
    const { code } = await install({ cwd, desktop: true, installDir: "bin", appDir: "Apps" });
    expect(code).toBe(0);
    expect(readlinkSync(join(cwd, "bin/keyloom"))).toBe(join(cwd, "Apps/keyloom.app/Contents/MacOS/keyloom"));
    expect(readdirSync(join(cwd, "Apps"))).toEqual(["keyloom.app"]);
  });

  test("an update that fails halfway leaves the app that was there", async () => {
    const apps = tempDir();
    const program = join(apps, "keyloom.app/Contents/MacOS/keyloom");
    mkdirSync(join(apps, "keyloom.app/Contents/MacOS"), { recursive: true });
    writeFileSync(program, "old\n");
    const failing = { mv: '#!/bin/sh\ncase "$1" in */.keyloom-install.*/keyloom.app) echo "disk full" >&2; exit 1 ;; esac\nexec /bin/mv "$@"\n' };
    const broken = await install({ desktop: true, installDir: tempDir(), appDir: apps, tools: failing });
    expect(broken.code).toBe(1);
    expect(broken.err).toContain("The previous copy is back in place");
    expect(readFileSync(program, "utf8")).toBe("old\n");
    expect(readdirSync(apps)).toEqual(["keyloom.app"]);
    expect((await install({ desktop: true, installDir: tempDir(), appDir: apps })).code).toBe(0);
    expect(readFileSync(program, "utf8")).toBe("new\n");
    expect(readdirSync(apps)).toEqual(["keyloom.app"]);
  });
});
