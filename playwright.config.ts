import { defineConfig } from '@playwright/test';

const PORT = 4387;
export const HARNESS_PORT = PORT + 1;
const HARNESS = '--config tests/harness/astro.config.mjs';

export default defineConfig({
  testDir: 'tests/e2e',
  use: { baseURL: `http://localhost:${PORT}`, browserName: 'chromium', trace: 'off' },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1280, height: 900 } } },
    { name: 'phone', use: { viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true } },
  ],
  // The built site, so Astro's dev toolbar never takes part. --ignore-lock keeps the
  // server in the foreground, where Playwright can stop it, even when an agent runs it.
  webServer: [
    {
      command: `npm run build && npm run preview -- --port ${PORT} --ignore-lock`,
      url: `http://localhost:${PORT}`,
      timeout: 120_000,
      env: { ASTRO_TELEMETRY_DISABLED: '1' },
    },
    // Shared table parts that no finished game uses yet: see tests/harness.
    {
      command: `npx astro build ${HARNESS} && npx astro preview ${HARNESS} --port ${HARNESS_PORT} --ignore-lock`,
      url: `http://localhost:${HARNESS_PORT}`,
      timeout: 120_000,
      env: { ASTRO_TELEMETRY_DISABLED: '1' },
    },
  ],
});
