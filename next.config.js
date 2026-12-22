// Bundle analysis: run `ANALYZE=true npm run build` to open the analyzer
// dashboard and emit detailed size reports for the client/server bundles.
const withBundleAnalyzer = require('@next/bundle-analyzer')({
  enabled: process.env.ANALYZE === 'true',
  openAnalyzer: process.env.ANALYZE === 'true',
  analyzerMode: process.env.ANALYZE === 'true' ? 'server' : 'disabled',
});
const { withSentryConfig } = require('@sentry/nextjs');
const withPWA = require('@ducanh2912/next-pwa').default({
  dest: 'public',
  // Pages that are not cached show public/offline.html instead of the browser's error.
  fallbacks: { document: '/offline.html' },
  disable: process.env.NODE_ENV === 'development',
});

/** @type {import('next').NextConfig} */
// CDN host for static assets (/_next/static/*, /public/*). When unset,
// Next.js serves assets from the app's own origin — i.e. it "falls back to
// origin" automatically, so leaving CDN_ASSET_PREFIX unconfigured is a safe
// default for local dev / CI, not a broken state.
const cdnAssetPrefix = process.env.CDN_ASSET_PREFIX || undefined;

const nextConfig = {
  // Gzip/Brotli-compress all server responses (HTML, JSON API payloads, etc.)
  // to cut payload size for slower / mobile connections.
  compress: true,
  // Minify JavaScript with SWC (faster and smaller output than Terser).
  swcMinify: true,
  // Serve build output (JS/CSS chunks) from a CDN when configured. Next.js
  // fingerprints these files with content hashes, so swapping the prefix on
  // deploy is automatic cache-busting / versioning — no manual query strings.
  assetPrefix: cdnAssetPrefix,
  // Inline critical font CSS and preload fonts used by next/font, avoiding
  // render-blocking font requests and layout shift on first paint.
  optimizeFonts: true,
  experimental: {
    // Preload fonts declared via next/font so they start downloading as soon
    // as the document head is parsed.
    optimizePackageImports: ['next/font'],
    serverComponentsExternalPackages: ['@stellar/stellar-sdk', '@vercel/blob'],
    // Tree-shake large barrel-file packages so only the icons/components
    // actually imported end up in the client bundle.
    optimizePackageImports: [
      'lucide-react',
      'react-icons',
      '@heroicons/react',
      'date-fns',
      'lodash',
      'recharts',
      'framer-motion',
    ],
  },
  // Rewrite barrel imports to direct per-module paths at compile time.
  modularizeImports: {
    'lodash': {
      transform: 'lodash/{{member}}',
    },
    'date-fns': {
      transform: 'date-fns/{{member}}',
    },
  },
  // Emit production source maps so Sentry can upload them; they are hidden
  // from the client bundle via `hideSourceMaps` below.
  productionBrowserSourceMaps: true,
  images: {
    // Serve modern formats where the browser supports them; falls back
    // automatically for browsers that don't. AVIF is tried first for the
    // best compression, then WebP, then the original format.
    formats: ['image/avif', 'image/webp'],
    // Responsive breakpoints used to generate srcset candidates for
    // next/image so devices only download an appropriately sized image.
    deviceSizes: [320, 420, 640, 768, 1024, 1280, 1536, 1920, 2048, 3840],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
    // Keep optimized images cached for 60 days on the CDN.
    minimumCacheTTL: 60 * 60 * 24 * 60,
    // Recipient avatars fall back to Gravatar; served unoptimized so no image
    // requests are proxied through the Next.js optimizer.
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'www.gravatar.com',
        pathname: '/avatar/**',
      },
    ],
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          // X-XSS-Protection enables the browser's built-in XSS filter (IE/Chrome legacy).
          // Modern browsers rely on CSP instead, but this header provides defence-in-depth
          // for older clients. Mode=block prevents partial rendering of detected attacks.
          { key: 'X-XSS-Protection', value: '1; mode=block' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=63072000; includeSubDomains; preload',
          },
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=(), payment=(self)',
          },
        ],
      },
      {
        source: '/sw.js',
        headers: [
          { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
          { key: 'Service-Worker-Allowed', value: '/' },
        ],
      },
      {
        source: '/embed/:id',
        headers: [
          { key: 'X-Frame-Options', value: 'ALLOWALL' },
        ],
      },
      {
        // Next.js fingerprints build assets with content hashes, so they're
        // safe to cache aggressively and immutably on the client/CDN.
        source: "/_next/static/:path*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
        ],
      },
      {
        // Fingerprinted static files under /public (images, fonts, icons).
        source: "/:path*.(svg|jpg|jpeg|png|webp|avif|gif|ico|woff|woff2|ttf|otf)",
        headers: [
          { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
        ],
      },
      {
        // JSON API responses: allow short-lived shared caching + revalidation
        // instead of forcing every client to refetch from origin.
        source: "/api/:path*",
        headers: [
          { key: "Cache-Control", value: "private, max-age=0, must-revalidate" },
        ],
      },
      {
        // CDN cache invalidation endpoint: never cache the purge trigger so
        // each request reaches the origin and can evict stale edge entries.
        source: "/api/cdn/invalidate",
        headers: [
          { key: "Cache-Control", value: "no-store, no-cache, must-revalidate" },
          { key: "CDN-Cache-Control", value: "no-store" },
        ],
      },
      {
        // Font files are content-addressed by next/font; cache them for a year
        // and allow cross-origin use from the CDN asset prefix.
        source: "/_next/static/media/:path*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
          { key: "Access-Control-Allow-Origin", value: "*" },
        ],
      },
    ];
  },
  webpack: (config, { isServer }) => {
    if (!isServer) {
      config.resolve.fallback = {
        ...config.resolve.fallback,
        fs: false,
        net: false,
        tls: false,
      };
    }
    config.externals = [
      ...(Array.isArray(config.externals) ? config.externals : []),
      'sodium-native',
      ...(isServer
        ? [
            { '@stellar/stellar-sdk': 'commonjs2 @stellar/stellar-sdk' },
            { '@vercel/blob': 'commonjs2 @vercel/blob' },
          ]
        : []),
    ];
    config.resolve.alias = {
      ...config.resolve.alias,
      '@apm-js-collab/tracing-hooks': false,
    };

    // Split vendor code into long-lived, cacheable chunks and keep route
    // chunks small so a change to app code doesn't invalidate vendor caches.
    if (!isServer) {
      config.optimization = {
        ...config.optimization,
        splitChunks: {
          chunks: 'all',
          minSize: 20_000,
          maxAsyncRequests: 30,
          maxInitialRequests: 30,
          cacheGroups: {
            default: false,
            vendors: false,
            framework: {
              name: 'framework',
              test: /[\\/]node_modules[\\/](react|react-dom|scheduler|next)[\\/]/,
              priority: 40,
              enforce: true,
            },
            stellar: {
              name: 'stellar',
              test: /[\\/]node_modules[\\/]@stellar[\\/]/,
              priority: 30,
              enforce: true,
            },
            ui: {
              name: 'ui',
              test: /[\\/]node_modules[\\/](lucide-react|react-icons|@heroicons|framer-motion)[\\/]/,
              priority: 25,
              enforce: true,
            },
            vendors: {
              name: 'vendors',
              test: /[\\/]node_modules[\\/]/,
              priority: 10,
              reuseExistingChunk: true,
            },
            common: {
              name: 'common',
              minChunks: 2,
              priority: 5,
              reuseExistingChunk: true,
            },
          },
        },
      };
    }

    return config;
  },
};

const sentryWebpackPluginOptions = {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  authToken: process.env.SENTRY_AUTH_TOKEN,
  silent: true,
  // Hide source maps from the client bundle; they are uploaded to Sentry instead.
  hideSourceMaps: true,
  // Upload source maps for all client files, not just the ones referenced in the bundle.
  widenClientFileUpload: true,
  // Route Sentry requests through a same-origin tunnel to avoid ad-blockers.
  tunnelRoute: '/monitoring',
  // Only run the Sentry webpack plugins when a DSN is configured.
  disableServerWebpackPlugin: !process.env.NEXT_PUBLIC_SENTRY_DSN,
  disableClientWebpackPlugin: !process.env.NEXT_PUBLIC_SENTRY_DSN,
};

module.exports = withSentryConfig(
  withBundleAnalyzer(withPWA(nextConfig)),
  sentryWebpackPluginOptions
);
