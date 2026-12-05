// Sports centre (sports.html): 365Scores / Kooora-inspired layout — compact single-line match rows,
// live banner, 2-column desktop view with quick standings widget & sports news, and visual match stats.
import { sb, h, time, shortDate, date as longDate, ammanDay, configured, ARTICLE_COLS, loadSources } from "./common.js";
import { renderChrome } from "./layout.js";
import { EN, L, langFilter } from "./i18n.js";
import { card } from "./cards.js";
import { sports, ATTRIBUTION } from "./sports-data.js";
import { adSlot, mount } from "./monetize.js";
import { SPORTS, COMPETITIONS, COMP_GROUPS, COMP_BY_SLUG, COMP_BY_NAME, teamAr, teamAliases, compAr, phraseAr } from "./sports-names.js";

const chrome = renderChrome({ active: "sports" });
const root = document.getElementById("app");
const P = new URLSearchParams(location.search);
const SPORT = SPORTS.some(([s]) => s === P.get("sport")) ? P.get("sport") : "football";
const today = () => ammanDay(Date.now());
const put = (el, ...kids) => el.replaceChildren(...kids.flat().filter((k) => k !== null && k !== undefined && k !== false));
const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || "");

// ---------- helpers ----------
const tName = (n) => (EN ? n : teamAr(n) || n);
const compName = (nameOrSlug) => {
  const c = COMP_BY_SLUG[nameOrSlug] || COMP_BY_NAME[String(nameOrSlug || "").toLowerCase()];
  return c ? (EN ? c[3] : c[2]) : EN ? nameOrSlug : compAr(nameOrSlug) || nameOrSlug;
};
const ph = (s) => (EN ? s : phraseAr(s));
const url = (o) => "sports.html?" + new URLSearchParams(Object.entries({ sport: SPORT, ...o }).filter(([, v]) => v !== null && v !== undefined && v !== "")).toString();
const logo = (src, size = 20) =>
  src
    ? h("img", {
        src, alt: "", loading: "lazy", decoding: "async", referrerpolicy: "no-referrer",
        width: String(size), height: String(size),
        style: `width:${size}px;height:${size}px;object-fit:contain;flex-shrink:0;border-radius:3px`,
        onerror: (e) => e.target.remove(),
      })
    : h("span", { "aria-hidden": "true", style: `width:${size}px;height:${size}px;border-radius:50%;background:rgba(128,128,128,.18);display:inline-block;flex-shrink:0` });

const shiftDay = (d, n) => {
  const t = new Date(d + "T12:00:00Z");
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
};
const dayLabel = (d) =>
  d === today() ? L("اليوم", "Today")
  : d === shiftDay(today(), -1) ? L("أمس", "Yesterday")
  : d === shiftDay(today(), 1) ? L("غداً", "Tomorrow")
  : shortDate(d + "T12:00:00+03:00");

const clock = (t) => new Intl.DateTimeFormat(EN ? "en-GB" : "ar-JO-u-nu-latn", { timeZone: "Asia/Amman", hour: "numeric", minute: "2-digit", second: "2-digit" }).format(t);

function attribution() {
  return h("p", { class: "sp-attrib", style: "margin-top:24px;opacity:.7;font-size:12px;text-align:center" },
    L("بيانات النتائج والجداول: ", "Scores & tables data: "),
    h("a", { href: ATTRIBUTION.href, target: "_blank", rel: "noopener", title: ATTRIBUTION.title }, ATTRIBUTION.label),
    L(" · الأوقات بتوقيت عمّان.", " · Times are Amman time."));
}

function errorState(res, retry) {
  const msg = res?.error === "not_found"
    ? L("لم نجد هذه الصفحة لدى مزوّد البيانات.", "The data provider has no such page.")
    : res?.error === "rate_limited"
      ? L("بلغنا حد الطلبات المسموح مؤقتاً. حاول بعد دقيقة.", "Request limit reached for now. Try again in a minute.")
      : L("مزوّد البيانات الرياضية لا يستجيب حالياً. لم نعرض أي نتيجة غير مؤكدة.", "The sports data provider is not responding. No unverified score is shown.");
  return h("div", { class: "state" },
    h("h3", {}, L("البيانات غير متاحة", "Data unavailable")),
    h("p", {}, msg),
    retry ? h("button", { class: "btn", type: "button", onclick: retry }, L("إعادة المحاولة", "Try again")) : null);
}

// ---------- polling & slim status bar ----------
let pollTimer = null, pollFn = null, pollEvery = 0, pollNext = 0;
function poll(fn, everyMs) {
  clearTimeout(pollTimer);
  pollFn = fn;
  pollEvery = everyMs;
  pollNext = everyMs ? Date.now() + everyMs : 0;
  chrome.setLiveState(everyMs ? (everyMs <= 60e3 ? "live" : "polling") : "paused", new Date());
  if (everyMs) pollTimer = setTimeout(tick, everyMs);
  drawCountdown();
}
function tick() {
  if (document.visibilityState === "visible" && pollFn) pollFn(true);
  else if (pollEvery) { pollNext = Date.now() + pollEvery; pollTimer = setTimeout(tick, pollEvery); }
}

