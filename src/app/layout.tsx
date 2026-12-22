import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import Script from "next/script";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { AccessibilityProvider } from "@/contexts/AccessibilityContext";
import { WalletProvider } from "@/contexts/WalletContext";
import Navbar from "@/components/Navbar";
import ErrorBoundary from "@/components/ErrorBoundary";
import { I18nProvider } from "@/components/I18nProvider";
import { SessionLockProvider } from "@/contexts/SessionLockContext";
import { ToastProvider } from "@/contexts/ToastContext";
import SkipNavLink from "@/components/SkipNavLink";
import QueryProvider from "@/contexts/QueryProvider";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import { UserPreferencesProvider } from "@/context/UserPreferencesContext";
import { FiatRateProvider } from "@/hooks/useFiatRate";
import { ShortcutRegistryProvider } from "@/context/ShortcutRegistry";
import OfflineBanner from "@/components/OfflineBanner";
import { getNonce } from "@/lib/csp";
import TransitionProvider from "@/components/layout/TransitionProvider";
import WebVitalsReporter from "@/components/WebVitalsReporter";
import Sidebar from "@/components/Sidebar";

// Heavy, non-critical client components are code-split into separate chunks
// and only fetched when they are actually rendered.
const OnboardingFlow = dynamic(() => import("@/components/OnboardingFlow"), { ssr: false });
const UpgradeBanner = dynamic(() => import("@/components/UpgradeBanner"), { ssr: false });
const SimulationBanner = dynamic(() => import("@/components/SimulationBanner"), { ssr: false });
const RecipientOnboarding = dynamic(() => import("@/components/RecipientOnboarding"), { ssr: false });
const CommandPalette = dynamic(() => import("@/components/CommandPalette"), { ssr: false });
const InstallBanner = dynamic(() => import("@/components/InstallBanner"), { ssr: false });
const WalletSecurityCenter = dynamic(
  () => import("@/components/security/WalletSecurityCenter"),
  { ssr: false }
);

const themeBootstrap = `
(function () {
  try {
    var stored = window.localStorage.getItem("split-theme");
    var prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    var isDark = stored === "dark" || (!stored && prefersDark) || (stored === "system" && prefersDark);
    var resolved = isDark ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", resolved);
    if (isDark) {
      document.documentElement.classList.add("dark");
    } else {
      document.documentElement.classList.remove("dark");
    }
  } catch (e) {}
})();
`;

const accessibilityBootstrap = `
(function () {
  try {
    var stored = window.localStorage.getItem("accessibility-settings");
    var settings = stored ? JSON.parse(stored) : {};
    var fontScale = [100, 115, 130].indexOf(settings.fontScale) >= 0 ? settings.fontScale : 100;
    var highContrast = settings.highContrast === "high" ? "high" : "normal";
    var root = document.documentElement;

    root.style.setProperty("--font-scale", String(fontScale / 100));
    root.setAttribute("data-contrast", highContrast);

    if (settings.reducedMotion === true) {
      root.setAttribute("data-reduced-motion", "true");
    } else {
      root.removeAttribute("data-reduced-motion");
    }
  } catch (error) {}
})();
`;

export const metadata: Metadata = {
  title: "StellarSplit &mdash; Split invoices on-chain",
  description:
    "Create on-chain invoices on Stellar where multiple payers each owe a share. USDC auto-routes to recipients when fully funded.",
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_APP_URL ??
      (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "https://stellarsplit-dapp.vercel.app")
  ),
  manifest: getCdnAssetUrl("/manifest.json"),
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "StellarSplit",
  },
  icons: {
    icon: getCdnAssetUrl("/icons/icon-192.png"),
    apple: getCdnAssetUrl("/icons/icon-192.png"),
  },
  openGraph: {
    title: "StellarSplit &mdash; Split invoices on-chain",
    description:
      "Create on-chain invoices on Stellar where multiple payers each owe a share. USDC auto-routes to recipients when fully funded.",
    url: "/",
    siteName: "StellarSplit",
    images: [getCdnAssetUrl("/icons/icon-192.png")],
    type: "website",
  },
  twitter: {
    card: "summary",
    title: "StellarSplit &mdash; Split invoices on-chain",
    description:
      "Create on-chain invoices on Stellar where multiple payers each owe a share. USEA auto-routes to recipients when fully funded.",
    images: [getCdnAssetUrl("/icons/icon-192.png")],
  },
};

export const viewport: Viewport = {
  themeColor: "#0B1628",
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  userScalable: true,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const nonce = getNonce();
  const isEmbed = headers().get("x-app-pathname")?.startsWith("/embed/") ?? false;

  return (
    // dir="ltr" is set here as scaffold; I18nProvider will update it client-side when RTL locales (ar/he) are added
    <html
      lang="en"
      dir="ltr"
      suppressHydrationWarning
      className={`${inter.variable} ${jetbrainsMono.variable}`}
    >
      <head>
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: themeBootstrap }} />
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: accessibilityBootstrap }} />
      </head>
      <body suppressHydrationWarning className="min-h-screen bg-white dark:bg-gray-950 text-gray-900 dark:text-white antialiased overflow-x-hidden">
        <SafeAreaProvider />
        <QueryProvider>
          <ThemeProvider>
            <AccessibilityProvider>
              <I18nProvider>
                <SessionLockProvider>
                  <ToastProvider>
                    <WalletProvider>
                      <UserPreferencesProvider>
                      {!isEmbed && <SkipNavLink />}
                    {!isEmbed && <Navbar />}
                    {!isEmbed && <Sidebar />}
                    {!isEmbed && <SimulationBanner />}
                    {!isEmbed && <UpgradeBanner />}
                    <div className={isEmbed ? "" : "flex min-h-screen"}>
                      <div className="flex-1 min-w-0">
                        <ErrorBoundary>
                          {isEmbed ? children : <main id="main-content" tabIndex={-1}>{children}</main>}
                        </ErrorBoundary>
                        {!isEmbed && (
                          <footer className="border-t border-gray-200 dark:border-gray-800 mt-16 py-6 px-4 sm:px-6">
                            <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4">
                              <p className="text-xs text-gray-500">
                                © {new Date().getFullYear()} StellarSplit
                              </p>
                              <LanguageSwitcher />
                            </div>
                          </footer>
                        )}
                      </div>
                    </div>
                    {!isEmbed && <CommandPalette />}
                    {!isEmbed && <OnboardingFlow />}
                    {!isEmbed && <RecipientOnboarding />}
                    {!isEmbed && <InstallBanner />}
                      </UserPreferencesProvider>
                    </WalletProvider>
                  </ToastProvider>
                </SessionLockProvider>
              </I18nProvider>
            </AccessibilityProvider>
          </ThemeProvider>
        </QueryProvider>
        <Script id="register-sw" strategy="afterInteractive" nonce={nonce}>
          {`if ("serviceWorker" in navigator) {
            window.addEventListener("load", function () {
              navigator.serviceWorker
                .register("/sw.js", { scope: "/" })
                .then(function (registration) {
                  registration.addEventListener("updatefound", function () {
                    var installing = registration.installing;
                    if (!installing) return;
                    installing.addEventListener("statechange", function () {
                      if (installing.state === "installed" && navigator.serviceWorker.controller) {
                        window.dispatchEvent(new CustomEvent("sw:update-available"));
                      }
                    });
                  });
                })
                .catch(function (error) {
                  console.warn("Service worker registration failed:", error);
                });
            });
          }`}
        </Script>
      </body>
    </html>
  );
}
