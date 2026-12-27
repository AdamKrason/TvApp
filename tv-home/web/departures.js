// Departures card (home.departures): the next buses, trams, metros and trains at one or more stops, small and
// see-through in the top right corner of the home. The times come from Entur's open journey planner
// (https://developer.entur.org, NLOD licence), which covers Ruter and the rest of Norway, with no key; Entur only
// asks for a client name header. The TV asks it directly, so no computer is needed.
// Display only: the answer is turned into plain strings and drawn with textContent. Nothing in it is run,
// parsed as HTML or followed as a link. Off unless home.departures lists at least one stop or a trip.
(function (root) {
  var API = "https://api.entur.io/journey-planner/v3/graphql";
  var CLIENT = "couch-tv-home";
  var ID_RE = /^NSR:StopPlace:\d{1,9}$/;
  var TRIP_EVERY_MS = 3 * 60000;
  var EVERY_S = 30, TICK_S = 10;  // ask every 30 s, and tick the minutes down every 10 s

  // The user's config -> a clean list of stops, or [] when there is nothing usable.
  function cleanStops(cfg) {
    var list = cfg && Array.isArray(cfg.stops) ? cfg.stops : [];
    var out = [];
    for (var i = 0; i < list.length && out.length < 4; i++) {
      var s = list[i];
      if (!s || typeof s.id !== "string" || !ID_RE.test(s.id)) continue;
      var lim = s.limit;
      var lines = Array.isArray(s.lines) ? s.lines.filter(function (l) { return typeof l === "string" && l.length > 0 && l.length <= 8; }) : [];
      var dests = Array.isArray(s.dests) ? s.dests.filter(function (d) { return typeof d === "string" && d.trim(); })
        .map(function (d) { return d.trim().slice(0, 40).toLowerCase(); }).slice(0, 6) : [];
      out.push({ id: s.id, name: typeof s.name === "string" ? s.name.trim().slice(0, 40) : "", dests: dests,
        limit: typeof lim === "number" && lim % 1 === 0 && lim >= 1 && lim <= 8 ? lim : 4, lines: lines,
        minMin: typeof s.min_minutes === "number" && s.min_minutes >= 0 && s.min_minutes <= 120 ? Math.floor(s.min_minutes) : 0 });
    }
    return out;
  }

  // home.departures.trip -> { from: {lat, lon, name}, to: {...} } or null
  function cleanTrip(cfg) {
    var t = cfg && cfg.trip;
    if (!t || typeof t !== "object") return null;
    var out = {};
    var ends = ["from", "to"];
    for (var i = 0; i < 2; i++) {
      var p = t[ends[i]];
      if (!p || typeof p.lat !== "number" || typeof p.lon !== "number" || !(Math.abs(p.lat) <= 90) || !(Math.abs(p.lon) <= 180)) return null;
      out[ends[i]] = { lat: p.lat, lon: p.lon, name: typeof p.name === "string" ? p.name.trim().slice(0, 40) : "" };
    }
    return out;
  }

  // One request for every stop, each under its own alias (s0, s1, ...).
  function query(stops, trip) {
    var parts = stops.map(function (s, i) {
      var n = s.lines.length || s.dests.length || s.minMin ? 100 : Math.min(40, s.limit * 6);   // room to drop the lines that are filtered out
      return "s" + i + ': stopPlace(id:"' + s.id + '"){ name estimatedCalls(numberOfDepartures:' + n + ', timeRange:7200){ ' +
        "expectedDepartureTime realtime cancellation destinationDisplay{frontText} " +
        "serviceJourney{ journeyPattern{ line{ publicCode transportMode } } } } }";
    });
    if (trip) {
      var pt = function (p) { return "{coordinates:{latitude:" + p.lat + ",longitude:" + p.lon + "}}"; };   // numbers only, checked above
      parts.push("t0: trip(from:" + pt(trip.from) + ", to:" + pt(trip.to) + ", numTripPatterns:1){ tripPatterns{ expectedStartTime expectedEndTime duration legs{ mode duration line{ publicCode } } } }");
    }
    return JSON.stringify({ query: "{ " + parts.join(" ") + " }" });
  }

  // "4 min", or the clock time once it is more than half an hour away. "" for one that left over a minute ago.
  function when(iso, now, h12) {
    var t = Date.parse(iso);
    if (!isFinite(t)) return "";
    var m = Math.floor((t - now) / 60000);
    if (m < -1) return "";
    if (m < 1) return "nå";
    if (m <= 30) return m + " min";
    return clock(t, h12);
  }
  function clock(t, h12) {
    var d = new Date(t), h = d.getHours(), mi = (d.getMinutes() < 10 ? "0" : "") + d.getMinutes();
    if (h12) return ((h % 12) || 12) + ":" + mi + (h < 12 ? " am" : " pm");
    return (h < 10 ? "0" : "") + h + ":" + mi;
  }

  // Entur's answer + the clean stops -> [{ name, rows: [{ line, mode, dest, when, live }] }]
  function build(data, stops, now, h12) {
    var out = [];
    for (var i = 0; i < stops.length; i++) {
      var sp = data && data["s" + i];
      if (!sp || !Array.isArray(sp.estimatedCalls)) continue;
      var rows = [];
      for (var k = 0; k < sp.estimatedCalls.length && rows.length < stops[i].limit; k++) {
        var c = sp.estimatedCalls[k];
        if (!c || c.cancellation) continue;
        var line = c.serviceJourney && c.serviceJourney.journeyPattern && c.serviceJourney.journeyPattern.line || {};
        var code = typeof line.publicCode === "string" ? line.publicCode : "";
        if (stops[i].lines.length && stops[i].lines.indexOf(code) < 0) continue;
        var dest0 = c.destinationDisplay && typeof c.destinationDisplay.frontText === "string" ? c.destinationDisplay.frontText : "";
        if (stops[i].dests.length && !stops[i].dests.some(function (d) { return dest0.toLowerCase().indexOf(d) >= 0; })) continue;
        if (stops[i].minMin && Math.floor((Date.parse(c.expectedDepartureTime) - now) / 60000) < stops[i].minMin) continue;   // too soon to catch
        var w = when(c.expectedDepartureTime, now, h12);
        if (!w) continue;
        rows.push({ line: code, mode: typeof line.transportMode === "string" ? line.transportMode : "",
          dest: c.destinationDisplay && typeof c.destinationDisplay.frontText === "string" ? c.destinationDisplay.frontText.slice(0, 28) : "",
          when: w, live: c.realtime === true });
      }
      out.push({ name: stops[i].name || (typeof sp.name === "string" ? sp.name : ""), rows: rows });
    }
    return out;
  }

  // The journey: { label, mins, start, end } for the next trip, or null. Times come out as clock strings.
  var ICON = { foot: "\uD83D\uDEB6", bus: "\uD83D\uDE8C", coach: "\uD83D\uDE8C", rail: "\uD83D\uDE86", metro: "\uD83D\uDE87",
    tram: "\uD83D\uDE8B", water: "\u26F4", air: "\u2708" };
  function buildTrip(data, trip, now, h12) {
    var p = data && data.t0 && Array.isArray(data.t0.tripPatterns) ? data.t0.tripPatterns[0] : null;
    if (!trip || !p || typeof p.duration !== "number" || !(p.duration > 0)) return null;
    var s = Date.parse(p.expectedStartTime), e = Date.parse(p.expectedEndTime);
    if (!isFinite(s) || !isFinite(e) || s < now - 60000) return null;
    var hm = function (t) { return clock(t, h12); };
    var legs = [];
    (Array.isArray(p.legs) ? p.legs : []).slice(0, 8).forEach(function (l) {
      if (!l || typeof l.mode !== "string") return;
      var m = Math.round((typeof l.duration === "number" ? l.duration : 0) / 60);
      var code = l.line && typeof l.line.publicCode === "string" ? l.line.publicCode.slice(0, 6) : "";
      if (l.mode === "foot" && m < 1) return;   // a few steps between platforms
      legs.push({ mode: l.mode, code: code, mins: m });
    });
    return { legs: legs, label: trip.to.name || "", mins: Math.round(p.duration / 60), start: hm(s), end: hm(e) };
  }

  var api = { cleanTrip: cleanTrip, buildTrip: buildTrip, cleanStops: cleanStops, query: query, when: when, build: build, API: API, CLIENT: CLIENT };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.Departures = api;
  if (typeof document === "undefined") return;

  // ---- on the TV ----
  var box = null, timer = null, stops = [], trip = null, tripData = null, tripAt = 0, last = null, lastAt = 0, h12 = false, gen = 0, shown = null;
  // draw and ask only while the home is in front and the look shows the card (opts.shown, from app.js)
  function ok() { return !document.hidden && (!shown || shown()); }
  var STALE_MS = 5 * 60000;   // no answer for this long: hide the card rather than show old minutes
  function css() {
    if (document.getElementById("departures-css")) return;
    var st = document.createElement("style");
    st.id = "departures-css";
    st.textContent =
      "#departures{position:fixed;top:28vh;right:4.1vw;z-index:5;max-width:24vw;padding:.9vh 1.1vw;border-radius:1vh;" +
      "background:rgba(0,0,0,.45);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);color:rgba(255,255,255,.92);font:500 1.5vh/1.5 system-ui,sans-serif;pointer-events:none;" +
      "text-shadow:0 0 3px #000,0 0 6px rgba(0,0,0,.9),0 1px 2px #000}#departures[hidden]{display:none}" +
      "#departures .dp-h{font-weight:700;opacity:.7;letter-spacing:.04em;margin-top:.6vh;text-transform:uppercase;font-size:1.25vh}" +
      "#departures .dp-h:first-child{margin-top:0}" +
      "#departures .dp-r{display:flex;gap:.7vw;white-space:nowrap}#departures .dp-l{min-width:2.4vw;font-weight:700}" +
      "#departures .dp-d{flex:1;overflow:hidden;text-overflow:ellipsis}#departures .dp-w{min-width:4.2vw;text-align:right}" +
      "#departures .dp-live{color:#9be8a6}" +
      "#departures .dp-t{margin-top:.9vh;padding-top:.7vh;border-top:1px solid rgba(255,255,255,.25);display:flex;gap:.7vw;white-space:nowrap}" +
      "#departures .dp-legs{display:flex;flex-wrap:wrap;gap:.5vw;align-items:center;margin-top:.5vh;font-weight:700}#departures .dp-a{opacity:.6}" +
      "#departures .dp-t b{font-weight:700}#departures .dp-t span:first-child{flex:1;overflow:hidden;text-overflow:ellipsis}";
    document.head.appendChild(st);
  }
  function draw(groups, tr) {
    if (!box) {
      box = document.createElement("div");
      box.id = "departures";
      box.setAttribute("aria-hidden", "true");
      document.body.appendChild(box);
    }
    while (box.firstChild) box.removeChild(box.firstChild);
    var any = false;
    groups.forEach(function (g) {
      if (!g.rows.length) return;
      any = true;
      var h = document.createElement("div"); h.className = "dp-h"; h.textContent = g.name; box.appendChild(h);
      g.rows.forEach(function (r) {
        var row = document.createElement("div"); row.className = "dp-r";
        var l = document.createElement("span"); l.className = "dp-l"; l.textContent = r.line;
        var d = document.createElement("span"); d.className = "dp-d"; d.textContent = r.dest;
        var w = document.createElement("span"); w.className = "dp-w" + (r.live ? " dp-live" : ""); w.textContent = r.when;
        row.appendChild(l); row.appendChild(d); row.appendChild(w); box.appendChild(row);
      });
    });
    if (tr) {   // the journey: where to, how long, and when it leaves and arrives
      any = true;
      var t = document.createElement("div"); t.className = "dp-t";
      var a = document.createElement("span"); a.textContent = tr.label ? "→ " + tr.label : "→";
      var b = document.createElement("b"); b.textContent = tr.mins + " min";
      var c = document.createElement("span"); c.textContent = tr.start + "–" + tr.end;
      t.appendChild(a); t.appendChild(b); t.appendChild(c);
      if (tr.legs && tr.legs.length) {   // the way: walk, bus 79, train L2 ...
        var wrap = document.createElement("div"); wrap.className = "dp-legs";
        tr.legs.forEach(function (l, i) {
          if (i) { var arrow = document.createElement("span"); arrow.className = "dp-a"; arrow.textContent = "\u203A"; wrap.appendChild(arrow); }
          var s = document.createElement("span"); s.className = "dp-leg";
          var ic = Object.prototype.hasOwnProperty.call(ICON, l.mode) ? ICON[l.mode] : "\u2022";
          s.textContent = ic + (l.mode === "foot" || !l.code ? "" : " " + l.code);
          wrap.appendChild(s);
        });
        box.appendChild(t); box.appendChild(wrap);
      } else box.appendChild(t);
    }
    box.hidden = !any;
  }
  function paint() { draw(build(last, stops, Date.now(), h12), buildTrip({ t0: tripData }, trip, Date.now(), h12)); }
  function refresh() {
    if ((!stops.length && !trip) || !ok() || !root.fetch) return;
    var mine = gen;
    // a journey search is dearer than a departure list: ask for it every few minutes, not every 30 s
    // (or at once when the cached journey has left and no longer shows)
    var withTrip = !!trip && (!tripData || Date.now() - tripAt > TRIP_EVERY_MS || !buildTrip({ t0: tripData }, trip, Date.now(), h12));
    if (!stops.length && !withTrip) return;   // a trip only config has nothing to ask between journey searches
    root.fetch(API, { method: "POST", credentials: "omit", cache: "no-store",
      headers: { "Content-Type": "application/json", "ET-Client-Name": CLIENT }, body: query(stops, withTrip ? trip : null) })
      .then(function (r) { return r.ok ? r.text() : null; })
      .then(function (s) {
        var j = null;
        try { j = s == null || s.length > 524288 ? null : JSON.parse(s); } catch (e) { j = null; }
        if (mine !== gen) return;   // the stops changed while this was on its way
        if (j && j.data) {
          last = j.data; lastAt = Date.now();   // (a trip only config refreshes lastAt on each journey search)
          if (withTrip) { tripData = j.data.t0 || null; tripAt = Date.now(); }
          paint();
        }   // nothing usable: keep what is showing for now
      }, function () {});
  }
  // The minutes tick down between asks, from the last answer.
  function tick() {
    if (!last || !box) return;
    if (!ok()) { box.hidden = true; return; }
    if (Date.now() - lastAt > STALE_MS) { last = null; box.hidden = true; return; }
    paint();
  }

  api.start = function (cfg, opts) {
    clearInterval(timer); timer = null;
    gen++; last = null; tripData = null; tripAt = 0; h12 = !!(opts && opts.clock24 === false);
    shown = opts && typeof opts.shown === "function" ? opts.shown : null;
    stops = cleanStops(cfg); trip = cleanTrip(cfg);
    if (!stops.length && !trip) { if (box) box.hidden = true; return; }
    css();
    refresh();
    var n = 0, per = EVERY_S / TICK_S;
    timer = setInterval(function () { n++; tick(); if (n % per === 0) refresh(); }, TICK_S * 1000);
  };
  api.setClock24 = function (c) { h12 = c === false; if (last) tick(); };
  document.addEventListener("visibilitychange", function () { if (!document.hidden) refresh(); });
})(typeof window !== "undefined" ? window : globalThis);
