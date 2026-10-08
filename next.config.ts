import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  reactCompiler: true,
  reactStrictMode: false,
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'pauloconstrucoes.s3.sa-east-1.amazonaws.com',
        pathname: '/**',
    },
    ]
  }
};

export default nextConfig;
