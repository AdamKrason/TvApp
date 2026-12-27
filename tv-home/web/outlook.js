// Outlook card (home.outlook): sunrise, sunset and day length, the weather at 9, 12, 15 and 18 (the next ones to come), and optionally the next few days, on a small dark card at the top left of the home. The numbers come from
// Open-Meteo (open-meteo.com, no key), for the place in the weather settings. The TV asks it directly.
// Display only: the answer is turned into plain strings and drawn with textContent. Off unless home.outlook is set.
(function (root) {
  var API = "https://api.open-meteo.com/v1/forecast";
  var EVERY_MS = 30 * 60000, TICK_MS = 10000, STALE_MS = 3 * 3600000;
  var DAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  var ICON = { 0: "\u2600\uFE0F", 1: "\uD83C\uDF24", 2: "\u26C5", 3: "\u2601\uFE0F", 45: "\uD83C\uDF2B", 48: "\uD83C\uDF2B",
    51: "\uD83C\uDF26", 53: "\uD83C\uDF26", 55: "\uD83C\uDF26", 56: "\uD83C\uDF27", 57: "\uD83C\uDF27", 61: "\uD83C\uDF27",
    63: "\uD83C\uDF27", 65: "\uD83C\uDF27", 66: "\uD83C\uDF27", 67: "\uD83C\uDF27", 71: "\uD83C\uDF28", 73: "\uD83C\uDF28",
    75: "\u2744\uFE0F", 77: "\uD83C\uDF28", 80: "\uD83C\uDF26", 81: "\uD83C\uDF27", 82: "\uD83C\uDF27", 85: "\uD83C\uDF28",
    86: "\uD83C\uDF28", 95: "\u26C8", 96: "\u26C8", 99: "\u26C8" };
  var SLOTS = [9, 12, 15, 18];   // the hours of the day the card shows
  var MOON = "\uD83C\uDF19";

  // home.outlook -> { hours, days } or null. true means the defaults (four slots, three days).
  function cleanCfg(cfg) {
    if (cfg === true) cfg = {};
    if (!cfg || typeof cfg !== "object" || cfg.enabled === false) return null;
    var n = function (v, def, max) { return typeof v === "number" && v % 1 === 0 && v >= 0 && v <= max ? v : def; };
    return { hours: n(cfg.hours, 4, 4), days: n(cfg.days, 0, 5) };
  }

  // The place from the weather settings -> a clean { lat, lon, tz } or null.
  function cleanPlace(p) {
    var num = function (v) { return typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN; };
    var lat = p ? num(p.lat) : NaN, lon = p ? num(p.lon) : NaN;
    if (!(Math.abs(lat) <= 90) || !(Math.abs(lon) <= 180)) return null;
    return { lat: lat, lon: lon, tz: typeof p.timezone === "string" && /^[A-Za-z0-9_\/+-]{1,40}$/.test(p.timezone) ? p.timezone : "auto" };
  }

  function url(pl) {
    return API + "?latitude=" + pl.lat + "&longitude=" + pl.lon + "&timezone=" + encodeURIComponent(pl.tz) +
      "&past_days=1&forecast_days=6&hourly=temperature_2m,weather_code,is_day" +
      "&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,daylight_duration";
  }

  var pad = function (v) { return (v < 10 ? "0" : "") + v; };
  // "2026-12-27T09:12" -> "09:12", or "9:12 am"
  function hm(iso, h12) {
    var m = /T(\d\d):(\d\d)/.exec(iso || "");
    if (!m) return "";
    var h = +m[1];
    return h12 ? ((h % 12) || 12) + ":" + m[2] + (h < 12 ? " am" : " pm") : pad(h) + ":" + m[2];
  }
  var span = function (secs) { var m = Math.round(secs / 60); return Math.floor(m / 60) + " h " + pad(m % 60) + " min"; };
  var at = function (list, i) { return Array.isArray(list) ? list[i] : undefined; };
  var icon = function (code, day) { return code === 0 && day === 0 ? MOON : (Object.prototype.hasOwnProperty.call(ICON, code) ? ICON[code] : ""); };
  var deg = function (v) { return typeof v === "number" && isFinite(v) ? Math.round(v) + "\u00B0" : ""; };

  // Open-Meteo's answer + the clean config -> { sun, hours, days }, or null when it holds nothing usable.
  // `nowHour` is the hour in the place's own clock, as "2026-12-27T20:00"; its first ten characters are the day.
  function build(data, cfg, nowHour, h12) {
    var H = data && data.hourly, D = data && data.daily;
    if (!H || !D || !Array.isArray(H.time) || !Array.isArray(D.time)) return null;
    var out = { sun: null, hours: [], days: [] };
    var di = D.time.indexOf(nowHour.slice(0, 10));
    if (di >= 0) {
      var rise = hm(at(D.sunrise, di), h12), set = hm(at(D.sunset, di), h12);
      var len = at(D.daylight_duration, di);
      if (rise && set && typeof len === "number" && len > 0 && len < 86400) {   // not the polar day or night, where the times are placeholders
        var prev = at(D.daylight_duration, di - 1);
        var dm = typeof prev === "number" ? Math.round((len - prev) / 60) : 0;
        out.sun = { rise: rise, set: set, len: span(len), delta: dm ? (dm > 0 ? "+" : "-") + Math.abs(dm) + " min" : "" };
      }
      for (var k = 1; k <= cfg.days && di + k < D.time.length; k++) {
        var d = new Date(D.time[di + k] + "T12:00:00");
        out.days.push({ day: DAY[d.getDay()], icon: icon(at(D.weather_code, di + k), 1), hi: deg(at(D.temperature_2m_max, di + k)), lo: deg(at(D.temperature_2m_min, di + k)) });
      }
    }
    var hi = H.time.indexOf(nowHour);
    if (hi >= 0) {
      // the next 9, 12, 15 and 18 o'clock: today's while they are still ahead, tomorrow's after
      var base = hi - +nowHour.slice(11, 13), idx = [];
      SLOTS.forEach(function (h) { idx.push(base + h < hi ? base + h + 24 : base + h); });
      idx.sort(function (a, b) { return a - b; });
      for (var s = 0; s < cfg.hours && s < idx.length; s++) {
        var j = idx[s];
        if (j >= H.time.length) break;
        out.hours.push({ at: hm(H.time[j], h12).replace(":00", ""), icon: icon(at(H.weather_code, j), at(H.is_day, j)), temp: deg(at(H.temperature_2m, j)) });
      }
    }
    return out.sun || out.hours.length || out.days.length ? out : null;
  }

  var api = { cleanCfg: cleanCfg, cleanPlace: cleanPlace, url: url, build: build, hm: hm, API: API };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.Outlook = api;
  if (typeof document === "undefined") return;

  // ---- on the TV ----
  var box = null, timer = null, cfg = null, place = null, placeFn = null, placeKey = "", last = null, lastAt = 0, askedAt = 0, h12 = false, gen = 0, shown = null;
  function ok() { return !document.hidden && (!shown || shown()); }
  // The hour it is at the place, "2026-12-27T20:00": the answer's times are in the place's zone, not the TV's.
  function nowHour(tz) {
    var d = new Date();
    try {
      if (tz && tz !== "auto") {
        var o = {};
        new Intl.DateTimeFormat("en-CA", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit" })
          .formatToParts(d).forEach(function (x) { o[x.type] = x.value; });
        if (o.year && o.hour) return o.year + "-" + o.month + "-" + o.day + "T" + o.hour + ":00";
      }
    } catch (e) {}
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + "T" + pad(d.getHours()) + ":00";
  }
  function css() {
    if (document.getElementById("outlook-css")) return;
    var st = document.createElement("style");
    st.id = "outlook-css";
    st.textContent =
      "#outlook{position:fixed;top:2.5vh;left:2vw;z-index:5;max-width:30vw;padding:.9vh 1.1vw;border-radius:1vh;" +
      "background:rgba(0,0,0,.45);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);color:rgba(255,255,255,.92);font:500 1.5vh/1.5 system-ui,sans-serif;pointer-events:none;" +
      "text-shadow:0 0 3px #000,0 0 6px rgba(0,0,0,.9),0 1px 2px #000}#outlook[hidden]{display:none}" +
      "#outlook .ol-sun{white-space:pre}#outlook .ol-dim{opacity:.7}" +
      "#outlook .ol-row{display:flex;gap:1.2vw;margin-top:.8vh;padding-top:.7vh;border-top:1px solid rgba(255,255,255,.25)}" +
      "#outlook .ol-c{display:flex;flex-direction:column;align-items:center;min-width:3.2vw}#outlook .ol-t{font-size:1.25vh;opacity:.7}" +
      "#outlook .ol-i{font-size:2.4vh;line-height:1.3}";
    document.head.appendChild(st);
  }
  function el(tag, cls, text, parent) {
    var e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; if (parent) parent.appendChild(e); return e;
  }
  function draw(m) {
    if (!box) {
      if (!m) return;
      box = el("div", "", "", document.body);
      box.id = "outlook";
      box.setAttribute("aria-hidden", "true");
    }
    while (box.firstChild) box.removeChild(box.firstChild);
    if (!m) { box.hidden = true; return; }
    if (m.sun) {
      var s = el("div", "ol-sun", "", box);
      el("span", "", "\uD83C\uDF05 " + m.sun.rise + "  \uD83C\uDF07 " + m.sun.set, s);
      el("span", "ol-dim", "  \u00B7  " + m.sun.len + (m.sun.delta ? " (" + m.sun.delta + ")" : ""), s);
    }
    var cols = function (list, top, mid, bot) {
      if (!list.length) return;
      var row = el("div", "ol-row", "", box);
      list.forEach(function (x) {
        var c = el("div", "ol-c", "", row);
        el("span", "ol-t", top(x), c); el("span", "ol-i", mid(x), c); el("span", "", bot(x), c);
      });
    };
    cols(m.hours, function (x) { return x.at; }, function (x) { return x.icon; }, function (x) { return x.temp; });
    cols(m.days, function (x) { return x.day; }, function (x) { return x.icon; }, function (x) { return x.hi + " " + x.lo; });
    box.hidden = false;
  }
  function paint() {
    if (!ok()) { if (box) box.hidden = true; return; }
    var m = null;
    try { m = last && place ? build(last, cfg, nowHour(place.tz === "auto" && typeof last.timezone === "string" ? last.timezone : place.tz), h12) : null; } catch (e) { m = null; }
    draw(m);
  }
  // the place is read again each time, so a new town in the weather settings is picked up
  function readPlace() {
    var p = cleanPlace(placeFn && placeFn());
    var key = p ? p.lat + "," + p.lon + "," + p.tz : "";
    if (key !== placeKey) { placeKey = key; last = null; lastAt = 0; askedAt = 0; gen++; if (box) box.hidden = true; }
    place = p;
  }
  function refresh() {
    readPlace();
    if (!cfg || !place || !ok() || !root.fetch || Date.now() - askedAt < 60000) return;
    askedAt = Date.now();
    var mine = gen;
    root.fetch(url(place), { credentials: "omit", cache: "no-store" })
      .then(function (r) { return r.ok ? r.text() : null; })
      .then(function (s) {
        var j = null;
        try { j = s == null || s.length > 524288 ? null : JSON.parse(s); } catch (e) { j = null; }
        if (mine !== gen) return;
        if (j && j.hourly && j.daily) { last = j; lastAt = Date.now(); paint(); }
      }, function () {});
  }
  function tick() {
    if (!ok()) { if (box) box.hidden = true; return; }
    if (!last || Date.now() - lastAt > STALE_MS) { last = null; if (box) box.hidden = true; refresh(); return; }
    paint();
    if (Date.now() - lastAt > EVERY_MS) refresh();
  }

  // opts.place() returns the weather settings { lat, lon, timezone } as they are now
  api.start = function (c, opts) {
    clearInterval(timer); timer = null;
    gen++; last = null; lastAt = 0; askedAt = 0; placeKey = "";
    h12 = !!(opts && opts.clock24 === false);
    shown = opts && typeof opts.shown === "function" ? opts.shown : null;
    placeFn = opts && typeof opts.place === "function" ? opts.place : null;
    cfg = placeFn ? cleanCfg(c) : null;
    if (!cfg) { if (box) box.hidden = true; return; }
    css();
    refresh();
    timer = setInterval(tick, TICK_MS);   // keeps asking until an answer comes, and notices a new place
  };
  api.setClock24 = function (c) { h12 = c === false; if (last) paint(); };
  document.addEventListener("visibilitychange", function () { if (cfg) { if (last) paint(); refresh(); } });
})(typeof window !== "undefined" ? window : globalThis);
