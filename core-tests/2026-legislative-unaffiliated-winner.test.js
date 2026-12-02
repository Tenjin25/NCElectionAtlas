const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (name) => JSON.parse(fs.readFileSync(path.join(root, 'data', 'district_contests_2024_lines', name), 'utf8'));

test('HD-51 records April Montgomery as an unaffiliated winner with the actual winning margin', () => {
  const house = read('state_house_state_house_2026.json').general.results;
  const senate = read('state_senate_state_senate_2026.json').general.results;
  const row = house['51'];

  assert.equal(row.dem_votes, 0);
  assert.equal(row.rep_votes, 13579);
  assert.equal(row.other_votes, 13992);
  assert.equal(row.total_votes, 27571);
  assert.equal(row.winner, 'OTHER');
  assert.equal(row.winner_candidate, 'April Montgomery');
  assert.equal(row.winner_party, 'UNA');
  assert.equal(row.winner_votes, 13992);
  assert.equal(row.winner_margin_votes, 413);
  assert.equal(row.winner_margin_pct, 1.5);
  assert.equal(row.competitiveness.color, '#9ca3af');

  const otherWinners = [
    ...Object.entries(house).filter(([, result]) => result.winner === 'OTHER').map(([district]) => `HD-${district}`),
    ...Object.entries(senate).filter(([, result]) => result.winner === 'OTHER').map(([district]) => `SD-${district}`)
  ];
  assert.deepEqual(otherWinners, ['HD-51']);
});