const countdownEls = new Set();
function drawCountdown() {
  for (const el of countdownEls) {
    if (!el.isConnected) { if (el.dataset.seen) countdownEls.delete(el); continue; }
    el.dataset.seen = "1";
    const left = pollNext ? Math.max(0, Math.ceil((pollNext - Date.now()) / 1000)) : 0;
    el.replaceChildren(...(pollNext
      ? [L("تحديث تلقائي: ", "Auto: "), h("b", { class: "num" }, left >= 60 ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}` : `${left}${L("ث", "s")}`)]
      : [L("تحديث يدوي", "Manual")]));
  }
}
setInterval(drawCountdown, 1000);

function statusBar(res, showRefresh = true) {
  const countSpan = h("span", { style: "opacity:.78;font-size:12px" });
  if (showRefresh) { countdownEls.add(countSpan); queueMicrotask(drawCountdown); }
  return h("div", {
    class: "sp-fresh" + (res?.stale ? " warn" : res && !res.fetchedAt ? " bad" : ""),
    style: "display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;padding:6px 12px;border-radius:8px;margin:6px 0 12px;font-size:12px;background:rgba(128,128,128,.07)",
  },
    h("span", {},
      res?.fetchedAt
        ? [L("آخر تحديث: ", "Updated: "), h("b", { class: "num" }, clock(res.fetchedAt)),
           res.stale ? h("span", { class: "chip v-allegation", style: "margin-inline-start:8px" }, L("نسخة مخزنة", "Cached")) : null]
        : res ? L("تعذّر التحديث", "Update failed") : L("جاري التحميل…", "Loading…")),
    showRefresh
      ? h("span", { style: "display:inline-flex;align-items:center;gap:8px" },
          countSpan,
          h("button", { class: "btn", type: "button", style: "padding:3px 9px;font-size:11.5px", onclick: () => { if (pollFn) { clearTimeout(pollTimer); pollFn(true); } } }, L("تحديث", "Refresh")))
      : null);
}

// ---------- skeleton ----------
function matchSkeleton(groups = 3) {
  return h("div", { style: "display:flex;flex-direction:column;gap:12px", "aria-hidden": "true" },
    Array.from({ length: groups }, () =>
      h("section", { style: "border:1px solid rgba(128,128,128,.18);border-radius:12px;overflow:hidden;padding:12px" },
        h("div", { style: "width:40%;height:15px;border-radius:6px;background:rgba(128,128,128,.16);margin-bottom:10px" }),
        Array.from({ length: 4 }, () =>
          h("div", { style: "height:38px;border-radius:8px;background:rgba(128,128,128,.09);margin-bottom:6px" })))));
}

// ---------- favourite teams ----------
const FAV_KEY = "lahza-fav-teams";
const favs = new Set((() => {
  try { const v = JSON.parse(localStorage.getItem(FAV_KEY) || "[]"); return Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(0, 50) : []; } catch { return []; }
})());
const favListeners = new Set();
function toggleFav(team) {
  if (favs.has(team)) favs.delete(team); else favs.add(team);
  try { localStorage.setItem(FAV_KEY, JSON.stringify([...favs])); } catch { /* ignore */ }
  for (const fn of favListeners) fn();
}
const isFavMatch = (m) => favs.has(m.home) || favs.has(m.away);

function favStar(m) {
  const active = isFavMatch(m);
  const btn = h("button", {
    class: "fav-star", type: "button", "aria-haspopup": "true", "aria-expanded": "false",
    "aria-pressed": String(active),
    "aria-label": L(`المفضلة: ${tName(m.home)} أو ${tName(m.away)}`, `Favourites: ${m.home} or ${m.away}`),
    style: `border:none;background:transparent;cursor:pointer;font-size:15px;padding:4px 6px;color:${active ? "#f59e0b" : "inherit"};opacity:${active ? "1" : ".45"}`,
  }, active ? "★" : "☆");
  btn.addEventListener("click", (e) => {
    e.preventDefault(); e.stopPropagation();
    const wrap = btn.parentElement;
    const open = wrap.querySelector(".fav-menu");
    if (open) { open.remove(); btn.setAttribute("aria-expanded", "false"); return; }
    document.querySelectorAll(".fav-menu").forEach((x) => x.remove());
    const item = (team) => h("button", { type: "button", "aria-pressed": String(favs.has(team)), onclick: (ev) => { ev.stopPropagation(); toggleFav(team); } },
      favs.has(team) ? "★" : "☆", " ", tName(team));
    wrap.append(h("div", { class: "fav-menu", role: "menu" }, item(m.home), item(m.away)));
    btn.setAttribute("aria-expanded", "true");
  });
  return btn;
}
document.addEventListener("click", (e) => { if (!e.target.closest(".fav-menu, .fav-star")) document.querySelectorAll(".fav-menu").forEach((x) => x.remove()); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape") document.querySelectorAll(".fav-menu").forEach((x) => x.remove()); });

// ---------- 365Scores / Kooora single-line match row ----------
function statusPill(m) {
  if (m.status === "live") {
    return h("span", {
      style: "display:inline-flex;align-items:center;gap:4px;font-size:11px;font-weight:700;color:#ef4444;background:rgba(239,68,68,.12);padding:2px 7px;border-radius:999px;white-space:nowrap",
    }, h("span", { class: "live-dot" }), m.minute != null ? `${m.minute}'` : (ph(m.statusText) || L("مباشر", "LIVE")));
  }
  if (m.status === "finished") {
    return h("span", { style: "font-size:11px;font-weight:600;opacity:.65;white-space:nowrap" }, L("انتهت", "FT"));
  }
  if (m.status === "upcoming") {
    return h("span", { class: "num", style: "font-size:12px;font-weight:600;opacity:.85;white-space:nowrap" }, m.time ? time(m.time) : "—");
  }
  return h("span", { style: "font-size:11px;opacity:.65" }, ph(m.statusText) || "—");
}

const score = (v) => (v === null || v === undefined ? "–" : String(v));
const pair = (a, b, sep = " - ") => [h("span", {}, score(a)), h("span", { class: "sep", "aria-hidden": "true" }, sep.trim()), h("span", {}, score(b))];
const pairText = (a, b) => `${score(a)} - ${score(b)}`;

function matchRow365(m) {
  const scored = m.homeScore !== null && m.awayScore !== null && m.status !== "upcoming";
  const win = scored && m.status === "finished" ? (m.homeScore > m.awayScore ? "h" : m.awayScore > m.homeScore ? "a" : "") : "";
  const isLive = m.status === "live";

  const centerBox = scored
    ? h("span", {
        class: "num",
        style: `display:inline-flex;align-items:center;justify-content:center;gap:5px;min-width:54px;padding:3px 8px;border-radius:7px;font-weight:800;font-size:13.5px;background:${isLive ? "rgba(239,68,68,.14)" : "rgba(128,128,128,.11)"};color:${isLive ? "#ef4444" : "inherit"}`,
      }, score(m.homeScore), h("span", { style: "opacity:.45" }, "-"), score(m.awayScore))
    : h("span", {
        style: "display:inline-flex;align-items:center;justify-content:center;min-width:54px;padding:3px 8px;border-radius:7px;font-size:11.5px;font-weight:600;opacity:.6;background:rgba(128,128,128,.07)",
      }, L("ضد", "vs"));

  const rowBody = h("div", {
    style: "display:grid;grid-template-columns:58px minmax(0,1fr) auto minmax(0,1fr);align-items:center;gap:8px;flex:1;min-width:0;padding:8px 10px",
  },
    h("span", { style: "display:flex;justify-content:flex-start" }, statusPill(m)),
    h("span", { style: `display:flex;align-items:center;justify-content:flex-end;gap:6px;min-width:0;font-weight:${win === "h" ? "700" : "500"};font-size:13px` },
      h("span", { style: "overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:end" }, tName(m.home)),
      logo(m.homeLogo, 18)),
    centerBox,
    h("span", { style: `display:flex;align-items:center;justify-content:flex-start;gap:6px;min-width:0;font-weight:${win === "a" ? "700" : "500"};font-size:13px` },
      logo(m.awayLogo, 18),
      h("span", { style: "overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:start" }, tName(m.away))));

  const label = `${tName(m.home)} ${scored ? score(m.homeScore) + " - " + score(m.awayScore) : L("ضد", "vs")} ${tName(m.away)}`;
  const link = m.slug
    ? h("a", { href: url({ match: m.slug }), "aria-label": label, style: "display:flex;flex:1;min-width:0;text-decoration:none;color:inherit" }, rowBody)
    : h("div", { style: "display:flex;flex:1;min-width:0" }, rowBody);

  return h("div", {
    class: "mrow-wrap",
    style: "display:flex;align-items:center;border-top:1px solid rgba(128,128,128,.12);position:relative",
  }, link, favStar(m));
}

function favBlock(list) {
  if (!favs.size) return null;
  const mine = list.filter(isFavMatch).sort(byKickoff);
  return h("section", {
    "aria-label": L("فرقي المفضلة", "My teams"),
    style: "border:1px solid rgba(245,158,11,.35);border-radius:12px;overflow:hidden;margin-bottom:14px;background:rgba(245,158,11,.04)",
  },
    h("div", { style: "display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;padding:9px 12px;background:rgba(245,158,11,.10);font-weight:700;font-size:13.5px" },
      h("span", {}, "★ ", L("فرقي المفضلة", "My teams"), " ", h("span", { class: "num", style: "opacity:.7;font-size:12px" }, `(${mine.length})`)),
      h("div", { style: "display:flex;flex-wrap:wrap;gap:6px" }, [...favs].map((t) =>
        h("span", { class: "chip", style: "font-size:11.5px;padding:2px 8px" }, tName(t),
          h("button", { type: "button", style: "margin-inline-start:4px;border:none;background:none;cursor:pointer;color:inherit", "aria-label": L(`إزالة ${tName(t)}`, `Remove ${t}`), onclick: () => toggleFav(t) }, "×"))))),
    mine.length
      ? mine.map(matchRow365)
      : h("p", { class: "note", style: "padding:10px 12px;margin:0;font-size:12.5px" }, L("لا مباريات لفرقك المفضلة في هذا اليوم.", "None of your teams play on this day.")));
}

function liveBanner(list) {
  const live = list.filter((m) => m.status === "live");
  if (!live.length) return null;
  return h("section", {
    "aria-label": L("مباشر الآن", "Live now"),
    style: "border:1px solid rgba(239,68,68,.35);border-radius:12px;overflow:hidden;margin-bottom:14px",
  },
    h("div", { style: "display:flex;align-items:center;justify-content:space-between;padding:9px 12px;background:rgba(239,68,68,.10);font-weight:700;font-size:13.5px;color:#ef4444" },
      h("span", { style: "display:inline-flex;align-items:center;gap:7px" }, h("span", { class: "live-dot" }), L("مباريات جارية الآن", "Live Now")),
      h("span", { class: "num", style: "font-size:12px" }, live.length)),
    live.map(matchRow365));
}

// ---------- collapsible league cards ----------
const COLL_KEY = "lahza-sp-collapsed";
const collapsed = new Set((() => {
  try { const v = JSON.parse(localStorage.getItem(COLL_KEY) || "[]"); return Array.isArray(v) ? v.slice(0, 200) : []; } catch { return []; }
})());
function setCollapsed(name, on) {
  if (on) collapsed.add(name); else collapsed.delete(name);
  try { localStorage.setItem(COLL_KEY, JSON.stringify([...collapsed])); } catch { /* ignore */ }
}
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && pollFn && pollEvery) { clearTimeout(pollTimer); pollFn(true); } });

