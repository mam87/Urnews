// Live TV page: official YouTube live streams across news, sports, documentaries, business & family (click-to-play).
import { sb, h, configured, friendlyError, notConfiguredState, L, EN } from "./common.js";
import { renderChrome, fetchStatus, ICONS } from "./layout.js";

const chrome = renderChrome({ active: "live" });
const root = document.getElementById("app");
document.title = L("البث المباشر — لحظة", "Live TV — Lahza");

const CATEGORIES = [
  { id: "all",      ar: "الكل",             en: "All" },
  { id: "news",     ar: "أخبار",            en: "News" },
  { id: "sports",   ar: "رياضة",            en: "Sports" },
  { id: "docs",     ar: "وثائقيات وعلوم",   en: "Docs & Science" },
  { id: "business", ar: "اقتصاد وأعمال",    en: "Business" },
  { id: "kids",     ar: "أطفال وعائلة",     en: "Kids & Family" },
];

// English names & categories for channels stored in Supabase (keeps the DB query compatible).
const CHANNEL_META = {
  "المملكة":          { en: "Al-Mamlaka TV",       cat: "news" },
  "الجزيرة مباشر":    { en: "Al Jazeera Mubasher", cat: "news" },
  "سكاي نيوز عربية":  { en: "Sky News Arabia",     cat: "news" },
  "العربي":           { en: "Alaraby TV",          cat: "news" },
  "DW عربية":         { en: "DW Arabic",           cat: "news" },
  "رؤيا":             { en: "Roya TV",             cat: "news" },
  "الجزيرة":          { en: "Al Jazeera",          cat: "news" },
  "العربية":          { en: "Al Arabiya",          cat: "news" },
  "فرانس 24 عربي":    { en: "France 24 Arabic",    cat: "news" },
};

// Curated diverse official YouTube live channels (merged with Supabase without duplicates).
const CURATED_CHANNELS = [
  { id: "ext-bein",   name_ar: "بي إن سبورتس",         name_en: "beIN SPORTS",          category: "sports",   youtube_handle: "@beINSPORTS" },
  { id: "ext-ads",    name_ar: "أبوظبي الرياضية",      name_en: "Abu Dhabi Sports",     category: "sports",   youtube_handle: "@ADSportsTV" },
  { id: "ext-nasa",   name_ar: "ناسا مباشر",           name_en: "NASA Live",            category: "docs",     youtube_handle: "@NASA" },
  { id: "ext-natgeo", name_ar: "ناشيونال جيوغرافيك",   name_en: "National Geographic",  category: "docs",     youtube_handle: "@NatGeo" },
  { id: "ext-dwdar",  name_ar: "DW وثائقية",           name_en: "DW Documentary (AR)",  category: "docs",     youtube_handle: "@dwdocarabia" },
  { id: "ext-dwden",  name_ar: "DW Documentary",       name_en: "DW Documentary",       category: "docs",     youtube_handle: "@DWDocumentary" },
  { id: "ext-blm",    name_ar: "بلومبيرغ للأعمال",     name_en: "Bloomberg Television", category: "business", youtube_handle: "@markets" },
  { id: "ext-aje",    name_ar: "الجزيرة الإنجليزية",   name_en: "Al Jazeera English",   category: "news",     youtube_handle: "@aljazeeraenglish" },
  { id: "ext-dwn",    name_ar: "DW News",              name_en: "DW News",              category: "news",     youtube_handle: "@dwnews" },
  { id: "ext-space",  name_ar: "سبيستون",              name_en: "Spacetoon",            category: "kids",     youtube_handle: "@SpacetoonYouTube" },
];

const embedUrl = (id) =>
  `https://www.youtube.com/embed/live_stream?channel=${encodeURIComponent(id)}&autoplay=1&mute=1&rel=0&modestbranding=1&playsinline=1`;

const youtubeLive = (c) =>
  c.youtube_handle
    ? `https://www.youtube.com/${c.youtube_handle}/live`
    : c.youtube_channel_id
      ? `https://www.youtube.com/channel/${c.youtube_channel_id}/live`
      : null;

const channelName = (c) => {
  if (EN) return c.name_en || CHANNEL_META[c.name_ar]?.en || c.name_ar;
  return c.name_ar || c.name_en;
};

const channelCategory = (c) => c.category || CHANNEL_META[c.name_ar]?.cat || "news";

const categoryLabel = (catId) => {
  const found = CATEGORIES.find((x) => x.id === catId);
  return found ? (EN ? found.en : found.ar) : "";
};

