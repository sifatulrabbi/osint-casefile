import type { ProxyOptions } from "vite";

export const API_ORIGIN = "https://osint.campusbuddies.xyz";

export function apiProxy(apiKey: string | undefined): Record<string, ProxyOptions> {
  if (!apiKey?.trim()) {
    throw new Error("OSINT_API_KEY is missing. Put it in .env as OSINT_API_KEY=...");
  }
  return {
    "/api": {
      target: API_ORIGIN,
      changeOrigin: true,
      rewrite: (path) => path.replace(/^\/api/, ""),
      headers: { "X-API-KEY": apiKey.trim() },
    },
  };
}
