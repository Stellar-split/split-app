"use client";

import { useState, type ReactNode } from "react";
import { useBreakpoint, useSwipe, usePinch, useLongPress } from "@/hooks/useResponsive";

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
export default function ResponsiveLayout({ nav, title, children }: { nav: NavItem[]; title: string; children: ReactNode }) {
  const { isDesktop } = useBreakpoint();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [zoom, setZoom] = useState(1);
  const swipe = useSwipe({
    onSwipe: (dir) => {
      if (isDesktop) return;
      if (dir === "right") setDrawerOpen(true);
      if (dir === "left") setDrawerOpen(false);
    },
  });
  const pinch = usePinch({
    onPinch: (scale) => {
      if (isDesktop) return;
      setZoom((prev) => Math.min(2, Math.max(0.75, prev * scale)));
    },
  });
  const longPress = useLongPress({
    onLongPress: () => {
      if (isDesktop) return;
      setDrawerOpen(true);
    },
  });

  const links = (
    <ul className="flex flex-col gap-1">
      {nav.map((item) => (
        <li key={item.href}>
          <a href={item.href} className="flex min-h-[44px] items-center gap-2 rounded-lg px-3 hover:bg-gray-100 dark:hover:bg-gray-800">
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
    <div
      className="flex min-h-screen flex-col"
      data-layout="mobile"
      data-zoom={zoom}
      {...swipe}
      {...pinch}
      {...longPress}
    >
      <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-3">
        <button
          type="button"
          aria-label="Open menu"
          aria-expanded={drawerOpen}
          aria-controls="mobile-drawer"
          className="min-h-[44px] min-w-[44px] rounded-lg"
          onClick={() => setDrawerOpen(true)}
        >
          ☰
        </button>
        <span className="truncate font-semibold">{title}</span>
      </header>
      {drawerOpen && (
        <div className="fixed inset-0 z-40 bg-black/40" onClick={() => setDrawerOpen(false)}>
          <nav
            id="mobile-drawer"
            aria-label="Menu"
            className="h-full w-72 max-w-[85vw] bg-white dark:bg-gray-900 p-4"
            onClick={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
            onTouchMove={(e) => e.stopPropagation()}
            onTouchEnd={(e) => e.stopPropagation()}
          >
            <button type="button" aria-label="Close menu" className="mb-2 min-h-[44px] min-w-[44px]" onClick={() => setDrawerOpen(false)}>
              ✕
            </button>
            {links}
          </nav>
        </div>
      )}
      <main className="flex-1 px-4 py-4 pb-20" style={{ touchAction: "pan-y pinch-zoom" }}>
        {children}
      </main>
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 border-t border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 pb-[env(safe-area-inset-bottom)]">
        <ul className="flex justify-around">
          {nav.slice(0, 4).map((item) => (
            <li key={item.href}>
              <a href={item.href} className="flex min-h-[44px] min-w-[44px] flex-col items-center justify-center px-2 text-xs">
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