function channelCard(c) {
  const name = channelName(c);
  const cat = channelCategory(c);
  const screen = h("div", { class: "screen" });
  const ext = youtubeLive(c) || c.official_live_url;

  const idle = () =>
    c.youtube_channel_id
      ? h("button", { class: "play", type: "button", "aria-label": L(`تشغيل بث ${name}`, `Play ${name} live`), onclick: play },
          h("span", { class: "circle" }, ICONS.play()),
          h("span", {}, L("اضغط للمشاهدة", "Click to watch")))
      : h("a", { class: "play", href: ext, target: "_blank", rel: "noopener noreferrer" },
          h("span", { class: "circle" }, ICONS.play()),
          h("span", {}, L("شاهد البث على يوتيوب ↗", "Watch on YouTube ↗")));

  function play() {
    // Only one stream plays at a time to save data on mobile: reset every other card with its own idle view.
    document.querySelectorAll(".live-card").forEach((other) => { if (other._stop && other._playing) other._stop(); });
    card._playing = true;
    screen.replaceChildren(
      h("iframe", {
        src: embedUrl(c.youtube_channel_id),
        title: L(`بث ${name} المباشر`, `${name} Live Stream`),
        allow: "autoplay; encrypted-media; picture-in-picture; fullscreen",
        allowfullscreen: true,
        referrerpolicy: "strict-origin-when-cross-origin",
      })
    );
  }

  screen.append(idle());
  const card = h("article", { class: "live-card", dataset: { category: cat } },
    screen,
    h("div", { class: "meta" },
      h("b", {}, name),
      h("span", { class: "live-badge" }, L("مباشر", "LIVE")),
      h("span", { class: "chip", style: "font-size:11px;opacity:.85" }, categoryLabel(cat)),
      h("div", { class: "tools" },
        ext ? h("a", { class: "btn", href: ext, target: "_blank", rel: "noopener noreferrer" }, L("يوتيوب", "YouTube"), ICONS.ext()) : null)));
  card._stop = () => { card._playing = false; screen.replaceChildren(idle()); };
  return card;
}

function skeletonCards(count = 6) {
  return Array.from({ length: count }, () =>
    h("article", { class: "live-card", "aria-hidden": "true" },
      h("div", { class: "screen", style: "background:var(--surface-2,rgba(128,128,128,.12));animation:pulse 1.5s infinite" }),
      h("div", { class: "meta" },
        h("span", { style: "display:inline-block;width:45%;height:14px;border-radius:4px;background:var(--surface-2,rgba(128,128,128,.18))" })))
  );
}

async function boot() {
  let activeCat = "all";
  let allChannels = [];

  const filterBar = h("div", {
    class: "live-filters",
    role: "tablist",
    "aria-label": L("تصنيفات القنوات", "Channel categories"),
    style: "display:flex;flex-wrap:wrap;gap:8px;margin:0 0 16px;",
  });

  const grid = h("div", { class: "live-grid" }, ...skeletonCards(6));

  const renderGrid = () => {
    const filtered = activeCat === "all"
      ? allChannels
      : allChannels.filter((c) => channelCategory(c) === activeCat);
    grid.replaceChildren(
      ...(filtered.length
        ? filtered.map(channelCard)
        : [h("div", { class: "state" }, L("لا توجد قنوات في هذا التصنيف حالياً.", "No channels available in this category."))])
    );
  };

  const renderFilters = () => {
    filterBar.replaceChildren(
      ...CATEGORIES.map((cat) => {
        const isActive = activeCat === cat.id;
        return h("button", {
          type: "button",
          role: "tab",
          "aria-selected": isActive ? "true" : "false",
          class: isActive ? "btn primary" : "btn",
          style: isActive ? "font-weight:700" : "opacity:.85",
          onclick: () => {
            activeCat = cat.id;
            renderFilters();
            renderGrid();
          },
        }, EN ? cat.en : cat.ar);
      })
    );
  };

  renderFilters();

  root.replaceChildren(
    h("div", { class: "section-head" },
      h("h2", {}, L("البث المباشر", "Live TV")),
      h("span", { class: "meta" }, L("قنوات إخبارية ورياضية ووثائقية ومنوعة عبر يوتيوب", "News, sports, documentaries & variety streams on YouTube"))),
    filterBar,
    grid,
    h("p", { class: "note", style: "margin-top:16px" },
      L(
        "يُعرض البث من القنوات الرسمية على يوتيوب كما تتيحه القناة. إذا كانت القناة لا تبث الآن أو تمنع التضمين، سيظهر ذلك داخل المشغّل؛ استخدم زر «يوتيوب» للمشاهدة هناك.",
        "Streams are loaded from each channel's official YouTube broadcast. If a channel is offline or restricts embedding, use the YouTube button to watch directly on YouTube."
      ))
  );

  if (!configured) {
    allChannels = [...CURATED_CHANNELS];
    renderGrid();
    return;
  }

  try {
    const { data, error } = await sb
      .from("news_live_channels")
      .select("id,name_ar,youtube_channel_id,youtube_handle,official_live_url")
      .eq("enabled", true)
      .order("sort_order");
    if (error) throw error;

    const dbChannels = (data || []).map((c) => ({ ...c, category: channelCategory(c) }));
    const seen = new Set(dbChannels.map((c) => (c.youtube_handle || c.youtube_channel_id || c.name_ar || "").toLowerCase()));
    const extras = CURATED_CHANNELS.filter((c) => !seen.has((c.youtube_handle || c.name_ar).toLowerCase()));
    allChannels = [...dbChannels, ...extras];

    renderGrid();
    const st = await fetchStatus().catch(() => null);
    chrome.setLiveState("polling", st?.last_run_at);
    chrome.refreshTicker();
  } catch (e) {
    // Fallback to curated channels if DB fails, while still notifying cleanly
    allChannels = [...CURATED_CHANNELS];
    renderGrid();
    console.warn("Live TV DB fallback:", friendlyError(e));
  }
}

boot();
