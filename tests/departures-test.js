// departures.js: node tests/departures-test.js
const assert = require("assert");
const D = require("../tv-home/web/departures.js");

const now = Date.parse("2026-12-27T12:00:00+01:00");
const at = (min) => new Date(now + min * 60000).toISOString();

assert.strictEqual(D.when(at(0.3), now), "nå");
assert.strictEqual(D.when(at(-0.5), now), "nå");
assert.strictEqual(D.when(at(4.5), now), "4 min");
assert.strictEqual(D.when("garbage", now), "");
assert.match(D.when(at(90), now), /^\d\d:\d\d$/);

assert.deepStrictEqual(D.cleanStops({ stops: [{ id: "NSR:StopPlace:6737", name: "V", limit: 3 }, { id: "bad" }, null] }),
  [{ id: "NSR:StopPlace:6737", name: "V", limit: 3, lines: [] }]);
assert.deepStrictEqual(D.cleanStops(undefined), []);

const q = JSON.parse(D.query(D.cleanStops({ stops: [{ id: "NSR:StopPlace:6737" }, { id: "NSR:StopPlace:59636" }] })));
assert.ok(q.query.includes('s0: stopPlace(id:"NSR:StopPlace:6737")') && q.query.includes("s1: stopPlace"));

const call = (min, code, mode, dest, extra) => Object.assign({
  expectedDepartureTime: at(min), realtime: true, cancellation: false, destinationDisplay: { frontText: dest },
  serviceJourney: { journeyPattern: { line: { publicCode: code, transportMode: mode } } } }, extra);
const data = { s0: { name: "Vestskrenten", estimatedCalls: [call(3, "79", "bus", "Grorud T"), call(8, "81", "bus", "Elsewhere"),
  call(12, "79", "bus", "Grorud T", { cancellation: true }), call(20, "79", "bus", "Grorud T")] } };
let g = D.build(data, D.cleanStops({ stops: [{ id: "NSR:StopPlace:6737" }] }), now);
assert.strictEqual(g[0].name, "Vestskrenten");
assert.deepStrictEqual(g[0].rows.map((r) => r.when), ["3 min", "8 min", "20 min"]);   // the cancelled one is gone
g = D.build(data, D.cleanStops({ stops: [{ id: "NSR:StopPlace:6737", lines: ["79"], limit: 1 }] }), now);
assert.deepStrictEqual(g[0].rows.map((r) => r.dest), ["Grorud T"]);
assert.strictEqual(D.when(at(-5), now), "");   // left a while ago: not shown
assert.match(D.when(at(90), now, true), /^\d{1,2}:\d\d (am|pm)$/);
g = D.build(data, D.cleanStops({ stops: [{ id: "NSR:StopPlace:6737", lines: ["79"], limit: 2 }] }), now);
assert.deepStrictEqual(g[0].rows.map((r) => r.when), ["3 min", "20 min"]);   // filter first, then the limit
assert.deepStrictEqual(D.cleanStops({ stops: [{ id: "NSR:StopPlace:5", limit: "3", lines: ["", "L1"], name: " A " }] }),
  [{ id: "NSR:StopPlace:5", name: "A", limit: 4, lines: ["L1"] }]);
assert.deepStrictEqual(D.build({},D.cleanStops({ stops: [{ id: "NSR:StopPlace:6737" }] }), now), []);
console.log("departures ok");
