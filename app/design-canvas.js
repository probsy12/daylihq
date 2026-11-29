/* Dayli designs in the browser: draws a design (the items from
 * window.DayliDesignLayout, bundled from supabase/functions/_shared/design/
 * layout.ts) onto a canvas, with "SAMPLE" across it for previews. The print
 * PDF is drawn from the same items on the server, after payment.
 * Plain browser JavaScript. */
window.DayliDesignCanvas = (function () {
  'use strict';

  var fontsReady = null;
  /** Loads the design fonts once (web/fonts/design). */
  function loadFonts(base) {
    if (fontsReady) return fontsReady;
    var L = window.DayliDesignLayout;
    var list = Object.keys(L.FONTS).map(function (k) {
      var f = L.FONTS[k];
      var face = new FontFace(f.family, 'url(' + base + f.file + ')');
      document.fonts.add(face);
      return face.load().catch(function () {
        return null;
      });
    });
    fontsReady = Promise.all(list);
    return fontsReady;
  }

  var mctx = null;
  /** Text width in mm, with the real font (a layout.ts Measure). */
  function measure(font, size, text) {
    if (!mctx) mctx = document.createElement('canvas').getContext('2d');
    var f = window.DayliDesignLayout.FONTS[font];
    mctx.font = '100px "' + f.family + '"';
    return (mctx.measureText(text).width / 100) * size;
  }

  var qrCache = {};
  function qrModules(text) {
    if (qrCache[text]) return qrCache[text];
    var q = window.qrcode(0, 'M');
    q.addData(text);
    q.make();
    var n = q.getModuleCount();
    var rows = [];
    for (var r = 0; r < n; r++) {
      var row = [];
      for (var c = 0; c < n; c++) row.push(q.isDark(r, c));
      rows.push(row);
    }
    qrCache[text] = rows;
    return rows;
  }

  function withAlpha(ctx, opacity, fn) {
    ctx.save();
    if (opacity != null) ctx.globalAlpha = opacity;
    fn();
    ctx.restore();
  }

  function drawImage(ctx, img, it, s) {
    var x = it.x * s;
    var y = it.y * s;
    var w = it.w * s;
    var h = it.h * s;
    ctx.save();
    ctx.beginPath();
    if (it.clip === 'circle') ctx.arc(x + w / 2, y + h / 2, Math.min(w, h) / 2, 0, Math.PI * 2);
    else ctx.rect(x, y, w, h);
    ctx.clip();
    if (it.opacity != null) ctx.globalAlpha = it.opacity;
    var iw = img.naturalWidth || img.width;
    var ih = img.naturalHeight || img.height;
    var k = it.fit === 'contain' ? Math.min(w / iw, h / ih) : Math.max(w / iw, h / ih);
    var dw = iw * k;
    var dh = ih * k;
    var dx = it.fit === 'contain' ? x : x + (w - dw) / 2;
    ctx.drawImage(img, dx, y + (h - dh) / 2, dw, dh);
    ctx.restore();
  }

  /**
   * Draws `drawing` on `canvas`, `width` CSS pixels wide.
   * opts: { width, images: {art, logo} (loaded <img>), qrText, watermark,
   *         guides, dpr }
   */
  function draw(canvas, drawing, opts) {
    var L = window.DayliDesignLayout;
    var dpr = opts.dpr || window.devicePixelRatio || 1;
    var s = (opts.width / drawing.w) * dpr;
    canvas.width = Math.round(drawing.w * s);
    canvas.height = Math.round(drawing.h * s);
    if (!opts.exact) {
      canvas.style.width = opts.width + 'px';
      canvas.style.height = Math.round((opts.width * drawing.h) / drawing.w) + 'px';
    }
    var ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    var images = opts.images || {};
    drawing.items.forEach(function (it) {
      switch (it.t) {
        case 'rect':
          withAlpha(ctx, it.opacity, function () {
            if (it.fill) {
              ctx.fillStyle = it.fill;
              ctx.fillRect(it.x * s, it.y * s, it.w * s, it.h * s);
            }
            if (it.stroke) {
              ctx.strokeStyle = it.stroke;
              ctx.lineWidth = (it.sw || 0.5) * s;
              ctx.strokeRect(it.x * s, it.y * s, it.w * s, it.h * s);
            }
          });
          break;
        case 'circle':
          withAlpha(ctx, it.opacity, function () {
            ctx.beginPath();
            ctx.arc(it.cx * s, it.cy * s, it.r * s, 0, Math.PI * 2);
            if (it.fill) {
              ctx.fillStyle = it.fill;
              ctx.fill();
            }
            if (it.stroke) {
              ctx.strokeStyle = it.stroke;
              ctx.lineWidth = (it.sw || 0.5) * s;
              ctx.stroke();
            }
          });
          break;
        case 'path':
          withAlpha(ctx, it.opacity, function () {
            ctx.setTransform(s, 0, 0, s, 0, 0);
            var p = new Path2D(it.d);
            if (it.fill) {
              ctx.fillStyle = it.fill;
              ctx.fill(p);
            }
            if (it.stroke) {
              ctx.strokeStyle = it.stroke;
              ctx.lineWidth = it.sw || 0.5;
              ctx.stroke(p);
            }
          });
          break;
        case 'text':
          ctx.save();
          ctx.fillStyle = it.color;
          ctx.font = it.size * s + 'px "' + L.FONTS[it.font].family + '"';
          ctx.textAlign = it.align;
          ctx.textBaseline = 'alphabetic';
          ctx.fillText(it.text, it.x * s, it.y * s);
          ctx.restore();
          break;
        case 'image':
          if (images[it.key]) drawImage(ctx, images[it.key], it, s);
          else
            withAlpha(ctx, 0.35, function () {
              ctx.fillStyle = '#888888';
              ctx.fillRect(it.x * s, it.y * s, it.w * s, it.h * s);
            });
          break;
        case 'qr':
          if (!opts.qrText) break;
          var m = qrModules(opts.qrText);
          var n = m.length + 2;
          var cell = (it.size * s) / n;
          ctx.fillStyle = it.bg;
          ctx.fillRect(it.x * s, it.y * s, it.size * s, it.size * s);
          ctx.fillStyle = it.fg;
          for (var r = 0; r < m.length; r++) {
            for (var c = 0; c < m.length; c++) {
              if (m[r][c]) ctx.fillRect(it.x * s + (c + 1) * cell, it.y * s + (r + 1) * cell, cell + 0.5, cell + 0.5);
            }
          }
          break;
        case 'guide':
          if (!opts.guides) break;
          ctx.save();
          if (it.kind === 'hidden') {
            ctx.fillStyle = 'rgba(255,255,255,0.18)';
            ctx.fillRect(it.x * s, it.y * s, it.w * s, it.h * s);
            ctx.strokeStyle = 'rgba(255,255,255,0.8)';
            ctx.setLineDash([6 * dpr, 5 * dpr]);
            ctx.lineWidth = 1.5 * dpr;
            ctx.beginPath();
            ctx.moveTo(0, it.y * s);
            ctx.lineTo(canvas.width, it.y * s);
            ctx.stroke();
            ctx.fillStyle = 'rgba(255,255,255,0.9)';
            ctx.font = '700 ' + 10 * dpr + 'px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('HIDDEN IN THE STAND', canvas.width / 2, (it.y + it.h / 2) * s);
          } else if (it.kind === 'hem') {
            ctx.strokeStyle = 'rgba(255,255,255,0.55)';
            ctx.setLineDash([5 * dpr, 4 * dpr]);
            ctx.lineWidth = 1 * dpr;
            ctx.strokeRect(it.x * s, it.y * s, it.w * s, it.h * s);
          } else if (it.kind === 'eyelet') {
            ctx.fillStyle = 'rgba(255,255,255,0.9)';
            ctx.strokeStyle = 'rgba(0,0,0,0.35)';
            ctx.beginPath();
            ctx.arc(it.x * s, it.y * s, Math.max(3 * dpr, 12 * s), 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          }
          ctx.restore();
          break;
      }
    });
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (opts.watermark) watermark(ctx, canvas.width, canvas.height, dpr);
  }

  function watermark(ctx, w, h, dpr) {
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.rotate(-Math.PI / 6);
    var size = Math.max(14 * dpr, Math.min(w, h) / 11);
    ctx.font = '800 ' + size + 'px "Dayli Sans Bold", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    var diag = Math.hypot(w, h);
    var stepY = size * 2.2;
    var stepX = size * 6;
    for (var y = -diag / 2; y < diag / 2; y += stepY) {
      for (var x = -diag / 2; x < diag / 2; x += stepX) {
        var off = (Math.round(y / stepY) % 2) * (stepX / 2);
        ctx.fillStyle = 'rgba(255,255,255,0.34)';
        ctx.fillText('SAMPLE', x + off, y);
        ctx.fillStyle = 'rgba(0,0,0,0.12)';
        ctx.fillText('SAMPLE', x + off + 1.5 * dpr, y + 1.5 * dpr);
      }
    }
    ctx.restore();
  }

  return { loadFonts: loadFonts, measure: measure, draw: draw };
})();
