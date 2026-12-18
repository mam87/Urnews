// Edge Function: news-illustrations
// Fills public.news_illustrations with free photos (Unsplash / Pexels when a key is set, plus Openverse, which needs
// no key and returns openly licensed images with their licence) for a fixed list of topics
// (migrations 32–35). Called hourly by pg_cron only when a topic is due; each call refreshes the 15 stalest topics.
// Photos are stored as hotlink URLs with photographer credit (and licence for Openverse), as the providers' terms
// require, and are shown on the site only as labelled illustrative pictures. All free; no key needed for Openverse.
import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
// Keys: Edge Function secrets, or Supabase Vault (unsplash_access_key / pexels_api_key) via news_illustration_keys().
let PEXELS = (Deno.env.get("PEXELS_API_KEY") || "").trim();
let UNSPLASH = (Deno.env.get("UNSPLASH_ACCESS_KEY") || "").trim();
const TOPICS_PER_RUN = 15;
const PER_TOPIC = 12;
const UTM = "utm_source=lahza_news&utm_medium=referral";

type Row = { topic: string; provider: "pexels" | "unsplash" | "openverse"; photo_id: string; url: string; url_small: string; width: number | null;
  height: number | null; alt: string | null; avg_color: string | null; credit_name: string; credit_url: string; page_url: string;
  license?: string | null; license_url?: string | null };

const https = (u: unknown) => (typeof u === "string" && u.startsWith("https://") ? u : null);

async function pexels(topic: string, q: string): Promise<Row[]> {
  const u = new URL("https://api.pexels.com/v1/search");
  u.searchParams.set("query", q); u.searchParams.set("orientation", "landscape"); u.searchParams.set("per_page", String(PER_TOPIC));
  const r = await fetch(u, { headers: { authorization: PEXELS } });
  if (!r.ok) throw new Error(`pexels HTTP ${r.status}`);
  const j = await r.json();
  return (j.photos || []).map((p: Record<string, any>): Row | null => {
    const big = https(p.src?.landscape) || https(p.src?.large), small = https(p.src?.medium);
    const credit = https(p.photographer_url), page = https(p.url);
    if (!big || !small || !credit || !page || !p.photographer) return null;
    return { topic, provider: "pexels", photo_id: String(p.id), url: big, url_small: small, width: p.width ?? null, height: p.height ?? null,
      alt: (p.alt || "").slice(0, 200) || null, avg_color: p.avg_color || null, credit_name: String(p.photographer).slice(0, 80), credit_url: credit, page_url: page };
  }).filter(Boolean) as Row[];
}

async function unsplash(topic: string, q: string): Promise<Row[]> {
  const u = new URL("https://api.unsplash.com/search/photos");
  u.searchParams.set("query", q); u.searchParams.set("orientation", "landscape"); u.searchParams.set("per_page", String(PER_TOPIC));
  u.searchParams.set("content_filter", "high");
  const r = await fetch(u, { headers: { authorization: `Client-ID ${UNSPLASH}`, "accept-version": "v1" } });
  if (!r.ok) throw new Error(`unsplash HTTP ${r.status}`);
  const j = await r.json();
  return (j.results || []).map((p: Record<string, any>): Row | null => {
    const raw = https(p.urls?.raw);
    const credit = https(p.user?.links?.html), page = https(p.links?.html);
    if (!raw || !credit || !page || !p.user?.name) return null;
    const sized = (w: number) => `${raw}${raw.includes("?") ? "&" : "?"}w=${w}&q=70&auto=format&fit=crop&ar=16:9`;
    return { topic, provider: "unsplash", photo_id: String(p.id), url: sized(1200), url_small: sized(480), width: p.width ?? null, height: p.height ?? null,
      alt: (p.alt_description || p.description || "").slice(0, 200) || null, avg_color: p.color || null, credit_name: String(p.user.name).slice(0, 80),
      credit_url: `${credit}?${UTM}`, page_url: `${page}?${UTM}` };
  }).filter(Boolean) as Row[];
}

