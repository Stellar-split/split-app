"use client";

import { useRef, useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import ThemeToggle from "@/components/ThemeToggle";
import SimulationModeToggle from "@/components/SimulationModeToggle";
import NotificationCenter from "@/components/NotificationCenter";
import HeaderShortcutsButton from "@/components/HeaderShortcutsButton";
import NetworkStatus from "@/components/NetworkStatus";
import NetworkSelector from "@/components/NetworkSelector";
import GlobalSearch from "@/components/GlobalSearch";
import Sidebar from "@/components/layout/Sidebar";
import Breadcrumb from "@/components/Breadcrumb";
import HelpTooltip from "@/components/HelpTooltip";
import { useWalletContext } from "@/contexts/WalletContext";

const NAV_LINKS = [
  { href: "/dashboard",            label: "Dashboard" },
  { href: "/dashboard/invoices",   label: "Invoices" },
  { href: "/analytics",            label: "Analytics" },
  { href: "/approvals",            label: "Approvals" },
  { href: "/transactions",         label: "Transactions" },
  { href: "/subscriptions",        label: "Subscriptions" },
  { href: "/groups",               label: "Groups" },
  { href: "/address-book",         label: "Contacts" },
  { href: "/recipients",           label: "Recipients" },
  { href: "/leaderboard",          label: "Leaderboard" },
  { href: "/reputation",           label: "Reputation" },
];

export default function Navbar() {
  const { address } = useWalletContext();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(() => {
    if (typeof window === "undefined") return false;
    return window.innerWidth < 1024;
  });
  const pathname = usePathname();
  const toggleRef = useRef<HTMLButtonElement>(null);

  // Close the sidebar whenever the route changes
  useEffect(() => {
    const handleResize = () => {
      const mobile = window.innerWidth < 1024;
      setIsMobile(mobile);
      if (!mobile) setSidebarOpen(false);
    };
    handleResize();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  // Close the mobile menu whenever the route changes so navigation feels smooth.
  useEffect(() => {
    setSidebarOpen(false);
  }, [pathname]);

  const isActive = (href: string) =>
    href === "/"
      ? pathname === href
      : pathname === href || pathname.startsWith(href + "/");

  useEffect(() => {
    if (!sidebarOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSidebarOpen(false);
    };
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Element;
      if (
        !toggleRef.current?.contains(target) &&
        !target.closest('[data-testid="sidebar"]')
      ) {
        setSidebarOpen(false);
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("click", handleClickOutside);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("click", handleClickOutside);
    };
  }, [sidebarOpen]);

  return (
    <>
      <header className="sticky top-0 z-40 w-full border-b border-white/[0.06] bg-surface-900/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 sm:px-6 h-14">

          {/* Logo */}
          <Link
            href="/"
            className="mr-4 flex items-center gap-2 shrink-0 group"
            aria-label="StellarSplit home"
          >
            <span
              className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-brand shadow-glow-sm text-white text-sm select-none"
              aria-hidden="true"
            >
              ✦
            </span>
            <span className="font-bold text-base tracking-tight text-white group-hover:text-brand-300 transition-colors">
              StellarSplit
            </span>
          </Link>

          {/* Desktop nav links — visible on sm and wider */}
          <nav className="hidden sm:flex items-center gap-1 flex-1" aria-label="Main navigation">
            {NAV_LINKS.map(({ href, label }) => (
              <Link
                key={href}
                href={href}
                className={[
                  "px-3 py-1.5 rounded-md text-small font-medium transition-colors",
                  isActive(href)
                    ? "bg-brand-600/20 text-brand-300"
                    : "text-slate-400 hover:text-white hover:bg-white/[0.06]",
                ].join(" ")}
              >
                {label}
              </Link>
            ))}
          </nav>

          {/* Right-side actions */}
          <div className="ml-auto flex items-center gap-1">
            {/* Network selector stays visible at every breakpoint */}
            <NetworkSelector />
            <div className="hidden sm:flex items-center gap-2">
              <NetworkStatus />
              <SimulationModeToggle />
              <NotificationCenter />
              <HeaderShortcutsButton />
              <HelpTooltip
                helpKey="getting_started"
                label="Help and user guide"
              />
            </div>
            <ThemeToggle />
            <GlobalSearch invoices={[]} publicKey={address || null} />

            {/* New Invoice CTA — hidden below lg */}
            <Link
              href="/invoice/new"
              className="hidden lg:inline-flex items-center gap-1.5 ml-2 h-8 px-3.5 rounded-md bg-brand-600 hover:bg-brand-500 active:bg-brand-700 text-white text-small font-semibold transition-colors shadow-glow-sm"
            >
              <span aria-hidden="true">+</span> New Invoice
            </Link>

            {/* Hamburger button — visible below lg (1024px), 44px touch target */}
            {isMobile && (
              <button
                ref={hamburgerRef}
                type="button"
                className="ml-1 flex items-center justify-center h-11 w-11 min-h-[44px] min-w-[44px] rounded-md text-slate-400 hover:text-white hover:bg-white/[0.06] active:bg-white/[0.1] transition-colors lg:hidden"
                aria-label={sidebarOpen ? "Close menu" : "Open menu"}
                aria-expanded={sidebarOpen}
                aria-controls="mobile-sidebar"
                onClick={() => setSidebarOpen((prev) => !prev)}
              >
                <svg width="20" height="20" viewBox="0 0 18 18" fill="none" aria-hidden="true">
                  {sidebarOpen ? (
                    <path d="M4 4l10 10M14 4L4 14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                  ) : (
                    <path d="M2 5h14M2 9h14M2 13h14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                  )}
                </svg>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Contextual breadcrumb trail — hidden on the home route */}
      {pathname !== "/" && (
        <div className="border-b border-white/[0.06] bg-surface-900/80">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 py-2">
            <Breadcrumb />
          </div>
        </div>
      )}

      {/* Slide-in sidebar for below lg */}
      <MobileSidebar
        isOpen={sidebarOpen && isMobile}
        onClose={() => setSidebarOpen(false)}
        triggerRef={toggleRef}
        links={NAV_LINKS}
      />

      {/* Bottom navigation bar for mobile viewports */}
      {isMobile && (
        <MobileBottomNav
          links={NAV_LINKS}
          pathname={pathname}
          onOpenMenu={() => setSidebarOpen(true)}
          menuOpen={sidebarOpen}
        />
      )}
    </>
  );
}
