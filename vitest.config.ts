import vue from "@vitejs/plugin-vue";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [vue()],
  test: {
    include: [
      "packages/**/*.test.ts",
      "apps/web/**/*.test.ts",
      "apps/server/**/*.test.ts",
    ],
    exclude: ["node_modules", "**/dist/**"],
  },
});
