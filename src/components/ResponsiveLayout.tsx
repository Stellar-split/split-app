"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useBreakpoint, useSwipe } from "@/hooks/useResponsive";

export interface NavItem {
  href: string;
  label: string;
  icon?: ReactNode;
}

/**
 * ResponsiveLayout — app shell that adapts to the screen. Desktop gets a
 * persistent sidebar. Mobile and tablet get a bottom navigation bar with
 * 44 px touch targets and a menu drawer, opened from the menu button or by
 * swiping right from anywhere on the page, and closed by swiping left.
 */
const STORAGE_KEY = "responsive-layout:mobile-nav";

interface PersistedNavState {
  activeHref: string | null;
  drawerOpen: boolean;
}

function readPersistedState(): PersistedNavState {
  if (typeof window === "undefined") return { activeHref: null, drawerOpen: false };
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return { activeHref: null, drawerOpen: false };
    const parsed = JSON.parse(raw) as Partial<PersistedNavState>;
    return {
      activeHref: typeof parsed.activeHref === "string" ? parsed.activeHref : null,
      drawerOpen: parsed.drawerOpen === true,
    };
  } catch {
    return { activeHref: null, drawerOpen: false };
  }
}

function writePersistedState(state: PersistedNavState) {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage may be unavailable (private mode, quota); state still works in memory.
  }
}

export default function ResponsiveLayout({ nav, title, children }: { nav: NavItem[]; title: string; children: ReactNode }) {
  const { isDesktop } = useBreakpoint();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activeHref, setActiveHref] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);

  // Restore persisted navigation state after mount so SSR and first client
  // render match, then keep storage in sync on every change.
  useEffect(() => {
    const persisted = readPersistedState();
    if (persisted.activeHref && nav.some((item) => item.href === persisted.activeHref)) {
      setActiveHref(persisted.activeHref);
    }
    if (persisted.drawerOpen) setDrawerOpen(true);
    setHydrated(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    writePersistedState({ activeHref, drawerOpen });
  }, [hydrated, activeHref, drawerOpen]);

  const openDrawer = useCallback(() => setDrawerOpen(true), []);
  const closeDrawer = useCallback(() => setDrawerOpen(false), []);
  const selectTab = useCallback((href: string) => {
    setActiveHref(href);
    setDrawerOpen(false);
  }, []);

  const swipe = useSwipe({
    onSwipe: (dir) => {
      if (isDesktop) return;
      if (dir === "right") openDrawer();
      if (dir === "left") closeDrawer();
    },
  });

  // Close the drawer on Escape for keyboard users.
  useEffect(() => {
    if (!drawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeDrawer();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [drawerOpen, closeDrawer]);

  const isActive = (href: string) => activeHref === href;

  const links = (
    <ul className="flex flex-col gap-1">
      {nav.map((item) => (
        <li key={item.href}>
          <a
            href={item.href}
            aria-current={isActive(item.href) ? "page" : undefined}
            onClick={() => selectTab(item.href)}
            className={`flex min-h-[44px] items-center gap-2 rounded-lg px-3 hover:bg-gray-100 dark:hover:bg-gray-800 ${
              isActive(item.href) ? "bg-gray-100 font-semibold dark:bg-gray-800" : ""
            }`}
          >
            {item.icon}
            {item.label}
          </a>
        </li>
      ))}
    </ul>
  );

  if (isDesktop) {
    return (
      <div className="flex min-h-screen" data-layout="desktop">
        <nav aria-label="Main" className="w-60 shrink-0 border-r border-gray-200 dark:border-gray-700 p-4">
          {links}
        </nav>
        <main className="flex-1 p-6">{children}</main>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col" data-layout="mobile" {...swipe}>
      <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-3">
        <button
          type="button"
          aria-label="Open menu"
          aria-expanded={drawerOpen}
          aria-controls="mobile-drawer"
          className="min-h-[44px] min-w-[44px] rounded-lg"
          onClick={openDrawer}
        >
          ☰
        </button>
        <span className="truncate font-semibold">{title}</span>
      </header>
      <div
        className={`fixed inset-0 z-40 bg-black/40 transition-opacity duration-200 ${
          drawerOpen ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
        aria-hidden={!drawerOpen}
        onClick={closeDrawer}
      >
        <nav
          id="mobile-drawer"
          aria-label="Menu"
          aria-hidden={!drawerOpen}
          className={`h-full w-72 max-w-[85vw] bg-white dark:bg-gray-900 p-4 shadow-xl transition-transform duration-200 ease-out ${
            drawerOpen ? "translate-x-0" : "-translate-x-full"
          }`}
          onClick={(e) => e.stopPropagation()}
        >
          <button type="button" aria-label="Close menu" className="mb-2 min-h-[44px] min-w-[44px]" onClick={closeDrawer}>
            ✕
          </button>
          {links}
        </nav>
      </div>
      <main className="flex-1 px-4 py-4 pb-20">{children}</main>
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 pb-[env(safe-area-inset-bottom)]"
      >
        <ul role="tablist" className="flex justify-around">
          {nav.slice(0, 4).map((item) => (
            <li key={item.href} role="presentation">
              <a
                href={item.href}
                role="tab"
                aria-selected={isActive(item.href)}
                aria-current={isActive(item.href) ? "page" : undefined}
                onClick={() => selectTab(item.href)}
                className={`flex min-h-[44px] min-w-[44px] flex-col items-center justify-center px-2 text-xs ${
                  isActive(item.href) ? "font-semibold text-blue-600 dark:text-blue-400" : ""
                }`}
              >
                {item.icon}
                {item.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