const STATUS_ORDER = { live: 0, upcoming: 1, finished: 2 };
const byKickoff = (a, b) => (STATUS_ORDER[a.status] ?? 3) - (STATUS_ORDER[b.status] ?? 3) || (a.time || "").localeCompare(b.time || "");

function groupByComp(list) {
  const groups = new Map();
  for (const m of list) {
    const k = m.competition || L("أخرى", "Other");
    if (!groups.has(k)) groups.set(k, { name: k, logo: m.competitionLogo, items: [] });
    groups.get(k).items.push(m);
  }
  const order = (g) => { const c = COMP_BY_NAME[g.name.toLowerCase()]; return c ? COMPETITIONS.indexOf(c) : 100; };
  return [...groups.values()].sort((a, b) =>
    order(a) - order(b) ||
    b.items.some((m) => m.status === "live") - a.items.some((m) => m.status === "live") ||
    compName(a.name).localeCompare(compName(b.name), EN ? "en" : "ar"));
}

function compCard365(g) {
  const c = COMP_BY_NAME[g.name.toLowerCase()];
  const live = g.items.filter((m) => m.status === "live").length;
  const folded = collapsed.has(g.name) && !live;

  const rowsWrap = h("div", { style: folded ? "display:none" : "display:block" }, ...g.items.sort(byKickoff).map(matchRow365));
  const toggle = h("button", {
    type: "button",
    "aria-expanded": String(!folded),
    style: "border:none;background:transparent;cursor:pointer;font-size:12px;opacity:.7;color:inherit;padding:2px 6px",
    onclick: () => {
      const isHidden = rowsWrap.style.display === "none";
      rowsWrap.style.display = isHidden ? "block" : "none";
      setCollapsed(g.name, !isHidden);
      toggle.setAttribute("aria-expanded", String(isHidden));
      toggle.textContent = isHidden ? "▾" : "▸";
    },
  }, folded ? "▸" : "▾");

  return h("section", {
    style: "border:1px solid rgba(128,128,128,.18);border-radius:12px;overflow:hidden;margin-bottom:12px",
  },
    h("div", {
      style: "display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 12px;background:rgba(128,128,128,.07);font-size:13px;font-weight:700",
    },
      h("div", { style: "display:flex;align-items:center;gap:8px;min-width:0" },
        logo(g.logo, 18),
        c
          ? h("a", { href: url({ comp: c[0] }), style: "color:inherit;text-decoration:none;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" }, compName(c[0]))
          : h("span", { style: "overflow:hidden;text-overflow:ellipsis;white-space:nowrap" }, compName(g.name)),
        live ? h("span", { class: "chip breaking", style: "font-size:10.5px;padding:1px 6px" }, L(`${live} مباشر`, `${live} live`)) : null),
      h("div", { style: "display:flex;align-items:center;gap:6px;flex-shrink:0" },
        c ? h("a", { href: url({ comp: c[0], tab: "table" }), style: "font-size:11px;font-weight:600;opacity:.75;text-decoration:none;color:inherit" }, L("الترتيب", "Table")) : null,
        h("span", { class: "num", style: "font-size:11.5px;opacity:.6" }, `(${g.items.length})`),
        toggle)),
    rowsWrap);
}

function matchList(list) {
  const groups = groupByComp(list);
  const famOf = (g) => COMP_BY_NAME[g.name.toLowerCase()]?.[6] || "other";
  const blocks = [];
  for (const [key, ar, en] of COMP_GROUPS) {
    const gs = groups.filter((g) => famOf(g) === key);
    if (gs.length) {
      blocks.push(h("div", { style: "margin-bottom:14px" },
        h("div", { style: "font-size:12px;font-weight:700;opacity:.65;text-transform:uppercase;margin:0 4px 6px" }, EN ? en : ar),
        gs.map(compCard365)));
    }
  }
  const rest = groups.filter((g) => famOf(g) === "other");
  if (rest.length) {
    const cards = rest.map(compCard365);
    blocks.push(blocks.length && rest.length > 4
      ? h("details", { open: rest.some((g) => g.items.some((m) => m.status === "live")), style: "margin-top:8px" },
          h("summary", { style: "cursor:pointer;font-size:13px;font-weight:700;padding:8px 4px;opacity:.8" },
            L("بطولات أخرى", "Other competitions"), ` (${rest.reduce((n, g) => n + g.items.length, 0)})`),
          cards)
      : h("div", {}, cards));
  }
  return h("div", {}, blocks);
}

async function dayFixtures({ day, competition, force }) {
  const live = day === today();
  const [a, b] = await Promise.all([shiftDay(day, -1), day].map((d) => sports.fixtures({ sport: SPORT, date: d, competition, live, force })));
  if (!a.data && !b.data) return { data: null, fetchedAt: null, stale: false, error: b.error || a.error };
  const seen = new Set();
  const data = [...(a.data || []), ...(b.data || [])].filter((m) =>
    m.time && ammanDay(m.time) === day && !seen.has(m.url || m.home + m.away + m.time) && seen.add(m.url || m.home + m.away + m.time));
  return { data, fetchedAt: Math.min(a.fetchedAt || Infinity, b.fetchedAt || Infinity), stale: a.stale || b.stale || !a.data || !b.data, error: a.error || b.error };
}

