import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  output: "standalone",
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  experimental: {
    serverActions: {
      bodySizeLimit: "11mb", // Taille max d'un envoi de formulaire (1 Mo par défaut) : 10 Mo d'image + marge
    },
  },
};

export default nextConfig;
