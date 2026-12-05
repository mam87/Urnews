// Article card rendering (shared by home, search and breaking pages).
import { h, CAT_NAME, time, ago, isToday, shortDate, verificationChip, srcName, summaryOf } from "./common.js";
import { EN, L, titleOf, titleDir, flag, countryName, isCountry } from "./i18n.js";
import { illusAttrs } from "./illus.js";

const placeChip = (a) => (isCountry(a.countries?.[0]) ? h("a", { class: "chip place-chip", href: `index.html?country=${a.countries[0]}` }, flag(a.countries[0]), " ", countryName(a.countries[0])) : null);

/** Small round badge with the outlet's initial, in a colour fixed per outlet (Nabd-style source line). */
export function srcBadge(name) {
  const n = (name || "").replace(/^(ال)/, "").trim();
  let x = 0; for (const ch of name || "") x = (x * 31 + ch.codePointAt(0)) >>> 0;
  return h("span", { class: "src-badge", style: `--hue:${x % 360}`, "aria-hidden": "true" }, n.charAt(0) || "•");
}

export function articleLink(a) { return `article.html?id=${a.id}`; }

/** Picture that fades in once decoded; on error it is replaced by the category art (never a stand-in photo). */
export function pic(src, { cls = "", eager = false, onFail } = {}) {
  const img = h("img", { class: cls || null, loading: eager ? "eager" : "lazy", decoding: "async", referrerpolicy: "no-referrer", src, alt: "",
    fetchpriority: eager ? "high" : null,
    onload: (e) => e.target.classList.add("ok"),
    onerror: (e) => { const el = e.target; onFail ? onFail(el) : el.remove(); } });
  if (img.complete && img.naturalWidth) img.classList.add("ok");
  return img;
}
/** Typographic panel in the section colour for stories without a licensed picture. */
export function catArt(cat, { big = false } = {}) {
  return h("span", { class: "cat-art" + (big ? " big" : ""), dataset: { cat: cat || "" }, "aria-hidden": "true" },
    h("span", { class: "cat-art-label" }, CAT_NAME[cat] || L("لحظة", "Lahza")));
}
const hasPic = (a, sources) => !!(a.image_url && sources.get(a.source_id)?.allow_images);

export function card(a, src, { clusterSize = 1, isNew = false } = {}) {
  const allowImg = a.image_url && src?.allow_images;
  const li = h("li", {
    class: ["card", allowImg ? "has-img" : "", a.is_breaking && new Date(a.breaking_until) > new Date() ? "breaking" : "", a.pinned ? "pinned" : "", isNew ? "is-new" : ""].filter(Boolean).join(" "),
    dataset: { id: a.id, cluster: a.cluster_id ?? "", cat: a.category || "", ...(allowImg ? {} : illusAttrs(a)) },
  },
    h("div", { class: "time num" }, h("b", {}, time(a.published_at)), isToday(a.published_at) ? ago(a.published_at) : shortDate(a.published_at)),
    h("div", {},
      h("div", { class: "meta-row", style: "margin:0" },
        h("span", { class: "chip cat", dataset: { cat: a.category } }, CAT_NAME[a.category] || ""),
        a.is_breaking && new Date(a.breaking_until) > new Date() ? h("span", { class: "chip breaking" }, L("عاجل", "Breaking")) : null,
        placeChip(a),
        verificationChip(a.verification),
        !EN && a.translated ? h("span", { class: "chip lang", title: "العنوان مترجم آلياً من " + (a.title_original || "") }, "مترجم") : null,
        !EN && a.language !== "ar" && !a.translated ? h("span", { class: "chip lang" }, a.language === "fr" ? "بالفرنسية" : "بالإنجليزية") : null),
      h("h3", { dir: titleDir(a) }, h("a", { href: articleLink(a) }, titleOf(a))),
      // English edition: the excerpt is shown only when it is in English (the original, not our Arabic translation).
      summaryOf(a) ? h("p", { dir: titleDir(a) }, summaryOf(a)) : null,
      h("div", { class: "meta-row src-row" },
        srcBadge(srcName(src)),
        h("span", { class: "src" }, srcName(src) || L("مصدر", "Source")),
        h("span", { class: "ago num" }, ago(a.published_at)),
        clusterSize > 1 ? h("span", { class: "more-src" }, EN ? `+ ${clusterSize - 1} more source${clusterSize > 2 ? "s" : ""}` : `+ ${clusterSize - 1} ${clusterSize - 1 === 1 ? "مصدر آخر" : clusterSize - 1 === 2 ? "مصدران آخران" : "مصادر أخرى"}`) : null)),
    allowImg ? (() => { const im = pic(a.image_url, { cls: "img", onFail: (el) => { li.classList.remove("has-img"); el.remove(); } });
      im.title = L("الصورة: ", "Image: ") + (srcName(src) || L("المصدر", "source")); return im; })() : null);
  return li;
}

