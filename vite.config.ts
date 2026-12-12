import { execFileSync } from "node:child_process";
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { apiProxy } from "./config/apiProxy.ts";

function tailscaleIp() {
  try {
    return execFileSync("tailscale", ["ip", "-4"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim().split("\n")[0] || undefined;
  } catch {
    return undefined;
  }
}

export default defineConfig(({ mode }) => {
  const proxy = apiProxy(loadEnv(mode, process.cwd(), "").OSINT_API_KEY);
  const allowedHosts = [".ts.net"];
  const host = tailscaleIp() ?? "localhost";
  return {
    plugins: [react(), tailwindcss()],
    server: { host, port: 6180, strictPort: true, proxy, allowedHosts },
    preview: { host, port: 6181, strictPort: true, proxy, allowedHosts },
  };
});
