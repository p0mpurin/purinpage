"use client";

import { useEffect, useState } from "react";

type InstallPromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

export type InstallState =
  | { kind: "none" }
  | { kind: "prompt"; install: () => Promise<void> }
  | { kind: "ios" };

/**
 * Whether this browser can install the site as an app, and how.
 * Android / desktop Chrome hand over an install prompt; iPhone Safari has none, so it gets instructions.
 */
export function useInstall(): InstallState {
  const [state, setState] = useState<InstallState>({ kind: "none" });

  useEffect(() => {
    const standalone =
      matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (standalone) return;

    const ua = navigator.userAgent;
    const isIos = /iphone|ipad|ipod/i.test(ua) || (ua.includes("Mac") && navigator.maxTouchPoints > 1);
    let iosTimer: number | undefined;
    if (isIos) iosTimer = window.setTimeout(() => setState({ kind: "ios" }), 0);

    const onPrompt = (e: Event) => {
      e.preventDefault();
      const event = e as InstallPromptEvent;
      setState({
        kind: "prompt",
        install: async () => {
          await event.prompt();
          await event.userChoice;
          setState({ kind: "none" });
        },
      });
    };
    const onInstalled = () => setState({ kind: "none" });
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.clearTimeout(iosTimer);
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  return state;
}
