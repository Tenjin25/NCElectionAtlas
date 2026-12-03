const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');

const repoRoot = path.resolve(__dirname, '..');

const APP_READY_TIMEOUT = 180_000;

function parseCsvLine(line) {
  const values = [];
  let value = '';
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (char === '"') {
      if (quoted && line[index + 1] === '"') {
        value += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
    } else if (char === ',' && !quoted) {
      values.push(value);
      value = '';
    } else {
      value += char;
    }
  }
  values.push(value);
  return values;
}

async function waitForAtlasReady(page) {
  await page.waitForSelector('#map .mapboxgl-canvas', { timeout: APP_READY_TIMEOUT });
  await page.waitForSelector('#contestSelect', { timeout: APP_READY_TIMEOUT });
}

async function waitForSplitTicketOptions(page) {
  await page.waitForFunction(() => {
    const sel = document.getElementById('contestSelect');
    if (!sel) return false;
    const values = Array.from(sel.options || [])
      .map((opt) => (opt && opt.value ? String(opt.value).trim() : ''))
      .filter(Boolean);
    const hasPresident = values.some((v) => v.startsWith('president_2024'));
    const hasGovernor = values.some((v) => v.startsWith('governor_2024'));
    return hasPresident && hasGovernor;
  }, { timeout: APP_READY_TIMEOUT });
}

async function pickContestKey(page) {
  await page.waitForFunction(() => {
    const sel = document.getElementById('contestSelect');
    return !!(sel && Array.from(sel.options || []).some((o) => (o?.value || '').trim()));
  }, { timeout: APP_READY_TIMEOUT });

  return page.evaluate(() => {
    const sel = document.getElementById('contestSelect');
    const values = Array.from(sel?.options || [])
      .map((opt) => (opt && opt.value ? String(opt.value).trim() : ''))
      .filter(Boolean);
    return (
      values.find((v) => v.startsWith('attorney_general_2024')) ||
      values.find((v) => v.startsWith('governor_2024')) ||
      values.find((v) => v.startsWith('us_senate_2022')) ||
      values.find((v) => v.startsWith('president_2024')) ||
      values[0] ||
      ''
    );
  });
}

async function flyToPrecinct(page, query = 'Wake 01-14') {
  await page.waitForFunction(() => document.getElementById('desktop-fly-search')?.dataset.flySearchReady === 'true', null, { timeout: APP_READY_TIMEOUT });
  await page.fill('#desktop-fly-search', query);
  await page.press('#desktop-fly-search', 'Enter');
}

test('official county totals override county aggregates without changing precinct rows', async ({ page }) => {
  await page.goto('/index.html', { waitUntil: 'domcontentloaded', timeout: APP_READY_TIMEOUT });
  await page.waitForFunction(() => (
    typeof attachOfficialCountyTotalsToRows === 'function' &&
    typeof buildCountyAggregateBundleFromSliceRows === 'function'
  ), { timeout: APP_READY_TIMEOUT });

  const snapshot = await page.evaluate(() => {
    const rows = [{
      year: 2024,
      county: 'WAKE - 01-01',
      president_dem: 40,
      president_rep: 30,
      president_other: 2,
      president_total: 72
    }];
    attachOfficialCountyTotalsToRows(rows, {
      county_totals: {
        WAKE: { dem_votes: 50, rep_votes: 35, other_votes: 3, total_votes: 88 }
      }
    });
    const bundle = buildCountyAggregateBundleFromSliceRows(rows, 'president');
    return {
      rowCount: rows.length,
      precinctDem: rows[0].president_dem,
      county: bundle?.totalsByCounty?.get('WAKE') || null,
      statewide: bundle?.statewide || null
    };
  });

  expect(snapshot.rowCount).toBe(1);
  expect(snapshot.precinctDem).toBe(40);
  expect(snapshot.county).toEqual({ dem: 50, rep: 35, other: 3, total: 88 });
  expect(snapshot.statewide).toEqual({ dem: 50, rep: 35, other: 3, total: 88 });
});

test('compact county slices stay small and contain one row per county', async ({ request }) => {
  const response = await request.get('/data/county_contests/governor_2000.json');
  expect(response.ok()).toBeTruthy();
  const body = await response.body();
  const payload = JSON.parse(body.toString('utf8'));
  expect(body.length).toBeLessThan(50_000);
  expect(payload.rows).toHaveLength(100);
  expect(payload.rows.every((row) => row && row.county && !String(row.county).includes(' - '))).toBeTruthy();
});

test('historical presidential slices avoid the statewide CSV hot path', async ({ request }) => {
  const manifestResponse = await request.get('/data/contests/manifest.json');
  expect(manifestResponse.ok()).toBeTruthy();
  const manifest = await manifestResponse.json();

  for (const year of [2000, 2004, 2008, 2012]) {
    const entry = (manifest.files || []).find((row) => (
      row?.contest_type === 'president' && Number(row.year) === year && !row.scope
    ));
    expect(entry?.file).toBe(`president_${year}.json`);

    const response = await request.get(`/data/contests/${entry.file}`);
    expect(response.ok()).toBeTruthy();
    const body = await response.body();
    expect(body.length).toBeLessThan(1_500_000);
    const payload = JSON.parse(body.toString('utf8'));
    expect(payload.rows.length).toBeGreaterThan(2_500);
    expect(Object.keys(payload.county_totals || {})).toHaveLength(100);

    const precinctTotal = payload.rows.reduce((sum, row) => (
      sum + Number(row.dem_votes || 0) + Number(row.rep_votes || 0) + Number(row.other_votes || 0)
    ), 0);
    const countyTotal = Object.values(payload.county_totals || {}).reduce((sum, row) => (
      sum + Number(row.dem_votes || 0) + Number(row.rep_votes || 0) + Number(row.other_votes || 0)
    ), 0);
    expect(precinctTotal).toBe(countyTotal);
  }
});

test('the current build includes the margin legend', async ({ request }) => {
  const response = await request.get('/index.html');
  expect(response.ok()).toBeTruthy();
  const source = await response.text();
  expect(source).toMatch(/const APP_BUILD_ID = '\d{4}-\d{2}-\d{2}-[^']+';/);
  expect((source.match(/class="legend-segment/g) || []).length).toBeGreaterThanOrEqual(15);
});

test('the extracted atlas stylesheet is served with the page', async ({ request }) => {
  const pageResponse = await request.get('/index.html');
  expect(pageResponse.ok()).toBeTruthy();
  const source = await pageResponse.text();
  const stylesheetPath = source.match(/href="(\.\/css\/atlas-main\.css\?v=[^"]+)"/i)?.[1];
  expect(stylesheetPath).toBeTruthy();
  const cssResponse = await request.get(stylesheetPath);
  expect(cssResponse.ok()).toBeTruthy();
  const css = await cssResponse.text();
  expect(css).toContain('.region-jump-btn');
  expect(css).toContain('.focus-provenance');
});

test('source confidence panel stays hidden when a contest is selected', async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto('/index.html', { waitUntil: 'domcontentloaded', timeout: APP_READY_TIMEOUT });
  await page.waitForFunction(() => [...document.querySelectorAll('#contestSelect option')].some(option => option.value === 'president_2024'), null, { timeout: APP_READY_TIMEOUT });
  await page.selectOption('#contestSelect', 'president_2024');
  await page.waitForFunction(() => document.getElementById('vote-counter')?.style.display === 'block', null, { timeout: APP_READY_TIMEOUT });
  await page.evaluate(() => setVoteCounterMinimizedState(false));
  const disclosure = page.locator('#focus-provenance');
  const badge = page.locator('#focus-provenance-badge');
  await expect(page.locator('#focus-trend')).toBeVisible();
  await expect(disclosure).toHaveAttribute('hidden', '');
  await expect(disclosure).toBeHidden();
  await expect(badge).toBeHidden();
});

test('demographic colors distinguish plurality from majority at 50 percent', async ({ request }) => {
  const response = await request.get('/index.html');
  expect(response.ok()).toBeTruthy();
  const source = await response.text();
  const legendResponse = await request.get('/js/atlas-legend.js');
  expect(legendResponse.ok()).toBeTruthy();
  const legendSource = await legendResponse.text();

  expect(source).toContain('majority: Number(top.value) >= 50');
  for (const group of ['White', 'Black', 'Hispanic', 'Native', 'Asian', 'Pacific', 'Multiracial']) {
    expect(legendSource).toContain(`{ name: '${group}', majority:`);
  }
  expect(legendSource).toContain('label: `${group.name} majority`');
  expect(legendSource).toContain('label: `${group.name} plurality`');
  expect(source).toContain("dom.majority ? '#1d4ed8' : '#93c5fd'");
});

test('demographic percentages are displayed from highest to lowest', async ({ page }) => {
  await page.goto('/index.html', { waitUntil: 'domcontentloaded', timeout: APP_READY_TIMEOUT });
  await page.waitForFunction(() => typeof buildRaceChipRowHTML === 'function', null, { timeout: APP_READY_TIMEOUT });

  const labels = await page.evaluate(() => {
    const wrapper = document.createElement('div');
    wrapper.innerHTML = buildRaceChipRowHTML(41, 27, 12, 2, {
      asianPct: 14,
      pacificPct: 1,
      multiracialPct: 3
    });
    return [...wrapper.querySelectorAll('.demo-race-chip')].map(chip => chip.textContent.trim());
  });

  expect(labels).toEqual([
    'White 41.00%',
    'Black 27.00%',
    'Asian 14.00%',
    'Hispanic 12.00%',
    'Multiracial 3.00%',
    'Native 2.00%',
    'Pacific 1.00%'
  ]);

});

test('no-results district demographics use populated-mode pill sizing', async ({ request }) => {
  const pageResponse = await request.get('/index.html');
  expect(pageResponse.ok()).toBeTruthy();
  const source = await pageResponse.text();
  expect(source).toContain('const compactDemoHTML = _demoHTML ? `<div class="vhr-demographics">');
  expect(source).toContain("compactDemoHTML + '<div style=\"color:#94a3b8;margin-top:6px;\">Select a contest to see results</div>'");

  const cssResponse = await request.get('/css/atlas-main.css');
  expect(cssResponse.ok()).toBeTruthy();
  const css = await cssResponse.text();
  expect(css).toMatch(/\.hover-tooltip \.vhr-demographics \.demo-race-chip\s*\{[^}]*padding:\s*3px 6px;[^}]*font-size:\s*10px;/s);
});

