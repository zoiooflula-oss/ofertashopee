import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  images: {
    unoptimized: true,
  },
  serverExternalPackages: ["node:sqlite"],
  // Em `next dev`, as gravacoes do SQLite em dados/ (e backups) disparavam
  // recompilacao a cada poucos segundos. O banco nao e codigo: fica de fora do watcher.
  webpack: (config, { dev }) => {
    if (dev) {
      config.watchOptions = {
        ...config.watchOptions,
        ignored: [
          "**/node_modules/**",
          "**/.git/**",
          "**/.next/**",
          "**/dados/**",
          "**/dados-backup*/**",
          "**/servicos/whatsapp/.sessao*/**",
        ],
      };
    }
    return config;
  },
};

export default nextConfig;
