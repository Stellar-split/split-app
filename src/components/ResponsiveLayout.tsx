"use client";

import { useState, type ReactNode } from "react";
import { useBreakpoint, useSwipe } from "@/hooks/useResponsive";
import Sidebar from "@/components/Sidebar";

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
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const swipe = useSwipe({
    onSwipe: (dir) => {
      if (isDesktop) return;
      if (dir === "right") setDrawerOpen(true);
      if (dir === "left") setDrawerOpen(false);
    },
  });

  if (isDesktop) {
    return (
      <div className="flex min-h-screen" data-layout="desktop">
        <Sidebar
          items={nav}
          label="Main"
          collapsed={sidebarCollapsed}
          onToggle={() => setSidebarCollapsed((c) => !c)}
        />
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
          onClick={() => setDrawerOpen(true)}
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
        onClick={() => setDrawerOpen(false)}
      >
        <div
          className={`h-full w-72 max-w-[85vw] bg-white dark:bg-gray-900 transition-transform duration-200 ease-out ${
            drawerOpen ? "translate-x-0" : "-translate-x-full"
          }`}
          onClick={(e) => e.stopPropagation()}
        >
          <Sidebar
            id="mobile-drawer"
            items={nav}
            label="Menu"
            onNavigate={() => setDrawerOpen(false)}
            header={
              <button
                type="button"
                aria-label="Close menu"
                className="mb-2 min-h-[44px] min-w-[44px] rounded-lg"
                onClick={() => setDrawerOpen(false)}
              >
                ✕
              </button>
            }
          />
        </div>
      </div>
      <main className="flex-1 px-4 py-4 pb-20">{children}</main>
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 pb-[env(safe-area-inset-bottom)]"
      >
        <ul className="flex justify-around">
          {nav.slice(0, 4).map((item) => (
            <li key={item.href}>
              <a
                href={item.href}
                className="flex min-h-[44px] min-w-[44px] flex-col items-center justify-center px-2 text-xs active:bg-gray-100 dark:active:bg-gray-800"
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
