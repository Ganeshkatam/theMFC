import type { NextConfig } from "next";

const buildId =
  process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 8) ||
  process.env.RENDER_GIT_COMMIT?.slice(0, 8) ||
  `local-${Date.now().toString(36)}`;

const apiMediaPatterns: NonNullable<NextConfig["images"]>["remotePatterns"] = [
  {
    protocol: "https",
    hostname: "api.mfc.grkone.in",
    pathname: "/media/**",
  },
];

for (const raw of [process.env.MFC_API_URL, process.env.NEXT_PUBLIC_API_BASE]) {
  if (!raw) continue;
  try {
    const parsed = new URL(raw.trim());
    const protocol = parsed.protocol === "http:" ? "http" : "https";
    const exists = apiMediaPatterns.some(
      (p) =>
        p.protocol === protocol &&
        p.hostname === parsed.hostname &&
        (p.port || "") === (parsed.port || "")
    );
    if (!exists) {
      apiMediaPatterns.push({
        protocol,
        hostname: parsed.hostname,
        ...(parsed.port ? { port: parsed.port } : {}),
        pathname: "/media/**",
      });
    }
  } catch {
    // ignore invalid optional env URL
  }
}

const nextConfig: NextConfig = {
  env: {
    NEXT_PUBLIC_BUILD_ID: buildId,
  },
  images: {
    remotePatterns: apiMediaPatterns,
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains; preload",
          },
          {
            key: "X-Content-Type-Options",
            value: "nosniff",
          },
        ],
      },
      {
        source: "/version",
        headers: [
          {
            key: "Cache-Control",
            value: "no-store, no-cache, must-revalidate",
          },
        ],
      },
    ];
  },
  turbopack: {
    root: process.cwd(),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
