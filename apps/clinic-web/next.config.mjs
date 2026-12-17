const developmentProxyTarget = process.env.DEV_STAGING_PROXY_URL;

const nextConfig = {
  ...(developmentProxyTarget
    ? {
        async rewrites() {
          return [{ source: "/staging-api/:path*", destination: `${developmentProxyTarget}/:path*` }];
        },
      }
    : { output: "export" }),
  trailingSlash: true,
  images: { unoptimized: true },
  outputFileTracingRoot: process.cwd(),
};

export default nextConfig;
