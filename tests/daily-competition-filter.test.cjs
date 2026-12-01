const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync('app-v09.js', 'utf8');
const start = source.indexOf('function normalizeCompetition(');
const end = source.indexOf('function isFavorite(', start);
assert(start >= 0 && end > start, 'competition filter helpers must exist');
const block = source.slice(start, end);
const sandbox = {
  clean: s => String(s || '').replace(/\\s+/g, ' ').trim(),
  cairoDate: () => '2026-12-01',
  prefs: { dailyCompetitionFilter: null },
  expandedMatchKeys: new Set()
};
const helpers = vm.runInNewContext(block + ';({normalizeCompetition,competitionName,ensureDailyCompetitionFilter,isCompetitionHidden,setCompetitionHidden,visibleFixturesForToday})', sandbox);
const matches = [
  {matchDate:'2026-12-01',competition:'كأس ألمانيا',title:'Team A × Team B'},
  {matchDate:'2026-12-01',competition:'الدوري التركي',title:'Team C × Team D'},
  {matchDate:'2026-12-02',competition:'كأس ألمانيا',title:'Tomorrow match'}
];
assert.deepEqual(helpers.visibleFixturesForToday(matches,'2026-12-01').map(x=>x.title),['Team A × Team B','Team C × Team D']);
helpers.setCompetitionHidden('كأس ألمانيا',true);
assert.deepEqual(helpers.visibleFixturesForToday(matches,'2026-12-01').map(x=>x.title),['Team C × Team D']);
helpers.setCompetitionHidden('كأس ألمانيا',false);
assert.deepEqual(helpers.visibleFixturesForToday(matches,'2026-12-01').map(x=>x.title),['Team A × Team B','Team C × Team D']);
helpers.setCompetitionHidden('الدوري التركي',true);
assert.deepEqual(helpers.visibleFixturesForToday(matches,'2026-12-01').map(x=>x.title),['Team A × Team B']);
assert.deepEqual(helpers.visibleFixturesForToday(matches,'2026-12-02').map(x=>x.title),['Tomorrow match']);
assert.equal(sandbox.prefs.dailyCompetitionFilter.date,'2026-12-02');
assert.deepEqual(sandbox.prefs.dailyCompetitionFilter.hidden,[]);
console.log('Daily competition filter tests passed.');
