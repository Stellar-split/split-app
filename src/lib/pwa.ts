"use client";

import { useCallback, useEffect, useState } from "react";

export interface RegisterOptions {
  /** Service worker script. Defaults to "/sw.js", which next-pwa generates. */
  url?: string;
  scope?: string;
  /** A new worker finished installing while an old one still controls the page. */
  onUpdate?: (registration: ServiceWorkerRegistration) => void;
  /** First install: the app is now available offline. */
  onReady?: (registration: ServiceWorkerRegistration) => void;
  onError?: (error: unknown) => void;
}

/**
 * Registers the service worker. Resolves `null` where service workers are not
 * supported or registration fails, so callers never need a try/catch.
 */
export async function registerServiceWorker(options: RegisterOptions = {}): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return null;
  const { url = "/sw.js", scope = "/", onUpdate, onReady, onError } = options;
  try {
    const registration = await navigator.serviceWorker.register(url, { scope });
    registration.addEventListener("updatefound", () => {
      const worker = registration.installing;
      worker?.addEventListener("statechange", () => {
        if (worker.state !== "installed") return;
        // With a controller, this is an update waiting to activate; without
        // one, it is the first install.
        if (navigator.serviceWorker.controller) onUpdate?.(registration);
        else onReady?.(registration);
      });
    });
    return registration;
  } catch (error) {
    onError?.(error);
    return null;
  }
}

export interface ManifestIcon {
  src: string;
  sizes?: string;
  type?: string;
  purpose?: string;
}

export interface WebAppManifest {
  name?: string;
  short_name?: string;
  start_url?: string;
  display?: string;
  theme_color?: string;
  background_color?: string;
  icons?: ManifestIcon[];
  screenshots?: ManifestIcon[];
  shortcuts?: { name?: string; url?: string; icons?: ManifestIcon[] }[];
  [key: string]: unknown;
}

const INSTALLABLE_DISPLAYS = ["standalone", "fullscreen", "minimal-ui"];

/**
 * Problems that would stop the app installing or make it install badly.
 * `assetExists` checks a manifest path such as "/icons/icon-192.png".
 */
export function validateManifest(manifest: WebAppManifest, assetExists: (src: string) => boolean): string[] {
  const problems: string[] = [];
  for (const key of ["name", "short_name", "start_url", "theme_color", "background_color"] as const) {
    if (!manifest[key]) problems.push(`missing "${key}"`);
  }
  if (!manifest.display || !INSTALLABLE_DISPLAYS.includes(manifest.display)) {
    problems.push(`"display" must be one of ${INSTALLABLE_DISPLAYS.join(", ")}`);
  }
  const sizes = new Set((manifest.icons ?? []).flatMap((i) => (i.sizes ?? "").split(/\s+/)));
  for (const size of ["192x192", "512x512"]) {
    if (!sizes.has(size)) problems.push(`missing a ${size} icon`);
  }
  const assets = [
    ...(manifest.icons ?? []),
    ...(manifest.screenshots ?? []),
    ...(manifest.shortcuts ?? []).flatMap((s) => s.icons ?? []),
  ];
  for (const asset of assets) {
    if (!assetExists(asset.src)) problems.push(`asset not found: ${asset.src}`);
  }
  return problems;
}

/** Tracks `navigator.onLine` through the online/offline events. */
export function useOnlineStatus(): boolean {
  const [online, setOnline] = useState(() => (typeof navigator === "undefined" ? true : navigator.onLine));
  useEffect(() => {
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener("online", up);
    window.addEventListener("offline", down);
    return () => {
      window.removeEventListener("online", up);
      window.removeEventListener("offline", down);
    };
  }, []);
  return online;
}

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

/**
 * Captures the browser's install prompt so the app can offer installation
 * from its own button, and reports whether the app is already installed.
 */
export function useInstallPrompt() {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(
    () => typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(display-mode: standalone)").matches,
  );

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setDeferred(null);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const promptInstall = useCallback(async (): Promise<"accepted" | "dismissed" | "unavailable"> => {
    if (!deferred) return "unavailable";
    await deferred.prompt();
    const { outcome } = await deferred.userChoice;
    // A prompt can only be shown once.
    setDeferred(null);
    return outcome;
  }, [deferred]);

  return { canInstall: deferred !== null && !installed, installed, promptInstall };
}
