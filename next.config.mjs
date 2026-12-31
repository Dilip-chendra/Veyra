/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  compress: true,
  serverExternalPackages: ["@prisma/client", ".prisma/client", "bcryptjs"],
  webpack: (config, { isServer }) => {
    if (process.env.DISABLE_WEBPACK_CACHE === "1" || process.env.DISABLE_WEBPACK_CACHE === "true") {
      config.cache = false;
    }
    config.resolve = config.resolve || {};
    config.resolve.alias = {
      ...config.resolve.alias,
      "@napi-rs/canvas": false,
      canvas: false,
      ...(isServer
        ? {
            jspdf: false,
            three: false,
            "pdfjs-dist": false,
            "tesseract.js": false,
            "@tensorflow/tfjs": false,
            "@tensorflow-models/coco-ssd": false,
            "@mediapipe/tasks-vision": false,
          }
        : {}),
    };
    return config;
  },
  experimental: {
    workerThreads: false,
    cpus: 1,
    optimizePackageImports: ["lucide-react"],
  },
  outputFileTracingExcludes: {
    "*": [
      "node_modules/@swc/core-win32-x64-msvc",
      "node_modules/@esbuild",
      "node_modules/webpack",
      "node_modules/typescript",
      "node_modules/puppeteer-core/**",
      "node_modules/pdfjs-dist/**",
      "node_modules/tesseract.js/**",
      "node_modules/@tensorflow/**",
      "node_modules/@tensorflow-models/**",
      "node_modules/@mediapipe/**",
      "node_modules/razorpay/**",
      ...(process.env.BUILD_STANDALONE === "true"
        ? []
        : [
            "node_modules/ws/**",
            "node_modules/@prisma/engines/**",
            "node_modules/.prisma/client/*.node",
          ]),
      "tests/**",
      "docs/**",
      "assets/**",
      "scripts/**",
      "public/avatars/videos/**",
      "public/videos/**",
      "public/vendor/pdfjs/**",
      "node_modules/pdfjs-dist/legacy/**",
      "node_modules/@napi-rs/**",
    ],
  },
  images: {
    unoptimized: true,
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
        source: "/gemini_generated_video_26e73ed5.mp4",
        destination: "/videos/veyra_preview.mp4",
        permanent: true,
      },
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
        source: "/jobs/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0",
          },
          {
            key: "CDN-Cache-Control",
            value: "no-store",
          },
          {
            key: "Vercel-CDN-Cache-Control",
            value: "no-store",
          },
          {
            key: "Surrogate-Control",
            value: "no-store",
          },
        ],
      },
      {
        source: "/api/jobs/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0",
          },
          {
            key: "CDN-Cache-Control",
            value: "no-store",
          },
          {
            key: "Vercel-CDN-Cache-Control",
            value: "no-store",
          },
          {
            key: "Surrogate-Control",
            value: "no-store",
          },
        ],
      },
      {
        source: "/ecosystem/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=86400, stale-while-revalidate=604800",
          },
        ],
      },
      {
        source: "/avatars/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=86400, stale-while-revalidate=604800",
          },
        ],
      },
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
          {
            key: "Permissions-Policy",
            value: "camera=(self), microphone=(self), fullscreen=(self), geolocation=()",
          },
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains; preload",
          },
        ],
      },
      {
        source: "/demo/:path*",
        headers: [
          {
            key: "Referrer-Policy",
            value: "no-referrer",
          },
          {
            key: "X-Robots-Tag",
            value: "noindex, nofollow",
          },
          {
            key: "Cache-Control",
            value: "no-store",
          },
        ],
      },
      {
        source: "/p/:path*",
        headers: [
          {
            key: "Referrer-Policy",
            value: "no-referrer",
          },
          {
            key: "X-Robots-Tag",
            value: "noindex, nofollow",
          },
        ],
      },
    ];
  },
};

if (process.env.NODE_ENV === "development") {
  import("@opennextjs/cloudflare")
    .then((mod) => mod.initOpenNextCloudflareForDev())
    .catch(() => {});
}

export default nextConfig;
