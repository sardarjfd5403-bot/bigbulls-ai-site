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
        const mobileChartTab = page.locator('.bb-mobile-nav button').filter({ hasText: 'Chart' });
        if (await mobileChartTab.count()) {
          await mobileChartTab.first().click();
        } else {
          const desktopTerminalTab = page.getByRole('button', { name: 'Terminal', exact: true });
          if (await desktopTerminalTab.count()) await desktopTerminalTab.first().click();
        }
        await page.waitForTimeout(700);
        const chartReady = await page.evaluate(() => {
          const host = document.querySelector('#liveChartCanvas');
          return { present: !!host, canvases: host ? host.querySelectorAll('canvas').length : 0 };
        });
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
            lightweightChartsLoaded: !!window.LightweightCharts,
            chartCanvasCount: document.querySelectorAll('#liveChartCanvas canvas').length,
            hasAiTitle: text.includes('BIGBULLS AI Auto-Trade'),
            hasQuoteUnavailable: text.includes('Price unavailable'),
            localSimulationBanner: !!document.querySelector('#bb-local-sim-banner'),
            soundButton: (() => { const b=document.querySelector('#bbTerminalSoundToggle'), n=document.querySelector('.bb-mobile-nav'); if(!b||!n)return null; const a=b.getBoundingClientRect(), z=n.getBoundingClientRect(); return {overlap:a.left<z.right&&a.right>z.left&&a.top<z.bottom&&a.bottom>z.top,buttonTop:a.top,navTop:z.top}; })(),
            brandWhiteSpace: document.querySelector('.mobile-shell > div:first-child > div:first-child') ? getComputedStyle(document.querySelector('.mobile-shell > div:first-child > div:first-child')).whiteSpace : null
          };
        });
        if (!result.hasStage) failures.push(width + 'px ' + theme + ': terminal stage missing');
        if (!chartReady.present) failures.push(width + 'px ' + theme + ': chart view did not mount');
        if (chartReady.present && result.lightweightChartsLoaded && chartReady.canvases < 1) failures.push(width + 'px ' + theme + ': Lightweight Charts did not render its canvas');
        if (!result.lightweightChartsLoaded) failures.push(width + 'px ' + theme + ': Lightweight Charts library failed to load');
        if (width < 768 && !result.navVisible) failures.push(width + 'px ' + theme + ': mobile navigation missing');
        if (width >= 768 && result.navVisible) failures.push(width + 'px ' + theme + ': mobile navigation visible on desktop');
        if (width < 768 && !['Markets','Chart','Trade','Positions','Account'].every(x => result.navLabels.includes(x))) failures.push(width + 'px ' + theme + ': five mobile navigation labels incomplete');
        if (result.documentWidth > width + 1 || result.stageWidth > result.stageClientWidth + 2) failures.push(width + 'px ' + theme + ': horizontal overflow (' + JSON.stringify(result) + ')');
        if (result.localSimulationBanner) failures.push(width + 'px ' + theme + ': local simulation warning banner overlaps page content');
        if (width < 768 && result.soundButton?.overlap) failures.push(width + 'px ' + theme + ': sound toggle overlaps mobile navigation');
        if (width < 768 && result.brandWhiteSpace !== 'nowrap') failures.push(width + 'px ' + theme + ': mobile terminal title wraps');
        const file = path.join('artifacts', 'terminal-' + width + '-' + theme + '.png');
        fs.mkdirSync('artifacts', { recursive: true });
        await page.screenshot({ path: file, fullPage: true });
        fs.appendFileSync('artifacts/results.jsonl', JSON.stringify({ width, theme, ...result }) + '\n');
        await context.close();
      }
    }
    const portalContext = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: 'light' });
    const portalPage = await portalContext.newPage();
    portalPage.on('pageerror', error => failures.push('portal dialog smoke: ' + error.message));
    await portalPage.goto('http://127.0.0.1:4173/index.html', { waitUntil: 'domcontentloaded', timeout: 30000 });
    await portalPage.waitForFunction(() => typeof window.bbPrompt === 'function', { timeout: 15000 });
    await portalPage.evaluate(() => { window.__bbPromptDone = false; window.bbPrompt('Portal dialog smoke test','default').then(v => { window.__bbPromptValue=v; window.__bbPromptDone=true; }); });
    await portalPage.locator('.bb-dialog-input').fill('verified');
    await portalPage.locator('.bb-dialog-primary').click();
    await portalPage.waitForFunction(() => window.__bbPromptDone === true);
    if (await portalPage.evaluate(() => window.__bbPromptValue) !== 'verified') failures.push('portal dialog smoke: prompt did not return submitted value');
    await portalPage.evaluate(() => { window.__bbConfirmDone = false; window.bbConfirm('Confirm smoke test').then(v => { window.__bbConfirmValue=v; window.__bbConfirmDone=true; }); });
    await portalPage.locator('.bb-dialog-primary').click();
    await portalPage.waitForFunction(() => window.__bbConfirmDone === true);
    if (await portalPage.evaluate(() => window.__bbConfirmValue) !== true) failures.push('portal dialog smoke: confirm did not return true');
    await portalPage.evaluate(() => { window.__bbAlertDone = false; window.bbAlert('Alert smoke test').then(() => { window.__bbAlertDone=true; }); });
    await portalPage.locator('.bb-dialog-primary').click();
    await portalPage.waitForFunction(() => window.__bbAlertDone === true);
    await portalContext.close();
  } finally {
    await browser.close();
  }
  if (failures.length) {
    console.error(failures.join('\n'));
    process.exit(1);
  }
  console.log('Terminal viewport/theme visual checks passed.');
})();