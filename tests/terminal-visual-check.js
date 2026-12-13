const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
(async () => {
  const browser = await chromium.launch({ headless: true });
  const failures = [];
  const sizes = [360, 390, 768, 1366];
  const themes = ['light', 'dark'];
  try {
    for (const width of sizes) {
      for (const theme of themes) {
        const context = await browser.newContext({
          viewport: { width, height: 900 },
          colorScheme: theme,
          deviceScaleFactor: 1
        });
        const page = await context.newPage();
        page.on('pageerror', error => failures.push(width + 'px ' + theme + ': ' + error.message));
        await page.goto('http://127.0.0.1:4173/terminal.html', { waitUntil: 'domcontentloaded', timeout: 30000 });
        await page.waitForTimeout(3000);
        const result = await page.evaluate(() => {
          const stage = document.querySelector('#appStage');
          const nav = document.querySelector('.bb-mobile-nav');
          const text = document.body.innerText || '';
          return {
            viewport: innerWidth,
            documentWidth: document.documentElement.scrollWidth,
            stageWidth: stage?.scrollWidth || 0,
            stageClientWidth: stage?.clientWidth || 0,
            navVisible: !!nav && getComputedStyle(nav).display !== 'none',
            navLabels: nav ? Array.from(nav.querySelectorAll('span')).map(x => x.textContent.trim()) : [],
            theme: document.documentElement.dataset.theme || getComputedStyle(document.documentElement).colorScheme,
            hasStage: !!stage,
            hasAiTitle: text.includes('BIGBULLS AI Auto-Trade'),
            hasQuoteUnavailable: text.includes('Price unavailable')
          };
        });
        if (!result.hasStage) failures.push(width + 'px ' + theme + ': terminal stage missing');
        if (width < 768 && !result.navVisible) failures.push(width + 'px ' + theme + ': mobile navigation missing');
        if (width >= 768 && result.navVisible) failures.push(width + 'px ' + theme + ': mobile navigation visible on desktop');
        if (width < 768 && !['Markets','Chart','Trade','Positions','Account'].every(x => result.navLabels.includes(x))) failures.push(width + 'px ' + theme + ': five mobile navigation labels incomplete');
        if (result.documentWidth > width + 1 || result.stageWidth > result.stageClientWidth + 2) failures.push(width + 'px ' + theme + ': horizontal overflow (' + JSON.stringify(result) + ')');
        const file = path.join('artifacts', 'terminal-' + width + '-' + theme + '.png');
        fs.mkdirSync('artifacts', { recursive: true });
        await page.screenshot({ path: file, fullPage: true });
        fs.appendFileSync('artifacts/results.jsonl', JSON.stringify({ width, theme, ...result }) + '\n');
        await context.close();
      }
    }
  } finally {
    await browser.close();
  }
  if (failures.length) {
    console.error(failures.join('\n'));
    process.exit(1);
  }
  console.log('Terminal viewport/theme visual checks passed.');
})();