import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";

export default defineConfig({
  root: new URL(".", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"),
  plugins: [vue()],
  server: {
    port: 5173,
    strictPort: true,
    proxy: { "/api": { target: "http://127.0.0.1:8787", ws: true } },
  },
  build: { outDir: "dist", emptyOutDir: true },
});
