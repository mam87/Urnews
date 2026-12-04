// Desktop navigation for horizontal strips (section nav, sports tabs/competitions, trends countries,
// hourly weather, intel tabs…). On phones these strips are swiped; with a mouse they had no visible
// way to move. This adds, only where the strip actually overflows:
//   • previous / next arrow buttons (RTL-aware: "next" always moves toward the end of the reading direction)
//   • drag-to-scroll with the mouse (a drag never fires the link underneath)
//   • edge fades showing there is more content, and the current item scrolled into view
// Touch and trackpad scrolling stay native; the page's vertical wheel scrolling is never hijacked.

const SELECTOR = [
  ".catnav .wrap", ".sp-tabs", ".sp-chips", ".in-tabs", ".in-tools .seg", ".ts-track", ".tr-geos",
  ".wx-hours", ".map-themes", ".admin-nav", "[data-hscroll]",
].join(",");

const done = new WeakSet();
const fine = () => matchMedia("(hover: hover) and (pointer: fine)").matches;

function arrow(dirClass, label) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "hs-btn " + dirClass;
  b.tabIndex = -1;                       // the links themselves stay keyboard-reachable; focus scrolls them into view
  b.setAttribute("aria-hidden", "true");
  b.title = label;
  b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m9 6 6 6-6 6"/></svg>';
  return b;
}

function enhance(el) {
  if (done.has(el) || el.closest(".hs-off")) return;
  done.add(el);
  const en = document.documentElement.lang === "en";
  const wrap = document.createElement("div");
  wrap.className = "hs" + (el.classList.contains("wrap") ? " hs-wrap" : "");
  el.before(wrap);
  wrap.append(el);
  el.classList.add("hs-track");
  const prev = arrow("hs-prev", en ? "Previous" : "السابق");
  const next = arrow("hs-next", en ? "Next" : "التالي");
  wrap.append(prev, next);

  const rtl = () => getComputedStyle(el).direction === "rtl";
  // Logical position 0…max regardless of direction (RTL scrollLeft runs 0 → negative in all current engines).
  const pos = () => Math.abs(el.scrollLeft);
  const max = () => el.scrollWidth - el.clientWidth;

  const update = () => {
    const m = max();
    const over = m > 2;
    wrap.dataset.over = over ? "1" : "0";
    wrap.dataset.start = !over || pos() <= 2 ? "1" : "0";
    wrap.dataset.end = !over || pos() >= m - 2 ? "1" : "0";
  };
  const go = (step) => {
    const amount = Math.max(160, el.clientWidth * 0.8) * step;
    el.scrollBy({ left: rtl() ? -amount : amount, behavior: "smooth" });
  };
  prev.addEventListener("click", () => go(-1));
  next.addEventListener("click", () => go(1));
  el.addEventListener("scroll", update, { passive: true });
  new ResizeObserver(update).observe(el);
  new MutationObserver(update).observe(el, { childList: true, subtree: true });

  // Mouse drag-to-scroll. Clicks still work; a real drag (> 6 px) cancels the click that follows it.
  let startX = 0, startScroll = 0, dragging = false, moved = false;
  el.addEventListener("pointerdown", (e) => {
    if (e.pointerType !== "mouse" || e.button !== 0 || max() <= 2) return;
    dragging = true; moved = false; startX = e.clientX; startScroll = el.scrollLeft;
  });
  window.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    const dx = e.clientX - startX;
    if (!moved && Math.abs(dx) < 6) return;
    if (!moved) { moved = true; wrap.classList.add("hs-dragging"); }
    el.scrollLeft = startScroll - dx;
  });
  window.addEventListener("pointerup", () => {
    if (!dragging) return;
    dragging = false;
    wrap.classList.remove("hs-dragging");
  });
  el.addEventListener("click", (e) => { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } }, true);
  el.addEventListener("dragstart", (e) => { if (fine()) e.preventDefault(); }); // stop native link/image ghost-dragging

  // Bring the current item (active section, selected tab, "now" hour) into view on load.
  const cur = el.querySelector('[aria-current="page"], [aria-pressed="true"], [aria-selected="true"], .now');
  if (cur && max() > 2) {
    const r = cur.getBoundingClientRect(), b = el.getBoundingClientRect();
    if (r.left < b.left || r.right > b.right) {
      el.scrollLeft += (r.left + r.width / 2) - (b.left + b.width / 2);
    }
  }
  update();
}

export function initHScroll(root = document) {
  root.querySelectorAll(SELECTOR).forEach(enhance);
  if (initHScroll.watching) return;
  initHScroll.watching = true;
  // Pages render most strips after data arrives, so watch for new ones (cheap: one query per batch).
  let queued = false;
  new MutationObserver(() => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; document.querySelectorAll(SELECTOR).forEach(enhance); });
  }).observe(document.body, { childList: true, subtree: true });
}
