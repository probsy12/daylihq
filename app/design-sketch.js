/**
 * Layout sketches: a layout from the library (its background and parts, in
 * percent of the poster) drawn as a small SVG of shapes and colours, with the
 * words as bars. Used on the plan card, where they pick a layout.
 */
window.DayliLayoutSketch = (function () {
  var W = 60;
  var H = 84;
  function hex(c, d) {
    return /^#[0-9a-f]{6}$/i.test(c || '') ? c : d;
  }
  function lum(c) {
    var n = parseInt(c.slice(1), 16);
    var v = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(function (x) {
      x /= 255;
      return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
  }
  function mix(c, k) {
    var n = parseInt(c.slice(1), 16);
    return (
      '#' +
      [(n >> 16) & 255, (n >> 8) & 255, n & 255]
        .map(function (v) {
          return Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k))
            .toString(16)
            .padStart(2, '0');
        })
        .join('')
    );
  }
  function r1(n) {
    return Math.round(n * 10) / 10;
  }
  function rect(x, y, w, h, fill, rx) {
    return '<rect x="' + r1(x) + '" y="' + r1(y) + '" width="' + r1(w) + '" height="' + r1(h) + '"' + (rx ? ' rx="' + rx + '"' : '') + ' fill="' + fill + '"/>';
  }
  function circle(cx, cy, r, fill) {
    return '<circle cx="' + r1(cx) + '" cy="' + r1(cy) + '" r="' + r1(Math.max(0, r)) + '" fill="' + fill + '"/>';
  }
  function background(bg, id) {
    var cs = ((bg && bg.colours) || [])
      .map(function (c) {
        return hex(c, null);
      })
      .filter(Boolean);
    var a = cs[0] || '#efe8da';
    var b = cs[1] || mix(a, -0.3);
    var full = '<rect width="' + W + '" height="' + H + '"';
    switch (bg && bg.kind) {
      case 'gradient':
        return '<defs><linearGradient id="g' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + a + '"/><stop offset="1" stop-color="' + b + '"/></linearGradient></defs>' + full + ' fill="url(#g' + id + ')"/>';
      case 'photo':
        return (
          '<defs><linearGradient id="g' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + mix(a, -0.2) + '"/><stop offset=".55" stop-color="' + b + '"/><stop offset="1" stop-color="' + mix(b, -0.5) + '"/></linearGradient></defs>' +
          full + ' fill="url(#g' + id + ')"/><path d="M0 60 L12 48 L22 55 L34 42 L48 52 L60 46 L60 70 L0 70 Z" fill="' + mix(b, -0.4) + '" opacity=".55"/>' + circle(45, 26, 3.5, mix(a, 0.6))
        );
      case 'pattern':
        return '<defs><pattern id="p' + id + '" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(30)"><rect width="6" height="6" fill="' + a + '"/><rect width="3" height="6" fill="' + b + '" opacity=".35"/></pattern></defs>' + full + ' fill="url(#p' + id + ')"/>';
      case 'illustration':
        return full + ' fill="' + a + '"/><circle cx="8" cy="10" r="9" fill="' + b + '" opacity=".35"/><circle cx="54" cy="70" r="12" fill="' + b + '" opacity=".3"/><path d="M0 76 Q15 68 30 76 T60 74 L60 84 L0 84 Z" fill="' + b + '" opacity=".35"/>';
      case 'texture':
        return full + ' fill="' + a + '"/>' + full + ' fill="' + b + '" opacity=".12"/><path d="M0 20 L60 18 M0 50 L60 53 M0 70 L60 68" stroke="' + b + '" stroke-width=".6" opacity=".3"/>';
      default:
        return full + ' fill="' + a + '"/>';
    }
  }
  /** The colour behind a point: the top-most filled part under it, else the background. */
  function under(spec, parts, x, y, before) {
    var c = hex(spec.background && spec.background.colours && spec.background.colours[0], '#efe8da');
    parts.slice(0, before).forEach(function (p) {
      if (p.kind === 'title' || p.kind === 'text') return;
      if (x >= p.x && x <= p.x + p.w && y >= p.y && y <= p.y + p.h) c = hex(p.colour, c);
    });
    return c;
  }
  function bars(p, colour, heavy) {
    var n = Math.max(1, Math.min(8, Math.round(p.lines || 1)));
    var x = (p.x / 100) * W;
    var y = (p.y / 100) * H;
    var w = (p.w / 100) * W;
    var h = (p.h / 100) * H;
    var gap = n > 1 ? Math.min(1.4, h / n / 3) : 0;
    var bh = Math.max(heavy ? 1.6 : 0.9, (h - gap * (n - 1)) / n);
    var centre = p.shape !== 'rect' || w < W * 0.6;
    var out = '';
    for (var i = 0; i < n; i++) {
      var lw = heavy ? w * (i % 2 ? 0.85 : 1) : w * [1, 0.8, 0.9, 0.7][i % 4];
      out += rect(centre ? x + (w - lw) / 2 : x, y + i * (bh + gap), lw, Math.min(bh, heavy ? 9 : 3.2), colour, heavy ? 1.2 : 0.8);
    }
    return out;
  }
  function part(spec, parts, p, i) {
    var x = (p.x / 100) * W;
    var y = (p.y / 100) * H;
    var w = (p.w / 100) * W;
    var h = (p.h / 100) * H;
    var c = hex(p.colour, '#c8862f');
    var cx = x + w / 2;
    var cy = y + h / 2;
    var m = Math.min(w, h);
    if (p.kind === 'title' || p.kind === 'text') {
      if (p.shape === 'arc') {
        var rr = Math.max(w, h) / 2;
        return '<path d="M' + r1(cx - rr * 0.9) + ' ' + r1(cy + rr * 0.3) + ' A' + r1(rr) + ' ' + r1(rr) + ' 0 0 1 ' + r1(cx + rr * 0.9) + ' ' + r1(cy + rr * 0.3) + '" fill="none" stroke="' + c + '" stroke-width="' + (p.kind === 'title' ? 3.2 : 1.6) + '" stroke-dasharray="' + (p.kind === 'title' ? '3 1' : '2 1') + '"/>';
      }
      var bg = under(spec, parts, cx, cy, i);
      var col = hex(p.colour, null) && Math.abs(lum(c) - lum(bg)) > 0.25 ? c : lum(bg) > 0.4 ? '#2b2620' : '#ffffff';
      return bars(p, col, p.kind === 'title');
    }
    switch (p.kind) {
      case 'picture':
        if (p.shape === 'circle') return circle(cx, cy, m / 2, c) + circle(cx, cy, m / 3.2, mix(c, 0.35));
        if (p.shape === 'rect' || p.shape === 'rounded')
          return (
            rect(x, y, w, h, c, p.shape === 'rounded' ? 2 : 0) +
            circle(cx, cy - h * 0.05, m / 4, mix(c, 0.35)) +
            '<path d="M' + r1(x) + ' ' + r1(y + h) + ' L' + r1(x + w * 0.35) + ' ' + r1(y + h * 0.62) + ' L' + r1(x + w * 0.6) + ' ' + r1(y + h * 0.8) + ' L' + r1(x + w) + ' ' + r1(y + h * 0.55) + ' L' + r1(x + w) + ' ' + r1(y + h) + ' Z" fill="' + mix(c, -0.3) + '"/>'
          );
        return '<ellipse cx="' + r1(cx) + '" cy="' + r1(cy) + '" rx="' + r1(w / 2) + '" ry="' + r1(h / 2) + '" fill="' + c + '"/><ellipse cx="' + r1(cx - w * 0.08) + '" cy="' + r1(cy - h * 0.1) + '" rx="' + r1(w / 4) + '" ry="' + r1(h / 4) + '" fill="' + mix(c, 0.35) + '"/>';
      case 'box':
        return rect(x, y, w, h, c, p.shape === 'rect' ? 0.5 : 1.8);
      case 'band':
        return rect(x, y, w, h, c);
      case 'badge':
        return p.shape === 'rect' || p.shape === 'rounded' ? rect(x, y, w, h, c, 2.5) : circle(cx, cy, m / 2, c);
      case 'ring':
        return '<circle cx="' + r1(cx) + '" cy="' + r1(cy) + '" r="' + r1(Math.max(0.5, m / 2 - 2)) + '" fill="none" stroke="' + c + '" stroke-width="4"/>';
      case 'banner':
        return '<path d="M' + r1(x) + ' ' + r1(y) + ' L' + r1(x + w) + ' ' + r1(y) + ' L' + r1(x + w - 2) + ' ' + r1(cy) + ' L' + r1(x + w) + ' ' + r1(y + h) + ' L' + r1(x) + ' ' + r1(y + h) + ' L' + r1(x + 2) + ' ' + r1(cy) + ' Z" fill="' + c + '"/>';
      case 'burst': {
        var pts = [];
        for (var k = 0; k < 24; k++) {
          var a = (Math.PI * 2 * k) / 24;
          var rad = k % 2 ? (m / 2) * 0.72 : m / 2;
          pts.push(r1(cx + rad * Math.cos(a)) + ',' + r1(cy + rad * Math.sin(a)));
        }
        return '<polygon points="' + pts.join(' ') + '" fill="' + c + '"/>';
      }
      case 'logos': {
        var n = p.count ? Math.max(1, Math.min(6, Math.round(p.count))) : Math.max(2, Math.min(6, Math.round(w / 8)));
        var out = '';
        for (var j = 0; j < n; j++) out += '<circle cx="' + r1(x + (w / n) * (j + 0.5)) + '" cy="' + r1(cy) + '" r="' + r1(Math.min(h / 2, w / n / 2.6)) + '" fill="#9a958b" opacity=".75"/>';
        return out;
      }
      default:
        if (p.shape === 'triangle') return '<polygon points="' + r1(x) + ',' + r1(y) + ' ' + r1(x + w) + ',' + r1(y) + ' ' + r1(cx) + ',' + r1(y + h) + '" fill="' + c + '"/>';
        if (p.shape === 'circle') return circle(cx, cy, m / 2, c);
        if (p.shape === 'blob') return '<ellipse cx="' + r1(cx) + '" cy="' + r1(cy) + '" rx="' + r1(w / 2) + '" ry="' + r1(h / 2) + '" fill="' + c + '"/>';
        return rect(x, y, w, h, c, p.shape === 'rounded' ? 1.8 : 0);
    }
  }
  /** The sketch as an SVG string; `id` keeps its gradients apart from other sketches on the page. */
  function sketch(spec, id) {
    var key = String(id || 'x').replace(/[^\w-]/g, '');
    var parts = ((spec && spec.parts) || []).filter(function (p) {
      return [p.x, p.y, p.w, p.h].every(function (v) {
        return typeof v === 'number' && isFinite(v);
      });
    });
    return (
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" aria-hidden="true">' +
      background(spec && spec.background, key) +
      parts
        .map(function (p, i) {
          return part(spec, parts, p, i);
        })
        .join('') +
      '</svg>'
    );
  }
  /**
   * A layout in someone's colours, to preview it: its colours, darkest to
   * lightest, swapped for theirs (the background takes their first colour).
   */
  function recolour(spec, palette) {
    var pal = (palette || []).filter(function (c) {
      return hex(c, null);
    });
    if (!pal.length || !spec) return spec;
    var light = function (c) {
      var n = parseInt(c.slice(1), 16);
      return 0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255);
    };
    var bgs = ((spec.background && spec.background.colours) || []).filter(function (c) {
      return hex(c, null);
    });
    var used = bgs.concat(
      (spec.parts || [])
        .filter(function (p) {
          return p.kind !== 'title' && p.kind !== 'text' && hex(p.colour, null);
        })
        .map(function (p) {
          return p.colour;
        }),
    );
    used = used
      .filter(function (c, i) {
        return used.indexOf(c) === i;
      })
      .sort(function (a, b) {
        return light(a) - light(b);
      });
    var sorted = pal.slice().sort(function (a, b) {
      return light(a) - light(b);
    });
    var map = {};
    used.forEach(function (c, i) {
      map[c] = sorted[Math.round((i * (sorted.length - 1)) / Math.max(1, used.length - 1))];
    });
    if (bgs[0]) map[bgs[0]] = pal[0];
    return Object.assign({}, spec, {
      background: Object.assign({}, spec.background, {
        colours: bgs.map(function (c) {
          return map[c] || c;
        }),
      }),
      parts: (spec.parts || []).map(function (p) {
        return p.kind !== 'title' && p.kind !== 'text' && map[p.colour] ? Object.assign({}, p, { colour: map[p.colour] }) : p;
      }),
    });
  }
  return { sketch: sketch, recolour: recolour };
})();
