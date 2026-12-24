const { defineConfig } = require('@playwright/test');
const port = process.env.PORT || 4173;
module.exports = defineConfig({
  testDir: __dirname, fullyParallel: true, timeout: 60000, retries: 0,
  reporter: [['line'], ['json', { outputFile: 'results.json' }]],
  use: { baseURL: process.env.BASE_URL || `http://localhost:${port}`, actionTimeout: 6000, trace: 'off', locale: 'en-PH', timezoneId: 'Asia/Manila' },
  webServer: process.env.BASE_URL ? undefined : { command: 'node server.js', url: `http://localhost:${port}`, reuseExistingServer: true },
});
