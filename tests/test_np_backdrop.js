// The Now playing backdrop (home.np_backdrop): the playing song's cover, blurred and dimmed, behind the home.
// Run: node tests/test_np_backdrop.js
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const web = path.join(__dirname, "../tv-home/web");
const app = fs.readFileSync(path.join(web, "app.js"), "utf8");
const css = fs.readFileSync(path.join(web, "app.css"), "utf8");
const html = fs.readFileSync(path.join(web, "index.html"), "utf8");
let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; };

// the page has the two crossfading layers, before the scenes so their glass clocks stay in front
ok(/id="np-backdrop"[^>]*><div class="npbd"><\/div><div class="npbd"><\/div><\/div>\s*<div class="scenes"/.test(html), "two layers sit just before the scenes");

// the look: blurred, dimmed, crossfading, with the scene photos stepping aside and a darker top for the clock
ok(/\.npbd \{[^}]*filter: blur\([^)]*\) brightness\(0\.[0-9]+\)/.test(css), "the cover is blurred and dimmed");
ok(/\.npbd \{[^}]*transition: opacity 1200ms/.test(css) && /\.npbd\.on \{ opacity: 1; \}/.test(css), "the layers crossfade");
ok(/html\.np-backdrop \.scene \.sbg, html\.np-backdrop \.scene \.fg \{ opacity: 0; transition: opacity 1200ms[^}]*\}/.test(css), "the scene photos fade out under it");
ok(/\.np-backdrop::after[^}]*linear-gradient\(180deg, rgba\(0, 0, 0, 0\.[0-9]+\) 0%/.test(css), "the top is darker for the clock and date");
ok(/html\.np-backdrop \.gclock \.fill/.test(css), "the glass clock gets a plain fill over the cover");

