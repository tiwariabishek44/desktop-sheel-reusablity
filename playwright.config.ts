import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './tests/browser', fullyParallel: false, workers: 1,
  use: {
    browserName:'chromium', baseURL:'http://127.0.0.1:4173',
    viewport:{width:1440,height:900},timezoneId:'Asia/Kathmandu',
    launchOptions:{executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox','--disable-dev-shm-usage','--no-proxy-server']},
    trace:'retain-on-failure', screenshot:'only-on-failure',
  },
  webServer:[{command:'npm run preview',url:'http://127.0.0.1:4173',reuseExistingServer:false},{command:'npm run preview:studio',url:'http://127.0.0.1:4174',reuseExistingServer:false},{command:'npm run preview:integration',url:'http://127.0.0.1:4175',reuseExistingServer:false},{command:'npm run serve:static',url:'http://127.0.0.1:4176/',reuseExistingServer:false}],
});
