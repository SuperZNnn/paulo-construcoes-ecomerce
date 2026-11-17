import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  reactCompiler: true,
  reactStrictMode: false,
  // SEGURANÇA: headers básicos. Antes não havia nenhum.
  // - frame-ancestors / X-Frame-Options: impede embutir a loja em <iframe>
  //   de outro site (clickjacking no checkout);
  // - nosniff, Referrer-Policy, Permissions-Policy e HSTS (força HTTPS).
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Content-Security-Policy', value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'" },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          // camera=(self): a busca por código lê o código de barras pela câmera
          // (só o próprio site pode usar; iframes de terceiros continuam bloqueados).
          { key: 'Permissions-Policy', value: 'camera=(self), microphone=(), geolocation=()' },
          { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
        ],
      },
    ];
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'pauloconstrucoes.s3.sa-east-1.amazonaws.com',
        pathname: '/**',
    },
      {
        protocol: 'https',
        hostname: 'api.qrserver.com',
        pathname: '/**',
    },
    ]
  }
};

export default nextConfig;
