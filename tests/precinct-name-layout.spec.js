const fs = require('fs');
const path = require('path');
const { test, expect } = require('@playwright/test');

test('long precinct names wrap fully in the focus panel', async ({ page }) => {
  const root = path.resolve(__dirname, '..');
  const source = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(root, 'css/atlas-main.css'), 'utf8');
  const names = JSON.parse(fs.readFileSync(path.join(root, 'data/precinct_friendly_names.json'), 'utf8'));
  const start = source.indexOf('  <div class="vote-counter minimized"');
  const end = source.indexOf('    <div class="vote-counter-meta">', start);
  const header = source.slice(start, end).replace('vote-counter minimized', 'vote-counter');
  const title = `Selected: Mecklenburg - ${names.counties.MECKLENBURG['243']}`;

  for (const width of [1440, 1024, 390]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.setContent(`<style>${css}</style>${header}
      <div class="focus-trend-head">
        <div class="focus-trend-title">Trend</div>
        <div class="focus-trend-caption"></div>
      </div>
    </div>`);
    await page.locator('#vote-counter').evaluate(el => { el.style.display = 'block'; });
    await page.locator('#vote-context-clear').evaluate(el => { el.style.display = 'inline-flex'; });
    await page.locator('#vote-context-reset').evaluate(el => { el.style.display = 'inline-flex'; });
    await page.locator('#vote-context-title').evaluate((el, text) => { el.textContent = text; }, title);
    await page.locator('.focus-trend-caption').evaluate((el, text) => { el.textContent = text; }, title);

    for (const selector of ['#vote-context-title', '.focus-trend-caption']) {
      const element = page.locator(selector);
      await expect(element).toBeVisible();
      const dimensions = await element.evaluate(el => ({
        height: el.clientHeight,
        scrollHeight: el.scrollHeight,
        width: el.clientWidth,
        scrollWidth: el.scrollWidth,
        clamp: getComputedStyle(el).webkitLineClamp
      }));
      expect(dimensions.clamp).toBe('none');
      expect(dimensions.scrollHeight).toBeLessThanOrEqual(dimensions.height + 1);
      expect(dimensions.scrollWidth).toBeLessThanOrEqual(dimensions.width + 1);
      const bounds = await element.boundingBox();
      expect(bounds.x).toBeGreaterThanOrEqual(0);
      expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
    }
  }
});
