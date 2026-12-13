import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir:'./tests/browser',
  use:{
    baseURL:process.env.TEST_URL || 'http://localhost:5173',
    launchOptions:{executablePath:process.env.TEST_CHROME || undefined},
  },
  workers:1,
});
