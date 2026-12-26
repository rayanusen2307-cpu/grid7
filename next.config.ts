import type { NextConfig } from "next";

const cache = [{ key: "Cache-Control", value: "public, max-age=604800, stale-while-revalidate=2592000" }];
/** Подпапка сайта: задана только при сборке для GitHub Pages, где нужны готовые статические файлы */
const base = process.env.NEXT_PUBLIC_BASE;

const nextConfig: NextConfig = base
  ? { output: "export", basePath: base, images: { unoptimized: true } }
  : {
      images: { formats: ["image/webp"], qualities: [75, 82] },
      headers: async () => [{ source: "/models/:f*", headers: cache }, { source: "/shadows/:f*", headers: cache }],
    };

export default nextConfig;
