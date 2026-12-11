import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flightCSV } from '../src/report.js';
import { plan } from '../src/mission.js';
import { toDay } from '../src/planets.js';

const mars = plan('Mars', toDay('2028-11-24'), 300);

test('CSV records daily states with launch and arrival, in the displayed units', () => {
  const [header, ...rows] = flightCSV(mars, 1).trim().split('\r\n').map(line => line.split(','));
  assert.equal(rows.length, 301);
  assert.ok(rows.every(row => row.length === header.length && row.slice(2).every(v => Number.isFinite(+v))));
  assert.deepEqual(rows[0].slice(0,4), ['Mars','2028-11-24','0','1']);
  assert.equal(+rows[0].at(-1), 0);
  assert.equal(rows.at(-1)[1], '2029-09-20');
  assert.equal(Math.round(+rows.at(-1).at(-1)), 100411);
});

test('zero speed error yields zero offset on every day', () => {
  const rows = flightCSV(mars,0).trim().split('\r\n').slice(1);
  assert.ok(rows.every(row => +row.split(',').at(-1) === 0));
});
