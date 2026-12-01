/* Dayli HQ: editing a poster by hand, like Canva (Posters & banners → Edit).
 *
 * The poster's words layer (an SVG, set by Claude Haiku over the painted
 * artwork) opens full screen. Click any words to pick them, click again (or
 * double-click) to type straight onto the poster. Drag to move, drag a corner
 * to size, the round handle to turn. A bar of tools for what's picked (font,
 * size, colour, capitals, effects, arrange), and panels: Text (add words,
 * font pairs), Elements (badges, shapes), Uploads (their pictures), Artwork
 * (darken behind words, the QR code), Layers, and Dayli Designer. Colours come
 * from the artwork. Effects: shadow, outline, neon, highlight, gradient,
 * letter spacing, curve, see-through. Centre guides, a print-safe warning,
 * undo and redo. On a phone the panels are a sheet at the bottom.
 *
 * Each piece is wrapped in <g data-dz> holding its move, size and turn
 * (data-tx, data-ty, data-s, data-r, about its middle data-cx, data-cy), so
 * the saved SVG is still an ordinary drawing Haiku can carry on changing.
 * Pictures are <image data-upload="owner/design/file">: the screen adds the
 * picture itself when it draws them. Effects live in <defs data-dzdefs>.
 * Plain browser JavaScript. */
