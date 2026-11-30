const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync('app-v081.js', 'utf8');
const start = source.indexOf('function satelliteSeparator(');
const end = source.indexOf('function key(', start);
assert(start >= 0 && end > start, 'satellite helper functions must exist');
const block = source.slice(start, end);
const sandbox = {
  clean: s => String(s || '').replace(/\s+/g, ' ').trim(),
  prefs: { satellites: ['Hotbird 13°E'] }
};
const helpers = vm.runInNewContext(block + ';({satFromLine,tpFromLine,normalizeSatelliteName,isFavoriteSatellite})', sandbox);
const line = 'Hotbird 13°E - 10796 V 27500';
assert.equal(helpers.satFromLine(line), 'Hotbird 13°E');
assert.equal(helpers.tpFromLine(line), '10796 V 27500');
assert.equal(helpers.isFavoriteSatellite(line), true);
assert.equal(helpers.isFavoriteSatellite('Hotbird 13E'), true);
assert.equal(helpers.isFavoriteSatellite('Nilesat 7°W - 11900 V 27500'), false);
assert.equal(helpers.isFavoriteSatellite('Nilesat 7°W'), false);
sandbox.prefs.satellites = [];
assert.equal(helpers.isFavoriteSatellite('Nilesat 7°W'), true);
console.log('Satellite filter tests passed.');
