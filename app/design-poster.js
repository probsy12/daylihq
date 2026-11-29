/* Dayli HQ: posters designed by Claude Haiku as SVG (Posters & banners).
 *
 *   clean(svg)              the AI's SVG made safe (the browser's own parser,
 *                           only drawing tags and attributes kept)
 *   compose(svg, frame, o)  ready to draw: Dayli's drawing kit, the fonts and
 *                           the real QR code added
 *   canvas(svg, w, h)       drawn on a canvas (preview, check, print files)
 *   measure(svg, frame)     the free code check: every word measured for
 *                           overlaps, being covered, off the page, too small
 *   pdf / png               the print files, once paid
 * Plain browser JavaScript; the kit comes from design-kit.js. */
window.DayliPoster = (function () {
  'use strict';
  var NS = 'http://www.w3.org/2000/svg';
  var FONT_BASE = '../fonts/design/';
  function K() {
    return window.DayliDesignKit;
  }

  // --- making it safe -----------------------------------------------------------

  var TAGS = {};
  (
    'svg g defs symbol use path rect circle ellipse line polyline polygon text tspan textPath linearGradient radialGradient stop ' +
    'pattern clipPath mask marker filter style title desc feTurbulence feColorMatrix feComposite feDropShadow feGaussianBlur ' +
    'feOffset feMerge feMergeNode feFlood feBlend feMorphology feDisplacementMap feComponentTransfer feFuncR feFuncG feFuncB feFuncA'
  )
    .split(' ')
    .forEach(function (t) {
      TAGS[t] = true;
    });

  function cleanValue(v) {
    return v.replace(/url\(\s*['"]?(?!#)[^)]*\)/gi, 'none').replace(/javascript:/gi, '');
  }

  function cleanNode(el) {
    Array.prototype.slice.call(el.children).forEach(function (c) {
      // The organiser's own pictures stay (the picture is added when drawn).
      if (c.localName === 'image') {
        var up = c.getAttribute('data-upload') || '';
        if (!/^[\w./-]+$/.test(up) || up.indexOf('..') >= 0) return c.remove();
        c.removeAttribute('href');
        c.removeAttribute('xlink:href');
      } else if (!TAGS[c.localName]) return c.remove();
      cleanNode(c);
    });
    Array.prototype.slice.call(el.attributes).forEach(function (a) {
      var name = a.name.toLowerCase();
      if (name.indexOf('on') === 0) return el.removeAttribute(a.name);
      if ((name === 'href' || name === 'xlink:href') && a.value.trim().charAt(0) !== '#') return el.removeAttribute(a.name);
      var v = cleanValue(a.value);
      if (v !== a.value) el.setAttribute(a.name, v);
    });
    if (el.localName === 'style') el.textContent = cleanValue(el.textContent.replace(/@import[^;]*;?/gi, ''));
  }

  /** The AI's SVG made safe, or null if it isn't a drawing. */
  function clean(text) {
    if (!text || typeof DOMParser === 'undefined') return null;
    var doc = new DOMParser().parseFromString(text, 'image/svg+xml');
    if (doc.getElementsByTagName('parsererror').length) return null;
    var root = doc.documentElement;
    if (!root || root.localName !== 'svg') return null;
    cleanNode(root);
    root.removeAttribute('width');
    root.removeAttribute('height');
    root.setAttribute('xmlns', NS);
    return new XMLSerializer().serializeToString(root);
  }

  /**
   * Puts the organiser's own pictures into a (clean) poster before it's drawn:
   * picture(path) gives each one as a data: URL (an SVG drawn as a picture
   * can't load files).
   */
  function withPictures(svg, picture) {
    var paths = [];
    svg.replace(/data-upload="([\w./-]+)"/g, function (m, p) {
      if (paths.indexOf(p) < 0) paths.push(p);
      return m;
    });
    if (!paths.length) return Promise.resolve(svg);
    return Promise.all(
      paths.map(function (p) {
        return Promise.resolve(picture(p)).catch(function () {
          return null;
        });
      }),
    ).then(function (urls) {
      return svg.replace(/<image\b([^>]*?)data-upload="([\w./-]+)"([^>]*?)\/?>/g, function (m, a, p, b) {
        var url = urls[paths.indexOf(p)];
        return url ? '<image' + a + 'data-upload="' + p + '" href="' + url + '"' + b + '/>' : '';
      });
    });
  }

  // --- ready to draw ----------------------------------------------------------------

  var fontCache = {};
  /** One poster font as CSS with the file inside (an SVG drawn as a picture can't load files). */
  function fontFace(family) {
    var file = K().POSTER_FONTS[family];
    if (!fontCache[family]) {
      fontCache[family] = fetch(FONT_BASE + file)
        .then(function (r) {
          if (!r.ok) throw new Error('font ' + r.status);
          return r.arrayBuffer();
        })
        .then(function (buf) {
          var bytes = new Uint8Array(buf);
          var bin = '';
          for (var i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
          var woff2 = /\.woff2$/.test(file);
          return (
            '@font-face{font-family:"' + family + '";src:url(data:font/' + (woff2 ? 'woff2' : 'ttf') + ';base64,' + btoa(bin) + ') format("' + (woff2 ? 'woff2' : 'truetype') + '")}'
          );
        });
      fontCache[family].catch(function () {
        delete fontCache[family];
      });
    }
    return fontCache[family];
  }

  /** The fonts a poster uses (only those are put inside it). */
  function fonts(svg) {
    var map = K().POSTER_FONTS;
    var used = Object.keys(map).filter(function (f) {
      return new RegExp('font-family\\s*[:=]\\s*["\']?[^;"\'>]*\\b' + f + '\\b').test(svg);
    });
    return Promise.all(used.map(fontFace)).then(function (list) {
      return list.join('');
    });
  }

  var pageFonts = null;
  /** The same fonts on the page itself, for measuring words. */
  function loadPageFonts() {
    if (!pageFonts) {
      var map = K().POSTER_FONTS;
      pageFonts = Promise.all(
        Object.keys(map).map(function (family) {
          var face = new FontFace(family, 'url(' + FONT_BASE + map[family] + ')');
          return face.load().then(function (f) {
            document.fonts.add(f);
          });
        }),
      ).catch(function () {
        pageFonts = null;
      });
    }
    return pageFonts;
  }

  /** The QR code as one path, in a white rounded square. */
  function qrSvg(text, box) {
    var q = window.qrcode(0, 'M');
    q.addData(text);
    q.make();
    var n = q.getModuleCount();
    var pad = box.size * 0.08;
    var c = (box.size - 2 * pad) / n;
    var d = '';
    for (var r = 0; r < n; r++) {
      for (var k = 0; k < n; k++) {
        if (q.isDark(r, k)) d += 'M' + (box.x + pad + k * c).toFixed(2) + ' ' + (box.y + pad + r * c).toFixed(2) + 'h' + (c + 0.25).toFixed(2) + 'v' + (c + 0.25).toFixed(2) + 'h-' + (c + 0.25).toFixed(2) + 'z';
      }
    }
    return (
      '<rect x="' + box.x + '" y="' + box.y + '" width="' + box.size + '" height="' + box.size + '" rx="' + (box.size * 0.06).toFixed(1) + '" fill="#fff"/>' +
      '<path d="' + d + '" fill="#111"/>'
    );
  }

  /**
   * The poster ready to draw: the kit, the fonts (opts.fontCss), its size in
   * pixels, and the QR code (opts.qrText) in the frame's square.
   */
  function compose(svg, frame, opts) {
    opts = opts || {};
    var head = K().KIT_DEFS + (opts.fontCss ? '<style>' + opts.fontCss + '</style>' : '');
    var out = svg.replace(/<svg\b[^>]*>/, function (tag) {
      var sized = opts.width ? tag.replace(/>$/, ' width="' + opts.width + '" height="' + opts.height + '">') : tag;
      return sized + head;
    });
    if (opts.qrText && frame.qr) {
      var end = out.lastIndexOf('</svg>');
      out = out.slice(0, end) + qrSvg(opts.qrText, frame.qr) + out.slice(end);
    }
    return out;
  }

  function picture(svg) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () {
        // Give the fonts inside the picture a moment to be used.
        setTimeout(function () {
          resolve(img);
        }, 60);
      };
      img.onerror = function () {
        reject(new Error('The poster couldn’t be drawn.'));
      };
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    });
  }

  /**
   * Draws a poster at w × h pixels: the painted artwork (opts.art, a loaded
   * image) if it has one, the words over it, the QR code, and SAMPLE across
   * it if asked.
   */
  function canvas(svg, frame, w, h, opts) {
    opts = opts || {};
    return fonts(svg).then(function (css) {
      var full = compose(svg, frame, { fontCss: css, qrText: opts.qrText, width: w, height: h });
      return picture(full).then(function (img) {
        var c = opts.canvas || document.createElement('canvas');
        c.width = w;
        c.height = h;
        var g = c.getContext('2d');
        g.fillStyle = '#fff';
        g.fillRect(0, 0, w, h);
        if (opts.art) cover(g, opts.art, w, h);
        g.drawImage(img, 0, 0, w, h);
        if (opts.sample) watermark(g, w, h);
        return c;
      });
    });
  }

  /** The painted artwork, filling the page (cropped to its shape if need be). */
  function cover(g, img, w, h) {
    var iw = img.naturalWidth || img.width;
    var ih = img.naturalHeight || img.height;
    var k = Math.max(w / iw, h / ih);
    var sw = w / k;
    var sh = h / k;
    g.drawImage(img, (iw - sw) / 2, (ih - sh) / 2, sw, sh, 0, 0, w, h);
  }

  function watermark(g, w, h) {
    g.save();
    g.translate(w / 2, h / 2);
    g.rotate(-Math.atan2(h, w));
    var size = Math.max(18, Math.round(Math.hypot(w, h) / 9));
    g.font = '900 ' + size + 'px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineWidth = Math.max(2, size / 14);
    for (var row = -3; row <= 3; row++) {
      var y = row * size * 1.9;
      g.strokeStyle = 'rgba(0,0,0,0.28)';
      g.fillStyle = 'rgba(255,255,255,0.5)';
      g.strokeText('SAMPLE', row % 2 ? size * 1.6 : 0, y);
      g.fillText('SAMPLE', row % 2 ? size * 1.6 : 0, y);
    }
    g.restore();
  }

  // --- the free code check -------------------------------------------------------------

  function area(b) {
    return Math.max(0, b.w) * Math.max(0, b.h);
  }
  function overlap(a, b) {
    var w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
    var h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
    return w > 0 && h > 0 ? w * h : 0;
  }
  /** Roughly where the letters are in a line's box (it has room for accents and tails). */
  function ink(b) {
    return { x: b.x, y: b.y + b.h * 0.22, w: b.w, h: b.h * 0.62 };
  }
  function where(b, frame) {
    var cx = b.x + b.w / 2;
    var cy = b.y + b.h / 2;
    var v = cy < frame.h / 3 ? 'top' : cy < (2 * frame.h) / 3 ? 'middle' : 'bottom';
    var hz = cx < frame.w / 3 ? 'left' : cx < (2 * frame.w) / 3 ? 'centre' : 'right';
    return v === 'middle' && hz === 'centre' ? 'in the middle' : v + (hz === 'centre' ? '' : ' ' + hz);
  }
  function shown(el, stop) {
    var o = 1;
    for (var n = el; n && n !== stop; n = n.parentElement) {
      var cs = getComputedStyle(n);
      if (cs.display === 'none' || cs.visibility === 'hidden') return 0;
      o *= Number(cs.opacity);
    }
    return o;
  }
  function hidden(el) {
    return Boolean(el.closest('defs, symbol, clipPath, mask, pattern, marker, filter'));
  }

  /**
   * Draws the poster on the page (off screen, 1 pixel per unit) and measures
   * every word: problems in words Haiku can act on, saying where they are.
   */
  function measure(svg, frame) {
    return loadPageFonts().then(function () {
      var host = document.createElement('div');
      host.setAttribute('aria-hidden', 'true');
      host.style.cssText = 'position:fixed;left:-20000px;top:0;width:' + frame.w + 'px;height:' + frame.h + 'px;overflow:hidden;pointer-events:none';
      host.innerHTML = compose(svg, frame, { width: frame.w, height: frame.h });
      document.body.appendChild(host);
      return (document.fonts ? document.fonts.ready : Promise.resolve()).then(function () {
        try {
          return check(host.querySelector('svg'), frame);
        } finally {
          host.remove();
        }
      });
    });
  }

  /** Where each line of words sits ({words, x, y, w, h} in frame units). */
  function boxes(svg, frame) {
    return loadPageFonts().then(function () {
      var host = document.createElement('div');
      host.setAttribute('aria-hidden', 'true');
      host.style.cssText = 'position:fixed;left:-20000px;top:0;width:' + frame.w + 'px;height:' + frame.h + 'px;overflow:hidden;pointer-events:none';
      host.innerHTML = compose(svg, frame, { width: frame.w, height: frame.h });
      document.body.appendChild(host);
      return (document.fonts ? document.fonts.ready : Promise.resolve()).then(function () {
        try {
          var root = host.querySelector('svg');
          var o = root.getBoundingClientRect();
          return Array.prototype.slice
            .call(root.querySelectorAll('text'))
            .filter(function (t) {
              return !hidden(t) && t.textContent.trim();
            })
            .map(function (t) {
              var r = t.getBoundingClientRect();
              return { words: t.textContent.replace(/\s+/g, ' ').trim(), x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height };
            });
        } finally {
          host.remove();
        }
      });
    });
  }

  /** Lines of words in a poster (not the drawing kit's). */
  function lines(svg) {
    var doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
    return Array.prototype.slice.call(doc.getElementsByTagName('text')).filter(function (t) {
      return !t.closest('defs, symbol');
    });
  }
  function lineCount(svg) {
    return lines(svg).length;
  }
  /** The poster with only its first k lines of words (it builds up line by line). */
  function firstLines(svg, k) {
    var doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
    Array.prototype.slice
      .call(doc.getElementsByTagName('text'))
      .filter(function (t) {
        return !t.closest('defs, symbol');
      })
      .forEach(function (t, i) {
        if (i >= k) t.remove();
      });
    return new XMLSerializer().serializeToString(doc.documentElement);
  }

  function check(root, frame) {
    var o = root.getBoundingClientRect();
    function box(el) {
      var r = el.getBoundingClientRect();
      return { x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height };
    }
    var texts = Array.prototype.slice.call(root.querySelectorAll('text')).filter(function (t) {
      return !hidden(t) && t.textContent.trim() && shown(t, root) > 0.05;
    });
    var shapes = Array.prototype.slice.call(root.querySelectorAll('rect, path, circle, ellipse, polygon, polyline, use')).filter(function (s) {
      if (hidden(s) || s.closest('text')) return false;
      var f = s.getAttribute('filter') || '';
      if (/grain/.test(f)) return false;
      if (shown(s, root) < 0.2) return false;
      if (s.localName === 'use') return true;
      var cs = getComputedStyle(s);
      return cs.fill !== 'none' && Number(cs.fillOpacity) >= 0.2;
    });
    var problems = [];
    var edge = frame.bleed + (frame.margin - frame.bleed) * 0.5;
    var small = frame.w * 0.024;
    var boxes = texts.map(function (t) {
      return { el: t, b: box(t), words: t.textContent.replace(/\s+/g, ' ').trim().slice(0, 40) };
    });
    boxes.forEach(function (t) {
      var b = t.b;
      var at = where(b, frame);
      if (b.x < edge - 1 || b.y < edge - 1 || b.x + b.w > frame.w - edge + 1 || b.y + b.h > frame.h - edge + 1) {
        problems.push('"' + t.words + '" goes off the edge of the page, or so close the printer may trim it (' + at + ')');
      } else if (frame.bottomClear && b.y + b.h > frame.h - frame.bottomClear - frame.margin + 1) {
        problems.push('"' + t.words + '" is in the bottom area hidden by the banner’s stand (' + at + ')');
      }
      if (b.h < small && t.words.length > 1) problems.push('"' + t.words + '" is too small to read from a distance (' + at + ')');
      if (frame.qr && overlap(b, { x: frame.qr.x, y: frame.qr.y, w: frame.qr.size, h: frame.qr.size }) > area(b) * 0.05) {
        problems.push('"' + t.words + '" is inside the QR code’s square (' + at + ')');
      }
      var cover = shapes.filter(function (s) {
        return t.el.compareDocumentPosition(s) & Node.DOCUMENT_POSITION_FOLLOWING && overlap(b, box(s)) > area(b) * 0.25;
      });
      if (cover.length) problems.push('"' + t.words + '" is covered by a shape drawn on top of it (' + at + ')');
    });
    for (var i = 0; i < boxes.length; i++) {
      for (var j = i + 1; j < boxes.length; j++) {
        var a = boxes[i];
        var c = boxes[j];
        if (a.words === c.words) continue; // a shadow copy
        if (a.el.contains(c.el) || c.el.contains(a.el)) continue;
        // The letters themselves, not the line's full height (stacked titles sit tight).
        if (overlap(ink(a.b), ink(c.b)) > Math.min(area(ink(a.b)), area(ink(c.b))) * 0.15) {
          problems.push('"' + a.words + '" and "' + c.words + '" overlap (' + where(a.b, frame) + ')');
        }
      }
    }
    return problems.slice(0, 12);
  }

  // --- the files, once paid ----------------------------------------------------------

  var pdfLib = null;
  function loadPdfLib() {
    if (window.PDFLib) return Promise.resolve(window.PDFLib);
    if (!pdfLib) {
      pdfLib = new Promise(function (resolve, reject) {
        var s = document.createElement('script');
        s.src = 'vendor/pdf-lib.min.js';
        s.onload = function () {
          resolve(window.PDFLib);
        };
        s.onerror = function () {
          pdfLib = null;
          reject(new Error('The PDF maker didn’t load. Check your connection and try again.'));
        };
        document.head.appendChild(s);
      });
    }
    return pdfLib;
  }

  function blobOf(c, type, quality) {
    return new Promise(function (resolve, reject) {
      c.toBlob(
        function (b) {
          if (b) resolve(b);
          else reject(new Error('The poster was too big to draw on this device. Try a computer.'));
        },
        type,
        quality,
      );
    });
  }

  /** Pixels for a print size: up to 300 dpi, within what phones can draw. */
  function printPixels(size) {
    var wIn = (size.w + 2 * size.bleed) / 25.4;
    var hIn = (size.h + 2 * size.bleed) / 25.4;
    var dpi = Math.min(300, Math.sqrt(16e6 / (wIn * hIn)));
    return { w: Math.round(wIn * dpi), h: Math.round(hIn * dpi), dpi: Math.round(dpi) };
  }

  /** A print-ready PDF: full size with bleed, the trim marked for the printer. */
  function pdf(svg, frame, size, opts) {
    var px = printPixels(size);
    return Promise.all([loadPdfLib(), canvas(svg, frame, px.w, px.h, { qrText: opts.qrText, art: opts.art })])
      .then(function (r) {
        return blobOf(r[1], 'image/jpeg', 0.92).then(function (jpg) {
          return jpg.arrayBuffer().then(function (buf) {
            return { lib: r[0], jpg: new Uint8Array(buf) };
          });
        });
      })
      .then(function (x) {
        var pt = 72 / 25.4;
        var W = (size.w + 2 * size.bleed) * pt;
        var H = (size.h + 2 * size.bleed) * pt;
        var b = size.bleed * pt;
        return x.lib.PDFDocument.create().then(function (doc) {
          return doc.embedJpg(x.jpg).then(function (img) {
            var page = doc.addPage([W, H]);
            page.drawImage(img, { x: 0, y: 0, width: W, height: H });
            page.setBleedBox(0, 0, W, H);
            page.setTrimBox(b, b, W - 2 * b, H - 2 * b);
            doc.setTitle(opts.title || 'Poster');
            doc.setCreator('Dayli HQ');
            doc.setProducer('Dayli HQ');
            return doc.save().then(function (bytes) {
              return new Blob([bytes], { type: 'application/pdf' });
            });
          });
        });
      });
  }

  /** A picture for social media at its exact pixels. */
  function png(svg, frame, size, opts) {
    var px = size.px || [Math.round(size.w * 4), Math.round(size.h * 4)];
    return canvas(svg, frame, px[0], px[1], { qrText: opts.qrText, art: opts.art }).then(function (c) {
      return blobOf(c, 'image/png');
    });
  }

  return {
    clean: clean,
    compose: compose,
    canvas: canvas,
    measure: measure,
    pdf: pdf,
    png: png,
    printPixels: printPixels,
    loadPageFonts: loadPageFonts,
    boxes: boxes,
    withPictures: withPictures,
    lineCount: lineCount,
    firstLines: firstLines,
  };
})();
