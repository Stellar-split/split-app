"use client";

import { useState, type ReactNode } from "react";
import { useBreakpoint, useSwipe, usePinch, useLongPress } from "@/hooks/useResponsive";

export interface NavItem {
  href: string;
  label: string;
  icon?: ReactNode;
}

export type BreakpointKey = "xs" | "sm" | "md" | "lg" | "xl";

export type ResponsiveValue<T> = T | Partial<Record<BreakpointKey, T>>;

const BREAKPOINT_ORDER: BreakpointKey[] = ["xs", "sm", "md", "lg", "xl"];

function resolveResponsive<T>(value: ResponsiveValue<T> | undefined, current: BreakpointKey, fallback: T): T {
  if (value === undefined) return fallback;
  if (typeof value !== "object" || value === null) return value as T;
  const map = value as Partial<Record<BreakpointKey, T>>;
  const currentIndex = BREAKPOINT_ORDER.indexOf(current);
  for (let i = currentIndex; i >= 0; i--) {
    const candidate = map[BREAKPOINT_ORDER[i]];
    if (candidate !== undefined) return candidate;
  }
  for (let i = currentIndex + 1; i < BREAKPOINT_ORDER.length; i++) {
    const candidate = map[BREAKPOINT_ORDER[i]];
    if (candidate !== undefined) return candidate;
  }
  return fallback;
}

function toCssSize(value: number | string | undefined): string | undefined {
  if (value === undefined) return undefined;
  return typeof value === "number" ? `${value}px` : value;
}

export interface ResponsiveGridProps {
  columns?: ResponsiveValue<number>;
  gap?: ResponsiveValue<number | string>;
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
}

/**
 * ResponsiveGrid — CSS grid whose column count and gap adapt to the active
 * breakpoint. `columns` may be a number or a per-breakpoint map such as
 * `{ xs: 1, md: 2, lg: 3 }`; the nearest defined breakpoint at or below the
 * current one wins.
 */
export function ResponsiveGrid({ columns = 1, gap = 4, children, className, style }: ResponsiveGridProps) {
  const { breakpoint } = useBreakpoint();
  const activeColumns = Math.max(1, resolveResponsive(columns, breakpoint, 1));
  const activeGap = toCssSize(resolveResponsive(gap, breakpoint, 4));

  return (
    <div
      data-grid-columns={activeColumns}
      data-breakpoint={breakpoint}
      className={className}
      style={{
        display: "grid",
        gridTemplateColumns: `repeat(${activeColumns}, minmax(0, 1fr))`,
        gap: activeGap,
        ...style,
      }}
    >
      {children}
    </div>
  );
}

export interface ResponsiveFlexProps {
  direction?: ResponsiveValue<"row" | "column" | "row-reverse" | "column-reverse">;
  wrap?: ResponsiveValue<"nowrap" | "wrap" | "wrap-reverse">;
  gap?: ResponsiveValue<number | string>;
  align?: ResponsiveValue<CSSProperties["alignItems"]>;
  justify?: ResponsiveValue<CSSProperties["justifyContent"]>;
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
}

/**
 * ResponsiveFlex — flexbox container whose direction, wrapping, gap and
 * alignment can each be specified per breakpoint.
 */
export function ResponsiveFlex({
  direction = "row",
  wrap = "nowrap",
  gap = 4,
  align = "stretch",
  justify = "flex-start",
  children,
  className,
  style,
}: ResponsiveFlexProps) {
  const { breakpoint } = useBreakpoint();
  const activeDirection = resolveResponsive(direction, breakpoint, "row");
  const activeWrap = resolveResponsive(wrap, breakpoint, "nowrap");
  const activeGap = toCssSize(resolveResponsive(gap, breakpoint, 4));
  const activeAlign = resolveResponsive(align, breakpoint, "stretch");
  const activeJustify = resolveResponsive(justify, breakpoint, "flex-start");

  return (
    <div
      data-flex-direction={activeDirection}
      data-breakpoint={breakpoint}
      className={className}
      style={{
        display: "flex",
        flexDirection: activeDirection,
        flexWrap: activeWrap,
        gap: activeGap,
        alignItems: activeAlign,
        justifyContent: activeJustify,
        ...style,
      }}
    >
      {children}
    </div>
  );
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
  const safeArea = useSafeArea();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [zoom, setZoom] = useState(1);
  const swipe = useSwipe({
    onSwipe: (dir) => {
      if (isDesktop) return;
      if (dir === "right") openDrawer();
      if (dir === "left") closeDrawer();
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