// Openverse: keyless (anonymous page_size max 20); commercial-use licences only (CC0, PDM, BY, BY-SA), no mature content.
async function openverse(topic: string, q: string): Promise<Row[]> {
  const u = new URL("https://api.openverse.org/v1/images/");
  u.searchParams.set("q", q); u.searchParams.set("license_type", "commercial"); u.searchParams.set("aspect_ratio", "wide");
  u.searchParams.set("mature", "false"); u.searchParams.set("page_size", String(PER_TOPIC));
  const r = await fetch(u, { headers: { "user-agent": "LahzaNews/1.0 (https://mam87.github.io/Urnews/)" } });
  if (!r.ok) throw new Error(`openverse HTTP ${r.status}`);
  const j = await r.json();
  return (j.results || []).map((p: Record<string, any>): Row | null => {
    const orig = https(p.url), thumb = https(p.thumbnail), page = https(p.foreign_landing_url);
    if (!orig || !thumb || !page || !p.creator) return null;
    const lic = String(p.license || "").toLowerCase();
    const licName = lic === "cc0" ? "CC0" : lic === "pdm" ? "Public domain" : `CC ${lic.toUpperCase()}${p.license_version ? " " + p.license_version : ""}`;
    // very large originals would be slow on phones: use the original only when it is a reasonable size
    const big = p.width && p.width <= 2400 ? orig : thumb;
    return { topic, provider: "openverse", photo_id: String(p.id), url: big, url_small: thumb, width: p.width ?? null, height: p.height ?? null,
      alt: (p.title || "").slice(0, 200) || null, avg_color: null, credit_name: String(p.creator).slice(0, 80),
      credit_url: https(p.creator_url) || page, page_url: page, license: licName, license_url: https(p.license_url) };
  }).filter(Boolean) as Row[];
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("method not allowed", { status: 405 });
  const sb = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: ok, error } = await sb.rpc("news_check_ingest_token", { p_token: req.headers.get("x-ingest-token") ?? "" });
  if (error || ok !== true) return new Response(JSON.stringify({ error: "unauthorized" }), { status: 401 });
  const json = (o: unknown) => new Response(JSON.stringify(o), { headers: { "content-type": "application/json" } });
  if (!PEXELS || !UNSPLASH) {
    const { data: keys } = await sb.rpc("news_illustration_keys");
    PEXELS = PEXELS || String(keys?.pexels || "").trim();
    UNSPLASH = UNSPLASH || String(keys?.unsplash || "").trim();
  }

  const { data: topics, error: e1 } = await sb.from("news_illustration_topics").select("topic,query")
    .or(`refreshed_at.is.null,refreshed_at.lt.${new Date(Date.now() - 7 * 86400e3).toISOString()}${PEXELS || UNSPLASH ? ",has_stock.is.false" : ""}`)
    .order("refreshed_at", { ascending: true, nullsFirst: true }).limit(TOPICS_PER_RUN);
  if (e1) return json({ error: e1.message });

  let refreshed = 0, photos = 0;
  const errors: string[] = [];
  let openverseOn = true;   // Openverse rate-limits often; that must not stop the stock providers
  for (const t of topics || []) {
    const rows: Row[] = [];
    const errs: string[] = [];
    if (PEXELS) await pexels(t.topic, t.query).then((r) => rows.push(...r), (e) => errs.push(String(e.message || e)));
    if (UNSPLASH) await unsplash(t.topic, t.query).then((r) => rows.push(...r), (e) => errs.push(String(e.message || e)));
    if (openverseOn) await openverse(t.topic, t.query).then((r) => rows.push(...r), (e) => {
      const m = String(e.message || e); errs.push(m);
      if (m.includes("429") || m.includes("403")) openverseOn = false;   // skip it for the rest of this run
    });
    if (rows.length) {
      // replace the topic's set so photos removed by a provider disappear too
      await sb.from("news_illustrations").delete().eq("topic", t.topic);
      const { error: e2 } = await sb.from("news_illustrations").upsert(rows.map((r) => ({ ...r, fetched_at: new Date().toISOString() })));
      if (e2) errs.push(e2.message); else { photos += rows.length; refreshed++; }
    }
    const hasStock = rows.some((r) => r.provider !== "openverse");
    await sb.from("news_illustration_topics").update({ refreshed_at: rows.length ? new Date().toISOString() : null, has_stock: hasStock,
      last_error: errs.join("; ").slice(0, 300) || null }).eq("topic", t.topic);
    if (errs.length) errors.push(`${t.topic}: ${errs.join("; ")}`);
    // a stock provider rate-limited us: stop and try again next hour (an Openverse limit alone does not)
    if (errs.some((x) => !x.startsWith("openverse") && (x.includes("429") || x.includes("403")))) break;
  }
  return json({ refreshed, photos, errors: errors.slice(0, 5) });
});
