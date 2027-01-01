import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import { routing } from "./src/i18n/routing";
import { TRUSTED_EMBED_DOMAINS } from "./src/lib/embed-config";

const frameSrc = [
  "'self'",
  ...TRUSTED_EMBED_DOMAINS.map((d) => `https://${d}`),
].join(" ");

// Next posts some actions to the path of a route with its brackets unfilled, /[locale]/….
const knownStarts = [...routing.locales, "api", "\\[locale\\]"].join("|");

const nextConfig: NextConfig = {
  output: "standalone",
  agentRules: false,
  // The development server prints the address of a request and the arguments of a server action,
  // and both can hold the token of an invite link.
  logging: { incomingRequests: { ignore: [/\/join\//] }, serverFunctions: false },
  experimental: {
    testProxy: !!process.env.PLAYWRIGHT,
    agentUpgrade: false,
  },
  // Next applies these after its files and fixed routes but before routes such as [locale], which
  // match any first part, and fail with a bare 500 on an address that cannot be decoded.
  async rewrites() {
    return [
      {
        source: `/((?!(?:${knownStarts})(?:/|$)).*)`,
        destination: `/${routing.defaultLocale}/not-found`,
      },
      {
        source: "/api/(.*%(?![2-7][0-9a-f]).*)",
        destination: "/api/not-found",
      },
    ];
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          {
            key: "Content-Security-Policy",
            value: `frame-src ${frameSrc}`,
          },
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
        ],
      },
      {
        source: "/:locale/join/:token",
        headers: [{ key: "Referrer-Policy", value: "strict-origin" }],
      },
    ];
  },
};

const withNextIntl = createNextIntlPlugin({
  experimental: {
    createMessagesDeclaration: "./messages/en.json",
  },
});
export default withNextIntl(nextConfig);
