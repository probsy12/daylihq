/* Built from supabase/functions/_shared/design/credits.ts by scripts/site/design-layout.mjs. */
window.DayliDesignCredits = (function () {
  var exports = {};
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sizeCredits = sizeCredits;
exports.downloadCost = downloadCost;
/** One size on its own. */
function sizeCredits(size, p) {
    if (size.tier === 'banner')
        return size.key === 'custom' ? p.bespoke : p.banner;
    if (size.tier === 'online')
        return p.online;
    return p.print;
}
/** Several sizes of one design. */
function downloadCost(sizes, p) {
    const seen = new Set();
    const unique = sizes.filter((s) => (seen.has(s.key) ? false : (seen.add(s.key), true)));
    const sorted = [...unique].sort((a, b) => sizeCredits(b, p) - sizeCredits(a, p));
    const items = sorted.map((s, i) => ({ key: s.key, label: s.label, credits: i === 0 ? sizeCredits(s, p) : p.extra_size }));
    const total = items.reduce((n, i) => n + i.credits, 0);
    return { items, total, packIsBetter: items.length > 1 && p.pack <= total };
}

  return exports;
})();
