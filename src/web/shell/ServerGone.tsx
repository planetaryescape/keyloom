import { LoaderCircle, Unplug } from "lucide-react";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { CopyCommand } from "./CopyCommand.tsx";
import { SERVER_GONE_AFTER_MS, initialConnection, inDesktopApp, nextConnection, restartAdvice, serverGone } from "./server-gone.ts";

/**
 * True while the events stream has been down for about three seconds; `onBack` runs once when it returns, so the page can read again
 * what it shows (D-494).
 */
export function useServerGone(live: boolean, onBack: () => void): boolean {
  const [connection, setConnection] = useState(initialConnection);
  const [now, setNow] = useState(() => Date.now());
  const wasGone = useRef(false);
  useEffect(() => {
    setConnection((prev) => nextConnection(prev, live, Date.now()));
  }, [live]);
  useEffect(() => {
    if (connection.downSince === null) return;
    const timer = window.setTimeout(() => setNow(Date.now()), Math.max(0, connection.downSince + SERVER_GONE_AFTER_MS - Date.now()));
    return () => window.clearTimeout(timer);
  }, [connection.downSince]);
  const gone = serverGone(connection, Math.max(now, connection.downSince ?? 0));
  const back = useRef(onBack);
  back.current = onBack;
  useEffect(() => {
    if (gone) wasGone.current = true;
    else if (wasGone.current && connection.downSince === null) {
      wasGone.current = false;
      back.current();
    }
  }, [gone, connection.downSince]);
  return gone;
}

/**
 * Whether the banner is up and why, for the parts of the page that would otherwise say something older or louder under it (R1-16,
 * R1-19): a key card's failed check names the restart the banner names, and the top bar's undo note steps aside.
 */
export const ServerGoneContext = createContext({ gone: false, tokenRejected: false });

export function useServerGoneState(): { gone: boolean; tokenRejected: boolean } {
  return useContext(ServerGoneContext);
}

export const LINK_REFUSED = "keyloom restarted, so this page's link no longer works.";

/** What to do once keyloom is back on a new link: it is running, so the way on is its new link, not another start. */
export function newLinkAdvice(desktop: boolean): string {
  return desktop ? "Quit keyloom and open it again." : "Open keyloom again from the app, or open the new link its terminal printed.";
}

/** One slim line across the top of the page while keyloom is gone; it goes by itself when keyloom answers again. */
export function ServerGoneBanner({ tokenRejected }: { tokenRejected: boolean }) {
  const desktop = inDesktopApp();
  const advice = restartAdvice(desktop);
  return (
    <div className="server-gone" role="status">
      {tokenRejected ? <Unplug size={14} aria-hidden="true" /> : <LoaderCircle size={14} className="spin" aria-hidden="true" />}
      <span className="server-gone-text">
        <strong>{tokenRejected ? LINK_REFUSED : "keyloom stopped answering. Reconnecting…"}</strong>
        <span>
          {tokenRejected ? ` ${newLinkAdvice(desktop)}` : ` If you closed it: ${advice.app}`}
          {!tokenRejected && advice.terminal !== null ? ` ${advice.terminal}` : null}
        </span>
      </span>
      {!tokenRejected && advice.terminal !== null ? <CopyCommand command="keyloom serve" /> : null}
    </div>
  );
}

/** How to get keyloom's link again (R1-22): the desktop app's line only inside it, both lines in a browser. */
export function RestartAdvice({ lead }: { lead: string }) {
  const advice = restartAdvice(inDesktopApp());
  return (
    <>
      {lead} {advice.app}
      {advice.terminal === null ? null : (
        <>
          {" "}{advice.terminal}
          <span className="state-command"><CopyCommand command="keyloom serve" /></span>
        </>
      )}
    </>
  );
}
