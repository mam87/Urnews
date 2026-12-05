// Applies saved reader preferences before first paint (theme, font size, images, motion).
try {
  var p = JSON.parse(localStorage.getItem("nabd-prefs") || "{}") || {}, r = document.documentElement;
  // v7 (Dec 2026, Nabd-style): light is the default look. Once, switch every reader to light; they can pick dark again.
  if (!localStorage.getItem("lahza-v7-light")) { p.theme = "light"; localStorage.setItem("nabd-prefs", JSON.stringify(p)); localStorage.removeItem("nabd-theme"); localStorage.setItem("lahza-v7-light", "1"); }
  var t = p.theme || localStorage.getItem("nabd-theme") || "light";
  if (t === "dark" || t === "light") r.dataset.theme = t;
  if (p.fs) r.style.setProperty("--fs", String(p.fs));
  if (p.noimg) r.dataset.noimg = "1";
  if (p.motion === "reduce") r.dataset.motion = "reduce";
  if (p.density === "compact") r.dataset.density = "compact";
} catch (e) {}
// Site language: Arabic (RTL) by default, English (LTR) when chosen. Set before first paint.
try {
  var q = /[?&]lang=(en|ar)\b/.exec(location.search), l = q ? q[1] : localStorage.getItem("nabd-lang");
  if (q) localStorage.setItem("nabd-lang", q[1]);
  if (l === "en") { document.documentElement.lang = "en"; document.documentElement.dir = "ltr"; }
} catch (e) {}
