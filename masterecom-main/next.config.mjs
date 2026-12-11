// The shop talks to bloom-backend through this site (/api/store/... and /uploads/...), so the browser
// never needs the backend's address and no CORS setup is required. Set BLOOM_API_URL in production.
const API = process.env.BLOOM_API_URL || "http://localhost:4000";
export default {
  images: { remotePatterns: [{ protocol: "https", hostname: "images.unsplash.com" }] },
  async rewrites() {
    return [
      { source: "/api/store/:path*", destination: `${API}/api/store/:path*` },
      { source: "/uploads/:path*", destination: `${API}/uploads/:path*` },
    ];
  },
};
