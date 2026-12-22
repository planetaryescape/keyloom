// The LaunchDaemon that runs kanata as root (21, D-231). keyloom writes the text and BK installs it with the one
// command the doctor prints; keyloom never holds sudo. Written from keyloom's own template, not copied from kanata's samples.
export const DAEMON_LABEL = "dev.keyloom.kanata";
export const DAEMON_PLIST_PATH = `/Library/LaunchDaemons/${DAEMON_LABEL}.plist`;
/**
 * The root-owned copy of kanata the daemon runs (D-498). Homebrew's folder is writable by the person's account, so a daemon that ran
 * kanata from there would run as root whatever a process of theirs put in its place. Setup copies the binary here, and the checklist
 * says to set up again when the kanata on PATH changes.
 */
export const ROOT_KANATA_DIR = "/Library/Application Support/keyloom";
export const ROOT_KANATA_PATH = `${ROOT_KANATA_DIR}/kanata`;
/**
 * Where the daemon writes kanata's output. Setup creates it root:wheel 600 before the daemon starts (D-498): a reload error prints the
 * start of a file the config `include`s, and kanata reads as root, so a world-readable log would show any process the start of a root-only
 * file. launchd appends to an existing file and keeps its mode.
 *
 * Only standard error goes there (D-668). With `--quiet`, kanata logs errors alone, to standard error, and panics land there too. Standard
 * output carried the Karabiner driver client's status, `virtual_hid_keyboard_ready true` about once a second: 97 MB in BK's log, with
 * nothing to rotate it (launchd holds the file open, so newsyslog can't), and the last 40 lines that "Show kanata's log" reads were all it.
 */
export const DAEMON_LOG_PATH = "/var/log/keyloom-kanata.log";

export type PlistInput = {
  /** Absolute path of the kanata binary the daemon runs: keyloom's root-owned copy (D-498), except in older plists. */
  kanataPath: string;
  /** Absolute path of keyloom.kbd, in BK's home folder. */
  configPath: string;
  /** Absolute path of safe.kbd, passed as a second --cfg so kanata 1.13+ allows ReloadFile for Disable remapping. */
  safeConfigPath?: string;
  port: number;
};

const xml = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export const plistNames = (plist: string, value: string): boolean => plist.includes(`<string>${xml(value)}</string>`);

export function launchDaemonPlist(i: PlistInput): string {
  const args = [
    i.kanataPath,
    "-c", i.configPath,
    ...(i.safeConfigPath !== undefined ? ["-c", i.safeConfigPath] : []),
    "-p", `127.0.0.1:${i.port}`,
    "--release-grab-on-lock",
    "--quiet",
  ];
  // KeepAlive restarts kanata only after a crash. The emergency chord (Left Control + Space + Escape) exits with code 0,
  // so launchd leaves it stopped, which is the way out that works with no other keyboard.
  // kanata 1.12.0 keeps a file descriptor for every TCP client that disconnects until a later broadcast to it fails, and
  // aborts when a new client can't get one. launchd's default soft limit of 256 ran out on BK's Mac. 4096 gives that
  // leak room until the upstream fix ships; the hard limit stays launchd's default (unlimited).
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>${DAEMON_LABEL}</string>
  <key>ProgramArguments</key>
  <array>
${args.map((a) => `    <string>${xml(a)}</string>`).join("\n")}
  </array>
  <key>UserName</key>
  <string>root</string>
  <key>RunAtLoad</key>
  <true/>
  <key>KeepAlive</key>
  <dict>
    <key>SuccessfulExit</key>
    <false/>
  </dict>
  <key>SoftResourceLimits</key>
  <dict>
    <key>NumberOfFiles</key>
    <integer>4096</integer>
  </dict>
  <key>StandardOutPath</key>
  <string>/dev/null</string>
  <key>StandardErrorPath</key>
  <string>${DAEMON_LOG_PATH}</string>
</dict>
</plist>
`;
}
