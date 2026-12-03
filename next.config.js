const nextConfig = {
  output: 'standalone',
  experimental: {
    // Remove if not using Server Components
    serverComponentsExternalPackages: ['mongodb', 'sharp', 'archiver'],
  },
  webpack(config, { dev }) {
    if (dev) {
      // Reduce CPU/memory from file watching
      config.watchOptions = {
        poll: 2000, // check every 2 seconds
        aggregateTimeout: 300, // wait before rebuilding
        ignored: ['**/node_modules'],
      };
    }
    return config;
  },
  onDemandEntries: {
    maxInactiveAge: 10000,
    pagesBufferLength: 2,
  },
  async redirects() {
    return [
      {
        // Canonicalize this legacy landing before locale middleware or page rendering.
        source: '/wedding-photo-sharing',
        destination: '/en/wedding-photo-sharing',
        permanent: true,
      },
    ];
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
          // Content-Security-Policy is set dynamically in middleware.js with a
          // per-request nonce (script-src no longer needs 'unsafe-inline') —
          // it cannot be static here, since the nonce must differ per request.
        ],
      },
    ];
  },
};

const { withSentryConfig } = require('@sentry/nextjs/config');

module.exports = withSentryConfig(nextConfig, {
  silent: true,
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  // Source-map upload (needs SENTRY_AUTH_TOKEN) is opt-in: without an auth
  // token this plugin step is a no-op, so the build is never blocked on
  // Sentry account setup — see docs/production-deploy-checklist.md.
  authToken: process.env.SENTRY_AUTH_TOKEN,
  widenClientFileUpload: false,
  disableLogger: true,
  automaticVercelMonitors: false,
});
