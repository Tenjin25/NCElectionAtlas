const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const readJson = (...parts) => JSON.parse(fs.readFileSync(path.join(root, ...parts), 'utf8'));
const source = readJson('data', 'contests', 'us_senate_2026.json');
const plan2024 = readJson('data', 'district_contests_2024_lines', 'congressional_us_senate_2026.json');
const plan2026 = readJson('data', 'district_contests_2026_lines', 'congressional_us_senate_2026.json');
const buckets = ['dem_votes', 'rep_votes', 'other_votes'];
const changed = new Set(['1', '3']);
const districtIds = Array.from({ length: 14 }, (_, index) => String(index + 1));

function sumVotes(results, districts, bucket) {
  return districts.reduce((sum, district) => sum + results[district][bucket], 0);
}

test('2026 Senate district totals conserve every party vote on both congressional plans', () => {
  const sourceTotals = Object.fromEntries(buckets.map(bucket => [
    bucket,
    source.rows.reduce((sum, row) => sum + row[bucket], 0)
  ]));

  for (const [label, plan] of [['2024', plan2024], ['2026', plan2026]]) {
    const results = plan.general.results;
    assert.deepEqual(Object.keys(results).sort((a, b) => Number(a) - Number(b)), districtIds, `${label} district IDs`);
    for (const bucket of buckets) {
      assert.equal(sumVotes(results, districtIds, bucket), sourceTotals[bucket], `${label} ${bucket}`);
      assert.equal(plan.meta[bucket], sourceTotals[bucket], `${label} metadata ${bucket}`);
    }
    for (const district of districtIds) {
      const row = results[district];
      assert.equal(row.total_votes, buckets.reduce((sum, bucket) => sum + row[bucket], 0), `${label} CD-${district} total`);
    }
  }
});

test('the 12 unchanged congressional districts have identical Senate results', () => {
  const unchanged = districtIds.filter(district => !changed.has(district));
  assert.equal(unchanged.length, 12);
  for (const district of unchanged) {
    assert.deepEqual(plan2026.general.results[district], plan2024.general.results[district], `CD-${district}`);
  }
});

test('CD-01 and CD-03 conserve their combined Senate votes between plans', () => {
  const districts = [...changed];
  for (const bucket of buckets) {
    assert.equal(
      sumVotes(plan2026.general.results, districts, bucket),
      sumVotes(plan2024.general.results, districts, bucket),
      bucket
    );
  }
});

test('the 2026 statewide slices use exact county sums for whole-county legislative districts', () => {
  const counties = new Map(readJson('data', 'census', 'tl_2020_37_county20.geojson').features
    .filter(({ properties }) => properties.STATEFP20 === '37')
    .map(({ properties }) => [properties.COUNTYFP20, properties.NAME20.toUpperCase()]));
  const contests = [
    'us_senate',
    'nc_supreme_court_associate_justice_seat_01',
    'nc_court_of_appeals_judge_seat_01',
    'nc_court_of_appeals_judge_seat_02',
    'nc_court_of_appeals_judge_seat_03',
  ].map(contest => [contest, readJson('data', 'contests', `${contest}_2026.json`).county_totals]);

  for (const year of [2022, 2024]) {
    const directory = year === 2022 ? 'district_contests' : 'district_contests_2024_lines';
    for (const scope of ['state_house', 'state_senate']) {
      const assignments = fs.readFileSync(path.join(root, 'data', 'crosswalks', `block20_to_${year}_${scope}.csv`), 'utf8');
      const byCounty = new Map();
      for (const line of assignments.trimEnd().split(/\r?\n/).slice(1)) {
        const [, county, code] = line.split(',', 3);
        if (!byCounty.has(county)) byCounty.set(county, new Set());
        byCounty.get(county).add(String(Number(code)));
      }
      const byDistrict = new Map();
      for (const [county, districts] of byCounty) {
        for (const district of districts) {
          if (!byDistrict.has(district)) byDistrict.set(district, []);
          byDistrict.get(district).push(county);
        }
      }
      const wholeCountyDistricts = [...byDistrict].filter(([, members]) =>
        members.every(county => byCounty.get(county).size === 1));
      assert.equal(wholeCountyDistricts.length, scope === 'state_house' ? 13 : 14);
      for (const [contest, totals] of contests) {
        const { results } = readJson('data', directory, `${scope}_${contest}_2026.json`).general;
        for (const [district, members] of wholeCountyDistricts) {
          for (const bucket of buckets) {
            const expected = members.reduce((sum, county) => sum + totals[counties.get(county)][bucket], 0);
            assert.equal(results[district][bucket], expected, `${year} ${scope} ${district} ${contest} ${bucket}`);
          }
        }
      }
    }
  }
});

