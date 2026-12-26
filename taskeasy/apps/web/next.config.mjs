/** @type {import('next').NextConfig} */
const basePath =
  process.env.TASKEASY_BASE_PATH || (process.env.VERCEL ? "/taskeasy" : "");

const nextConfig = {
  ...(basePath ? { basePath } : {}),
  env: {
    NEXT_PUBLIC_TASKEASY_BASE_PATH:
      process.env.NEXT_PUBLIC_TASKEASY_BASE_PATH || basePath,
  },
  transpilePackages: ["@rajshree/shared"],
  // Local fallback when NEXT_PUBLIC_API_URL is missing (browser default is `/api`).
  async rewrites() {
    if (process.env.NODE_ENV !== "development") return [];
    return [
      {
        source: "/api/:path*",
        destination: "http://localhost:4000/:path*",
      },
    ];
  },
};

export default nextConfig;
