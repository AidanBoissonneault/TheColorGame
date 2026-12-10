import { defineConfig } from "@playwright/test";
import baseConfig from "./playwright.config";

const baseURL = process.env.GAME_BASE_URL;
if (!baseURL)
  throw new Error(
    "Set GAME_BASE_URL to the deployed game URL before running remote smoke tests.",
  );

const remoteConfig = defineConfig(baseConfig, {
  webServer: [],
  use: { ...baseConfig.use, baseURL },
  grep: /two separate devices play live|a shared viewer screen/,
});

remoteConfig.webServer = undefined;

export default remoteConfig;