function dayNav(day, onPick) {
  const input = h("input", { type: "date", value: day, "aria-label": L("اختر يوماً", "Pick a day"), style: "font-size:12px;padding:4px 6px", onchange: (e) => isDate(e.target.value) && onPick(e.target.value) });
  return h("div", { class: "sp-days", style: "display:flex;flex-wrap:wrap;align-items:center;gap:6px" },
    h("button", { class: "btn", type: "button", onclick: () => onPick(shiftDay(day, -1)), "aria-label": L("اليوم السابق", "Previous day") }, EN ? "‹" : "›"),
    [-1, 0, 1].map((n) => {
      const d = shiftDay(today(), n);
      return h("button", { class: "btn", type: "button", "aria-pressed": String(d === day), onclick: () => onPick(d) }, dayLabel(d));
    }),
    h("button", { class: "btn", type: "button", onclick: () => onPick(shiftDay(day, 1)), "aria-label": L("اليوم التالي", "Next day") }, EN ? "›" : "‹"),
    input);
}

// ---------- Quick Mini-Standings Sidebar Widget (365Scores / Kooora style) ----------
async function quickStandingsWidget() {
  if (SPORT !== "football") return null;
  const tableComps = COMPETITIONS.filter((c) => c[4] !== false);
  if (!tableComps.length) return null;

  let activeSlug = tableComps[0][0];
  const select = h("select", {
    "aria-label": L("اختر بطولة", "Select league"),
    style: "font-size:12px;padding:4px 8px;border-radius:6px;border:1px solid rgba(128,128,128,.25);background:transparent;color:inherit;max-width:170px",
    onchange: (e) => { activeSlug = e.target.value; loadMini(); },
  }, tableComps.map((c) => h("option", { value: c[0] }, EN ? c[3] : c[2])));

  const body = h("div", { style: "padding:8px 10px;font-size:12px" }, L("جاري تحميل الترتيب…", "Loading standings…"));
  const fullLink = h("a", { href: url({ comp: activeSlug, tab: "table" }), style: "font-size:11.5px;text-decoration:none;opacity:.8" }, L("الجدول الكامل ↗", "Full table ↗"));

  async function loadMini() {
    fullLink.href = url({ comp: activeSlug, tab: "table" });
    body.replaceChildren(h("p", { class: "note", style: "margin:6px 0" }, L("جاري التحميل…", "Loading…")));
    const res = await sports.standings({ sport: SPORT, slug: activeSlug });
    const rows = res?.data?.tables?.[0]?.rows?.slice(0, 8) || [];
    if (!rows.length) {
      body.replaceChildren(h("p", { class: "note", style: "margin:6px 0" }, L("الترتيب غير متاح حالياً.", "Standings unavailable.")));
      return;
    }
    body.replaceChildren(
      h("table", { style: "width:100%;border-collapse:collapse;font-size:12px" },
        h("thead", {},
          h("tr", { style: "opacity:.6;border-bottom:1px solid rgba(128,128,128,.15)" },
            h("th", { style: "text-align:start;padding:4px" }, "#"),
            h("th", { style: "text-align:start;padding:4px" }, L("الفريق", "Team")),
            h("th", { style: "text-align:center;padding:4px" }, L("ل", "P")),
            h("th", { style: "text-align:end;padding:4px" }, L("ن", "Pts")))),
        h("tbody", {}, rows.map((r) =>
          h("tr", { style: "border-bottom:1px solid rgba(128,128,128,.08)" },
            h("td", { class: "num", style: "padding:5px 4px;opacity:.75" }, r.pos),
            h("td", { style: "padding:5px 4px" },
              h("a", { href: url({ team: r.team_slug }), style: "display:flex;align-items:center;gap:6px;text-decoration:none;color:inherit" },
                logo(r.team_logo, 16),
                h("span", { style: "overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:130px" }, tName(r.team)))),
            h("td", { class: "num", style: "text-align:center;padding:5px 4px;opacity:.8" }, r.p),
            h("td", { class: "num", style: "text-align:end;padding:5px 4px;font-weight:700" }, r.pts))))));
  }

  loadMini();
  return h("section", { style: "border:1px solid rgba(128,128,128,.18);border-radius:12px;overflow:hidden;margin-bottom:16px" },
    h("div", { style: "display:flex;align-items:center;justify-content:space-between;gap:8px;padding:9px 12px;background:rgba(128,128,128,.07)" },
      h("b", { style: "font-size:13px" }, "📊 ", L("الترتيب السريع", "Quick Table")),
      select),
    body,
    h("div", { style: "padding:6px 12px;border-top:1px solid rgba(128,128,128,.12);text-align:end" }, fullLink));
}

// ---------- related Lahza news ----------
async function relatedNews(aliases, title = L("آخر الأخبار", "Latest news")) {
  const box = h("section", { class: "sp-news", style: "margin-top:20px" }, h("div", { class: "section-head" }, h("h2", {}, title)));
  if (!configured) return box;
  const terms = aliases ? [...new Set(aliases)].filter(Boolean).slice(0, 6) : [];
  if (aliases && !terms.length) return box;
  let qb = langFilter(sb.from("news_articles").select(ARTICLE_COLS).eq("status", "published").is("duplicate_of", null).eq("category", "sports"));
  if (terms.length) qb = qb.or(terms.flatMap((a) => [`title.ilike.*${a}*`, `title_en.ilike.*${a}*`]).join(","));
  try {
    const [{ data, error }, srcs] = await Promise.all([qb.order("published_at", { ascending: false }).limit(8), loadSources()]);
    if (error) throw error;
    box.append(data.length ? h("ul", { class: "feed" }, data.map((a) => card(a, srcs.get(a.source_id))))
      : h("p", { class: "note" }, L("لا أخبار حديثة مرتبطة في مصادر لحظة الآن.", "No recent related stories in Lahza's sources.")));
  } catch { box.append(h("p", { class: "note" }, L("تعذّر تحميل الأخبار المرتبطة.", "Could not load related news."))); }
  return box;
}

// ---------- header ----------
function header(sub) {
  const hasComp = Boolean(P.get("comp"));
  const form = h("form", { class: "sp-search", role: "search", action: "sports.html", style: "margin:0;flex:1;min-width:200px;max-width:300px" },
    h("input", { type: "hidden", name: "sport", value: SPORT }),
    h("label", { class: "sr-only", for: "spq" }, L("ابحث عن فريق أو لاعب أو بطولة", "Search a team, player or competition")),
    h("input", { id: "spq", name: "q", type: "search", minlength: "2", maxlength: "60", value: P.get("q") || "", placeholder: L("ابحث عن فريق أو بطولة…", "Search team or league…") }));

  const leaguesDrawer = SPORT === "football"
    ? h("nav", { class: "sp-chips", "aria-label": L("البطولات", "Competitions"), style: hasComp ? "display:flex;margin-top:8px" : "display:none;margin-top:8px" },
        COMP_GROUPS.flatMap(([key, ar, en]) => [
          h("span", { class: "sp-chip-group" }, EN ? en : ar),
          ...COMPETITIONS.filter((c) => c[6] === key).map((c) =>
            h("a", { href: url({ comp: c[0] }), "aria-current": P.get("comp") === c[0] ? "page" : null }, EN ? c[3] : c[2])),
        ]))
    : null;

  const leaguesToggle = SPORT === "football"
    ? h("button", {
        type: "button", class: "btn", "aria-expanded": String(hasComp), style: "white-space:nowrap",
        onclick: (e) => {
          const open = leaguesDrawer.style.display !== "none";
          leaguesDrawer.style.display = open ? "none" : "flex";
          e.currentTarget.setAttribute("aria-expanded", String(!open));
        },
      }, "🏆 ", L("البطولات", "Leagues"))
    : null;

  return h("div", { class: "sp-head", style: "margin-bottom:10px" },
    h("div", { style: "display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px" },
      h("div", {},
        h("h1", { style: "margin:0;font-size:20px" }, h("a", { href: url({}) }, L("المركز الرياضي", "Sports Centre"))),
        sub ? h("span", { class: "meta", style: "font-size:12px" }, sub) : null),
      h("div", { style: "display:flex;flex-wrap:wrap;align-items:center;gap:8px;flex:1;justify-content:flex-end" }, form, leaguesToggle)),
    h("nav", { class: "sp-tabs", "aria-label": L("الرياضات", "Sports"), style: "margin-top:8px" },
      SPORTS.map(([s, ar, en, ic]) => h("a", { href: "sports.html?sport=" + s, "aria-current": s === SPORT ? "page" : null }, ic, " ", EN ? en : ar))),
    leaguesDrawer);
}

