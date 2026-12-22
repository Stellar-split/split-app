'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

export interface SidebarMenuItem {
  label: string;
  href: string;
}

export const SIDEBAR_MENU_ITEMS: SidebarMenuItem[] = [
  { label: 'Dashboard', href: '/dashboard' },
  { label: 'Invoices', href: '/invoices' },
  { label: 'Analytics', href: '/analytics' },
  { label: 'Approvals', href: '/approvals' },
  { label: 'Transactions', href: '/transactions' },
  { label: 'Subscriptions', href: '/subscriptions' },
  { label: 'Groups', href: '/groups' },
  { label: 'Contacts', href: '/contacts' },
  { label: 'Recipients', href: '/recipients' },
  { label: 'Leaderboard', href: '/leaderboard' },
  { label: 'Reputation', href: '/reputation' },
];

export interface SidebarProps {
  items?: SidebarMenuItem[];
  className?: string;
}

const SIDEBAR_ID = 'sidebar-navigation';

export default function Sidebar({ items = SIDEBAR_MENU_ITEMS, className = '' }: SidebarProps) {
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(false);
  const toggleButtonRef = useRef<HTMLButtonElement | null>(null);
  const sidebarRef = useRef<HTMLElement | null>(null);

  const close = useCallback(() => {
    setIsOpen(false);
  }, []);

  const toggle = useCallback(() => {
    setIsOpen((prev) => !prev);
  }, []);

  // Close the drawer on Escape and return focus to the toggle button.
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setIsOpen(false);
        toggleButtonRef.current?.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  // Move focus into the sidebar when the mobile drawer opens.
  useEffect(() => {
    if (!isOpen) return;
    const firstLink = sidebarRef.current?.querySelector<HTMLAnchorElement>('a[href]');
    firstLink?.focus();
  }, [isOpen]);

  // Close the drawer whenever the route changes.
  useEffect(() => {
    setIsOpen(false);
  }, [pathname]);

  const isActive = (href: string) => {
    if (!pathname) return false;
    if (pathname === href) return true;
    return pathname.startsWith(`${href}/`);
  };

  return (
    <>
      <button
        ref={toggleButtonRef}
        type="button"
        className="sidebar-toggle"
        aria-label={isOpen ? 'Close navigation menu' : 'Open navigation menu'}
        aria-expanded={isOpen}
        aria-controls={SIDEBAR_ID}
        onClick={toggle}
      >
        <span aria-hidden="true">{isOpen ? '✕' : '☰'}</span>
      </button>

      <div
        className={`sidebar-overlay ${isOpen ? 'sidebar-overlay--visible' : ''}`}
        aria-hidden="true"
        onClick={close}
      />

      <nav
        id={SIDEBAR_ID}
        ref={sidebarRef}
        aria-label="Main navigation"
        className={`sidebar ${isOpen ? 'sidebar--open' : ''} ${className}`.trim()}
        data-open={isOpen ? 'true' : 'false'}
      >
        <ul className="sidebar-list">
          {items.map((item) => {
            const active = isActive(item.href);
            return (
              <li key={item.href} className="sidebar-item">
                <Link
                  href={item.href}
                  className={`sidebar-link ${active ? 'sidebar-link--active' : ''}`.trim()}
                  aria-current={active ? 'page' : undefined}
                  onClick={close}
                >
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <style jsx>{`
        .sidebar-toggle {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 2.5rem;
          height: 2.5rem;
          border: 1px solid #d1d5db;
          border-radius: 0.375rem;
          background: #ffffff;
          cursor: pointer;
        }

        .sidebar-overlay {
          position: fixed;
          inset: 0;
          background: rgba(0, 0, 0, 0.4);
          opacity: 0;
          pointer-events: none;
          transition: opacity 0.25s ease;
          z-index: 40;
        }

        .sidebar-overlay--visible {
          opacity: 1;
          pointer-events: auto;
        }

        .sidebar {
          position: fixed;
          top: 0;
          left: 0;
          bottom: 0;
          width: 16rem;
          background: #ffffff;
          border-right: 1px solid #e5e7eb;
          padding: 1rem;
          transform: translateX(-100%);
          transition: transform 0.25s ease;
          z-index: 50;
          overflow-y: auto;
        }

        .sidebar--open {
          transform: translateX(0);
        }

        .sidebar-list {
          list-style: none;
          margin: 0;
          padding: 0;
          display: flex;
          flex-direction: column;
          gap: 0.25rem;
        }

        .sidebar-link {
          display: block;
          padding: 0.5rem 0.75rem;
          border-radius: 0.375rem;
          color: #374151;
          text-decoration: none;
          transition: background-color 0.2s ease, color 0.2s ease;
        }

        .sidebar-link:hover {
          background: #f3f4f6;
        }

        .sidebar-link--active {
          background: #e0e7ff;
          color: #1d4ed8;
          font-weight: 600;
        }

        @media (min-width: 768px) {
          .sidebar-toggle {
            display: none;
          }

          .sidebar-overlay {
            display: none;
          }

          .sidebar {
            position: sticky;
            transform: translateX(0);
            height: 100vh;
          }
        }
      `}</style>
    </>
  );
}