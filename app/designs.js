/* Dayli HQ: posters, flyers, banners and social images, made by Dayli AI.
 *   #/designs            your designs
 *   #/designs/new        size and style (?event=<id> starts from an event)
 *   #/designs/<id>       the poster (SAMPLE across it), checked and fixed
 *                        automatically, changes in words, paying, and the
 *                        downloads once paid
 * Claude Haiku designs each poster as SVG (the design Edge Function); it's
 * drawn, measured and made into print files here in the browser
 * (design-poster.js, design-kit.js). Designs made before posters (recipes,
 * design-canvas.js) can still be downloaded. Plain browser JavaScript. */
window.DayliDesigns = function (ctx) {
  'use strict';
  var esc = ctx.esc;
  var $ = ctx.$;
  var $$ = ctx.$$;
  var sb = ctx.sb;
  var C = window.DayliDesignCanvas;
  var P = window.DayliPoster;
  function L() {
    return window.DayliDesignLayout;
  }
  var FONT_BASE = '../fonts/design/';
  var LOOKS = ['Pub classic', 'Bold', 'Retro', 'Minimal', 'Festive', 'Neon', 'Elegant', 'Hand-drawn'];
  var ERRORS = {
    no_goes_left: 'This design has had its free go. Change it by asking, or start a new design.',
    daily_limit: 'You’ve made a lot of designs today. Try again tomorrow.',
    chat_limit: 'That’s all the changes for this design. Get more with credits below.',
    no_ai: 'Dayli AI isn’t available just now. Please try again in a minute.',
    no_design: 'Make the poster first.',
    not_enough_credits: 'You don’t have enough Dayli credits for that. Buy a pack on the Dayli credits page.',
    needs_credits: 'You’ve had your free design. A new design uses Dayli credits.',
    art_failed: 'The artwork couldn’t be painted just now. Please try again.',
    no_pictures: 'Painted artwork isn’t switched on just now.',
    bad_picture: 'The poster couldn’t be checked. Please try again.',
    ai_failed: 'Dayli AI didn’t answer that time. Please try again.',
    stripe_not_configured: 'Payments aren’t set up yet. Please try again later.',
    bad_size: 'That size doesn’t work. Custom sizes are 50 to 5000 mm each way.',
    not_paid: 'That isn’t paid for yet.',
  };

  function friendly(err) {
    var code = err && err.message;
    return ERRORS[code] || ctx.friendly(err);
  }

  function invoke(body) {
    return sb.functions.invoke('design', { body: body }).then(function (res) {
      if (!res.error) return res.data;
      var c = res.error.context;
      if (c && typeof c.json === 'function') {
        return c.json().then(
          function (b) {
            throw new Error((b && b.error) || res.error.message);
          },
          function () {
            throw res.error;
          },
        );
      }
      throw res.error;
    });
  }

  var settingsP = null;
  function settings() {
    if (!settingsP) {
      settingsP = ctx.rpc('design_settings_get').catch(function (e) {
        settingsP = null;
        throw e;
      });
    }
    return settingsP;
  }

  function money(p) {
    return '£' + (p / 100).toFixed(2);
  }
  function priceFor(size, s) {
    if (!size || !s) return 0;
    return size.tier === 'banner' ? s.price_banner_pence : size.tier === 'online' ? s.price_online_pence : s.price_print_pence;
  }
  function sizeOf(p) {
    return L().sizeFor(p.size_key, p.width_mm, p.height_mm) || L().sizeFor('a4');
  }
  function sizeSelect(id, selected, s, withPack) {
    var groups = {};
    L().SIZES.forEach(function (z) {
      (groups[z.group] = groups[z.group] || []).push(z);
    });
    var html = '<select id="' + id + '">';
    ['Print', 'Banners', 'Online'].forEach(function (g) {
      html += '<optgroup label="' + g + '">';
      (groups[g] || []).forEach(function (z) {
        html +=
          '<option value="' +
          z.key +
          '"' +
          (z.key === selected ? ' selected' : '') +
          '>' +
          esc(z.label + ' · ' + z.dims + (s ? ' · ' + money(priceFor(z, s)) : '')) +
          '</option>';
      });
      html += '</optgroup>';
    });
    html += '<optgroup label="Other"><option value="custom"' + (selected === 'custom' ? ' selected' : '') + '>Custom size (mm)</option>';
    if (withPack) {
      html +=
        '<option value="pack"' +
        (selected === 'pack' ? ' selected' : '') +
        '>Event pack: every size, all matching' +
        (s ? ' · ' + money(s.price_pack_pence) : '') +
        '</option>';
    }
    return html + '</optgroup></select>';
  }

  // --- pictures ----------------------------------------------------------------

  var urlCache = {};
  function pictureUrl(key) {
    if (!key) return Promise.resolve(null);
    if (key.indexOf('hero:') === 0) return Promise.resolve(ctx.coverUrl(key.slice(5)));
    if (urlCache[key]) return urlCache[key];
    urlCache[key] = sb.storage
      .from('design-uploads')
      .createSignedUrl(key, 3600)
      .then(function (r) {
        if (r.error || !r.data) {
          delete urlCache[key];
          return null;
        }
        return r.data.signedUrl;
      });
    return urlCache[key];
  }
  var imgCache = {};
  function loadImage(url) {
    if (!url) return Promise.resolve(null);
    if (imgCache[url]) return imgCache[url];
    imgCache[url] = new Promise(function (resolve) {
      var img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = function () {
        resolve(img);
      };
      img.onerror = function () {
        resolve(null);
      };
      img.src = url;
    });
    return imgCache[url];
  }
  function picturesFor(recipe) {
    var art = recipe.art && recipe.art.source !== 'none' ? recipe.art.key : '';
    return Promise.all([pictureUrl(art).then(loadImage), pictureUrl(recipe.logo).then(loadImage)]).then(function (x) {
      return { art: x[0], logo: x[1] };
    });
  }
  function ratio(img) {
    return img ? img.naturalWidth / img.naturalHeight : null;
  }

  /** Draws a recipe on a canvas (SAMPLE across it unless `clean`). */
  function drawDesign(canvas, recipe, size, width, project, opts) {
    opts = opts || {};
    return C.loadFonts(FONT_BASE)
      .then(function () {
        return opts.images ? opts.images : picturesFor(recipe);
      })
      .then(function (imgs) {
        var d = L().layout(recipe, size, C.measure, { art: ratio(imgs.art), logo: ratio(imgs.logo) });
        C.draw(canvas, d, {
          width: width,
          images: imgs,
          qrText: recipe.qr ? project.qr_url || 'https://daylicalendar.co.uk' : null,
          watermark: !opts.clean,
          guides: !opts.clean,
          dpr: opts.dpr,
          exact: opts.exact,
        });
      });
  }

  function previewWidth(size, box) {
    var aspect = size.w / size.h;
    var maxH = box === 'big' ? 520 : box === 'thumb' ? 150 : 340;
    var maxW = box === 'big' ? 640 : box === 'thumb' ? 170 : 250;
    return Math.round(Math.min(maxW, maxH * aspect));
  }

  // --- the list -----------------------------------------------------------------

  function screenList() {
    ctx.loading();
    Promise.all([
      sb.from('design_projects').select('id, title, size_key, width_mm, height_mm, variants, chosen, poster, qr_url, updated_at').order('updated_at', { ascending: false }).limit(60),
      sb.from('design_purchases').select('project_id, status').eq('status', 'paid'),
    ]).then(
      function (r) {
        if (r[0].error) throw r[0].error;
        var paid = {};
        (r[1].data || []).forEach(function (p) {
          if (p.project_id) paid[p.project_id] = true;
        });
        var rows = r[0].data || [];
        var html =
          '<div class="page-head"><div><div class="label">Posters &amp; banners</div><h1>Your designs</h1><p class="muted">Posters, flyers, banners and social images, designed by Dayli AI from your event. Free to try: downloads use Dayli credits.</p></div>' +
          '<a class="btn primary" href="#/designs/new">+ New design</a></div>';
        if (!rows.length) {
          html +=
            '<div class="card empty"><h2>No designs yet</h2><p class="muted">Pick an event and a size, show Dayli AI a poster you like, and it designs a new one in that style. Change anything by asking.</p><a class="btn primary" href="#/designs/new">Design a poster or banner</a></div>';
          return ctx.render(html);
        }
        html += '<div class="dz-list">';
        rows.forEach(function (p) {
          var size = p.poster ? posterSize(p.poster) : sizeOf(p);
          html +=
            '<a class="card dz-item" href="#/designs/' +
            esc(p.id) +
            '"><div class="dz-thumb"><canvas data-id="' +
            esc(p.id) +
            '"></canvas></div><div><b>' +
            esc(p.title || 'Design') +
            '</b><div class="muted small">' +
            esc(size.label + ' · ' + size.dims) +
            '</div>' +
            (paid[p.id] ? '<span class="tag ok">Paid</span>' : '') +
            '</div></a>';
        });
        ctx.render(html + '</div>');
        rows.forEach(function (p) {
          var canvas = $('canvas[data-id="' + p.id + '"]');
          if (!canvas) return;
          if (p.poster) return drawPoster(canvas, p.poster, 'thumb', p.qr_url).catch(function () {});
          var v = (p.variants || [])[p.chosen || 0];
          if (v) drawDesign(canvas, L().normalise(v), sizeOf(p), previewWidth(sizeOf(p), 'thumb'), p);
        });
      },
      function (err) {
        ctx.render(ctx.notice('error', esc(friendly(err))));
      },
    );
  }

  // --- size and style -------------------------------------------------------------

  function uuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      var r = (Math.random() * 16) | 0;
      return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
    });
  }

  /** The main colours of a picture (up to 4), for "Colours we found". */
  function paletteOf(img) {
    var c = document.createElement('canvas');
    c.width = 48;
    c.height = 48;
    var g = c.getContext('2d');
    g.drawImage(img, 0, 0, 48, 48);
    var data = g.getImageData(0, 0, 48, 48).data;
    var buckets = {};
    for (var i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 128) continue;
      var key = (data[i] >> 5) + ',' + (data[i + 1] >> 5) + ',' + (data[i + 2] >> 5);
      var b = (buckets[key] = buckets[key] || { n: 0, r: 0, g: 0, b: 0 });
      b.n++;
      b.r += data[i];
      b.g += data[i + 1];
      b.b += data[i + 2];
    }
    var list = Object.keys(buckets)
      .map(function (k) {
        var b = buckets[k];
        return { n: b.n, rgb: [b.r / b.n, b.g / b.n, b.b / b.n] };
      })
      .sort(function (a, b) {
        return b.n - a.n;
      });
    var out = [];
    list.forEach(function (x) {
      if (out.length >= 4) return;
      var far = out.every(function (o) {
        return Math.hypot(o[0] - x.rgb[0], o[1] - x.rgb[1], o[2] - x.rgb[2]) > 70;
      });
      if (far) out.push(x.rgb);
    });
    return out.map(function (rgb) {
      return (
        '#' +
        rgb
          .map(function (v) {
            return Math.round(v).toString(16).padStart(2, '0');
          })
          .join('')
      );
    });
  }

  function screenNew(query) {
    ctx.loading();
    Promise.all([
      settings(),
      ctx.rpc('my_public_events'),
      ctx.credits.refresh().catch(function () {
        return null;
      }),
      sb.from('design_projects').select('id', { count: 'exact', head: true }).eq('free', true),
    ]).then(
      function (r) {
        cs = r[2];
        var freeUsed = (r[3] && r[3].count) || 0;
        r[0] = Object.assign({}, r[0], { free_left: Math.max(0, (r[0].free_goes || 1) - freeUsed) });
        drawNew(r[0], (r[1] || []).filter(function (e) {
          return e.status !== 'cancelled';
        }), query);
      },
      function (err) {
        ctx.render(ctx.notice('error', esc(friendly(err))));
      },
    );
  }

  function drawNew(s, events, query) {
    var form = {
      id: uuid(),
      event_id: query.event && events.some(function (e) { return e.id === query.event; }) ? query.event : (events[0] ? events[0].id : ''),
      size: query.size || 'a4',
      look: '',
      palette: [],
      refs: [],
      thumbs: [],
    };
    function eventOf(id) {
      for (var i = 0; i < events.length; i++) if (events[i].id === id) return events[i];
      return null;
    }
    var html =
      '<div class="page-head"><div><div class="label">Posters &amp; banners</div><h1>Design a poster or banner</h1><p class="muted">Dayli AI designs it from your event. Print it anywhere.</p></div></div>' +
      '<div class="dz-steps"><span class="on"><b>1</b>Size and style</span><span><b>2</b>Your poster</span><span><b>3</b>Download</span></div>' +
      '<div class="dz-cols"><div>' +
      '<div class="card"><h3>Event</h3>' +
      (events.length
        ? '<label class="field"><span>Which event is it for?</span><select id="dz-event">' +
          events
            .map(function (e) {
              return '<option value="' + esc(e.id) + '"' + (e.id === form.event_id ? ' selected' : '') + '>' + esc(e.title) + '</option>';
            })
            .join('') +
          '<option value=""' + (form.event_id ? '' : ' selected') + '>Something else (type the details)</option></select></label>'
        : '<p class="muted small">You can design for any event: type the details below.</p>') +
      '<details class="dz-words"' + (events.length ? '' : ' open') + '><summary>Words on the design</summary><p class="muted small">Leave these empty to use the event’s own.</p>' +
      '<label class="field"><span>Name</span><input type="text" id="dz-headline" maxlength="60" /></label>' +
      '<label class="field"><span>When</span><input type="text" id="dz-when" maxlength="120" /></label>' +
      '<label class="field"><span>Where</span><input type="text" id="dz-where" maxlength="120" /></label>' +
      '<label class="field"><span>Price</span><input type="text" id="dz-price" maxlength="60" /></label>' +
      '<label class="field"><span>Extra line (optional)</span><input type="text" id="dz-extra" maxlength="120" placeholder="Win a £50 bar tab" /></label>' +
      '</details></div>' +
      '<div class="card"><h3>Size</h3>' +
      sizeSelect('dz-size', form.size, null, true) +
      '<div class="two" id="dz-custom" hidden><label class="field"><span>Width (mm)</span><input type="number" id="dz-w" min="50" max="5000" value="600" /></label><label class="field"><span>Height (mm)</span><input type="number" id="dz-h" min="50" max="5000" value="400" /></label></div>' +
      '<p class="muted small" id="dz-size-note"></p></div>' +
      '</div><div>' +
      '<div class="card"><h3>A poster you like</h3><p class="muted small">Add a screenshot or photo of a poster in the style you want, such as one of your past posters (up to 3). Dayli AI designs a new one in that style. Only use your own designs.</p>' +
      '<div class="dz-refs" id="dz-refs"></div><input type="file" id="dz-file" accept="image/*" multiple hidden />' +
      '<div class="field-label" style="margin-top:12px">Colours</div><div class="dz-swatches" id="dz-palette"></div></div>' +
      '<div class="card"><h3>Or pick a look</h3><div class="dz-chips" id="dz-looks">' +
      LOOKS.map(function (l) {
        return '<button type="button" class="pill" data-look="' + esc(l) + '">' + esc(l) + '</button>';
      }).join('') +
      '</div><label class="field" style="margin-top:12px"><span>Anything else? (optional)</span><textarea id="dz-notes" rows="2" maxlength="500" placeholder="Dark green and gold, cosy pub feel"></textarea></label></div>' +
      '<div class="card dz-toggles">' +
      '<label class="check"><input type="checkbox" id="dz-qr" checked /> <span><b>QR code</b> <span class="muted">to your event page, where people can book</span></span></label>' +
      '<label class="field" id="dz-qr-url-box" hidden><span>QR code goes to</span><input type="url" id="dz-qr-url" placeholder="https://" /></label>' +
      '</div>' +
      '<div class="notice error" id="dz-error" hidden></div>' +
      '<div class="row"><button type="button" class="btn primary" id="dz-go">Make my poster' +
      (s.free_left ? '' : ' · ' + esc(cr(prices().design))) +
      '</button><span class="muted small">' +
      (s.free_left
        ? 'Your first design is free, with ' + esc(s.chat_limit) + ' changes. Downloads use Dayli credits.'
        : 'You’ve had your free design. A new design uses ' + esc(cr(prices().design)) + ', with ' + esc(s.chat_limit) + ' changes. You have ' + esc(cr(balanceNow())) + '.') +
      '</span></div>' +
      '</div></div>';
    ctx.render(html);

    function fillPlaceholders() {
      var e = eventOf(($('#dz-event') || {}).value || '');
      $('#dz-headline').placeholder = e ? e.title : 'Quiz Night';
      $('#dz-when').placeholder = e ? new Date(e.starts_at).toLocaleString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit', timeZone: e.timezone || 'Europe/London' }) : 'Thursday 11 December · 8pm';
      $('#dz-where').placeholder = e ? e.venue_name || '' : 'The Crown, Truro';
      $('#dz-price').placeholder = e ? (e.is_free ? 'Free entry' : '') : '£2 entry';
      $('#dz-qr-url-box').hidden = Boolean(e);
    }
    function sizeNote() {
      var v = $('#dz-size').value;
      $('#dz-custom').hidden = v !== 'custom';
      var z = v === 'pack' ? null : L().sizeFor(v, Number($('#dz-w').value), Number($('#dz-h').value));
      $('#dz-size-note').textContent =
        v === 'pack'
          ? 'One design in every size: A4 and A5 posters, a pull-up banner, a PVC banner, an Instagram post and story, and a Facebook cover.'
          : z && z.tier === 'banner'
            ? 'Banners keep the words clear of the stand, hems and eyelets, and get a QR code big enough to scan from a few metres.'
            : z && z.tier === 'online'
              ? 'A picture for social media (PNG).'
              : 'A print-ready PDF with 3mm bleed for the print shop.';
    }
    function drawRefs() {
      $('#dz-refs').innerHTML =
        form.thumbs
          .map(function (t) {
            return '<div class="dz-ref" style="background-image:url(&quot;' + esc(t) + '&quot;)"></div>';
          })
          .join('') + (form.refs.length < 3 ? '<button type="button" class="dz-ref add" id="dz-add" aria-label="Add a picture">+</button>' : '');
      var add = $('#dz-add');
      if (add)
        add.onclick = function () {
          $('#dz-file').click();
        };
    }
    function drawPalette() {
      $('#dz-palette').innerHTML =
        form.palette
          .map(function (c, i) {
            return '<button type="button" class="dz-swatch" data-i="' + i + '" style="background:' + esc(c) + '" title="Remove ' + esc(c) + '" aria-label="Remove colour ' + esc(c) + '"></button>';
          })
          .join('') +
        (form.palette.length < 4 ? '<label class="dz-swatch add" title="Add a colour">+<input type="color" id="dz-colour" value="#2f6b4f" /></label>' : '') +
        (form.palette.length ? '' : '<span class="muted small">Found in your pictures, or add your own.</span>');
      $$('#dz-palette .dz-swatch[data-i]').forEach(function (b) {
        b.onclick = function () {
          form.palette.splice(Number(b.dataset.i), 1);
          drawPalette();
        };
      });
      var col = $('#dz-colour');
      if (col)
        col.onchange = function () {
          if (form.palette.indexOf(col.value) < 0) form.palette.push(col.value);
          drawPalette();
        };
    }
    fillPlaceholders();
    sizeNote();
    drawRefs();
    drawPalette();
    if ($('#dz-event')) $('#dz-event').onchange = fillPlaceholders;
    $('#dz-size').onchange = sizeNote;
    $('#dz-w').oninput = $('#dz-h').oninput = sizeNote;
    $$('#dz-looks .pill').forEach(function (b) {
      b.onclick = function () {
        form.look = form.look === b.dataset.look ? '' : b.dataset.look;
        $$('#dz-looks .pill').forEach(function (x) {
          x.classList.toggle('on', x.dataset.look === form.look);
        });
      };
    });
    $('#dz-file').onchange = function () {
      var files = Array.prototype.slice.call(this.files || [], 0, 3 - form.refs.length);
      this.value = '';
      var me = ctx.uid();
      files.forEach(function (file, i) {
        ctx.shrinkPicture(file, { edge: 1200 }, 0.85).then(function (blob) {
          blob = blob || file;
          var path = me + '/' + form.id + '/ref-' + Date.now() + '-' + i + '.jpg';
          var url = URL.createObjectURL(blob);
          form.thumbs.push(url);
          drawRefs();
          loadImage(url).then(function (img) {
            if (!img) return;
            paletteOf(img).forEach(function (c) {
              if (form.palette.length < 4 && form.palette.indexOf(c) < 0) form.palette.push(c);
            });
            drawPalette();
          });
          sb.storage
            .from('design-uploads')
            .upload(path, blob, { contentType: 'image/jpeg' })
            .then(function (r) {
              if (r.error) return ctx.toast('Couldn’t add that picture: ' + r.error.message);
              form.refs.push(path);
              drawRefs();
            });
        });
      });
    };
    $('#dz-go').onclick = function () {
      var btn = this;
      var v = $('#dz-size').value;
      var pack = v === 'pack';
      var body = {
        action: 'poster',
        new_id: form.id,
        event_id: ($('#dz-event') || {}).value || null,
        size_key: pack ? 'a4' : v,
        width_mm: Number($('#dz-w').value),
        height_mm: Number($('#dz-h').value),
        look: form.look,
        notes: $('#dz-notes').value,
        palette: form.palette,
        references: form.refs,
        details: {
          headline: $('#dz-headline').value,
          when: $('#dz-when').value,
          where: $('#dz-where').value,
          price: $('#dz-price').value,
          extra: $('#dz-extra').value,
        },
        qr: $('#dz-qr').checked,
        qr_url: $('#dz-qr-url').value || null,
        use_photo: false,
        use_ai_art: false,
      };
      Object.keys(body.details).forEach(function (k) {
        if (!body.details[k].trim()) delete body.details[k];
      });
      if (!body.event_id && !body.details.headline) {
        $('#dz-error').hidden = false;
        $('#dz-error').textContent = 'Add the name of the event (under “Words on the design”).';
        return;
      }
      if (!s.free_left) body.use_credits = true;
      (s.free_left ? Promise.resolve(true) : confirmSpend('A new design', prices().design)).then(function (go) {
      if (!go) return;
      ctx.setBusy(btn, true, 'Designing…');
      makePoster(body).then(
        function (project) {
          designing(false);
          ctx.go('#/designs/' + project.id + (pack ? '?pack=1' : ''));
        },
        function (err) {
          designing(false);
          ctx.setBusy(btn, false);
          $('#dz-error').hidden = false;
          $('#dz-error').textContent = friendly(err);
        },
      );
      });
    };
  }

  /** A new go: the artwork (about a minute), then the words on it. */
  function makePoster(body) {
    designing(true);
    return invoke(body).then(function (res) {
      var p = res.project;
      if (!p.poster || p.poster.svg || !p.poster.art) return p;
      designing(true, 'Setting the words', 'Dayli AI is setting your words on the artwork. About 15 seconds.');
      return invoke({ action: 'poster_words', project_id: p.id }).then(
        function (r) {
          return r.project;
        },
        function () {
          // The poster page tries again.
          return p;
        },
      );
    });
  }

  function designing(on, title, text) {
    var el = document.getElementById('dz-busy');
    if (!on) {
      if (el) el.remove();
      return;
    }
    if (el) return;
    el = document.createElement('div');
    el.id = 'dz-busy';
    el.className = 'dz-busy';
    el.innerHTML =
      '<div class="card"><img class="spin-mark" src="../img/logo.svg" alt="" /><h3>' +
      esc(title || 'Dayli AI is painting your poster') +
      '</h3><p class="muted">' +
      esc(text || 'Painting the artwork in the style of the poster you added, with no words yet. This takes about a minute.') +
      '</p></div>';
    document.body.appendChild(el);
  }

  // --- posters --------------------------------------------------------------------

  function posterSize(entry) {
    return L().sizeFor(entry.size_key, entry.width_mm, entry.height_mm) || L().sizeFor('a4');
  }
  function isPoster(x) {
    return Boolean(x && x.recipe && x.recipe.kind === 'poster');
  }

  /** Width (CSS pixels) for a poster's frame in a box. */
  function frameWidth(frame, box) {
    var aspect = frame.w / frame.h;
    var maxH = box === 'big' ? 620 : box === 'thumb' ? 150 : 560;
    var maxW = box === 'big' ? 720 : box === 'thumb' ? 170 : 460;
    return Math.round(Math.min(maxW, maxH * aspect));
  }

  /** Draws a poster with SAMPLE across it (and its QR code). */
  /** The poster's painted artwork, loaded (null for posters drawn whole). */
  function artOf(entry) {
    if (!entry.art) return Promise.resolve(null);
    return pictureUrl(entry.art)
      .then(loadImage)
      .then(function (img) {
        if (!img) throw new Error('The artwork didn’t load. Refresh the page.');
        return img;
      });
  }

  /** The words layer, made safe (an empty one while the words are being set). */
  function wordsOf(entry) {
    if (!entry.svg && entry.art) return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + entry.frame.w + ' ' + entry.frame.h + '"></svg>';
    return P.clean(entry.svg);
  }

  function drawPoster(canvas, entry, box, qrUrl) {
    var svg = wordsOf(entry);
    if (!svg) return Promise.reject(new Error('This poster didn’t come out right. Try again.'));
    var w = frameWidth(entry.frame, box);
    var h = Math.round((w * entry.frame.h) / entry.frame.w);
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    return artOf(entry).then(function (art) {
      return P.canvas(svg, entry.frame, Math.round(w * dpr), Math.round(h * dpr), {
        canvas: canvas,
        sample: true,
        art: art,
        qrText: entry.qr && entry.svg ? qrUrl || 'https://daylicalendar.co.uk' : null,
      });
    }).then(function (c) {
      c.style.width = w + 'px';
      c.style.height = h + 'px';
      return c;
    });
  }

  /**
   * Checks a poster until Dayli is happy with it: HQ measures every word,
   * then Haiku looks over a picture of it and fixes what's wrong (the server
   * stops after two rounds). target: { project_id } or { purchase_id, size_key }.
   */
  function checkPoster(target, entry, hooks) {
    var tries = 0;
    function round(e) {
      if (e.rounds >= 2 || tries++ >= 3) return Promise.resolve(e);
      var svg = P.clean(e.svg);
      if (!svg) return Promise.resolve(e);
      hooks.status('Checking every word…');
      return P.measure(svg, e.frame)
        .then(function (problems) {
          hooks.status('Dayli AI is looking it over…');
          var w = 700;
          return artOf(e)
            .then(function (art) {
              return P.canvas(svg, e.frame, w, Math.round((w * e.frame.h) / e.frame.w), { art: art, qrText: e.qr ? hooks.qrText || 'https://daylicalendar.co.uk' : null });
            })
            .then(function (c) {
            return invoke(
              Object.assign({ action: 'poster_check', png: c.toDataURL('image/jpeg', 0.85), code_problems: problems }, target),
            );
          });
        })
        .then(function (res) {
          var next = res.poster;
          if (res.fixed && res.fixed.length) hooks.fixed(next, res.fixed);
          if (res.done) return next;
          return round(next);
        });
    }
    return round(entry);
  }

  // --- a design -------------------------------------------------------------------

  var view = null; // { project, messages, purchases, settings, query, busy }
  var cs = null; // Dayli credits: balance, prices (credit_summary)

  function screenProject(id, query) {
    ctx.loading();
    Promise.all([
      sb.from('design_projects').select('*').eq('id', id).maybeSingle(),
      sb.from('design_messages').select('role, body, created_at').eq('project_id', id).order('id', { ascending: true }),
      sb.from('design_purchases').select('*').eq('project_id', id).order('created_at', { ascending: false }),
      settings(),
      ctx.credits.refresh().catch(function () {
        return null;
      }),
    ]).then(
      function (r) {
        if (r[0].error) throw r[0].error;
        if (!r[0].data) return ctx.render(ctx.notice('error', 'We couldn’t find that design.') + '<a class="btn" href="#/designs">Your designs</a>');
        cs = r[4];
        view = {
          project: r[0].data,
          messages: r[1].data || [],
          purchases: r[2].data || [],
          settings: r[3],
          query: query || {},
          busy: false,
        };
        drawProject();
        if (view.query.paid) waitForPayment(view.query.paid);
      },
      function (err) {
        ctx.render(ctx.notice('error', esc(friendly(err))));
      },
    );
  }

  function goesLeft() {
    // The free design is one per account; a design that has its poster has had it.
    return view.project.goes_used === 0 ? 1 : 0;
  }
  function chatLeft() {
    return Math.max(0, view.settings.chat_limit + (view.project.changes_bought || 0) - view.project.messages_used);
  }
  function cr(v) {
    return ctx.credits.credits(v);
  }
  function prices() {
    return (cs && cs.prices) || {};
  }
  function balanceNow() {
    return cs ? Number(cs.balance) || 0 : 0;
  }
  /** What a size costs to download on its own (credit_settings). */
  function sizePrice(size) {
    var p = prices();
    if (size.tier === 'banner') return size.key === 'custom' ? p.bespoke : p.banner;
    return size.tier === 'online' ? p.online : p.print;
  }

  /**
   * Asks before spending credits: what it's for, what it costs and what's
   * left. Not enough: says so, with a link to buy credits. Resolves true to go.
   */
  function confirmSpend(what, cost) {
    return new Promise(function (resolve) {
      var have = balanceNow();
      var enough = have >= cost;
      var el = document.createElement('div');
      el.className = 'dz-busy';
      el.innerHTML =
        '<div class="card" role="dialog" aria-modal="true" style="text-align:left"><h3>' +
        esc(what) +
        '</h3><p>' +
        (enough
          ? 'This uses <b>' + esc(cr(cost)) + '</b>. You have ' + esc(cr(have)) + ', so you’ll have ' + esc(cr(have - cost)) + ' left.'
          : 'This needs <b>' + esc(cr(cost)) + '</b> and you have ' + esc(cr(have)) + '. Buy a pack of credits, then come back to this design.') +
        '</p><div class="row" style="justify-content:flex-end;margin-top:14px"><button type="button" class="btn" data-no>Cancel</button>' +
        (enough
          ? '<button type="button" class="btn primary" data-yes>Use ' + esc(cr(cost)) + '</button>'
          : '<a class="btn primary" href="#/credits">Buy credits</a>') +
        '</div></div>';
      document.body.appendChild(el);
      function done(v) {
        el.remove();
        resolve(v);
      }
      el.querySelector('[data-no]').onclick = function () {
        done(false);
      };
      var yes = el.querySelector('[data-yes]');
      if (yes)
        yes.onclick = function () {
          done(true);
        };
      var link = el.querySelector('a[href="#/credits"]');
      if (link)
        link.onclick = function () {
          el.remove();
          resolve(false);
        };
    });
  }

  function afterSpend(res) {
    if (res && res.balance != null && cs) cs.balance = res.balance;
    ctx.credits.refresh().then(
      function (x) {
        cs = x;
      },
      function () {},
    );
  }
  function paidOnes() {
    return view.purchases.filter(function (x) {
      return x.status === 'paid';
    });
  }

  function drawProject() {
    var p = view.project;
    var paid = paidOnes();
    var head =
      '<div class="page-head"><div><div class="label"><a href="#/designs">Posters &amp; banners</a></div><h1>' +
      esc(p.title || 'Your design') +
      '</h1><p class="muted">' +
      (paid.length ? 'Paid: your files are below.' : 'Change anything by asking, then download it.') +
      '</p></div></div>';
    if (!p.poster) {
      // Made with the older designer (three versions): its files only.
      ctx.render(
        head +
          ctx.notice('info', 'This design was made with Dayli’s older designer. <a href="#/designs/new' + (p.event_id ? '?event=' + esc(p.event_id) : '') + '">Start a new design</a> for a poster in the style you like.') +
          (paid.length ? '<div id="dz-downloads"></div>' : ''),
      );
      if (paid.length) drawDownloads(paid);
      return;
    }
    var s = view.settings;
    var size = posterSize(p.poster);
    var html =
      head +
      '<div class="dz-steps"><span class="done"><b>1</b>Size and style</span><span class="' +
      (paid.length ? 'done' : 'on') +
      '"><b>2</b>Your poster</span><span class="' +
      (paid.length ? 'on' : '') +
      '"><b>3</b>Download</span></div>' +
      (paid.length ? '<div id="dz-downloads"></div>' : '') +
      '<div class="dz-cols wide"><div>' +
      '<div class="dz-stage"><button type="button" class="dz-poster" id="dz-open" aria-label="See it bigger"><canvas id="dz-poster"></canvas></button></div>' +
      '<p class="dz-status muted small" id="dz-status" role="status"></p>' +
      '<div class="row dz-sizebar"><label class="field" style="margin:0;flex:1;min-width:220px"><span>Size</span>' +
      sizeSelect('dz-size', size.key, null, false) +
      '</label>' +
      (size.key === 'custom' ? '<span class="muted small">' + esc(size.dims) + '</span>' : '') +
      '</div>' +
      '<div class="row" style="margin-top:10px"><button type="button" class="btn" id="dz-more">' +
      (goesLeft() ? 'Try a new design' : 'New design · ' + esc(cr(prices().design))) +
      '</button><span class="muted small">' +
      (goesLeft()
        ? goesLeft() + (goesLeft() === 1 ? ' free go' : ' free goes') + ' left'
        : 'A brand-new poster in the same style. Or keep this one and change it by asking.') +
      '</span></div>' +
      '</div><div>' +
      '<div class="card dz-chat"><h3>Ask for changes</h3><div class="dz-msgs" id="dz-msgs"></div>' +
      '<form class="dz-say" id="dz-say"><input type="text" id="dz-msg" maxlength="600" placeholder="Make the title bigger, use more gold…" autocomplete="off" /><button class="btn primary small" type="submit">Send</button></form>' +
      '<p class="muted small" id="dz-chat-left"></p></div>' +
      '<div class="card dz-pay"><div class="between row"><span>' +
      esc(size.label) +
      (size.tier === 'online' ? ', PNG' : ', print-ready PDF') +
      '</span><b>' +
      esc(cr(sizePrice(size))) +
      '</b></div><p class="muted small">' +
      (size.tier === 'online'
        ? 'Full size, no SAMPLE mark.'
        : size.tier === 'banner'
          ? 'Full size for the printer, no SAMPLE mark, with bleed.'
          : 'No SAMPLE mark, with 3mm bleed for the print shop.') +
      '</p><button type="button" class="btn primary block" id="dz-buy">Download · ' +
      esc(cr(sizePrice(size))) +
      '</button>' +
      '<div class="dz-pack' +
      (view.query.pack ? ' hl' : '') +
      '"><b>Event pack · ' +
      esc(cr(prices().pack)) +
      '</b> · this poster in every size: A4, A5, pull-up banner, PVC banner, Instagram post and story, Facebook cover. <button type="button" class="linkish" id="dz-buy-pack">Get the pack</button></div>' +
      '<p class="muted small" style="margin:10px 0 0">You have <b>' +
      esc(cr(balanceNow())) +
      '</b>. <a href="#/credits">Buy credits</a></p>' +
      '<div class="notice error" id="dz-pay-error" hidden></div></div>' +
      '</div></div>';
    ctx.render(html);
    drawMessages();
    showPoster();
    if (paid.length) drawDownloads(paid);
    bindProject();
    if (p.poster.art && !p.poster.svg) setWords();
    else if (p.poster.rounds < 2) runCheck();
  }

  function status(text) {
    var el = $('#dz-status');
    if (el) el.textContent = text || '';
  }

  function showPoster() {
    var canvas = $('#dz-poster');
    if (!canvas) return;
    drawPoster(canvas, view.project.poster, 'card', view.project.qr_url).catch(function (err) {
      status(friendly(err));
    });
  }

  function lockPoster(on) {
    view.busy = on;
    ['#dz-more', '#dz-size', '#dz-buy', '#dz-buy-pack'].forEach(function (sel) {
      var el = $(sel);
      if (el) el.disabled = on;
    });
    var input = $('#dz-msg');
    if (input) input.disabled = on || !chatLeft();
    var left = $('#dz-chat-left');
    if (left) {
      var p = prices();
      left.innerHTML = chatLeft()
        ? esc(chatLeft() + (chatLeft() === 1 ? ' change' : ' changes') + ' left for this design')
        : 'That’s all the changes for this design. <button type="button" class="linkish" id="dz-more-changes">' +
          esc((p.changes_per_topup || 10) + ' more changes · ' + cr(p.changes)) +
          '</button>';
      var more = $('#dz-more-changes');
      if (more) {
        more.disabled = on;
        more.onclick = buyChanges;
      }
    }
  }

  /** Sets the words on new artwork (if that step didn't finish before). */
  function setWords() {
    var id = view.project.id;
    lockPoster(true);
    status('Setting the words on the artwork…');
    invoke({ action: 'poster_words', project_id: id }).then(
      function (res) {
        if (!view || view.project.id !== id) return;
        view.project = res.project;
        showPoster();
        runCheck();
      },
      function (err) {
        if (!view || view.project.id !== id) return;
        lockPoster(false);
        status('Couldn’t set the words: ' + friendly(err) + ' Refresh to try again.');
      },
    );
  }

  /** The automatic check after every go, change and new size. */
  function runCheck() {
    var id = view.project.id;
    lockPoster(true);
    var fixes = 0;
    checkPoster({ project_id: id }, view.project.poster, {
      status: status,
      qrText: view.project.qr_url,
      fixed: function (next, problems) {
        if (!view || view.project.id !== id) return;
        fixes += problems.length;
        view.project.poster = next;
        showPoster();
      },
    }).then(
      function (done) {
        if (!view || view.project.id !== id) return;
        view.project.poster = done;
        lockPoster(false);
        status(fixes ? 'Checked: Dayli AI tidied up ' + fixes + (fixes === 1 ? ' thing.' : ' things.') : 'Checked: every word is clear.');
      },
      function (err) {
        if (!view || view.project.id !== id) return;
        lockPoster(false);
        status('Couldn’t finish checking it: ' + friendly(err));
      },
    );
  }

  function drawMessages() {
    var box = $('#dz-msgs');
    if (!box) return;
    if (!view.messages.length) {
      box.innerHTML =
        '<p class="muted small">Tell Dayli AI what to change, in your own words: “make it Christmassy”, “bigger title”, “add balloons”, “use dark green and gold”.</p>';
      return;
    }
    box.innerHTML = view.messages
      .map(function (m) {
        return '<div class="dz-msg ' + (m.role === 'user' ? 'me' : 'ai') + '">' + esc(m.body) + '</div>';
      })
      .join('');
    box.scrollTop = box.scrollHeight;
  }

  function bindProject() {
    lockPoster(view.busy);
    $('#dz-open').onclick = openBig;
    $('#dz-size').onchange = function () {
      var v = this.value;
      var p = view.project;
      var was = posterSize(p.poster);
      var body = { action: 'poster_resize', project_id: p.id, size_key: v, qr: p.poster.qr || (was.tier === 'online' && Boolean(p.qr_url)) };
      if (v === 'custom') {
        body.width_mm = Number(prompt('Width in millimetres (50 to 5000)', '600'));
        body.height_mm = Number(prompt('Height in millimetres (50 to 5000)', '400'));
      }
      designing(true, 'Dayli AI is reshaping your poster', 'The same artwork recomposed for the new size, and the words set again. About a minute.');
      invoke(body).then(
        function (res) {
          designing(false);
          view.project = res.project;
          drawProject();
        },
        function (err) {
          designing(false);
          ctx.toast(friendly(err));
          drawProject();
        },
      );
    };
    if ($('#dz-more')) $('#dz-more').onclick = function () {
      var p = view.project;
      var size = posterSize(p.poster);
      var paidGo = !goesLeft();
      (paidGo ? confirmSpend('A new design for ' + (p.title || 'this event'), prices().design) : Promise.resolve(true)).then(function (go) {
      if (!go) return;
      makePoster({
        use_credits: paidGo,
        action: 'poster',
        project_id: p.id,
        size_key: size.key,
        width_mm: p.poster.width_mm,
        height_mm: p.poster.height_mm,
        title: p.title,
        look: p.look,
        notes: p.notes,
        palette: p.palette,
        details: p.details,
        qr: p.poster.qr || (size.tier === 'online' && Boolean(p.qr_url)),
        qr_url: p.qr_url,
        use_photo: false,
        use_ai_art: false,
      }).then(
        function (project) {
          designing(false);
          view.project = project;
          if (paidGo) afterSpend(null);
          if (paidGo && cs) cs.balance = Math.max(0, balanceNow() - (prices().design || 0));
          drawProject();
        },
        function (err) {
          designing(false);
          ctx.toast(friendly(err));
        },
      );
      });
    };
    $('#dz-say').onsubmit = function (e) {
      e.preventDefault();
      var input = $('#dz-msg');
      var text = input.value.trim();
      if (!text || view.busy) return;
      input.value = '';
      say(text);
    };
    $('#dz-buy').onclick = function () {
      pay('single', this);
    };
    $('#dz-buy-pack').onclick = function () {
      pay('pack', this);
    };
  }

  function say(text) {
    var id = view.project.id;
    view.messages.push({ role: 'user', body: text });
    view.messages.push({ role: 'assistant', body: 'Changing it… (if the artwork needs repainting, this takes about a minute)' });
    drawMessages();
    var sending = view.messages[view.messages.length - 1];
    lockPoster(true);
    status('Dayli AI is making your change…');
    invoke({ action: 'poster_chat', project_id: id, message: text }).then(
      function (res) {
        if (!view || view.project.id !== id) return;
        sending.body = res.reply || 'Done.';
        view.project = res.project;
        drawMessages();
        showPoster();
        runCheck();
      },
      function (err) {
        if (!view || view.project.id !== id) return;
        sending.body = friendly(err);
        drawMessages();
        lockPoster(false);
        status('');
      },
    );
  }

  function openBig() {
    var entry = view.project.poster;
    var size = posterSize(entry);
    var el = document.createElement('div');
    el.className = 'dz-busy dz-big';
    el.innerHTML = '<div class="card"><canvas></canvas><div class="row between" style="margin-top:10px"><span class="muted small">' + esc(size.label + ' · ' + size.dims) + '</span><button type="button" class="btn">Close</button></div></div>';
    document.body.appendChild(el);
    var close = function () {
      el.remove();
    };
    el.querySelector('button').onclick = close;
    el.onclick = function (e) {
      if (e.target === el) close();
    };
    drawPoster(el.querySelector('canvas'), entry, 'big', view.project.qr_url).catch(function (err) {
      ctx.toast(friendly(err));
      close();
    });
  }

  /** Downloads, paid in credits: this size, or the event pack. */
  function pay(product, btn) {
    var size = posterSize(view.project.poster);
    var cost = product === 'pack' ? prices().pack : sizePrice(size);
    var what = product === 'pack' ? 'The event pack: this poster in every size' : 'Download your ' + size.label;
    confirmSpend(what, cost).then(function (go) {
      if (!go) return;
      ctx.setBusy(btn, true, 'Unlocking…');
      invoke({ action: 'unlock', project_id: view.project.id, product: product }).then(
        function (res) {
          afterSpend(res);
          return sb
            .from('design_purchases')
            .select('*')
            .eq('project_id', view.project.id)
            .order('created_at', { ascending: false })
            .then(function (r) {
              if (r.data) view.purchases = r.data;
              ctx.toast('Unlocked. Your files are ready below.');
              drawProject();
              var d = $('#dz-downloads');
              if (d && d.scrollIntoView) d.scrollIntoView({ behavior: 'smooth' });
            });
        },
        function (err) {
          ctx.setBusy(btn, false);
          var box = $('#dz-pay-error');
          box.hidden = false;
          box.innerHTML = err && err.message === 'not_enough_credits' ? 'You don’t have enough credits for that. <a href="#/credits">Buy credits</a>' : esc(friendly(err));
        },
      );
    });
  }

  /** More changes for this design, for credits. */
  function buyChanges() {
    var p = prices();
    confirmSpend((p.changes_per_topup || 10) + ' more changes to this design', p.changes).then(function (go) {
      if (!go) return;
      lockPoster(true);
      invoke({ action: 'more_changes', project_id: view.project.id }).then(
        function (res) {
          afterSpend(res);
          view.project = res.project;
          lockPoster(false);
          ctx.toast('Added ' + (p.changes_per_topup || 10) + ' more changes.');
        },
        function (err) {
          lockPoster(false);
          ctx.toast(friendly(err));
        },
      );
    });
  }

  function waitForPayment(purchaseId) {
    var tries = 0;
    (function check() {
      if (!view || view.purchases.some(function (x) { return x.id === purchaseId && x.status === 'paid'; })) return;
      if (tries++ > 15) return ctx.toast('Your payment is still going through. Refresh in a minute to download.');
      if (tries === 1) ctx.toast('Thanks! Getting your files ready…');
      setTimeout(function () {
        sb.from('design_purchases')
          .select('*')
          .eq('project_id', view.project.id)
          .order('created_at', { ascending: false })
          .then(function (r) {
            if (r.data) view.purchases = r.data;
            if (view.purchases.some(function (x) { return x.id === purchaseId && x.status === 'paid'; })) drawProject();
            else check();
          });
      }, 2000);
    })();
  }

  // --- downloads ------------------------------------------------------------------

  /** The sizes a purchase covers (as the design function works them out). */
  function purchaseSizes(x) {
    var pack = L().PACK.map(function (k) {
      return L().sizeFor(k);
    });
    // Designs bought before posters: the pack was the pack sizes only.
    if (x.product === 'pack' && !isPoster(x)) return pack;
    var one = L().sizeFor(x.size_key, x.width_mm, x.height_mm);
    if (!one) return [];
    var list = x.product === 'pack' ? pack : x.product === 'bundle' ? (x.sizes || []).map(function (k) { return k === one.key ? one : L().sizeFor(k); }) : [];
    var out = [one];
    list.forEach(function (z) {
      if (z && !out.some(function (o) { return o.key === z.key; })) out.push(z);
    });
    return out;
  }

  function drawDownloads(paid) {
    var html = '';
    paid.forEach(function (x) {
      var sizes = purchaseSizes(x);
      html +=
        '<div class="card dz-files" data-id="' +
        esc(x.id) +
        '"><div class="row between"><b>' +
        (x.credits ? esc(cr(x.credits)) : 'Paid ' + money(x.price_pence)) +
        ' · ' +
        (x.product === 'pack' ? 'Event pack' : x.product === 'bundle' ? sizes.length + ' sizes' : esc(sizes[0] ? sizes[0].label : 'Design')) +
        ' · no SAMPLE mark</b>' +
        (sizes.length > 1 ? '<button type="button" class="btn primary small" data-zip="1">Download all (ZIP)</button>' : '') +
        '</div><div class="dz-filelist">' +
        sizes
          .map(function (z) {
            return (
              '<div class="row between"><span>' +
              esc(z.label + ' · ' + z.dims) +
              ' <span class="muted small">' +
              (z.tier === 'online' ? 'PNG' : 'print PDF') +
              '</span></span><button type="button" class="btn small" data-key="' +
              esc(z.key) +
              '">Download</button></div>'
            );
          })
          .join('') +
        '</div><p class="muted small">' +
        (isPoster(x)
          ? 'For the print shop: full-size PDFs with bleed (3mm on posters and flyers) and the trim marked. Each size is checked over before it downloads. '
          : 'For the print shop: full-size PDFs' + (sizes.some(function (z) { return z.tier === 'print'; }) ? ' with 3mm bleed and crop marks' : '') + ', fonts built in. ') +
        'Colours can print slightly duller than on screen. Saved here to download again any time.</p><p class="muted small dz-progress" hidden></p></div>';
    });
    $('#dz-downloads').innerHTML = html;
    $$('#dz-downloads .dz-files').forEach(function (card) {
      var x = paid.filter(function (p) { return p.id === card.dataset.id; })[0];
      $$('button[data-key]', card).forEach(function (b) {
        b.onclick = function () {
          ctx.setBusy(b, true, 'Making…');
          var note = $('.dz-progress', card);
          fileFor(x, b.dataset.key, function (text) {
            note.hidden = !text;
            note.textContent = text || '';
          }).then(
            function (f) {
              ctx.setBusy(b, false);
              note.hidden = true;
              saveFile(f.blob || null, f.name, f.url);
            },
            function (err) {
              ctx.setBusy(b, false);
              ctx.toast(friendly(err));
            },
          );
        };
      });
      var zipBtn = $('button[data-zip]', card);
      if (zipBtn) zipBtn.onclick = function () { zipAll(x, card, zipBtn); };
    });
  }

  var picCache = {};
  function cleanPictures(x) {
    if (!picCache[x.id]) {
      picCache[x.id] = invoke({ action: 'pictures', purchase_id: x.id }).then(function (res) {
        var p = res.pictures || {};
        return Promise.all([loadImage(p.art || null), loadImage(p.logo || null)]).then(function (imgs) {
          return { art: imgs[0], logo: imgs[1] };
        });
      });
      picCache[x.id].catch(function () { delete picCache[x.id]; });
    }
    return picCache[x.id];
  }

  /** A paid poster at one size: made (pack sizes) and checked, then drawn. */
  function posterFile(x, key, progress) {
    var size = L().sizeFor(key, x.width_mm, x.height_mm);
    if (!size) return Promise.reject(new Error('That size isn’t part of this purchase.'));
    var name = ('Dayli - ' + (x.title || 'Poster') + ' - ' + size.label).replace(/[\\/:*?"<>|]+/g, '').replace(/\s+/g, ' ');
    var have = x.recipe.sizes[key];
    progress('Making the ' + size.label + '…');
    var made = have
      ? Promise.resolve(have)
      : invoke({ action: 'poster_size', purchase_id: x.id, size_key: key }).then(function (res) {
          x.recipe.sizes[key] = res.poster;
          return res.poster;
        });
    return made
      .then(function (entry) {
        return checkPoster({ purchase_id: x.id, size_key: key }, entry, {
          qrText: x.qr_url,
          status: function (t) {
            progress(size.label + ': ' + t);
          },
          fixed: function (next) {
            x.recipe.sizes[key] = next;
          },
        });
      })
      .then(function (entry) {
        x.recipe.sizes[key] = entry;
        var svg = P.clean(entry.svg);
        if (!svg) throw new Error('This poster didn’t come out right. Please contact us.');
        progress('Drawing the ' + size.label + ' file…');
        return artOf(entry).then(function (art) {
          return { entry: entry, svg: svg, art: art };
        });
      })
      .then(function (d) {
        var entry = d.entry;
        var svg = d.svg;
        var opts = { qrText: entry.qr ? x.qr_url || 'https://daylicalendar.co.uk' : null, title: x.title || 'Poster', art: d.art };
        if (size.tier === 'online') {
          return P.png(svg, entry.frame, size, opts).then(function (blob) {
            return { name: name + '.png', blob: blob };
          });
        }
        return P.pdf(svg, entry.frame, size, opts).then(function (blob) {
          return { name: name + '.pdf', blob: blob };
        });
      });
  }

  /** One file of a purchase: { name, url } for a PDF, { name, blob } for a PNG. */
  function fileFor(x, key, progress) {
    if (isPoster(x)) return posterFile(x, key, progress || function () {});
    var size = L().sizeFor(key, x.width_mm, x.height_mm);
    if (size && size.tier === 'online') {
      return cleanPictures(x).then(function (imgs) {
        var canvas = document.createElement('canvas');
        var recipe = L().normalise(x.recipe);
        return drawDesign(canvas, recipe, size, size.px[0], { qr_url: x.qr_url }, { clean: true, images: imgs, dpr: 1, exact: true }).then(function () {
          return new Promise(function (resolve, reject) {
            canvas.toBlob(function (blob) {
              if (!blob) return reject(new Error('Couldn’t make the picture.'));
              resolve({ name: 'Dayli - ' + (x.title || 'Design') + ' - ' + size.label + '.png', blob: blob });
            }, 'image/png');
          });
        });
      });
    }
    return invoke({ action: 'build', purchase_id: x.id, file_key: key });
  }

  function saveFile(blob, name, url) {
    var a = document.createElement('a');
    a.download = name;
    a.href = blob ? URL.createObjectURL(blob) : url;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      if (blob) URL.revokeObjectURL(a.href);
      a.remove();
    }, 2000);
  }

  function zipAll(x, card, btn) {
    var sizes = purchaseSizes(x);
    var files = {};
    var note = $('.dz-progress', card);
    note.hidden = false;
    ctx.setBusy(btn, true, 'Making…');
    var i = 0;
    (function next() {
      if (i >= sizes.length) {
        var data = window.fflate.zipSync(files, { level: 0 });
        ctx.setBusy(btn, false);
        note.textContent = 'All ' + sizes.length + ' files are in the ZIP.';
        return saveFile(new Blob([data], { type: 'application/zip' }), 'Dayli - ' + (x.title || 'Design') + ' - event pack.zip');
      }
      var z = sizes[i++];
      note.textContent = 'Making ' + i + ' of ' + sizes.length + ': ' + z.label + '…';
      var n = i;
      fileFor(x, z.key, function (text) {
        note.textContent = n + ' of ' + sizes.length + ': ' + text;
      })
        .then(function (f) {
          if (f.blob) return f.blob.arrayBuffer().then(function (b) { return { name: f.name, bytes: new Uint8Array(b) }; });
          return fetch(f.raw_url || f.url).then(function (r) {
            if (!r.ok) throw new Error('Couldn’t fetch ' + f.name);
            return r.arrayBuffer().then(function (b) { return { name: f.name, bytes: new Uint8Array(b) }; });
          });
        })
        .then(
          function (f) {
            files[f.name] = f.bytes;
            next();
          },
          function (err) {
            ctx.setBusy(btn, false);
            note.textContent = friendly(err) + ' Download the files one by one instead.';
          },
        );
    })();
  }

  // --- routing ------------------------------------------------------------------------

  function screen(parts, query) {
    if (!window.DayliDesignLayout || !window.DayliDesignKit || !C || !P) return ctx.render(ctx.notice('error', 'Designs didn’t load. Refresh the page.'));
    if (!parts[1]) return screenList();
    if (parts[1] === 'new') return screenNew(query || {});
    return screenProject(parts[1], query || {});
  }

  return { screen: screen };
};