window.DayliPosterEditor = (function () {
  'use strict';
  var NS = 'http://www.w3.org/2000/svg';
  // [family, what it's like, group]
  var FONTS = [
    ['Bebas', 'Tall', 'Bold and tall'],
    ['Anton', 'Tall heavy', 'Bold and tall'],
    ['Oswald', 'Condensed', 'Bold and tall'],
    ['Archivo', 'Heavy', 'Bold and tall'],
    ['Montserrat', 'Black', 'Bold and tall'],
    ['Poppins', 'Modern', 'Bold and tall'],
    ['SansB', 'Rounded', 'Bold and tall'],
    ['Script', 'Brush', 'Script and handwritten'],
    ['Lobster', 'Retro script', 'Script and handwritten'],
    ['Dancing', 'Flowing', 'Script and handwritten'],
    ['Vibes', 'Elegant', 'Script and handwritten'],
    ['Shrikhand', 'Fat retro', 'Script and handwritten'],
    ['Marker', 'Felt pen', 'Script and handwritten'],
    ['Caveat', 'Handwriting', 'Script and handwritten'],
    ['Slab', 'Slab', 'Serif and classic'],
    ['Ultra', 'Fat slab', 'Serif and classic'],
    ['Abril', 'Display', 'Serif and classic'],
    ['Playfair', 'Serif', 'Serif and classic'],
    ['DMSerif', 'Soft serif', 'Serif and classic'],
    ['Cinzel', 'Classical', 'Serif and classic'],
    ['Bangers', 'Comic', 'Fun and display'],
    ['Monoton', 'Neon lines', 'Fun and display'],
    ['Righteous', 'Retro', 'Fun and display'],
    ['Bungee', 'Signage', 'Fun and display'],
    ['Fredoka', 'Playful', 'Fun and display'],
    ['Stencil', 'Stencil', 'Fun and display'],
    ['Festive', 'Christmas', 'Seasonal'],
    ['Creepster', 'Halloween', 'Seasonal'],
    ['Western', 'Western', 'Seasonal'],
  ];
  var PAIRS = [
    { name: 'Party night', a: ['Bebas', 'HOUSE PARTY', '#ffffff'], b: ['Script', 'all night long', '#ff4fa8'] },
    { name: 'Gig', a: ['Archivo', 'LIVE MUSIC', '#ffffff'], b: ['Bebas', 'DOORS 8PM', '#ffd21a'] },
    { name: 'Village fair', a: ['Ultra', 'Summer Fair', '#fff6e3'], b: ['Script', 'fun for all the family', '#ffd21a'] },
    { name: 'Elegant', a: ['Playfair', 'Charity Ball', '#ffffff'], b: ['DMSerif', 'black tie · dinner · dancing', '#e8d29a'] },
    { name: 'Quiz', a: ['Slab', 'QUIZ NIGHT', '#ffffff'], b: ['SansB', 'teams of up to six', '#ffd21a'] },
  ];
  // Rows of colours: neutrals, then each hue from light to deep, then metallic-looking tones.
  var BASICS = [
    '#ffffff', '#f4efe4', '#d9d6cf', '#9a978f', '#55524c', '#1c1a17', '#000000',
    '#ffd6d6', '#ff8a8a', '#ff4d4d', '#e02424', '#b4161b', '#7a0d12', '#4a070a',
    '#ffe2c4', '#ffb46b', '#ff8a1f', '#f26b0f', '#c7520a', '#8a3a06', '#5a2604',
    '#fff6c2', '#ffe766', '#ffd21a', '#f5b800', '#c99400', '#8a6600', '#5a4300',
    '#dcf5d2', '#9be08a', '#4cc24a', '#2f9e44', '#2f6b4f', '#1e5a36', '#0f3a22',
    '#d3f4f2', '#7fe0d8', '#22c3b7', '#15998f', '#22a3c9', '#0f6f8a', '#0a4a5c',
    '#dbe6ff', '#9db8ff', '#5b85f5', '#3a61c9', '#2340a0', '#172a6e', '#0d1a45',
    '#ece0ff', '#c8a8ff', '#9b6bff', '#7c3aed', '#5b21b6', '#3f1580', '#260b4f',
    '#ffe0f0', '#ff9fd0', '#ff3fa4', '#e0245e', '#b3125f', '#7f0d44', '#4f082b',
    '#e8d29a', '#d4af37', '#b8860b', '#c0c0c0', '#a8a9ad', '#cd7f32', '#8c5a2b',
  ];
  var recent = [];
  try {
    recent = JSON.parse(localStorage.getItem('dayli-pe-recent') || '[]').slice(0, 8);
  } catch (e) {
    recent = [];
  }
  function useColour(c) {
    recent = [c].concat(recent.filter(function (x) { return x !== c; })).slice(0, 8);
    try {
      localStorage.setItem('dayli-pe-recent', JSON.stringify(recent));
    } catch (e) {
      /* a private window: they're kept for this visit only */
    }
  }
  var EFFECTS = [
    ['none', 'None'],
    ['shadow', 'Shadow'],
    ['outline', 'Outline'],
    ['neon', 'Neon'],
    ['highlight', 'Highlight'],
    ['gradient', 'Gradient'],
  ];
  var SHAPES = [
    ['badge', 'Round badge'],
    ['burst', 'Starburst'],
    ['band', 'Band'],
    ['pill', 'Label'],
    ['box', 'Box'],
    ['line', 'Line'],
    ['star', 'Star'],
    ['heart', 'Heart'],
    ['arrow', 'Arrow'],
  ];
  var ICONS = {
    text: '<path d="M5 6h14M12 6v13M8 19h8"/>',
    elements: '<circle cx="8" cy="8" r="3.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/><path d="M15 4l4 6h-8z"/>',
    uploads: '<path d="M12 16V5M7 10l5-5 5 5M5 19h14"/>',
    artwork: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 16l5-5 4 4 3-3 4 4"/>',
    layers: '<path d="M12 4l8 4-8 4-8-4zM4 12l8 4 8-4M4 16l8 4 8-4"/>',
    ai: '<path d="M12 3l2 5 5 2-5 2-2 5-2-5-5-2 5-2z"/><path d="M19 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/>',
  };
  var TABS = [
    ['text', 'Text'],
    ['elements', 'Elements'],
    ['uploads', 'Uploads'],
    ['artwork', 'Artwork'],
    ['layers', 'Layers'],
    ['ai', 'Dayli Designer'],
  ];

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function num(v, d) {
    var n = parseFloat(v);
    return isFinite(n) ? n : d;
  }
  function each(list, fn) {
    Array.prototype.forEach.call(list || [], fn);
  }
  function hex(c) {
    if (/^#[0-9a-f]{6}$/i.test(c)) return c.toLowerCase();
    if (/^#[0-9a-f]{3}$/i.test(c)) return '#' + c.slice(1).split('').map(function (x) { return x + x; }).join('').toLowerCase();
    var m = /rgb\(\s*(\d+)\D+(\d+)\D+(\d+)/.exec(c || '');
    if (m) return '#' + [m[1], m[2], m[3]].map(function (v) { return Number(v).toString(16).padStart(2, '0'); }).join('');
    return c === 'black' ? '#000000' : '#ffffff';
  }
  function rgb(c) {
    var h = hex(c);
    return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  }
  function light(c) {
    var v = rgb(c);
    return 0.299 * v[0] + 0.587 * v[1] + 0.114 * v[2] > 150;
  }
  function mix(a, b, t) {
    var x = rgb(a);
    var y = rgb(b);
    return '#' + [0, 1, 2].map(function (i) { return Math.round(x[i] + (y[i] - x[i]) * t).toString(16).padStart(2, '0'); }).join('');
  }
  function uid() {
    return Math.random().toString(36).slice(2, 8);
  }

  /** Up to 8 strong colours from the artwork (for the swatches). */
  function artColours(url) {
    return new Promise(function (ok) {
      if (!url) return ok([]);
      var img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = function () {
        try {
          var c = document.createElement('canvas');
          c.width = 64;
          c.height = Math.max(8, Math.round((64 * img.naturalHeight) / img.naturalWidth));
          var x = c.getContext('2d');
          x.drawImage(img, 0, 0, c.width, c.height);
          var d = x.getImageData(0, 0, c.width, c.height).data;
          var buckets = {};
          for (var i = 0; i < d.length; i += 4) {
            var k = (d[i] >> 4) + ',' + (d[i + 1] >> 4) + ',' + (d[i + 2] >> 4);
            var b = buckets[k] || (buckets[k] = { n: 0, r: 0, g: 0, b: 0 });
            b.n++;
            b.r += d[i];
            b.g += d[i + 1];
            b.b += d[i + 2];
          }
          var list = Object.keys(buckets)
            .map(function (k) {
              var b = buckets[k];
              var r = b.r / b.n;
              var g = b.g / b.n;
              var bl = b.b / b.n;
              var sat = Math.max(r, g, bl) - Math.min(r, g, bl);
              return { c: '#' + [r, g, bl].map(function (v) { return Math.round(v).toString(16).padStart(2, '0'); }).join(''), score: b.n * (1 + sat / 64) };
            })
            .sort(function (a, b) { return b.score - a.score; });
          var out = [];
          list.forEach(function (it) {
            if (out.length >= 8) return;
            var far = out.every(function (o2) {
              var p = rgb(o2);
              var q = rgb(it.c);
              return Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2]) > 90;
            });
            if (far) out.push(it.c);
          });
          ok(out);
        } catch (e) {
          ok([]);
        }
      };
      img.onerror = function () {
        ok([]);
      };
      img.src = url;
    });
  }

  function shapeMarkup(kind, w) {
    var r = w / 2;
    var fill = '#ff3fa4';
    if (kind === 'badge') return '<circle cx="0" cy="0" r="' + r + '" fill="' + fill + '"/>';
    if (kind === 'burst' || kind === 'star') {
      var n = kind === 'burst' ? 16 : 5;
      var inner = kind === 'burst' ? 0.82 : 0.45;
      var pts = [];
      for (var i = 0; i < n * 2; i++) {
        var a = (Math.PI * i) / n - Math.PI / 2;
        var rr = i % 2 ? r * inner : r;
        pts.push((rr * Math.cos(a)).toFixed(1) + ',' + (rr * Math.sin(a)).toFixed(1));
      }
      return '<polygon points="' + pts.join(' ') + '" fill="' + (kind === 'star' ? '#ffd21a' : fill) + '"/>';
    }
    if (kind === 'band') return '<rect x="' + -w + '" y="' + -w * 0.11 + '" width="' + w * 2 + '" height="' + w * 0.22 + '" fill="#1c1a17" opacity=".85"/>';
    if (kind === 'pill') return '<rect x="' + -r * 1.4 + '" y="' + -r * 0.32 + '" width="' + r * 2.8 + '" height="' + r * 0.64 + '" rx="' + r * 0.32 + '" fill="' + fill + '"/>';
    if (kind === 'box') return '<rect x="' + -r + '" y="' + -r + '" width="' + w + '" height="' + w + '" rx="' + w * 0.06 + '" fill="#ffffff"/>';
    if (kind === 'line') return '<rect x="' + -w + '" y="' + -w * 0.012 + '" width="' + w * 2 + '" height="' + w * 0.024 + '" fill="#ffffff"/>';
    if (kind === 'heart') return '<path transform="scale(' + (w / 100).toFixed(3) + ')" d="M0 35 C-60 -5 -45 -55 0 -25 C45 -55 60 -5 0 35 Z" fill="#e0245e"/>';
    return '<path transform="scale(' + (w / 100).toFixed(3) + ')" d="M-50 -12 H15 V-32 L50 0 L15 32 V12 H-50 Z" fill="#ffffff"/>';
  }

  /**
   * Opens the editor full screen. o: { svg, frame, art (picture URL or null),
   * kitDefs, picture(path) → Promise<url>, upload(file) → Promise<{path, url,
   * w, h}>, paintedTitle (painted into the artwork, not editable here),
   * changesLeft, sizes (other sizes this design has, for "apply to all"),
   * onDone(svg, { allSizes, edits }), onCancel(), onAI(svg, message) }.
   */
  function open(host, o) {
    var frame = o.frame;
    var past = [];
    var ahead = [];
    var sel = null;
    var drag = null;
    var editing = null;
    var tab = null;
    var sheet = null;
    var panelMode = null;
    var colourTarget = 'fill';
    var palette = [];
    var originals = {};

    var root = document.createElement('div');
    root.className = 'pe pe-full';
    root.innerHTML =
      '<header class="pe-top">' +
      '<button type="button" class="pe-plain" data-cancel>Cancel</button>' +
      '<div class="pe-ctx" data-ctx></div>' +
      '<div class="pe-acts"><button type="button" class="pe-plain" data-undo disabled>Undo</button><button type="button" class="pe-plain" data-redo disabled>Redo</button><button type="button" class="btn primary small" data-done>Done</button></div>' +
      '</header>' +
      '<div class="pe-body">' +
      '<nav class="pe-rail" data-rail>' +
      TABS.map(function (t) {
        return '<button type="button" data-tab="' + t[0] + '"><svg viewBox="0 0 24 24">' + ICONS[t[0]] + '</svg><span>' + t[1] + '</span></button>';
      }).join('') +
      '</nav>' +
      '<aside class="pe-panel" data-panel hidden></aside>' +
      '<main class="pe-stage" data-stage><div class="pe-paper" data-paper>' +
      '<div class="pe-box" data-box hidden><i data-h="nw"></i><i data-h="ne"></i><i data-h="sw"></i><i data-h="se"></i><b data-h="rot" title="Turn"></b></div>' +
      '<div class="pe-mini" data-mini hidden></div>' +
      '<div class="pe-vguide" data-vg hidden></div><div class="pe-hguide" data-hg hidden></div>' +
      '</div><div class="pe-status" data-status></div></main>' +
      '<aside class="pe-side" data-side></aside>' +
      '</div>';
    host.appendChild(root);
    document.body.classList.add('pe-open');
    var $ = function (q) {
      return root.querySelector(q);
    };
    var paper = $('[data-paper]');
    var stage = $('[data-stage]');
    var box = $('[data-box]');
    var mini = $('[data-mini]');
    var vguide = $('[data-vg]');
    var hguide = $('[data-hg]');
    var ctxBar = $('[data-ctx]');
    var panel = $('[data-panel]');
    var side = $('[data-side]');
    var status = $('[data-status]');

    // --- the drawing -----------------------------------------------------------
    var svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 ' + frame.w + ' ' + frame.h);
    svg.setAttribute('class', 'pe-svg');
    paper.insertBefore(svg, box);
    var kit = document.createElementNS(NS, 'g');
    kit.innerHTML = o.kitDefs || '';
    svg.appendChild(kit);
    var artEl = null;
    if (o.art) {
      artEl = document.createElementNS(NS, 'image');
      artEl.setAttribute('href', o.art);
      artEl.setAttribute('width', frame.w);
      artEl.setAttribute('height', frame.h);
      artEl.setAttribute('preserveAspectRatio', 'none');
      artEl.setAttribute('class', 'pe-art');
      svg.appendChild(artEl);
    }
    var layer = document.createElementNS(NS, 'g');
    layer.setAttribute('class', 'pe-layer');
    svg.appendChild(layer);
    var guides = document.createElementNS(NS, 'g');
    guides.setAttribute('class', 'pe-guides');
    var trim = frame.bleed;
    guides.innerHTML =
      '<rect x="' + trim + '" y="' + trim + '" width="' + (frame.w - 2 * trim) + '" height="' + (frame.h - 2 * trim) + '" fill="none" stroke="#fff" stroke-width="2" stroke-dasharray="10 8" opacity=".9"/>' +
      '<rect x="' + trim + '" y="' + trim + '" width="' + (frame.w - 2 * trim) + '" height="' + (frame.h - 2 * trim) + '" fill="none" stroke="#000" stroke-width="2" stroke-dasharray="10 8" stroke-dashoffset="9" opacity=".5"/>' +
      (frame.qr
        ? '<rect x="' + frame.qr.x + '" y="' + frame.qr.y + '" width="' + frame.qr.size + '" height="' + frame.qr.size + '" rx="10" fill="#fff" opacity=".92"/><text x="' + (frame.qr.x + frame.qr.size / 2) + '" y="' + (frame.qr.y + frame.qr.size / 2 + 8) + '" text-anchor="middle" font-family="system-ui, sans-serif" font-size="' + Math.round(frame.qr.size / 8) + '" fill="#555">QR code</text>'
        : '');
    svg.appendChild(guides);
    var defs = null;

    function load(text) {
      var doc = new DOMParser().parseFromString(text || '', 'image/svg+xml');
      // Words it can't read are never loaded (saving would put the browser's error over them).
      if (doc.getElementsByTagName('parsererror').length || !doc.documentElement || doc.documentElement.localName !== 'svg') throw new Error('The words couldn’t be read, so they can’t be edited. Ask Dayli Designer to set them again.');
      var src = doc.documentElement;
      layer.innerHTML = '';
      each(Array.prototype.slice.call(src.childNodes), function (n) {
        if (n.nodeType === 1) layer.appendChild(document.importNode(n, true));
      });
      defs = layer.querySelector('defs[data-dzdefs]');
      if (!defs) {
        defs = document.createElementNS(NS, 'defs');
        defs.setAttribute('data-dzdefs', '1');
        layer.insertBefore(defs, layer.firstChild);
      }
      flatten();
      wrapAll();
      pieces().forEach(function (g) {
        var t = textOf(g);
        if (t) originals[g.getAttribute('data-id')] = { text: textValue(t), font: fontOf(t), fill: fillOf(t) };
      });
      return showPictures();
    }

    /** Lines of words grouped together come apart, so each can be moved. */
    function flatten() {
      each(Array.prototype.slice.call(layer.children), function (g) {
        if (g.localName !== 'g' || g.hasAttribute('data-dz') || g.getAttribute('transform')) return;
        var kids = Array.prototype.slice.call(g.children);
        if (!kids.length || !kids.every(function (k) { return k.localName === 'text'; })) return;
        kids.forEach(function (t) {
          each(Array.prototype.slice.call(g.attributes), function (a) {
            if (a.name === 'id' || a.name === 'class') return;
            if (!t.hasAttribute(a.name)) t.setAttribute(a.name, a.value);
          });
          layer.insertBefore(t, g);
        });
        g.remove();
      });
    }
    function isPiece(el) {
      return el && el.localName !== 'defs' && el.localName !== 'style' && el.localName !== 'title';
    }
    function pieces() {
      return Array.prototype.slice.call(layer.children).filter(function (g) {
        return g.localName === 'g' && g.hasAttribute('data-dz');
      });
    }
    function wrapAll() {
      each(Array.prototype.slice.call(layer.children), function (el) {
        if (!isPiece(el)) return;
        if (el.localName === 'g' && el.hasAttribute('data-dz')) return;
        wrap(el);
      });
      pieces().forEach(function (g) {
        if (!g.getAttribute('data-id')) g.setAttribute('data-id', uid());
        // A piece filling (nearly) the whole page is a background: not picked up.
        var b = safeBox(g);
        if (b && b.width * b.height > frame.w * frame.h * 0.85 && !textOf(g)) g.setAttribute('data-fixed', '1');
      });
    }
    function wrap(el) {
      var g = document.createElementNS(NS, 'g');
      g.setAttribute('data-dz', '1');
      g.setAttribute('data-id', uid());
      layer.insertBefore(g, el);
      g.appendChild(el);
      centre(g);
      g.setAttribute('data-tx', '0');
      g.setAttribute('data-ty', '0');
      g.setAttribute('data-s', '1');
      g.setAttribute('data-r', '0');
      return g;
    }
    function safeBox(el) {
      try {
        return el.getBBox();
      } catch (e) {
        return null;
      }
    }
    function centre(g) {
      var b = safeBox(g) || { x: 0, y: 0, width: 0, height: 0 };
      // Keeps the piece where it is on the page when its middle moves.
      var oldCx = num(g.getAttribute('data-cx'), null);
      var oldCy = num(g.getAttribute('data-cy'), null);
      var cx = b.x + b.width / 2;
      var cy = b.y + b.height / 2;
      if (oldCx !== null && g.hasAttribute('data-s')) {
        var s = num(g.getAttribute('data-s'), 1);
        var r = (num(g.getAttribute('data-r'), 0) * Math.PI) / 180;
        var dx = cx - oldCx;
        var dy = cy - oldCy;
        var mx = s * (dx * Math.cos(r) - dy * Math.sin(r)) - dx;
        var my = s * (dx * Math.sin(r) + dy * Math.cos(r)) - dy;
        g.setAttribute('data-tx', (num(g.getAttribute('data-tx'), 0) + mx).toFixed(1));
        g.setAttribute('data-ty', (num(g.getAttribute('data-ty'), 0) + my).toFixed(1));
      }
      g.setAttribute('data-cx', cx.toFixed(1));
      g.setAttribute('data-cy', cy.toFixed(1));
    }
    function place(g) {
      var tx = num(g.getAttribute('data-tx'), 0);
      var ty = num(g.getAttribute('data-ty'), 0);
      var s = num(g.getAttribute('data-s'), 1);
      var r = num(g.getAttribute('data-r'), 0);
      var cx = num(g.getAttribute('data-cx'), 0);
      var cy = num(g.getAttribute('data-cy'), 0);
      g.setAttribute(
        'transform',
        'translate(' + (tx + cx).toFixed(1) + ' ' + (ty + cy).toFixed(1) + ') rotate(' + r.toFixed(1) + ') scale(' + s.toFixed(3) + ') translate(' + (-cx).toFixed(1) + ' ' + (-cy).toFixed(1) + ')',
      );
    }
    /** The piece's box on the page, in poster units. */
    function pageBox(g) {
      var b = safeBox(g);
      if (!b) return null;
      var tr = g.transform && g.transform.baseVal.consolidate();
      var inv = tr ? tr.matrix : svg.createSVGMatrix();
      var pts = [
        [b.x, b.y],
        [b.x + b.width, b.y],
        [b.x, b.y + b.height],
        [b.x + b.width, b.y + b.height],
      ].map(function (p) {
        var q = svg.createSVGPoint();
        q.x = p[0];
        q.y = p[1];
        return q.matrixTransform(inv);
      });
      var xs = pts.map(function (p) { return p.x; });
      var ys = pts.map(function (p) { return p.y; });
      return { x: Math.min.apply(null, xs), y: Math.min.apply(null, ys), x2: Math.max.apply(null, xs), y2: Math.max.apply(null, ys) };
    }

    /** Their pictures, shown while editing (saved without the picture itself). */
    function showPictures() {
      var imgs = Array.prototype.slice.call(layer.querySelectorAll('image[data-upload]'));
      return Promise.all(
        imgs.map(function (im) {
          return Promise.resolve(o.picture(im.getAttribute('data-upload'))).then(function (url) {
            if (url) im.setAttribute('href', url);
          });
        }),
      );
    }

    // --- undo ----------------------------------------------------------------------
    function snapshot() {
      return layer.innerHTML;
    }
    function remember() {
      past.push(snapshot());
      if (past.length > 80) past.shift();
      ahead = [];
      undoButtons();
    }
    function undoButtons() {
      $('[data-undo]').disabled = !past.length;
      $('[data-redo]').disabled = !ahead.length;
    }
    function restore(html) {
      var id = sel && sel.getAttribute('data-id');
      layer.innerHTML = html;
      defs = layer.querySelector('defs[data-dzdefs]');
      showPictures();
      select(id ? layer.querySelector('g[data-id="' + id + '"]') : null);
    }
    function undo() {
      if (editing) stopEditing(true);
      if (!past.length) return;
      ahead.push(snapshot());
      restore(past.pop());
      undoButtons();
    }
    function redo() {
      if (!ahead.length) return;
      past.push(snapshot());
      restore(ahead.pop());
      undoButtons();
    }

    // --- pieces -----------------------------------------------------------------------
    function textOf(g) {
      return g ? g.querySelector(':scope > text') : null;
    }
    function shapeOf(g) {
      if (!g) return null;
      var kids = Array.prototype.slice.call(g.children);
      return (
        kids.filter(function (k) {
          return k.localName !== 'text' && !k.hasAttribute('data-hl') && k.localName !== 'image';
        })[0] || null
      );
    }
    function imageOf(g) {
      return g ? g.querySelector(':scope > image') : null;
    }
    function textValue(t) {
      return t.textContent.replace(/\s+/g, ' ').trim();
    }
    function attr(t, name) {
      var v = t.getAttribute(name);
      if (v) return v;
      var kid = t.querySelector('[' + name + ']');
      return kid ? kid.getAttribute(name) : '';
    }
    function setAttr(t, name, value) {
      each(t.querySelectorAll('[' + name + ']'), function (k) {
        k.removeAttribute(name);
      });
      if (value == null) t.removeAttribute(name);
      else t.setAttribute(name, value);
    }
    function fontOf(t) {
      return attr(t, 'font-family').split(',')[0].replace(/['"]/g, '').trim() || 'Bebas';
    }
    function fontSize(t) {
      return num(attr(t, 'font-size'), 60);
    }
    function fillOf(t) {
      var g = t.closest('g[data-dz]');
      var solid = g && g.getAttribute('data-fill');
      var f = attr(t, 'fill');
      return hex(solid || (f && f.indexOf('url(') < 0 ? f : '#ffffff'));
    }
    function label(g) {
      var t = textOf(g);
      if (t) return textValue(t) || 'Words';
      if (imageOf(g)) return 'Your picture';
      var k = g.getAttribute('data-shape');
      if (k === 'fade') return 'Dark fade';
      var s = SHAPES.filter(function (x) { return x[0] === k; })[0];
      return s ? s[1] : 'Shape';
    }

    function setText(t, value) {
      var path = t.querySelector('textPath');
      if (path) path.textContent = value;
      else {
        each(Array.prototype.slice.call(t.childNodes), function (n) {
          if (n.nodeType !== 3) n.remove();
        });
        t.textContent = value;
      }
      t.removeAttribute('textLength');
      t.removeAttribute('lengthAdjust');
    }

    /** After a change to words: re-measured, kept inside the page, effects redrawn. */
    function refit(g) {
      if (!g) return;
      var t = textOf(g);
      if (t) {
        if (num(g.getAttribute('data-curve'), 0)) curve(g, num(g.getAttribute('data-curve'), 0));
        if (g.getAttribute('data-fx') === 'highlight') highlight(g);
        if (g.getAttribute('data-fx') === 'neon' || g.getAttribute('data-fx') === 'shadow') effect(g, g.getAttribute('data-fx'), true);
      }
      centre(g);
      place(g);
      var b = pageBox(g);
      var room = frame.w - 2 * frame.margin;
      if (t && b && b.x2 - b.x > room) {
        g.setAttribute('data-s', ((num(g.getAttribute('data-s'), 1) * room) / (b.x2 - b.x)).toFixed(3));
        place(g);
      }
      showBox();
    }

    // --- effects -----------------------------------------------------------------------
    function defFor(id, markup) {
      var old = defs.querySelector('[id="' + id + '"]');
      if (old) old.remove();
      if (!markup) return;
      var holder = document.createElementNS(NS, 'g');
      holder.innerHTML = markup;
      each(Array.prototype.slice.call(holder.children), function (n) {
        defs.appendChild(n);
      });
    }
    function effect(g, kind, keep) {
      var t = textOf(g);
      var shape = shapeOf(g);
      var el = t || shape;
      if (!el) return;
      var id = g.getAttribute('data-id');
      var fill = t ? fillOf(t) : hex(el.getAttribute('fill') || '#ffffff');
      var fs = t ? fontSize(t) : 80;
      if (!keep) {
        // Clears whatever was there (including the AI's own outline or glow).
        el.removeAttribute('filter');
        setAttr(el, 'filter', null);
        if (t) {
          setAttr(t, 'stroke', null);
          setAttr(t, 'stroke-width', null);
          setAttr(t, 'fill', fill);
        } else {
          el.removeAttribute('stroke');
          el.removeAttribute('stroke-width');
        }
        var hl = g.querySelector(':scope > [data-hl]');
        if (hl) hl.remove();
        defFor('dz-fx-' + id, '');
        defFor('dz-gr-' + id, '');
        g.removeAttribute('data-fill');
      }
      g.setAttribute('data-fx', kind);
      if (kind === 'shadow') {
        defFor('dz-fx-' + id, '<filter id="dz-fx-' + id + '" x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dx="0" dy="' + (fs * 0.06).toFixed(1) + '" stdDeviation="' + (fs * 0.05).toFixed(1) + '" flood-color="#000" flood-opacity=".6"/></filter>');
        el.setAttribute('filter', 'url(#dz-fx-' + id + ')');
      } else if (kind === 'outline') {
        var sc = g.getAttribute('data-stroke') || (light(fill) ? '#1c1a17' : '#ffffff');
        g.setAttribute('data-stroke', sc);
        setAttr(el, 'stroke', sc);
        setAttr(el, 'stroke-width', String(Math.max(2, Math.round(fs * 0.08))));
        setAttr(el, 'paint-order', 'stroke');
        setAttr(el, 'stroke-linejoin', 'round');
      } else if (kind === 'neon') {
        var glow = g.getAttribute('data-glow') || fill;
        g.setAttribute('data-glow', glow);
        var sd = (fs * 0.09).toFixed(1);
        defFor(
          'dz-fx-' + id,
          '<filter id="dz-fx-' + id + '" x="-40%" y="-60%" width="180%" height="220%"><feGaussianBlur in="SourceAlpha" stdDeviation="' + sd + '" result="b"/><feFlood flood-color="' + glow + '"/><feComposite in2="b" operator="in" result="g"/><feMerge><feMergeNode in="g"/><feMergeNode in="g"/><feMergeNode in="SourceGraphic"/></feMerge></filter>',
        );
        el.setAttribute('filter', 'url(#dz-fx-' + id + ')');
        if (t && !keep) setAttr(t, 'fill', mix(fill, '#ffffff', 0.65));
      } else if (kind === 'highlight' && t) {
        highlight(g);
      } else if (kind === 'gradient' && t) {
        var top = g.getAttribute('data-grad') || '#ffd27a';
        g.setAttribute('data-grad', top);
        g.setAttribute('data-fill', fill);
        defFor('dz-gr-' + id, '<linearGradient id="dz-gr-' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + top + '"/><stop offset="1" stop-color="' + fill + '"/></linearGradient>');
        setAttr(t, 'fill', 'url(#dz-gr-' + id + ')');
      }
    }
    function highlight(g) {
      var t = textOf(g);
      if (!t) return;
      var old = g.querySelector(':scope > [data-hl]');
      if (old) old.remove();
      var b = safeBox(t);
      if (!b) return;
      var fs = fontSize(t);
      var padX = fs * 0.28;
      var padY = fs * 0.12;
      var r = document.createElementNS(NS, 'rect');
      r.setAttribute('data-hl', '1');
      r.setAttribute('x', (b.x - padX).toFixed(1));
      r.setAttribute('y', (b.y - padY).toFixed(1));
      r.setAttribute('width', (b.width + padX * 2).toFixed(1));
      r.setAttribute('height', (b.height + padY * 2).toFixed(1));
      r.setAttribute('rx', (fs * 0.16).toFixed(1));
      r.setAttribute('fill', g.getAttribute('data-hlc') || '#ff3fa4');
      g.insertBefore(r, t);
    }
    /** Words along an arch (up) or a dip (down): -100 to 100. */
    function curve(g, amount) {
      var t = textOf(g);
      if (!t) return;
      var id = g.getAttribute('data-id');
      var value = textValue(t);
      var path = t.querySelector('textPath');
      if (path) {
        t.textContent = value;
        t.setAttribute('x', g.getAttribute('data-x') || t.getAttribute('x') || '0');
        t.setAttribute('y', g.getAttribute('data-y') || t.getAttribute('y') || '0');
        if (g.getAttribute('data-anchor')) t.setAttribute('text-anchor', g.getAttribute('data-anchor'));
      }
      defFor('dz-c-' + id, '');
      g.setAttribute('data-curve', String(amount));
      if (!amount) return;
      var w;
      try {
        w = t.getComputedTextLength();
      } catch (e) {
        w = 300;
      }
      var b = safeBox(t) || { x: 0, width: w };
      var cx = b.x + b.width / 2;
      var y = num(t.getAttribute('y'), 0);
      var theta = (Math.abs(amount) / 100) * Math.PI;
      var R = w / theta;
      var span = Math.min(theta * 1.7, Math.PI * 1.95);
      var up = amount > 0;
      var cy = up ? y + R : y - R;
      var a0 = up ? -Math.PI / 2 - span / 2 : Math.PI / 2 + span / 2;
      var a1 = up ? -Math.PI / 2 + span / 2 : Math.PI / 2 - span / 2;
      var p0 = [cx + R * Math.cos(a0), cy + R * Math.sin(a0)];
      var p1 = [cx + R * Math.cos(a1), cy + R * Math.sin(a1)];
      defFor(
        'dz-c-' + id,
        '<path id="dz-c-' + id + '" d="M' + p0[0].toFixed(1) + ' ' + p0[1].toFixed(1) + ' A' + R.toFixed(1) + ' ' + R.toFixed(1) + ' 0 ' + (span > Math.PI ? 1 : 0) + ' ' + (up ? 1 : 0) + ' ' + p1[0].toFixed(1) + ' ' + p1[1].toFixed(1) + '"/>',
      );
      g.setAttribute('data-x', t.getAttribute('x') || '0');
      g.setAttribute('data-y', t.getAttribute('y') || '0');
      g.setAttribute('data-anchor', t.getAttribute('text-anchor') || 'start');
      t.removeAttribute('x');
      t.removeAttribute('y');
      t.setAttribute('text-anchor', 'middle');
      t.textContent = '';
      var tp = document.createElementNS(NS, 'textPath');
      tp.setAttribute('href', '#dz-c-' + id);
      tp.setAttribute('startOffset', '50%');
      tp.textContent = value;
      t.appendChild(tp);
    }

    // --- choosing, moving, typing -----------------------------------------------------------
    function unitsPerPixel() {
      return frame.w / svg.getBoundingClientRect().width;
    }
    function select(g) {
      if (editing && editing.g !== g) stopEditing(true);
      sel = g && !g.hasAttribute('data-fixed') ? g : null;
      colourTarget = 'fill';
      showBox();
      draw();
    }
    function showBox() {
      if (!sel || editing) {
        box.hidden = true;
        mini.hidden = true;
        status.textContent = '';
        return;
      }
      var p = paper.getBoundingClientRect();
      var r = sel.getBoundingClientRect();
      box.hidden = false;
      box.classList.toggle('pe-locked', sel.hasAttribute('data-locked'));
      box.style.left = r.left - p.left - 6 + 'px';
      box.style.top = r.top - p.top - 6 + 'px';
      box.style.width = r.width + 12 + 'px';
      box.style.height = r.height + 12 + 'px';
      var b = pageBox(sel);
      var unsafe = b && (b.x < frame.margin - 2 || b.y < frame.margin - 2 || b.x2 > frame.w - frame.margin + 2 || b.y2 > frame.h - frame.margin + 2);
      box.classList.toggle('pe-warn', !!unsafe);
      status.textContent = unsafe ? 'Too close to the edge: the printer may trim it off.' : sel.hasAttribute('data-locked') ? 'Locked. Unlock it to move it.' : '';
      // The little menu sits above (or below, near the top).
      mini.hidden = !!drag;
      var above = r.top - p.top - 52;
      mini.style.top = (above > 4 ? above : r.bottom - p.top + 14) + 'px';
      mini.style.left = Math.max(4, Math.min(p.width - mini.offsetWidth - 4, r.left - p.left + r.width / 2 - mini.offsetWidth / 2)) + 'px';
    }
    function pieceAt(target) {
      var g = target && target.closest ? target.closest('g[data-dz]') : null;
      return g && layer.contains(g) && !g.hasAttribute('data-fixed') ? g : null;
    }
    function midScreen(g) {
      var r = g.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }

    svg.addEventListener('pointerdown', function (e) {
      var g = pieceAt(e.target);
      if (!g && artEl && e.target === artEl && o.paintedTitle) {
        status.textContent = 'The title is painted into the artwork. To change it, ask Dayli Designer.';
      }
      var wasSel = g && g === sel;
      select(g);
      if (!g) return;
      e.preventDefault();
      svg.setPointerCapture(e.pointerId);
      drag = {
        kind: 'move',
        x: e.clientX,
        y: e.clientY,
        tx: num(g.getAttribute('data-tx'), 0),
        ty: num(g.getAttribute('data-ty'), 0),
        moved: false,
        wasSel: wasSel,
        before: snapshot(),
      };
    });
    svg.addEventListener('dblclick', function (e) {
      var g = pieceAt(e.target);
      if (g && textOf(g)) startEditing(g);
    });
    box.addEventListener('pointerdown', function (e) {
      var h = e.target.getAttribute('data-h');
      if (!sel || !h || sel.hasAttribute('data-locked')) return;
      e.preventDefault();
      e.stopPropagation();
      box.setPointerCapture(e.pointerId);
      var m = midScreen(sel);
      drag = {
        kind: h === 'rot' ? 'turn' : 'size',
        m: m,
        d: Math.max(4, Math.hypot(e.clientX - m.x, e.clientY - m.y)),
        a: Math.atan2(e.clientY - m.y, e.clientX - m.x),
        s: num(sel.getAttribute('data-s'), 1),
        r: num(sel.getAttribute('data-r'), 0),
        moved: false,
        before: snapshot(),
      };
    });
    function onMove(e) {
      if (!drag || !sel) return;
      if (!drag.moved && drag.kind === 'move' && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 3) return;
      if (sel.hasAttribute('data-locked')) return;
      drag.moved = true;
      mini.hidden = true;
      if (drag.kind === 'move') {
        var k = unitsPerPixel();
        var tx = drag.tx + (e.clientX - drag.x) * k;
        var ty = drag.ty + (e.clientY - drag.y) * k;
        // Snaps to the middle of the page, across and down.
        var cx = num(sel.getAttribute('data-cx'), 0);
        var cy = num(sel.getAttribute('data-cy'), 0);
        var snapX = Math.abs(cx + tx - frame.w / 2) < 8 * k;
        var snapY = Math.abs(cy + ty - frame.h / 2) < 8 * k;
        if (snapX) tx = frame.w / 2 - cx;
        if (snapY) ty = frame.h / 2 - cy;
        vguide.hidden = !snapX;
        hguide.hidden = !snapY;
        sel.setAttribute('data-tx', tx.toFixed(1));
        sel.setAttribute('data-ty', ty.toFixed(1));
      } else if (drag.kind === 'size') {
        var d = Math.hypot(e.clientX - drag.m.x, e.clientY - drag.m.y);
        sel.setAttribute('data-s', Math.max(0.1, Math.min(12, (drag.s * d) / drag.d)).toFixed(3));
      } else {
        var a = Math.atan2(e.clientY - drag.m.y, e.clientX - drag.m.x);
        var deg = drag.r + ((a - drag.a) * 180) / Math.PI;
        deg = ((deg + 540) % 360) - 180;
        if (Math.abs(deg) < 4) deg = 0;
        sel.setAttribute('data-r', deg.toFixed(1));
      }
      place(sel);
      showBox();
    }
    function onUp() {
      var d = drag;
      drag = null;
      vguide.hidden = true;
      hguide.hidden = true;
      if (d && d.moved) {
        past.push(d.before);
        if (past.length > 80) past.shift();
        ahead = [];
        undoButtons();
        draw();
      } else if (d && d.kind === 'move' && d.wasSel && textOf(sel)) {
        // A second tap on picked words: type.
        startEditing(sel);
        return;
      }
      showBox();
    }
    svg.addEventListener('pointermove', onMove);
    box.addEventListener('pointermove', onMove);
    svg.addEventListener('pointerup', onUp);
    box.addEventListener('pointerup', onUp);
    svg.addEventListener('pointercancel', onUp);
    stage.addEventListener('pointerdown', function (e) {
      if (e.target === stage) select(null);
    });

    /** Typing straight onto the poster: a box over the words, in their font. */
    function startEditing(g) {
      var t = textOf(g);
      if (!t || g.hasAttribute('data-locked')) return;
      stopEditing(true);
      var before = snapshot();
      var p = paper.getBoundingClientRect();
      var r = g.getBoundingClientRect();
      var px = (fontSize(t) * num(g.getAttribute('data-s'), 1)) / unitsPerPixel();
      var input = document.createElement('input');
      input.type = 'text';
      input.className = 'pe-type';
      input.maxLength = 120;
      input.value = textValue(t);
      input.setAttribute('aria-label', 'The words');
      input.style.fontFamily = fontOf(t) + ', sans-serif';
      input.style.fontSize = Math.max(14, px) + 'px';
      input.style.color = fillOf(t);
      input.style.left = Math.max(0, r.left - p.left - 10) + 'px';
      input.style.top = r.top - p.top + r.height / 2 - Math.max(14, px) * 0.7 + 'px';
      input.style.width = Math.min(p.width, Math.max(r.width + 20, 140)) + 'px';
      if (num(g.getAttribute('data-r'), 0)) input.style.transform = 'rotate(' + num(g.getAttribute('data-r'), 0) + 'deg)';
      paper.appendChild(input);
      g.style.visibility = 'hidden';
      editing = { g: g, input: input, before: before, value: input.value };
      box.hidden = true;
      mini.hidden = true;
      input.focus();
      input.select();
      var mid = r.left - p.left + r.width / 2;
      var grow = function () {
        // Grows with the words, kept centred on where they are.
        input.style.width = '10px';
        input.style.fontSize = Math.max(14, px) + 'px';
        var natural = input.scrollWidth + 24;
        // Long words shrink to fit (they're fitted to the page when done too).
        if (natural > p.width) input.style.fontSize = Math.max(12, (Math.max(14, px) * (p.width - 24)) / (natural - 24)) + 'px';
        var w = Math.min(p.width, Math.max(140, input.scrollWidth + 24));
        input.style.width = w + 'px';
        input.style.left = Math.max(0, Math.min(p.width - w, mid - w / 2)) + 'px';
      };
      grow();
      input.oninput = function () {
        setText(t, input.value || ' ');
        grow();
      };
      input.onkeydown = function (e) {
        if (e.key === 'Enter') {
          e.preventDefault();
          stopEditing(true);
        } else if (e.key === 'Escape') {
          e.preventDefault();
          stopEditing(false);
        }
        e.stopPropagation();
      };
      input.onblur = function () {
        setTimeout(function () {
          if (editing && editing.input === input) stopEditing(true);
        }, 0);
      };
    }
    function stopEditing(keep) {
      if (!editing) return;
      var ed = editing;
      editing = null;
      var t = textOf(ed.g);
      var value = ed.input.value.replace(/\s+/g, ' ').trim();
      ed.input.remove();
      ed.g.style.visibility = '';
      if (!keep || !value) {
        if (t) setText(t, ed.value);
      } else if (value !== ed.value) {
        past.push(ed.before);
        ahead = [];
        undoButtons();
        setText(t, value);
      }
      refit(ed.g);
      draw();
    }

    function onKey(e) {
      var t = e.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA')) return;
      var key = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && key === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && key === 'y') {
        e.preventDefault();
        redo();
        return;
      }
      if (!sel) return;
      if ((e.ctrlKey || e.metaKey) && key === 'd') {
        e.preventDefault();
        duplicate();
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        remove();
      } else if (e.key === 'Escape') {
        select(null);
      } else if (e.key === 'Enter' && textOf(sel)) {
        e.preventDefault();
        startEditing(sel);
      } else if (/^Arrow/.test(e.key) && !sel.hasAttribute('data-locked')) {
        e.preventDefault();
        remember();
        var step = e.shiftKey ? 10 : 2;
        var dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        var dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        sel.setAttribute('data-tx', (num(sel.getAttribute('data-tx'), 0) + dx).toFixed(1));
        sel.setAttribute('data-ty', (num(sel.getAttribute('data-ty'), 0) + dy).toFixed(1));
        place(sel);
        showBox();
      }
    }
    document.addEventListener('keydown', onKey);

    // --- doing things to a piece ----------------------------------------------------------
    function scaleBy(by) {
      if (!sel) return;
      remember();
      sel.setAttribute('data-s', Math.max(0.1, Math.min(12, num(sel.getAttribute('data-s'), 1) * by)).toFixed(3));
      place(sel);
      showBox();
      draw();
    }
    function arrange(where) {
      if (!sel) return;
      remember();
      var list = pieces();
      var i = list.indexOf(sel);
      if (where === 'front') layer.appendChild(sel);
      else if (where === 'forward' && list[i + 1]) layer.insertBefore(list[i + 1], sel);
      else if (where === 'back' && i > 0) layer.insertBefore(sel, list[i - 1]);
      else if (where === 'bottom') {
        // Just above any background that fills the page.
        var first = list.filter(function (p) { return !p.hasAttribute('data-fixed'); })[0];
        if (first && first !== sel) layer.insertBefore(sel, first);
      } else {
        var b = pageBox(sel);
        if (!b) return;
        var m = frame.margin;
        var dx = where === 'left' ? m - b.x : where === 'right' ? frame.w - m - b.x2 : where === 'centre' ? frame.w / 2 - (b.x + b.x2) / 2 : 0;
        var dy = where === 'top' ? m - b.y : where === 'bottom-edge' ? frame.h - m - frame.bottomClear - b.y2 : where === 'middle' ? frame.h / 2 - (b.y + b.y2) / 2 : 0;
        sel.setAttribute('data-tx', (num(sel.getAttribute('data-tx'), 0) + dx).toFixed(1));
        sel.setAttribute('data-ty', (num(sel.getAttribute('data-ty'), 0) + dy).toFixed(1));
        place(sel);
      }
      showBox();
      draw();
    }
    function remove() {
      if (!sel) return;
      remember();
      sel.remove();
      select(null);
    }
    function duplicate() {
      if (!sel) return;
      remember();
      var copy = sel.cloneNode(true);
      var oldId = copy.getAttribute('data-id');
      var id = uid();
      copy.setAttribute('data-id', id);
      // Its own effects, so changing one doesn't change the other.
      each(copy.querySelectorAll('[filter],[fill],[href]'), function (el) {
        ['filter', 'fill', 'href'].forEach(function (a) {
          var v = el.getAttribute(a);
          if (v && v.indexOf(oldId) >= 0) el.setAttribute(a, v.split(oldId).join(id));
        });
      });
      each(defs.querySelectorAll('[id$="-' + oldId + '"]'), function (d) {
        var c = d.cloneNode(true);
        c.id = d.id.split(oldId).join(id);
        defs.appendChild(c);
      });
      copy.setAttribute('data-tx', (num(copy.getAttribute('data-tx'), 0) + 24).toFixed(1));
      copy.setAttribute('data-ty', (num(copy.getAttribute('data-ty'), 0) + 24).toFixed(1));
      copy.removeAttribute('data-locked');
      sel.parentNode.insertBefore(copy, sel.nextSibling);
      place(copy);
      select(copy);
    }
    function lock() {
      if (!sel) return;
      remember();
      if (sel.hasAttribute('data-locked')) sel.removeAttribute('data-locked');
      else sel.setAttribute('data-locked', '1');
      showBox();
      draw();
    }
    function setColour(c) {
      if (!sel) return;
      c = hex(c);
      var t = textOf(sel);
      var fx = sel.getAttribute('data-fx');
      if (colourTarget === 'fill') {
        if (t) {
          if (fx === 'gradient') {
            sel.setAttribute('data-fill', c);
            effect(sel, 'gradient', true);
          } else setAttr(t, 'fill', c);
          if (fx === 'neon') {
            sel.setAttribute('data-glow', c);
            setAttr(t, 'fill', mix(c, '#ffffff', 0.65));
            effect(sel, 'neon', true);
          }
        } else if (shapeOf(sel)) shapeOf(sel).setAttribute('fill', c);
      } else if (colourTarget === 'stroke') {
        sel.setAttribute('data-stroke', c);
        setAttr(t || shapeOf(sel), 'stroke', c);
      } else if (colourTarget === 'hl') {
        sel.setAttribute('data-hlc', c);
        highlight(sel);
      } else if (colourTarget === 'grad') {
        sel.setAttribute('data-grad', c);
        effect(sel, 'gradient', true);
      }
      useColour(c);
    }
    function setFont(f) {
      var t = textOf(sel);
      if (!t) return;
      remember();
      setAttr(t, 'font-family', f);
      refit(sel);
      draw();
    }
    function toggleCase() {
      var t = textOf(sel);
      if (!t) return;
      remember();
      var v = textValue(t);
      var orig = sel.getAttribute('data-case') || v;
      if (v === v.toUpperCase() && orig !== v) {
        setText(t, orig);
        sel.removeAttribute('data-case');
      } else {
        sel.setAttribute('data-case', v);
        setText(t, v.toUpperCase());
      }
      refit(sel);
      draw();
    }

    // --- adding things ----------------------------------------------------------------------
    function addText(kind, opts) {
      opts = opts || {};
      remember();
      var big = kind === 'heading' ? 0.13 : kind === 'sub' ? 0.075 : 0.045;
      var t = document.createElementNS(NS, 'text');
      t.setAttribute('x', String(frame.w / 2));
      t.setAttribute('y', String(Math.round(opts.y || frame.h * 0.5)));
      t.setAttribute('text-anchor', 'middle');
      t.setAttribute('font-family', opts.font || (kind === 'heading' ? 'Bebas' : kind === 'sub' ? 'Archivo' : 'SansB'));
      t.setAttribute('font-size', String(Math.round(frame.w * (opts.size || big))));
      t.setAttribute('fill', opts.fill || '#ffffff');
      t.textContent = opts.text || (kind === 'heading' ? 'Add a heading' : kind === 'sub' ? 'Add a subheading' : 'Add a little text');
      layer.appendChild(t);
      var g = wrap(t);
      effect(g, 'shadow');
      place(g);
      select(g);
      return g;
    }
    function addPair(p) {
      var a = addText('heading', { font: p.a[0], text: p.a[1], fill: p.a[2], y: frame.h * 0.46 });
      var b = addText('sub', { font: p.b[0], text: p.b[1], fill: p.b[2], y: frame.h * 0.46 + frame.w * 0.1, size: 0.06 });
      past.pop();
      select(b);
      return a;
    }
    function addShape(kind) {
      remember();
      var w = frame.w * (kind === 'line' || kind === 'band' ? 0.4 : 0.26);
      var tmp = document.createElementNS(NS, 'g');
      tmp.innerHTML = shapeMarkup(kind, w);
      var el = tmp.firstElementChild;
      el.setAttribute('transform', 'translate(' + frame.w / 2 + ' ' + frame.h / 2 + ')' + (el.getAttribute('transform') ? ' ' + el.getAttribute('transform') : ''));
      layer.appendChild(el);
      var piece = wrap(el);
      piece.setAttribute('data-shape', kind);
      if (kind === 'badge' || kind === 'burst' || kind === 'pill') {
        var t = document.createElementNS(NS, 'text');
        t.setAttribute('x', String(frame.w / 2));
        t.setAttribute('y', String(frame.h / 2 + w * (kind === 'pill' ? 0.065 : 0.09)));
        t.setAttribute('text-anchor', 'middle');
        t.setAttribute('font-family', 'Archivo');
        t.setAttribute('font-size', String(Math.round(w * (kind === 'pill' ? 0.18 : 0.26))));
        t.setAttribute('fill', '#ffffff');
        t.textContent = kind === 'pill' ? 'TICKETS £5' : 'FREE';
        piece.appendChild(t);
        centre(piece);
      }
      place(piece);
      select(piece);
    }
    function addPicture(file, replace) {
      if (!file) return;
      status.textContent = 'Adding your picture…';
      o.upload(file).then(
        function (pic) {
          status.textContent = '';
          remember();
          var old = replace && sel ? imageOf(sel) : null;
          var w = old ? num(old.getAttribute('width'), frame.w * 0.4) : frame.w * 0.4;
          var h = pic.w && pic.h ? (w * pic.h) / pic.w : w;
          var im = old || document.createElementNS(NS, 'image');
          im.setAttribute('data-upload', pic.path);
          im.setAttribute('href', pic.url);
          if (!old) {
            im.setAttribute('x', ((frame.w - w) / 2).toFixed(1));
            im.setAttribute('y', ((frame.h - h) / 2).toFixed(1));
          }
          im.setAttribute('width', w.toFixed(1));
          im.setAttribute('height', h.toFixed(1));
          im.setAttribute('preserveAspectRatio', 'xMidYMid meet');
          if (old) {
            refit(sel);
            draw();
            return;
          }
          layer.appendChild(im);
          select(wrap(im));
        },
        function (err) {
          status.textContent = (err && err.message) || 'That picture couldn’t be added.';
        },
      );
    }
    /** A dark fade behind the words at the bottom (or a dimmer over all the art). */
    function addFade() {
      remember();
      var id = uid();
      var h = frame.h * 0.32;
      var r = document.createElementNS(NS, 'rect');
      r.setAttribute('x', '0');
      r.setAttribute('y', (frame.h - h).toFixed(1));
      r.setAttribute('width', String(frame.w));
      r.setAttribute('height', h.toFixed(1));
      r.setAttribute('fill', 'url(#dz-gr-' + id + ')');
      defFor('dz-gr-' + id, '<linearGradient id="dz-gr-' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".78"/></linearGradient>');
      layer.insertBefore(r, defs.nextSibling);
      var g = wrap(r);
      g.setAttribute('data-id', id);
      g.setAttribute('data-shape', 'fade');
      place(g);
      select(g);
    }
    function setDim(v) {
      var d = layer.querySelector(':scope > rect[data-dim]');
      if (!d) {
        d = document.createElementNS(NS, 'rect');
        d.setAttribute('data-dim', '1');
        d.setAttribute('x', '0');
        d.setAttribute('y', '0');
        d.setAttribute('width', String(frame.w));
        d.setAttribute('height', String(frame.h));
        d.setAttribute('fill', '#000');
        layer.insertBefore(d, defs.nextSibling);
      }
      d.setAttribute('opacity', (v / 100).toFixed(2));
      if (!v) d.remove();
    }

    // --- drawing the tools ------------------------------------------------------------------
    function swatch(c, on) {
      return '<button type="button" class="pe-sw' + (on ? ' on' : '') + '" data-colour="' + esc(c) + '" style="background:' + esc(c) + '" aria-label="' + esc(c) + '"></button>';
    }
    function designColours() {
      var out = [];
      each(layer.querySelectorAll('[fill]'), function (el) {
        var f = el.getAttribute('fill');
        if (!f || f.indexOf('url(') >= 0 || f === 'none') return;
        f = hex(f);
        if (out.indexOf(f) < 0 && out.length < 8) out.push(f);
      });
      return out;
    }
    function colourBlock() {
      var t = textOf(sel);
      var fx = sel.getAttribute('data-fx');
      var current = t ? fillOf(t) : hex((shapeOf(sel) && shapeOf(sel).getAttribute('fill')) || '#ffffff');
      var targets = [['fill', t ? (fx === 'neon' ? 'Glow' : 'Words') : 'Shape']];
      if (fx === 'outline') targets.push(['stroke', 'Outline']);
      if (fx === 'highlight') targets.push(['hl', 'Highlight']);
      if (fx === 'gradient') targets.push(['grad', 'Top colour']);
      if (colourTarget === 'stroke') current = hex(sel.getAttribute('data-stroke') || '#1c1a17');
      if (colourTarget === 'hl') current = hex(sel.getAttribute('data-hlc') || '#ff3fa4');
      if (colourTarget === 'grad') current = hex(sel.getAttribute('data-grad') || '#ffd27a');
      if (colourTarget === 'fill' && fx === 'neon') current = hex(sel.getAttribute('data-glow') || current);
      return (
        '<h4>Colour</h4>' +
        (targets.length > 1
          ? '<div class="pe-seg">' +
            targets.map(function (x) {
              return '<button type="button" data-target="' + x[0] + '" class="' + (x[0] === colourTarget ? 'on' : '') + '">' + esc(x[1]) + '</button>';
            }).join('') +
            '</div>'
          : '') +
        (palette.length ? '<div class="pe-lbl">From your artwork</div><div class="pe-sws">' + palette.map(function (c) { return swatch(c, c === current); }).join('') + '</div>' : '') +
        (recent.length ? '<div class="pe-lbl">Recent</div><div class="pe-sws">' + recent.map(function (c) { return swatch(c, c === current); }).join('') + '</div>' : '') +
        '<div class="pe-lbl">In this design</div><div class="pe-sws">' + designColours().map(function (c) { return swatch(c, c === current); }).join('') + '</div>' +
        '<div class="pe-lbl">All colours</div><div class="pe-sws pe-grid7">' +
        BASICS.map(function (c) { return swatch(c, c === current); }).join('') +
        '</div><div class="pe-hexrow"><label class="pe-sw pe-any" title="Any colour"><input type="color" data-any value="' + esc(current) + '" /></label>' +
        '<input type="text" class="pe-hex" data-hex maxlength="7" value="' + esc(current) + '" aria-label="Colour code" spellcheck="false" /></div>'
      );
    }
    function effectsBlock() {
      var t = textOf(sel);
      var fx = sel.getAttribute('data-fx') || (t && attr(t, 'stroke') && attr(t, 'stroke') !== 'none' ? 'outline' : 'none');
      var list = t ? EFFECTS : EFFECTS.filter(function (x) { return x[0] === 'none' || x[0] === 'shadow' || x[0] === 'outline'; });
      var font = t ? fontOf(t) : 'Archivo';
      var sample = function (k) {
        var st = 'font-family:' + font + ';';
        if (k === 'shadow') st += 'text-shadow:2px 3px 0 rgba(0,0,0,.55);';
        if (k === 'outline') st += 'color:transparent;-webkit-text-stroke:1.5px currentColor;';
        if (k === 'neon') st += 'color:#fff;text-shadow:0 0 6px #ff3fa4,0 0 14px #ff3fa4;';
        if (k === 'highlight') st += 'background:#ff3fa4;color:#fff;padding:0 6px;border-radius:4px;';
        if (k === 'gradient') st += 'background:linear-gradient(#ffd27a,#ff3fa4);-webkit-background-clip:text;background-clip:text;color:transparent;';
        return '<span style="' + st + '">Aa</span>';
      };
      var html =
        '<h4>Effects</h4><div class="pe-fx">' +
        list.map(function (x) {
          return '<button type="button" data-fx="' + x[0] + '" class="' + (x[0] === fx ? 'on' : '') + '">' + sample(x[0]) + '<small>' + esc(x[1]) + '</small></button>';
        }).join('') +
        '</div>';
      if (t) {
        var fs = fontSize(t);
        var ls = Math.round((num(attr(t, 'letter-spacing'), 0) / fs) * 100);
        html +=
          '<label class="pe-slide"><span>Letter spacing</span><input type="range" min="-10" max="60" value="' + ls + '" data-spacing /></label>' +
          '<label class="pe-slide"><span>Curve</span><input type="range" min="-100" max="100" value="' + num(sel.getAttribute('data-curve'), 0) + '" data-curve /></label>';
      }
      html += '<label class="pe-slide"><span>See-through</span><input type="range" min="10" max="100" value="' + Math.round(num(sel.getAttribute('opacity'), 1) * 100) + '" data-opacity /></label>';
      return html;
    }
    function arrangeBlock() {
      var locked = sel.hasAttribute('data-locked');
      return (
        '<h4>Arrange</h4><div class="pe-grid3">' +
        [
          ['front', 'To front'],
          ['forward', 'Forward'],
          ['back', 'Backward'],
          ['bottom', 'To back'],
          ['left', 'Left'],
          ['centre', 'Centre'],
          ['right', 'Right'],
          ['top', 'Top'],
          ['middle', 'Middle'],
          ['bottom-edge', 'Bottom'],
        ].map(function (x) {
          return '<button type="button" class="pe-chip" data-arrange="' + x[0] + '">' + x[1] + '</button>';
        }).join('') +
        '</div><div class="pe-row2"><button type="button" class="pe-chip" data-dup>Duplicate</button><button type="button" class="pe-chip" data-lock>' + (locked ? 'Unlock' : 'Lock') + '</button><button type="button" class="pe-chip pe-del" data-del>Delete</button></div>'
      );
    }
    function fontBlock() {
      var t = textOf(sel);
      var cur = t ? fontOf(t) : '';
      var words = t ? textValue(t).slice(0, 22) : 'Your words';
      var used = [];
      each(layer.querySelectorAll('text'), function (x) {
        var f = fontOf(x);
        if (used.indexOf(f) < 0 && FONTS.some(function (y) { return y[0] === f; })) used.push(f);
      });
      var row = function (f) {
        var info = FONTS.filter(function (x) { return x[0] === f; })[0];
        return (
          '<button type="button" class="pe-font' + (f === cur ? ' on' : '') + '" data-font="' + esc(f) + '" data-find="' + esc((f + ' ' + (info ? info[1] + ' ' + info[2] : '')).toLowerCase()) + '"><span style="font-family:' + esc(f) + '">' + esc(words) + '</span><small>' + esc(info ? info[1] : f) + '</small></button>'
        );
      };
      var groups = [];
      FONTS.forEach(function (x) {
        if (groups.indexOf(x[2]) < 0) groups.push(x[2]);
      });
      return (
        '<h4>Font</h4><input type="search" class="pe-find" data-find-font placeholder="Search ' + FONTS.length + ' fonts" aria-label="Search fonts" />' +
        (used.length ? '<div class="pe-fgroup"><div class="pe-lbl">In this design</div>' + used.map(row).join('') + '</div>' : '') +
        groups
          .map(function (g) {
            return '<div class="pe-fgroup"><div class="pe-lbl">' + esc(g) + '</div>' + FONTS.filter(function (x) { return x[2] === g; }).map(function (x) { return row(x[0]); }).join('') + '</div>';
          })
          .join('')
      );
    }
    function spacingBlock() {
      return effectsBlock().split('<label class="pe-slide">').slice(1).map(function (s) { return '<label class="pe-slide">' + s; }).join('');
    }

    /** The bar along the top for what's picked. */
    function ctxHtml() {
      if (!sel) return '<span class="pe-hint">Tap words to change them, or add something from the left.</span>';
      var t = textOf(sel);
      var s = num(sel.getAttribute('data-s'), 1);
      var html = '';
      if (t) {
        html +=
          '<button type="button" class="pe-tool pe-fontbtn" data-open="font" style="font-family:' + esc(fontOf(t)) + '">' + esc(fontOf(t)) + ' ▾</button>' +
          '<span class="pe-tool pe-size"><button type="button" data-scale="0.92" aria-label="Smaller">−</button><b>' + Math.round(fontSize(t) * s) + '</b><button type="button" data-scale="1.08" aria-label="Bigger">+</button></span>' +
          '<button type="button" class="pe-tool" data-open="colour" aria-label="Colour"><span class="pe-dot" style="background:' + esc(fillOf(t)) + '"></span></button>' +
          '<button type="button" class="pe-tool" data-case aria-label="Capitals">aA</button>' +
          '<button type="button" class="pe-tool" data-open="effects">Effects</button>';
      } else {
        html +=
          '<span class="pe-tool pe-size"><button type="button" data-scale="0.92" aria-label="Smaller">−</button><b>' + Math.round(s * 100) + '%</b><button type="button" data-scale="1.08" aria-label="Bigger">+</button></span>' +
          (shapeOf(sel) && sel.getAttribute('data-shape') !== 'fade' ? '<button type="button" class="pe-tool" data-open="colour" aria-label="Colour"><span class="pe-dot" style="background:' + esc(hex(shapeOf(sel).getAttribute('fill') || '#fff')) + '"></span></button>' : '') +
          (imageOf(sel) ? '<label class="pe-tool">Replace<input type="file" accept="image/png,image/jpeg,image/webp" hidden data-replace /></label>' : '') +
          '<button type="button" class="pe-tool" data-open="effects">Effects</button>';
      }
      html += '<button type="button" class="pe-tool" data-open="arrange">Position</button>';
      return html;
    }

    function panelHtml(which) {
      if (which === 'font' && textOf(sel)) return fontBlock();
      if (which === 'colour' && sel) return colourBlock();
      if (which === 'effects' && sel) return effectsBlock();
      if (which === 'spacing' && sel) return spacingBlock();
      if (which === 'arrange' && sel) return arrangeBlock();
      if (which === 'text') {
        return (
          '<h4>Text</h4>' +
          '<button type="button" class="pe-add pe-add-h" data-add="heading">Add a heading</button>' +
          '<button type="button" class="pe-add pe-add-s" data-add="sub">Add a subheading</button>' +
          '<button type="button" class="pe-add pe-add-b" data-add="body">Add a little text</button>' +
          (o.paintedTitle ? '<p class="pe-note">Your title, “' + esc(o.paintedTitle) + '”, is painted into the artwork. To change it, ask Dayli Designer.</p>' : '') +
          '<div class="pe-lbl">Font pairs</div><div class="pe-pairs">' +
          PAIRS.map(function (p, i) {
            return '<button type="button" class="pe-pair" data-pair="' + i + '"><span style="font-family:' + p.a[0] + '">' + esc(p.a[1]) + '</span><span style="font-family:' + p.b[0] + ';color:' + p.b[2] + '">' + esc(p.b[1]) + '</span></button>';
          }).join('') +
          '</div>'
        );
      }
      if (which === 'elements') {
        return (
          '<h4>Elements</h4><div class="pe-shapes">' +
          SHAPES.map(function (s) {
            return '<button type="button" data-shape="' + s[0] + '"><svg viewBox="-60 -60 120 120">' + shapeMarkup(s[0], 100).replace(/fill="#ffffff"/g, 'fill="currentColor"').replace(/fill="#1c1a17"/g, 'fill="currentColor"') + '</svg><small>' + esc(s[1]) + '</small></button>';
          }).join('') +
          '</div><p class="pe-note">Badges come with words in them: tap the words to change them.</p>'
        );
      }
      if (which === 'uploads') {
        return (
          '<h4>Uploads</h4><label class="btn primary pe-upl">Add a picture<input type="file" accept="image/png,image/jpeg,image/webp" hidden data-add-pic /></label>' +
          '<p class="pe-note">A logo, a sponsor, a photo. PNG logos keep their see-through background. Pictures print best at least ' + esc(String(Math.round(frame.w / 3))) + ' pixels wide.</p>'
        );
      }
      if (which === 'artwork') {
        var dim = layer.querySelector(':scope > rect[data-dim]');
        return (
          '<h4>Artwork</h4>' +
          '<button type="button" class="pe-add" data-fade>Darken behind the words at the bottom</button>' +
          '<label class="pe-slide"><span>Dim the whole artwork</span><input type="range" min="0" max="60" value="' + Math.round(num(dim && dim.getAttribute('opacity'), 0) * 100) + '" data-dim /></label>' +
          (frame.qr ? '<p class="pe-note">The white square is where Dayli puts the QR code, linking to your event. Keep words out of it.</p>' : '') +
          '<p class="pe-note">Want a different picture, background or colours in the artwork? Ask Dayli Designer: it repaints the artwork and keeps your words.</p>' +
          '<button type="button" class="pe-add" data-tab="ai">Ask Dayli Designer</button>'
        );
      }
      if (which === 'layers') {
        var list = pieces().filter(function (g) { return !g.hasAttribute('data-fixed'); }).reverse();
        return (
          '<h4>Layers</h4><p class="pe-note">Top of the list is in front.</p><div class="pe-layers">' +
          list.map(function (g) {
            var kind = textOf(g) ? 'T' : imageOf(g) ? 'IMG' : '◆';
            return '<div class="pe-lay' + (g === sel ? ' on' : '') + '" data-pick="' + g.getAttribute('data-id') + '"><b>' + kind + '</b><span>' + esc(label(g).slice(0, 40)) + '</span><button type="button" data-lockid="' + g.getAttribute('data-id') + '" aria-label="Lock">' + (g.hasAttribute('data-locked') ? 'Locked' : 'Lock') + '</button></div>';
          }).join('') +
          '</div>'
        );
      }
      if (which === 'ai') {
        var t = sel && textOf(sel);
        return (
          '<h4>Dayli Designer</h4><p class="pe-note">Ask for a change in your own words. Dayli saves your edits first. ' +
          (o.changesLeft != null ? 'You have ' + esc(String(o.changesLeft)) + ' change' + (o.changesLeft === 1 ? '' : 's') + ' left for this design.' : '') +
          '</p><textarea class="pe-ask" data-ask rows="4" placeholder="Make the title glitter gold, add balloons…">' +
          (t ? esc('Make “' + textValue(t) + '” stand out more') : '') +
          '</textarea><button type="button" class="btn primary" data-send>Ask Dayli Designer</button>'
        );
      }
      return '';
    }

    function bindPanel(el) {
      each(el.querySelectorAll('[data-add]'), function (b) {
        b.onclick = function () {
          addText(b.getAttribute('data-add'));
          closeSheet();
        };
      });
      each(el.querySelectorAll('[data-pair]'), function (b) {
        b.onclick = function () {
          addPair(PAIRS[Number(b.getAttribute('data-pair'))]);
          closeSheet();
        };
      });
      each(el.querySelectorAll('[data-shape]'), function (b) {
        if (b.tagName !== 'BUTTON') return;
        b.onclick = function () {
          addShape(b.getAttribute('data-shape'));
          closeSheet();
        };
      });
      each(el.querySelectorAll('[data-add-pic]'), function (inp) {
        inp.onchange = function () {
          addPicture(inp.files && inp.files[0]);
          inp.value = '';
          closeSheet();
        };
      });
      each(el.querySelectorAll('[data-fade]'), function (b) {
        b.onclick = function () {
          addFade();
          closeSheet();
        };
      });
      each(el.querySelectorAll('[data-dim]'), function (r) {
        var first = true;
        r.oninput = function () {
          if (first) remember();
          first = false;
          setDim(Number(r.value));
        };
      });
      each(el.querySelectorAll('[data-tab]'), function (b) {
        if (b.closest('[data-rail]')) return;
        b.onclick = function () {
          openTab(b.getAttribute('data-tab'));
        };
      });
      each(el.querySelectorAll('[data-pick]'), function (row) {
        row.onclick = function (e) {
          if (e.target.hasAttribute('data-lockid')) return;
          select(layer.querySelector('g[data-id="' + row.getAttribute('data-pick') + '"]'));
        };
      });
      each(el.querySelectorAll('[data-lockid]'), function (b) {
        b.onclick = function () {
          select(layer.querySelector('g[data-id="' + b.getAttribute('data-lockid') + '"]'));
          lock();
        };
      });
      each(el.querySelectorAll('[data-send]'), function (b) {
        b.onclick = function () {
          var msg = (el.querySelector('[data-ask]').value || '').trim();
          if (!msg) return;
          stopEditing(true);
          var out = save();
          close();
          o.onAI(out, msg);
        };
      });
      each(el.querySelectorAll('[data-font]'), function (b) {
        b.onclick = function () {
          setFont(b.getAttribute('data-font'));
        };
      });
      each(el.querySelectorAll('[data-find-font]'), function (inp) {
        inp.oninput = function () {
          var q = inp.value.trim().toLowerCase();
          each(el.querySelectorAll('.pe-font'), function (b) {
            b.hidden = q && b.getAttribute('data-find').indexOf(q) < 0;
          });
          each(el.querySelectorAll('.pe-fgroup'), function (g) {
            g.hidden = !g.querySelector('.pe-font:not([hidden])');
          });
        };
      });
      each(el.querySelectorAll('[data-hex]'), function (inp) {
        inp.onkeydown = function (e) {
          e.stopPropagation();
          if (e.key !== 'Enter') return;
          var v = inp.value.trim();
          if (!/^#?[0-9a-f]{6}$/i.test(v) && !/^#?[0-9a-f]{3}$/i.test(v)) return inp.classList.add('pe-bad');
          remember();
          setColour(v.charAt(0) === '#' ? v : '#' + v);
          draw();
        };
      });
      each(el.querySelectorAll('[data-target]'), function (b) {
        b.onclick = function () {
          colourTarget = b.getAttribute('data-target');
          draw();
        };
      });
      each(el.querySelectorAll('[data-colour]'), function (b) {
        b.onclick = function () {
          remember();
          setColour(b.getAttribute('data-colour'));
          draw();
        };
      });
      each(el.querySelectorAll('[data-any]'), function (inp) {
        var first = true;
        inp.oninput = function () {
          if (first) remember();
          first = false;
          setColour(inp.value);
          ctxBar.innerHTML = ctxHtml();
          bindCtx();
        };
        inp.onchange = draw;
      });
      each(el.querySelectorAll('button[data-fx]'), function (b) {
        b.onclick = function () {
          remember();
          effect(sel, b.getAttribute('data-fx'));
          colourTarget = 'fill';
          refit(sel);
          draw();
        };
      });
      each(el.querySelectorAll('[data-spacing]'), function (r) {
        var first = true;
        r.oninput = function () {
          if (first) remember();
          first = false;
          var t = textOf(sel);
          setAttr(t, 'letter-spacing', ((fontSize(t) * Number(r.value)) / 100).toFixed(1));
          refit(sel);
        };
      });
      each(el.querySelectorAll('[data-curve]'), function (r) {
        var first = true;
        r.oninput = function () {
          if (first) remember();
          first = false;
          var v = Math.abs(Number(r.value)) < 6 ? 0 : Number(r.value);
          curve(sel, v);
          refit(sel);
        };
      });
      each(el.querySelectorAll('[data-opacity]'), function (r) {
        var first = true;
        r.oninput = function () {
          if (first) remember();
          first = false;
          sel.setAttribute('opacity', (Number(r.value) / 100).toFixed(2));
        };
      });
      each(el.querySelectorAll('[data-arrange]'), function (b) {
        b.onclick = function () {
          arrange(b.getAttribute('data-arrange'));
        };
      });
      each(el.querySelectorAll('[data-dup]'), function (b) {
        b.onclick = duplicate;
      });
      each(el.querySelectorAll('[data-lock]'), function (b) {
        b.onclick = lock;
      });
      each(el.querySelectorAll('[data-del]'), function (b) {
        b.onclick = remove;
      });
    }
    function bindCtx() {
      each(ctxBar.querySelectorAll('[data-scale]'), function (b) {
        b.onclick = function () {
          scaleBy(Number(b.getAttribute('data-scale')));
        };
      });
      each(ctxBar.querySelectorAll('[data-open]'), function (b) {
        b.onclick = function () {
          openPanel(b.getAttribute('data-open'));
        };
      });
      each(ctxBar.querySelectorAll('[data-case]'), function (b) {
        b.onclick = toggleCase;
      });
      each(ctxBar.querySelectorAll('[data-replace]'), function (inp) {
        inp.onchange = function () {
          addPicture(inp.files && inp.files[0], true);
          inp.value = '';
        };
      });
    }

    function isPhone() {
      return root.clientWidth < 900;
    }
    /** A rail tab: the panel on the left (or the sheet on a phone). */
    function openTab(name) {
      tab = tab === name && (!isPhone() || sheet === 'panel') ? (isPhone() ? null : name) : name;
      panelMode = null;
      sheet = tab ? 'panel' : null;
      draw();
    }
    /** A tool for what's picked: in the panel on the left (desktop) or the sheet. */
    function openPanel(name) {
      panelMode = name;
      sheet = 'side';
      if (!isPhone()) {
        if (name === 'font') tab = 'font';
      }
      draw();
      var target = isPhone() ? side : name === 'font' ? panel : side.querySelector('[data-sec="' + name + '"]') || side;
      if (target && target.scrollIntoView) target.scrollIntoView({ block: 'nearest' });
    }
    function closeSheet() {
      if (!isPhone()) return;
      sheet = null;
      tab = null;
      draw();
    }

    function draw() {
      ctxBar.innerHTML = ctxHtml();
      bindCtx();
      each(root.querySelectorAll('[data-rail] [data-tab]'), function (b) {
        b.classList.toggle('on', b.getAttribute('data-tab') === tab && (!isPhone() || sheet === 'panel'));
        b.onclick = function () {
          openTab(b.getAttribute('data-tab'));
        };
      });
      // Left panel: a rail tab, or the font list.
      if (tab === 'font' && !textOf(sel)) tab = isPhone() ? null : 'text';
      var leftWhich = tab;
      panel.hidden = !leftWhich || (isPhone() && sheet !== 'panel');
      panel.innerHTML = leftWhich ? '<button type="button" class="pe-x" data-close aria-label="Close">×</button>' + panelHtml(leftWhich) : '';
      bindPanel(panel);
      var x = panel.querySelector('[data-close]');
      if (x)
        x.onclick = function () {
          tab = null;
          sheet = null;
          draw();
        };
      // Right side: everything for what's picked (desktop); one tab of it in the phone's sheet.
      if (isPhone()) {
        var tabs = sel ? (textOf(sel) ? ['font', 'colour', 'effects', 'spacing', 'arrange'] : ['colour', 'effects', 'arrange']) : [];
        if (sel && tabs.indexOf(panelMode) < 0) panelMode = null;
        side.hidden = !(sel && sheet === 'side' && panelMode);
        side.innerHTML =
          sel && sheet === 'side' && panelMode
            ? '<div class="pe-sheettabs">' +
              tabs.map(function (k) {
                return '<button type="button" data-open="' + k + '" class="' + (k === panelMode ? 'on' : '') + '">' + { font: 'Font', colour: 'Colour', effects: 'Effects', spacing: 'Spacing', arrange: 'Position' }[k] + '</button>';
              }).join('') +
              '<button type="button" class="pe-x" data-close aria-label="Close">×</button></div>' +
              panelHtml(panelMode)
            : '';
        each(side.querySelectorAll('.pe-sheettabs [data-open]'), function (b) {
          b.onclick = function () {
            openPanel(b.getAttribute('data-open'));
          };
        });
        var sx = side.querySelector('[data-close]');
        if (sx)
          sx.onclick = function () {
            sheet = null;
            draw();
          };
      } else {
        side.hidden = false;
        side.innerHTML = sel
          ? '<div data-sec="colour">' + colourBlock() + '</div><div data-sec="effects">' + effectsBlock() + '</div><div data-sec="arrange">' + arrangeBlock() + '</div>'
          : '<h4>Edit by hand</h4><p class="pe-note">Tap any words on the poster to pick them, then tap again to type. Drag to move, drag a corner to make it bigger, the round handle to turn it.</p><p class="pe-note">The dashed line is where the printer trims: keep words inside it.</p>' +
            (o.paintedTitle ? '<p class="pe-note">Your title is painted into the artwork. To change it, ask Dayli Designer.</p>' : '');
      }
      bindPanel(side);
      root.classList.toggle('pe-sheet-open', isPhone() && !!sheet && (sheet === 'panel' ? !!tab : !!(sel && panelMode)));
      // The little menu by the picked piece.
      if (sel) {
        var t = textOf(sel);
        var small = isPhone();
        mini.innerHTML =
          (t ? '<button type="button" data-m="type">' + (small ? 'Edit' : 'Edit text') + '</button>' : '') +
          '<button type="button" data-m="dup">' + (small ? 'Copy' : 'Duplicate') + '</button>' +
          '<button type="button" data-m="del">Delete</button>' +
          '<button type="button" data-m="lock">' + (sel.hasAttribute('data-locked') ? 'Unlock' : 'Lock') + '</button>' +
          (o.onAI ? '<button type="button" class="pe-ai" data-m="ai">' + (small ? 'AI' : t ? 'Make it pop with AI' : 'Ask AI') + '</button>' : '');
        each(mini.querySelectorAll('[data-m]'), function (b) {
          b.onpointerdown = function (e) {
            e.stopPropagation();
          };
          b.onclick = function () {
            var m = b.getAttribute('data-m');
            if (m === 'type') startEditing(sel);
            else if (m === 'dup') duplicate();
            else if (m === 'del') remove();
            else if (m === 'lock') lock();
            else openTab('ai');
          };
        });
      }
      showBox();
    }

    /** The words layer as saved: the pieces, without the pictures themselves. */
    function save() {
      var copy = layer.cloneNode(true);
      each(copy.querySelectorAll('image[data-upload]'), function (im) {
        im.removeAttribute('href');
      });
      each(copy.querySelectorAll('[data-fixed]'), function (g) {
        g.removeAttribute('data-fixed');
      });
      each(copy.querySelectorAll('g[data-dz][style]'), function (g) {
        g.style.visibility = '';
        if (!g.getAttribute('style')) g.removeAttribute('style');
      });
      var d = copy.querySelector('defs[data-dzdefs]');
      if (d && !d.children.length) d.remove();
      return '<svg xmlns="' + NS + '" viewBox="0 0 ' + frame.w + ' ' + frame.h + '">' + copy.innerHTML + '</svg>';
    }
    /**
     * What changed in each line of words since it opened (its words, font,
     * colour, effect), for copying to the design's other sizes.
     */
    function edits() {
      var out = [];
      pieces().forEach(function (g) {
        var t = textOf(g);
        var was = originals[g.getAttribute('data-id')];
        if (!t || !was) return;
        // Only what they changed in each line goes onto the other sizes.
        var e = { from: was.text, to: textValue(t) };
        if (fontOf(t) !== was.font) e.font = fontOf(t);
        if (fillOf(t) !== was.fill) e.fill = fillOf(t);
        if (e.to !== e.from || e.font || e.fill) out.push(e);
      });
      return out;
    }
    function close() {
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', fit);
      document.body.classList.remove('pe-open');
      root.remove();
    }

    $('[data-undo]').onclick = undo;
    $('[data-redo]').onclick = redo;
    $('[data-cancel]').onclick = function () {
      stopEditing(false);
      var leave = function () {
        close();
        o.onCancel();
      };
      if (!past.length) return leave();
      var ask = document.createElement('div');
      ask.className = 'pe-ask-all';
      ask.innerHTML =
        '<div class="pe-dialog" role="dialog" aria-label="Leave the editor"><h4>Leave without saving?</h4><p>Your changes here will be lost.</p>' +
        '<div class="pe-row2"><button type="button" class="btn" data-stay>Keep editing</button><button type="button" class="btn danger" data-leave>Leave</button></div></div>';
      root.appendChild(ask);
      ask.querySelector('[data-stay]').onclick = function () {
        ask.remove();
      };
      ask.querySelector('[data-leave]').onclick = leave;
    };
    $('[data-done]').onclick = function () {
      stopEditing(true);
      var out = save();
      var ed = edits();
      var finish = function (all) {
        close();
        o.onDone(out, { allSizes: all, edits: ed });
      };
      var changed = ed.some(function (x) {
        return x.from !== x.to;
      });
      if (!(o.sizes && o.sizes.length) || !ed.length) return finish(false);
      var ask = document.createElement('div');
      ask.className = 'pe-ask-all';
      ask.innerHTML =
        '<div class="pe-dialog" role="dialog" aria-label="Save your changes"><h4>Save your changes</h4><p>' +
        (changed ? 'Copy your new words, fonts and colours onto your other sizes too' : 'Copy your fonts and colours onto your other sizes too') +
        ' (' + esc(o.sizes.join(', ')) + ')? Moves and sizes stay on this one.</p>' +
        '<div class="pe-row2"><button type="button" class="btn" data-one>Just this size</button><button type="button" class="btn primary" data-all>All sizes</button></div></div>';
      root.appendChild(ask);
      ask.querySelector('[data-one]').onclick = function () {
        finish(false);
      };
      ask.querySelector('[data-all]').onclick = function () {
        finish(true);
      };
    };

    /** The poster as big as the stage allows. */
    function fit() {
      var r = stage.getBoundingClientRect();
      var pad = isPhone() ? 24 : 56;
      var w = Math.max(160, Math.min(r.width - pad, ((r.height - pad - 24) * frame.w) / frame.h));
      paper.style.width = Math.round(w) + 'px';
      showBox();
    }
    window.addEventListener('resize', function () {
      fit();
      draw();
    });

    /** The piece at a point on the page (the one in front), if any. */
    function pieceAtPoint(x, y) {
      var pad = 8;
      var hit = null;
      pieces().forEach(function (g) {
        if (g.hasAttribute('data-fixed')) return;
        var b = pageBox(g);
        if (b && x >= b.x - pad && x <= b.x2 + pad && y >= b.y - pad && y <= b.y2 + pad) hit = g;
      });
      return hit;
    }

    return load(o.svg).then(function () {
      pieces().forEach(place);
      fit();
      tab = isPhone() ? null : 'text';
      draw();
      // Opened by tapping the poster: what they tapped is picked (words ready to type).
      var picked = o.pick ? pieceAtPoint(o.pick.x, o.pick.y) : null;
      if (picked) {
        select(picked);
        if (textOf(picked) && !picked.hasAttribute('data-locked')) startEditing(picked);
      } else if (o.pick && o.paintedTitle) {
        status.textContent = 'Tap any words to change them. Your title is painted into the artwork: to change it, ask Dayli Designer.';
      }
      artColours(o.art).then(function (c) {
        palette = c;
        if (sel) draw();
      });
      return { save: save };
    });
  }

  return { open: open };
})();
