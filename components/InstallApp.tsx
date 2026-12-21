"use client";

import { useEffect, useState } from "react";

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

export const isStandalone = () =>
  window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

/** iPhone and iPad have no install prompt, so people add the app from the Share menu in Safari. */
const isIosSafari = () => {
  const ua = navigator.userAgent;
  const ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  return ios && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
};

/** "Install the app" in Settings. Shows only where installing is possible, and nothing once the app is installed. */
export default function InstallApp() {
  const [evt, setEvt] = useState<InstallEvent | null>(null);
  const [ios, setIos] = useState(false);
  const [installed, setInstalled] = useState(true);

  useEffect(() => {
    setInstalled(isStandalone());
    setIos(isIosSafari());
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setEvt(e as InstallEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setEvt(null);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (installed || (!evt && !ios)) return null;

  return (
    <section aria-labelledby="set-install">
      <h3 id="set-install" className="mb-2 text-[13px] font-semibold text-[color:var(--m-muted)]">
        Install the app
      </h3>
      <p className="mb-3 text-sm leading-relaxed text-[color:var(--m-muted)]">
        Open Mobic from your home screen like any app. Your notes, flashcards and saved chats still open without a connection.
      </p>
      {evt ? (
        <button
          type="button"
          onClick={async () => {
            await evt.prompt();
            await evt.userChoice.catch(() => null);
            setEvt(null);
          }}
          className="cursor-pointer rounded-xl border-2 border-[color:var(--m-field)] px-4 py-2 text-sm font-semibold text-[color:var(--m-text)] transition hover:border-primary-light"
        >
          Install Mobic
        </button>
      ) : (
        <p className="rounded-xl border border-[color:var(--m-border)] bg-[color:var(--m-box)] px-3 py-2.5 text-sm leading-relaxed text-[color:var(--m-text)]">
          In Safari, tap the Share button, then <strong>Add to Home Screen</strong>.
        </p>
      )}
    </section>
  );
}

/** A quiet strip under the header while the device is offline. The tutor and marking need a connection; everything saved does not. */
export function OfflineNotice() {
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    const sync = () => setOffline(!navigator.onLine);
    sync();
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, []);
  return (
    <div role="status" className="print:hidden">
      {offline && (
        <p className="border-b border-[color:var(--m-divider)] bg-[color:var(--m-box)] px-4 py-2 text-center text-[13px] text-[color:var(--m-text)] md:px-8">
          You're offline. Notes, flashcards and saved chats still work. The tutor and marking need a connection.
        </p>
      )}
    </div>
  );
}
