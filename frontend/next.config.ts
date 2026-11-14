import type { NextConfig } from "next";

// process.cwd(): next.config's compiled form is loaded as CJS or ESM depending on
// the environment, so neither __dirname nor import.meta.url is reliable here.
const projectRoot = process.cwd();

// Where the Next server reaches the API. Read at BUILD time (rewrites are baked
// into the standalone output), so the Dockerfile passes it as a build arg.
const apiUrl = process.env.API_INTERNAL_URL ?? "http://localhost:4100";

const nextConfig: NextConfig = {
  output: "standalone",
  outputFileTracingRoot: projectRoot,
  turbopack: { root: projectRoot },
  poweredByHeader: false,
  // The browser only ever talks to this origin; /api/* is proxied to the Nest API.
  // One domain, no CORS, and nothing external for contributors in Iran to reach.
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${apiUrl}/api/:path*` }];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
        ],
      },
    ];
  },
};

export default nextConfig;
