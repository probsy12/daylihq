/* Built from supabase/functions/_shared/design/layout.ts by scripts/site/design-layout.mjs. */
window.DayliDesignLayout = (function () {
  var exports = {};
"use strict";
/**
 * Dayli designs: posters, flyers, banners and social images for an event.
 *
 * A design is a small "recipe" (layout, colours, fonts, wording, picture,
 * QR code) that Dayli AI writes and the organiser changes in the chat. This
 * file turns a recipe and a size into drawing items in millimetres. The same
 * items are drawn on a canvas in Dayli HQ (the SAMPLE previews; this file is
 * bundled for the browser by scripts/site/build.sh) and into the print PDF on
 * the server (supabase/functions/design/pdf.ts), so what people see is what
 * prints. Pure: text widths come from the `measure` the caller passes.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.roughMeasure = exports.BACKGROUNDS = exports.LAYOUTS = exports.PACK = exports.SIZES = exports.HEAD_FONTS = exports.FONTS = void 0;
exports.sizeFor = sizeFor;
exports.normalise = normalise;
exports.mix = mix;
exports.contrast = contrast;
exports.readable = readable;
exports.layout = layout;
exports.tierOf = tierOf;
/** The fonts designs can use (SIL Open Font License; web/fonts/design). */
exports.FONTS = {
    playfair: { file: 'playfair-black.ttf', family: 'Dayli Playfair', ascent: 0.78, desc: 0.24, avg: 0.56 },
    dmserif: { file: 'dmserif.ttf', family: 'Dayli DM Serif', ascent: 0.76, desc: 0.26, avg: 0.5 },
    abril: { file: 'abril.ttf', family: 'Dayli Abril', ascent: 0.78, desc: 0.26, avg: 0.55 },
    bebas: { file: 'bebas.ttf', family: 'Dayli Bebas', ascent: 0.72, desc: 0.06, upper: true, avg: 0.4 },
    archivo: { file: 'archivo-black.ttf', family: 'Dayli Archivo', ascent: 0.72, desc: 0.08, upper: true, avg: 0.68 },
    pacifico: { file: 'pacifico.ttf', family: 'Dayli Pacifico', ascent: 0.9, desc: 0.46, avg: 0.58 },
    sans: { file: 'dmsans-medium.ttf', family: 'Dayli Sans', ascent: 0.74, desc: 0.24, avg: 0.52 },
    sansbold: { file: 'dmsans-bold.ttf', family: 'Dayli Sans Bold', ascent: 0.74, desc: 0.24, avg: 0.55 },
};
exports.HEAD_FONTS = ['playfair', 'dmserif', 'abril', 'bebas', 'archivo', 'pacifico'];
const mm = (x) => Math.round(x);
exports.SIZES = [
    { key: 'a6', label: 'A6 postcard', dims: '105 × 148 mm', group: 'Print', tier: 'print', w: 105, h: 148, bleed: 3 },
    { key: 'a5', label: 'A5 flyer', dims: '148 × 210 mm', group: 'Print', tier: 'print', w: 148, h: 210, bleed: 3 },
    { key: 'a4', label: 'A4 poster', dims: '210 × 297 mm', group: 'Print', tier: 'print', w: 210, h: 297, bleed: 3 },
    { key: 'a3', label: 'A3 poster', dims: '297 × 420 mm', group: 'Print', tier: 'print', w: 297, h: 420, bleed: 3 },
    { key: 'a1', label: 'A-board insert', dims: 'A1, 594 × 841 mm', group: 'Print', tier: 'print', w: 594, h: 841, bleed: 3 },
    {
        key: 'pullup',
        label: 'Pull-up banner',
        dims: '850 × 2000 mm',
        group: 'Banners',
        tier: 'banner',
        w: 850,
        h: 2000,
        bleed: 5,
        hidden: 150,
    },
    {
        key: 'pullup1000',
        label: 'Pull-up banner (wide)',
        dims: '1000 × 2000 mm',
        group: 'Banners',
        tier: 'banner',
        w: 1000,
        h: 2000,
        bleed: 5,
        hidden: 150,
    },
    {
        key: 'banner1m',
        label: '1m × 1m banner',
        dims: '1000 × 1000 mm, eyelets',
        group: 'Banners',
        tier: 'banner',
        w: 1000,
        h: 1000,
        bleed: 5,
        hem: 40,
        eyelets: true,
    },
    {
        key: 'pvc6x3',
        label: 'PVC banner',
        dims: '6 × 3 ft, eyelets',
        group: 'Banners',
        tier: 'banner',
        w: mm(6 * 304.8),
        h: mm(3 * 304.8),
        bleed: 5,
        hem: 40,
        eyelets: true,
    },
    {
        key: 'pvc8x4',
        label: 'PVC banner',
        dims: '8 × 4 ft, eyelets',
        group: 'Banners',
        tier: 'banner',
        w: mm(8 * 304.8),
        h: mm(4 * 304.8),
        bleed: 5,
        hem: 40,
        eyelets: true,
    },
    {
        key: 'pvc10x3',
        label: 'PVC banner',
        dims: '10 × 3 ft, eyelets',
        group: 'Banners',
        tier: 'banner',
        w: mm(10 * 304.8),
        h: mm(3 * 304.8),
        bleed: 5,
        hem: 40,
        eyelets: true,
    },
    {
        key: 'mesh2x1',
        label: 'Mesh banner',
        dims: '2 × 1 m, for windy spots',
        group: 'Banners',
        tier: 'banner',
        w: 2000,
        h: 1000,
        bleed: 5,
        hem: 40,
        eyelets: true,
    },
    {
        key: 'insta',
        label: 'Instagram post',
        dims: '1080 × 1080',
        group: 'Online',
        tier: 'online',
        w: 270,
        h: 270,
        bleed: 0,
        px: [1080, 1080],
    },
    {
        key: 'story',
        label: 'Instagram story',
        dims: '1080 × 1920',
        group: 'Online',
        tier: 'online',
        w: 270,
        h: 480,
        bleed: 0,
        px: [1080, 1920],
    },
    {
        key: 'fbcover',
        label: 'Facebook event cover',
        dims: '1920 × 1005',
        group: 'Online',
        tier: 'online',
        w: 480,
        h: 251.25,
        bleed: 0,
        px: [1920, 1005],
    },
];
/** Everything in the event pack, matching. */
exports.PACK = ['a4', 'a5', 'pullup', 'pvc6x3', 'insta', 'story', 'fbcover'];
/** A size by key; "custom" with the organiser's own millimetres. */
function sizeFor(key, w, h) {
    var _a;
    if (key === 'custom') {
        const cw = Number(w);
        const ch = Number(h);
        if (!(cw >= 50 && cw <= 5000 && ch >= 50 && ch <= 5000))
            return null;
        const banner = Math.max(cw, ch) > 900;
        return {
            key: 'custom',
            label: 'Custom size',
            dims: `${mm(cw)} × ${mm(ch)} mm`,
            group: 'Custom',
            tier: banner ? 'banner' : 'print',
            w: cw,
            h: ch,
            bleed: banner ? 5 : 3,
        };
    }
    return (_a = exports.SIZES.find((s) => s.key === key)) !== null && _a !== void 0 ? _a : null;
}
exports.LAYOUTS = ['classic', 'bold', 'retro', 'minimal', 'photo', 'festive', 'split'];
exports.BACKGROUNDS = ['solid', 'bands', 'sunburst', 'stripes', 'dots', 'waves'];
const HEX = /^#[0-9a-f]{6}$/i;
function str(v, max) {
    return typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '';
}
function hex(v, fallback) {
    if (typeof v !== 'string')
        return fallback;
    const s = v.trim();
    if (/^#[0-9a-f]{3}$/i.test(s))
        return '#' + [...s.slice(1)].map((c) => c + c).join('').toLowerCase();
    return HEX.test(s) ? s.toLowerCase() : fallback;
}
function pick(v, list, fallback) {
    return typeof v === 'string' && list.includes(v) ? v : fallback;
}
/** A recipe from anything (the AI's reply, the database), with safe defaults. */
function normalise(input) {
    const r = (input && typeof input === 'object' ? input : {});
    const p = (r.palette && typeof r.palette === 'object' ? r.palette : {});
    const a = (r.art && typeof r.art === 'object' ? r.art : {});
    const scale = Number(r.scale);
    return {
        name: str(r.name, 40),
        layout: pick(r.layout, exports.LAYOUTS, 'classic'),
        palette: {
            bg: hex(p.bg, '#173d2d'),
            ink: hex(p.ink, '#efe6cf'),
            accent: hex(p.accent, '#c9a24a'),
            soft: hex(p.soft, '#efe6cf'),
        },
        head: pick(r.head, exports.HEAD_FONTS, 'playfair'),
        kicker: str(r.kicker, 40),
        headline: str(r.headline, 60) || 'Your event',
        subline: str(r.subline, 90),
        when: str(r.when, 60),
        where: str(r.where, 90),
        price: str(r.price, 40),
        cta: str(r.cta, 40),
        badge: str(r.badge, 30),
        qr: r.qr !== false,
        scale: Number.isFinite(scale) ? Math.min(1.4, Math.max(0.7, scale)) : 1,
        align: r.align === 'left' ? 'left' : 'center',
        background: pick(r.background, exports.BACKGROUNDS, 'solid'),
        border: r.border === true,
        art: {
            source: pick(a.source, ['none', 'photo', 'ai', 'upload'], 'none'),
            prompt: str(a.prompt, 400),
            key: str(a.key, 300),
            place: pick(a.place, ['top', 'full', 'circle', 'side'], 'top'),
        },
        logo: str(r.logo, 300),
    };
}
// --- colour ----------------------------------------------------------------
function rgb(h) {
    return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
}
function toHex([r, g, b]) {
    return '#' + [r, g, b].map((x) => Math.round(Math.max(0, Math.min(255, x))).toString(16).padStart(2, '0')).join('');
}
function mix(a, b, t) {
    const x = rgb(a);
    const y = rgb(b);
    return toHex([x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t]);
}
function lum(h) {
    const c = rgb(h).map((v) => {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
function contrast(a, b) {
    const x = lum(a);
    const y = lum(b);
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
/** `color` if it reads on `bg`, else near-white or near-black, whichever reads. */
function readable(color, bg, min = 3) {
    if (contrast(color, bg) >= min)
        return color;
    return contrast('#ffffff', bg) >= contrast('#161616', bg) ? '#ffffff' : '#161616';
}
/** A rough measure for tests and before fonts load. */
const roughMeasure = (font, size, text) => text.length * size * exports.FONTS[font].avg;
exports.roughMeasure = roughMeasure;
function wrap(measure, font, size, text, maxW) {
    // "Thursday 11 December · 8pm" breaks at the dot when it can.
    const parts = text.split(' · ');
    if (parts.length > 1 && parts.every((p) => measure(font, size, p) <= maxW)) {
        const lines = [];
        let line = '';
        for (const part of parts) {
            const next = line ? `${line} · ${part}` : part;
            if (measure(font, size, next) <= maxW)
                line = next;
            else {
                lines.push(line);
                line = part;
            }
        }
        lines.push(line);
        return lines;
    }
    const words = text.split(' ').filter(Boolean);
    const lines = [];
    let line = '';
    for (const word of words) {
        if (measure(font, size, word) > maxW)
            return null;
        const next = line ? `${line} ${word}` : word;
        if (measure(font, size, next) <= maxW)
            line = next;
        else {
            lines.push(line);
            line = word;
        }
    }
    if (line)
        lines.push(line);
    return lines;
}
/** The biggest size (≤ max) at which the text fits the width in maxLines. */
function fit(measure, font, text, maxW, max, min, maxLines) {
    var _a;
    let size = max;
    for (let i = 0; i < 60 && size > min; i++) {
        const lines = wrap(measure, font, size, text, maxW);
        if (lines && lines.length <= maxLines)
            return { size, lines };
        size *= 0.94;
    }
    const lines = (_a = wrap(measure, font, min, text, maxW)) !== null && _a !== void 0 ? _a : [text];
    return { size: min, lines };
}
function textBlock(measure, font, text, box, align, color, max, min, maxLines, lineH = 1.12) {
    if (!text)
        return null;
    const t = exports.FONTS[font].upper ? text.toUpperCase() : text;
    const { size, lines } = fit(measure, font, t, box.w, max, min, maxLines);
    const step = size * lineH;
    const asc = exports.FONTS[font].ascent;
    return {
        h: step * (lines.length - 1) + size * (asc + exports.FONTS[font].desc),
        draw: (top) => lines.map((line, i) => ({
            t: 'text',
            x: align === 'center' ? box.x + box.w / 2 : box.x,
            y: top + size * asc + i * step,
            size,
            font,
            color,
            text: line,
            align,
        })),
    };
}
function sunburst(cx, cy, r, rays, color, opacity) {
    const out = [];
    for (let i = 0; i < rays; i += 2) {
        const a0 = (i / rays) * Math.PI * 2;
        const a1 = ((i + 1) / rays) * Math.PI * 2;
        out.push({
            t: 'path',
            d: `M${cx.toFixed(2)} ${cy.toFixed(2)} L${(cx + Math.cos(a0) * r).toFixed(2)} ${(cy + Math.sin(a0) * r).toFixed(2)} L${(cx + Math.cos(a1) * r).toFixed(2)} ${(cy + Math.sin(a1) * r).toFixed(2)} Z`,
            fill: color,
            opacity,
        });
    }
    return out;
}
function background(r, W, H, b, u) {
    const { bg, soft, accent } = r.palette;
    const items = [{ t: 'rect', x: -b, y: -b, w: W + 2 * b, h: H + 2 * b, fill: bg }];
    if (r.background === 'bands') {
        const n = 10;
        for (let i = 0; i < n; i++) {
            items.push({
                t: 'rect',
                x: -b,
                y: -b + ((H + 2 * b) * i) / n,
                w: W + 2 * b,
                h: (H + 2 * b) / n + 0.5,
                fill: mix(bg, accent, (i / (n - 1)) * 0.35),
            });
        }
    }
    else if (r.background === 'sunburst') {
        items.push(...sunburst(W / 2, H * 0.36, Math.hypot(W, H) * 1.1, 36, mix(bg, soft, 0.5), 0.1));
    }
    else if (r.background === 'stripes') {
        const gap = 9 * u;
        for (let x = -H; x < W + H; x += gap * 2) {
            items.push({
                t: 'path',
                d: `M${(x - b).toFixed(2)} ${(H + b).toFixed(2)} L${(x + gap - b).toFixed(2)} ${(H + b).toFixed(2)} L${(x + gap + H + 2 * b).toFixed(2)} ${(-b).toFixed(2)} L${(x + H + 2 * b).toFixed(2)} ${(-b).toFixed(2)} Z`,
                fill: soft,
                opacity: 0.07,
            });
        }
    }
    else if (r.background === 'dots') {
        const gap = Math.max(W, H) / 22;
        let n = 0;
        for (let y = gap / 2; y < H && n < 600; y += gap) {
            for (let x = gap / 2 + ((y / gap) % 2 ? gap / 2 : 0); x < W && n < 600; x += gap) {
                items.push({ t: 'circle', cx: x, cy: y, r: gap * 0.1, fill: soft, opacity: 0.16 });
                n++;
            }
        }
    }
    else if (r.background === 'waves') {
        const y0 = H * 0.88;
        items.push({
            t: 'path',
            d: `M${-b} ${y0.toFixed(2)} C${(W * 0.25).toFixed(2)} ${(y0 - H * 0.08).toFixed(2)} ${(W * 0.6).toFixed(2)} ${(y0 + H * 0.08).toFixed(2)} ${W + b} ${(y0 - H * 0.03).toFixed(2)} L${W + b} ${H + b} L${-b} ${H + b} Z`,
            fill: accent,
            opacity: 0.85,
        });
        items.push({
            t: 'path',
            d: `M${-b} ${(y0 + H * 0.07).toFixed(2)} C${(W * 0.3).toFixed(2)} ${(y0 + H * 0.01).toFixed(2)} ${(W * 0.65).toFixed(2)} ${(y0 + H * 0.13).toFixed(2)} ${W + b} ${(y0 + H * 0.05).toFixed(2)} L${W + b} ${H + b} L${-b} ${H + b} Z`,
            fill: soft,
            opacity: 0.9,
        });
    }
    return items;
}
/** The design drawn at a size. */
function layout(input, size, measure = exports.roughMeasure, assets = {}) {
    var _a, _b, _c, _d, _e, _f, _g, _h, _j;
    const r = normalise(input);
    const W = size.w;
    const H = size.h;
    const b = size.bleed;
    const u = Math.min(W, H) / 100;
    const { bg, accent } = r.palette;
    const ink = readable(r.palette.ink, bg, 4);
    const accentText = readable(accent, bg, 2.2);
    const items = [];
    const wide = W / H > 1.25;
    const tall = H / W > 1.9;
    const banner = size.tier === 'banner';
    items.push(...background(r, W, H, b, u));
    // The area words may use.
    const margin = (banner ? 6 : 8) * u;
    const safe = {
        x: margin + ((_a = size.hem) !== null && _a !== void 0 ? _a : 0),
        y: margin + ((_b = size.hem) !== null && _b !== void 0 ? _b : 0),
        w: W - 2 * (margin + ((_c = size.hem) !== null && _c !== void 0 ? _c : 0)),
        h: H - 2 * (margin + ((_d = size.hem) !== null && _d !== void 0 ? _d : 0)) - ((_e = size.hidden) !== null && _e !== void 0 ? _e : 0) - (r.background === 'waves' ? H * 0.1 : 0),
    };
    const hasArt = r.art.source !== 'none' && Boolean(r.art.key) && assets.art != null;
    const artRatio = (_f = assets.art) !== null && _f !== void 0 ? _f : 1;
    let content = { ...safe };
    const behind = [];
    const front = [];
    // The picture.
    if (hasArt) {
        const place = wide ? (r.art.place === 'full' ? 'full' : 'side') : r.art.place === 'side' ? 'top' : r.art.place;
        if (place === 'full') {
            behind.push({ t: 'image', key: 'art', x: -b, y: -b, w: W + 2 * b, h: H + 2 * b, clip: 'rect', fit: 'cover' });
            behind.push({ t: 'rect', x: -b, y: -b, w: W + 2 * b, h: H + 2 * b, fill: bg, opacity: 0.55 });
        }
        else if (place === 'side') {
            const iw = W * 0.4;
            behind.push({ t: 'image', key: 'art', x: -b, y: -b, w: iw + b, h: H + 2 * b, clip: 'rect', fit: 'cover' });
            content = { x: iw + margin, y: safe.y, w: W - iw - margin - (margin + ((_g = size.hem) !== null && _g !== void 0 ? _g : 0)), h: safe.h };
        }
        else if (place === 'circle') {
            const d = Math.min(safe.w * 0.62, safe.h * 0.36);
            const cy = safe.y + d / 2;
            behind.push({ t: 'circle', cx: W / 2, cy, r: d / 2 + 1.6 * u, fill: accent });
            behind.push({ t: 'image', key: 'art', x: W / 2 - d / 2, y: cy - d / 2, w: d, h: d, clip: 'circle', fit: 'cover' });
            content = { ...safe, y: safe.y + d + 4 * u, h: safe.h - d - 4 * u };
        }
        else {
            const ih = Math.min(H * (tall ? 0.34 : W / H > 0.8 ? 0.3 : 0.42), (W / artRatio) * 1.2);
            behind.push({ t: 'image', key: 'art', x: -b, y: -b, w: W + 2 * b, h: ih + b, clip: 'rect', fit: 'cover' });
            content = { ...safe, y: ih + 5 * u, h: safe.y + safe.h - ih - 5 * u };
        }
    }
    // The frame.
    const artBehindFrame = hasArt && r.art.place !== 'circle';
    if ((r.border || r.layout === 'classic') && !artBehindFrame) {
        const inset = margin * 0.55;
        front.push({ t: 'rect', x: inset, y: inset, w: W - 2 * inset, h: H - 2 * inset - ((_h = size.hidden) !== null && _h !== void 0 ? _h : 0), stroke: accent, sw: 0.55 * u });
        if (r.layout === 'classic') {
            const i2 = inset + 1.2 * u;
            front.push({
                t: 'rect',
                x: i2,
                y: i2,
                w: W - 2 * i2,
                h: H - 2 * i2 - ((_j = size.hidden) !== null && _j !== void 0 ? _j : 0),
                stroke: accent,
                sw: 0.18 * u,
                opacity: 0.6,
            });
        }
    }
    // Decoration that depends on the layout.
    if (r.layout === 'bold' && !hasArt) {
        const d = Math.min(W, H) * 0.75;
        behind.push({ t: 'circle', cx: W - d * 0.18, cy: d * 0.12, r: d / 2, fill: accent, opacity: 0.95 });
    }
    if (r.layout === 'split' && !hasArt) {
        if (wide)
            behind.push({ t: 'rect', x: -b, y: -b, w: W * 0.5 + b, h: H + 2 * b, fill: mix(bg, accent, 0.18) });
        else
            behind.push({ t: 'rect', x: -b, y: -b, w: W + 2 * b, h: H * 0.5 + b, fill: mix(bg, accent, 0.18) });
    }
    // The logo, small at the top.
    let logoH = 0;
    if (r.logo && assets.logo != null) {
        logoH = Math.min(14 * u, content.h * 0.08);
        const lw = Math.min(logoH * (assets.logo || 1), content.w * 0.4);
        const lx = r.align === 'left' || wide ? content.x : W / 2 - lw / 2;
        front.push({ t: 'image', key: 'logo', x: lx, y: content.y, w: lw, h: logoH, clip: 'rect', fit: 'contain' });
        content = { ...content, y: content.y + logoH + 3 * u, h: content.h - logoH - 3 * u };
    }
    const align = r.layout === 'bold' || r.layout === 'minimal' ? 'left' : r.align;
    const inCircle = r.layout === 'retro' && !hasArt && !wide;
    const headColor = inCircle ? readable(bg, accent, 3) : ink;
    // Pull-up banners are read from a few metres away: bigger details.
    const k = tall && banner ? 1.4 : 1;
    // QR code size: scanned from further away on banners.
    const qrSize = r.qr
        ? banner
            ? Math.min(Math.max(Math.min(W, H) * (tall ? 0.3 : 0.32), 150), 400)
            : Math.max(size.tier === 'online' ? 0 : 22, Math.min(W, H) * (tall ? 0.3 : 0.2))
        : 0;
    // Smallest QR code that scans reliably at the distance people stand.
    const minQr = !r.qr ? 0 : banner ? 150 : size.tier === 'print' ? 20 : Math.min(W, H) * 0.14;
    if (wide) {
        // Side by side: the name on the left, the details (and the QR code) on the right.
        const qrW = r.qr ? qrSize + 4 * u : 0;
        const textW = content.w - qrW;
        const left = { x: content.x, y: content.y, w: textW * 0.56, h: content.h };
        const right = { x: content.x + textW * 0.6, y: content.y, w: textW * 0.4, h: content.h };
        const blocksL = [
            textBlock(measure, 'sansbold', r.kicker.toUpperCase(), left, 'left', accentText, 4.2 * u, 2 * u, 1),
            textBlock(measure, r.head, r.headline, left, 'left', headColor, 34 * u * r.scale, 8 * u, 3, 0.95),
        ].filter((x) => x !== null);
        const blocksR = [
            textBlock(measure, r.head === 'pacifico' ? 'sansbold' : r.head, r.when, right, 'left', accentText, 9 * u, 3 * u, 2),
            textBlock(measure, 'sansbold', r.badge, right, 'left', accentText, 6 * u, 2.5 * u, 1),
            textBlock(measure, 'sans', r.subline, right, 'left', ink, 5 * u, 2.4 * u, 3, 1.25),
            textBlock(measure, 'sans', [r.where, r.price].filter(Boolean).join(' · '), right, 'left', ink, 4.6 * u, 2.2 * u, 3, 1.25),
        ].filter((x) => x !== null);
        for (const [blocks, box] of [
            [blocksL, left],
            [blocksR, right],
        ]) {
            const gap = 2.5 * u;
            const total = blocks.reduce((n, bl) => n + bl.h, 0) + gap * Math.max(0, blocks.length - 1);
            let y = box.y + Math.max(0, (box.h - total) / 2);
            for (const bl of blocks) {
                front.push(...bl.draw(y));
                y += bl.h + gap;
            }
        }
        if (r.layout === 'classic' || r.layout === 'split') {
            front.push({ t: 'rect', x: content.x + textW * 0.58, y: content.y + content.h * 0.15, w: 0.25 * u, h: content.h * 0.7, fill: accent });
        }
        if (r.qr) {
            const q = Math.max(minQr, Math.min(qrSize, content.h * (r.cta ? 0.82 : 1)));
            const qx = content.x + content.w - q;
            const qy = content.y + (content.h - q - (r.cta ? 7 * u : 0)) / 2;
            front.push({ t: 'qr', x: qx, y: qy, size: q, fg: '#111111', bg: '#ffffff' });
            if (r.cta) {
                const cta = textBlock(measure, 'sansbold', r.cta, { x: qx - 10 * u, y: 0, w: q + 20 * u, h: 0 }, 'center', ink, 4 * u, 2 * u, 1);
                if (cta)
                    front.push(...cta.draw(qy + q + 2 * u));
            }
        }
    }
    else {
        // A column: kicker, the name, the date, the rest, then the QR code.
        const col = { ...content };
        let headBox = col;
        if (inCircle) {
            const d = Math.min(col.w * 0.86, col.h * 0.5);
            const cy = col.y + d / 2 + 2 * u;
            behind.push({ t: 'circle', cx: W / 2, cy, r: d / 2 + 2.4 * u, fill: r.palette.soft });
            behind.push({ t: 'circle', cx: W / 2, cy, r: d / 2, fill: accent });
            headBox = { x: W / 2 - d * 0.36, y: cy - d * 0.3, w: d * 0.72, h: d * 0.6 };
        }
        const HEAD_MAX = {
            classic: 30,
            bold: 46,
            retro: 30,
            minimal: 28,
            photo: 30,
            festive: 32,
            split: 36,
        };
        const maxHead = HEAD_MAX[r.layout] * (tall ? 1.1 : 1) * u * r.scale;
        let shrink = 1;
        for (let attempt = 0; attempt < 8; attempt++) {
            const s = shrink;
            const kicker = textBlock(measure, 'sansbold', r.kicker.toUpperCase(), col, align, accentText, 3.6 * u * s * k, 1.8 * u, 1);
            const head = textBlock(measure, r.head, r.headline, headBox, r.layout === 'retro' ? 'center' : align, headColor, maxHead * s, 5 * u, 3, 0.95);
            const when = textBlock(measure, r.head === 'pacifico' || r.head === 'archivo' ? 'sansbold' : r.head, r.when, col, align, accentText, 7.2 * u * s * k, 3 * u, 2);
            const sub = textBlock(measure, 'sansbold', r.subline, col, align, ink, 4.4 * u * s * k, 2.2 * u, 3, 1.25);
            const details = textBlock(measure, 'sans', [r.where, r.price].filter(Boolean).join(' · '), col, align, ink, 4 * u * s * k, 2 * u, 3, 1.3);
            const badgeD = r.badge ? 22 * u * s : 0;
            const qr = r.qr ? Math.max(minQr, Math.min(qrSize * s, col.w * 0.5)) : 0;
            const cta = r.qr && r.cta ? textBlock(measure, 'sansbold', r.cta, col, align, ink, 3.6 * u * s * k, 1.8 * u, 1) : null;
            const gap = 3.2 * u * s;
            const flow = [];
            if (kicker && !inCircle)
                flow.push(kicker);
            if (head && !inCircle)
                flow.push(head);
            if (inCircle && head) {
                const hb = head;
                flow.push({
                    h: headBox.y + headBox.h + headBox.h * 0.45 - col.y,
                    draw: () => hb.draw(headBox.y + Math.max(0, (headBox.h - hb.h) / 2)),
                });
            }
            if (r.layout === 'classic') {
                flow.push({
                    h: 0.3 * u,
                    draw: (top) => [
                        {
                            t: 'rect',
                            x: align === 'center' ? W / 2 - col.w * 0.2 : col.x,
                            y: top,
                            w: col.w * 0.4,
                            h: 0.3 * u,
                            fill: accent,
                        },
                    ],
                });
            }
            if (when)
                flow.push(when);
            if (sub)
                flow.push(sub);
            if (details)
                flow.push(details);
            if (badgeD) {
                flow.push({
                    h: badgeD,
                    draw: (top) => {
                        const cx = align === 'center' ? W / 2 : col.x + badgeD / 2;
                        const label = textBlock(measure, 'sansbold', r.badge, { x: cx - badgeD * 0.4, y: 0, w: badgeD * 0.8, h: 0 }, 'center', readable(bg, accent, 3), badgeD * 0.2, badgeD * 0.09, 3, 1.05);
                        const out = [{ t: 'circle', cx, cy: top + badgeD / 2, r: badgeD / 2, fill: accent }];
                        if (label)
                            out.push(...label.draw(top + badgeD / 2 - label.h / 2));
                        return out;
                    },
                });
            }
            const qrBlock = qr
                ? {
                    h: qr + (cta ? cta.h + 1.6 * u : 0),
                    draw: (top) => {
                        const qx = align === 'center' ? W / 2 - qr / 2 : col.x;
                        const out = [{ t: 'qr', x: qx, y: top, size: qr, fg: '#111111', bg: '#ffffff' }];
                        if (cta)
                            out.push(...cta.draw(top + qr + 1.6 * u));
                        return out;
                    },
                }
                : null;
            const total = flow.reduce((n, bl) => n + bl.h, 0) + gap * Math.max(0, flow.length - 1) + (qrBlock ? qrBlock.h + gap * 1.5 : 0);
            if (total > col.h && attempt < 7) {
                shrink *= 0.88;
                continue;
            }
            // Spread out: the name near the top, the QR code at the foot.
            const spare = Math.max(0, col.h - total);
            const lead = inCircle ? 0 : r.layout === 'minimal' ? spare * 0.15 : spare * 0.32;
            let y = col.y + lead;
            for (const bl of flow) {
                front.push(...bl.draw(y));
                y += bl.h + gap;
            }
            if (qrBlock) {
                const qy = Math.max(y + gap * 0.5, col.y + col.h - qrBlock.h);
                front.push(...qrBlock.draw(qy));
            }
            break;
        }
    }
    items.push(...behind, ...front);
    // Previews only: the parts of a banner the printer or the stand covers.
    if (size.hidden)
        items.push({ t: 'guide', kind: 'hidden', x: -b, y: H - size.hidden, w: W + 2 * b, h: size.hidden + b });
    if (size.hem) {
        items.push({ t: 'guide', kind: 'hem', x: size.hem, y: size.hem, w: W - 2 * size.hem, h: H - 2 * size.hem });
    }
    if (size.eyelets) {
        const e = size.hem ? size.hem / 2 : 20;
        const n = Math.max(2, Math.round(W / 500));
        for (let i = 0; i <= n; i++) {
            const x = e + ((W - 2 * e) * i) / n;
            items.push({ t: 'guide', kind: 'eyelet', x, y: e, w: 0, h: 0 }, { t: 'guide', kind: 'eyelet', x, y: H - e, w: 0, h: 0 });
        }
    }
    return { w: W, h: H, bleed: b, items };
}
/** The price tier of a size (what it costs to download). */
function tierOf(size) {
    return size.tier;
}

  return exports;
})();