// the setting: Home settings win over home.np_backdrop, on unless false; a row in Now playing
ok(/NP_BACKDROP = typeof ST\.np_backdrop === "boolean" \? ST\.np_backdrop : HOME\.np_backdrop !== false;/.test(app), "saved setting, then the design, else on");
ok(/key: "np-backdrop", label: t\("np_backdrop"\)/.test(app), "the settings row exists");
const sb = { window: {}, navigator: { language: "en" }, document: { documentElement: {} } };
vm.runInNewContext(fs.readFileSync(path.join(web, "i18n.js"), "utf8"), sb);
ok(sb.window.I18N.strings.en.np_backdrop === "Cover as background", "the English words");
ok(/renderNp\(\) \{\s*var el = \$\("np"\), on = npVisible\(\);\s*npBackdrop\(\);/.test(app), "every Now playing render re-reads the backdrop");

// run npBackdrop itself against a tiny page
const i = app.indexOf("function npBackdrop()");
let d = 0, j = app.indexOf("{", i);
for (; j < app.length; j++) { if (app[j] === "{") d++; else if (app[j] === "}" && --d === 0) break; }
const src = app.slice(i, j + 1);
function world(over) {
  const timers = [];
  const classes = new Set();
  const layers = [0, 1].map(() => { const l = { style: {}, on: false }; l.classList = { add: () => { l.on = true; }, remove: () => { l.on = false; } }; return l; });
  const loads = [];
  const ctx = Object.assign({
    NP_BACKDROP: true, LIGHTER: false, LOOP: false, OLED: false, music: null, npVisible: () => true,
    NP_BD_HOLD_MS: 90000, npBdTimer: null, npBdIdle: false, npBdUrl: "", npBdShown: "", npBdBad: "", npBdFront: 0,
    $: () => ({ children: layers }), cssUrl: (u) => "url(" + u + ")",
    setTimeout: (f, ms) => { timers.push({ f, ms }); return timers.length; }, clearTimeout: (id) => { if (id) timers[id - 1] = null; },
    document: { documentElement: { classList: { toggle: (c, v) => { if (v) classes.add(c); else classes.delete(c); } } } },
    Image: function () { loads.push(this); },
  }, over);
  vm.createContext(ctx);
  vm.runInContext(src + "; this.npBackdrop = npBackdrop;", ctx);
  return { ctx, timers, classes, layers, loads, loaded: (k) => { loads[k].onload(); } };
}
const song = (art, state) => ({ art, state: state || "playing" });

let w = world({ music: song("a.jpg") });
w.ctx.npBackdrop();
ok(w.loads.length === 1 && !w.classes.has("np-backdrop"), "the cover loads first, nothing shows until it has");
w.loaded(0);
ok(w.classes.has("np-backdrop") && w.layers[1].on && w.layers[1].style.backgroundImage === "url(a.jpg)", "the loaded cover fades in on a layer");

w.ctx.music = song("b.jpg");
w.ctx.npBackdrop(); w.loaded(1);
ok(w.layers[0].on && !w.layers[1].on && w.layers[0].style.backgroundImage === "url(b.jpg)", "the next song crossfades to the other layer");

w.ctx.music = song("b.jpg", "paused");
w.ctx.npBackdrop();
ok(w.classes.has("np-backdrop") && w.timers.length === 1 && w.timers[0].ms === 90000, "a paused song keeps it for a while");
w.timers[0].f();
ok(!w.classes.has("np-backdrop"), "after the wait the scene photos come back");
w.ctx.music = song("b.jpg");
w.ctx.npBackdrop();
ok(w.classes.has("np-backdrop"), "playing again brings it back");

w.ctx.music = null;
w.ctx.npBackdrop();
ok(!w.classes.has("np-backdrop"), "no music, no backdrop");

for (const [name, over] of [["off", { NP_BACKDROP: false }], ["Lighter", { LIGHTER: true }], ["Loop", { LOOP: true }], ["OLED", { OLED: true }],
  ["no cover", { music: song("") }], ["card hidden", { npVisible: () => false }], ["idle card", { music: song("a.jpg", "idle") }]]) {
  const x = world(Object.assign({ music: song("a.jpg") }, over));
  x.ctx.npBackdrop();
  ok(x.loads.length === 0 && !x.classes.has("np-backdrop"), name + ": no backdrop");
}

w = world({ music: song("bad.jpg") });
w.ctx.npBackdrop(); w.loads[0].onerror();
w.ctx.npBackdrop();
ok(!w.classes.has("np-backdrop"), "a cover that will not load leaves the scene photo");
ok(w.loads.length === 1, "a cover that failed is not asked for again in a loop");
w.ctx.music = song("good.jpg");
w.ctx.npBackdrop(); w.loaded(1);
ok(w.classes.has("np-backdrop") && w.layers.some((l) => l.style.backgroundImage === "url(good.jpg)"), "the next song's cover still loads");
w.ctx.music = null; w.ctx.npBackdrop();
w.ctx.music = song("bad.jpg"); w.ctx.npBackdrop();
ok(w.loads.length === 3, "after the music stops the failed cover is tried again");

// a cover that fails while an older one shows takes the old one away
w = world({ music: song("a.jpg") });
w.ctx.npBackdrop(); w.loaded(0);
w.ctx.music = song("bad.jpg"); w.ctx.npBackdrop(); w.loads[1].onerror();
ok(!w.classes.has("np-backdrop"), "the old cover does not linger under a song whose cover failed");

// aerial and video backgrounds keep the screen, a scene's own clip steps aside, the transition is scoped
ok(/html\.has-video \.np-backdrop, html\.aerial-mode \.np-backdrop \{ display: none; \}/.test(css), "no cover over the video or aerial backgrounds (and the saver's clock)");
ok(/html\.np-backdrop \.scene \.svid \{ opacity: 0; \}/.test(css), "a scene's own clip fades out under the cover");
ok(!/^\.scene \.sbg, \.scene \.fg \{ transition/m.test(css), "the photo transition is only under html.np-backdrop");

// Lighter home switched on takes the blur away at once
ok(/function setLighter\(on\) \{[^}]*npBackdrop\(\)/.test(app), "setLighter re-reads the backdrop");

console.log(n + " passed");
