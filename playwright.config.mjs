import { defineConfig } from '@playwright/test';

// Tests run against the BUILT site (npm run build first; the webServer does it). PROGRAM_API_URL
// points at a fake host that every test intercepts, so nothing leaves the machine.
export const API = 'https://program-api.test/functions/v1/program-reserve';
export const GUIDES_API = 'https://guides-api.test/functions/v1/guide-subscribe';
// PW_PORT lets a second checkout run its tests at the same time (default 4173).
const PORT = Number(process.env.PW_PORT || 4173);

export default defineConfig({
  testDir: 'tests',
  workers: 2,
  timeout: 30000,
  reporter: [['list']],
  use: { baseURL: `http://localhost:${PORT}`, locale: 'de-DE', timezoneId: 'Europe/Berlin' },
  webServer: {
    command: `PROGRAM_API_URL=${API} GUIDES_API_URL=${GUIDES_API} npm run build && PORT=${PORT} node tests/serve.mjs`,
    url: `http://localhost:${PORT}/bauch-reset/`,
    reuseExistingServer: false,
    timeout: 60000,
  },
});
