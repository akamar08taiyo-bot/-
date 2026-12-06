const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.goto('file://' + process.argv[2]);
  await page.evaluate(() => document.fonts.ready);
  await page.pdf({ path: process.argv[3], format: 'A4', printBackground: true, preferCSSPageSize: true });
  await browser.close();
})();
