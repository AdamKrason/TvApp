// outlook.js: node tests/outlook-test.js
const assert = require("assert");
const O = require("../tv-home/web/outlook.js");

assert.deepStrictEqual(O.cleanCfg(true), { hours: 4, days: 0 });
assert.deepStrictEqual(O.cleanCfg({ hours: 2, days: 0 }), { hours: 2, days: 0 });
assert.deepStrictEqual(O.cleanCfg({ hours: 99, days: "x" }), { hours: 4, days: 0 });
assert.strictEqual(O.cleanCfg({ enabled: false }), null);
assert.strictEqual(O.cleanCfg(undefined), null);

assert.deepStrictEqual(O.cleanPlace({ lat: 59.9, lon: 10.7, timezone: "Europe/Oslo" }), { lat: 59.9, lon: 10.7, tz: "Europe/Oslo" });
assert.strictEqual(O.cleanPlace({ lat: 95, lon: 10 }), null);
assert.deepStrictEqual(O.cleanPlace({ lat: "59.9", lon: "10.7" }), { lat: 59.9, lon: 10.7, tz: "auto" });
assert.strictEqual(O.cleanPlace({ lat: "", lon: 10 }), null);
assert.strictEqual(O.cleanPlace({ lat: "x", lon: 10 }), null);
assert.strictEqual(O.cleanPlace({ lat: 1, lon: 1, timezone: "x&y=1" }).tz, "auto");   // nothing odd reaches the address
assert.ok(O.url({ lat: 59.9, lon: 10.7, tz: "Europe/Oslo" }).includes("timezone=Europe%2FOslo"));

assert.strictEqual(O.hm("2026-12-27T09:05", false), "09:05");
assert.strictEqual(O.hm("2026-12-27T15:12", true), "3:12 pm");
assert.strictEqual(O.hm("junk", false), "");

// three hourly days from 2026-12-26 (yesterday), a 3 hour step grid
const time = [];
for (const d of ["2026-12-26", "2026-12-27", "2026-12-28"]) for (let h = 0; h < 24; h++) time.push(d + "T" + (h < 10 ? "0" : "") + h + ":00");
const data = {
  hourly: { time, temperature_2m: time.map((_, i) => i - 30), weather_code: time.map(() => 0), is_day: time.map((t) => (+t.slice(11, 13) >= 9 && +t.slice(11, 13) < 15 ? 1 : 0)) },
  daily: { time: ["2026-12-26", "2026-12-27", "2026-12-28", "2026-12-29", "2026-12-30"],
    sunrise: ["2026-12-26T09:17", "2026-12-27T09:17", "2026-12-28T09:17", "2026-12-29T09:17", "2026-12-30T09:17"],
    sunset: ["2026-12-26T15:10", "2026-12-27T15:12", "2026-12-28T15:13", "2026-12-29T15:14", "2026-12-30T15:15"],
    daylight_duration: [21180, 21300, 21360, 21420, 21480], weather_code: [3, 3, 71, 0, 95],
    temperature_2m_max: [1, 2, -1.4, 0, 3], temperature_2m_min: [-3, -2, -5, -4, -1] } };
const m = O.build(data, { hours: 4, days: 3 }, "2026-12-27T20:00", false);
assert.deepStrictEqual(m.sun, { rise: "09:17", set: "15:12", len: "5 h 55 min", delta: "+2 min" });
assert.strictEqual(m.hours.length, 4);
assert.deepStrictEqual(m.hours.map((x) => x.at), ["09", "12", "15", "18"]);   // all tomorrow's, at 20:00
assert.strictEqual(m.hours[0].icon, "\u2600\uFE0F");   // daylight at 9
assert.strictEqual(m.hours[3].icon, "\uD83C\uDF19");   // the moon after dark at 18
assert.deepStrictEqual(O.build(data, { hours: 4, days: 0 }, "2026-12-27T10:00", false).hours.map((x) => x.at), ["12", "15", "18", "09"]);
assert.strictEqual(O.build(data, { hours: 4, days: 0 }, "2026-12-27T20:00", true).hours[0].at, "9 am");
assert.strictEqual(O.build(data, { hours: 2, days: 0 }, "2026-12-27T20:00", false).hours.length, 2);
assert.strictEqual(O.build(data, { hours: 4, days: 0 }, "2026-12-27T20:00", false).days.length, 0);
assert.strictEqual(m.days[0].icon, "\uD83C\uDF28");   // code 71, snow
assert.deepStrictEqual(m.days.map((x) => x.day), ["Mon", "Tue", "Wed"]);
assert.strictEqual(m.days[0].hi, "-1\u00B0");
assert.strictEqual(m.days.length, 3);   // the data holds three days after today
assert.strictEqual(O.build(data, { hours: 0, days: 0 }, "2026-12-27T20:00", false).hours.length, 0);
assert.strictEqual(O.build(data, { hours: 4, days: 3 }, "2030-01-01T00:00", false), null);   // a time the answer does not cover
assert.strictEqual(O.build({}, { hours: 4, days: 3 }, "2026-12-27T20:00", false), null);
assert.strictEqual(O.build(data, { hours: 4, days: 3 }, "2026-12-27T20:00", true).sun.set, "3:12 pm");
console.log("outlook ok");
