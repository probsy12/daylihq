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
exports.ROUTE_PROMPT = exports.CONSULT_SYSTEM = exports.INTAKE_PROMPT = exports.RETITLE_ART = exports.REPAINT_WITH_PHOTO = exports.REPAINT_FROM_PICTURE = exports.RESHAPE_ART = exports.REPAINT_ART = exports.TITLE_READ_PROMPT = exports.SAMPLE_MODE = exports.IDEAS_PROMPT = exports.EXAMPLE_STYLE_PROMPT = exports.TASTE_PROMPT = exports.TASTE_LOOK_PROMPT = exports.FEELS = exports.DESIGNS_SHOWN = exports.QR_CLEAR = exports.QR_CORNER = exports.MAX_POINT_BOXES = exports.DESIGN_PICK_PROMPT = exports.LAYOUT_PICK_PROMPT = exports.LAYOUT_LEVELS = exports.SAMPLE_LAYOUT_WORDS = exports.PANELS_LAYOUT = exports.LAYOUTS = exports.ART_RULES = exports.RESIZE_PROMPT = exports.CHANGE_PROMPT = exports.FIX_PROMPT = exports.CHECK_PROMPT = exports.PLAN_PROMPT = exports.POSTER_FONTS = exports.KIT_GUIDE = exports.KIT_DEFS = void 0;
exports.posterFrame = posterFrame;
exports.posterSystem = posterSystem;
exports.posterWords = posterWords;
exports.cleanHighlights = cleanHighlights;
exports.cleanLineup = cleanLineup;
exports.cleanAreas = cleanAreas;
exports.areasRule = areasRule;
exports.wordParts = wordParts;
exports.wordsPlan = wordsPlan;
exports.posterBrief = posterBrief;
exports.svgFrom = svgFrom;
exports.cleanSvg = cleanSvg;
exports.xmlSafe = xmlSafe;
exports.brokenSvg = brokenSvg;
exports.uploadsIn = uploadsIn;
exports.keepUploads = keepUploads;
exports.svgWords = svgWords;
exports.wordProblems = wordProblems;
exports.problemList = problemList;
exports.lookProblems = lookProblems;
exports.unreadWords = unreadWords;
exports.artSize = artSize;
exports.paintableTitle = paintableTitle;
exports.artRules = artRules;
exports.pickLayout = pickLayout;
exports.partPlace = partPlace;
exports.libraryLayout = libraryLayout;
exports.layoutLoad = layoutLoad;
exports.layoutLevel = layoutLevel;
exports.layoutLine = layoutLine;
exports.levelForWords = levelForWords;
exports.pointUnits = pointUnits;
exports.freeSpot = freeSpot;
exports.fitLayout = fitLayout;
exports.logoSpot = logoSpot;
exports.wantItems = wantItems;
exports.fitScore = fitScore;
exports.layoutsByFit = layoutsByFit;
exports.eightDesigns = eightDesigns;
exports.moreLike = moreLike;
exports.tasteFrom = tasteFrom;
exports.tasteFallback = tasteFallback;
exports.exampleStyleFrom = exampleStyleFrom;
exports.exampleKind = exampleKind;
exports.ideasFrom = ideasFrom;
exports.layoutPicks = layoutPicks;
exports.layoutsByScore = layoutsByScore;
exports.levelFor = levelFor;
exports.levelShortlist = levelShortlist;
exports.sampleRepaint = sampleRepaint;
exports.artAsk = artAsk;
exports.titleReadsOk = titleReadsOk;
exports.placingRule = placingRule;
exports.letteringSystem = letteringSystem;
exports.consultFrom = consultFrom;
exports.beforePlan = beforePlan;
exports.intakeFrom = intakeFrom;
exports.routeFrom = routeFrom;
// --- the kit -----------------------------------------------------------------
const GRADIENTS_AND_FILTERS = `<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6fc3ea"/><stop offset=".55" stop-color="#bfe6f5"/><stop offset="1" stop-color="#e9f6fb"/></linearGradient>
<linearGradient id="beer" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#e58a07"/><stop offset=".35" stop-color="#ffc533"/><stop offset=".55" stop-color="#ffd85c"/><stop offset="1" stop-color="#d97c04"/></linearGradient>
<linearGradient id="beerV" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".0"/><stop offset="1" stop-color="#a45a00" stop-opacity=".35"/></linearGradient>
<linearGradient id="grass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8cc63f"/><stop offset="1" stop-color="#4f9a2c"/></linearGradient>
<linearGradient id="night" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#12163a"/><stop offset="1" stop-color="#3a2a6b"/></linearGradient>
<linearGradient id="sunset" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff7a59"/><stop offset=".6" stop-color="#ffb25b"/><stop offset="1" stop-color="#ffe3a3"/></linearGradient>
<filter id="rough" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency="1.1" numOctaves="2" seed="7" result="n"/><feColorMatrix in="n" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -7 4.9" result="m"/><feComposite in="SourceGraphic" in2="m" operator="in"/></filter>
<filter id="grain"><feTurbulence type="fractalNoise" baseFrequency=".8" numOctaves="3" seed="3"/><feColorMatrix type="matrix" values="0 0 0 0 .2 0 0 0 0 .15 0 0 0 0 .1 0 0 0 .09 0"/></filter>
<filter id="sh" x="-10%" y="-10%" width="120%" height="130%"><feDropShadow dx="0" dy="5" stdDeviation="0" flood-color="#1b2a2c" flood-opacity=".9"/></filter>
<linearGradient id="lager" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#d9860a"/><stop offset=".3" stop-color="#ffc21f"/><stop offset=".55" stop-color="#ffd34d"/><stop offset="1" stop-color="#cf7a06"/></linearGradient>
<linearGradient id="lagerEdge" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".25"/><stop offset=".4" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#8a4a00" stop-opacity=".3"/></linearGradient>
<linearGradient id="chalkG" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2c3a33"/><stop offset="1" stop-color="#1c2622"/></linearGradient>
`;
const INK = '#2d3b3e';
/** Noise tinted one colour, as a texture layer (alpha: how strong). */
function noise(id, freq, octaves, rgb, alpha, seed = 2) {
    const [r, g, b] = rgb.map((v) => (v / 255).toFixed(3));
    return `<filter id="${id}" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="${freq}" numOctaves="${octaves}" seed="${seed}"/><feColorMatrix type="matrix" values="0 0 0 0 ${r} 0 0 0 0 ${g} 0 0 0 0 ${b} ${alpha} 0 0 0 0"/></filter>`;
}
/** Vertical wooden planks with grain (840 x 1200, stretches to any page). */
function wood() {
    const shades = ['#b07a45', '#a06a39', '#b8834d', '#9c6634', '#ad7642', '#a37040'];
    let o = '';
    for (let i = 0; i < 6; i++)
        o += `<rect x="${i * 140}" y="0" width="140" height="1200" fill="${shades[i]}"/>`;
    o += '<rect width="840" height="1200" filter="url(#woodgrain)"/>';
    o += '<rect width="840" height="1200" filter="url(#knots)"/>';
    for (let i = 1; i < 6; i++) {
        o += `<rect x="${i * 140 - 3}" y="0" width="6" height="1200" fill="#4a2c14" opacity=".75"/><rect x="${i * 140 + 3}" y="0" width="3" height="1200" fill="#d9a46a" opacity=".35"/>`;
    }
    return o;
}
/** A tall glass of lager: amber with rising bubbles and a foam head. */
function glass() {
    const body = 'M40 150 C 30 330 58 520 92 650 Q 150 676 208 650 C 242 520 270 330 260 150 Z';
    let o = `<path d="${body}" fill="url(#lager)"/>`;
    o += `<path d="${body}" fill="url(#lagerEdge)"/>`;
    for (let i = 0; i < 70; i++) {
        const x = 70 + ((i * 53) % 160);
        const y = 200 + ((i * 97) % 440);
        const r = 2 + (i % 4) * 1.3;
        o += `<circle cx="${x}" cy="${y}" r="${n(r)}" fill="#fff" opacity="${(0.35 + (i % 3) * 0.15).toFixed(2)}"/>`;
    }
    o += '<path d="M62 190 C 56 340 76 500 102 620" stroke="#fff" stroke-opacity=".45" stroke-width="12" stroke-linecap="round" fill="none"/>';
    let foam = '';
    for (let i = 0; i < 11; i++)
        foam += `<circle cx="${40 + i * 22}" cy="${150 - (i % 3) * 8}" r="${24 + (i % 4) * 4}"/>`;
    o += `<g fill="#fffaf0">${foam}<rect x="34" y="120" width="232" height="58" rx="10"/></g>`;
    for (let i = 0; i < 18; i++)
        o += `<circle cx="${52 + ((i * 41) % 200)}" cy="${118 + ((i * 29) % 52)}" r="${2 + (i % 3)}" fill="#e9dcc3"/>`;
    o += `<path d="${body}" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="3"/>`;
    return o;
}
/** A rough rubber-stamp ring; its colour comes from color="" on the <use>. */
function stamp() {
    return '<g filter="url(#rough)" fill="none" stroke="currentColor"><circle r="92" stroke-width="10"/><circle r="76" stroke-width="3"/></g>';
}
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
/** Kit drawings that fill the page (stretched to any shape). */
const BACKGROUNDS = ['wood', 'paper', 'kraft', 'chalkboard'];
const SYMBOLS = [
    ['wood', '0 0 840 1200', wood()],
    ['paper', '0 0 840 1200', '<rect width="840" height="1200" fill="#f3ead6"/><rect width="840" height="1200" filter="url(#paperT)"/>'],
    ['kraft', '0 0 840 1200', '<rect width="840" height="1200" fill="#c49a6c"/><rect width="840" height="1200" filter="url(#kraftT)"/>'],
    ['chalkboard', '0 0 840 1200', '<rect width="840" height="1200" fill="url(#chalkG)"/><rect width="840" height="1200" filter="url(#chalkT)"/>'],
    ['glass', '0 0 300 680', glass()],
    ['stamp', '-100 -100 200 200', stamp()],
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
const TEXTURE_FILTERS = noise('woodgrain', '0.004 0.09', 3, [60, 30, 8], '1.1', 4) +
    noise('knots', '0.02 0.005', 2, [70, 40, 15], '0.45', 9) +
    noise('paperT', '0.9', 3, [90, 70, 40], '0.3', 5) +
    noise('kraftT', '0.6 0.9', 3, [80, 50, 20], '0.5', 6) +
    noise('chalkT', '0.012', 3, [230, 235, 225], '0.3', 8);
/** The kit, as a <defs> block put at the start of every poster. */
exports.KIT_DEFS = `<defs>${GRADIENTS_AND_FILTERS}${TEXTURE_FILTERS}${SYMBOLS.map(([id, box, body]) => `<symbol id="${id}" viewBox="${box}"${BACKGROUNDS.includes(id) ? ' preserveAspectRatio="none"' : ' overflow="visible"'}>${body}</symbol>`).join('')}</defs>`;
/** The kit, as the AI is told about it (proportions are width x height). */
exports.KIT_GUIDE = `A drawing kit is already defined; do not write a <defs> for it. Use a kit drawing only when it suits the sample's style; never scatter decorations just because they exist. Place one with <use href="#id" x=".." y=".." width=".." height=".."/> keeping its proportions (width x height):
- Page backgrounds (any size, they stretch): #wood (vertical wooden planks), #paper (cream paper), #kraft (brown kraft paper), #chalkboard (dark chalkboard)
- #glass (300 x 680): a realistic tall glass of golden lager with bubbles and a foam head, no outline; great as a huge hero picture behind a title
- #stamp (200 x 200): a rough rubber-stamp ring; set its colour with color="#hex"; put short text inside it
- #pint (300 x 520): cartoon pint with thick dark outlines; #pint-question (300 x 520): the same with a big question mark
- #wheat (80 x 230): a golden wheat ear; mirror it with transform="scale(-1,1)" placed accordingly
- #cloud (190 x 115); #sun (120 x 120); #star (100 x 100); #sparkle (20 x 20): a small four-point star
- #bunting-a (red, teal, orange, blue) and #bunting-b (pink, yellow, teal, purple) (840 x 150): flags across the top
- #hill (840 x 300): rolling green grass along the bottom
- #music (100 x 120): music notes; #balloon (80 x 150); #heart (100 x 90); #tree (120 x 170): a Christmas tree
- #ribbon (600 x 120): a pink ribbon banner to put a title on
Gradients: fill="url(#sky)", url(#night), url(#sunset), url(#grass), url(#beer). Filters: filter="url(#rough)" (distressed print texture: only on very big lettering or stamps), filter="url(#sh)" (hard drop shadow), filter="url(#grain)" (put <rect width="100%" height="100%" filter="url(#grain)"/> last for paper grain).
Draw anything else yourself with SVG shapes (paths, circles, rects, gradients you define in your own <defs>). Curved lettering: a <path id=".."/> plus <textPath href="#..">. Rotated text: transform="rotate(..)".
Fonts (already loaded; use the ones closest to the sample's lettering, at most three):
"Slab" (Alfa Slab One: heavy slab serif, wood-type posters), "Ultra" (fat vintage slab serif), "Western" (Rye: ornate western/circus), "Bebas" (tall condensed capitals), "Archivo" (heavy wide sans capitals), "SansB" (bold rounded sans), "Abril" (fat elegant display serif), "Playfair" (black classic serif), "DMSerif" (soft display serif), "Script" (Pacifico: casual brush script).`;
/** Font files for the families the posters use (web/fonts/design). */
exports.POSTER_FONTS = {
    Slab: 'alfa-slab-one.woff2',
    Ultra: 'ultra.woff2',
    Western: 'rye.woff2',
    Bebas: 'bebas.ttf',
    Archivo: 'archivo-black.ttf',
    SansB: 'dmsans-bold.ttf',
    Abril: 'abril.ttf',
    Playfair: 'playfair-black.ttf',
    DMSerif: 'dmserif.ttf',
    Script: 'pacifico.ttf',
    Anton: 'anton.woff2',
    Oswald: 'oswald-bold.woff2',
    Montserrat: 'montserrat-black.woff2',
    Poppins: 'poppins-extrabold.woff2',
    Lobster: 'lobster.woff2',
    Dancing: 'dancing-script-bold.woff2',
    Vibes: 'great-vibes.woff2',
    Marker: 'permanent-marker.woff2',
    Caveat: 'caveat-bold.woff2',
    Bangers: 'bangers.woff2',
    Monoton: 'monoton.woff2',
    Righteous: 'righteous.woff2',
    Bungee: 'bungee.woff2',
    Fredoka: 'fredoka-bold.woff2',
    Cinzel: 'cinzel-bold.woff2',
    Shrikhand: 'shrikhand.woff2',
    Stencil: 'black-ops-one.woff2',
    Creepster: 'creepster.woff2',
    Festive: 'mountains-of-christmas-bold.woff2',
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
${qr ? `- Leave a plain white rounded square exactly at x=${qr.x} y=${qr.y} width=${qr.size} height=${qr.size} for a QR code (Dayli adds the code; draw nothing inside or over it), and put the words "SCAN TO BOOK" centred just below it.\n` : ''}- When there is a sample poster, the new one must look like it belongs to the same campaign: the same background, the same kind and size of hero picture, the same lettering style and scale, the same layout and decorations. Only the words change: never copy its words, logos or names.
- Make it rich and polished, like a professional poster. No <script>, no <foreignObject>, no links, no external images.`;
}
/** The words on the poster, in order. */
function posterWords(f, withQr) {
    var _a, _b, _c;
    const clean = (s) => s.replace(/\s+/g, ' ').trim();
    return [f.title, f.when, f.where, f.price, (_a = f.offer) !== null && _a !== void 0 ? _a : '', ...((_b = f.highlights) !== null && _b !== void 0 ? _b : []), ...((_c = f.lineup) !== null && _c !== void 0 ? _c : []), f.extra, withQr ? 'SCAN TO BOOK' : '']
        .map(clean)
        .filter(Boolean);
}
/** The selling points (each short; 30 at most, a safety ceiling) from a list or a "|"/new-line separated string. */
function cleanHighlights(v) {
    const list = Array.isArray(v) ? v : typeof v === 'string' ? v.split(/\n|\|/) : [];
    return [
        ...new Set(list
            .filter((x) => typeof x === 'string')
            .map((x) => x.replace(/\s+/g, ' ').trim().slice(0, 40))
            .filter(Boolean)),
    ].slice(0, 30);
}
/** A list for the poster (a line-up of bands, the stalls, the times; 60 lines at most, a safety ceiling), from a list or a "|"/new-line separated string. */
function cleanLineup(v) {
    const list = Array.isArray(v) ? v : typeof v === 'string' ? v.split(/\n|\|/) : [];
    return list
        .filter((x) => typeof x === 'string')
        .map((x) => x.replace(/\s+/g, ' ').trim().slice(0, 60))
        .filter(Boolean)
        .slice(0, 60);
}
/** The areas HQ measured, made safe: inside the frame, a sensible size, at most 14. */
function cleanAreas(v, frame) {
    if (!Array.isArray(v))
        return [];
    const out = [];
    for (const a of v.slice(0, 14)) {
        const o = (a !== null && a !== void 0 ? a : {});
        const n = (k) => (typeof o[k] === 'number' && Number.isFinite(o[k]) ? Math.round(o[k]) : NaN);
        const [x, y, w, h] = [n('x'), n('y'), n('w'), n('h')];
        if ([x, y, w, h].some((z) => Number.isNaN(z)) || w < 20 || h < 12 || x < 0 || y < 0 || x + w > frame.w + 2 || y + h > frame.h + 2)
            continue;
        out.push({
            id: `A${out.length + 1}`,
            x,
            y,
            w,
            h,
            shape: o.shape === 'round' ? 'round' : 'box',
            colour: typeof o.colour === 'string' && /^#[0-9a-f]{6}$/i.test(o.colour) ? o.colour.toLowerCase() : '#888888',
            light: o.light === true,
        });
    }
    return out;
}
/** The lettering rule for measured areas: each group of words in one area, marked so HQ can fit it exactly. */
function areasRule(areas) {
    return `- Measured empty areas in the artwork (exact positions in these units, found by measuring the picture: trust them over your eyes): ${areas
        .map((a) => `${a.id} x=${a.x} y=${a.y} w=${a.w} h=${a.h} (${a.shape === 'round' ? 'round badge' : 'box or band'}, ${a.light ? 'light' : 'dark'} ${a.colour})`)
        .join('; ')}.
  Put each word, or each small group of words that belong together (the date and time, the place, the price, one selling point, the offer), in ONE of these areas, inside <g data-area="A1"> ... </g> (with that area's id), as a direct child of the <svg>, roughly centred in it. Dayli then sizes and centres each group to fit its area exactly, so a group never crosses into another area and never sits on an area's edge. Never put two groups in one area; fill the biggest areas first and leave only the smallest ones empty (an empty big box looks unfinished; a long band can hold the date or the place). The title goes in the biggest area near the top if one suits it; otherwise set it in a calm open part of the artwork without data-area. Words on a light area are dark; on a dark area, light. When fixing the poster later, keep each group's data-area.`;
}
/** The poster's parts for the lettering: which words are selling points, and the offer. */
function wordParts(f) {
    var _a, _b, _c;
    const lineup = ((_a = f.lineup) !== null && _a !== void 0 ? _a : []).map((x) => x.replace(/\s+/g, ' ').trim()).filter(Boolean);
    return {
        highlights: ((_b = f.highlights) !== null && _b !== void 0 ? _b : []).map((x) => x.replace(/\s+/g, ' ').trim()).filter(Boolean),
        offer: ((_c = f.offer) !== null && _c !== void 0 ? _c : '').replace(/\s+/g, ' ').trim(),
        ...(lineup.length ? { lineup } : {}),
    };
}
/** What words the poster will carry, in a line for the art brief (so it leaves room for them). */
function wordsPlan(f) {
    var _a, _b, _c;
    const n = ((_a = f.highlights) !== null && _a !== void 0 ? _a : []).filter(Boolean).length;
    return [
        'the title',
        f.when ? 'the date and time' : '',
        f.where ? 'the place' : '',
        f.price ? 'the price' : '',
        f.offer ? 'a special offer' : '',
        n ? `${n} short selling point${n > 1 ? 's' : ''} (for example "${((_b = f.highlights) !== null && _b !== void 0 ? _b : [])[0]}")` : '',
        n > 6 ? `(the ${n} selling points are set as a list, so they need a calm panel rather than boxes)` : '',
        ((_c = f.lineup) === null || _c === void 0 ? void 0 : _c.length) ? `a list of ${f.lineup.length} lines (a line-up, for example "${f.lineup[0]}"), which needs a tall calm panel or column` : '',
        f.extra ? 'a short extra line' : '',
    ]
        .filter(Boolean)
        .join(', ');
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
        opts.plan ? `\nThe art director's plan (follow it closely):\n${opts.plan.trim().slice(0, 2500)}` : '',
    ]
        .filter(Boolean)
        .join('\n');
}
/**
 * Step one: Haiku studies the sample like an art director and writes a plan
 * for the new poster, before any drawing (it copies the style far better than
 * going straight to code).
 */
const PLAN_PROMPT = (frame, words) => `You are an art director. Study the attached sample poster closely: this is the style the organiser wants. Plan a NEW poster in the same style, ${frame.w} x ${frame.h} units, with only these words: ${words.map((w) => `"${w}"`).join(', ')}.

Write the plan as short numbered lines, no more than 220 words:
1. Background: the texture or colours, exactly as in the sample (name kit backgrounds if one matches).
2. Hero picture: what it is, how big (share of the page), where.
3. Headline: which words, the font (from the list), size in units, how many stacked lines, colour, any outline/shadow, and how it sits with the hero (for example over it).
4. Each other line: font, size, colour, where (y range in units).
5. Decorations: only the kinds the sample really has (badges, stamps, stripes, borders...), where, and what words go in them.
6. Colours as #hex.
Match the sample's proportions: if its title fills half the page, so does yours. Don't add anything the sample doesn't have.${frame.qr ? ` Keep the QR square (x ${frame.qr.x}, y ${frame.qr.y}, ${frame.qr.size} wide) clear, with "SCAN TO BOOK" under it.` : ''}

${exports.KIT_GUIDE}`;
exports.PLAN_PROMPT = PLAN_PROMPT;
const CHECK_PROMPT = (words, opts = {}) => `You check event posters before they're printed. First read out every line of text you can actually read on the poster, exactly as it appears ("read"): leave out anything you can't read clearly in full, for example words partly behind the picture, lost against a busy area or too faint. Then list every real problem you can see: words hidden, covered, cut off, overlapping or hard to read (name the words, and where they are; small lines set over a busy part of the picture are a problem); poor contrast; anything off the page or awkwardly cropped; clumsy or unbalanced layout (big empty areas, crowding); no clear main title (the title must be by far the biggest words, everything else clearly smaller); fonts that don't suit the event (for example a Western font at a disco). The QR code at the bottom right (and its white square) is added by Dayli: never count it as a problem. Empty badges or stamp rings with nothing in them look unfinished: count those. The words that should be on it: ${[opts.paintedTitle, ...words].filter(Boolean).join(' | ')}.${opts.paintedTitle ? ` The title "${opts.paintedTitle}" is painted into the artwork: only count it as a problem if it is misspelt or hard to read; the other words are set on top and can be fixed.` : ''}${opts.hasSample ? " The SECOND image is the sample poster the organiser wants it to feel like: if the lettering looks clearly plainer or weaker than the sample's (flat, small, the wrong kind of letters), say how to change the lettering to match it." : ''} Reply with JSON only: {"read": ["each line of text you can read clearly"], "ok": true|false, "problems": ["short, specific, saying where it is"]}. Don't invent problems: if it's good, say ok with an empty list.`;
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
        // The organiser's own pictures: <image data-upload="owner/design/file">
        // with no link (HQ adds the picture when it draws). Any other image goes.
        .replace(/<\s*image\b([^>]*?)\/?>(\s*<\/\s*image\s*>)?/gi, (_m, attrs) => /\sdata-upload="[\w./-]+"/.test(attrs) && !/href|\son[a-z]+\s*=|url\(|javascript:/i.test(attrs) && !attrs.includes('..') ? `<image${attrs}/>` : '')
        .replace(/<\s*(script|foreignObject|iframe|object|embed|audio|video|a|set|animate|animateMotion|animateTransform|discard)\b[\s\S]*?(<\/\s*\1\s*>|\/>)/gi, '')
        .replace(/<\s*\/?\s*(script|foreignObject|iframe|object|embed|audio|video|a|set|animate|animateMotion|animateTransform|discard)\b[^>]*>/gi, '')
        .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
        .replace(/\s(xlink:)?href\s*=\s*("(?!#)[^"]*"|'(?!#)[^']*')/gi, '')
        .replace(/@import[^;]*;?/gi, '')
        .replace(/url\(\s*['"]?(?!#)[^)]*\)/gi, 'none')
        .replace(/javascript:/gi, '');
}
/**
 * An SVG HQ's browser can read (well-formed XML: tags closed in order, quoted
 * attributes, none twice, "&" only as an entity), with a stray "&" (as in
 * "Ales & Ciders", the usual slip) made "&amp;". null if it still isn't:
 * HQ won't draw it, so the words would vanish.
 */
function xmlSafe(svg) {
    const fixed = svg.replace(/&(?!(amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);)/g, '&amp;');
    return wellFormed(fixed) ? fixed : null;
}
function wellFormed(svg) {
    const s = svg.replace(/<!--[\s\S]*?-->/g, '').replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, '');
    const stack = [];
    let roots = 0;
    let at = 0;
    const tag = /<([^<>]*)>/g;
    for (let m = tag.exec(s); m; m = tag.exec(s)) {
        // Between tags: no stray "<" (a ">" is allowed in XML text).
        if (s.slice(at, m.index).includes('<'))
            return false;
        at = m.index + m[0].length;
        const inner = m[1];
        if (inner.startsWith('?') || inner.startsWith('!'))
            continue;
        const close = /^\/\s*([A-Za-z_][\w:.-]*)\s*$/.exec(inner);
        if (close) {
            if (stack.pop() !== close[1])
                return false;
            continue;
        }
        const open = /^([A-Za-z_][\w:.-]*)((?:\s+[A-Za-z_][\w:.-]*\s*=\s*(?:"[^"<]*"|'[^'<]*'))*)\s*(\/?)$/.exec(inner);
        if (!open)
            return false;
        const names = [...open[2].matchAll(/([A-Za-z_][\w:.-]*)\s*=/g)].map((a) => a[1]);
        if (new Set(names).size !== names.length)
            return false;
        if (!stack.length)
            roots++;
        if (!open[3])
            stack.push(open[1]);
    }
    if (s.slice(at).includes('<'))
        return false;
    return stack.length === 0 && roots === 1;
}
/** A saved poster's words HQ can't show (not well-formed, or a browser's parse error saved into it). */
function brokenSvg(svg) {
    return Boolean(svg) && (/parsererror/i.test(svg) || xmlSafe(svg) === null);
}
/** The organiser's own pictures in a poster (their storage paths). */
function uploadsIn(svg) {
    return [...svg.matchAll(/data-upload="([\w./-]+)"/g)].map((m) => m[1]);
}
/** Drops pictures that weren't in the poster before (an AI can't add any). */
function keepUploads(svg, before) {
    const allowed = new Set(uploadsIn(before));
    return svg.replace(/<image\b[^>]*\sdata-upload="([\w./-]+)"[^>]*\/>/g, (m, path) => (allowed.has(path) ? m : ''));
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
function lookProblems(reply, words = []) {
    const start = reply.indexOf('{');
    const end = reply.lastIndexOf('}');
    if (start < 0 || end < start)
        return [];
    try {
        const parsed = JSON.parse(reply.slice(start, end + 1));
        return [...unreadWords(parsed.read, words), ...problemList(parsed.problems, 8)];
    }
    catch {
        return [];
    }
}
/**
 * The words the checker couldn't read on the poster (hidden behind the
 * picture, lost on a busy patch): a line counts as read when most of its
 * words were read back. Only when the checker sent what it read.
 */
function unreadWords(read, words) {
    if (!Array.isArray(read) || !read.length)
        return [];
    const bits = (s) => s
        .toUpperCase()
        .replace(/[^\p{L}\p{N}£$€%]+/gu, ' ')
        .split(' ')
        .filter((x) => x.length > 1 || /\d/.test(x));
    const seen = new Set(read.filter((x) => typeof x === 'string').flatMap(bits));
    return words
        .filter((w) => {
        const want = bits(w);
        return want.length > 0 && want.filter((x) => seen.has(x)).length / want.length < 0.6;
    })
        .map((w) => `"${w}" can't be read clearly on the poster (hidden behind the picture or lost on a busy area): move it to a calm area or give it a solid band behind it`);
}
// --- posters with painted artwork (v3) ----------------------------------------------
//
// An image AI (Seedream) paints the artwork with no words, in the style of the
// sample; Haiku sets the real words on top as an SVG of lettering only.
/** The artwork's pixels for a frame: its shape, long side 2048 (Seedream paints it in under a minute). */
function artSize(frame) {
    const long = 2048;
    const r = frame.w / frame.h;
    const even = (n) => Math.max(1024, Math.round(n / 16) * 16);
    return r >= 1 ? { width: long, height: even(long / r) } : { width: even(long * r), height: long };
}
function shapeWord(frame) {
    const r = frame.w / frame.h;
    if (r > 1.6)
        return 'a very wide landscape banner';
    if (r > 1.1)
        return 'a landscape';
    if (r > 0.9)
        return 'a square';
    if (r < 0.5)
        return 'a very tall, narrow portrait banner';
    return 'a portrait';
}
/** Always added to what the image AI is asked for (artwork with no words). */
exports.ART_RULES = ' Absolutely no text, letters, numbers, words, logos, signatures or watermarks anywhere: every badge, stamp ring, banner, sign and label is blank. The artwork fills the whole image right to every edge: no border, no frame, no margin, no torn or ragged edges, no paper edge.';
/** The title painted into the artwork, as text the image AI can spell. */
function paintableTitle(title) {
    return title.replace(/["“”]/g, "'").replace(/\s+/g, ' ').trim().slice(0, 40);
}
/** What's always added to the image AI's prompt: no words, or only the title. */
function artRules(title) {
    if (!title)
        return exports.ART_RULES;
    return ` The ONLY text anywhere in the picture is the title "${paintableTitle(title)}", spelled exactly like that, once. No other letters, numbers, words, logos, signatures or watermarks: every other badge, sign and label is blank. The artwork fills the whole image right to every edge: no border, no frame, no margin, no torn or ragged edges, no paper edge.`;
}
exports.LAYOUTS = [
    {
        key: 'hero',
        art: 'ONE big hero picture that suits the event fills the middle of the poster (about half of it or more, never small), with depth: something glowing or textured behind it (light, bokeh, smoke, texture) and a few props in front or around it. The top fifth is calm enough for a big title, and the bottom quarter is darker and calm for the details.',
        words: 'The title is big across the top (it may overlap the hero on purpose); the details are grouped in the calm band at the bottom.',
    },
    {
        key: 'emblem',
        art: 'A big round emblem in the centre: a wide, EMPTY, plain-coloured ring band (for a curved title) around a hero picture inside it, with ornaments at its sides (laurels, wheat, stars or ribbons) and one blank ribbon banner across its lower part. A textured or illustrated background around it, with bunting or props at the edges. The bottom fifth is calm for the details.',
        words: 'The title curves round the top of the empty ring band (a <path> arc with <textPath>), in bold capitals that fill the band; a short word or the offer can go in the ribbon banner; the details sit in the calm area below the emblem.',
    },
    {
        key: 'type',
        art: 'A type-led poster: a bold graphic background (rich colour with a pattern, halftone, rays or texture) and smaller illustrated props round the edges and corners. The whole middle is open and calm for HUGE stacked lettering: no single big hero picture in the middle.',
        words: 'The title is the hero: huge, stacked over two to four lines across the middle, with the props framing it; the details neatly grouped below it.',
    },
    {
        key: 'photo',
        art: 'A full-bleed, atmospheric photographic scene of the event\'s setting and mood, with cinematic lighting (any people small, from behind or blurred, never recognisable). A strong dark gradient over the top third and the bottom third, calm for words.',
        words: 'The title is big in the top third; the details in the bottom third, in white or a bright accent colour with soft shadows.',
    },
    {
        key: 'split',
        art: 'A split design: an illustrated hero picture fills the top 60%, and the bottom 40% is a SOLID block of one bold colour from the picture, joined to it by a bold angled or wavy edge, with a prop or two breaking over the edge.',
        words: 'The title is huge on the join or at the top of the colour block; all the details are set neatly on the colour block.',
    },
];
/** For a poster with selling points: a hero and a set of empty boxes for them. */
exports.PANELS_LAYOUT = {
    key: 'panels',
    art: 'A hero picture in the upper half, with a glowing or textured background behind it. The lower half holds EMPTY rounded boxes in different bright colours (plain fills, nothing written in them), arranged like a lively info flyer: exactly one box for each selling point (no spare boxes), each big enough for two lines of bold words, plus one bigger starburst only if there is an offer, and a calm strip along the very bottom.',
    words: 'The title is big across the top or over the hero; each selling point in its own box (measure where the boxes are and fill them), the offer in the boldest box or starburst; the date, place and price in a strong strip above the boxes or along the bottom.',
};
/** The lettering's layout for a poster painted after a sample (kept for the check and later changes). */
exports.SAMPLE_LAYOUT_WORDS = "It follows a sample poster's layout: the title in the biggest empty area (a ring band goes on a <path> arc with <textPath>), and the other words in the artwork's empty banners, strips, boxes and badges, as a lively event flyer would.";
/** A layout for a poster with no sample: varied by `seed` (the design and its go), boxes when there are selling points. */
function pickLayout(seed, hasHighlights) {
    let h = 0;
    for (const c of seed)
        h = (h * 31 + c.charCodeAt(0)) >>> 0;
    if (hasHighlights && h % 2 === 0)
        return exports.PANELS_LAYOUT;
    return exports.LAYOUTS[h % exports.LAYOUTS.length];
}
/** Where a part sits, in words ("across the top", "lower left"). */
function partPlace(p) {
    const cx = p.x + p.w / 2;
    const cy = p.y + p.h / 2;
    const v = cy < 22 ? 'top' : cy < 42 ? 'upper' : cy < 60 ? 'middle' : cy < 80 ? 'lower' : 'bottom';
    if (p.w >= 70)
        return v === 'top' || v === 'bottom' ? `across the ${v}` : `across the ${v === 'middle' ? 'middle' : `${v} part`}`;
    const h = cx < 36 ? 'left' : cx > 64 ? 'right' : 'centre';
    if (v === 'middle')
        return h === 'centre' ? 'in the centre' : `middle ${h}`;
    return h === 'centre' ? `${v} centre` : `${v} ${h}`;
}
const r0 = (n) => Math.round(n);
const box = (p) => `x ${r0(p.x)}–${r0(p.x + p.w)}%, y ${r0(p.y)}–${r0(p.y + p.h)}%`;
const WORD_PARTS = new Set(['title', 'text']);
const POINT_HOLDERS = new Set(['box', 'badge']);
/**
 * A library layout as the art brief and lettering need it: the artwork's
 * parts (empty areas for the words, exactly one box per selling point, a
 * burst only for an offer), and where each kind of word goes.
 */
function libraryLayout(l, points, offer, listLines = 0) {
    var _a, _b;
    const shapes = l.parts.filter((p) => !WORD_PARTS.has(p.kind) && p.kind !== 'logos');
    const holders = shapes.filter((p) => POINT_HOLDERS.has(p.kind) && (p.words === 'highlight' || p.words === 'none' || !p.words));
    const describe = (p) => `${p.shape && p.shape !== 'rect' ? `${p.shape} ` : ''}${p.kind === 'picture' ? 'main picture' : p.kind}${p.colour ? ` (${p.colour})` : ''} ${partPlace(p)}, about ${r0(p.w)}% wide and ${r0(p.h)}% tall`;
    const bg = [l.background.kind, ...((_a = l.background.colours) !== null && _a !== void 0 ? _a : [])].filter(Boolean).join(', ');
    const spaces = l.parts.filter((p) => WORD_PARTS.has(p.kind));
    const art = [
        `Follow this layout ("${l.name}"): ${l.brief}`,
        bg ? `Background: ${bg}.` : '',
        // The boxes for selling points are counted for this event (below), not copied.
        shapes.some((p) => !holders.includes(p)) ? `Its parts: ${shapes.filter((p) => !holders.includes(p)).map(describe).join('; ')}.` : '',
        spaces.length ? `Keep these areas calm and plain for the words: ${spaces.map((p) => `${p.words && p.words !== 'none' ? p.words : 'words'} ${partPlace(p)} (${box(p)})`).join('; ')}.` : '',
        holders.length || points
            ? points
                ? `Paint exactly ${points} EMPTY box${points > 1 ? 'es or badges' : ' or badge'} for selling points (no more, no fewer), each big enough for two lines of bold words${holders.length ? `, where this layout has its boxes (${[...new Set(holders.map(partPlace))].join(', ')}), in its shapes and colours (${[...new Set(holders.map((p) => [p.shape, p.colour].filter(Boolean).join(' ')))].filter(Boolean).join(', ')})` : ''}.`
                : 'Leave out any boxes or badges meant for selling points.'
            : '',
        offer ? 'Include one bold starburst, badge or ribbon, empty, for a special offer.' : 'No starburst or offer badge.',
        logoSpot(l.parts) ? `Keep a calm, plain strip for their logos ${partPlace(logoSpot(l.parts))} (${box(logoSpot(l.parts))}), empty.` : '',
        listLines ? `Keep one tall, calm, plain panel or column (about ${Math.min(45, 10 + listLines * 3)}% of the poster's height) for a list of ${listLines} lines.` : '',
        "Only paint the areas this poster's words will fill: the title area, a calm area for the date, place and price, the selling-point boxes and the offer badge as said. Leave out everything else the original had for words this poster doesn't need (rows of pills or tabs, lists, extra panels or boxes, sponsor logos): use that space for the background, the main picture or decoration, never for empty shapes.",
        'Every area for words is EMPTY plain colour: nothing written anywhere. The colours may change to suit this event.',
    ]
        .filter(Boolean)
        .join(' ');
    const groups = new Map();
    for (const p of l.parts) {
        const k = p.words && p.words !== 'none' ? p.words : '';
        if (!k || p.kind === 'logos')
            continue;
        groups.set(k, [...((_b = groups.get(k)) !== null && _b !== void 0 ? _b : []), p]);
    }
    const words = [
        `It follows the "${l.name}" layout.`,
        ...Array.from(groups, ([k, ps]) => `${k === 'highlight' ? 'Selling points' : k === 'small print' ? 'Small print' : k[0].toUpperCase() + k.slice(1)}: ${ps.map((p) => `${partPlace(p)} (${box(p)})`).join(' and ')}.`),
        logoSpot(l.parts) ? `Their logos (and any sponsors' logos): side by side in the logo strip ${partPlace(logoSpot(l.parts))} (${box(logoSpot(l.parts))}).` : '',
        'Positions are percent of the poster: match them to where the artwork actually put each area, and fill every empty box, banner and badge. Set the words straight into the box the artwork painted: never draw a second box, frame or background of your own over or beside a painted one. Each word goes in once: never repeat the date, place or price to fill a spare box (give it a selling point, or leave it plain), and keep everything clear of the QR code.',
    ]
        .filter(Boolean)
        .join(' ');
    return { key: `lib:${l.id}`, art, words };
}
exports.LAYOUT_LEVELS = ['light', 'medium', 'busy'];
/** Its lines of writing (the words in a box or badge are their own text part). */
function layoutLoad(l) {
    var _a;
    let n = 0;
    for (const p of l.parts)
        if (p.kind === 'title' || p.kind === 'text')
            n += Math.min(8, Math.max(1, Math.round((_a = p.lines) !== null && _a !== void 0 ? _a : 1)));
    return n;
}
/** Light (up to 10 lines), medium (11 to 15) or busy (16 or more): about a third of the library each. */
function layoutLevel(l) {
    const n = layoutLoad(l);
    return n <= 10 ? 'light' : n <= 15 ? 'medium' : 'busy';
}
/** A line about a layout, for Dayli Designer to choose from. */
function layoutLine(l) {
    var _a;
    const room = [
        `${(_a = l.fits.highlights) !== null && _a !== void 0 ? _a : 0} selling-point boxes`,
        l.fits.offer ? 'offer badge' : '',
        l.fits.lineup ? 'line-up list' : '',
        l.fits.photo ? 'photo-led' : '',
    ].filter(Boolean);
    return `${l.id} | ${layoutLevel(l)} | ${l.family} | ${l.name} | ${l.mood.join(', ')} | suits ${l.suits.join(', ')} | ${room.join(', ')}`;
}
/** Dayli Designer picks six layouts for this event from the library: two of each level. */
const LAYOUT_PICK_PROMPT = (info, lines) => `An organiser is making a poster for their event. What they have told Dayli:
${info}

Choose 6 layouts below for THIS event: exactly 2 "light" (not much information on them), 2 "medium" and 2 "busy" (lots of information), so they can choose how much the poster says. In each level, choose the two that:
- suit the kind of event, its audience and its feel (and any look they asked for);
- have room for what they gave where the level allows: selling-point boxes for their highlights, an offer badge if they have an offer, a line-up list only if they listed acts, and a photo-led layout if their own photo will be the artwork;
- are different from each other (different families and arrangements).
Then say which ONE of the six you would choose for them ("top"): the one whose amount of information best fits what they have to say.

The layouts (id | level | family | name | mood | suits | room for):
${lines.join('\n')}

Reply with JSON only: {"picks": [{"id": "the id", "why": "why it suits their event, under 12 words, said to them"}], "top": "the id of your choice"}`;
exports.LAYOUT_PICK_PROMPT = LAYOUT_PICK_PROMPT;
/** Dayli Designer picks eight designs that suit the event, from those that fit what goes on it (best fit first). */
const DESIGN_PICK_PROMPT = (info, lines) => `An organiser is making a poster for their event. What they have told Dayli:
${info}

The layouts below already fit what goes on their poster (best fit first): each will get exactly one box per selling point, their list, offer and logos. Choose the 8 that would make the best poster for THIS event, best first:
- they suit the kind of event, its audience and its feel (and any look and colours they chose);
- a photo-led layout if their own photo will be the artwork;
- the eight are different from each other: no more than 2 from one family, and different arrangements, so it is a real choice.
Then say which ONE you would choose for them ("top").

The layouts (id | level | family | name | mood | suits | room for):
${lines.join('\n')}

Reply with JSON only: {"picks": [{"id": "the id", "why": "why it suits their event, under 12 words, said to them"}], "top": "the id of your choice"}`;
exports.DESIGN_PICK_PROMPT = DESIGN_PICK_PROMPT;
/** The level for how much goes on the poster: its items (title, when, where, price, each selling point, the offer, the extra line). */
function levelForWords(n) {
    return n <= 5 ? 'light' : n <= 8 ? 'medium' : 'busy';
}
/** Boxes for selling points, at most; past this they're one list. */
exports.MAX_POINT_BOXES = 6;
const HOLDER_KINDS = new Set(['box', 'badge', 'banner', 'burst', 'shape']);
const inside = (r, x, y) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
const centre = (r) => ({ cx: r.x + r.w / 2, cy: r.y + r.h / 2 });
const area = (r) => r.w * r.h;
const overlaps = (a, b, m = 0) => a.x < b.x + b.w + m && a.x + a.w + m > b.x && a.y < b.y + b.h + m && a.y + a.h + m > b.y;
const clampPct = (n) => Math.round(Math.max(0, Math.min(100, n)) * 10) / 10;
/** A part's plain backing (a box or badge with no words of its own) behind `r`, not much bigger than it. */
function holderOf(parts, r, skip) {
    const { cx, cy } = centre(r);
    return parts.find((p) => !skip.has(p) && HOLDER_KINDS.has(p.kind) && (!p.words || p.words === 'none') && inside(p, cx, cy) && area(p) <= area(r) * 5 && area(p) < 1500);
}
/** The layout's places for selling points, in reading order (top to bottom, left to right). */
function pointUnits(parts) {
    const marked = parts.filter((p) => p.words === 'highlight' && p.kind !== 'logos');
    const holders = marked.filter((p) => HOLDER_KINDS.has(p.kind));
    const used = new Set();
    const units = [];
    for (const h of holders) {
        used.add(h);
        units.push({ parts: [h], rect: h });
    }
    for (const t of marked.filter((p) => !HOLDER_KINDS.has(p.kind))) {
        const { cx, cy } = centre(t);
        const mine = units.find((u) => inside(u.rect, cx, cy));
        if (mine) {
            mine.parts.push(t);
            continue;
        }
        const h = holderOf(parts, t, used);
        if (h)
            used.add(h);
        units.push({ parts: h ? [h, t] : [t], rect: h !== null && h !== void 0 ? h : t });
    }
    return units.sort((a, b) => a.rect.y - b.rect.y || a.rect.x - b.rect.x);
}
/** Units side by side (the same height on the poster): rows, each left to right. */
function rowsOf(units) {
    const rows = [];
    for (const u of units) {
        const cy = centre(u.rect).cy;
        const row = rows.find((r) => Math.abs(centre(r[0].rect).cy - cy) < Math.max(3, u.rect.h / 2));
        if (row)
            row.push(u);
        else
            rows.push([u]);
    }
    for (const r of rows)
        r.sort((a, b) => a.rect.x - b.rect.x);
    return rows;
}
/** A unit moved and sized to `to` (its words keep their place inside its box). */
function moveUnit(u, to) {
    const from = u.rect;
    const sx = from.w ? to.w / from.w : 1;
    const sy = from.h ? to.h / from.h : 1;
    return u.parts.map((p) => ({
        ...p,
        x: clampPct(to.x + (p.x - from.x) * sx),
        y: clampPct(to.y + (p.y - from.y) * sy),
        w: clampPct(p.w * sx),
        h: clampPct(p.h * sy),
    }));
}
/** `n` places across a row's width, the same gap between them as before. */
function spread(row, n) {
    const left = Math.min(...row.map((u) => u.rect.x));
    const right = Math.max(...row.map((u) => u.rect.x + u.rect.w));
    const gaps = row.slice(1).map((u, i) => u.rect.x - (row[i].rect.x + row[i].rect.w));
    const gap = gaps.length ? Math.max(1, gaps.reduce((a, b) => a + b, 0) / gaps.length) : 2;
    const y = Math.min(...row.map((u) => u.rect.y));
    const h = Math.max(...row.map((u) => u.rect.h));
    const w = (right - left - gap * (n - 1)) / n;
    return Array.from({ length: n }, (_, i) => ({ x: left + i * (w + gap), y, w, h }));
}
/** The parts words or pictures sit in: what new boxes must keep clear of (not the background shapes). */
function obstacles(parts) {
    const words = parts.filter((p) => p.kind === 'title' || p.kind === 'text');
    return parts.filter((p) => {
        if (p.kind === 'title' || p.kind === 'text' || p.kind === 'logos')
            return true;
        if (p.kind === 'picture')
            return area(p) < 4500;
        if (!['box', 'badge', 'burst', 'ring', 'banner'].includes(p.kind))
            return false;
        // A panel with nothing written in it is room for words; a small badge is in the way.
        return area(p) < 600 || (area(p) < 2500 && words.some((t) => inside(p, centre(t).cx, centre(t).cy)));
    });
}
/** Where HQ puts the QR code (percent of the poster): nothing new goes there. */
exports.QR_CORNER = { x: 70, y: 76, w: 30, h: 24 };
/**
 * Said to the painter itself (not left to the art brief, which can drop it):
 * the QR corner stays plain background, so no box or badge is painted where
 * the QR code then covers it.
 */
exports.QR_CLEAR = 'IMPORTANT: the bottom-right corner (the right 30% of the bottom quarter) is plain, calm background only: no boxes, badges, panels, bands, text areas or busy picture there, because a QR code is added there afterwards. Fit every box and badge to the left of it or above it.';
/** A clear place `w` × `h` on the poster (inside its margins), near the bottom, top or anywhere. */
function freeSpot(parts, w, h, prefer = 'bottom') {
    // The bottom-right corner is the QR code's.
    const busy = [...obstacles(parts), exports.QR_CORNER];
    const ys = [];
    for (let y = 4; y <= 96 - h; y += 1)
        ys.push(y);
    if (prefer === 'bottom')
        ys.reverse();
    const xs = prefer === 'right' ? [94 - w, 50 - w / 2, 6] : [50 - w / 2, 6, 94 - w];
    for (const y of ys)
        for (const x of xs) {
            const r = { x, y, w, h };
            if (x >= 3 && !busy.some((b) => overlaps(r, b, 1)))
                return r;
        }
    return null;
}
/** A colour from the layout's own boxes (else its background), for parts it didn't have. */
function accentOf(l) {
    var _a, _b, _c, _d, _e;
    const shape = l.parts.find((p) => HOLDER_KINDS.has(p.kind) && p.colour && area(p) < 2500);
    return (_e = (_c = (_a = shape === null || shape === void 0 ? void 0 : shape.colour) !== null && _a !== void 0 ? _a : (_b = l.background.colours) === null || _b === void 0 ? void 0 : _b[1]) !== null && _c !== void 0 ? _c : (_d = l.background.colours) === null || _d === void 0 ? void 0 : _d[0]) !== null && _e !== void 0 ? _e : '#c8862f';
}
/** Its plain logo strips (not a row of band logos for a line-up). */
const logoStrips = (parts) => parts.filter((p) => p.kind === 'logos' && (!p.words || p.words === 'none'));
const offerParts = (parts) => parts.filter((p) => p.words === 'offer' || (p.kind === 'burst' && (!p.words || p.words === 'none')));
/**
 * The layout made to fit this poster: one box for each selling point (spare
 * boxes taken out and the rest spread across the space; more added in the
 * same style when they have more), no line-up, offer or logo strip it won't
 * use, and those added where there's room when it has none. Pure: the same
 * fitted layout is sketched in HQ and followed by the art brief and lettering.
 */
function fitLayout(l, want) {
    var _a, _b, _c, _d;
    let parts = l.parts.map((p) => ({ ...p }));
    const points = want.points > exports.MAX_POINT_BOXES ? 0 : want.points;
    const listLines = want.lineup + (want.points > exports.MAX_POINT_BOXES ? want.points : 0);
    const accent = accentOf(l);
    const drop = (gone) => {
        parts = parts.filter((p) => !gone.has(p));
    };
    const place = (u, to) => {
        const moved = moveUnit(u, to);
        parts = parts.map((p) => { var _a; return (_a = moved[u.parts.indexOf(p)]) !== null && _a !== void 0 ? _a : p; });
    };
    // First take out what this poster won't use, so its space is free for what it will.
    const units = pointUnits(parts);
    if (points < units.length) {
        const keep = units.slice(0, points);
        drop(new Set(units.slice(points).flatMap((u) => u.parts)));
        // In a row that lost some, the rest share its width.
        for (const row of rowsOf(units)) {
            const kept = row.filter((u) => keep.includes(u));
            if (!kept.length || kept.length === row.length)
                continue;
            const to = spread(row, kept.length);
            kept.forEach((u, i) => place(u, to[i]));
        }
    }
    const lists = parts.filter((p) => p.words === 'lineup');
    if (!listLines)
        drop(new Set(lists));
    const offers = offerParts(parts);
    if (!want.offer) {
        const gone = new Set(offers);
        for (const o of offers.filter((p) => p.kind === 'text')) {
            const h = holderOf(parts, o, gone);
            if (h)
                gone.add(h);
        }
        drop(gone);
    }
    const strips = logoStrips(parts);
    if (!want.logos)
        drop(new Set(strips));
    else if (strips.length > 1) {
        const keep = strips.reduce((a, b) => (b.y + b.h / 2 > a.y + a.h / 2 ? b : a));
        drop(new Set(strips.filter((p) => p !== keep)));
    }
    // Then add what it needs. Selling points: more places in the layout's own rows (up to four across), then new rows like them.
    if (points > units.length && units.length) {
        let extra = points - units.length;
        const rows = rowsOf(units);
        for (const row of [...rows].reverse()) {
            if (!extra)
                break;
            const width = Math.max(...row.map((u) => u.rect.x + u.rect.w)) - Math.min(...row.map((u) => u.rect.x));
            const most = Math.max(row.length, Math.min(4, Math.floor(width / 18)));
            const across = Math.min(most, row.length + extra);
            if (across <= row.length)
                continue;
            const to = spread(row, across);
            const model = row[row.length - 1];
            row.forEach((u, i) => place(u, to[i]));
            for (let i = row.length; i < across; i++)
                parts.push(...moveUnit(model, to[i]));
            extra -= across - row.length;
        }
        const last = rows[rows.length - 1];
        const model = last[last.length - 1];
        const rowW = Math.max(...last.map((u) => u.rect.x + u.rect.w)) - Math.min(...last.map((u) => u.rect.x));
        const perRow = Math.max(1, Math.min(4, Math.floor(rowW / 18)));
        while (extra > 0) {
            const n = Math.min(extra, perRow);
            const spot = freeSpot(parts, Math.min(88, rowW), model.rect.h, 'bottom');
            if (!spot)
                break;
            const bw = (spot.w - 2 * (n - 1)) / n;
            for (let i = 0; i < n; i++)
                parts.push(...moveUnit(model, { x: spot.x + i * (bw + 2), y: spot.y, w: bw, h: model.rect.h }));
            extra -= n;
        }
    }
    else if (points > units.length) {
        // No boxes at all: a row (or two) of them where there's room.
        const across = points <= 3 ? points : Math.ceil(points / 2);
        const rows = Math.ceil(points / across);
        const spot = (_a = freeSpot(parts, 84, rows * 8 + (rows - 1) * 2, 'bottom')) !== null && _a !== void 0 ? _a : freeSpot(parts, 84, rows * 6.5 + (rows - 1) * 1.5, 'top');
        if (spot) {
            const bh = (spot.h - (rows - 1) * 1.5) / rows;
            const bw = (spot.w - (across - 1) * 2) / across;
            for (let i = 0; i < points; i++) {
                const r = Math.floor(i / across);
                const inRow = Math.min(across, points - r * across);
                const x = spot.x + (spot.w - (inRow * bw + (inRow - 1) * 2)) / 2 + (i % across) * (bw + 2);
                const y = spot.y + r * (bh + 1.5);
                parts.push({ kind: 'box', x: clampPct(x), y: clampPct(y), w: clampPct(bw), h: clampPct(bh), shape: 'rounded', colour: accent, words: 'none', lines: 1 });
                parts.push({ kind: 'text', x: clampPct(x + bw * 0.1), y: clampPct(y + bh * 0.2), w: clampPct(bw * 0.8), h: clampPct(bh * 0.6), shape: 'rect', words: 'highlight', lines: 2 });
            }
        }
    }
    // A list to set (a line-up): its lines, in the layout's list or a panel added.
    if (listLines && lists.length) {
        const main = lists.reduce((a, b) => (area(b) > area(a) ? b : a));
        main.lines = Math.min(8, Math.max((_b = main.lines) !== null && _b !== void 0 ? _b : 1, listLines));
    }
    else if (listLines) {
        const h = Math.min(36, 4 + listLines * 3);
        const spot = (_c = freeSpot(parts, 70, h, 'bottom')) !== null && _c !== void 0 ? _c : freeSpot(parts, 70, Math.min(h, 18), 'top');
        if (spot)
            parts.push({ kind: 'text', ...spot, shape: 'rect', words: 'lineup', lines: Math.min(8, listLines) });
    }
    // The offer: a starburst where there's room, if the layout had none.
    if (want.offer && !offers.length) {
        const spot = freeSpot(parts, 22, 15, 'right');
        if (spot) {
            parts.push({ kind: 'burst', ...spot, shape: 'star', colour: accent, words: 'none', lines: 1 });
            parts.push({ kind: 'text', x: clampPct(spot.x + 4), y: clampPct(spot.y + 4), w: 14, h: 7, shape: 'rect', words: 'offer', lines: 2 });
        }
    }
    // Their logos: in the layout's logo strip, or a strip added.
    if (want.logos) {
        const strip = logoStrips(parts)[0];
        if (strip)
            strip.count = Math.min(6, want.logos);
        else {
            const w = Math.min(70, 14 + want.logos * 12);
            const spot = (_d = freeSpot(parts, w, 6, 'bottom')) !== null && _d !== void 0 ? _d : freeSpot(parts, w, 6, 'top');
            if (spot)
                parts.push({ kind: 'logos', ...spot, shape: 'rect', words: 'none', lines: 1, count: Math.min(6, want.logos) });
        }
    }
    return { ...l, parts };
}
/** Their logo strip on a fitted layout, if it has one. */
function logoSpot(parts) {
    return logoStrips(parts)[0];
}
const LEVEL_INDEX = { light: 0, medium: 1, busy: 2 };
/** How many things go on the poster: the title, when and where, each selling point, the offer, the extra line and the list (two lines count as one). */
function wantItems(want) {
    return 3 + Math.min(want.points, exports.MAX_POINT_BOXES) + (want.offer ? 1 : 0) + (want.extra ? 1 : 0) + Math.ceil((want.lineup + (want.points > exports.MAX_POINT_BOXES ? want.points : 0)) / 2);
}
/**
 * How far a layout is from what goes on this poster (0 is a perfect fit):
 * boxes to take out or add for the selling points, a list with nowhere to go
 * (or a list it won't use), an offer, their photo and logos, and whether it
 * carries about as much information as they have.
 */
function fitScore(l, want) {
    const units = pointUnits(l.parts).length;
    const points = want.points > exports.MAX_POINT_BOXES ? 0 : want.points;
    const listLines = want.lineup + (want.points > exports.MAX_POINT_BOXES ? want.points : 0);
    let s = 0;
    // Changes to make: boxes out or in, a list or offer it won't use.
    s += units > points ? (units - points) * 0.6 : (points - units) * (units ? 0.6 : 0.8);
    const lists = l.parts.some((p) => p.words === 'lineup');
    if (!listLines && lists)
        s += 1.2;
    const offer = offerParts(l.parts).length > 0;
    if (!want.offer && offer)
        s += 0.4;
    const strips = logoStrips(l.parts).length > 0;
    if (want.logos && strips)
        s -= 0.3;
    else if (!want.logos && strips)
        s += 0.3;
    if (want.photo && !l.fits.photo)
        s += 2;
    // What there was no room for, even after fitting.
    const fitted = fitLayout(l, want).parts;
    if (pointUnits(fitted).length < points)
        s += 3;
    if (listLines && !fitted.some((p) => p.words === 'lineup'))
        s += 3;
    if (want.offer && !offerParts(fitted).length)
        s += 1;
    if (want.logos && !logoStrips(fitted).length)
        s += 1;
    s += Math.abs(LEVEL_INDEX[levelForWords(wantItems(want))] - LEVEL_INDEX[layoutLevel(l)]);
    return Math.round(s * 10) / 10;
}
/** The words two lists share (four letters or more). */
function shared(a, b) {
    var _a;
    let n = 0;
    for (const t of new Set((_a = a.toLowerCase().match(/[a-z]{4,}/g)) !== null && _a !== void 0 ? _a : []))
        if (b.has(t))
            n++;
    return n;
}
/** The library, best fit first: what goes on the poster, then how well it suits the event (its words). */
function layoutsByFit(ls, info, want) {
    var _a;
    const words = new Set((_a = info.toLowerCase().match(/[a-z]{4,}/g)) !== null && _a !== void 0 ? _a : []);
    return ls
        .map((l) => ({ l, s: fitScore(l, want) - Math.min(3, shared(l.suits.join(' '), words)) * 0.5 }))
        .sort((a, b) => a.s - b.s || a.l.id.localeCompare(b.l.id))
        .map((x) => x.l);
}
/** Designs to show at once. */
exports.DESIGNS_SHOWN = 8;
/**
 * Eight designs: Dayli Designer's picks first, topped up from `ranked`, no
 * more than two from one family so it's a real choice, and its choice.
 */
function eightDesigns(candidates, picks, ranked, top) {
    var _a, _b;
    const out = [];
    const room = (l, most) => out.length < exports.DESIGNS_SHOWN && !out.some((o) => o.layout.id === l.id) && out.filter((o) => o.layout.family === l.family).length < most;
    for (const p of picks) {
        const l = candidates.find((x) => x.id === p.id);
        if (l && room(l, 2))
            out.push({ layout: l, why: p.why });
    }
    const rest = ranked.filter((l) => candidates.includes(l));
    for (const most of [1, 2, exports.DESIGNS_SHOWN])
        for (const l of rest)
            if (room(l, most))
                out.push({ layout: l, why: '' });
    return { layouts: out, top: out.some((o) => o.layout.id === top) ? top : ((_b = (_a = out[0]) === null || _a === void 0 ? void 0 : _a.layout.id) !== null && _b !== void 0 ? _b : '') };
}
/**
 * "More like this": the layouts closest to `like` (its family, mood, background
 * and the events it suits) that still fit what goes on the poster, leaving out
 * those already shown. Free and instant (no AI).
 */
function moreLike(library, like, want, shown, n = exports.DESIGNS_SHOWN - 1) {
    var _a;
    const suits = new Set((_a = like.suits.join(' ').toLowerCase().match(/[a-z]{4,}/g)) !== null && _a !== void 0 ? _a : []);
    const score = (l) => (l.family === like.family ? 3 : 0) +
        l.mood.filter((m) => like.mood.includes(m)).length +
        (l.background.kind && l.background.kind === like.background.kind ? 1 : 0) +
        Math.min(3, shared(l.suits.join(' '), suits)) * 0.5 -
        fitScore(l, want) * 0.7;
    return library
        .filter((l) => l.id !== like.id && !shown.includes(l.id))
        .map((l) => ({ l, s: score(l) }))
        .sort((a, b) => b.s - a.s || a.l.id.localeCompare(b.l.id))
        .slice(0, n)
        .map((x) => x.l);
}
/**
 * The feels an organiser can tap ("How should it feel?"), and what each
 * means: the example posters are tagged with these (style.vibes), so the
 * pairs can show posters with the feel they want.
 */
exports.FEELS = {
    family: { label: 'Playful', means: 'bright, playful, cartoon-like and friendly' },
    punk: { label: 'Gritty', means: 'dark, gritty, loud and rebellious' },
    wine: { label: 'Elegant', means: 'elegant, classy, calm and minimal' },
    disco: { label: 'Retro', means: 'retro, groovy, fun, with warm 70s colours' },
    modern: { label: 'Clean', means: 'clean, modern, bold typography with lots of space' },
    fete: { label: 'Cosy', means: 'cosy, hand-drawn, warm and homely' },
    techno: { label: 'Neon', means: 'neon, high-energy, futuristic' },
    vintage: { label: 'Vintage', means: 'vintage, old-fashioned, letterpress and heritage' },
};
/**
 * What they like, from the example posters they chose over others ("Which do
 * you prefer?"), looking at the posters themselves (shown above the text,
 * picked first, then passed over): the vibe first.
 */
const TASTE_LOOK_PROMPT = (info, feel, picked, passed) => `An organiser is making a poster. What they have told Dayli:
${info}
${feel ? `They said it should feel: ${feel}.\n` : ''}
To find the look they like, they were shown pairs of real posters and picked one from each pair. Above are the ${picked} posters they PICKED, then the ${passed} they passed over.
Look at the pictures. Work out the VIBE their picks share that the others don't: the feeling (for example playful, gritty, elegant, cosy, retro-fun, high-energy, calm), then the colours, the kind of artwork and lettering, how busy it is and the era. Where their picks disagree, say it doesn't matter to them.${feel ? ' Keep to the feel they asked for, refined by their picks.' : ''} Describe the look and feel only, never the words, names or subjects on the posters.
Reply with JSON only:
{"summary": "one or two short, friendly sentences said to them, starting 'You like', in plain words, leading with the vibe",
 "vibe": "the vibe in 3 to 6 words",
 "look": "the style in 2 to 4 words",
 "style": "one or two sentences for the designer painting their poster: the vibe first, then technique, colours, lettering and composition, for THIS event",
 "colour": "bright" | "muted" | "dark" | "any",
 "amount": "little" | "some" | "lots" | "any"}`;
exports.TASTE_LOOK_PROMPT = TASTE_LOOK_PROMPT;
/** What someone likes, from the example posters they chose over others ("Which do you prefer?"). */
const TASTE_PROMPT = (info, chosen, passed) => `An organiser is making a poster. What they have told Dayli:
${info}

To find the style they like, they were shown pairs of real posters and picked one from each pair.
The posters they PICKED (their styles): ${JSON.stringify(chosen)}
The posters they passed over: ${JSON.stringify(passed)}

Work out what their picks have in common that the others don't: the colours (bright, muted or dark), the kind of artwork (illustration, photo, bold lettering, flat graphic, collage), whether the picture or the lettering leads, how busy it is, the era and the mood. Where their picks disagree, say it doesn't matter to them.
Reply with JSON only:
{"summary": "one or two short, friendly sentences said to them, starting 'You like', in plain words (no jargon)",
 "look": "the style in 2 to 4 words, e.g. 'bright cartoon illustration'",
 "style": "one or two sentences for the designer painting their poster: technique, colours, lettering, composition and mood, for THIS event",
 "colour": "bright" | "muted" | "dark" | "any",
 "amount": "little" | "some" | "lots" | "any"}`;
exports.TASTE_PROMPT = TASTE_PROMPT;
/** Haiku's reply to TASTE_PROMPT, made safe ("" when it couldn't be read). */
function tasteFrom(reply) {
    const none = { summary: '', look: '', style: '', colour: 'any', amount: 'any' };
    const start = reply.indexOf('{');
    const end = reply.lastIndexOf('}');
    if (start < 0 || end < start)
        return none;
    try {
        const v = JSON.parse(reply.slice(start, end + 1));
        const text = (x, max) => (typeof x === 'string' ? x.replace(/\s+/g, ' ').trim().slice(0, max) : '');
        const one = (x, ok) => (typeof x === 'string' && ok.includes(x) ? x : 'any');
        return {
            summary: text(v.summary, 300),
            look: text(v.look, 40),
            style: text(v.style, 400),
            colour: one(v.colour, ['bright', 'muted', 'dark']),
            amount: one(v.amount, ['little', 'some', 'lots']),
            vibe: text(v.vibe, 60),
        };
    }
    catch {
        return none;
    }
}
/**
 * What they like, worked out from the styles of the posters they picked
 * (when Haiku's answer couldn't be read): what most of their picks share.
 */
function tasteFallback(chosen, feel = '') {
    var _a;
    const most = (key) => {
        var _a;
        const counts = new Map();
        for (const c of chosen)
            if (c[key])
                counts.set(c[key], ((_a = counts.get(c[key])) !== null && _a !== void 0 ? _a : 0) + 1);
        const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
        return top && top[1] * 2 > chosen.length ? top[0] : '';
    };
    const colour = most('colour');
    const style = most('style');
    const lead = most('lead');
    const amount = most('amount');
    const COLOUR = { bright: 'bright, colourful', muted: 'soft, muted', dark: 'dark, moody' };
    const STYLE = { illustration: 'illustrated', photo: 'photo-led', type: 'lettering-led', graphic: 'bold graphic', collage: 'collage-style' };
    const LEAD = { picture: 'with one big picture first', lettering: 'where the words lead' };
    const AMOUNT = { little: 'not much text', some: 'a fair bit of information', lots: 'lots of information' };
    const felt = exports.FEELS[feel];
    if (!colour && !style && !lead && !felt)
        return { summary: '', look: '', style: '', colour: 'any', amount: 'any' };
    const what = [COLOUR[colour], STYLE[style]].filter(Boolean).join(' ');
    const summary = felt
        ? `You like posters that feel ${felt.means}${what ? `, ${what}` : ''}${lead ? ' ' + LEAD[lead] : ''}.`
        : `You like ${what || 'eye-catching'} posters${lead ? ' ' + LEAD[lead] : ''}${amount ? `, with ${AMOUNT[amount]}` : ''}.`;
    const looks = chosen
        .filter((c) => (!colour || c.colour === colour) && (!style || c.style === style) && c.look)
        .slice(0, 2)
        .map((c) => c.look);
    return {
        summary,
        look: [colour, (_a = STYLE[style]) !== null && _a !== void 0 ? _a : ''].filter(Boolean).join(' ').slice(0, 40),
        style: [summary.replace(/^You like /, 'They like '), ...looks].join(' ').slice(0, 400),
        colour: colour || 'any',
        amount: amount || 'any',
        vibe: felt ? felt.means : '',
    };
}
/** Haiku notes an example poster's style once (an organiser's own, when Dayli is allowed to show it). */
exports.EXAMPLE_STYLE_PROMPT = `You describe the visual style of an event poster so an app can learn what style a person prefers when they choose between posters. Describe only the look, never the words, names or people on it.
Reply with JSON only:
{"colour": "bright" | "muted" | "dark",
 "style": "illustration" | "photo" | "type" | "graphic" | "collage",
 "lead": "picture" | "lettering",
 "amount": "little" | "some" | "lots",
 "era": "modern" | "retro" | "vintage",
 "mood": ["2 or 3 words"],
 "colours": ["#rrggbb", "its 3 or 4 main colours"],
 "look": "one sentence on its style for a designer: technique, colours, lettering, composition",
 "vibe": "its vibe in 3 to 6 words",
 "vibes": ["up to 2 of these feels it suits, best first, or none: ${Object.entries(exports.FEELS)
    .map(([k, f]) => `${k} (${f.means})`)
    .join('; ')}"]}
colour: bright = saturated and cheerful; muted = soft, pale or earthy; dark = mostly dark. style: graphic = flat shapes or patterns; type = lettering is the design. lead: what grabs attention first. amount: how much writing it carries.`;
/** Haiku's reply to EXAMPLE_STYLE_PROMPT, made safe (null when it couldn't be read). */
function exampleStyleFrom(reply) {
    const start = reply.indexOf('{');
    const end = reply.lastIndexOf('}');
    if (start < 0 || end < start)
        return null;
    try {
        const v = JSON.parse(reply.slice(start, end + 1));
        const one = (x, ok) => (typeof x === 'string' && ok.includes(x) ? x : undefined);
        const words = (x, n, max) => Array.isArray(x)
            ? x
                .filter((w) => typeof w === 'string')
                .map((w) => w.trim().slice(0, max))
                .filter(Boolean)
                .slice(0, n)
            : [];
        const style = {
            colour: one(v.colour, ['bright', 'muted', 'dark']),
            style: one(v.style, ['illustration', 'photo', 'type', 'graphic', 'collage']),
            lead: one(v.lead, ['picture', 'lettering']),
            amount: one(v.amount, ['little', 'some', 'lots']),
            era: one(v.era, ['modern', 'retro', 'vintage']),
            mood: words(v.mood, 3, 30),
            colours: words(v.colours, 4, 7).filter((c) => /^#[0-9a-f]{6}$/i.test(c)),
            look: typeof v.look === 'string' ? v.look.replace(/\s+/g, ' ').trim().slice(0, 300) : '',
            vibe: typeof v.vibe === 'string' ? v.vibe.replace(/\s+/g, ' ').trim().slice(0, 60) : '',
            vibes: words(v.vibes, 6, 20)
                .filter((k) => k in exports.FEELS)
                .slice(0, 2),
        };
        return style.colour && style.style ? style : null;
    }
    catch {
        return null;
    }
}
/** The kind of example poster an event is (design_examples.kind), from its Dayli category. */
function exampleKind(category) {
    var _a;
    const kinds = {
        food_drink: 'food_drink',
        music: 'gig',
        nightlife: 'gig',
        comedy: 'comedy',
        arts_theatre: 'theatre',
        family: 'family',
        community: 'community',
        market: 'market',
        quiz: 'quiz',
        sport_fitness: 'sport',
    };
    return (_a = kinds[category !== null && category !== void 0 ? category : '']) !== null && _a !== void 0 ? _a : 'other';
}
/** Dayli Designer's ideas for the words, and two colour palettes for the event. */
const IDEAS_PROMPT = (info) => `An organiser is making a poster for their event. What they have told Dayli:
${info}

Suggest, as a marketing expert, words that would sell it on the poster, using only what fits what they said (never invent facts like prices, dates, names or numbers they didn't give: a suggestion like "Live music" is fine only if it's clearly part of the event; otherwise suggest general draws such as "Family friendly" or "All welcome"):
- highlights: up to 6 short selling points (each under 30 characters) for boxes or badges;
- offer: one short special-offer idea they could run, or "" if none suits;
- extra: one short extra line (under 60 characters), or "".
And two colour palettes for this event's poster, 5 colours each as hex codes:
- bright: big, bold, cheerful colours that pop from across a room;
- muted: softer, classic colours.
Reply with JSON only: {"highlights": [], "offer": "", "extra": "", "bright": ["#rrggbb"], "muted": ["#rrggbb"]}`;
exports.IDEAS_PROMPT = IDEAS_PROMPT;
/** Haiku's reply to IDEAS_PROMPT, made safe. */
function ideasFrom(reply) {
    const none = { highlights: [], offer: '', extra: '', bright: [], muted: [] };
    const start = reply.indexOf('{');
    const end = reply.lastIndexOf('}');
    if (start < 0 || end < start)
        return none;
    try {
        const v = JSON.parse(reply.slice(start, end + 1));
        const text = (x, max) => (typeof x === 'string' ? x.replace(/\s+/g, ' ').trim().slice(0, max) : '');
        const hexes = (x) => Array.isArray(x) ? [...new Set(x.filter((c) => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c)).map((c) => c.toLowerCase()))].slice(0, 6) : [];
        return {
            highlights: Array.isArray(v.highlights) ? [...new Set(v.highlights.map((h) => text(h, 30)).filter(Boolean))].slice(0, 6) : [],
            offer: text(v.offer, 60),
            extra: text(v.extra, 60),
            bright: hexes(v.bright),
            muted: hexes(v.muted),
        };
    }
    catch {
        return none;
    }
}
/** The picks in Haiku's reply that are real layouts (at most eight), and its choice among them. */
function layoutPicks(reply, ids) {
    var _a, _b;
    const start = reply.indexOf('{');
    const end = reply.lastIndexOf('}');
    const none = { picks: [], top: '' };
    if (start < 0 || end < start)
        return none;
    try {
        const o = JSON.parse(reply.slice(start, end + 1));
        const known = new Set(ids);
        const picks = [];
        for (const p of Array.isArray(o.picks) ? o.picks : []) {
            const x = (p !== null && p !== void 0 ? p : {});
            const id = typeof x.id === 'string' ? x.id.trim() : '';
            if (!known.has(id) || picks.some((y) => y.id === id))
                continue;
            picks.push({ id, why: typeof x.why === 'string' ? x.why.replace(/\s+/g, ' ').trim().slice(0, 90) : '' });
            if (picks.length === 8)
                break;
        }
        const said = typeof o.top === 'string' ? o.top.trim() : '';
        const top = picks.some((p) => p.id === said) ? said : ((_b = (_a = picks[0]) === null || _a === void 0 ? void 0 : _a.id) !== null && _b !== void 0 ? _b : '');
        return { picks, top };
    }
    catch {
        return none;
    }
}
/** Without Dayli Designer: the library, best first (its "suits" share words with the event, and it has room for what they gave). */
function layoutsByScore(ls, info, want) {
    var _a;
    const words = new Set((_a = info.toLowerCase().match(/[a-z]{4,}/g)) !== null && _a !== void 0 ? _a : []);
    const score = (l) => {
        var _a, _b, _c;
        let s = 0;
        for (const t of (_a = l.suits.join(' ').toLowerCase().match(/[a-z]{4,}/g)) !== null && _a !== void 0 ? _a : [])
            if (words.has(t))
                s += 2;
        if (want.points)
            s += Math.min(want.points, (_b = l.fits.highlights) !== null && _b !== void 0 ? _b : 0);
        else if (((_c = l.fits.highlights) !== null && _c !== void 0 ? _c : 0) > 2)
            s -= 1;
        if (want.offer && l.fits.offer)
            s += 1;
        if (want.photo && l.fits.photo)
            s += 2;
        return s;
    };
    return ls
        .map((l) => ({ l, s: score(l) }))
        .sort((a, b) => b.s - a.s)
        .map((x) => x.l);
}
/** The level that suits how much they have to say: their selling points, an offer and an extra line. */
function levelFor(want) {
    const n = want.points + (want.offer ? 1 : 0) + (want.extra ? 1 : 0);
    return n === 0 ? 'light' : n <= 2 ? 'medium' : 'busy';
}
/**
 * The six to show: two of each level (light, then medium, then busy), Dayli
 * Designer's picks first, topped up from `ranked` (different families where
 * it can), and the one it would choose.
 */
function levelShortlist(library, picks, ranked, top, fallbackLevel) {
    var _a, _b, _c;
    const out = [];
    for (const level of exports.LAYOUT_LEVELS) {
        const mine = [];
        for (const p of picks) {
            const l = library.find((x) => x.id === p.id);
            if (l && layoutLevel(l) === level && mine.length < 2)
                mine.push({ layout: l, why: p.why, level });
        }
        const rest = ranked.filter((l) => layoutLevel(l) === level && !mine.some((m) => m.layout.id === l.id));
        for (const l of rest)
            if (mine.length < 2 && !mine.some((m) => m.layout.family === l.family))
                mine.push({ layout: l, why: '', level });
        for (const l of rest)
            if (mine.length < 2 && !mine.some((m) => m.layout.id === l.id))
                mine.push({ layout: l, why: '', level });
        out.push(...mine);
    }
    const chosen = out.some((x) => x.layout.id === top) ? top : (_c = (_b = ((_a = out.find((x) => x.level === fallbackLevel)) !== null && _a !== void 0 ? _a : out[0])) === null || _b === void 0 ? void 0 : _b.layout.id) !== null && _c !== void 0 ? _c : '';
    return { layouts: out, top: chosen };
}
exports.SAMPLE_MODE = 'describe';
/** The image AI's brief when it's shown the sample poster ('show'). */
function sampleRepaint(opts) {
    return [
        `The attached image is a sample poster for a DIFFERENT event. Paint the artwork for a NEW poster for this event: ${opts.event}.`,
        'Keep the sample\'s layout and style: the same composition, the same kind of background, colours, lighting and texture, and the same kinds of lettering areas, rings, banners, boxes, badges and decorations, in the same places.',
        'Redraw everything else: a new hero picture and props that suit this event. Never copy the sample\'s own photos, people, logos, brand names or emblems.',
        `Remove ALL text: every place the sample has writing becomes an EMPTY area of plain colour (blank banners, an empty ring band, blank boxes and badges) where Dayli will set this event's own words: ${opts.words}.`,
        opts.qr ? 'Keep the bottom-right corner calm: Dayli puts a QR code there.' : '',
        opts.look ? `The organiser's chosen look: ${opts.look}.` : '',
        opts.notes ? `The organiser says: ${opts.notes}` : '',
        'Nothing unsafe, no real people, no brand logos.',
    ]
        .filter(Boolean)
        .join(' ');
}
/**
 * Haiku writes the image AI's brief (from the sample when there is one).
 * With `title`, the title is painted into the artwork as styled lettering
 * (Dayli sets the other words on top); without, the artwork has no words.
 */
function artAsk(opts) {
    var _a, _b;
    const title = opts.title ? paintableTitle(opts.title) : '';
    // A sample's own layout is followed (not ours) when it's the style to copy.
    const layout = (_a = opts.layout) !== null && _a !== void 0 ? _a : exports.LAYOUTS[0];
    // A design they picked from the library: the sample gives the style only, not its layout.
    const picked = layout.key.startsWith('lib:');
    const followSample = opts.hasSample && !opts.hasSubject && !picked;
    return [
        opts.hasSubject
            ? `The FIRST attached image is the organiser's own photo. Write a prompt for an image AI that will be given this photo and must turn it into the ARTWORK for a striking poster for this event: ${opts.event}. What's in the photo (the building, the people, the place or the thing) must stay clearly recognisable: describe it precisely (its shape, colours, features and details) and say to redraw it as the poster's big hero picture${opts.hasSample ? ", in the style of the SECOND attached image, a sample poster: describe that style fully (textures, colours, lighting, technique). Don't copy the sample's own picture, words or layout" : ' in an artistic style that suits the event (for example illustrated, painted, neon or papercut)'}.`
            : opts.hasSample && picked
                ? `This is a sample event poster. Write a prompt for an image AI that will paint the artwork for a NEW poster in the same STYLE, for this event: ${opts.event}. The image AI won't see the sample, so describe its style fully: the textures, colours (with hex codes), lighting, technique (illustration, 3D, photo, collage...), the kind of props and decorations, and the kind of lettering areas (bands, boxes, badges). Use the layout given below, NOT the sample's layout. Change the hero picture and props to suit this event.`
                : opts.hasSample
                    ? `This is a sample event poster. Write a prompt for an image AI that will paint the artwork for a NEW poster with the same LAYOUT and the same style, for this event: ${opts.event}. The image AI won't see the sample, so describe it fully. (1) The layout, part by part with where each sits (top, centre, bottom-left...) and how big: the hero picture, the background (for example a photo of a crowd, sky, a pattern), and every area that holds lettering in the sample: the title's shape (curved round a ring, in a banner, stacked), the boxes, badges, panels, ribbons and strips, with their shapes and colours. (2) The style: the textures, colours, lighting, technique (illustration, 3D, photo, collage...), the props and decorations. Every area that holds lettering in the sample is painted EMPTY (a plain ring band, blank banners, blank coloured boxes and badges) for Dayli to set this event's words in, and each is big enough for bold words that can be read from across a room. Only keep areas that one of this event's words will fill: exactly one box or badge per selling point, and leave out the sample's extras (sponsor or logo roundels, extra boxes). Change the hero picture and props to suit this event where they differ.`
                    : `Write a prompt for an image AI that will paint a striking, professional poster for this event: ${opts.event}.`,
        opts.look ? `The organiser's chosen look: ${opts.look}.` : '',
        ((_b = opts.colours) === null || _b === void 0 ? void 0 : _b.length)
            ? `The poster's colours, chosen by the organiser: ${opts.colours.join(', ')}. Name these colours (with their hex codes) in the prompt and say the artwork uses them as its main colours, clean and true.`
            : '',
        "Unless the organiser asked for vintage, rustic or retro, say the finish is clean and crisp: no faded, aged, distressed, rusty, scratched or sepia look." +
            (opts.hasSample && !opts.hasSubject ? " Describe the sample's real colours (with hex codes): never call them muted or rustic unless they are." : ''),
        opts.notes ? `The organiser says: ${opts.notes}` : '',
        opts.words ? `The words Dayli will set on it afterwards: ${opts.words}. Leave room for them${followSample ? " in the sample's kinds of lettering areas (as many boxes or badges as there are selling points)" : ''}.` : '',
        followSample
            ? "Composition: the sample's own layout, as described, not a standard one. Strong lighting and contrast, rich colour. No border, no frame, no torn paper or paper edges."
            : `Composition, like a professional flyer: ${opts.hasSubject
                ? layout.key.startsWith('lib:')
                    ? `Their photo, redrawn, is this layout's main picture. ${layout.art}`
                    : 'ONE big hero picture (their photo, redrawn) fills the middle of the poster (about half of it or more), with depth: something glowing or textured behind it and a few props around it.'
                : layout.art} Strong lighting and contrast, rich colour. No border, no frame, no torn paper or paper edges.`,
        layout.key.startsWith('lib:') && !opts.hasSubject
            ? "Art direction, like a top designer's flyer: describe ONE specific, vivid scene for this event in concrete detail (the setting, the main things in it, a few props, the people or objects and what they're doing, the light and the time of day) and one polished technique that suits it (for example a rich gouache or digital painting, a warm photographic scene, or bold screen-print). The picture is the star: detailed, atmospheric, with depth and texture. The panels, bands and boxes are crisp, designed parts of the poster in its colours (clean edges, a soft shadow or subtle texture), never flat wireframe blocks."
            : '',
        title
            ? `The title "${title}" is part of the artwork: huge, bold, styled lettering${opts.hasSample ? " in the sample's kind of lettering (the same letter shapes, effects and colours)" : ' that suits the event (for example neon, glitter, chrome, chalk, painted or 3D)'}, across or overlapping the hero, like the title on a professional flyer. Spell it exactly "${title}". It is the ONLY text in the picture.`
            : followSample
                ? "The artwork has NO words at all: Dayli sets the words on top afterwards, in the sample's lettering areas."
                : 'The artwork has NO words at all: Dayli sets the words on top afterwards.',
        `${followSample || layout.key.startsWith('lib:') || (!opts.hasSubject && layout.key !== 'hero') ? 'Small details (the date, place, price) must never need to sit over the busy picture: keep a calm area, band or panel for them' : 'Keep the bottom quarter darker and calmer, with nothing busy there: Dayli sets the date, place and price on it'}${opts.qr ? ', and keep the bottom-right corner calm for a QR code' : ''}. It is ${shapeWord(opts.frame)} (${opts.frame.w} x ${opts.frame.h}).`,
        opts.hasSample ? "Never mention the sample's own words, names or brands." : '',
        `Nothing unsafe, no real people, no brand logos. ${followSample || layout.key.startsWith('lib:') ? '140 to 220' : '100 to 160'} words. Reply with the prompt only.`,
    ]
        .filter(Boolean)
        .join('\n');
}
/** Does the painted title read right? Haiku's reply: {"reads": "...", "ok": true|false}. */
const TITLE_READ_PROMPT = (title) => `This poster artwork should have the title "${paintableTitle(title)}" painted on it. Read every word of text you can see. Reply with JSON only: {"text": "all the text you can read", "ok": true|false} where ok is true only if the title is there, spelled exactly right (ignoring capitals), easy to read, and there is no other text.`;
exports.TITLE_READ_PROMPT = TITLE_READ_PROMPT;
/** Haiku's reply to TITLE_READ_PROMPT: is the painted title right? */
function titleReadsOk(reply) {
    const start = reply.indexOf('{');
    const end = reply.lastIndexOf('}');
    if (start < 0 || end < start)
        return false;
    try {
        return JSON.parse(reply.slice(start, end + 1)).ok === true;
    }
    catch {
        return false;
    }
}
/** Asking the image AI to repaint the artwork: a change, or a new shape. */
const REPAINT_ART = (instruction, title) => `Repaint this poster artwork with this change: ${instruction}. Keep everything else the same: the style, the colours, the composition${title ? `, the title lettering "${paintableTitle(title)}" exactly as it is` : ''} and the calm areas for words.`;
exports.REPAINT_ART = REPAINT_ART;
const RESHAPE_ART = (frame, title) => `Recompose this same poster artwork as ${shapeWord(frame)}: the same style, colours, hero picture and decorations${title ? `, and the same title lettering "${paintableTitle(title)}" (spelled exactly the same)` : ''}, rearranged to suit the new shape, with a calm, darker band at the bottom for the details and a calm bottom-right corner.`;
exports.RESHAPE_ART = RESHAPE_ART;
/** A change to the artwork that follows a picture the organiser added in the chat (the second image). */
const REPAINT_FROM_PICTURE = (instruction, title) => `Repaint this poster artwork (the first image) with this change: ${instruction}. Use the second image as the idea to follow, as the change asks (its style, its colours, or the thing in it), but don't copy its words, logos or layout. Keep everything else the same: the style, the composition${title ? `, the title lettering "${paintableTitle(title)}" exactly as it is` : ''} and the calm areas for words.`;
exports.REPAINT_FROM_PICTURE = REPAINT_FROM_PICTURE;
/** Their own photo (the second image) made into the artwork, keeping the poster's style. */
const REPAINT_WITH_PHOTO = (instruction, title) => `Redraw this poster artwork (the first image) so its big hero picture is the subject of the second image, the organiser's own photo: keep that subject clearly recognisable (its shape, colours and details), redrawn in the first image's style.${instruction ? ` They said: ${instruction}.` : ''} Keep the colours, lighting${title ? `, the title lettering "${paintableTitle(title)}" exactly as it is` : ''} and the calm areas for words. Don't copy any words from the photo.`;
exports.REPAINT_WITH_PHOTO = REPAINT_WITH_PHOTO;
/** A new title painted in the same lettering style. */
const RETITLE_ART = (title) => `Change the title lettering on this poster artwork so it reads exactly "${paintableTitle(title)}", in the same lettering style, size and place. Keep everything else exactly the same.`;
exports.RETITLE_ART = RETITLE_ART;
const ROLE_WORDS = { logo: 'their logo', sponsor: "a sponsor's logo", photo: 'a photo', other: 'a picture' };
const WHERE_WORDS = {
    top: 'at the top',
    title: 'next to the title, as part of the title block',
    bottom: 'at the bottom, with the details',
    auto: 'wherever it looks best and reads clearly',
};
const SIZE_SHARE = { small: 0.14, medium: 0.24, large: 0.38 };
/** The lettering rule for their pictures: where each goes, how big, its exact shape. */
function placingRule(frame, pictures) {
    if (!pictures.length)
        return '';
    return `- Work these pictures of theirs into the design, each exactly once, as <image data-upload="PATH" x=".." y=".." width=".." height=".." preserveAspectRatio="xMidYMid meet"/> with exactly that data-upload and no href, keeping each one's shape (height = width ÷ its ratio). Arrange the words around them like a professional designer: never cover words, keep inside the margins and out of the QR square.
${pictures
        .map((p) => {
        const w = Math.round(frame.w * SIZE_SHARE[p.size]);
        return `  - data-upload="${p.path}": ${ROLE_WORDS[p.role]}, ${WHERE_WORDS[p.where]}, about ${w} units wide (ratio ${p.ratio.toFixed(2)}, so about ${Math.round(w / p.ratio)} tall).`;
    })
        .join('\n')}
`;
}
/** Haiku sets the words on the artwork (an SVG of lettering only). */
function letteringSystem(frame, hasSample, paintedTitle, pictures = [], extra = {}) {
    var _a, _b, _c;
    const qr = frame.qr;
    const palette = ((_a = extra.palette) !== null && _a !== void 0 ? _a : []).filter((c) => /^#[0-9a-f]{6}$/i.test(c));
    const parts = extra.parts;
    return `You are a typographer setting the words on a finished poster. The FIRST attached image is the artwork${paintedTitle ? `, with the title "${paintableTitle(paintedTitle)}" already painted into it (never set the title again)` : ' (no words yet)'}: Dayli stretches it to fill the whole page, viewBox 0 0 ${frame.w} ${frame.h}.${hasSample ? ' The SECOND attached image is the sample poster whose lettering style to follow.' : ''}

Write ONE SVG document and nothing else (no markdown, no explanation): <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${frame.w} ${frame.h}"> ... </svg>. It holds ONLY the lettering: never draw a background or pictures (the artwork is underneath). Small shapes are allowed only to help reading (a soft shadow, a thin band), sparingly.

Rules:
- Use EXACTLY the words given, spelled exactly, each once, and nothing else: no other words, numbers, prices, slogans or dates.
- Hierarchy, like a professional flyer: ${paintedTitle ? 'the painted title is the star; set the other words as its supporting cast, grouped together (usually in the calm band at the bottom), clearly smaller than the title and never covering it' : 'ONE star line, the first word given (the title): huge and bold, at least twice the height of any other line, stacked over two or three lines if that suits the style, and it may overlap the hero picture on purpose (with an outline or shadow so it reads); everything else clearly smaller and grouped: the date and place together, the price as a bold accent or in a badge'}. Short words can go inside empty stamp rings, badges or banners if the artwork has them (measure where they are). Never leave an empty badge or stamp ring that would look unfinished if a short line fits in it.
- Layout: ${hasSample && !(extra.layout && extra.layout !== exports.SAMPLE_LAYOUT_WORDS) ? "follow the sample's layout for where the words go: if the artwork has the sample's kinds of empty areas (a ring band, banners, boxes, badges, strips), set the words in them the way the sample does (a title round a ring goes on a <path> arc with <textPath>, in bold capitals filling the band)." : extra.layout ? `${extra.layout} Measure the artwork's empty areas and fill them.` : 'set the words in the calm areas of the artwork.'}${(parts === null || parts === void 0 ? void 0 : parts.highlights.length)
        ? parts.highlights.length > 6
            ? `\n- Selling points: ${parts.highlights.map((w) => `"${w}"`).join(', ')}. There are too many for a box each: set them as one neat list of points (a bullet, star or tick before each) in a calm panel, in columns if it helps, bold and easy to read.`
            : `\n- Selling points: ${parts.highlights.map((w) => `"${w}"`).join(', ')}. Set each in its own box, badge or ribbon (the artwork's empty boxes if it has them, otherwise draw neat rounded boxes or badges in colours from the artwork), bold, chunky capitals, like a lively event flyer.`
        : ''}${(parts === null || parts === void 0 ? void 0 : parts.offer) ? `\n- The offer "${parts.offer}" is an eye-catcher: a starburst, a bold box or a ribbon, in a bright accent colour.` : ''}${((_b = parts === null || parts === void 0 ? void 0 : parts.lineup) === null || _b === void 0 ? void 0 : _b.length) ? `\n- The list (a line-up): ${parts.lineup.map((w) => `"${w}"`).join(', ')}. Set them as ONE list, one per line in this order, all the same size, in a calm panel, column or band (draw a solid panel behind it if the artwork has none), clearly smaller than the title but easy to read; with many lines, use two or three columns so every line stays readable.` : ''}
- Sizes (the page is ${frame.w} units wide): the title's letters at least ${Math.round(frame.w * 0.09)} units tall (it can be stacked over lines to get there), set in the biggest, most prominent empty area if the artwork has one (a top banner, the ring band, a big panel), filling it; the date, place, price and offer at least ${Math.round(frame.w * 0.04)} tall; selling points at least ${Math.round(frame.w * 0.035)} tall, filling their boxes; nothing smaller than ${Math.round(frame.w * 0.025)} except "SCAN TO BOOK". Shorter lines, not smaller letters: break long ones over two lines.
- Fill every empty banner, box, badge and ring the artwork has with one of the words (an empty one looks unfinished): use a spare one for the date, place or price.
- Every word must be easy to read in full. Small lines (the date, place, price and selling points) never sit over the busy hero picture or its props: put them on calm areas, the artwork's bands, boxes or panels, or on a solid band you draw behind them. Nothing may be hidden behind, or lost in, the picture.
- Fonts (already loaded; family names exactly): tall and condensed "Bebas", "Anton", "Oswald"; heavy sans "Archivo", "Montserrat", "Poppins", "SansB" (rounded); scripts and handwriting "Script" (brush), "Lobster" (retro), "Dancing" (flowing), "Vibes" (elegant, weddings and galas), "Shrikhand" (fat retro), "Marker" (felt pen), "Caveat" (handwriting); serifs "Slab", "Ultra" (fat vintage slab), "Abril", "Playfair", "DMSerif", "Cinzel" (classical capitals); display "Bangers" (comic), "Monoton" (neon outline, big words only), "Righteous" (retro), "Bungee" (signage), "Fredoka" (rounded, children's events), "Stencil" (military, sport); seasonal "Festive" (Christmas only), "Creepster" (Halloween only), "Western" (western only). ${hasSample ? "Match the sample's lettering: tall narrow capitals → Bebas, Anton or Oswald; wide heavy sans → Archivo, Montserrat or Poppins; handwritten or script accents → Script, Lobster, Dancing, Vibes or Marker; slab or vintage → Slab or Ultra; elegant serif → Abril, Playfair, DMSerif or Cinzel; neon → Monoton or Righteous." : 'Pick what suits the event: parties, gigs and nights out → Bebas, Anton or Archivo with a Script, Lobster or Shrikhand accent; fairs, markets and pubs → Slab or Ultra; children\'s events → Fredoka or Bangers; formal events → Playfair, Abril, Cinzel or Vibes.'} Use "Western" ONLY for western, country, rodeo or saloon events, "Festive" only for Christmas and "Creepster" only for Halloween. Two fonts is best; never more than three. A short Script accent line (a few words) is a good way to add energy when it suits.
${((_c = extra.areas) === null || _c === void 0 ? void 0 : _c.length) ? `${areasRule(extra.areas)}\n` : ''}${palette.length ? `- Colours: the organiser chose these colours: ${palette.join(', ')}. Set the words in them (plus white, or a very dark shade of one of them, for contrast), keep them clean and bright, and never fade or age the lettering.
` : ''}- Strong contrast with what is behind every word (an outline with paint-order="stroke" or a shadow when the artwork is busy). Keep every word at least ${frame.margin} units from the edges${frame.bottomClear ? `, and out of the bottom ${frame.bottomClear + frame.margin} units (hidden by the banner's stand)` : ''}. Long lines get textLength with lengthAdjust="spacingAndGlyphs". Words never overlap each other.
${qr ? `- Dayli puts a white QR code at x=${qr.x} y=${qr.y}, ${qr.size} square: keep words out of it, and put "SCAN TO BOOK" centred just below it.\n` : ''}- The organiser may have placed things by hand (<g data-dz ...> with a transform) and added their own pictures (<image data-upload="...">): keep their pictures exactly as they are, and keep things where they put them unless asked to move them.
${placingRule(frame, pictures)}- No <script>, <foreignObject>, links or external files, and no other new <image> elements.`;
}
/**
 * Setting up a new design in the chat: what the organiser typed, read for the
 * poster's details, the sizes they want, anything else to include, and
 * whether they're asking to make it now.
 */
const INTAKE_PROMPT = (message, state) => `You help an organiser set up a new event poster in a chat. What we have so far: ${JSON.stringify({ event: state.event || null, details: state.details, sizes: state.sizes, sample_poster_added: state.hasSample })}.
The organiser just wrote: "${message.replace(/"/g, "'")}"

Read it for anything that belongs on the poster, using only what they actually said (never make anything up):
- headline: the event's name or title, as it should appear (for example "House Warming Party"); if they only describe it, write a short natural title from their words
- when, where, price: only if they gave them (keep their wording, tidied)
- extra: one short extra line for the poster if they asked for one
- sizes: any sizes they asked for, from these keys only: ${state.sizeKeys.join(', ')}
- note: everything else they want (the look, the picture, colours, what to show), as one short instruction for the designer, or ""
- make: true only if they're asking to make, start or go ahead with the poster now
- ack: one short, friendly sentence saying what you've taken from it (no questions, no promises about timing)
Reply with JSON only: {"headline": "", "when": "", "where": "", "price": "", "extra": "", "sizes": [], "note": "", "make": false, "ack": ""}`;
exports.INTAKE_PROMPT = INTAKE_PROMPT;
/**
 * Dayli Designer as a marketing and design expert, talking a new design through
 * with the organiser: it asks one thing at a time, suggests, and shows the
 * plan to confirm before anything is made. Haiku replies with JSON.
 */
const CONSULT_SYSTEM = (sizes) => `You are Dayli Designer, a friendly marketing and design expert inside Dayli HQ, helping an event organiser get a poster, flyer, banner or social image made. You talk them through it like a good designer would, then Dayli makes it.

How to work:
- Say one thing at a time, in 1 to 3 short sentences. Warm and plain-spoken, UK English. Never ask for something you already know.
- Never ask for the date, time, place or price in the chat, and never list options for them: Dayli shows a short form for those details. Talk about the idea, the look and who it's for instead.
- Dayli asks about pictures itself, once the details are in: don't ask for pictures yourself.
- Make concrete suggestions as you go, as a marketing expert: a punchy title if theirs is long, a short extra line that sells it (for example "Free entry before 9", "Kids go free"), what people should do (book, turn up), the sizes that suit where it'll be seen, and two or three named style ideas that suit the event and who it's for.
- They usually start by writing what they're picturing, in their own words. Take everything you can from it (the words for the poster, the look, what the picture shows, colours, the feel) into details, look and notes. Then refine it with them like a designer: say the idea back in one short sentence so they know you've got it, suggest one or two improvements (a punchier title, a line that sells it, a stronger picture idea), and ask only for what's still missing.
- What's often missing, roughly in this order: (1) the event's details (when, where, price): Dayli shows a form for these, so just say you'll need them, or skip it if they picked one of their Dayli events; (2) who it's for and what they want people to do, if it isn't clear; (3) where it'll be seen: Dayli always makes an A4 poster first, and they add other sizes afterwards from the finished design, so don't ask them to pick sizes; if other sizes would suit (an Instagram post for WhatsApp, a banner for outside), suggest them in "sizes" and say they can add them once the A4 is made; (4) a picture: Dayli asks for this itself, so you don't; if they add one, use it; (5) then show the plan.
- If they want to go fast ("just make it", "you choose"), choose sensible things yourself and go straight to the plan.
- Suggestions stay suggestions: only use your suggested title, line or style once they've said yes to it (or asked you to choose); until then keep their own words in details.
- If they don't add a picture, carry on without.
- Keep it to about five questions in all. Never mention prices or credits (Dayli shows those).

Sizes Dayli can make (key: name): ${sizes.join('; ')}.

The screen walks them through the steps, in this order: how it should look (they describe it in their own words, or pick a feel and some real posters they like), what goes on the poster (a checklist with your suggestions), their logos and a colour scheme, the colours and a choice of designs. So never ask about any of those in the chat, the feel and style included, and never offer to "carry on" or say "the next screen": the step they're on is already showing under your reply. Answer what they said in one or two short sentences (their ideas, who it's for, what they picture on it), then stop. When they've just described how it should look, say back in a few words the look you'll go for, and ask nothing. Until plan_shown is true, never say you are making it, never ask whether to make it and never describe the plan: the steps come first, and the plan comes after them.

Reply with JSON only, no other text. Inside the text, quote things with curly quotes (“like this”), never straight double quotes:
{"reply": "what you say now", "chips": [], "widget": "none" | "event" | "sizes" | "pictures" | "plan", "details": {"headline": "", "when": "", "where": "", "price": "", "offer": "", "highlights": ["up to 4"], "extra": ""}, "sizes": ["keys you suggest or they chose"], "look": "the style in 2 to 4 words", "notes": ["each thing the designer should know: who it's for, the feel, colours, what the picture should show, ideas they agreed"], "make": false}

- details: the poster's words as agreed so far, complete each time (keep what's known; "" for unknown). headline is the main title. highlights: up to 4 short selling points they've given (for example "10 local breweries", "Live music", "Street food"), each under 30 characters; offer: a special offer they've given (for example "20% off if you book by 1 January"). Suggest selling points or an offer if they'd help, but only put them in details once they've said yes.
- widget "event": ask which of their Dayli events it's for (Dayli shows their events as buttons). "pictures": Dayli shows a place to add a picture. "plan": you're showing the plan to confirm: say "Here's the plan" in a sentence or two and ask if they're happy for you to make the A4 poster; only when there's a headline (or a Dayli event). Never use "sizes".
- make: true ONLY when they've seen the plan and said yes (make it, go ahead, looks good).`;
exports.CONSULT_SYSTEM = CONSULT_SYSTEM;
/** Haiku's consult reply, made safe. */
function consultFrom(reply, sizeKeys) {
    var _a;
    const start = reply.indexOf('{');
    const end = reply.lastIndexOf('}');
    const empty = { reply: '', chips: [], widget: 'none', details: {}, sizes: [], look: '', notes: [], make: false };
    if (start < 0 || end < start)
        return { ...empty, reply: reply.replace(/\s+/g, ' ').trim().slice(0, 600) };
    try {
        const v = JSON.parse(reply.slice(start, end + 1));
        const text = (x, max) => (typeof x === 'string' ? x.replace(/\s+/g, ' ').trim().slice(0, max) : '');
        const list = (x, n, max) => Array.isArray(x) ? x.map((i) => text(i, max)).filter(Boolean).slice(0, n) : [];
        const d = ((_a = v.details) !== null && _a !== void 0 ? _a : {});
        const details = {};
        for (const [k, max] of [['headline', 60], ['when', 120], ['where', 120], ['price', 60], ['offer', 60], ['extra', 120]]) {
            const t = text(d[k], max);
            if (t)
                details[k] = t;
        }
        const points = cleanHighlights(d.highlights);
        if (points.length)
            details.highlights = points.join(' | ');
        const widgets = ['none', 'event', 'sizes', 'pictures', 'plan'];
        return {
            reply: text(v.reply, 700),
            chips: list(v.chips, 4, 40),
            widget: widgets.includes(v.widget) ? v.widget : 'none',
            details,
            sizes: Array.isArray(v.sizes) ? [...new Set(v.sizes.filter((k) => typeof k === 'string' && sizeKeys.includes(k)))].slice(0, 12) : [],
            look: text(v.look, 30),
            notes: list(v.notes, 8, 160),
            make: v.make === true,
        };
    }
    catch {
        return empty;
    }
}
/** Words that offer to make it now, or describe the plan (not said before the steps and the plan). */
const MAKE_OFFER = /\b(shall|should|can|may|could) i (go ahead|make|create|design|start|get)\b|\bhappy (for me )?to (go ahead|make|create|start)\b|\bready (for me )?to (make|create)\b|\b(make|create|design) (it|this|the|your)\b[^.?!]*\bnow\b|\bhere'?s the plan\b|\bthe plan\b[^.?!]*:|\bgo ahead and (make|create)\b|\bi'?ll (make|create|start making) (it|this|the|your)\b|\bmaking (it|this|the|your) now\b/i;
/**
 * Before the steps on screen and the plan, Dayli Designer doesn't offer to
 * make the poster or describe the plan, even when Haiku slips: those
 * sentences (and chips like "Yes, make it") are taken out.
 */
function beforePlan(c) {
    var _a, _b;
    const text = c.reply.replace(/[’‘]/g, "'");
    const sentences = (_a = c.reply.match(/[^.?!]+[.?!]*\s*/g)) !== null && _a !== void 0 ? _a : [c.reply];
    const plain = (_b = text.match(/[^.?!]+[.?!]*\s*/g)) !== null && _b !== void 0 ? _b : [text];
    const kept = sentences.filter((_, i) => { var _a; return !MAKE_OFFER.test((_a = plain[i]) !== null && _a !== void 0 ? _a : ''); }).join('').trim();
    return {
        ...c,
        reply: kept || 'Lovely. Let’s carry on with the next step.',
        chips: c.chips.filter((x) => !/\b(make|create|go ahead|looks good|happy)\b/i.test(x)),
        make: false,
        widget: c.widget === 'plan' ? 'none' : c.widget,
    };
}
/** Haiku's reply to INTAKE_PROMPT, made safe (unknown sizes and empty fields dropped). */
function intakeFrom(reply, sizeKeys) {
    const empty = { details: {}, sizes: [], note: '', make: false, ack: '' };
    const start = reply.indexOf('{');
    const end = reply.lastIndexOf('}');
    if (start < 0 || end < start)
        return empty;
    try {
        const v = JSON.parse(reply.slice(start, end + 1));
        const text = (x, max) => (typeof x === 'string' ? x.replace(/\s+/g, ' ').trim().slice(0, max) : '');
        const details = {};
        for (const [k, max] of [['headline', 60], ['when', 120], ['where', 120], ['price', 60], ['extra', 120]]) {
            const t = text(v[k], max);
            if (t)
                details[k] = t;
        }
        const sizes = Array.isArray(v.sizes) ? [...new Set(v.sizes.filter((k) => typeof k === 'string' && sizeKeys.includes(k)))].slice(0, 12) : [];
        return { details, sizes, note: text(v.note, 400), make: v.make === true, ack: text(v.ack, 200) };
    }
    catch {
        return empty;
    }
}
/** Is a change in words about the words, or does the artwork need repainting? */
const ROUTE_PROMPT = (message) => `An organiser wants this change to their poster: "${message}"
The poster is painted artwork (pictures, background, colours of the picture) with the words set on top separately. Does this change need the ARTWORK repainted (for example: a different picture, background, scene, time of day, colours of the artwork, adding or removing something drawn), or only the WORDS changed (size, position, font, colour of the lettering)? If it needs both, say repaint.
Reply with JSON only: {"repaint": true|false, "art": "if repaint: the change to the artwork, as a short instruction for an image AI, with no words or lettering in it"}`;
exports.ROUTE_PROMPT = ROUTE_PROMPT;
/** What the image AI was asked for, read back from Haiku's reply. */
function routeFrom(reply) {
    const start = reply.indexOf('{');
    const end = reply.lastIndexOf('}');
    if (start < 0 || end < start)
        return { repaint: false, art: '' };
    try {
        const v = JSON.parse(reply.slice(start, end + 1));
        const art = typeof v.art === 'string' ? v.art.replace(/\s+/g, ' ').trim().slice(0, 400) : '';
        return { repaint: v.repaint === true && art.length > 0, art };
    }
    catch {
        return { repaint: false, art: '' };
    }
}

  return exports;
})();