test('map legends use named category rows for every visualization mode', async ({ page }) => {
  await page.goto('/index.html', { waitUntil: 'domcontentloaded', timeout: APP_READY_TIMEOUT });
  await page.waitForFunction(() => {
    try { return appReady && typeof renderLegendForVizMode === 'function'; }
    catch (_) { return false; }
  }, { timeout: APP_READY_TIMEOUT });

  const expectedRows = {
    margins: 15,
    winners: 4,
    flips: 4,
    shift: 15,
    comparison: 15,
    demographics: 18,
    population_change: 14
  };
  for (const [mode, count] of Object.entries(expectedRows)) {
    const result = await page.evaluate((vizMode) => {
      renderLegendForVizMode(vizMode);
      const rows = Array.from(document.querySelectorAll('#legend-content .legend-tier-row'));
      return {
        count: rows.length,
        labels: rows.map(row => row.querySelector('.legend-tier-label')?.textContent?.trim()),
        ranges: rows.map(row => row.querySelector('.legend-tier-range')?.textContent?.trim()),
        scrollable: (() => {
          const list = document.querySelector('#legend-content .legend-tier-list');
          return !!list && list.scrollHeight > list.clientHeight && getComputedStyle(list).overflowY === 'auto';
        })()
      };
    }, mode);
    expect(result.count, mode).toBe(count);
    expect(result.labels.every(Boolean), mode).toBeTruthy();
    expect(result.ranges.every(Boolean), mode).toBeTruthy();
    if (mode === 'winners') expect(result.labels).toContain('Unaffiliated / other win');
    if (mode === 'flips') expect(result.labels).toContain('Flip to unaffiliated / other');
    if (mode === 'shift' || mode === 'comparison') {
      expect(result.scrollable, `${mode} expands into a scrollable category list`).toBeTruthy();
    }
    if (mode === 'population_change') {
      expect(result.labels).toContain('Near flat');
      expect(result.labels).toContain('No population data');
    }
  }

  const populationAbs = await page.evaluate(() => {
    const metric = document.getElementById('pop-change-metric');
    metric.value = 'abs';
    metric.dispatchEvent(new Event('change', { bubbles: true }));
    renderLegendForVizMode('population_change');
    return {
      labels: Array.from(document.querySelectorAll('#legend-content .legend-tier-label')).map(el => el.textContent?.trim()),
      missingPct: colorForPopulationChangeMode(null),
      missingAbs: colorForPopulationChangeAbsMode(null),
      flatPct: colorForPopulationChangeMode(0),
      flatAbs: colorForPopulationChangeAbsMode(0)
    };
  });
  expect(populationAbs.labels).toContain('Near flat');
  expect(populationAbs.labels).toContain('No population data');
  expect(populationAbs.missingPct).toBe('#e2e8f0');
  expect(populationAbs.missingAbs).toBe('#e2e8f0');
  expect(populationAbs.flatPct).toBe('#f8fafc');
  expect(populationAbs.flatAbs).toBe('#f8fafc');
});

