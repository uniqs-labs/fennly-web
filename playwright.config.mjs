import { defineConfig } from '@playwright/test';

// Tests run against the BUILT site (npm run build first; the webServer does it). PROGRAM_API_URL
// points at a fake host that every test intercepts, so nothing leaves the machine.
export const API = 'https://program-api.test/functions/v1/program-reserve';

export default defineConfig({
  testDir: 'tests',
  workers: 2,
  timeout: 30000,
  reporter: [['list']],
  use: { baseURL: 'http://localhost:4173', locale: 'de-DE', timezoneId: 'Europe/Berlin' },
  webServer: {
    command: `PROGRAM_API_URL=${API} npm run build && node tests/serve.mjs`,
    url: 'http://localhost:4173/bauch-reset/',
    reuseExistingServer: false,
    timeout: 60000,
  },
});
