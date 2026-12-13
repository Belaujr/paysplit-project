import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Development only: lets you open the app through a tunnel (ngrok, Cloudflare) without Next.js blocking its hot-reload resources.
  // The wildcards cover the changing tunnel addresses. This has no effect in production.
  allowedDevOrigins: ["*.ngrok-free.dev", "*.ngrok-free.app", "*.ngrok.app", "*.trycloudflare.com"],
};
export default nextConfig;
