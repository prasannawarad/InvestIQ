import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Netlify sets NETLIFY=true while building. The rate limiter reads this to know whose IP header to trust.
  env: { ON_NETLIFY: process.env.NETLIFY ?? "" },
};

export default nextConfig;