export function leadBlock(items, sources, clusterSizes) {
  if (!items.length) return null;
  const [main, ...rest] = items;
  const meta = (a) => h("div", { class: "meta-row" },
    h("span", { class: "chip cat", dataset: { cat: a.category } }, CAT_NAME[a.category] || ""), placeChip(a), verificationChip(a.verification),
    h("span", { class: "src" }, srcName(sources.get(a.source_id))), h("span", { class: "num" }, ago(a.published_at)),
    (clusterSizes.get(a.cluster_id) || 1) > 1 ? h("span", { class: "more-src" }, EN ? `${clusterSizes.get(a.cluster_id)} sources cover this` : clusterSizes.get(a.cluster_id) === 2 ? "مصدران يغطيان الخبر" : `${clusterSizes.get(a.cluster_id)} مصادر تغطي الخبر`) : null);
  const mainImg = hasPic(main, sources);
  const media = h("a", { href: articleLink(main), class: "lead-media", tabindex: "-1", "aria-hidden": "true", dataset: mainImg ? {} : illusAttrs(main) },
    mainImg ? pic(main.image_url, { eager: true, onFail: (el) => el.replaceWith(catArt(main.category, { big: true })) }) : catArt(main.category, { big: true }));
  return h("section", { class: "lead", "aria-label": L("الأبرز الآن", "Top stories now") },
    h("article", { class: "lead-main " + (mainImg ? "has-img" : "noimg"), dataset: { cat: main.category || "" } },
      media,
      h("div", { class: "lead-over" },
        h("div", { class: "lead-kicker" },
          a_breaking(main) ? h("span", { class: "chip breaking" }, L("عاجل", "Breaking")) : null,
          h("span", { class: "kicker-cat" }, CAT_NAME[main.category] || "")),
        h("h3", { dir: titleDir(main) }, h("a", { href: articleLink(main) }, titleOf(main)))),
      h("div", { class: "lead-body" },
        summaryOf(main) ? h("p", { dir: titleDir(main) }, summaryOf(main)) : null,
        meta(main),
        h("p", { class: "lead-credit", hidden: true }))),
    h("div", { class: "lead-side" }, rest.map((a) => h("article", { dataset: { cat: a.category || "" } },
      h("a", { href: articleLink(a), class: "side-media", tabindex: "-1", "aria-hidden": "true", dataset: hasPic(a, sources) ? {} : illusAttrs(a) },
        hasPic(a, sources) ? pic(a.image_url, { cls: "thumb", onFail: (el) => el.replaceWith(catArt(a.category)) }) : catArt(a.category)),
      h("div", {}, h("h3", { dir: titleDir(a) }, h("a", { href: articleLink(a) }, titleOf(a))), meta(a))))));
}

/** "Most covered now": stories reported by the most independent outlets (real cluster counts only). */
export function trendingBlock(items, sources, clusterSizes) {
  if (items.length < 3) return null;
  const n = (a) => clusterSizes.get(a.cluster_id) || 1;
  return h("section", { class: "trending", "aria-label": L("الأكثر تغطية الآن", "Most covered now") },
    h("div", { class: "trending-head" }, h("h2", {}, h("span", { class: "pulse", "aria-hidden": "true" }), L("الأكثر تغطية الآن", "Most covered now")),
      h("span", { class: "meta" }, L("حسب عدد المصادر المستقلة", "by number of independent outlets"))),
    h("ol", { class: "trending-list", dataset: { hscroll: "" } }, items.map((a, i) => h("li", { dataset: { cat: a.category || "" } },
      h("span", { class: "rank num", "aria-hidden": "true" }, String(i + 1)),
      h("div", {},
        h("span", { class: "kicker-cat" }, CAT_NAME[a.category] || ""),
        h("h3", { dir: titleDir(a) }, h("a", { href: articleLink(a) }, titleOf(a))),
        h("span", { class: "cover num" }, EN ? `${n(a)} outlets · ${ago(a.published_at)}` : `${n(a)} ${n(a) <= 10 ? "مصادر" : "مصدراً"} · ${ago(a.published_at)}`))))));
}

/** Home-page block: top story with image + a few headlines for one category. */
export function sectionBlock(slug, items, sources) {
  if (!items.length) return null;
  const [top, ...rest] = items;
  const img = hasPic(top, sources);
  return h("section", { class: "sec", dataset: { cat: slug }, "aria-label": CAT_NAME[slug] },
    h("div", { class: "sec-head" }, h("h2", {}, CAT_NAME[slug]), h("a", { href: `index.html?cat=${slug}` }, L("المزيد ←", "More →"))),
    // Only a real, licensed picture earns the space; otherwise the card stays text-led.
    img ? h("a", { class: "sec-media", href: articleLink(top), tabindex: "-1", "aria-hidden": "true" },
      pic(top.image_url, { onFail: (el) => el.parentElement?.remove() }))
      // no licensed picture: a hidden slot that shows only if an illustrative photo is available
      : h("a", { class: "sec-media illus-slot", href: articleLink(top), tabindex: "-1", "aria-hidden": "true", dataset: illusAttrs({ ...top, category: top.category || slug }) }),
    h("div", { class: "sec-top" },
      h("h3", { dir: titleDir(top) }, h("a", { href: articleLink(top) }, titleOf(top))),
      summaryOf(top) ? h("p", { dir: titleDir(top) }, summaryOf(top)) : null,
      h("div", { class: "meta-row" }, h("span", { class: "src" }, srcName(sources.get(top.source_id))), h("span", { class: "num" }, ago(top.published_at)))),
    h("ul", {}, rest.slice(0, 3).map((a) => h("li", {}, h("span", { class: "t num" }, time(a.published_at)), h("a", { href: articleLink(a), dir: titleDir(a) }, titleOf(a))))));
}
const a_breaking = (a) => a.is_breaking && new Date(a.breaking_until) > new Date();

/** Rank for "most important": importance + independent coverage + recency decay. */
export function rankScore(a, clusterSize = 1, now = Date.now()) {
  const hours = (now - new Date(a.published_at).getTime()) / 3600000;
  return (a.pinned ? 120 : 0) + (a_breaking(a) ? 30 : 0) + a.importance + 12 * Math.log2(clusterSize) - 5 * hours;
}