// ---------- main day view (365Scores / Kooora 2-column layout) ----------
async function viewDay() {
  let day = isDate(P.get("date")) ? P.get("date") : today();
  let mode = SPORT === "football" ? (P.get("all") === "1" ? "all" : "top") : "all";
  let show = ["live", "upcoming", "finished"].includes(P.get("show")) ? P.get("show") : "all";
  let counts = { all: 0, live: 0, upcoming: 0, finished: 0 };

  const body = h("div", {}, matchSkeleton(3));
  const fresh = h("div", {});
  const controls = h("div", { class: "sp-controls" });
  const favBox = h("div", {});
  const newsBox = h("div", {});
  const standingsBox = h("div", {});

  const mainCol = h("div", { style: "min-width:0;flex:2 1 540px" }, favBox, body);
  const sideCol = h("aside", { style: "min-width:0;flex:1 1 300px" }, standingsBox, newsBox);
  const grid2Col = h("div", { style: "display:flex;flex-wrap:wrap;align-items:flex-start;gap:18px" }, mainCol, sideCol);

  root.replaceChildren(header(L("نتائج حية وجداول البطولات", "Live scores & tables")), controls, fresh, grid2Col, attribution());
  let lastList = null;
  favListeners.add(() => { if (lastList) load(false, true); });
  document.title = L("المركز الرياضي — لحظة", "Sports Centre — Lahza");

  const drawControls = () => controls.replaceChildren(
    dayNav(day, (d) => {
      day = d;
      history.replaceState(null, "", url({ date: d === today() ? null : d, all: mode === "all" && SPORT === "football" ? 1 : null }));
      drawControls();
      load();
    }),
    h("div", { class: "sp-filters" },
      SPORT === "football" ? h("div", { class: "seg", role: "group" },
        [["top", L("أهم البطولات", "Top")], ["all", L("الكل", "All")]].map(([v, t]) =>
          h("button", { type: "button", "aria-pressed": String(mode === v), onclick: () => { mode = v; drawControls(); load(); } }, t))) : null,
      h("div", { class: "seg sp-status", role: "group", "aria-label": L("حالة المباراة", "Match status") },
        [["all", L("الكل", "All")], ["live", L("مباشر", "Live")], ["upcoming", L("قادمة", "Upcoming")], ["finished", L("انتهت", "FT")]].map(([v, t]) =>
          h("button", { type: "button", dataset: { show: v }, "aria-pressed": String(show === v), onclick: () => { show = v; drawControls(); load(); } },
            v === "live" ? h("span", { class: "live-dot" }) : null, t, h("span", { class: "n num" }, counts[v]))))));
  drawControls();

  async function load(force = false, quiet = false) {
    if (!force && !quiet) put(body, matchSkeleton(3));
    const res = await dayFixtures({ day, force });
    fresh.replaceChildren(statusBar(res, day === today()));
    if (!res.data) {
      put(body, errorState(res, () => load(true)));
      poll(load, day === today() ? 120e3 : 0);
      return;
    }
    lastList = res.data;
    put(favBox, favBlock(res.data));

    let list = res.data;
    if (mode === "top") {
      const topList = list.filter((m) => COMP_BY_NAME[(m.competition || "").toLowerCase()]);
      if (!topList.length && list.length && P.get("all") !== "0") mode = "all";
      else list = topList;
    }

    counts = { all: list.length, live: 0, upcoming: 0, finished: 0 };
    for (const m of list) if (m.status in counts) counts[m.status]++;
    drawControls();

    if (show !== "all") list = list.filter((m) => m.status === show);
    const live = res.data.some((m) => m.status === "live");

    if (!list.length) {
      put(body, h("div", { class: "state" },
        h("h3", {},
          show === "live" ? L("لا مباريات مباشرة الآن", "No live matches right now")
          : show === "upcoming" ? L("لا مباريات قادمة في هذا اليوم", "No upcoming matches on this day")
          : show === "finished" ? L("لا مباريات منتهية في هذا اليوم بعد", "No finished matches on this day yet")
          : L("لا مباريات في هذا اليوم", "No matches on this day")),
        show !== "all" && counts.all ? h("button", { class: "btn", type: "button", onclick: () => { show = "all"; drawControls(); load(); } }, L(`عرض الكل (${counts.all})`, `Show all (${counts.all})`)) : null,
        mode === "top" && res.data.length ? h("button", { class: "btn", type: "button", onclick: () => { mode = "all"; drawControls(); load(); } }, L(`عرض كل البطولات (${res.data.length})`, `Show all (${res.data.length})`)) : null));
    } else {
      put(body, h("div", {}, show === "all" ? liveBanner(list) : null, matchList(list)));
    }
    poll(load, day !== today() ? 0 : live ? 30e3 : 300e3);
  }

  // each block appears as soon as its own data arrives (a slow table no longer holds back the news)
  await Promise.all([load(),
    quickStandingsWidget().then((el) => { if (el) standingsBox.replaceChildren(el); }).catch(() => {}),
    sportsNewsSplit().then((el) => newsBox.replaceChildren(el))]);
}

const ARAB = new Set(["JO", "PS", "SA", "AE", "QA", "KW", "BH", "OM", "YE", "IQ", "SY", "LB", "EG", "SD", "LY", "TN", "DZ", "MA", "MR", "SO", "DJ", "KM"]);
async function sportsNewsSplit() {
  const box = h("section", { style: "border:1px solid rgba(128,128,128,.18);border-radius:12px;overflow:hidden;padding:10px 12px" });
  if (!configured) return box;
  try {
    const [{ data, error }, srcs] = await Promise.all([
      langFilter(sb.from("news_articles").select(ARTICLE_COLS).eq("status", "published").is("duplicate_of", null).eq("category", "sports"))
        .order("published_at", { ascending: false }).limit(40),
      loadSources()]);
    if (error) throw error;

    let tab = "all";
    const arab = data.filter((a) => (a.countries || []).some((c) => ARAB.has(c))).slice(0, 6);
    const intl = data.filter((a) => !(a.countries || []).some((c) => ARAB.has(c))).slice(0, 6);
    const all = data.slice(0, 6);

    const head = h("div", { style: "display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px" },
      h("b", { style: "font-size:13.5px" }, "📰 ", L("أخبار الرياضة", "Sports News")));
    const seg = h("div", { class: "seg", role: "group" });
    const feed = h("ul", { class: "feed" });

    const drawNews = () => {
      seg.replaceChildren(
        ...[["all", L("الكل", "All")], ["arab", L("عربية", "Arab")], ["intl", L("عالمية", "World")]].map(([k, t]) =>
          h("button", { type: "button", style: "font-size:11.5px;padding:3px 8px", "aria-pressed": String(tab === k), onclick: () => { tab = k; drawNews(); } }, t)));
      const list = tab === "arab" ? arab : tab === "intl" ? intl : all;
      feed.replaceChildren(
        ...(list.length ? list.map((a) => card(a, srcs.get(a.source_id)))
          : [h("li", { class: "note" }, L("لا أخبار حديثة هنا الآن.", "No recent stories here."))]));
    };

    head.append(seg);
    box.append(head, feed);
    drawNews();
  } catch {
    box.append(h("p", { class: "note" }, L("تعذّر تحميل الأخبار الرياضية.", "Could not load sports news.")));
  }
  return box;
}

