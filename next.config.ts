import type { NextConfig } from "next";
import path from "path";

const nextConfig: NextConfig = {
  serverExternalPackages: ["sharp"],
  experimental: {
    serverActions: {
      bodySizeLimit: 16 * 1024 * 1024,
    },
  },
  turbopack: {
    root: path.join(__dirname),
  },
  // Keep serverless bundles small so Next can pack routes into ≤12 Hobby functions.
  // Prisma engines + CLI must not be traced into every lambda.
  outputFileTracingExcludes: {
    "*": [
      "src/generated/prisma/query_engine-windows.dll.node",
      "src/generated/prisma/libquery_engine-darwin*",
      "src/generated/prisma/*.tmp*",
      "node_modules/@prisma/engines/**",
      "node_modules/prisma/libquery_engine-*",
      "node_modules/prisma/query_engine-*",
      "node_modules/prisma/schema-engine-*",
      "node_modules/@prisma/client/runtime/query_engine_bg.mysql*",
      "node_modules/@prisma/client/runtime/query_engine_bg.sqlite*",
      // Keep lambdas lean — not needed at runtime
      "prisma/seed.ts",
      "prisma/backfill-*.ts",
      "**/*.test.ts",
      "README.md",
      "AGENTS.md",
      "CLAUDE.md",
      "build-out.txt",
      "taskeasy/**",
    ],
  },
  outputFileTracingIncludes: {
    "/**": [
      "./src/generated/prisma/libquery_engine-rhel-openssl-3.0.x.so.node",
      "./src/generated/prisma/schema.prisma",
    ],
  },
  async rewrites() {
    const taskeasyWeb =
      process.env.NODE_ENV === "development"
        ? process.env.TASKEASY_WEB_ORIGIN || "http://127.0.0.1:3003"
        : "";
    const taskeasyApi =
      process.env.NODE_ENV === "development"
        ? process.env.TASKEASY_API_ORIGIN || "http://127.0.0.1:4000"
        : "";
    const rules = [];
    if (taskeasyWeb) {
      rules.push(
        { source: "/taskeasy", destination: `${taskeasyWeb}/taskeasy` },
        {
          source: "/taskeasy/:path*",
          destination: `${taskeasyWeb}/taskeasy/:path*`,
        },
      );
    }
    if (taskeasyApi) {
      rules.push({
        source: "/taskeasy-api/:path*",
        destination: `${taskeasyApi}/:path*`,
      });
    }
    return rules;
  },
  async redirects() {
    return [
      { source: "/sso", destination: "/taskeasy/dashboard", permanent: false },
      { source: "/sso/:path*", destination: "/taskeasy/dashboard", permanent: false },
      { source: "/taskeasy/sso", destination: "/taskeasy/dashboard", permanent: false },
      { source: "/dashboard", destination: "/books", permanent: false },
      { source: "/orders/new", destination: "/orders", permanent: false },
      {
        source: "/reports/profit-analysis/monthly-wise",
        destination: "/reports/profit-analysis/month-wise",
        permanent: false,
      },
      {
        source: "/reports/purchase-sale/monthly-wise",
        destination: "/reports/purchase-sale/month-wise",
        permanent: false,
      },
    ];
  },
};

export default nextConfig;
