const api = process.env.GREEN_GUIDE_API_URL || "http://127.0.0.1:5100";
export default {
  poweredByHeader: false,
  async rewrites() {
    return ["/api/:path*", "/weekly", "/tools", "/assets/:path*"].map(
      (source) => ({ source, destination: api + source }),
    );
  },
};
