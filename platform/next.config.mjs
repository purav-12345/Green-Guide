const api = process.env.GREEN_GUIDE_API_URL || "http://127.0.0.1:5100";
const bundled = process.env.GREEN_GUIDE_STATIC_EXPORT === "1";
if (process.env.VERCEL === "1" && !process.env.GREEN_GUIDE_API_URL)
  throw new Error(
    "Set GREEN_GUIDE_API_URL to the public backend origin before deploying.",
  );

export default bundled
  ? {
      output: "export",
      trailingSlash: true,
      poweredByHeader: false,
    }
  : {
      poweredByHeader: false,
      async rewrites() {
        return ["/api/:path*", "/weekly", "/tools", "/assets/:path*"].map(
          (source) => ({
            source,
            destination: api.replace(/\/$/, "") + source,
          }),
        );
      },
    };
