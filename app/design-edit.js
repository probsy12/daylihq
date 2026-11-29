/* Dayli HQ: editing a poster by hand (Posters & banners → Edit by hand).
 *
 * The poster's words layer (an SVG, set by Claude Haiku over the painted
 * artwork) opens as something to move about: every line of words and every
 * picture is a piece to drag, drag bigger or smaller by a corner, turn,
 * bring forward or send back, recolour, change the font of, retype or delete.
 * Add their own words, or a picture (a logo, a sponsor). Undo and redo; the
 * printer's trim and the QR code's square shown as guides.
 *
 * Each piece is wrapped in <g data-dz> holding its move, size and turn
 * (data-tx, data-ty, data-s, data-r, about its middle data-cx, data-cy), so
 * the saved SVG is still an ordinary drawing Haiku can carry on changing.
 * Pictures are <image data-upload="owner/design/file">: the screen adds the
 * picture itself when it draws them. Plain browser JavaScript. */
window.DayliPosterEditor = (function () {
  'use strict';
  var NS = 'http://www.w3.org/2000/svg';
  var FONTS = [
    ['Bebas', 'Tall capitals'],
    ['Archivo', 'Heavy wide'],
    ['SansB', 'Rounded bold'],
    ['Slab', 'Slab serif'],
    ['Ultra', 'Fat slab'],
    ['Western', 'Western'],
    ['Abril', 'Display serif'],
    ['Playfair', 'Classic serif'],
    ['DMSerif', 'Soft serif'],
    ['Script', 'Brush script'],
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

  /**
   * Opens the editor in `host`. o: { svg, frame, art (picture URL or null),
   * kitDefs, width (CSS pixels), picture(path) → Promise<url>, upload(file) →
   * Promise<{path, url, w, h}>, onDone(svg), onCancel() }.
   */
  function open(host, o) {
    var frame = o.frame;
    var past = [];
    var ahead = [];
    var sel = null;
    var drag = null;

    host.innerHTML =
      '<div class="pe">' +
      '<div class="pe-bar" data-bar></div>' +
      '<div class="pe-wrap"><div class="pe-paper" data-paper><div class="pe-box" data-box hidden><i data-h="nw"></i><i data-h="ne"></i><i data-h="sw"></i><i data-h="se"></i><b data-h="rot" title="Turn"></b></div><div class="pe-vguide" data-vg hidden></div></div></div>' +
      '<p class="pe-tip">Drag to move. Drag a corner to make it bigger or smaller, the round handle to turn it. The dashed line is where the printer trims: keep words inside it.</p>' +
      '</div>';
    var paper = host.querySelector('[data-paper]');
    if (o.width) paper.style.width = o.width + 'px';
    var box = host.querySelector('[data-box]');
    var vguide = host.querySelector('[data-vg]');
    var bar = host.querySelector('[data-bar]');

    // --- the drawing -----------------------------------------------------------
    var svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 ' + frame.w + ' ' + frame.h);
    svg.setAttribute('class', 'pe-svg');
    paper.insertBefore(svg, box);
    var kit = document.createElementNS(NS, 'g');
    kit.innerHTML = o.kitDefs || '';
    svg.appendChild(kit);
    if (o.art) {
      var art = document.createElementNS(NS, 'image');
      art.setAttribute('href', o.art);
      art.setAttribute('width', frame.w);
      art.setAttribute('height', frame.h);
      art.setAttribute('preserveAspectRatio', 'xMidYMid slice');
      art.setAttribute('class', 'pe-art');
      svg.appendChild(art);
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

    function load(text) {
      var doc = new DOMParser().parseFromString(text, 'image/svg+xml');
      var root = doc.documentElement;
      layer.innerHTML = '';
      Array.prototype.slice.call(root.childNodes).forEach(function (n) {
        if (n.nodeType === 1) layer.appendChild(document.importNode(n, true));
      });
      flatten();
      wrapAll();
      return showPictures();
    }

    /** Lines of words grouped together come apart, so each can be moved. */
    function flatten() {
      Array.prototype.slice.call(layer.children).forEach(function (g) {
        if (g.localName !== 'g' || g.hasAttribute('data-dz') || g.getAttribute('transform')) return;
        var kids = Array.prototype.slice.call(g.children);
        if (!kids.length || !kids.every(function (k) { return k.localName === 'text'; })) return;
        kids.forEach(function (t) {
          Array.prototype.slice.call(g.attributes).forEach(function (a) {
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
    function wrapAll() {
      Array.prototype.slice.call(layer.children).forEach(function (el) {
        if (!isPiece(el)) return;
        if (el.localName === 'g' && el.hasAttribute('data-dz')) return;
        wrap(el);
      });
      Array.prototype.slice.call(layer.querySelectorAll('g[data-dz]')).forEach(function (g) {
        // A piece filling (nearly) the whole page is a background: not picked up.
        var b = safeBox(g.firstElementChild);
        if (b && b.width * b.height > frame.w * frame.h * 0.85) g.setAttribute('data-fixed', '1');
      });
    }
    function wrap(el) {
      var g = document.createElementNS(NS, 'g');
      g.setAttribute('data-dz', '1');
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
      var b = safeBox(g.firstElementChild) || { x: 0, y: 0, width: 0, height: 0 };
      g.setAttribute('data-cx', (b.x + b.width / 2).toFixed(1));
      g.setAttribute('data-cy', (b.y + b.height / 2).toFixed(1));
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

    function snapshot() {
      return layer.innerHTML;
    }
    function remember() {
      past.push(snapshot());
      if (past.length > 60) past.shift();
      ahead = [];
      undoButtons();
    }
    /** Only the undo and redo buttons (the toolbar stays, so typing isn't lost). */
    function undoButtons() {
      var u = bar.querySelector('[data-undo]');
      var r = bar.querySelector('[data-redo]');
      if (u) u.disabled = !past.length;
      if (r) r.disabled = !ahead.length;
    }
    function restore(html) {
      layer.innerHTML = html;
      select(null);
      showPictures();
    }

    // --- choosing and moving pieces -------------------------------------------------
    function unitsPerPixel() {
      return frame.w / svg.getBoundingClientRect().width;
    }
    function select(g) {
      sel = g && !g.hasAttribute('data-fixed') ? g : null;
      showBox();
      tools();
    }
    function showBox() {
      if (!sel) {
        box.hidden = true;
        return;
      }
      var p = paper.getBoundingClientRect();
      var r = sel.getBoundingClientRect();
      box.hidden = false;
      box.style.left = r.left - p.left - 6 + 'px';
      box.style.top = r.top - p.top - 6 + 'px';
      box.style.width = r.width + 12 + 'px';
      box.style.height = r.height + 12 + 'px';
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
      select(g);
      if (!g) return;
      e.preventDefault();
      svg.setPointerCapture(e.pointerId);
      drag = { kind: 'move', x: e.clientX, y: e.clientY, tx: num(g.getAttribute('data-tx'), 0), ty: num(g.getAttribute('data-ty'), 0), moved: false, before: snapshot() };
    });
    box.addEventListener('pointerdown', function (e) {
      var h = e.target.getAttribute('data-h');
      if (!sel || !h) return;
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
      drag.moved = true;
      if (drag.kind === 'move') {
        var k = unitsPerPixel();
        var tx = drag.tx + (e.clientX - drag.x) * k;
        var ty = drag.ty + (e.clientY - drag.y) * k;
        // Snaps to the middle of the page.
        var cx = num(sel.getAttribute('data-cx'), 0);
        var snap = Math.abs(cx + tx - frame.w / 2) < 8 * k;
        if (snap) tx = frame.w / 2 - cx;
        vguide.hidden = !snap;
        sel.setAttribute('data-tx', tx.toFixed(1));
        sel.setAttribute('data-ty', ty.toFixed(1));
      } else if (drag.kind === 'size') {
        var d = Math.hypot(e.clientX - drag.m.x, e.clientY - drag.m.y);
        sel.setAttribute('data-s', Math.max(0.15, Math.min(12, (drag.s * d) / drag.d)).toFixed(3));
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
      if (drag && drag.moved) {
        past.push(drag.before);
        if (past.length > 60) past.shift();
        ahead = [];
        undoButtons();
      }
      drag = null;
      vguide.hidden = true;
    }
    svg.addEventListener('pointermove', onMove);
    box.addEventListener('pointermove', onMove);
    svg.addEventListener('pointerup', onUp);
    box.addEventListener('pointerup', onUp);
    svg.addEventListener('pointercancel', onUp);
    window.addEventListener('resize', showBox);

    function onKey(e) {
      var t = e.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA')) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if (!sel) return;
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        remove();
      } else if (/^Arrow/.test(e.key)) {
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

    // --- changing a piece ---------------------------------------------------------------
    function textOf(g) {
      var c = g && g.firstElementChild;
      return c && c.localName === 'text' ? c : null;
    }
    function textValue(t) {
      return t.textContent.replace(/\s+/g, ' ').trim();
    }
    function setText(t, value) {
      var path = t.querySelector('textPath');
      if (path) path.textContent = value;
      else t.textContent = value;
      t.removeAttribute('textLength');
      t.removeAttribute('lengthAdjust');
    }
    function attr(t, name) {
      var v = t.getAttribute(name);
      if (v) return v;
      var kid = t.querySelector('[' + name + ']');
      return kid ? kid.getAttribute(name) : '';
    }
    function setAttr(t, name, value) {
      Array.prototype.slice.call(t.querySelectorAll('[' + name + ']')).forEach(function (k) {
        k.removeAttribute(name);
      });
      if (value == null) t.removeAttribute(name);
      else t.setAttribute(name, value);
    }
    function hex(c) {
      if (/^#[0-9a-f]{6}$/i.test(c)) return c;
      if (/^#[0-9a-f]{3}$/i.test(c)) return '#' + c.slice(1).split('').map(function (x) { return x + x; }).join('');
      var m = /rgb\(\s*(\d+)\D+(\d+)\D+(\d+)/.exec(c || '');
      if (m) return '#' + [m[1], m[2], m[3]].map(function (v) { return Number(v).toString(16).padStart(2, '0'); }).join('');
      return c === 'white' ? '#ffffff' : c === 'black' ? '#000000' : '#ffffff';
    }
    function size(by) {
      if (!sel) return;
      remember();
      sel.setAttribute('data-s', Math.max(0.15, Math.min(12, num(sel.getAttribute('data-s'), 1) * by)).toFixed(3));
      place(sel);
      showBox();
    }
    function layerMove(where) {
      if (!sel) return;
      remember();
      var pieces = Array.prototype.slice.call(layer.querySelectorAll(':scope > g[data-dz]'));
      var i = pieces.indexOf(sel);
      if (where === 'front') layer.appendChild(sel);
      else if (where === 'forward' && pieces[i + 1]) layer.insertBefore(pieces[i + 1], sel);
      else if (where === 'back' && i > 0) layer.insertBefore(sel, pieces[i - 1]);
      else if (where === 'bottom') {
        // Just above any background that fills the page.
        var first = pieces.filter(function (p) { return !p.hasAttribute('data-fixed'); })[0];
        if (first && first !== sel) layer.insertBefore(sel, first);
      }
      showBox();
    }
    function remove() {
      if (!sel) return;
      remember();
      sel.remove();
      select(null);
    }
    function undo() {
      if (!past.length) return;
      ahead.push(snapshot());
      restore(past.pop());
      tools();
    }
    function redo() {
      if (!ahead.length) return;
      past.push(snapshot());
      restore(ahead.pop());
      tools();
    }
    function addText() {
      remember();
      var t = document.createElementNS(NS, 'text');
      t.setAttribute('x', String(frame.w / 2));
      t.setAttribute('y', String(Math.round(frame.h * 0.45)));
      t.setAttribute('text-anchor', 'middle');
      t.setAttribute('font-family', 'Bebas');
      t.setAttribute('font-size', String(Math.round(frame.w * 0.1)));
      t.setAttribute('fill', '#ffffff');
      t.setAttribute('stroke', '#1c1a17');
      t.setAttribute('stroke-width', String(Math.round(frame.w * 0.006)));
      t.setAttribute('paint-order', 'stroke');
      t.setAttribute('stroke-linejoin', 'round');
      t.textContent = 'Your words';
      layer.appendChild(t);
      select(wrap(t));
      var input = bar.querySelector('[data-text]');
      if (input) {
        input.focus();
        input.select();
      }
    }
    function addPicture(file) {
      if (!file) return;
      tools('Adding your picture…');
      o.upload(file).then(
        function (pic) {
          remember();
          var w = frame.w * 0.4;
          var h = pic.w && pic.h ? (w * pic.h) / pic.w : w;
          var im = document.createElementNS(NS, 'image');
          im.setAttribute('data-upload', pic.path);
          im.setAttribute('href', pic.url);
          im.setAttribute('x', ((frame.w - w) / 2).toFixed(1));
          im.setAttribute('y', ((frame.h - h) / 2).toFixed(1));
          im.setAttribute('width', w.toFixed(1));
          im.setAttribute('height', h.toFixed(1));
          im.setAttribute('preserveAspectRatio', 'xMidYMid meet');
          layer.appendChild(im);
          select(wrap(im));
        },
        function (err) {
          tools();
          alert((err && err.message) || 'That picture couldn’t be added.');
        },
      );
    }

    // --- the toolbar ----------------------------------------------------------------------
    function tools(busy) {
      var t = textOf(sel);
      var pic = sel && sel.firstElementChild && sel.firstElementChild.localName === 'image';
      var html =
        '<div class="pe-row"><button type="button" class="btn small" data-add-text>+ Words</button>' +
        '<label class="btn small pe-file">+ Picture<input type="file" accept="image/png,image/jpeg,image/webp" hidden data-add-pic /></label>' +
        '<button type="button" class="btn small" data-undo' + (past.length ? '' : ' disabled') + ' aria-label="Undo">↶</button>' +
        '<button type="button" class="btn small" data-redo' + (ahead.length ? '' : ' disabled') + ' aria-label="Redo">↷</button>' +
        '<span class="pe-gap"></span><button type="button" class="btn small" data-cancel>Cancel</button><button type="button" class="btn primary small" data-done>Done</button></div>';
      if (busy) html += '<div class="pe-row muted small">' + esc(busy) + '</div>';
      else if (sel) {
        html += '<div class="pe-row">';
        if (t) {
          var font = attr(t, 'font-family').split(',')[0].replace(/['"]/g, '').trim();
          var stroke = attr(t, 'stroke');
          html +=
            '<input type="text" class="pe-text" data-text maxlength="120" value="' +
            esc(textValue(t)) +
            '" aria-label="The words" />' +
            '<select data-font aria-label="Font">' +
            FONTS.map(function (f) {
              return '<option value="' + f[0] + '"' + (f[0] === font ? ' selected' : '') + ' style="font-family:' + f[0] + '">' + esc(f[0] + ' · ' + f[1]) + '</option>';
            }).join('') +
            '</select>' +
            '<label class="pe-colour" title="Colour"><input type="color" data-fill value="' + esc(hex(attr(t, 'fill') || '#ffffff')) + '" /></label>' +
            '<label class="pe-check"><input type="checkbox" data-outline' + (stroke && stroke !== 'none' ? ' checked' : '') + ' /> Outline</label>' +
            '<label class="pe-colour" title="Outline colour"><input type="color" data-stroke value="' + esc(hex(stroke && stroke !== 'none' ? stroke : '#1c1a17')) + '" /></label>';
        }
        html +=
          '<button type="button" class="btn small" data-size="0.9" aria-label="Smaller">A−</button>' +
          '<button type="button" class="btn small" data-size="1.1" aria-label="Bigger">A+</button>' +
          '<select data-layer aria-label="Layer"><option value="">Layer…</option><option value="front">Bring to front</option><option value="forward">Bring forward</option><option value="back">Send backward</option><option value="bottom">Send to back</option></select>' +
          '<button type="button" class="btn small pe-del" data-del>Delete</button></div>';
        if (pic) html += '<div class="pe-row muted small">Your picture prints best at least ' + esc(String(Math.round(frame.w / 3))) + ' pixels wide.</div>';
      } else html += '<div class="pe-row muted small">Tap any words or picture to change it.</div>';
      bar.innerHTML = html;
      bar.querySelector('[data-add-text]').onclick = addText;
      bar.querySelector('[data-add-pic]').onchange = function () {
        addPicture(this.files && this.files[0]);
        this.value = '';
      };
      bar.querySelector('[data-undo]').onclick = undo;
      bar.querySelector('[data-redo]').onclick = redo;
      bar.querySelector('[data-cancel]').onclick = function () {
        close();
        o.onCancel();
      };
      bar.querySelector('[data-done]').onclick = function () {
        var out = save();
        close();
        o.onDone(out);
      };
      if (!sel || busy) return;
      var input = bar.querySelector('[data-text]');
      if (input) {
        var typed = false;
        input.oninput = function () {
          if (!typed) remember();
          typed = true;
          setText(t, input.value || ' ');
          centre(sel);
          place(sel);
          showBox();
        };
        bar.querySelector('[data-font]').onchange = function () {
          remember();
          setAttr(t, 'font-family', this.value);
          t.removeAttribute('textLength');
          t.removeAttribute('lengthAdjust');
          centre(sel);
          place(sel);
          showBox();
        };
        bar.querySelector('[data-fill]').oninput = function () {
          setAttr(t, 'fill', this.value);
        };
        bar.querySelector('[data-fill]').onchange = remember;
        var outline = function () {
          var on = bar.querySelector('[data-outline]').checked;
          if (on) {
            var fs = num(attr(t, 'font-size'), 60);
            setAttr(t, 'stroke', bar.querySelector('[data-stroke]').value);
            setAttr(t, 'stroke-width', String(Math.max(2, Math.round(fs * 0.07))));
            setAttr(t, 'paint-order', 'stroke');
            setAttr(t, 'stroke-linejoin', 'round');
          } else {
            setAttr(t, 'stroke', null);
            setAttr(t, 'stroke-width', null);
          }
        };
        bar.querySelector('[data-outline]').onchange = function () {
          remember();
          outline();
        };
        bar.querySelector('[data-stroke]').oninput = function () {
          bar.querySelector('[data-outline]').checked = true;
          outline();
        };
      }
      Array.prototype.forEach.call(bar.querySelectorAll('[data-size]'), function (b) {
        b.onclick = function () {
          size(Number(b.getAttribute('data-size')));
        };
      });
      bar.querySelector('[data-layer]').onchange = function () {
        if (this.value) layerMove(this.value);
        this.value = '';
      };
      bar.querySelector('[data-del]').onclick = remove;
    }

    /** The words layer as saved: the pieces, without the pictures themselves. */
    function save() {
      var copy = layer.cloneNode(true);
      Array.prototype.slice.call(copy.querySelectorAll('image[data-upload]')).forEach(function (im) {
        im.removeAttribute('href');
      });
      Array.prototype.slice.call(copy.querySelectorAll('[data-fixed]')).forEach(function (g) {
        g.removeAttribute('data-fixed');
      });
      return '<svg xmlns="' + NS + '" viewBox="0 0 ' + frame.w + ' ' + frame.h + '">' + copy.innerHTML + '</svg>';
    }
    function close() {
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', showBox);
    }

    tools();
    return load(o.svg).then(function () {
      Array.prototype.slice.call(layer.querySelectorAll('g[data-dz]')).forEach(place);
      return { save: save };
    });
  }

  return { open: open };
})();
