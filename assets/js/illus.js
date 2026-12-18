// Illustrative pictures for stories that have no licensed publisher picture (migrations 32–33, Edge Function
// news-illustrations). Free photos from Unsplash / Pexels, or openly licensed Openverse images when a topic has none, chosen by topic (the story's country or section),
// always labelled «صورة توضيحية» with the photographer's credit — never presented as a photo of the event.
// Elements opt in with data-illus-topic + data-illus-seed; this module fills them after the page renders.
import { sb, configured } from "./common.js";
import { L } from "./i18n.js";

const CC_TOPICS = new Set(["US", "GB", "FR", "DE", "RU", "UA", "CN", "JP", "KR", "IN", "PK", "IR", "TR", "SA", "AE", "QA", "KW", "EG", "IQ", "SY", "LB", "JO", "PS",
  "IL", "YE", "MA", "DZ", "TN", "LY", "SD", "BR", "MX", "CA", "AU", "ES", "IT", "VE", "ID", "NG", "ZA", "KP", "AF", "PH"]);
const PLACE_LED = new Set(["world", "politics", "arab", "palestine", "jordan", "security"]);

// What happened matters more than where: a quake in Russia gets a quake picture, not Moscow's skyline.
// Calm, non-graphic subjects only (no victims, no weapons). Order matters: snow before storm.
const A = "[اأإآ]";
const EVENT_TOPICS = [
  ["ev:earthquake", new RegExp(`(?:زلزال|هز[ةه] ${A}رضي[ةه]).*(?:بقو[ةه]|درج|يضرب|ضرب|تضرب|يهز|قتل|ضحايا|ناج|جرح|منكوب|${A}يواء)|(?:بعد|جراء) (?:ال)?زلزال|هز[ةه] ${A}رضي[ةه]|\\bearthquake|\\bquake`, "i")],
  ["ev:volcano", /بركان|ثوران|\bvolcan|\beruption/i],
  ["ev:flood", /فيضان|سيول|\bfloods?\b|\bflooding/i],
  ["ev:wildfire", new RegExp(`حر${A}ئق (?:ال)?غابات|حريق (?:ال)?غابات|\\bwildfires?|\\bbushfires?|\\bforest fires?`, "i")],
  ["ev:snow", /ثلوج|ثلجي[ةه]|\bsnow|\bblizzard/i],
  ["ev:storm", new RegExp(`عاصف[ةه]|${A}عصار|${A}عاصير|\\bstorms?\\b|\\bhurricane|\\btyphoon|\\bcyclone|\\btornado`, "i")],
  ["ev:mine", /منجم|مناجم|\bmine (?:blast|collapse|explosion|accident)|\bcoal mine/i],
  ["ev:plane", /تحطم طائر[ةه]|سقوط طائر[ةه]|\bplane crash|\bairliner|\bjet crash/i],
];
const eventTopic = (title) => { for (const [t, re] of EVENT_TOPICS) if (re.test(title || "")) return t; return null; };

/** Topic for a story: its country for place-led sections (when we have pictures of that country), else its section. */
export function topicFor(a) {
  const cc = (a.countries || [])[0];
  if (PLACE_LED.has(a.category) && CC_TOPICS.has(cc)) return "cc:" + cc;
  return "cat:" + (a.category || "world");
}
/** Data attributes that ask for an illustration: the event's picture when the headline names a natural
 *  disaster or accident, falling back to the place/section picture while that topic has no photos yet. */
export const illusAttrs = (a) => {
  const base = topicFor(a), ev = eventTopic(a.title);
  return ev ? { illusTopic: ev, illusAlt: base, illusSeed: String(a.id || 0) } : { illusTopic: base, illusSeed: String(a.id || 0) };
};

const cache = new Map();        // topic -> photos[]
const used = new Set();         // photo ids already on this page (no duplicates)
let pending = null;