test('DRA Senate block votes conserve the certified totals in each Census county', () => {
  const { byCounty } = draVotesByCounty('NC_2026_US_Senate_DRA_blocks.csv');
  for (const { properties } of readJson('data', 'census', 'tl_2020_37_county20.geojson').features) {
    if (properties.STATEFP20 !== '37') continue;
    const county = properties.NAME20.toUpperCase();
    assert.deepEqual(byCounty.get(properties.COUNTYFP20), buckets.map(bucket => source.county_totals[county][bucket]), county);
  }
});

function draVotesByCounty(filename) {
  const byCounty = new Map();
  const geoidSet = new Set();
  const blocks = fs.readFileSync(path.join(root, 'data', 'dra', '2026', filename), 'utf8');
  for (const line of blocks.trimEnd().split(/\r?\n/).slice(1)) {
    const [geoid, total, dem, rep] = line.split(',');
    assert.match(geoid, /^37\d{13}$/);
    assert.ok(!geoidSet.has(geoid), geoid);
    geoidSet.add(geoid);
    const county = geoid.slice(2, 5);
    if (!byCounty.has(county)) byCounty.set(county, [0, 0, 0]);
    const totals = byCounty.get(county);
    totals[0] += Number(dem);
    totals[1] += Number(rep);
    totals[2] += Number(total) - Number(dem) - Number(rep);
  }
  return { byCounty, blocks: geoidSet.size };
}

test('all three 2026 amendment DRA files preserve certified For and Against votes in each county', () => {
  const { files } = readJson('data', 'dra', '2026', 'manifest.json');
  const amendments = files.filter(file => file.ballot_title);
  assert.deepEqual(amendments.map(file => file.ballot_title).sort(), [
    'CONSTITUTIONAL AMENDMENT - MAXIMUM INCOME TAX RATE OF 3.5%',
    'CONSTITUTIONAL AMENDMENT - PROPERTY TAX LEVY LIMIT',
    'CONSTITUTIONAL AMENDMENT - REQUIRE PHOTO ID FOR VOTING',
  ]);
  const counties = new Map(readJson('data', 'census', 'tl_2020_37_county20.geojson').features
    .filter(({ properties }) => properties.STATEFP20 === '37')
    .map(({ properties }) => [properties.NAME20.toUpperCase(), properties.COUNTYFP20]));
  const certified = new Map(amendments.map(file => [file.ballot_title, new Map()]));
  const results = fs.readFileSync(path.join(root, 'data', '2026', '20261103__nc__general__precinct.csv'), 'utf8');
  for (const line of results.split(/\r?\n/)) {
    if (!line.includes('CONSTITUTIONAL AMENDMENT - ')) continue;
    const match = /^([^,]+),.*,(CONSTITUTIONAL AMENDMENT - [^,]+),,,(For|Against),(\d+)$/.exec(line);
    assert.ok(match, line);
    const [, county, title, choice, votes] = match;
    const totals = certified.get(title);
    const code = counties.get(county);
    if (!totals.has(code)) totals.set(code, [0, 0, 0]);
    totals.get(code)[choice === 'For' ? 0 : 1] += Number(votes);
  }
  for (const amendment of amendments) {
    assert.deepEqual(amendment.ballot_columns, { D: 'For', R: 'Against' });
    const { byCounty, blocks } = draVotesByCounty(amendment.file);
    assert.equal(blocks, 236638);
    assert.equal(byCounty.size, 100);
    assert.deepEqual(byCounty, certified.get(amendment.ballot_title), amendment.file);
    const [D, R, O] = [...byCounty.values()].reduce(
      ([d, r, o], [yes, no, other]) => [d + yes, r + no, o + other], [0, 0, 0]);
    assert.deepEqual(amendment.totals, { D, R, O, Tot: D + R });
  }
});

test('the historical 2002 Senate slice on 2026 congressional lines conserves the full statewide vote', () => {
  const current = readJson('data', 'district_contests_2026_lines', 'congressional_us_senate_2002.json').general.results;
  const prior = readJson('data', 'district_contests_2024_lines', 'congressional_us_senate_2002.json').general.results;
  const counties = Object.values(readJson('data', 'contests', 'us_senate_2002.json').county_totals);
  for (const bucket of buckets) {
    assert.equal(sumVotes(current, districtIds, bucket), counties.reduce((total, row) => total + row[bucket], 0));
  }
  for (const district of districtIds.filter(district => !changed.has(district))) {
    assert.deepEqual(current[district], prior[district]);
  }
});

test('corrected district rows retain the current atlas competitiveness palette', () => {
  const house = readJson('data', 'district_contests_2024_lines', 'state_house_us_senate_2026.json').general.results;
  assert.equal(house['5'].competitiveness.color, '#3f8fc9');
  assert.equal(house['27'].competitiveness.color, '#08519c');
});