// ---------- competition view ----------
async function viewComp(slug) {
  const c = COMP_BY_SLUG[slug];
  const name = c ? compName(slug) : slug;
  document.title = name + L(" — لحظة", " — Lahza");
  let tab = P.get("tab") || (c && !c[4] && c[5] ? "bracket" : "matches");
  let day = isDate(P.get("date")) ? P.get("date") : today();
  const tabs = h("nav", { class: "sp-tabs sub", "aria-label": name });
  const fresh = h("div", {});
  const body = h("div", {}, matchSkeleton(2));
  root.replaceChildren(header(name), tabs, fresh, body, attribution());

  const TABS = [
    ["matches", L("المباريات", "Matches")],
    ...(c?.[4] !== false ? [["table", L("الترتيب", "Table")], ["scorers", L("الهدافون", "Top scorers")], ["assists", L("صناعة الأهداف", "Assists")]] : []),
    ...(c?.[5] ? [["bracket", L("الأدوار الإقصائية", "Bracket")]] : []),
  ];
  const drawTabs = () => tabs.replaceChildren(...TABS.map(([k, t]) =>
    h("button", { type: "button", "aria-pressed": String(k === tab), onclick: () => { tab = k; history.replaceState(null, "", url({ comp: slug, tab: k })); drawTabs(); load(); } }, t)));
  drawTabs();

  async function findDay(dir) {
    put(body, h("p", { class: "note" }, L("نبحث عن أقرب يوم مباريات…", "Looking for the nearest match day…")));
    for (let i = 1; i <= 10; i++) {
      const d = shiftDay(day, dir * i);
      const r = await dayFixtures({ day: d, competition: slug });
      if (r.data?.length) { day = d; return load(); }
      if (!r.data) break;
    }
    put(body, h("div", { class: "state" }, L("لم نجد مباريات خلال الأيام العشرة.", "No matches found within ten days.")));
  }

  async function load(force = false) {
    poll(null, 0);
    if (!force) put(body, matchSkeleton(2));
    if (tab === "matches") {
      const res = await dayFixtures({ day, competition: slug, force });
      fresh.replaceChildren(statusBar(res, day === today()));
      if (!res.data) return put(body, errorState(res, () => load(true)));
      put(body, dayNav(day, (d) => { day = d; load(); }),
        res.data.length ? matchList(res.data)
          : h("div", { class: "state" },
              h("h3", {}, L("لا مباريات في هذا اليوم", "No matches on this day")),
              h("div", { class: "toolbar", style: "justify-content:center" },
                h("button", { class: "btn", type: "button", onclick: () => findDay(-1) }, L("آخر يوم مباريات", "Previous match day")),
                h("button", { class: "btn btn-primary", type: "button", onclick: () => findDay(1) }, L("أقرب يوم مباريات قادم", "Next match day")))));
      const live = res.data.some((m) => m.status === "live");
      poll(load, day !== today() ? 0 : live ? 30e3 : 300e3);
      return;
    }
    if (tab === "table") {
      const res = await sports.standings({ sport: SPORT, slug });
      fresh.replaceChildren(statusBar(res, false));
      if (!res.data) return put(body, errorState(res, () => load(true)));
      return put(body, ...(res.data.tables || []).map(standingsTable));
    }
    if (tab === "scorers" || tab === "assists") {
      const res = await sports.scorers({ sport: SPORT, slug, stat: tab === "assists" ? "assists" : "goals" });
      fresh.replaceChildren(statusBar(res, false));
      if (!res.data) return put(body, errorState(res, () => load(true)));
      return put(body, scorersTable(res.data.scorers || [], tab));
    }
    if (tab === "bracket") {
      const res = await sports.bracket({ sport: SPORT, slug });
      fresh.replaceChildren(statusBar(res, false));
      if (!res.data) return put(body, errorState(res, () => load(true)));
      return put(body, bracketView(res.data));
    }
  }
  await load();
  if (c) body.after(await relatedNews([c[2], c[3], c[1]]));
}