async function photosFor(topics) {
  const missing = topics.filter((t) => !cache.has(t));
  if (missing.length) {
    const { data, error } = await sb.from("news_illustrations")
      .select("topic,provider,photo_id,url,url_small,avg_color,credit_name,credit_url,page_url,license,license_url").in("topic", missing).limit(1000);
    if (error) throw error;
    for (const t of missing) cache.set(t, []);
    for (const p of data || []) cache.get(p.topic)?.push(p);
    // stock photos first; openly licensed Openverse images only for topics that have no stock photo
    for (const t of missing) { const all = cache.get(t); const stock = all.filter((p) => p.provider !== "openverse"); cache.set(t, stock.length ? stock : all); }
  }
}
function pick(topic, seed) {
  const list = cache.get(topic) || [];
  if (!list.length) return null;
  const start = (Number(seed) * 7919) % list.length;
  for (let k = 0; k < list.length; k++) { const p = list[(start + k) % list.length]; const id = p.provider + p.photo_id; if (!used.has(id)) { used.add(id); return p; } }
  return list[start];
}
const provName = (p) => (p.provider === "pexels" ? "Pexels" : p.provider === "unsplash" ? "Unsplash" : p.license || "Openverse");
export const creditText = (p) => L(`صورة توضيحية: ${p.credit_name} / ${provName(p)}`, `Illustrative photo: ${p.credit_name} / ${provName(p)}`);

function render(el, p) {
  const big = el.classList.contains("lead-media");
  const img = document.createElement("img");
  img.loading = big ? "eager" : "lazy"; img.decoding = "async"; img.referrerPolicy = "no-referrer"; img.alt = "";
  img.className = el.matches("li.card") ? "img" : "";
  img.src = big ? p.url : p.url_small;
  if (!big) { img.srcset = `${p.url_small} 480w, ${p.url} 1200w`; img.sizes = el.matches("li.card") ? "150px" : "(max-width: 760px) 100vw, 420px"; }
  img.title = creditText(p);
  img.addEventListener("load", () => img.classList.add("ok"));
  img.addEventListener("error", () => { wrap.remove(); el.classList.remove("has-img", "illus-on"); });
  const tag = document.createElement("span");
  tag.className = "illus-tag"; tag.textContent = L("صورة توضيحية", "Illustrative");
  tag.title = creditText(p);
  let wrap;
  if (el.matches("li.card")) {
    wrap = document.createElement("span"); wrap.className = "card-illus"; wrap.append(img, tag);
    el.append(wrap); el.classList.add("has-img");
  } else {
    wrap = document.createDocumentFragment(); wrap.append(img, tag);
    el.querySelector(".cat-art-label")?.remove();
    el.append(wrap); wrap = img; el.classList.add("illus-on");
  }
  // the hero also carries a visible, linked credit outside the picture link
  if (big) {
    const credit = el.closest(".lead-main")?.querySelector(".lead-credit");
    if (credit) {
      const a1 = Object.assign(document.createElement("a"), { href: p.credit_url, target: "_blank", rel: "noopener noreferrer", textContent: p.credit_name });
      const a2 = Object.assign(document.createElement("a"), { href: p.provider === "openverse" && p.license_url ? p.license_url : p.page_url, target: "_blank", rel: "noopener noreferrer", textContent: provName(p) });
      credit.replaceChildren(L("صورة توضيحية: ", "Illustrative photo: "), a1, " / ", a2);
      credit.hidden = false;
    }
  }
}

async function fill() {
  pending = null;
  if (!configured || document.documentElement.dataset.noimg === "1") return;
  const els = [...document.querySelectorAll("[data-illus-topic]:not([data-illus-done])")];
  if (!els.length) return;
  els.forEach((e) => (e.dataset.illusDone = "1"));
  try { await photosFor([...new Set(els.flatMap((e) => [e.dataset.illusTopic, e.dataset.illusAlt].filter(Boolean)))]); } catch { return; }
  for (const el of els) {
    if (!el.isConnected) continue;
    if (!el.matches("li.card") && el.querySelector("img")) continue;   // a licensed picture is already there
    if (el.matches("li.card") && el.classList.contains("has-img")) continue;
    const topic = (cache.get(el.dataset.illusTopic) || []).length || !el.dataset.illusAlt ? el.dataset.illusTopic : el.dataset.illusAlt;
    const p = pick(topic, el.dataset.illusSeed);
    if (p) render(el, p);
  }
}

/** Watch the page and fill new illustration slots (debounced to one query per render burst). */
export function initIllustrations() {
  if (initIllustrations.on) return; initIllustrations.on = true;
  const kick = () => { if (!pending) pending = setTimeout(fill, 120); };
  new MutationObserver(kick).observe(document.body, { childList: true, subtree: true });
  kick();
}
