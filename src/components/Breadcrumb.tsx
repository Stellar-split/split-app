import Link from "next/link";
import { usePathname } from "next/navigation";

export interface BreadcrumbItem {
  label: string;
  href?: string;
  icon?: React.ReactNode;
}

interface Props {
  items?: BreadcrumbItem[];
  /** Custom separator rendered between items. Defaults to "/". */
  separator?: React.ReactNode;
  /** Override generated labels keyed by href, e.g. { "/docs": "Documentation" }. */
  labels?: Record<string, string>;
  /** Extra class names applied to the nav element. */
  className?: string;
  /** Hide the leading Home item. */
  hideHome?: boolean;
}

const HOME_ITEM: BreadcrumbItem = { label: "Home", href: "/" };

/**
 * Convert a URL segment into a human-readable label.
 * e.g. "getting-started" -> "Getting Started"
 */
export function formatSegmentLabel(segment: string): string {
  return segment
    .split("-")
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

/**
 * Build a breadcrumb trail from a pathname.
 * Pages can pass `labels` to override the generated label for a given href.
 */
export function buildBreadcrumbTrail(
  pathname: string,
  labels: Record<string, string> = {}
): BreadcrumbItem[] {
  const segments = pathname.split("/").filter(Boolean);
  if (segments.length === 0) return [];

  const trail: BreadcrumbItem[] = [HOME_ITEM];
  let href = "";

  segments.forEach((segment, index) => {
    href += `/${segment}`;
    const isLast = index === segments.length - 1;
    trail.push({
      label: labels[href] ?? formatSegmentLabel(segment),
      href: isLast ? undefined : href,
    });
  });

  return trail;
}

export default function Breadcrumb({
  items,
  separator = "/",
  labels,
  className = "",
  hideHome = false,
}: Props) {
  const pathname = usePathname() || "/";
  const isHome = pathname === "/";

  if (isHome && !(items && items.length > 0)) return null;

  const trail =
    items && items.length > 0
      ? items
      : buildBreadcrumbTrail(pathname, labels);

  // Avoid duplicate Home entries (e.g. when items already start with Home)
  const deduped = trail.filter(
    (item, i) => !(i > 0 && item.href === "/" && trail[0]?.href === "/")
  );

  const normalized = hideHome
    ? deduped.filter((item) => item.href !== "/")
    : deduped;

  if (normalized.length === 0) return null;

  return (
    <nav
      className={`flex items-center gap-1 text-sm text-white px-4 sm:px-6 py-2 border-b border-gray-800 overflow-x-auto ${className}`.trim()}
      aria-label="Breadcrumb"
    >
      <ol className="flex items-center gap-1">
        {normalized.map((item, i) => {
          const isLast = i === normalized.length - 1;
          const content = (
            <>
              {item.icon && (
                <span aria-hidden="true" className="mr-1 inline-flex items-center">
                  {item.icon}
                </span>
              )}
              {item.label}
            </>
          );
          return (
            <li key={`${item.label}-${i}`} className="flex items-center gap-1">
              {i > 0 && (
                <span aria-hidden="true" className="text-gray-500">
                  {separator}
                </span>
              )}
              {isLast || !item.href ? (
                <span
                  className="text-white font-medium inline-flex items-center"
                  aria-current={isLast ? "page" : undefined}
                >
                  {content}
                </span>
              ) : (
                <Link
                  href={item.href}
                  className="hover:text-gray-200 transition-colors inline-flex items-center"
                >
                  {content}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
