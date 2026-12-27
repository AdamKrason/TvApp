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
  [{ id: "NSR:StopPlace:6737", name: "V", limit: 3, dests: [], lines: [], minMin: 0 }]);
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
assert.deepStrictEqual(D.cleanStops({ stops: [{ id: "NSR:StopPlace:5", limit: "3", dests: [], lines: ["", "L1"], name: " A " }] }),
  [{ id: "NSR:StopPlace:5", name: "A", limit: 4, dests: [], lines: ["L1"], minMin: 0 }]);
assert.deepStrictEqual(D.build({},D.cleanStops({ stops: [{ id: "NSR:StopPlace:6737" }] }), now), []);
g = D.build(data, D.cleanStops({ stops: [{ id: "NSR:StopPlace:6737", dests: [" grorud t "] }] }), now);
assert.ok(g[0].rows.length > 0 && g[0].rows.every((r) => /grorud t/i.test(r.dest)));   // destination filter, any case
g = D.build(data, D.cleanStops({ stops: [{ id: "NSR:StopPlace:6737", dests: ["Nowhere"] }] }), now);
assert.deepStrictEqual(g[0].rows, []);
g = D.build(data, D.cleanStops({ stops: [{ id: "NSR:StopPlace:6737", min_minutes: 5, limit: 2 }] }), now);
assert.deepStrictEqual(g[0].rows.map((r) => r.when), ["8 min", "20 min"]);   // the 3 minute one is too soon, the cancelled one is gone
const T = D.cleanTrip({ trip: { from: { lat: 59.8, lon: 10.7, name: "A" }, to: { lat: 59.9, lon: 10.6, name: " B " } } });
assert.strictEqual(T.to.name, "B");
assert.strictEqual(D.cleanTrip({ trip: { from: { lat: 99, lon: 10 }, to: { lat: 1, lon: 1 } } }), null);
assert.ok(JSON.parse(D.query([], T)).query.includes("t0: trip(from:{coordinates:{latitude:59.8,longitude:10.7}}"));
const tp = { t0: { tripPatterns: [{ expectedStartTime: at(10), expectedEndTime: at(52), duration: 2520 }] } };
tp.t0.tripPatterns[0].legs = [{ mode: "foot", duration: 240, line: null }, { mode: "bus", duration: 600, line: { publicCode: "79" } }, { mode: "foot", duration: 10, line: null }];
const bt = D.buildTrip(tp, T, now, false);
assert.deepStrictEqual(bt.legs, [{ mode: "foot", code: "", mins: 4 }, { mode: "bus", code: "79", mins: 10 }]);   // the 10 second walk is dropped
assert.ok(bt.mins === 42 && bt.label === "B" && /^\d\d:\d\d$/.test(bt.start));
assert.strictEqual(D.buildTrip({}, T, now, false), null);
assert.ok(/^\d{1,2}:\d\d (am|pm)$/.test(D.buildTrip(tp, T, now, true).start));   // 12 hour clock, same style as the stop rows
const past = { t0: { tripPatterns: [{ expectedStartTime: at(-10), expectedEndTime: at(30), duration: 2400 }] } };
assert.strictEqual(D.buildTrip(past, T, now, false), null);   // already left
assert.ok(JSON.parse(D.query(D.cleanStops({ stops: [{ id: "NSR:StopPlace:6737", dests: ["x"] }] }), null)).query.includes("numberOfDepartures:100"));
assert.ok(!JSON.parse(D.query([], null)).query.includes("trip("));   // no trip asked for unless given
console.log("departures ok");
