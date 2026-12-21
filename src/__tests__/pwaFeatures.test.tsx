import React from "react";
import { existsSync, readFileSync } from "fs";
import { join } from "path";
import { render, screen, act, renderHook } from "@testing-library/react";
import OfflineIndicator from "../components/OfflineIndicator";
import { registerServiceWorker, useInstallPrompt, validateManifest } from "../lib/pwa";

const PUBLIC = join(__dirname, "..", "..", "public");
const assetExists = (src: string) => existsSync(join(PUBLIC, src));

/** A fake ServiceWorkerRegistration whose install lifecycle the test drives. */
function fakeRegistration() {
  const listeners: Record<string, () => void> = {};
  const worker = {
    state: "installing",
    listeners: {} as Record<string, () => void>,
    addEventListener(type: string, fn: () => void) {
      this.listeners[type] = fn;
    },
  };
  const registration = {
    installing: worker,
    addEventListener: (type: string, fn: () => void) => (listeners[type] = fn),
  };
  return {
    registration,
    install() {
      listeners.updatefound();
      worker.state = "installed";
      worker.listeners.statechange();
    },
  };
}

function mockServiceWorker(register: jest.Mock, controller: unknown = null) {
  Object.defineProperty(navigator, "serviceWorker", { configurable: true, value: { register, controller } });
}

describe("Progressive web app", () => {
  afterEach(() => {
    delete (navigator as { serviceWorker?: unknown }).serviceWorker;
  });

  it("registers the service worker and reports the first install as offline-ready", async () => {
    const fake = fakeRegistration();
    const register = jest.fn().mockResolvedValue(fake.registration);
    mockServiceWorker(register, null);
    const onReady = jest.fn();
    const onUpdate = jest.fn();

    const registration = await registerServiceWorker({ onReady, onUpdate });

    expect(register).toHaveBeenCalledWith("/sw.js", { scope: "/" });
    expect(registration).toBe(fake.registration);
    fake.install();
    expect(onReady).toHaveBeenCalledWith(fake.registration);
    expect(onUpdate).not.toHaveBeenCalled();
  });

  it("reports an update when a new worker installs under an existing controller", async () => {
    const fake = fakeRegistration();
    mockServiceWorker(jest.fn().mockResolvedValue(fake.registration), { state: "activated" });
    const onUpdate = jest.fn();

    await registerServiceWorker({ onUpdate });
    fake.install();
    expect(onUpdate).toHaveBeenCalledWith(fake.registration);
  });

  it("resolves null where service workers are unsupported or registration fails", async () => {
    expect(await registerServiceWorker()).toBeNull();

    const failure = new Error("SecurityError: insecure origin");
    mockServiceWorker(jest.fn().mockRejectedValue(failure));
    const onError = jest.fn();
    expect(await registerServiceWorker({ onError })).toBeNull();
    expect(onError).toHaveBeenCalledWith(failure);
  });

  it("ships a complete manifest whose icons exist", () => {
    const manifest = JSON.parse(readFileSync(join(PUBLIC, "manifest.json"), "utf8"));
    expect(validateManifest(manifest, assetExists)).toEqual([]);
    expect(manifest.display).toBe("standalone");
    // The offline fallback the service worker serves is shipped too.
    expect(assetExists("/offline.html")).toBe(true);
  });

  it("reports what makes a manifest incomplete", () => {
    const problems = validateManifest(
      { name: "App", display: "browser", icons: [{ src: "/missing.png", sizes: "192x192" }] },
      assetExists,
    );
    expect(problems).toEqual([
      'missing "short_name"',
      'missing "start_url"',
      'missing "theme_color"',
      'missing "background_color"',
      '"display" must be one of standalone, fullscreen, minimal-ui',
      "missing a 512x512 icon",
      "asset not found: /missing.png",
    ]);
  });

  it("shows an offline banner while the device is offline", () => {
    render(<OfflineIndicator />);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();

    act(() => {
      window.dispatchEvent(new Event("offline"));
    });
    expect(screen.getByRole("status")).toHaveTextContent("You are offline");

    act(() => {
      window.dispatchEvent(new Event("online"));
    });
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("captures the install prompt, installs on request, and hides once installed", async () => {
    window.matchMedia = jest.fn(() => ({ matches: false })) as unknown as typeof window.matchMedia;
    const { result } = renderHook(() => useInstallPrompt());
    expect(result.current.canInstall).toBe(false);
    expect(await result.current.promptInstall()).toBe("unavailable");

    const prompt = jest.fn().mockResolvedValue(undefined);
    const event = Object.assign(new Event("beforeinstallprompt", { cancelable: true }), {
      prompt,
      userChoice: Promise.resolve({ outcome: "accepted" as const }),
    });
    act(() => {
      window.dispatchEvent(event);
    });
    expect(event.defaultPrevented).toBe(true); // the browser's own mini-infobar is suppressed
    expect(result.current.canInstall).toBe(true);

    let outcome: string | undefined;
    await act(async () => {
      outcome = await result.current.promptInstall();
    });
    expect(prompt).toHaveBeenCalledTimes(1);
    expect(outcome).toBe("accepted");

    act(() => {
      window.dispatchEvent(new Event("appinstalled"));
    });
    expect(result.current).toMatchObject({ installed: true, canInstall: false });
  });
});
