import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { apiProxy } from "./config/apiProxy.ts";

export default defineConfig(({ mode }) => {
  const proxy = apiProxy(loadEnv(mode, process.cwd(), "").OSINT_API_KEY);
  const allowedHosts = [".ts.net"];
  return {
    plugins: [react(), tailwindcss()],
    server: { proxy, allowedHosts },
    preview: { proxy, allowedHosts },
  };
});
