const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const { transit_realtime: rt } = require('gtfs-realtime-bindings');

const root = path.resolve(__dirname, '..');
const stops = [
  { id: 'W', name: 'King St at Bathurst St', lat: 43.6440, lon: -79.4030 },
  { id: 'M', name: 'King St at Spadina Ave', lat: 43.6455, lon: -79.3950 },
  { id: 'E', name: 'King St at Church St', lat: 43.6497, lon: -79.3740 },
];
const routes = { 504: { short: '504', long: 'King', type: 0 }, 7: { short: '7', long: 'Bathurst', type: 3 } };

function load(rel, stubs) {
  const filename = path.join(root, rel);
  const m = new Module(filename, module);
  m.filename = filename;
  m.paths = Module._nodeModulePaths(path.dirname(filename));
  const req = m.require.bind(m);
  m.require = (id) => (id in stubs ? stubs[id] : req(id));
  m._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText, filename);
  return m.exports;
}
function fresh() {
  const statics = load('src/lib/gtfs-static.ts', { 'server-only': {}, '@/data/ttc-stops.json': stops, '@/data/ttc-routes.json': routes });
  return load('src/lib/gtfs.ts', { 'server-only': {}, './gtfs-static': statics, './ttc-alerts': { getServiceAlerts: async () => [] } });
}

const now = () => Math.floor(Date.now() / 1000);
const feed = (entity) => rt.FeedMessage.encode(rt.FeedMessage.fromObject({ header: { gtfsRealtimeVersion: '2.0' }, entity })).finish();
const vehicle = (id, over = {}) => ({
  id: `e-${id}-${over.age ?? 0}`,
  vehicle: {
    vehicle: { id }, trip: { tripId: 't1', routeId: over.route ?? '504' }, timestamp: now() - (over.age ?? 5),
    position: { latitude: over.lat ?? 43.65, longitude: -79.39, ...(over.bearing != null ? { bearing: over.bearing } : {}) },
  },
});
const trip = (tripId, times, routeId = '504') => ({
  id: tripId,
  tripUpdate: { trip: { tripId, routeId }, stopTimeUpdate: times.map(([stopId, min], i) => ({ stopId, stopSequence: i + 1, arrival: { time: now() + min * 60 } })) },
});

let calls;
function serve(entities) {
  calls = [];
  global.fetch = async (url) => { calls.push(String(url)); return new Response(feed(entities)); };
}
beforeEach(() => { for (const k of ['VEHICLES', 'TRIPS', 'ALERTS']) delete process.env[`TTC_GTFS_RT_${k}`]; });

test('vehicles load with no env configuration and carry real report times', async () => {
  serve([vehicle('4401', { bearing: 90 }), vehicle('8100', { route: '7' })]);
  const list = await fresh().getVehicles();
  assert.equal(calls[0], 'https://bustime.ttc.ca/gtfsrt/vehicles');
  assert.deepEqual(list.map((v) => [v.id, v.type, v.label, v.bearing]), [['4401', 'streetcar', '504', 90], ['8100', 'bus', '7', undefined]]);
  assert.ok(Math.abs(now() - list[0].ts) < 10);
});

test('stale, out-of-area and duplicate vehicle reports are dropped', async () => {
  serve([vehicle('1', { age: 60 }), vehicle('1', { age: 5, lat: 43.66 }), vehicle('2', { age: 3600 }), vehicle('3', { lat: 45 })]);
  const list = await fresh().getVehicles();
  assert.deepEqual(list.map((v) => [v.id, v.lat]), [['1', 43.66]]);
});

test('simultaneous requests share one feed download', async () => {
  serve([trip('a', [['W', 2], ['E', 12]])]);
  const g = fresh();
  await Promise.all([g.getArrivals('King St at Bathurst St'), g.getArrivals('King St at Spadina Ave'), g.getTripDetail('a')]);
  assert.equal(calls.length, 1);
});

test('arrivals separate directions, and skip departed and terminating trips', async () => {
  serve([
    trip('east', [['W', -10], ['M', 4], ['E', 12]]),
    trip('east2', [['M', 9], ['E', 17]]),
    trip('west', [['E', 1], ['M', 6], ['W', 9]]),
    trip('gone', [['M', -3], ['E', 5]]),
    trip('ends', [['W', 1], ['M', 2]]),
  ]);
  const cards = await fresh().getArrivals('King St at Spadina Ave');
  assert.deepEqual(cards.map((c) => [c.direction, c.next, c.then]), [
    ['To King St at Church St', '4 min', '9 min'],
    ['To King St at Bathurst St', '6 min', '—'],
  ]);
});

test('direct plans go the right way and only use catchable trips', async () => {
  serve([
    trip('good', [['W', 5], ['M', 8], ['E', 20]]),
    trip('wrong-way', [['E', 3], ['M', 9], ['W', 14]]),
    trip('missed', [['W', -1], ['M', -0.5], ['E', 10]]),
  ]);
  const g = fresh();
  const plans = await g.planDirect({ lat: 43.6440, lng: -79.4030 }, { lat: 43.6497, lng: -79.3740 });
  assert.deepEqual(plans.map((p) => [p.tripId, p.board.name, p.stops]), [['good', 'King St at Bathurst St', 2]]);
  assert.deepEqual(await g.planDirect({ lat: 43.9, lng: -79.1 }, { lat: 43.6497, lng: -79.3740 }), []);
});

test('a dead feed throws instead of inventing vehicles', async () => {
  global.fetch = async () => { throw new Error('offline'); };
  await assert.rejects(fresh().getVehicles());
});
