/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  serverExternalPackages: ["@prisma/client", "bcryptjs"],
  experimental: {
    workerThreads: false,
    cpus: 1,
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "**",
      },
    ],
  },
  output: process.env.BUILD_STANDALONE === "true" ? "standalone" : undefined,
  async redirects() {
    return [
      {
        source: "/jobs/category/ai-ml",
        destination: "/jobs/category/ai-ml-jobs",
        permanent: true,
      },
      {
        source: "/jobs/category/data-science",
        destination: "/jobs/category/data-science-jobs",
        permanent: true,
      },
      {
        source: "/jobs/category/frontend",
        destination: "/jobs/category/frontend-developer-jobs",
        permanent: true,
      },
      {
        source: "/jobs/category/backend",
        destination: "/jobs/category/backend-developer-jobs",
        permanent: true,
      },
      {
        source: "/jobs/category/full-stack",
        destination: "/jobs/category/full-stack-developer-jobs",
        permanent: true,
      },
      {
        source: "/jobs/category/graduate-trainee",
        destination: "/jobs/category/graduate-trainee-jobs",
        permanent: true,
      },
      {
        source: "/:path*",
        has: [
          {
            type: "host",
            value: "www.veyrai.world",
          },
        ],
        destination: "https://veyrai.world/:path*",
        permanent: true,
      },
    ];
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          {
            key: "X-Content-Type-Options",
            value: "nosniff",
          },
          {
            key: "X-Frame-Options",
            value: "SAMEORIGIN",
          },
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
          {
            key: "X-DNS-Prefetch-Control",
            value: "on",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
