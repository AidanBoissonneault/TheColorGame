import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [
    cloudflareTest({
      wrangler: { configPath: "./wrangler.jsonc" },
      miniflare: {
        bindings: {
          BETTER_AUTH_URL: "https://game.test",
          BETTER_AUTH_SECRET: "worker-test-only-7f8e301159b820bef8e90f7",
          GOOGLE_CLIENT_ID: "test-google",
          GOOGLE_CLIENT_SECRET: "test",
          RESEND_API_KEY: "test",
          EMAIL_FROM: "test@example.com",
          SOS_OWNER_EMAIL: "owner@example.com",
          TEST_MIGRATIONS: await readD1Migrations("./migrations"),
        },
      },
    }),
  ],
  test: { include: ["tests/workers/**/*.test.ts"], fileParallelism: false },
});