function standingsTable(t) {
  const rows = t.rows || [];
  const promos = new Map(rows.filter((r) => r.promo_name).map((r) => [r.promo_name, r.promo_color]));
  return h("div", { class: "sp-table" },
    t.group ? h("h3", {}, ph(t.group)) : null,
    h("div", { class: "table-wrap" }, h("table", { class: "standings" },
      h("thead", {}, h("tr", {}, h("th", {}, "#"), h("th", {}, L("الفريق", "Team")), h("th", {}, L("لعب", "P")), h("th", { class: "sp-opt" }, L("فاز", "W")), h("th", { class: "sp-opt" }, L("تعادل", "D")), h("th", { class: "sp-opt" }, L("خسر", "L")), h("th", { class: "sp-opt" }, L("الأهداف", "Goals")), h("th", {}, L("الفارق", "GD")), h("th", {}, L("النقاط", "Pts")))),
      h("tbody", {}, rows.map((r) => h("tr", {},
        h("td", { class: "num", style: /^#[0-9a-f]{3,8}$/i.test(r.promo_color || "") ? `border-inline-start: 4px solid ${r.promo_color}` : "" }, r.pos),
        h("td", {}, h("a", { class: "tcell", href: url({ team: r.team_slug }) }, logo(r.team_logo, 20), tName(r.team))),
        h("td", { class: "num" }, r.p), h("td", { class: "num sp-opt" }, r.w), h("td", { class: "num sp-opt" }, r.d), h("td", { class: "num sp-opt" }, r.l),
        h("td", { class: "num sp-opt", dir: "ltr" }, `${r.gf}:${r.ga}`), h("td", { class: "num", dir: "ltr" }, r.gd > 0 ? "+" + r.gd : r.gd), h("td", { class: "num pts" }, r.pts)))))),
    promos.size ? h("ul", { class: "sp-legend" }, [...promos].map(([n, col]) => h("li", {}, h("span", { style: `background:${/^#[0-9a-f]{3,8}$/i.test(col) ? col : "transparent"}` }), ph(n)))) : null);
}

function scorersTable(list, tab) {
  if (!list.length) return h("div", { class: "state" }, L("لا بيانات بعد لهذه البطولة.", "No data yet for this competition."));
  return h("div", { class: "table-wrap" }, h("table", {},
    h("thead", {}, h("tr", {}, h("th", {}, "#"), h("th", {}, L("اللاعب", "Player")), h("th", { class: "sp-opt" }, L("الفريق", "Team")), h("th", {}, L("أهداف", "Goals")), h("th", {}, L("صناعة", "Assists")), h("th", { class: "sp-opt" }, L("مباريات", "Apps")))),
    h("tbody", {}, list.map((s) => h("tr", {},
      h("td", { class: "num" }, s.rank),
      h("td", {}, h("a", { class: "tcell", href: url({ player: s.player_slug }) }, logo(s.player_logo || s.team_logo, 20), s.player)),
      h("td", { class: "sp-opt" }, h("a", { href: url({ team: s.team_slug }) }, tName(s.team))),
      h("td", { class: "num" + (tab !== "assists" ? " pts" : "") }, s.goals), h("td", { class: "num" + (tab === "assists" ? " pts" : "") }, s.assists), h("td", { class: "num sp-opt" }, s.matches))))));
}

function bracketView(b) {
  const rounds = b.rounds || [];
  if (!rounds.length) return h("div", { class: "state" }, L("لا أدوار إقصائية منشورة بعد.", "No knockout rounds published yet."));
  return h("div", { class: "sp-bracket" }, rounds.map((r) => h("section", { class: "mgroup" }, h("h3", {}, ph(r.name)),
    (r.matchups || []).map((m) => matchRow365({ home: m.home, away: m.away, homeLogo: m.home_logo, awayLogo: m.away_logo, homeScore: m.home_score ?? null, awayScore: m.away_score ?? null, status: m.home_score != null ? "finished" : "upcoming", statusText: m.status || "", time: null, slug: null })))));
}

// ---------- 365Scores-style Match Center with Visual Stat Bars ----------
const INCIDENT = (t = "") => {
  const s = t.toLowerCase();
  if (s.includes("own goal")) return ["⚽", L("هدف عكسي", "Own goal")];
  if (s.includes("penalty") && s.includes("miss")) return ["❌", L("ركلة جزاء ضائعة", "Missed penalty")];
  if (s.includes("penalty")) return ["⚽", L("هدف من ركلة جزاء", "Penalty goal")];
  if (s.includes("goal")) return ["⚽", L("هدف", "Goal")];
  if (s.includes("second yellow") || s.includes("yellow red")) return ["🟨🟥", L("إنذار ثانٍ وطرد", "Second yellow")];
  if (s.includes("red")) return ["🟥", L("بطاقة حمراء", "Red card")];
  if (s.includes("yellow")) return ["🟨", L("بطاقة صفراء", "Yellow card")];
  if (s.includes("sub")) return ["🔁", L("تبديل", "Substitution")];
  if (s.includes("var")) return ["📺", "VAR"];
  return ["•", t];
};

function statBarRow(s) {
  const hVal = parseFloat(String(s.home ?? "0").replace("%", "")) || 0;
  const aVal = parseFloat(String(s.away ?? "0").replace("%", "")) || 0;
  const total = hVal + aVal || 1;
  const hPct = Math.round((hVal / total) * 100);
  const aPct = 100 - hPct;
  return h("div", { style: "margin-bottom:10px" },
    h("div", { style: "display:flex;justify-content:space-between;font-size:12.5px;margin-bottom:4px" },
      h("b", { class: "num" }, s.home ?? "–"),
      h("span", { style: "opacity:.8" }, s.name || s.type || s.label || ""),
      h("b", { class: "num" }, s.away ?? "–")),
    h("div", { style: "display:flex;height:6px;border-radius:999px;overflow:hidden;gap:2px;background:rgba(128,128,128,.12)" },
      h("div", { style: `width:${hPct}%;background:#2563eb;border-radius:999px` }),
      h("div", { style: `width:${aPct}%;background:#ef4444;border-radius:999px` })));
}

async function viewMatch(slug) {
  const fresh = h("div", {});
  const body = h("div", {}, matchSkeleton(1));
  root.replaceChildren(header(), fresh, body, attribution());
  let newsShown = false;

  async function load(force = false) {
    const res = await sports.match({ sport: SPORT, slug, live: true, force });
    fresh.replaceChildren(statusBar(res, true));
    if (!res.data) { put(body, errorState(res, () => load(true))); return poll(null, 0); }
    const m = res.data;
    document.title = `${tName(m.home)} ${pairText(m.homeScore, m.awayScore)} ${tName(m.away)} — ${L("لحظة", "Lahza")}`;
    const c = COMP_BY_NAME[(m.competition || "").toLowerCase()];
    const board = h("section", { class: "scoreboard" + (m.status === "live" ? " is-live" : "") },
      h("div", { class: "sb-comp" }, logo(m.competitionLogo, 18), c ? h("a", { href: url({ comp: c[0] }) }, compName(c[0])) : compName(m.competition),
        m.time ? h("span", { class: "num" }, " · ", longDate(m.time), " · ", time(m.time)) : null),
      h("div", { class: "sb-main" },
        h("div", { class: "sb-team" }, logo(m.homeLogo, 44), h("b", {}, tName(m.home))),
        h("div", { class: "sb-score" },
          m.status === "upcoming" ? h("div", { class: "num big" }, m.time ? time(m.time) : "—")
            : h("div", { class: "num big sb-pair" }, pair(m.homeScore, m.awayScore)),
          statusPill(m),
          m.htHome !== null && m.htAway !== null && m.status !== "upcoming" ? h("div", { class: "sb-ht num" }, L("الشوط الأول: ", "HT: "), h("span", { class: "sb-pair" }, pair(m.htHome, m.htAway))) : null),
        h("div", { class: "sb-team" }, logo(m.awayLogo, 44), h("b", {}, tName(m.away)))));

    const inc = [...m.incidents].sort((a, b) => (a.time ?? 0) - (b.time ?? 0));
    const timeline = inc.length ? h("section", { class: "incidents" }, h("div", { class: "section-head" }, h("h2", {}, L("مجريات المباراة", "Match events"))),
      h("ol", {}, inc.map((x) => { const [ic, label] = INCIDENT(x.type); return h("li", { class: "side-" + (x.side === "away" ? "away" : "home") },
        h("span", { class: "min num" }, x.time != null ? `${x.time}'` : ""), h("span", { class: "ic", "aria-hidden": "true" }, ic),
        h("span", {}, h("b", {}, label), x.player ? " — " + x.player : "", " ", h("span", { class: "sub" }, "(", tName(x.side === "away" ? m.away : m.home), ")"),
          x.is_goal && x.home_score != null ? h("span", { class: "num gscore sb-pair" }, pair(x.home_score, x.away_score, "-")) : null)); })))
      : h("p", { class: "note" }, m.status === "upcoming" ? L("لم تبدأ المباراة بعد.", "The match has not started yet.") : L("لا تفاصيل أحداث متاحة لهذه المباراة.", "No event details available."));

    const statRows = m.stats.filter((s) => s && (s.home !== undefined || s.away !== undefined));
    const stats = statRows.length
      ? h("section", { style: "border:1px solid rgba(128,128,128,.18);border-radius:12px;padding:14px;margin-top:16px" },
          h("h2", { style: "font-size:15px;margin:0 0 12px" }, L("إحصاءات المباراة", "Match Statistics")),
          statRows.map(statBarRow))
      : null;

    put(body, board, timeline, stats,
      m.url ? h("p", { class: "note" }, h("a", { href: m.url, target: "_blank", rel: "noopener" }, L("صفحة المباراة لدى مزوّد البيانات ↗", "Match page at provider ↗"))) : null);
    if (!newsShown) { newsShown = true; body.after(await relatedNews([...teamAliases(m.home), ...teamAliases(m.away)])); }
    const soon = m.status === "upcoming" && m.time && new Date(m.time) - Date.now() < 20 * 60e3;
    poll(load, m.status === "live" ? 30e3 : soon ? 60e3 : 0);
  }
  await load();
}

function form(matches, teamName) {
  const fin = matches.filter((m) => m.status === "finished" && m.homeScore !== null).sort((a, b) => b.time.localeCompare(a.time)).slice(0, 5);
  return fin.map((m) => { const home = m.home === teamName; const f = home ? m.homeScore - m.awayScore : m.awayScore - m.homeScore;
    const k = f > 0 ? "w" : f < 0 ? "l" : "d"; return h("span", { class: "form " + k, title: `${tName(m.home)} ${m.homeScore}-${m.awayScore} ${tName(m.away)}` }, { w: L("ف", "W"), d: L("ت", "D"), l: L("خ", "L") }[k]); });
}

function teamFavBtn(name) {
  const b = h("button", { class: "btn fav-team-btn", type: "button" });
  const draw = () => { b.setAttribute("aria-pressed", String(favs.has(name))); b.textContent = favs.has(name) ? L("★ في فرقي المفضلة", "★ In my teams") : L("☆ أضف إلى فرقي", "☆ Add to my teams"); };
  b.addEventListener("click", () => toggleFav(name)); favListeners.add(draw); draw();
  return b;
}

async function viewTeam(slug) {
  const fresh = h("div", {});
  const body = h("div", {}, matchSkeleton(2));
  root.replaceChildren(header(), fresh, body, attribution());
  const res = await sports.team({ sport: SPORT, slug });
  fresh.replaceChildren(statusBar(res, false));
  if (!res.data) return put(body, errorState(res, () => location.reload()));
  const { team, matches } = res.data;
  document.title = tName(team.name) + L(" — لحظة", " — Lahza");
  const live = matches.filter((m) => m.status === "live");
  const past = matches.filter((m) => m.status === "finished").sort((a, b) => b.time.localeCompare(a.time)).slice(0, 10);
  const next = matches.filter((m) => m.status === "upcoming").sort((a, b) => a.time.localeCompare(b.time)).slice(0, 6);
  const dated = (m) => h("div", {}, h("div", { class: "num", style: "font-size:11px;opacity:.65;padding:6px 12px 0" }, shortDate(m.time)), matchRow365(m));
  put(body,
    h("section", { class: "sp-profile" }, logo(team.logo, 48), h("div", {}, h("h2", {}, tName(team.name)), teamFavBtn(team.name), EN || !teamAr(team.name) ? null : h("div", { class: "sub", dir: "ltr" }, team.name),
      past.length ? h("div", { class: "forms", "aria-label": L("آخر 5 نتائج", "Last 5 results") }, L("آخر النتائج: ", "Form: "), form(matches, team.name)) : null)),
    live.length ? h("section", { class: "mgroup" }, h("h3", {}, L("مباشر الآن", "Live now")), live.map(matchRow365)) : null,
    h("section", { class: "mgroup" }, h("h3", {}, L("المباريات القادمة", "Upcoming fixtures")), next.length ? next.map(dated) : h("p", { class: "note" }, L("لا مباريات قادمة منشورة.", "No upcoming fixtures published."))),
    h("section", { class: "mgroup" }, h("h3", {}, L("آخر النتائج", "Recent results")), past.length ? past.map(dated) : h("p", { class: "note" }, L("لا نتائج سابقة.", "No previous results."))));
  if (live.length) poll(() => location.reload(), 60e3);
  body.after(await relatedNews(teamAliases(team.name), L("أخبار ", "News: ") + tName(team.name)));
}

async function viewPlayer(slug) {
  const fresh = h("div", {});
  const body = h("div", {}, matchSkeleton(1));
  root.replaceChildren(header(), fresh, body, attribution());
  const res = await sports.player({ sport: SPORT, slug });
  fresh.replaceChildren(statusBar(res, false));
  if (!res.data) return put(body, errorState(res, () => location.reload()));
  const { player, stats = {} } = res.data;
  document.title = player.name + L(" — لحظة", " — Lahza");
  const F = [["matches", L("مباريات", "Apps")], ["goals", L("أهداف", "Goals")], ["assists", L("صناعة", "Assists")], ["minutes", L("دقائق", "Minutes")],
    ["shots", L("تسديدات", "Shots")], ["shots_on_target", L("على المرمى", "On target")], ["key_passes", L("تمريرات مفتاحية", "Key passes")], ["dribbles", L("مراوغات", "Dribbles")],
    ["passes_accuracy", L("دقة التمرير %", "Pass accuracy %")], ["tackles", L("افتكاك", "Tackles")], ["yellow_cards", L("صفراء", "Yellow")], ["red_cards", L("حمراء", "Red")]];
  put(body,
    h("section", { class: "sp-profile" }, logo(player.logo, 48), h("div", {}, h("h2", { dir: "auto" }, player.name),
      stats.team ? h("div", { class: "sub" }, logo(stats.team_logo, 18), tName(stats.team)) : null)),
    stats.competition ? h("p", { class: "note" }, L("الإحصاءات المتاحة في: ", "Statistics available for: "), h("b", {}, compName(stats.competition))) : null,
    h("div", { class: "stats" }, F.filter(([k]) => stats[k] !== undefined && stats[k] !== null).map(([k, t]) => h("div", { class: "stat" }, h("div", { class: "v num" }, stats[k]), h("div", { class: "k" }, t)))));
  body.after(await relatedNews([player.name, player.name.split(" ").slice(-1)[0]].filter((s) => s && s.length >= 4), L("أخبار ", "News: ") + player.name));
}

async function viewSearch(q) {
  const fresh = h("div", {});
  const body = h("div", {}, matchSkeleton(1));
  root.replaceChildren(header(L("نتائج البحث", "Search results")), fresh, body, attribution());
  const res = await sports.search({ sport: SPORT, q });
  fresh.replaceChildren(statusBar(res, false));
  if (!res.data) return put(body, errorState(res, () => location.reload()));
  const grp = (title, items, link, name = tName) => items?.length ? h("section", { class: "mgroup" }, h("h3", {}, title), items.map((x) => h("a", { class: "mrow simple", href: link(x) }, logo(x.logo, 20), h("span", {}, name(x.name))))) : null;
  const known = COMPETITIONS.filter((c) => [c[1], c[2], c[3]].some((n) => n.toLowerCase().includes(q.toLowerCase())));
  const out = [
    known.length ? h("section", { class: "mgroup" }, h("h3", {}, L("بطولات نغطيها", "Competitions we cover")), known.map((c) => h("a", { class: "mrow simple", href: url({ comp: c[0] }) }, h("span", {}, EN ? c[3] : c[2])))) : null,
    grp(L("فرق", "Teams"), res.data.teams, (x) => url({ team: x.slug })),
    grp(L("بطولات", "Competitions"), res.data.competitions, (x) => url({ comp: x.slug }), compName),
    grp(L("لاعبون", "Players"), res.data.players, (x) => url({ player: x.slug })),
  ].filter(Boolean);
  put(body, ...(out.length ? out : [h("div", { class: "state" }, L("لا نتائج. جرّب الاسم بالإنجليزية، مثل Barcelona.", "No results. Try another spelling."))]));
}

// ---------- route ----------
const clean = (s) => (s || "").replace(/[^a-z0-9-]/gi, "").slice(0, 120);
try {
  if (P.get("match")) await viewMatch(clean(P.get("match")));
  else if (P.get("team")) await viewTeam(clean(P.get("team")));
  else if (P.get("player")) await viewPlayer(clean(P.get("player")));
  else if (P.get("comp")) await viewComp(clean(P.get("comp")));
  else if ((P.get("q") || "").trim().length >= 2) await viewSearch(P.get("q").trim().slice(0, 60));
  else await viewDay();
} catch (e) {
  console.error(e);
  root.replaceChildren(errorState({ error: "unavailable" }, () => location.reload()));
}
mount(root, adSlot("sports"));
chrome.refreshTicker().catch(() => {});

