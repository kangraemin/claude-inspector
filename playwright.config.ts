import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 30_000,
  retries: 0,
  fullyParallel: true, // 테스트마다 앱·사용자 폴더·서버를 따로 써서 함께 돌려도 된다
  workers: 3,
  reporter: 'list',
});