test('color-blind mode visibly recolors the legend and persists', async ({ page }) => {
  await page.goto('/index.html', { waitUntil: 'domcontentloaded', timeout: APP_READY_TIMEOUT });
  await page.waitForFunction(() => (
    typeof renderLegendForVizMode === 'function' &&
    typeof accessibilityMarginColor === 'function' &&
    !!document.getElementById('accessibility-toggle')
  ), { timeout: APP_READY_TIMEOUT });

  await page.click('#accessibility-toggle');
  const active = await page.evaluate(() => ({
    pressed: document.getElementById('accessibility-toggle')?.getAttribute('aria-pressed'),
    badge: document.getElementById('legend-badge')?.textContent,
    subtitle: document.getElementById('legend-subtitle')?.textContent,
    note: document.querySelector('.colorblind-legend-note')?.textContent?.replace(/\s+/g, ' ').trim(),
    colors: Array.from(document.querySelectorAll('#legend-content .legend-spectrum.margins .legend-segment'))
      .map((el) => (el.getAttribute('style')?.match(/#[0-9a-f]{6}/i)?.[0] || '').toLowerCase())
  }));

  expect(active.pressed).toBe('true');
  expect(active.badge).toContain('CB');
  expect(active.subtitle).toContain('Orange = Republican lead');
  expect(active.note).toContain('Republican = orange');
  expect(active.note).toContain('Democratic = blue');
  expect(active.colors).toEqual([
    '#8c2d04', '#b33c00', '#d65300', '#ed6a00', '#f58a2a', '#f6ad55', '#ffd29a',
    '#cbd5e1',
    '#bae6fd', '#60a5fa', '#0ea5e9', '#0284c7', '#0369a1', '#075985', '#063f5c'
  ]);

  await page.reload({ waitUntil: 'domcontentloaded', timeout: APP_READY_TIMEOUT });
  await expect(page.locator('body')).toHaveClass(/colorblind-mode/);
  await expect(page.locator('#accessibility-toggle')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.colorblind-legend-note')).toBeVisible();
});

test('color-blind toggle forces the active contest map paint to rebuild', async () => {
  const html = fs.readFileSync(path.join(repoRoot, 'index.html'), 'utf8');
  expect(html).toContain("applyContest(contestKey, { force: true });");
  expect(html).toContain('countyColorExprCache.clear()');
  expect(html).toContain('precinctColorExprCache.clear()');
  expect(html).toContain('|palette:${paletteKey}');
});

test('Aa control is replaced by a persistent basemap-only toggle', async ({ request }) => {
  const response = await request.get('/index.html');
  expect(response.ok()).toBeTruthy();
  const source = await response.text();

  expect(source).toContain('id="basemap-toggle"');
  expect(source).toContain('data-testid="tool-basemap"');
  expect(source).toContain('>Map On</button>');
  expect(source).not.toContain('>Aa</button>');
  expect(source).toContain("localStorage.setItem('nc-atlas-basemap-visible'");
  expect(source).toContain("layer.source === 'composite'");
  expect(source).toContain("map.getLayer('county-fill')");
});

test('local app modules use the same cache token as the deployed build', async ({ request }) => {
  const response = await request.get('/index.html');
  expect(response.ok()).toBeTruthy();
  const source = await response.text();
  const buildId = source.match(/const APP_BUILD_ID = '([^']+)'/)?.[1] || '';
  const moduleVersions = [...source.matchAll(/<script src="\.\/js\/[^"?]+\?v=([^"]+)"/g)].map(match => match[1]);

  expect(buildId).toBeTruthy();
  expect(moduleVersions).toHaveLength(15);
  expect(new Set(moduleVersions)).toEqual(new Set([buildId]));
});

test('August 2026 precinct assets preserve migrated keys and Forsyth names', async () => {
  const geometry = JSON.parse(fs.readFileSync(path.join(repoRoot, 'data', '2026Voting_Precincts.geojson'), 'utf8'));
  const geometryKeys = new Set((geometry.features || []).map((feature) => feature?.properties?.precinct_norm).filter(Boolean));
  expect(geometry.features).toHaveLength(2625);
  expect(geometryKeys.size).toBe(2625);

  const bridgeLines = fs.readFileSync(
    path.join(repoRoot, 'data', 'crosswalks', 'precinct_onemap_2025_12_to_sbe_2026_08_24_best_old_to_new.csv'),
    'utf8'
  ).trim().split(/\r?\n/);
  const header = parseCsvLine(bridgeLines[0]);
  const oldKeyIndex = header.indexOf('old_precinct_key');
  const oldCodeIndex = header.indexOf('old_precinct_id');
  const newKeyIndex = header.indexOf('new_precinct_key');
  const newCodeIndex = header.indexOf('new_precinct_id');
  const rows = bridgeLines.slice(1).map(parseCsvLine);
  const changed = rows.filter((row) => row[oldCodeIndex] !== row[newCodeIndex]);
  expect(rows).toHaveLength(2632);
  expect(changed).toHaveLength(17);

  const expectedChanges = {
    'CABARRUS - 02-05': 'CABARRUS - 02-10',
    'CABARRUS - 02-07': 'CABARRUS - 02-10',
    'CHATHAM - 85': 'CHATHAM - WSC112',
    'CHATHAM - ESC114': 'CHATHAM - ESC111',
    'CHEROKEE - ANNW': 'CHEROKEE - ANW',
    'CHEROKEE - TOPT': 'CHEROKEE - ANW',
    'HALIFAX - ENF 2': 'HALIFAX - ENF',
    'HALIFAX - ENF1': 'HALIFAX - ENF',
    'HALIFAX - RR1-2': 'HALIFAX - RR1-4',
    'HALIFAX - RR3-4': 'HALIFAX - RR1-4',
    'JOHNSTON - PR24': 'JOHNSTON - PR39',
    'JOHNSTON - PR25': 'JOHNSTON - PR39',
    'JOHNSTON - PR27A': 'JOHNSTON - PR40',
    'JOHNSTON - PR27B': 'JOHNSTON - PR40',
    'LENOIR - PH1': 'LENOIR - PH',
    'LENOIR - PH2': 'LENOIR - PH',
    'VANCE - NH': 'VANCE - TWN'
  };
  const actualChanges = Object.fromEntries(changed.map((row) => [row[oldKeyIndex], row[newKeyIndex]]));
  expect(actualChanges).toEqual(expectedChanges);
  Object.values(expectedChanges).forEach((key) => expect(geometryKeys.has(key)).toBe(true));

  const mergeSources = {};
  for (const [oldKey, newKey] of Object.entries(expectedChanges)) {
    if (!mergeSources[newKey]) mergeSources[newKey] = [];
    mergeSources[newKey].push(oldKey);
  }
  expect(mergeSources).toMatchObject({
    'CABARRUS - 02-10': ['CABARRUS - 02-05', 'CABARRUS - 02-07'],
    'CHEROKEE - ANW': ['CHEROKEE - ANNW', 'CHEROKEE - TOPT'],
    'HALIFAX - ENF': ['HALIFAX - ENF 2', 'HALIFAX - ENF1'],
    'HALIFAX - RR1-4': ['HALIFAX - RR1-2', 'HALIFAX - RR3-4'],
    'JOHNSTON - PR39': ['JOHNSTON - PR24', 'JOHNSTON - PR25'],
    'JOHNSTON - PR40': ['JOHNSTON - PR27A', 'JOHNSTON - PR27B'],
    'LENOIR - PH': ['LENOIR - PH1', 'LENOIR - PH2']
  });
  const appSource = fs.readFileSync(path.join(repoRoot, 'index.html'), 'utf8');
  expect(appSource).toContain("__apportionment_scope: 'stable_to_current_merge'");
  expect(appSource).toContain("new Set(['sbe2006_to_onemap_vap', 'stable_to_current_merge'])");

  const friendly = JSON.parse(fs.readFileSync(path.join(repoRoot, 'data', 'precinct_friendly_names.json'), 'utf8'));
  expect(friendly.counties?.FORSYTH).toMatchObject({
    '016': 'Sedge Garden United Methodist Church',
    '017': 'Glenn High School',
    '076': 'Agape Faith Church',
    '077': 'Southwest Elementary School',
    '085': 'East Forsyth High School',
    '124': 'Heavenview United Pentecostal Church'
  });
  expect(friendly.counties?.DAVIDSON).toMatchObject({
    '04': 'Arcadia',
    '22': 'Lexington 1',
    '60': 'Thomasville 1',
    '80A': 'Wallburg',
    '86A': 'Abbotts Creek 1'
  });
  expect(friendly.counties?.CASWELL?.YANC).toBe('Yanceyville');
  for (const [code, name] of Object.entries(friendly.counties?.DAVIDSON || {})) {
    expect(String(name).toUpperCase().endsWith(` ${code.toUpperCase()}`)).toBe(false);
  }
});

test('2022-lines NC-13 2016 presidential result matches the official NCGA StatPack', async ({ request }) => {
  const response = await request.get('/data/district_contests/congressional_president_2016.json');
  expect(response.ok()).toBeTruthy();
  const payload = await response.json();
  const row = payload?.general?.results?.['13'];

  expect(row).toBeTruthy();
  expect(row).toMatchObject({
    dem_votes: 150859,
    rep_votes: 158392,
    other_votes: 14182,
    total_votes: 323433,
    margin: 7533,
    margin_pct: 2.33,
    winner: 'REP'
  });
  expect(row.dem_votes + row.rep_votes + row.other_votes).toBe(row.total_votes);
  expect(((row.rep_votes - row.dem_votes) / row.total_votes) * 100).toBeCloseTo(2.33, 2);
});

test('ordinary county modes do not block on previous precinct results', async ({ request }) => {
  const response = await request.get('/index.html');
  expect(response.ok()).toBeTruthy();
  const source = await response.text();

  expect(source).toContain('const rows = includePrecinctMargins');
  expect(source).toContain(': await loadCountyContestSlice(priorType, cy);');
  expect(source).toContain("if (mode === 'shift' || mode === 'flips') {");
  expect(source).toContain('populate flip details for hover in the background');
  expect(source).toContain('const cacheKey = `${baseKey}|precinct:${includePrecinctMargins ? 1 : 0}`;');
  expect(source).toContain('prevContestBundleInflight.has(cacheKey)');
  expect(source).toContain('if (mode === \'shift\' || mode === \'flips\')');
  expect(source).toContain('ensurePrevContestCache(contestType, Number(year), { includePrecinctMargins: false })');
  expect(source).toContain('countyBaseOpacity = precinctsActuallyVisible ? preset.countyWithPrecinct : preset.countyActive;');
  expect(source).toContain('districtBaseOpacity = preset.district;');
  expect(source).toContain("map.setPaintProperty('county-fill', 'fill-opacity', countyOpacity)");
});

test('2020 president allocates OS early-vote centers into geographic precincts', async () => {
  const manifest = JSON.parse(
    fs.readFileSync(path.join(repoRoot, 'data', 'contests', 'manifest.json'), 'utf8')
  );
  const contestFiles2020 = (manifest.files || [])
    .filter((entry) => Number(entry.year) === 2020 && !entry.scope)
    .map((entry) => String(entry.file || ''))
    .filter(Boolean);
  const residualEarlyVoteCenters = [];
  contestFiles2020.forEach((fileName) => {
    const contestPayload = JSON.parse(
      fs.readFileSync(path.join(repoRoot, 'data', 'contests', fileName), 'utf8')
    );
    (contestPayload.rows || []).forEach((row) => {
      if (/^[A-Z .'-]+ - OS/i.test(String(row.county || ''))) {
        residualEarlyVoteCenters.push(`${fileName}:${row.county}`);
      }
    });
  });

  const payload = JSON.parse(
    fs.readFileSync(path.join(repoRoot, 'data', 'contests', 'president_2020.json'), 'utf8')
  );
  const rows = (payload.rows || []).filter((row) => String(row.county || '').startsWith('CABARRUS - '));
  const totals = rows.reduce((sum, row) => ({
    dem: sum.dem + Number(row.dem_votes || 0),
    rep: sum.rep + Number(row.rep_votes || 0),
    other: sum.other + Number(row.other_votes || 0),
    total: sum.total + Number(row.total_votes || 0)
  }), { dem: 0, rep: 0, other: 0, total: 0 });

  expect(residualEarlyVoteCenters).toEqual([]);
  expect(totals).toEqual({
    dem: 52162,
    rep: 63237,
    other: 1828,
    total: 117227
  });
});

test('Davidson Arcadia 04 and Boone 06 aliases resolve to OneMap precinct codes', async ({ request }) => {
  const response = await request.get('/data/mappings/precinct_variant_overrides.json');
  expect(response.ok()).toBeTruthy();
  const payload = await response.json();
  const aliases = payload?.counties?.DAVIDSON;

  expect(aliases).toBeTruthy();
  expect(aliases['04 ARCADIA #04']).toEqual(['04']);
  expect(aliases['04_ARCADIA #04']).toEqual(['04']);
  expect(aliases['ARCADIA 04']).toEqual(['04']);
  expect(aliases['06 BOONE #06']).toEqual(['06']);
  expect(aliases['06_BOONE #06']).toEqual(['06']);
  expect(aliases['BOONE 06']).toEqual(['06']);
});

test('2018 Supreme Court county totals keep Anglin separate from Jackson', async ({ request }) => {
  const response = await request.get('/data/county_contests/nc_supreme_court_associate_justice_seat_01_2018.json');
  expect(response.ok()).toBeTruthy();
  const payload = await response.json();
  const totals = payload.rows.reduce((sum, row) => ({
    dem: sum.dem + Number(row.dem_votes || 0),
    rep: sum.rep + Number(row.rep_votes || 0),
    other: sum.other + Number(row.other_votes || 0),
    total: sum.total + Number(row.total_votes || 0)
  }), { dem: 0, rep: 0, other: 0, total: 0 });

  expect(payload.rows).toHaveLength(100);
  expect(totals).toEqual({ dem: 1812751, rep: 1246263, other: 598753, total: 3657767 });
  expect(payload.rows.every((row) => row.rep_candidate === 'Barbara Jackson')).toBeTruthy();
});

test('2014 Court of Appeals Seat 10 names the leading mapped candidates', async ({ request }) => {
  const response = await request.get('/data/contests/nc_court_of_appeals_judge_martin_seat_2014.json');
  expect(response.ok()).toBeTruthy();
  const payload = await response.json();
  const counties = Object.values(payload.county_totals || {});

  expect(counties).toHaveLength(100);
  expect(counties.every((row) => row.dem_candidate === 'John S. Arrowood')).toBeTruthy();
  expect(counties.every((row) => row.rep_candidate === 'John M. Tyson')).toBeTruthy();
  expect(payload.meta).toMatchObject({
    dem_total: 336839,
    rep_total: 557700,
    other_total: 1444655,
    total_votes: 2339194
  });
  expect(payload.meta.rep_total - payload.meta.dem_total).toBe(220861);
  expect(((payload.meta.rep_total - payload.meta.dem_total) / payload.meta.total_votes) * 100).toBeCloseTo(9.44, 2);

  const countyResponse = await request.get('/data/county_contests/nc_court_of_appeals_judge_martin_seat_2014.json');
  expect(countyResponse.ok()).toBeTruthy();
  const countyPayload = await countyResponse.json();
  const countyRollup = countyPayload.rows.reduce((sum, row) => ({
    dem: sum.dem + Number(row.dem_votes || 0),
    rep: sum.rep + Number(row.rep_votes || 0),
    other: sum.other + Number(row.other_votes || 0),
    total: sum.total + Number(row.total_votes || 0)
  }), { dem: 0, rep: 0, other: 0, total: 0 });
  expect(countyRollup).toEqual({ dem: 336839, rep: 557700, other: 1444655, total: 2339194 });
});

test('2014 Court of Appeals Seat 10 district slices retain names and 2026 lineage', async ({ request }) => {
  const paths = [
    '/data/district_contests/congressional_nc_court_of_appeals_judge_martin_seat_2014.json',
    '/data/district_contests/state_house_nc_court_of_appeals_judge_martin_seat_2014.json',
    '/data/district_contests/state_senate_nc_court_of_appeals_judge_martin_seat_2014.json',
    '/data/district_contests_2024_lines/congressional_nc_court_of_appeals_judge_martin_seat_2014.json',
    '/data/district_contests_2024_lines/state_house_nc_court_of_appeals_judge_martin_seat_2014.json',
    '/data/district_contests_2024_lines/state_senate_nc_court_of_appeals_judge_martin_seat_2014.json',
    '/data/district_contests_2026_lines/congressional_nc_court_of_appeals_judge_martin_seat_2014.json'
  ];
  const payloads = [];
  for (const path of paths) {
    const response = await request.get(path);
    expect(response.ok(), path).toBeTruthy();
    const payload = await response.json();
    const rows = Object.values(payload?.general?.results || {});
    expect(rows.length, path).toBeGreaterThan(0);
    expect(rows.every((row) => row.dem_candidate === 'John S. Arrowood'), path).toBeTruthy();
    expect(rows.every((row) => row.rep_candidate === 'John M. Tyson'), path).toBeTruthy();
    const rollup = rows.reduce((sum, row) => ({
      dem: sum.dem + Number(row.dem_votes || 0),
      rep: sum.rep + Number(row.rep_votes || 0),
      other: sum.other + Number(row.other_votes || 0),
      total: sum.total + Number(row.total_votes || 0)
    }), { dem: 0, rep: 0, other: 0, total: 0 });
    expect(Math.abs(rollup.dem - 336839), `${path} DEM rollup`).toBeLessThanOrEqual(100);
    expect(Math.abs(rollup.rep - 557700), `${path} REP rollup`).toBeLessThanOrEqual(100);
    expect(Math.abs(rollup.other - 1444655), `${path} OTHER rollup`).toBeLessThanOrEqual(100);
    expect(Math.abs(rollup.total - 2339194), `${path} total rollup`).toBeLessThanOrEqual(100);
    payloads.push(payload);
  }

  const congressional2024 = payloads[3].general.results;
  const congressional2026 = payloads[6].general.results;
  for (const district of Object.keys(congressional2024)) {
    if (district === '1' || district === '3') continue;
    expect(congressional2026[district], `CD-${district}`).toEqual(congressional2024[district]);
  }
  expect(congressional2026['1']).not.toEqual(congressional2024['1']);
  expect(congressional2026['3']).not.toEqual(congressional2024['3']);

  const senateClusters2022 = {
    '1': ['CARTERET', 'CHOWAN', 'DARE', 'HYDE', 'PAMLICO', 'PASQUOTANK', 'PERQUIMANS', 'WASHINGTON'],
    '2': ['BEAUFORT', 'CRAVEN', 'LENOIR'],
    '3': ['BERTIE', 'CAMDEN', 'CURRITUCK', 'GATES', 'HALIFAX', 'HERTFORD', 'MARTIN', 'NORTHAMPTON', 'TYRRELL', 'WARREN'],
    '4': ['GREENE', 'WAYNE', 'WILSON'],
    '5': ['EDGECOMBE', 'PITT'],
    '6': ['ONSLOW'],
    '10': ['JOHNSTON'],
    '11': ['FRANKLIN', 'NASH', 'VANCE'],
    '23': ['CASWELL', 'ORANGE', 'PERSON'],
    '24': ['HOKE', 'ROBESON', 'SCOTLAND'],
    '30': ['DAVIDSON', 'DAVIE'],
    '33': ['ROWAN', 'STANLY'],
    '36': ['ALEXANDER', 'SURRY', 'WILKES', 'YADKIN'],
    '48': ['HENDERSON', 'POLK', 'RUTHERFORD']
  };
  const senateClusters2024 = {
    '1': ['BERTIE', 'CAMDEN', 'CURRITUCK', 'DARE', 'GATES', 'HERTFORD', 'NORTHAMPTON', 'PASQUOTANK', 'PERQUIMANS', 'TYRRELL'],
    '2': ['CARTERET', 'CHOWAN', 'HALIFAX', 'HYDE', 'MARTIN', 'PAMLICO', 'WARREN', 'WASHINGTON'],
    '3': ['BEAUFORT', 'CRAVEN', 'LENOIR'],
    '4': ['GREENE', 'WAYNE', 'WILSON'],
    '5': ['EDGECOMBE', 'PITT'],
    '6': ['ONSLOW'],
    '10': ['JOHNSTON'],
    '11': ['FRANKLIN', 'NASH', 'VANCE'],
    '23': ['CASWELL', 'ORANGE', 'PERSON'],
    '24': ['HOKE', 'ROBESON', 'SCOTLAND'],
    '30': ['DAVIDSON', 'DAVIE'],
    '33': ['ROWAN', 'STANLY'],
    '36': ['ALEXANDER', 'SURRY', 'WILKES', 'YADKIN'],
    '48': ['HENDERSON', 'POLK', 'RUTHERFORD']
  };
  const countyResponse = await request.get('/data/county_contests/nc_court_of_appeals_judge_martin_seat_2014.json');
  const countyPayload = await countyResponse.json();
  const counties = Object.fromEntries(countyPayload.rows.map((row) => [row.county, row]));
  for (const [senatePayload, senateClusters] of [[payloads[2], senateClusters2022], [payloads[5], senateClusters2024]]) {
    expect(senatePayload.meta.whole_county_exact_districts).toEqual(Object.keys(senateClusters));
    for (const [district, countyNames] of Object.entries(senateClusters)) {
      const expected = countyNames.reduce((sum, county) => ({
        dem_votes: sum.dem_votes + Number(counties[county].dem_votes || 0),
        rep_votes: sum.rep_votes + Number(counties[county].rep_votes || 0),
        other_votes: sum.other_votes + Number(counties[county].other_votes || 0)
      }), { dem_votes: 0, rep_votes: 0, other_votes: 0 });
      expect(senatePayload.general.results[district]).toMatchObject(expected);
    }
  }
});

test('2002 US Senate county totals come from the November general election', async ({ request }) => {
  const response = await request.get('/data/county_contests/us_senate_2002.json');
  expect(response.ok()).toBeTruthy();
  const payload = await response.json();
  const totals = payload.rows.reduce((sum, row) => ({
    dem: sum.dem + Number(row.dem_votes || 0),
    rep: sum.rep + Number(row.rep_votes || 0),
    other: sum.other + Number(row.other_votes || 0),
    total: sum.total + Number(row.total_votes || 0)
  }), { dem: 0, rep: 0, other: 0, total: 0 });

  expect(payload.rows).toHaveLength(100);
  expect(totals).toEqual({ dem: 1047983, rep: 1248664, other: 34534, total: 2331181 });
});

test('comparison cards name both contests instead of using opaque A/B keys', async ({ request }) => {
  const response = await request.get('/index.html');
  expect(response.ok()).toBeTruthy();
  const source = await response.text();

  expect(source).toContain('class="comparison-result-contest">${escapeHtml(primaryLabel)}');
  expect(source).toContain('class="comparison-result-contest">${escapeHtml(secondaryLabel)}');
  expect(source).toContain('class="comparison-delta-pill ${tone}">${escapeHtml(deltaLabel)}');
  expect(source).toContain('class="comparison-result-role">Selected contest');
  expect(source).toContain('class="comparison-result-role">Compared with');
  expect(source).toContain('class="comparison-change-label">Comparison direction');
  expect(source).toContain('${escapeHtml(secondaryLabel)} → ${escapeHtml(primaryLabel)}');
  expect(source).toContain("standalone ? ' is-standalone' : ''");
  expect(source).toContain('return `${name} +${Math.abs(margin).toFixed(2)}%`;');
  expect(source).toContain('return `${Math.abs(n).toFixed(2)}% more ${party}`;');
  expect(source).toContain('compareMarginsForDisplay(record.primarySigned, record.secondarySigned)');
  expect(source).toContain("typeof comparisonApi.compareDisplayedSignedMargins === 'function'");
  const buildId = source.match(/const APP_BUILD_ID = '([^']+)'/)?.[1] || '';
  expect(source).toContain(`atlas-comparison.js?v=${buildId}`);
  expect(source).toContain('signedCountyMarginPctDisplayValue(primaryRow.dem, primaryRow.rep, primaryRow.total)');
  expect(source).toContain('`US President ${year}${suffix || \'\'}`');
  expect(source).toContain("context: comparisonHTML ? 'comparison-results' : 'votehub-results'");
  expect(source).toContain("scope: 'precinct'");
  expect(source).toContain('shared precincts');
  expect(source).toContain("getActiveComparisonRecord('precinct', key)");
  expect(source).not.toContain('class="comparison-result-key">A</span>');
  expect(source).not.toContain('from B to A');
});

test('data export stays client-side and includes comparison fields', async ({ request }) => {
  const response = await request.get('/index.html');
  expect(response.ok()).toBeTruthy();
  const source = await response.text();

  expect(source).toContain('id="export-csv-btn"');
  expect(source).toContain('id="export-json-btn"');
  expect(source).toContain('function exportRowsToCsv(rows)');
  expect(source).toContain('comparison_delta_pct');
  expect(source).toContain('new Blob([body], { type: mime })');
  expect(source).not.toContain('function exportActiveDataFromServer');
});

test.describe('North Carolina Election Atlas regression checks', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/index.html');
    await waitForAtlasReady(page);
  });

  test('loads with no contest selected and reveal overlay default', async ({ page }) => {
    await expect(page.locator('#contestSelect')).toHaveValue('');
    await expect(page.locator('#overlay-opacity-preset')).toHaveValue('focus');
    await expect(page.locator('#context-contest')).toContainText('Select a contest');

    const countyFillOpacity = await page.evaluate(() => {
      try {
        if (typeof map === 'undefined' || !map || !map.getLayer || !map.getLayer('county-fill')) return null;
        return map.getPaintProperty('county-fill', 'fill-opacity');
      } catch (_) {
        return null;
      }
    });

    if (typeof countyFillOpacity === 'number') {
      expect(countyFillOpacity).toBeLessThanOrEqual(0.12);
    }
  });

  test('comparison mode maps any two county contests and survives a fast mode switch', async ({ page }) => {
    await waitForSplitTicketOptions(page);

    await page.selectOption('#contestSelect', 'president_2024');
    await page.locator('[data-mode="comparison"]:visible').click();

    await expect(page.locator('#comparison-controls')).toBeVisible();
    await expect(page.locator('#comparisonContestSelect')).toHaveValue('president_2020');
    await page.waitForFunction(() => {
      const summary = document.getElementById('comparison-summary')?.textContent || '';
      const loading = document.getElementById('contest-loading-indicator');
      return loading?.hidden && /statewide difference/i.test(summary);
    }, { timeout: APP_READY_TIMEOUT });

    const countyComparisonState = await page.evaluate(() => {
      const summary = document.getElementById('comparison-summary')?.textContent || '';
      const fill = map?.getLayer?.('county-fill')
        ? map.getPaintProperty('county-fill', 'fill-color')
        : null;
      return {
        summary,
        primary: document.getElementById('contestSelect')?.value || '',
        secondary: document.getElementById('comparisonContestSelect')?.value || '',
        fill
      };
    });

    expect(countyComparisonState.primary).toBe('president_2024');
    expect(countyComparisonState.secondary).toBe('president_2020');
    expect(countyComparisonState.summary).toMatch(/President.*2020.*President.*2024.*statewide difference/i);
    expect(Array.isArray(countyComparisonState.fill)).toBeTruthy();
    expect(countyComparisonState.fill[0]).toBe('match');
  });

  test('comparison mode colors and reports shared precincts when precinct mode is enabled', async ({ page }) => {
    await waitForSplitTicketOptions(page);

    await page.selectOption('#contestSelect', 'president_2024');
    await page.click('#precinct-toggle');
    await page.locator('[data-mode="comparison"]:visible').click();

    await page.waitForFunction(() => {
      const summary = document.getElementById('comparison-summary')?.textContent || '';
      return currentVizMode === 'comparison'
        && activeComparisonSnapshot?.scope === 'precinct'
        && activeComparisonSnapshot?.records instanceof Map
        && activeComparisonSnapshot.records.size > 0
        && /shared precincts/i.test(summary);
    }, { timeout: APP_READY_TIMEOUT });

    const precinctComparisonState = await page.evaluate(() => ({
      scope: activeComparisonSnapshot?.scope || '',
      matched: Number(activeComparisonSnapshot?.matchedPrecincts || 0),
      eligible: Number(activeComparisonSnapshot?.eligiblePrecincts || 0),
      summary: document.getElementById('comparison-summary')?.textContent || '',
      dotVisibility: map?.getLayer?.('precinct-dot')
        ? map.getLayoutProperty('precinct-dot', 'visibility')
        : '',
      dotColor: map?.getLayer?.('precinct-dot')
        ? map.getPaintProperty('precinct-dot', 'circle-color')
        : null
    }));

    expect(precinctComparisonState.scope).toBe('precinct');
    expect(precinctComparisonState.matched).toBeGreaterThan(2000);
    expect(precinctComparisonState.eligible).toBeGreaterThanOrEqual(precinctComparisonState.matched);
    expect(precinctComparisonState.summary).toMatch(/shared precincts/i);
    expect(precinctComparisonState.dotVisibility).toBe('visible');
    expect(Array.isArray(precinctComparisonState.dotColor)).toBeTruthy();
    expect(precinctComparisonState.dotColor[0]).toBe('match');
  });

  test('split-ticket toggle enables President vs Governor overlay', async ({ page }) => {
    await waitForSplitTicketOptions(page);

    const contestKeys = await page.evaluate(() => {
      const sel = document.getElementById('contestSelect');
      const values = Array.from(sel?.options || [])
        .map((opt) => (opt && opt.value ? String(opt.value).trim() : ''))
        .filter(Boolean);
      const presidentValue = values.find((v) => v.startsWith('president_2024')) || '';
      const governorValue = values.find((v) => v.startsWith('governor_2024')) || '';
      return { presidentValue, governorValue };
    });

    expect(contestKeys.presidentValue).toBeTruthy();
    expect(contestKeys.governorValue).toBeTruthy();

    await page.selectOption('#contestSelect', contestKeys.governorValue);
    await page.waitForFunction(
      (v) => document.getElementById('contestSelect')?.value === v,
      contestKeys.governorValue
    );

    await page.click('#split-ticket-toggle');
    await page.waitForFunction(
      (v) => document.getElementById('contestSelect')?.value === v,
      contestKeys.presidentValue
    );
    await expect(page.locator('#split-ticket-toggle')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#context-contest')).toContainText(/President/i);

    const overlayState = await page.evaluate(() => {
      try {
        if (typeof map === 'undefined' || !map || !map.getLayer) return null;
        const countyLayer = map.getLayer('county-split-overlay-fill');
        if (!countyLayer) return null;
        const visibility = map.getLayoutProperty('county-split-overlay-fill', 'visibility');
        const opacity = map.getPaintProperty('county-split-overlay-fill', 'fill-opacity');
        return { visibility, opacity };
      } catch (_) {
        return null;
      }
    });
    expect(overlayState).toBeTruthy();
    expect(overlayState.visibility).toBe('visible');
    if (typeof overlayState.opacity === 'number') {
      expect(overlayState.opacity).toBeGreaterThan(0.05);
    }

    await page.click('#split-ticket-toggle');
    await expect(page.locator('#split-ticket-toggle')).toHaveAttribute('aria-pressed', 'false');
    await page.waitForFunction(
      () => {
        try {
          if (typeof map === 'undefined' || !map || !map.getLayer || !map.getLayer('county-split-overlay-fill')) return true;
          return map.getLayoutProperty('county-split-overlay-fill', 'visibility') === 'none';
        } catch (_) {
          return false;
        }
      }
    );
  });

  test('historical precinct backfill uses county fallback only for 2020 and older', async ({ page }) => {
    const snapshot = await page.evaluate(() => {
      if (typeof backfillHistoricalPrecinctResultsWithCountyFallback !== 'function') return null;

      precinctCentroidsData = {
        type: 'FeatureCollection',
        features: [
          { type: 'Feature', properties: { county_nam: 'Wake', prec_id: '01-01', precinct_norm: 'WAKE - 01-01' } },
          { type: 'Feature', properties: { county_nam: 'Wake', prec_id: '01-02', precinct_norm: 'WAKE - 01-02' } }
        ]
      };
      window.precinctsData = { type: 'FeatureCollection', features: [] };

      const older = new Map([
        ['WAKE - 01-01', {
          county: 'WAKE - 01-01',
          governor_dem: 60,
          governor_rep: 40,
          governor_other: 0,
          governor_total: 100,
          governor_margin_pct: -20,
          governor_winner: 'DEMOCRAT'
        }]
      ]);
      const countyAgg = {
        WAKE: {
          year: 2020,
          county: 'Wake',
          governor_dem: 600,
          governor_rep: 400,
          governor_other: 0,
          governor_total: 1000,
          governor_dem_candidate: 'Dem',
          governor_rep_candidate: 'Rep'
        }
      };

      const filledOlder = backfillHistoricalPrecinctResultsWithCountyFallback(older, countyAgg, 'governor', 2020);
      const olderFallback = older.get('WAKE - 01-02') || null;

      const newer = new Map();
      const filledNewer = backfillHistoricalPrecinctResultsWithCountyFallback(newer, countyAgg, 'governor', 2024);

      return {
        filledOlder,
        olderFallbackScope: String(olderFallback?.__fallback_scope || ''),
        olderFallbackReason: String(olderFallback?.__fallback_reason || ''),
        olderFallbackTotal: Number(olderFallback?.governor_total || 0),
        olderFallbackWinner: String(olderFallback?.governor_winner || ''),
        filledNewer,
        newerSize: newer.size
      };
    });

    expect(snapshot).toBeTruthy();
    expect(snapshot.filledOlder).toBeGreaterThanOrEqual(1);
    expect(snapshot.olderFallbackScope).toBe('county');
    expect(snapshot.olderFallbackReason).toBe('historical_unmatched_precinct');
    expect(snapshot.olderFallbackTotal).toBe(1000);
    expect(snapshot.olderFallbackWinner).toMatch(/DEMOCRAT/i);
    expect(snapshot.filledNewer).toBe(0);
    expect(snapshot.newerSize).toBe(0);
  });

  test('precinct search selection sets yellow-highlight target and zooms in', async ({ page }) => {
    await flyToPrecinct(page, 'Wake 01-14');

    await page.waitForFunction(() => {
      try {
        if (typeof selectedPrecinctNorm === 'undefined' || typeof map === 'undefined' || !map) return false;
        const toggleText = (document.getElementById('precinct-toggle')?.textContent || '').trim();
        return /^WAKE - /i.test(String(selectedPrecinctNorm || ''))
          && Number(map.getZoom()) >= 9.8
          && (toggleText === 'Precincts On' || toggleText === 'Precincts Loading');
      } catch (_) {
        return false;
      }
    }, { timeout: APP_READY_TIMEOUT });

    const selectedState = await page.evaluate(() => {
      const selected = typeof selectedPrecinctNorm === 'undefined' ? '' : String(selectedPrecinctNorm || '');
      const zoom = (typeof map !== 'undefined' && map && typeof map.getZoom === 'function') ? Number(map.getZoom()) : 0;
      const toggleText = String(document.getElementById('precinct-toggle')?.textContent || '').trim();
      const searchValue = String(document.getElementById('county-search')?.value || '').trim();
      return { selected, zoom, searchValue, toggleText };
    });

    expect(selectedState.selected).toMatch(/^WAKE - /i);
    expect(selectedState.zoom).toBeGreaterThanOrEqual(9.8);
    expect(['Precincts On', 'Precincts Loading']).toContain(selectedState.toggleText);
    expect(selectedState.searchValue.toUpperCase()).toContain('WAKE -');
  });

  test('selecting a precinct pins precinct trend context', async ({ page }) => {
    const contestKey = await pickContestKey(page);
    expect(contestKey).toBeTruthy();

    await page.selectOption('#contestSelect', contestKey);
    await page.waitForFunction(
      (v) => document.getElementById('contestSelect')?.value === v,
      contestKey
    );

    await flyToPrecinct(page, 'Wake 01-14');
    await page.waitForFunction(() => {
      try {
        if (typeof selectedPrecinctNorm === 'undefined' || typeof map === 'undefined' || !map) return false;
        return /^WAKE - /i.test(String(selectedPrecinctNorm || '')) && Number(map.getZoom()) >= 9.8;
      } catch (_) {
        return false;
      }
    }, { timeout: APP_READY_TIMEOUT });

    await page.waitForFunction(() => {
      try {
        const pinnedMeta = (typeof voteCounterPinned !== 'undefined' && voteCounterPinned) ? voteCounterPinned.meta : null;
        const title = (document.getElementById('vote-context-title')?.textContent || '').trim();
        const caption = (document.getElementById('focus-trend-caption')?.textContent || '').trim();
        const chartText = (document.getElementById('focus-trend-chart')?.textContent || '').trim();
        const trendUpdated = /Loading trend history|Trend at a glance|No historical trend data available|Failed to load trend history/i.test(chartText);
        return !!(pinnedMeta && pinnedMeta.kind === 'precinct' && /^Selected:/i.test(title) && /WAKE -/i.test(caption) && trendUpdated);
      } catch (_) {
        return false;
      }
    }, { timeout: APP_READY_TIMEOUT });

    const pinnedSnapshot = await page.evaluate(() => {
      const pinnedMeta = (typeof voteCounterPinned !== 'undefined' && voteCounterPinned) ? voteCounterPinned.meta : null;
      return {
        kind: pinnedMeta?.kind || '',
        precinctNorm: String(pinnedMeta?.precinctNorm || ''),
        caption: String(document.getElementById('focus-trend-caption')?.textContent || ''),
        title: String(document.getElementById('vote-context-title')?.textContent || '')
      };
    });

    expect(pinnedSnapshot.kind).toBe('precinct');
    expect(pinnedSnapshot.precinctNorm).toMatch(/^WAKE - /i);
    expect(pinnedSnapshot.caption).toMatch(/WAKE -/i);
    expect(pinnedSnapshot.title).toMatch(/^Selected:/i);

    await page.waitForFunction(() => {
      try {
        const chartText = String(document.getElementById('focus-trend-chart')?.textContent || '').trim();
        return /Trend at a glance|No historical trend data available|Failed to load trend history/i.test(chartText);
      } catch (_) {
        return false;
      }
    }, { timeout: APP_READY_TIMEOUT });
  });

  test('exact Wake precinct result outranks a colliding generated alias', async ({ page }) => {
    await page.selectOption('#contestSelect', 'president_2020');
    await page.waitForFunction(
      () => (
        document.getElementById('contestSelect')?.value === 'president_2020' &&
        typeof lastCompletedContestSelection !== 'undefined' &&
        lastCompletedContestSelection === 'president_2020'
      ),
      { timeout: APP_READY_TIMEOUT }
    );

    await flyToPrecinct(page, 'Wake 01-25');
    await page.waitForFunction(() => {
      try {
        const pinned = typeof voteCounterPinned !== 'undefined' ? voteCounterPinned : null;
        return pinned?.meta?.kind === 'precinct' &&
          String(pinned?.meta?.precinctNorm || '').toUpperCase() === 'WAKE - 01-25';
      } catch (_) {
        return false;
      }
    }, { timeout: APP_READY_TIMEOUT });

    const pinnedVotes = await page.evaluate(() => ({
      dem: Number(voteCounterPinned?.demVotes || 0),
      rep: Number(voteCounterPinned?.repVotes || 0),
      other: Number(voteCounterPinned?.otherVotes || 0),
      precinctNorm: String(voteCounterPinned?.meta?.precinctNorm || '')
    }));

    expect(pinnedVotes).toEqual({
      dem: 792,
      rep: 51,
      other: 10,
      precinctNorm: 'WAKE - 01-25'
    });
  });

  test('pinned precinct side trend stays in sync after contest switch', async ({ page }) => {
    const firstContestKey = await pickContestKey(page);
    expect(firstContestKey).toBeTruthy();

    await page.selectOption('#contestSelect', firstContestKey);
    await page.waitForFunction(
      (v) => document.getElementById('contestSelect')?.value === v,
      firstContestKey
    );

    await flyToPrecinct(page, 'Wake 01-14');
    await page.waitForFunction(() => {
      try {
        if (typeof selectedPrecinctNorm === 'undefined' || typeof map === 'undefined' || !map) return false;
        return /^WAKE - /i.test(String(selectedPrecinctNorm || '')) && Number(map.getZoom()) >= 9.8;
      } catch (_) {
        return false;
      }
    }, { timeout: APP_READY_TIMEOUT });

    await page.waitForFunction(() => {
      try {
        const pinnedMeta = (typeof voteCounterPinned !== 'undefined' && voteCounterPinned) ? voteCounterPinned.meta : null;
        const title = (document.getElementById('vote-context-title')?.textContent || '').trim();
        const caption = (document.getElementById('focus-trend-caption')?.textContent || '').trim();
        return !!(pinnedMeta && pinnedMeta.kind === 'precinct' && /^Selected:/i.test(title) && /WAKE -/i.test(caption));
      } catch (_) {
        return false;
      }
    }, { timeout: APP_READY_TIMEOUT });

    const secondContestKey = await page.evaluate((current) => {
      const sel = document.getElementById('contestSelect');
      const values = Array.from(sel?.options || [])
        .map((opt) => (opt && opt.value ? String(opt.value).trim() : ''))
        .filter(Boolean);
      const preferred = [
        'governor_2024',
        'president_2024',
        'us_senate_2022',
        'attorney_general_2024'
      ];
      for (const target of preferred) {
        const hit = values.find((v) => v === target && v !== current);
        if (hit) return hit;
      }
      return values.find((v) => v !== current) || '';
    }, firstContestKey);
    expect(secondContestKey).toBeTruthy();

    await page.selectOption('#contestSelect', secondContestKey);
    await page.waitForFunction(
      (v) => document.getElementById('contestSelect')?.value === v,
      secondContestKey
    );

    const splitAt = secondContestKey.lastIndexOf('_');
    const expectedType = secondContestKey.slice(0, splitAt);
    const expectedYear = Number(secondContestKey.slice(splitAt + 1));

    await page.waitForFunction(({ expectedType, expectedYear }) => {
      try {
        const pinned = (typeof voteCounterPinned !== 'undefined' && voteCounterPinned) ? voteCounterPinned : null;
        const meta = pinned?.meta || null;
        if (!meta || meta.kind !== 'precinct') return false;
        if (String(meta.contestType || '') !== String(expectedType || '')) return false;
        if (Number(meta.year) !== Number(expectedYear)) return false;
        const subtitle = String(document.getElementById('vote-context-sub')?.textContent || '').trim();
        const chartText = String(document.getElementById('focus-trend-chart')?.textContent || '').trim();
        return subtitle.includes(String(expectedYear)) && /Trend at a glance|No historical trend data available|Failed to load trend history/i.test(chartText);
      } catch (_) {
        return false;
      }
    }, { expectedType, expectedYear }, { timeout: APP_READY_TIMEOUT });
  });

  test('county trajectory card uses scoped tone classes, edge-case labels, and census context', async ({ page }) => {
    const contestKey = await pickContestKey(page);
    expect(contestKey).toBeTruthy();

    await page.selectOption('#contestSelect', contestKey);
    await page.waitForFunction(
      (v) => document.getElementById('contestSelect')?.value === v,
      contestKey
    );

    await page.evaluate(() => {
      showCountyDetails('Wake');
    });

    await page.waitForSelector('.focus-trajectory', { timeout: APP_READY_TIMEOUT });

    const statusText = (await page.locator('.focus-trajectory-status').textContent() || '').trim();
    expect(statusText).toMatch(/(?:Durable|Reinforcing|Emerging|Realigned)\s+(?:Democratic|Republican)\s+(?:Stronghold|Lean|Edge|Tilt)|Battleground/i);
    expect(statusText).not.toMatch(/Softening|On the Cusp|Toss-Up \(Balanced\)/i);
    await expect(page.locator('.focus-trajectory-strength')).toHaveCount(0);

    const labels = await page.locator('.focus-trajectory-label').allTextContents();
    expect(labels).toContain('Latest Result');
    expect(labels).toContain('Recent Shift');
    expect(labels).toContain('Long-Term Trend');

    await expect(page.locator('.focus-census-insight')).toContainText('County Census Insight');
    await expect(page.locator('.focus-census-insight')).toContainText(/Population up|Population down|Population roughly flat|Urban anchor/i);
    await expect(page.locator('.focus-census-insight')).toContainText(/2025 estimate|2024 to 2025|statewide/i);

    const censusSnapshot = await page.evaluate(() => {
      const context = typeof getNcCensusContext === 'function' ? getNcCensusContext('WAKE') : null;
      const html = context && typeof renderCensusContextHTML === 'function'
        ? renderCensusContextHTML(context)
        : '';
      return {
        title: String(context?.title || ''),
        signal: String(context?.signalLabel || ''),
        pattern: String(context?.patternLabel || ''),
        source: String(context?.sourceNote || ''),
        html
      };
    });
    expect(censusSnapshot.title).toBe('Census Context');
    expect(censusSnapshot.signal).toMatch(/since 2020/i);
    expect(censusSnapshot.pattern).toBeTruthy();
    expect(censusSnapshot.source).toMatch(/Vintage 2025/i);
    expect(censusSnapshot.html).toContain('Population signal');
    expect(censusSnapshot.html).toContain('Growth pattern');
    expect(censusSnapshot.html).toContain('Why it matters');

    const emergingEdgeSnapshot = await page.evaluate(() => {
      if (typeof classifyCountyTrajectory !== 'function') return null;
      return classifyCountyTrajectory([
        { year: 2008, winner: 'DEM', margin_pct: 7.2 },
        { year: 2020, winner: 'REP', margin_pct: 1.6 },
        { year: 2024, winner: 'REP', margin_pct: 4.4 }
      ]);
    });
    expect(emergingEdgeSnapshot?.status).toMatch(/Emerging Republican Edge/i);

    const emergingTiltSnapshot = await page.evaluate(() => {
      if (typeof classifyCountyTrajectory !== 'function') return null;
      return classifyCountyTrajectory([
        { year: 2008, winner: 'DEM', margin_pct: 6.4 },
        { year: 2020, winner: 'REP', margin_pct: 0.9 },
        { year: 2024, winner: 'REP', margin_pct: 3.1 }
      ]);
    });
    expect(emergingTiltSnapshot?.status).toMatch(/Emerging Republican Tilt/i);

    const rawToneClasses = await page.evaluate(() => {
      return Array.from(document.querySelectorAll('.focus-trajectory *'))
        .flatMap((el) => Array.from(el.classList || []))
        .filter((cls) => ['dem', 'rep', 'competitive', 'neutral', 'latest', 'shift'].includes(cls));
    });

    expect(rawToneClasses).toEqual([]);
  });

  test.skip('legacy 2026 modeled Senate and Supreme Court contests synthesize county and district slices', async ({ page }) => {
    await page.waitForFunction(() => {
      const sel = document.getElementById('contestSelect');
      const values = Array.from(sel?.options || [])
        .map((opt) => (opt && opt.value ? String(opt.value).trim() : ''))
        .filter(Boolean);
      return values.includes('us_senate_model_2026') && values.includes('nc_supreme_court_model_2026');
    }, { timeout: APP_READY_TIMEOUT });

    const modeledSnapshot = await page.evaluate(async () => {
      const sel = document.getElementById('contestSelect');
      const options = Array.from(sel?.options || []).reduce((acc, opt) => {
        const value = opt && opt.value ? String(opt.value).trim() : '';
        if (value) acc[value] = String(opt.textContent || '').trim();
        return acc;
      }, {});

      const senateRows = await loadContestSlice('us_senate_model', 2026);
      const courtRows = await loadContestSlice('nc_supreme_court_model', 2026);
      const senateDistrictNode = await loadDistrictSlice('congressional', 'us_senate_model', 2026);
      const senateStateHouseNode = await loadDistrictSlice('state_house', 'us_senate_model', 2026);
      const courtDistrictNode = await loadDistrictSlice('congressional', 'nc_supreme_court_model', 2026);
      const senateDefinition = getModeledContestDefinition('us_senate_model', 2026);
      const candidateStrengthTotal = (name) => Object.values(senateDefinition?.candidateStatewideStrengthComponentsPts?.[name] || {})
        .reduce((sum, value) => sum + Number(value || 0), 0);
      const ruralCooperBoost = Number(senateDefinition?.candidateCountyTypeBoostsPts?.['Roy Cooper']?.rural);
      const senateCountyOfficial = senateRows.reduce((counties, row) => {
        const county = String(row?.county || '').toUpperCase().split(' - ')[0].trim();
        if (!county) return counties;
        const totals = counties[county] || { dem: 0, rep: 0, total: 0 };
        totals.dem += Number(row?.us_senate_model_dem || 0);
        totals.rep += Number(row?.us_senate_model_rep || 0);
        totals.total += Number(row?.us_senate_model_total || 0);
        counties[county] = totals;
        return counties;
      }, {});
      const senateOfficial = senateCountyOfficial;
      const countyModeledRow = (county) => senateRows.find(
        row => String(row?.county || '').toUpperCase().split(' - ')[0].trim() === county
      ) || null;
      const nashModeledRow = countyModeledRow('NASH');
      const wilsonModeledRow = countyModeledRow('WILSON');
      const wataugaModeledRow = countyModeledRow('WATAUGA');
      const gastonModeledRow = countyModeledRow('GASTON');
      const buncombeCountyOfficial = senateCountyOfficial.BUNCOMBE || null;
      const ansonCountyOfficial = senateCountyOfficial.ANSON || null;
      const alamanceCountyOfficial = senateCountyOfficial.ALAMANCE || null;
      const cabarrusCountyOfficial = senateCountyOfficial.CABARRUS || null;
      const cumberlandCountyOfficial = senateCountyOfficial.CUMBERLAND || null;
      const granvilleCountyOfficial = senateCountyOfficial.GRANVILLE || null;
      const guilfordCountyOfficial = senateCountyOfficial.GUILFORD || null;
      const northamptonCountyOfficial = senateCountyOfficial.NORTHAMPTON || null;
      const pittCountyOfficial = senateCountyOfficial.PITT || null;
      const wataugaCountyOfficial = senateCountyOfficial.WATAUGA || null;
      const hokeCountyOfficial = senateCountyOfficial.HOKE || null;
      const harnettCountyOfficial = senateCountyOfficial.HARNETT || null;
      const hokeOfficial = senateOfficial.HOKE || null;
      const hokeUnderlying = senateRows
        .filter(row => String(row?.county || '').toUpperCase().startsWith('HOKE'))
        .reduce((acc, row) => {
          acc.dem += Number(row?.us_senate_model_dem || 0);
          acc.rep += Number(row?.us_senate_model_rep || 0);
          acc.total += Number(row?.us_senate_model_total || 0);
          return acc;
        }, { dem: 0, rep: 0, total: 0 });
      const margin = (totals) => Number(totals?.total || totals?.total_votes || 0) > 0
        ? ((Number(totals?.rep || totals?.rep_votes || 0) - Number(totals?.dem || totals?.dem_votes || 0)) / Number(totals?.total || totals?.total_votes || 0)) * 100
        : 0;
      const aggregate = (rows) => Object.values(rows || {}).reduce((sum, row) => {
        sum.dem += Number(row?.dem || row?.dem_votes || 0);
        sum.rep += Number(row?.rep || row?.rep_votes || 0);
        sum.total += Number(row?.total || row?.total_votes || 0);
        return sum;
      }, { dem: 0, rep: 0, total: 0 });
      // Match the live statewide panel: (R−D)/total including other (post-clamp backend).
      const uiSignedMargin = (totals) => Number(totals?.total || 0) > 0
        ? ((Number(totals.rep) - Number(totals.dem)) / Number(totals.total)) * 100
        : 0;
      const withImpliedTotal = (totals) => {
        const dem = Number(totals?.dem || 0);
        const rep = Number(totals?.rep || 0);
        const total = Number(totals?.total || 0);
        return { dem, rep, total: total > 0 ? total : (dem + rep) };
      };
      const senateStatewideUiMargin = uiSignedMargin(withImpliedTotal(aggregate(senateCountyOfficial)));
      const senatePrecinctUiMargin = uiSignedMargin(withImpliedTotal(senateRows.reduce((sum, row) => {
        sum.dem += Number(row?.us_senate_model_dem || 0);
        sum.rep += Number(row?.us_senate_model_rep || 0);
        sum.total += Number(row?.us_senate_model_total || 0);
        return sum;
      }, { dem: 0, rep: 0, total: 0 })));
      const senateDistrictUiMargin = uiSignedMargin(withImpliedTotal(aggregate(senateDistrictNode?.general?.results)));
      const senateStateHouseUiMargin = uiSignedMargin(withImpliedTotal(aggregate(senateStateHouseNode?.general?.results)));
      const senateStateHouseResults = senateStateHouseNode?.general?.results || {};
      const senateStateHouseSeats = Object.values(senateStateHouseResults).reduce((seats, row) => {
        const signed = margin(row);
        if (signed > 0) seats.rep += 1;
        else if (signed < 0) seats.dem += 1;
        else seats.tie += 1;
        return seats;
      }, { dem: 0, rep: 0, tie: 0 });
      const senateStateHouseSignedMarginsMatchWinners = Object.values(senateStateHouseResults).every(row => {
        const signed = Number(row?.margin_pct);
        const winner = String(row?.winner || '').toUpperCase();
        return (winner === 'DEM' && signed < 0)
          || (winner === 'REP' && signed > 0)
          || (winner === 'TIE' && signed === 0);
      });

      return {
        senateOptionText: options.us_senate_model_2026 || '',
        courtOptionText: options.nc_supreme_court_model_2026 || '',
        senateRows: senateRows.length,
        senateCountyRows: Object.keys(senateCountyOfficial).length,
        courtRows: courtRows.length,
        senateOfficialCount: Object.keys(senateOfficial).length,
        nashCountyOfficialMargin: margin(senateCountyOfficial.NASH),
        nashLocalCandidateEffect: Number(nashModeledRow?.__model_candidate_effect_local_d_pts),
        wilsonCountyOfficialMargin: margin(senateCountyOfficial.WILSON),
        wilsonLocalCandidateEffect: Number(wilsonModeledRow?.__model_candidate_effect_local_d_pts),
        wataugaLocalCandidateEffect: Number(wataugaModeledRow?.__model_candidate_effect_local_d_pts),
        gastonLocalCandidateEffect: Number(gastonModeledRow?.__model_candidate_effect_local_d_pts),
        buncombeCountyOfficialMargin: margin(buncombeCountyOfficial),
        ansonCountyOfficialMargin: margin(ansonCountyOfficial),
        alamanceCountyOfficialMargin: margin(alamanceCountyOfficial),
        cabarrusCountyOfficialMargin: margin(cabarrusCountyOfficial),
        cumberlandCountyOfficialMargin: margin(cumberlandCountyOfficial),
        granvilleCountyOfficialMargin: margin(granvilleCountyOfficial),
        guilfordCountyOfficialMargin: margin(guilfordCountyOfficial),
        northamptonCountyOfficialMargin: margin(northamptonCountyOfficial),
        pittCountyOfficialMargin: margin(pittCountyOfficial),
        wataugaCountyOfficialMargin: margin(wataugaCountyOfficial),
        cooperStatewideStrength: candidateStrengthTotal('Roy Cooper'),
        whatleyStatewideStrength: candidateStrengthTotal('Michael Whatley'),
        districtCandidateStrengthNetDem: candidateStrengthTotal('Roy Cooper') - candidateStrengthTotal('Michael Whatley'),
        ruralCooperBoost,
        countiesWithRuralCooperBoost: senateRows.filter(row => Number(row?.__model_candidate_effect_county_type_d_pts) > 0).length,
        realignedSpecialCounties: Array.from(senateDefinition?.candidateBonusRealignedFormerDemFederalCounties || []),
        anomalySpecialCounties: Array.from(senateDefinition?.anomalyClampCounties || []),
        urbanConsensusGuardrailEnabled: !!senateDefinition?.senateUrbanAnchorConsensusGuardrailEnabled,
        urbanConsensusGuardrailMaxMargin: Number(senateDefinition?.senateUrbanAnchorConsensusMaxMarginPts),
        urbanMinDemOverPres: Number(senateDefinition?.senateUrbanMinDemOverPresPts),
        urbanMinDemOverSenate2022: Number(senateDefinition?.senateUrbanMinDemOverSenate2022Pts),
        chathamMinDemOverPres: Number(senateDefinition?.senateMetroAdjacentMinDemOverPresByCountyPts?.CHATHAM),
        granvilleMinDemOverPres: Number(senateDefinition?.senateMetroAdjacentMinDemOverPresByCountyPts?.GRANVILLE),
        wataugaFinalTarget: Number(senateDefinition?.senateFinalTargetMarginByCountyPts?.WATAUGA),
        reconcilePrecinctCountyTargets: !!senateDefinition?.senateReconcilePrecinctsToCountyTargets,
        urbanReferenceWake: Number(senateDefinition?.senateUrbanReferenceMaxMarginByCountyPts?.WAKE),
        urbanReferenceMecklenburg: Number(senateDefinition?.senateUrbanReferenceMaxMarginByCountyPts?.MECKLENBURG),
        urbanReferenceGuilford: Number(senateDefinition?.senateUrbanReferenceMaxMarginByCountyPts?.GUILFORD),
        urbanReferenceCumberland: Number(senateDefinition?.senateUrbanReferenceMaxMarginByCountyPts?.CUMBERLAND),
        turnoutWeightUrban: Number(senateDefinition?.senateStatewideTurnoutWeightByCountyType?.urban),
        turnoutWeightSuburban: Number(senateDefinition?.senateStatewideTurnoutWeightByCountyType?.suburban),
        turnoutWeightRural: Number(senateDefinition?.senateStatewideTurnoutWeightByCountyType?.rural),
        ruralMaxOverPres: Number(senateDefinition?.senateRuralMaxOverPresPts),
        robesonOverPresCap: Number(senateDefinition?.senateMaxOverPresRobesonCapPts),
        bladenOverPresCap: Number(senateDefinition?.senateMaxOverPresBladenCapPts),
        scotlandOverPresCap: Number(senateDefinition?.senateMaxOverPresScotlandCapPts),
        hokeCountyOfficialMargin: margin(hokeCountyOfficial),
        harnettCountyOfficialMargin: margin(harnettCountyOfficial),
        hokeOfficialMargin: margin(hokeOfficial),
        hokeUnderlyingMargin: margin(hokeUnderlying),
        senateDemCandidate: String(senateRows[0]?.us_senate_model_dem_candidate || ''),
        senateRepCandidate: String(senateRows[0]?.us_senate_model_rep_candidate || ''),
        courtDemCandidate: String(courtRows[0]?.nc_supreme_court_model_dem_candidate || ''),
        courtRepCandidate: String(courtRows[0]?.nc_supreme_court_model_rep_candidate || ''),
        senateDistricts: Object.keys(senateDistrictNode?.general?.results || {}).length,
        senateDistrictCandidateStrengthNetDem: Number(senateDistrictNode?.meta?.model_candidate_strength_net_dem_pts),
        senateDistrictStatewideAlignment: Number(senateDistrictNode?.meta?.model_statewide_alignment_pts),
        senateStateHouseSource: String(senateStateHouseNode?.meta?.source || ''),
        senateStateHouseCoverage: Number(senateStateHouseNode?.meta?.match_coverage_pct),
        senateStateHouseDistricts: Object.keys(senateStateHouseResults).length,
        senateStateHouseSeats,
        senateStateHouseSignedMarginsMatchWinners,
        senateStatewideUiMargin,
        senatePrecinctUiMargin,
        senateDistrictUiMargin,
        senateStateHouseUiMargin,
        courtDistricts: Object.keys(courtDistrictNode?.general?.results || {}).length
      };
    });

    expect(modeledSnapshot.senateOptionText).toBe('US Senate (2026) model');
    expect(modeledSnapshot.courtOptionText).toBe('Supreme Court Associate Justice Seat 1 (2026) Model');
    expect(modeledSnapshot.senateRows).toBeGreaterThan(2000);
    expect(modeledSnapshot.senateCountyRows).toBe(100);
    expect(modeledSnapshot.courtRows).toBeGreaterThan(2000);
    expect(modeledSnapshot.senateOfficialCount).toBe(100);
    expect(modeledSnapshot.nashCountyOfficialMargin).toBeLessThan(0);
    expect(modeledSnapshot.nashCountyOfficialMargin).toBeGreaterThan(-6);
    // Local boosts are multiplied by the model's 0.80 candidate-bonus scale.
    expect(modeledSnapshot.nashLocalCandidateEffect).toBeCloseTo(6.95 * 0.80, 2);
    expect(modeledSnapshot.wilsonCountyOfficialMargin).toBeLessThan(0);
    expect(modeledSnapshot.wilsonCountyOfficialMargin).toBeGreaterThan(-6);
    expect(modeledSnapshot.wilsonLocalCandidateEffect).toBeCloseTo(5.50 * 0.80, 2);
    expect(modeledSnapshot.wataugaLocalCandidateEffect).toBeCloseTo(0.60, 2);
    expect(modeledSnapshot.gastonLocalCandidateEffect).toBeCloseTo(1.60 * 0.80, 2);
    expect(modeledSnapshot.buncombeCountyOfficialMargin).toBeLessThan(-15);
    expect(modeledSnapshot.ansonCountyOfficialMargin).toBeGreaterThan(3);
    expect(modeledSnapshot.ansonCountyOfficialMargin).toBeLessThan(5);
    expect(modeledSnapshot.alamanceCountyOfficialMargin).toBeGreaterThan(5);
    expect(modeledSnapshot.alamanceCountyOfficialMargin).toBeLessThan(7);
    expect(modeledSnapshot.cabarrusCountyOfficialMargin).toBeGreaterThan(5);
    expect(modeledSnapshot.cabarrusCountyOfficialMargin).toBeLessThan(6);
    expect(modeledSnapshot.cumberlandCountyOfficialMargin).toBeLessThan(-5);
    expect(modeledSnapshot.granvilleCountyOfficialMargin).toBeGreaterThan(8);
    expect(modeledSnapshot.granvilleCountyOfficialMargin).toBeLessThan(10);
    expect(modeledSnapshot.guilfordCountyOfficialMargin).toBeLessThan(-23);
    expect(modeledSnapshot.guilfordCountyOfficialMargin).toBeGreaterThan(-26);
    expect(modeledSnapshot.northamptonCountyOfficialMargin).toBeLessThan(-14);
    expect(modeledSnapshot.pittCountyOfficialMargin).toBeLessThan(-6);
    expect(modeledSnapshot.wataugaCountyOfficialMargin).toBeGreaterThan(-8);
    expect(modeledSnapshot.wataugaCountyOfficialMargin).toBeLessThan(-6);
    expect(modeledSnapshot.cooperStatewideStrength).toBeCloseTo(1.90, 2);
    expect(modeledSnapshot.whatleyStatewideStrength).toBeCloseTo(0.55, 2);
    expect(modeledSnapshot.districtCandidateStrengthNetDem).toBeCloseTo(1.35, 2);
    expect(modeledSnapshot.ruralCooperBoost).toBeCloseTo(0.45, 2);
    expect(modeledSnapshot.countiesWithRuralCooperBoost).toBeGreaterThan(0);
    expect(modeledSnapshot.realignedSpecialCounties).toEqual(['ROBESON', 'BLADEN', 'SCOTLAND']);
    expect(modeledSnapshot.anomalySpecialCounties).toEqual(['ROBESON', 'BLADEN', 'SCOTLAND']);
    expect(modeledSnapshot.urbanConsensusGuardrailEnabled).toBe(true);
    expect(modeledSnapshot.urbanConsensusGuardrailMaxMargin).toBeCloseTo(-0.50, 2);
    expect(modeledSnapshot.urbanMinDemOverPres).toBeCloseTo(0.25, 2);
    expect(modeledSnapshot.urbanMinDemOverSenate2022).toBeCloseTo(0.35, 2);
    expect(modeledSnapshot.chathamMinDemOverPres).toBeCloseTo(2.00, 2);
    expect(modeledSnapshot.granvilleMinDemOverPres).toBeCloseTo(0.75, 2);
    expect(modeledSnapshot.wataugaFinalTarget).toBeCloseTo(-6.75, 2);
    expect(modeledSnapshot.reconcilePrecinctCountyTargets).toBe(true);
    expect(modeledSnapshot.urbanReferenceWake).toBeCloseTo(-26.43, 2);
    expect(modeledSnapshot.urbanReferenceMecklenburg).toBeCloseTo(-35.31, 2);
    expect(modeledSnapshot.urbanReferenceGuilford).toBeCloseTo(-24.00, 2);
    expect(modeledSnapshot.urbanReferenceCumberland).toBeCloseTo(-14.66, 2);
    expect(modeledSnapshot.turnoutWeightUrban).toBeCloseTo(0.775, 3);
    expect(modeledSnapshot.turnoutWeightSuburban).toBeCloseTo(0.934, 3);
    expect(modeledSnapshot.turnoutWeightRural).toBeCloseTo(1.345, 3);
    expect(modeledSnapshot.ruralMaxOverPres).toBeCloseTo(4.00, 2);
    expect(modeledSnapshot.robesonOverPresCap).toBeCloseTo(-0.75, 2);
    expect(modeledSnapshot.bladenOverPresCap).toBeCloseTo(-0.50, 2);
    expect(modeledSnapshot.scotlandOverPresCap).toBeCloseTo(-0.25, 2);
    // Hoke stays Dem on the official county path; underlying can move with statewide recenter.
    expect(modeledSnapshot.hokeCountyOfficialMargin).toBeLessThan(0);
    expect(modeledSnapshot.hokeCountyOfficialMargin).toBeLessThan(-8);
    expect(modeledSnapshot.hokeCountyOfficialMargin).toBeGreaterThan(-10);
    expect(modeledSnapshot.harnettCountyOfficialMargin).toBeGreaterThan(23);
    expect(modeledSnapshot.harnettCountyOfficialMargin).toBeLessThan(25);
    expect(modeledSnapshot.hokeOfficialMargin).toBeLessThan(0);
    expect(Math.abs(modeledSnapshot.hokeCountyOfficialMargin - modeledSnapshot.hokeOfficialMargin)).toBeLessThan(0.25);
    expect(modeledSnapshot.senateDemCandidate).toBe('Roy Cooper');
    expect(modeledSnapshot.senateRepCandidate).toBe('Michael Whatley');
    expect(modeledSnapshot.courtDemCandidate).toBe('Anita Earls');
    expect(modeledSnapshot.courtRepCandidate).toBe('Sarah Stevens');
    expect(modeledSnapshot.senateDistricts).toBeGreaterThan(0);
    expect(modeledSnapshot.senateDistrictCandidateStrengthNetDem).toBeCloseTo(1.35, 2);
    expect(modeledSnapshot.senateDistrictStatewideAlignment).toBeCloseTo(1.09, 2);
    expect(modeledSnapshot.senateStateHouseSource).toBe('modeled_precinct_crosswalk');
    expect(modeledSnapshot.senateStateHouseCoverage).toBeGreaterThan(99.99);
    expect(modeledSnapshot.senateStateHouseDistricts).toBe(120);
    expect(modeledSnapshot.senateStateHouseSeats).toEqual({ dem: 58, rep: 62, tie: 0 });
    expect(modeledSnapshot.senateStateHouseSignedMarginsMatchWinners).toBe(true);
    // Turnout composition restores an R+1.5–1.9 topline without changing county margins.
    expect(modeledSnapshot.senateStatewideUiMargin).toBeGreaterThan(1.50);
    expect(modeledSnapshot.senateStatewideUiMargin).toBeLessThan(1.90);
    expect(modeledSnapshot.senatePrecinctUiMargin).toBeGreaterThan(1.50);
    expect(modeledSnapshot.senatePrecinctUiMargin).toBeLessThan(1.90);
    expect(Math.abs(modeledSnapshot.senateDistrictUiMargin - modeledSnapshot.senatePrecinctUiMargin)).toBeLessThan(0.12);
    expect(Math.abs(modeledSnapshot.senateStateHouseUiMargin - modeledSnapshot.senatePrecinctUiMargin)).toBeLessThan(0.02);
    expect(modeledSnapshot.courtDistricts).toBeGreaterThan(0);

    await page.selectOption('#contestSelect', 'us_senate_model_2026');
    await page.waitForFunction(
      (v) => document.getElementById('contestSelect')?.value === v,
      'us_senate_model_2026'
    );
    await expect(page.locator('#context-contest')).toContainText('US Senate (2026) model');
  });

  test('2026 official contests replace legacy modeled dropdown entries', async ({ page }) => {
    await page.waitForFunction(() => {
      const values = Array.from(document.getElementById('contestSelect')?.options || [])
        .map((option) => String(option?.value || '').trim());
      return values.includes('us_senate_2026')
        && values.includes('nc_supreme_court_associate_justice_seat_01_2026')
        && values.includes('nc_court_of_appeals_judge_seat_01_2026');
    }, { timeout: APP_READY_TIMEOUT });

    const options = await page.locator('#contestSelect option').evaluateAll((nodes) => (
      Object.fromEntries(nodes.map((node) => [node.value, node.textContent?.trim() || '']))
    ));
    expect(options.us_senate_model_2026).toBeUndefined();
    expect(options.nc_supreme_court_model_2026).toBeUndefined();
    expect(options.us_senate_2026).toContain('2026');
    expect(options.nc_supreme_court_associate_justice_seat_01_2026).toContain('2026');
    expect(options.nc_court_of_appeals_judge_seat_01_2026).toContain('2026');
  });

  test('2026 State House uses chamber leaders as statewide candidate labels', async ({ page }) => {
    const candidates = await page.evaluate(() => legislativeLeaderCandidateOverrides('state_house', 2026));
    expect(candidates).toEqual({
      demCandidate: 'Speaker Robert Reives',
      repCandidate: 'Minority Leader Destin Hall'
    });
    const source = fs.readFileSync(path.join(repoRoot, 'index.html'), 'utf8');
    expect(source).not.toContain('legislativeMinimizedContextOverride');
  });

  test('HD-51 focus panel and hover result row name its unaffiliated candidate', async ({ page }) => {
    const row = JSON.parse(fs.readFileSync(
      path.join(repoRoot, 'data/district_contests_2024_lines/state_house_state_house_2026.json'), 'utf8'
    )).general.results['51'];
    await page.evaluate((result) => {
      pinVoteCounterState(
        'Selected: State House District 51',
        '2026 State House',
        result.dem_votes,
        result.rep_votes,
        result.other_votes,
        {
          kind: 'district', scope: 'state_house', districtNum: 51, contestType: 'state_house', year: 2026,
          winner: result.winner, winnerCandidate: result.winner_candidate, winnerParty: result.winner_party,
          winnerMarginVotes: result.winner_margin_votes, winnerMarginPct: result.winner_margin_pct,
          otherWinnerSoleCandidate: result.winner_votes === result.other_votes
        },
        { demCandidate: result.dem_candidate, repCandidate: result.rep_candidate }
      );
    }, row);
    await expect(page.locator('#focus-winner')).toHaveText('April Montgomery (UNA)');
    await expect(page.locator('#other-label')).toHaveText('April Montgomery (UNA)');
    await expect(page.locator('#focus-margin')).toHaveText('Montgomery +1.50%');
    await expect(page.locator('#vote-lead')).toHaveText('Montgomery +1.50%');
    await expect(page.locator('#focus-bar-label-dem')).toHaveText('No Democratic Candidate 0.00%');
    await expect(page.locator('#focus-bar-label-mid')).toHaveText('Montgomery 50.75%');
    const hoverLabels = await page.evaluate((result) => {
      const container = document.createElement('div');
      container.innerHTML = buildVotehubResultsTooltip({
        title: 'HD-51', demName: result.dem_candidate, repName: result.rep_candidate,
        otherName: result.winner_candidate, otherPartyLabel: 'Unaffiliated',
        demVotes: result.dem_votes, repVotes: result.rep_votes, otherVotes: result.other_votes,
        winnerName: 'Montgomery', winnerParty: 'other', marginPct: result.winner_margin_pct,
        winnerLineText: 'Montgomery +1.50%', winnerRawLeadText: '413 votes', showWinnerLine: true
      });
      return {
        headline: container.querySelector('.vhr-winner-name')?.textContent,
        otherRow: container.querySelector('.vhr-row.other .vhr-name')?.textContent
      };
    }, row);
    expect(hoverLabels).toEqual({
      headline: 'Montgomery +1.50%',
      otherRow: 'April Montgomery (Unaffiliated)'
    });
  });

  test('2026 State Senate labels its incoming leaders without changing historical labels', async ({ page }) => {
    const labels = await page.evaluate(() => ({
      current: legislativeLeaderCandidateOverrides('state_senate', 2026),
      historical: legislativeLeaderCandidateOverrides('state_senate', 2024)
    }));
    expect(labels.current).toEqual({
      demCandidate: 'Minority Leader Sydney Batch',
      repCandidate: 'President Pro Tem nominee Todd Johnson'
    });
    expect(labels.historical).toEqual({
      demCandidate: 'Senate Democrats',
      repCandidate: 'Phil Berger'
    });
  });

  test('story snapshot exports include selected layout variant in filename', async ({ page }) => {
    await page.evaluate(() => {
      const png1x1 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADElEQVR4nGNgYGAAAAAEAAGjChXjAAAAAElFTkSuQmCC';
      HTMLCanvasElement.prototype.toDataURL = function toDataURLMock() {
        return `data:image/png;base64,${png1x1}`;
      };
    });

    for (const variant of ['balanced', 'instagram', 'tiktok']) {
      await page.selectOption('#snapshot-variant', variant);
      const downloadPromise = page.waitForEvent('download');
      await page.click('#snapshot-share-btn');
      const download = await downloadPromise;
      expect(download.suggestedFilename()).toContain(`-${variant}-`);
    }
  });
});
