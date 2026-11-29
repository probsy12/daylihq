/* Built from supabase/functions/_shared/design/kit.ts by scripts/site/design-layout.mjs. */
window.DayliDesignKit = (function () {
  var exports = {};
"use strict";
/**
 * Posters drawn by Claude Haiku as SVG (Dayli HQ → Posters & banners).
 *
 * Haiku looks at the organiser's sample poster (or their look and notes) and
 * writes a whole poster as SVG, placing ready-made drawings from this kit with
 * <use href="#id"> and drawing anything else itself. Dayli then checks it
 * (scripts in Dayli HQ measure every word; Haiku looks it over) and adds the
 * real QR code. This file is shared by the design Edge Function (the prompts)
 * and Dayli HQ (drawing the kit, cleaning what the AI wrote): pure, no Deno.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.RESIZE_PROMPT = exports.CHANGE_PROMPT = exports.FIX_PROMPT = exports.CHECK_PROMPT = exports.POSTER_FONTS = exports.KIT_GUIDE = exports.KIT_DEFS = void 0;
exports.posterFrame = posterFrame;
exports.posterSystem = posterSystem;
exports.posterWords = posterWords;
exports.posterBrief = posterBrief;
exports.svgFrom = svgFrom;
exports.cleanSvg = cleanSvg;
exports.svgWords = svgWords;
exports.wordProblems = wordProblems;
exports.problemList = problemList;
exports.lookProblems = lookProblems;
// --- the kit -----------------------------------------------------------------
const GRADIENTS_AND_FILTERS = `<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6fc3ea"/><stop offset=".55" stop-color="#bfe6f5"/><stop offset="1" stop-color="#e9f6fb"/></linearGradient>
<linearGradient id="beer" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#e58a07"/><stop offset=".35" stop-color="#ffc533"/><stop offset=".55" stop-color="#ffd85c"/><stop offset="1" stop-color="#d97c04"/></linearGradient>
<linearGradient id="beerV" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".0"/><stop offset="1" stop-color="#a45a00" stop-opacity=".35"/></linearGradient>
<linearGradient id="grass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8cc63f"/><stop offset="1" stop-color="#4f9a2c"/></linearGradient>
<linearGradient id="night" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#12163a"/><stop offset="1" stop-color="#3a2a6b"/></linearGradient>
<linearGradient id="sunset" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff7a59"/><stop offset=".6" stop-color="#ffb25b"/><stop offset="1" stop-color="#ffe3a3"/></linearGradient>
<filter id="rough" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency="1.1" numOctaves="2" seed="7" result="n"/><feColorMatrix in="n" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -7 4.9" result="m"/><feComposite in="SourceGraphic" in2="m" operator="in"/></filter>
<filter id="grain"><feTurbulence type="fractalNoise" baseFrequency=".8" numOctaves="3" seed="3"/><feColorMatrix type="matrix" values="0 0 0 0 .2 0 0 0 0 .15 0 0 0 0 .1 0 0 0 .09 0"/></filter>
<filter id="sh" x="-10%" y="-10%" width="120%" height="130%"><feDropShadow dx="0" dy="5" stdDeviation="0" flood-color="#1b2a2c" flood-opacity=".9"/></filter>`;
const INK = '#2d3b3e';
const n = (v) => Number(v.toFixed(1));
function bunting(colors) {
    const W = 840;
    const y0 = 30;
    const sag = 80;
    let o = `<path d="M-10 ${y0} Q${W / 2} ${y0 + sag} ${W + 10} ${y0}" stroke="${INK}" stroke-width="3" fill="none"/>`;
    for (let i = 0; i < 13; i++) {
        const t = (i + 0.5) / 13;
        const x = -10 + (W + 20) * t;
        const y = y0 + 2 * sag * t * (1 - t);
        o += `<path d="M${n(x - 22)} ${n(y - 2)} L${n(x + 22)} ${n(y + 1)} L${n(x + 2)} ${n(y + 48)} Z" fill="${colors[i % colors.length]}" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/>`;
    }
    return o;
}
function wheat() {
    let o = `<g stroke="#7a4a07" stroke-width="2.5"><path d="M0 120 C 5 60 10 20 0 -60" fill="none" stroke-width="5" stroke="#b77d12"/>`;
    for (let i = 0; i < 7; i++) {
        const yy = -50 + i * 22;
        o += `<ellipse cx="-12" cy="${yy}" rx="9" ry="18" transform="rotate(-28 -12 ${yy})" fill="#f2b632"/><ellipse cx="12" cy="${yy + 8}" rx="9" ry="18" transform="rotate(28 12 ${yy + 8})" fill="#e8a41c"/>`;
    }
    return o + '<ellipse cx="0" cy="-72" rx="8" ry="16" fill="#f2b632"/></g>';
}
function pint(question) {
    const cx = 150;
    const top = 130;
    const h = 360;
    const w = 200;
    const bw = w * 0.74;
    const y1 = top + h;
    const x0 = cx - w / 2;
    const x1 = cx + w / 2;
    const glass = `M${x0} ${top} C ${x0 - 8} ${n(top + h * 0.18)} ${x0 + 6} ${n(top + h * 0.32)} ${n(cx - bw / 2)} ${n(top + h * 0.55)} L ${n(cx - bw / 2 + 6)} ${y1} Q ${cx} ${y1 + 14} ${n(cx + bw / 2 - 6)} ${y1} L ${n(cx + bw / 2)} ${n(top + h * 0.55)} C ${x1 - 6} ${n(top + h * 0.32)} ${x1 + 8} ${n(top + h * 0.18)} ${x1} ${top} Z`;
    let o = `<g filter="url(#sh)"><path d="${glass}" fill="url(#beer)" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/></g>`;
    o += `<path d="${glass}" fill="url(#beerV)"/>`;
    o += `<path d="M${x0 + 26} ${top + 40} C ${x0 + 16} ${n(top + h * 0.3)} ${n(cx - bw / 2 + 20)} ${n(top + h * 0.6)} ${n(cx - bw / 2 + 22)} ${y1 - 30}" stroke="#fff" stroke-opacity=".55" stroke-width="14" stroke-linecap="round" fill="none"/>`;
    for (let i = 0; i < 14; i++) {
        const bx = cx - bw / 2 + 20 + ((i * 37) % (bw - 40));
        const by = top + h * 0.35 + ((i * 61) % (h * 0.55));
        o += `<circle cx="${n(bx)}" cy="${n(by)}" r="${3 + (i % 3)}" fill="#fff" opacity=".55"/>`;
    }
    o += `<path d="M${x0 - 14} ${top + 8} C ${x0 - 30} ${top - 40} ${x0 + 10} ${top - 80} ${x0 + 50} ${top - 62} C ${x0 + 70} ${top - 110} ${cx + 10} ${top - 112} ${cx + 28} ${top - 78} C ${x1 - 40} ${top - 118} ${x1 + 34} ${top - 84} ${x1 + 18} ${top - 30} C ${x1 + 34} ${top - 8} ${x1 + 10} ${top + 20} ${x1 - 8} ${top + 18} L ${x1 - 14} ${top + 60} Q ${x1 - 28} ${top + 86} ${x1 - 42} ${top + 60} L ${x1 - 46} ${top + 24} L ${cx + 30} ${top + 26} L ${cx + 26} ${top + 92} Q ${cx + 10} ${top + 120} ${cx - 6} ${top + 92} L ${cx - 10} ${top + 28} L ${x0 + 40} ${top + 26} L ${x0 + 36} ${top + 52} Q ${x0 + 22} ${top + 74} ${x0 + 8} ${top + 52} Z" fill="#fff6e3" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>`;
    o += `<circle cx="${x0 + 40}" cy="${top - 40}" r="12" fill="#fff"/><circle cx="${cx + 50}" cy="${top - 60}" r="9" fill="#fff"/>`;
    if (question) {
        o += `<text x="${cx}" y="${n(top + h * 0.66)}" text-anchor="middle" font-family="Archivo" font-size="${n(h * 0.42)}" fill="#fff6e3" stroke="${INK}" stroke-width="7" paint-order="stroke" filter="url(#rough)">?</text>`;
    }
    return o;
}
const SYMBOLS = [
    ['pint', '0 0 300 520', pint(false)],
    ['pint-question', '0 0 300 520', pint(true)],
    ['wheat', '-40 -100 80 230', wheat()],
    [
        'cloud',
        '-45 -70 190 115',
        '<g fill="#fff" opacity=".9"><circle cx="0" cy="0" r="40"/><circle cx="45" cy="-15" r="50"/><circle cx="95" cy="0" r="38"/><rect x="0" y="0" width="95" height="38"/></g>',
    ],
    ['bunting-a', '0 0 840 150', bunting(['#e2402f', '#1f9e7a', '#f28c28', '#2b8fb0'])],
    ['bunting-b', '0 0 840 150', bunting(['#d8335b', '#f7c531', '#1f9e7a', '#7d4bc4'])],
    ['hill', '0 0 840 300', '<path d="M0 40 C 260 0 560 60 840 10 L840 300 L0 300 Z" fill="url(#grass)"/>'],
    [
        'sparkle',
        '-10 -10 20 20',
        `<path d="M0 -10 L2.5 -2.5 L10 0 L2.5 2.5 L0 10 L-2.5 2.5 L-10 0 L-2.5 -2.5 Z" fill="#f7c531" stroke="#1b2a2c" stroke-width="1"/>`,
    ],
    [
        'star',
        '-50 -50 100 100',
        `<path d="M0 -46 L13 -14 L46 -14 L19 7 L29 40 L0 20 L-29 40 L-19 7 L-46 -14 L-13 -14 Z" fill="#f7c531" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>`,
    ],
    [
        'heart',
        '-50 -45 100 90',
        `<path d="M0 40 C -60 0 -45 -42 -20 -40 C -8 -39 0 -30 0 -20 C 0 -30 8 -39 20 -40 C 45 -42 60 0 0 40 Z" fill="#e2402f" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>`,
    ],
    [
        'music',
        '0 0 100 120',
        `<g fill="${INK}"><ellipse cx="22" cy="98" rx="20" ry="15" transform="rotate(-20 22 98)"/><ellipse cx="78" cy="84" rx="20" ry="15" transform="rotate(-20 78 84)"/><rect x="36" y="14" width="8" height="84"/><rect x="92" y="2" width="8" height="82"/><path d="M36 14 L100 2 L100 22 L36 34 Z"/></g>`,
    ],
    [
        'balloon',
        '-40 -55 80 150',
        `<path d="M0 -50 C 32 -50 38 -14 30 6 C 22 26 8 38 0 40 C -8 38 -22 26 -30 6 C -38 -14 -32 -50 0 -50 Z" fill="#e2402f" stroke="${INK}" stroke-width="4"/><path d="M-5 40 L5 40 L0 48 Z" fill="#e2402f" stroke="${INK}" stroke-width="3"/><path d="M0 48 C 10 65 -10 78 0 95" stroke="${INK}" stroke-width="2.5" fill="none"/><ellipse cx="-12" cy="-26" rx="6" ry="11" fill="#fff" opacity=".6"/>`,
    ],
    [
        'sun',
        '-60 -60 120 120',
        `<g stroke="${INK}" stroke-width="4">${Array.from({ length: 12 }, (_, i) => {
            const a = (i / 12) * Math.PI * 2;
            return `<path d="M${n(Math.cos(a) * 38)} ${n(Math.sin(a) * 38)} L${n(Math.cos(a) * 56)} ${n(Math.sin(a) * 56)}" stroke-linecap="round"/>`;
        }).join('')}<circle r="32" fill="#f7c531"/></g>`,
    ],
    [
        'tree',
        '-60 -80 120 170',
        `<path d="M0 -76 L30 -30 L16 -30 L44 10 L26 10 L56 54 L-56 54 L-26 10 L-44 10 L-16 -30 L-30 -30 Z" fill="#1f7a4d" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/><rect x="-11" y="54" width="22" height="30" fill="#7a4a24" stroke="${INK}" stroke-width="4"/>`,
    ],
    [
        'ribbon',
        '0 0 600 120',
        `<g filter="url(#sh)"><path d="M0 30 L60 30 L60 100 L0 100 L22 65 Z" fill="#a8243a" stroke="${INK}" stroke-width="4"/><path d="M600 30 L540 30 L540 100 L600 100 L578 65 Z" fill="#a8243a" stroke="${INK}" stroke-width="4"/><rect x="40" y="10" width="520" height="80" fill="#d8335b" stroke="${INK}" stroke-width="4"/></g>`,
    ],
];
/** The kit, as a <defs> block put at the start of every poster. */
exports.KIT_DEFS = `<defs>${GRADIENTS_AND_FILTERS}${SYMBOLS.map(([id, box, body]) => `<symbol id="${id}" viewBox="${box}" overflow="visible">${body}</symbol>`).join('')}</defs>`;
/** The kit, as the AI is told about it (proportions are width x height). */
exports.KIT_GUIDE = `A drawing kit is already defined; do not write a <defs> for it. Place kit drawings with <use href="#id" x=".." y=".." width=".." height=".."/> keeping their proportions (width x height):
- #pint (300 x 520): illustrated pint of beer with a frothy head; #pint-question (300 x 520): the same with a big question mark
- #wheat (80 x 230): a golden wheat ear; mirror it with transform="scale(-1,1)" placed accordingly
- #cloud (190 x 115); #sun (120 x 120); #star (100 x 100); #sparkle (20 x 20): a small four-point star
- #bunting-a (red, teal, orange, blue) and #bunting-b (pink, yellow, teal, purple) (840 x 150): flags across the top
- #hill (840 x 300): rolling green grass along the bottom
- #music (100 x 120): music notes; #balloon (80 x 150); #heart (100 x 90); #tree (120 x 170): a Christmas tree
- #ribbon (600 x 120): a pink ribbon banner to put a title on
Gradients: fill="url(#sky)", url(#night), url(#sunset), url(#grass), url(#beer). Filters: filter="url(#rough)" (distressed print texture: use it sparingly, only on very big lettering, never on small text), filter="url(#sh)" (hard drop shadow for shapes), filter="url(#grain)" (put <rect width="100%" height="100%" filter="url(#grain)"/> last for paper grain).
Draw anything else yourself with SVG shapes (paths, circles, rects, gradients you define in your own <defs>). Curved lettering: a <path id=".."/> plus <textPath href="#..">.
Fonts (already loaded): font-family "Bebas" (tall condensed capitals), "Archivo" (heavy wide capitals), "SansB" (bold rounded sans). No others.`;
/** Font files for the families the posters use (web/fonts/design). */
exports.POSTER_FONTS = {
    Bebas: 'bebas.ttf',
    Archivo: 'archivo-black.ttf',
    SansB: 'dmsans-bold.ttf',
};
/** The frame for a size in millimetres, with bleed and any stand or hem. */
function posterFrame(size, withQr = true) {
    var _a, _b;
    const fullW = size.w + 2 * size.bleed;
    const fullH = size.h + 2 * size.bleed;
    const k = 840 / fullW;
    const w = 840;
    const h = Math.round(fullH * k);
    const bleed = Math.round(size.bleed * k);
    const short = Math.min(w, h);
    const margin = bleed + Math.round(short * 0.036) + Math.round(((_a = size.hem) !== null && _a !== void 0 ? _a : 0) * k);
    const bottomClear = Math.round(((_b = size.hidden) !== null && _b !== void 0 ? _b : 0) * k);
    const q = Math.round(short * 0.23);
    const qr = withQr ? { x: w - margin - q, y: h - margin - bottomClear - q - Math.round(short * 0.05), size: q } : null;
    return { w, h, bleed, margin, bottomClear, qr };
}
// --- the prompts ------------------------------------------------------------------
function posterSystem(frame) {
    const qr = frame.qr;
    return `You are an expert poster designer who designs in SVG code.

Write ONE complete SVG document and nothing else (no markdown, no explanation): it starts with <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${frame.w} ${frame.h}"> and ends with </svg>.

${exports.KIT_GUIDE}

Rules:
- Use EXACTLY the words given, spelled exactly, each once, and NO other words, numbers, prices, slogans, logos, badges or dates.
- Backgrounds and pictures fill the whole page (the outer ${frame.bleed} units are trimmed off by the printer). Keep every word at least ${frame.margin} units from every edge${frame.bottomClear ? `, and out of the bottom ${frame.bottomClear + frame.margin} units (hidden by the banner's stand)` : ''}.
- Every line of text must fit inside its shape: give long lines textLength with lengthAdjust="spacingAndGlyphs". No text may overlap other text or be covered by a shape drawn after it. Make text big and easy to read from a distance, with strong contrast against what's behind it.
${qr ? `- Leave a plain white rounded square exactly at x=${qr.x} y=${qr.y} width=${qr.size} height=${qr.size} for a QR code (Dayli adds the code; draw nothing inside or over it), and put the words "SCAN TO BOOK" centred just below it.\n` : ''}- Follow the visual style of the attached sample poster when there is one (its kind of layout, colours, illustration, lettering and decoration) but make a NEW design: never copy its words, logos or badges.
- Make it rich and polished, like a professional poster. No <script>, no <foreignObject>, no links, no external images.`;
}
/** The words on the poster, in order. */
function posterWords(f, withQr) {
    const clean = (s) => s.replace(/\s+/g, ' ').trim();
    return [f.title, f.when, f.where, f.price, f.extra, withQr ? 'SCAN TO BOOK' : '']
        .map(clean)
        .filter(Boolean);
}
function posterBrief(opts) {
    var _a;
    return [
        `A ${opts.sizeLabel} for an event.`,
        opts.hasSample === undefined
            ? ''
            : opts.hasSample
                ? 'The attached poster is the style to follow.'
                : 'There is no sample poster: choose a style that suits the event.',
        opts.look ? `The organiser's chosen look: ${opts.look}.` : '',
        ((_a = opts.colours) === null || _a === void 0 ? void 0 : _a.length) ? `Colours the organiser likes: ${opts.colours.join(', ')}.` : '',
        opts.notes ? `The organiser says: ${opts.notes}` : '',
        `The words (each exactly once, nothing else): ${opts.words.map((w) => `"${w}"`).join(', ')}.`,
    ]
        .filter(Boolean)
        .join('\n');
}
const CHECK_PROMPT = (words) => `You check event posters before they're printed. Look at this poster carefully and list every real problem you can see: words hidden, covered, cut off, overlapping or hard to read; poor contrast; anything off the page or awkwardly cropped; clumsy or unbalanced layout (big empty areas, crowding). The white square at the bottom right is where Dayli adds the QR code: it's meant to be blank, so never count that as a problem. The words that should be on it: ${words.join(' | ')}. Reply with JSON only: {"ok": true|false, "problems": ["short, specific, saying where it is"]}. Don't invent problems: if it's good, say ok with an empty list.`;
exports.CHECK_PROMPT = CHECK_PROMPT;
const FIX_PROMPT = (problems) => `This is how your poster came out. A check found these problems:\n- ${problems.join('\n- ')}\n\nFix every one of them and return the whole corrected SVG. Keep the rest of the design as it is.`;
exports.FIX_PROMPT = FIX_PROMPT;
const CHANGE_PROMPT = (message) => `The organiser asks for this change: "${message}"\n\nMake the change and return the whole updated SVG, keeping everything else the same. Follow all the rules: if they ask for words that aren't on the list, or for something that breaks the rules, keep to the rules and do the nearest thing that does.`;
exports.CHANGE_PROMPT = CHANGE_PROMPT;
const RESIZE_PROMPT = (sizeLabel, words) => `Make the same poster as a ${sizeLabel}, in the new shape given in the instructions (a new viewBox, margins and any QR square): keep the same style, colours and pictures, rearranged to suit the new shape. The words now (each exactly once, nothing else): ${words.map((w) => `"${w}"`).join(', ')}. Return the whole SVG.`;
exports.RESIZE_PROMPT = RESIZE_PROMPT;
// --- what the AI wrote, made safe --------------------------------------------------
/** The SVG out of a model's reply (or null). */
function svgFrom(text) {
    const start = text.indexOf('<svg');
    const end = text.lastIndexOf('</svg>');
    if (start < 0 || end < start)
        return null;
    return text.slice(start, end + 6);
}
/**
 * Strips anything that isn't drawing from an AI-written SVG: scripts,
 * foreignObject, event handlers, outside links and images, CSS imports.
 * HQ cleans it again with the browser's own parser before showing it.
 */
function cleanSvg(svg) {
    return svg
        .replace(/<\s*(script|foreignObject|iframe|object|embed|audio|video|image|a|set|animate|animateMotion|animateTransform|discard)\b[\s\S]*?(<\/\s*\1\s*>|\/>)/gi, '')
        .replace(/<\s*\/?\s*(script|foreignObject|iframe|object|embed|audio|video|a|set|animate|animateMotion|animateTransform|discard)\b[^>]*>/gi, '')
        .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
        .replace(/\s(xlink:)?href\s*=\s*("(?!#)[^"]*"|'(?!#)[^']*')/gi, '')
        .replace(/@import[^;]*;?/gi, '')
        .replace(/url\(\s*['"]?(?!#)[^)]*\)/gi, 'none')
        .replace(/javascript:/gi, '');
}
/** The words written in an SVG's <text> elements (not the kit's). */
function svgWords(svg) {
    const out = [];
    for (const m of svg.matchAll(/<text\b[^>]*>([\s\S]*?)<\/text>/gi)) {
        const t = m[1]
            .replace(/<[^>]+>/g, ' ')
            .replace(/&amp;/g, '&')
            .replace(/&lt;/g, '<')
            .replace(/&gt;/g, '>')
            .replace(/&quot;/g, '"')
            .replace(/&#39;|&apos;/g, "'")
            .replace(/\s+/g, ' ')
            .trim();
        if (t)
            out.push(t);
    }
    return out;
}
/** Words missing from, or added to, a poster (case-insensitive, by word). */
function wordProblems(svg, words) {
    const said = svgWords(svg).join(' ').toUpperCase().split(' ').filter(Boolean);
    const wanted = new Set(words.join(' ').toUpperCase().split(' ').filter(Boolean));
    const problems = [];
    for (const w of words) {
        const parts = w.toUpperCase().split(' ').filter(Boolean);
        if (!parts.every((p) => said.includes(p)))
            problems.push(`missing words: "${w}"`);
    }
    // A word said twice is fine (a shadow copy); only new words are a problem.
    const extra = said.filter((p) => !wanted.has(p) && !/^[·•\-–—|.,:;!?&]+$/.test(p));
    if (extra.length)
        problems.push(`words that shouldn't be on it: ${[...new Set(extra)].join(', ')}`);
    return problems;
}
/** Problems sent in a list: trimmed, short, at most `max`. */
function problemList(v, max) {
    if (!Array.isArray(v))
        return [];
    return v
        .filter((x) => typeof x === 'string' && x.trim().length > 0)
        .map((x) => x.replace(/\s+/g, ' ').trim().slice(0, 200))
        .slice(0, max);
}
/** Haiku's look-over reply: {"ok", "problems"} (anything else counts as ok). */
function lookProblems(reply) {
    const start = reply.indexOf('{');
    const end = reply.lastIndexOf('}');
    if (start < 0 || end < start)
        return [];
    try {
        const parsed = JSON.parse(reply.slice(start, end + 1));
        return problemList(parsed.problems, 8);
    }
    catch {
        return [];
    }
}

  return exports;
})();
