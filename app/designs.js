/* Dayli HQ: posters, flyers, banners and social images, made by Dayli AI.
 *   #/designs            your designs
 *   #/designs/new        size and style (?event=<id> starts from an event)
 *   #/designs/<id>       the three versions (SAMPLE across them), quick edits,
 *                        the chat, paying, and the downloads once paid
 * The designs are drawn in the browser (design-canvas.js, design-layout.js)
 * from recipes written by the design Edge Function; the print PDFs are made
 * on the server once paid. Plain browser JavaScript. */
window.DayliDesigns = function (ctx) {
  'use strict';
  var esc = ctx.esc;
  var $ = ctx.$;
  var $$ = ctx.$$;
  var sb = ctx.sb;
  var C = window.DayliDesignCanvas;
  function L() {
    return window.DayliDesignLayout;
  }
  var FONT_BASE = '../fonts/design/';
  var LOOKS = ['Pub classic', 'Bold', 'Retro', 'Minimal', 'Festive', 'Neon', 'Elegant', 'Hand-drawn'];
  var PALETTES = [
    { bg: '#173d2d', ink: '#efe6cf', accent: '#c9a24a', soft: '#efe6cf' },
    { bg: '#7a1f2b', ink: '#fff3e6', accent: '#ffd166', soft: '#ffd166' },
    { bg: '#1d2f5c', ink: '#fff4e0', accent: '#f2a541', soft: '#f7d6a0' },
    { bg: '#f1e9d6', ink: '#1f2a44', accent: '#e07a3f', soft: '#1f2a44' },
    { bg: '#111111', ink: '#ffffff', accent: '#ff3d7f', soft: '#30e0c8' },
    { bg: '#fdf6ec', ink: '#2b2b2b', accent: '#2f6b4f', soft: '#e4efe8' },
  ];
  var ERRORS = {
    no_goes_left: 'That’s all the free goes for this design. Pick one of these, or start a new design.',
    daily_limit: 'You’ve made a lot of designs today. Try again tomorrow.',
    chat_limit: 'That’s all the chat for this design. Use the quick edits, or start a new design.',
    no_ai: 'Dayli AI isn’t available just now. Try the quick edits, or again in a minute.',
    no_reference: 'Add a poster under “Styles you like” first (start a new design with one).',
    no_pictures: 'AI pictures aren’t switched on (no FAL_KEY).',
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
      sb.from('design_projects').select('id, title, size_key, width_mm, height_mm, variants, chosen, qr_url, updated_at').order('updated_at', { ascending: false }).limit(60),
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
          '<div class="page-head"><div><div class="label">Posters &amp; banners</div><h1>Your designs</h1><p class="muted">Posters, flyers, banners and social images, designed by Dayli AI from your event. Free to try: pay only to download the print-ready files.</p></div>' +
          '<a class="btn primary" href="#/designs/new">+ New design</a></div>';
        if (!rows.length) {
          html +=
            '<div class="card empty"><h2>No designs yet</h2><p class="muted">Pick an event and a size, show Dayli AI what you like, and get three designs in seconds. Change anything by chatting.</p><a class="btn primary" href="#/designs/new">Design a poster or banner</a></div>';
          return ctx.render(html);
        }
        html += '<div class="dz-list">';
        rows.forEach(function (p) {
          var size = sizeOf(p);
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
          var v = (p.variants || [])[p.chosen || 0];
          var canvas = $('canvas[data-id="' + p.id + '"]');
          if (v && canvas) drawDesign(canvas, L().normalise(v), sizeOf(p), previewWidth(sizeOf(p), 'thumb'), p);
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
    Promise.all([settings(), ctx.rpc('my_public_events')]).then(
      function (r) {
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
      '<div class="dz-steps"><span class="on"><b>1</b>Size and style</span><span><b>2</b>Pick a design</span><span><b>3</b>Download</span></div>' +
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
      '<div class="card"><h3>Styles you like</h3><p class="muted small">Add up to 3 screenshots or photos of designs you like, such as your past posters. Only use your own designs.</p>' +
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
      '<label class="check"><input type="checkbox" id="dz-photo" checked /> <span><b>Use the event photo</b></span></label>' +
      '<label class="check"><input type="checkbox" id="dz-ai" checked /> <span><b>AI pictures</b> <span class="muted">Dayli AI can draw a picture to go with it</span></span></label></div>' +
      '<div class="notice error" id="dz-error" hidden></div>' +
      '<div class="row"><button type="button" class="btn primary" id="dz-go">Make 3 designs</button><span class="muted small">Free to try: ' +
      esc(s.free_goes) +
      ' goes per design. Designing is free: you only pay if you download the files.</span></div>' +
      '</div></div>';
    ctx.render(html);

    function fillPlaceholders() {
      var e = eventOf(($('#dz-event') || {}).value || '');
      $('#dz-headline').placeholder = e ? e.title : 'Quiz Night';
      $('#dz-when').placeholder = e ? new Date(e.starts_at).toLocaleString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit', timeZone: e.timezone || 'Europe/London' }) : 'Thursday 11 December · 8pm';
      $('#dz-where').placeholder = e ? e.venue_name || '' : 'The Crown, Truro';
      $('#dz-price').placeholder = e ? (e.is_free ? 'Free entry' : '') : '£2 entry';
      $('#dz-qr-url-box').hidden = Boolean(e);
      $('#dz-photo').closest('label').hidden = !(e && e.cover_image_path);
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
              : 'A print-ready PDF with 3mm bleed and crop marks for the print shop.';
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
        action: 'generate',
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
        use_photo: $('#dz-photo').checked,
        use_ai_art: $('#dz-ai').checked,
      };
      Object.keys(body.details).forEach(function (k) {
        if (!body.details[k].trim()) delete body.details[k];
      });
      if (!body.event_id && !body.details.headline) {
        $('#dz-error').hidden = false;
        $('#dz-error').textContent = 'Add the name of the event (under “Words on the design”).';
        return;
      }
      ctx.setBusy(btn, true, 'Designing…');
      designing(true);
      invoke(body).then(
        function (res) {
          designing(false);
          ctx.go('#/designs/' + res.project.id + (pack ? '?pack=1' : '') + (res.picture_failed ? (pack ? '&' : '?') + 'pic=0' : ''));
        },
        function (err) {
          designing(false);
          ctx.setBusy(btn, false);
          $('#dz-error').hidden = false;
          $('#dz-error').textContent = friendly(err);
        },
      );
    };
  }

  function designing(on) {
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
      '<div class="card"><img class="spin-mark" src="../img/logo.svg" alt="" /><h3>Dayli AI is designing</h3><p class="muted">Three versions, with pictures if you asked for them. This takes about 20 seconds.</p></div>';
    document.body.appendChild(el);
  }

  // --- a design -------------------------------------------------------------------

  var view = null; // { project, messages, purchases, settings, query }

  function screenProject(id, query) {
    ctx.loading();
    Promise.all([
      sb.from('design_projects').select('*').eq('id', id).maybeSingle(),
      sb.from('design_messages').select('role, body, created_at').eq('project_id', id).order('id', { ascending: true }),
      sb.from('design_purchases').select('*').eq('project_id', id).order('created_at', { ascending: false }),
      settings(),
    ]).then(
      function (r) {
        if (r[0].error) throw r[0].error;
        if (!r[0].data) return ctx.render(ctx.notice('error', 'We couldn’t find that design.') + '<a class="btn" href="#/designs">Your designs</a>');
        view = {
          project: r[0].data,
          messages: r[1].data || [],
          purchases: r[2].data || [],
          settings: r[3],
          query: query || {},
        };
        view.recipes = (view.project.variants || []).map(function (v) {
          return L().normalise(v);
        });
        drawProject();
        if (view.query.paid) waitForPayment(view.query.paid);
        if (view.query.pic === '0') ctx.toast('A picture couldn’t be drawn this time; the designs use type instead.');
      },
      function (err) {
        ctx.render(ctx.notice('error', esc(friendly(err))));
      },
    );
  }

  function goesLeft() {
    return Math.max(0, view.settings.free_goes - view.project.goes_used);
  }
  function chatLeft() {
    return Math.max(0, view.settings.chat_limit - view.project.messages_used);
  }

  function drawProject() {
    var p = view.project;
    var s = view.settings;
    var size = sizeOf(p);
    var paid = view.purchases.filter(function (x) {
      return x.status === 'paid';
    });
    var chosen = p.chosen || 0;
    var html =
      '<div class="page-head"><div><div class="label"><a href="#/designs">Posters &amp; banners</a></div><h1>' +
      esc(p.title || 'Your design') +
      '</h1><p class="muted">' +
      (paid.length ? 'Paid: your files are below.' : 'Pick a design, change anything, then download it.') +
      '</p></div></div>' +
      '<div class="dz-steps"><span class="done"><b>1</b>Size and style</span><span class="' +
      (paid.length ? 'done' : 'on') +
      '"><b>2</b>Pick a design</span><span class="' +
      (paid.length ? 'on' : '') +
      '"><b>3</b>Download</span></div>' +
      (paid.length ? '<div id="dz-downloads"></div>' : '') +
      '<div class="dz-cols wide"><div>' +
      '<div class="row dz-sizebar"><label class="field" style="margin:0;flex:1;min-width:220px"><span>Size</span>' +
      sizeSelect('dz-size', p.size_key, null, false) +
      '</label>' +
      (p.size_key === 'custom' ? '<span class="muted small">' + esc(size.dims) + '</span>' : '') +
      '</div>' +
      '<div class="dz-designs">' +
      view.recipes
        .map(function (r, i) {
          return (
            '<button type="button" class="dz-design' +
            (i === chosen ? ' on' : '') +
            '" data-i="' +
            i +
            '" aria-label="Design ' +
            (i + 1) +
            '"><span class="dz-name">' +
            (i + 1) +
            ' · ' +
            esc(r.name || ['Classic', 'Bold', 'Retro'][i] || 'Design') +
            '</span><canvas></canvas></button>'
          );
        })
        .join('') +
      '</div>' +
      '<div class="row" style="margin-top:6px"><button type="button" class="btn" id="dz-more"' +
      (goesLeft() ? '' : ' disabled') +
      '>Try 3 more</button><span class="muted small">' +
      goesLeft() +
      (goesLeft() === 1 ? ' free go' : ' free goes') +
      ' left · click a design to pick it, again to see it bigger</span></div>' +
      (ctx.isAdmin && ctx.isAdmin() ? freeCard() : '') +
      '</div><div>' +
      '<div class="card"><h3 id="dz-edit-title">Change design ' +
      (chosen + 1) +
      '</h3>' +
      '<label class="field"><span>Headline</span><input type="text" id="dz-e-headline" maxlength="60" /></label>' +
      '<label class="field"><span>Extra line</span><input type="text" id="dz-e-sub" maxlength="90" /></label>' +
      '<div class="field-label">Colours</div><div class="dz-swatches" id="dz-e-pal"></div>' +
      '<div class="row" style="margin-top:10px"><span class="field-label" style="margin:0">Headline size</span><button type="button" class="btn small" id="dz-smaller" aria-label="Smaller">A−</button><button type="button" class="btn small" id="dz-bigger" aria-label="Bigger">A+</button>' +
      '<label class="check" style="margin:0"><input type="checkbox" id="dz-e-qr" /> <span>QR code</span></label></div></div>' +
      '<div class="card dz-chat"><h3>Ask Dayli AI</h3><div class="dz-msgs" id="dz-msgs"></div>' +
      '<form class="dz-say" id="dz-say"><button type="button" class="btn small" id="dz-clip" title="Add your logo" aria-label="Add your logo">+ Logo</button><input type="text" id="dz-msg" maxlength="600" placeholder="Make the headline bigger, add a gold circle…" autocomplete="off" /><button class="btn primary small" type="submit">Send</button></form>' +
      '<input type="file" id="dz-logo" accept="image/png,image/jpeg,image/webp" hidden />' +
      '<p class="muted small" id="dz-chat-left">' +
      chatLeft() +
      ' messages left for this design</p></div>' +
      '<div class="card dz-pay"><div class="between row"><span>' +
      esc(size.label) +
      (size.tier === 'online' ? ', PNG' : ', print-ready PDF') +
      '</span><b>' +
      money(priceFor(size, s)) +
      '</b></div><p class="muted small">' +
      (size.tier === 'online'
        ? 'Full size, no SAMPLE mark.'
        : size.tier === 'banner'
          ? 'Full size for the printer, no SAMPLE mark, fonts built in.'
          : 'No SAMPLE mark, 3mm bleed and crop marks for the print shop.') +
      '</p><button type="button" class="btn primary block" id="dz-buy">Pay ' +
      money(priceFor(size, s)) +
      ' and download</button>' +
      '<div class="dz-pack' +
      (view.query.pack ? ' hl' : '') +
      '"><b>Event pack ' +
      money(s.price_pack_pence) +
      '</b> · this design in every size: A4, A5, pull-up banner, PVC banner, Instagram post and story, Facebook cover. <button type="button" class="linkish" id="dz-buy-pack">Get the pack</button></div>' +
      '<div class="notice error" id="dz-pay-error" hidden></div></div>' +
      '</div></div>';
    ctx.render(html);
    drawCanvases();
    fillEdits();
    drawMessages();
    if (ctx.isAdmin && ctx.isAdmin()) bindFree();
    if (paid.length) drawDownloads(paid);
    bindProject();
  }

  // --- Freestyle (testing, admins only) ---------------------------------------------

  var FREE_MODELS = [
    ['fal-ai/nano-banana/edit', 'Nano Banana (Google)'],
    ['fal-ai/bytedance/seedream/v4/edit', 'Seedream 4 (ByteDance)'],
    ['fal-ai/qwen-image-edit', 'Qwen Image Edit'],
    ['fal-ai/flux-pro/kontext', 'FLUX Kontext Pro'],
  ];

  function freeCard() {
    var f = view.project.freestyle || {};
    return (
      '<div class="card dz-free" style="margin-top:16px"><h3>Freestyle <span class="tag warn">test · admins only</span></h3>' +
      '<p class="muted small">One poster drawn whole by an image AI in the style of the poster you added, with this design’s words. About 3–4p each. Only admins see this.</p>' +
      '<div class="row"><select id="dz-free-model">' +
      FREE_MODELS.map(function (m) {
        return '<option value="' + m[0] + '"' + (f.model === m[0] ? ' selected' : '') + '>' + esc(m[1]) + '</option>';
      }).join('') +
      '</select><input type="text" id="dz-free-notes" maxlength="300" placeholder="Anything to change? (optional)" style="flex:1;min-width:180px" />' +
      '<button type="button" class="btn primary" id="dz-free-go">Make 1 poster</button></div>' +
      '<div class="notice error" id="dz-free-error" hidden></div>' +
      '<div id="dz-free-out" style="margin-top:12px"></div></div>'
    );
  }

  function drawFree() {
    var out = $('#dz-free-out');
    var f = view.project.freestyle;
    if (!out) return;
    if (!f || !f.path) {
      out.innerHTML = '<p class="muted small">No freestyle poster yet.</p>';
      return;
    }
    var label = (FREE_MODELS.filter(function (m) { return m[0] === f.model; })[0] || [0, f.model])[1];
    out.innerHTML = '<div class="muted small" style="margin-bottom:6px">' + esc(label) + '</div><canvas></canvas>';
    pictureUrl(f.path)
      .then(loadImage)
      .then(function (img) {
        if (!img) return (out.innerHTML = '<p class="muted small">Couldn’t load the poster.</p>');
        return C.loadFonts(FONT_BASE).then(function () {
          var w = 100;
          var h = (100 * img.naturalHeight) / img.naturalWidth;
          var q = w * 0.2;
          var drawing = {
            w: w,
            h: h,
            bleed: 0,
            items: [
              { t: 'image', key: 'art', x: 0, y: 0, w: w, h: h, clip: 'rect', fit: 'cover' },
              { t: 'qr', x: w - q - w * 0.03, y: h - q - w * 0.03, size: q, fg: '#111111', bg: '#ffffff' },
            ],
          };
          C.draw(out.querySelector('canvas'), drawing, {
            width: Math.min(360, out.clientWidth || 360),
            images: { art: img },
            qrText: view.project.qr_url || 'https://daylicalendar.co.uk',
            watermark: true,
          });
        });
      });
  }

  function bindFree() {
    drawFree();
    var btn = $('#dz-free-go');
    if (!btn) return;
    btn.onclick = function () {
      var box = $('#dz-free-error');
      box.hidden = true;
      ctx.setBusy(btn, true, 'Drawing…');
      designing(true);
      invoke({
        action: 'freestyle',
        project_id: view.project.id,
        model: $('#dz-free-model').value,
        notes: $('#dz-free-notes').value,
      }).then(
        function (res) {
          designing(false);
          ctx.setBusy(btn, false);
          view.project = res.project;
          drawFree();
        },
        function (err) {
          designing(false);
          ctx.setBusy(btn, false);
          box.hidden = false;
          box.textContent = friendly(err);
        },
      );
    };
  }

  function drawCanvases() {
    var size = sizeOf(view.project);
    $$('.dz-design').forEach(function (b) {
      var r = view.recipes[Number(b.dataset.i)];
      if (r) drawDesign(b.querySelector('canvas'), r, size, previewWidth(size, 'card'), view.project);
    });
  }

  function current() {
    return view.recipes[view.project.chosen || 0];
  }

  function fillEdits() {
    var r = current();
    if (!r) return;
    $('#dz-e-headline').value = r.headline;
    $('#dz-e-sub').value = r.subline;
    $('#dz-e-qr').checked = r.qr;
    var pals = [r.palette].concat(
      PALETTES.filter(function (p) {
        return p.bg !== r.palette.bg;
      }).slice(0, 5),
    );
    $('#dz-e-pal').innerHTML = pals
      .map(function (p, i) {
        return (
          '<button type="button" class="dz-swatch dz-pal' +
          (i === 0 ? ' on' : '') +
          '" data-i="' +
          i +
          '" style="background:linear-gradient(135deg,' +
          esc(p.bg) +
          ' 55%,' +
          esc(p.accent) +
          ' 55%)" aria-label="Colours ' +
          (i + 1) +
          '"></button>'
        );
      })
      .join('');
    $$('#dz-e-pal .dz-pal').forEach(function (b) {
      b.onclick = function () {
        edit({ palette: pals[Number(b.dataset.i)] });
        fillEdits();
      };
    });
  }

  var saveTimer = null;
  function edit(change) {
    var i = view.project.chosen || 0;
    view.recipes[i] = L().normalise(Object.assign({}, view.recipes[i], change));
    var b = $('.dz-design[data-i="' + i + '"]');
    if (b) drawDesign(b.querySelector('canvas'), view.recipes[i], sizeOf(view.project), previewWidth(sizeOf(view.project), 'card'), view.project);
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      invoke({ action: 'save', project_id: view.project.id, variants: view.recipes }).then(
        function (res) {
          view.project = res.project;
        },
        function (err) {
          ctx.toast(friendly(err));
        },
      );
    }, 700);
  }

  function drawMessages() {
    var box = $('#dz-msgs');
    if (!box) return;
    if (!view.messages.length) {
      box.innerHTML =
        '<p class="muted small">Tell Dayli AI what to change, in your own words: “make it Christmassy”, “put the bar tab in a gold circle”, “draw a pint glass”, “make it a pull-up banner”.</p>';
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
    $$('.dz-design').forEach(function (b) {
      b.onclick = function () {
        var i = Number(b.dataset.i);
        if (i === (view.project.chosen || 0)) return openBig(i);
        view.project.chosen = i;
        $$('.dz-design').forEach(function (x) {
          x.classList.toggle('on', x === b);
        });
        $('#dz-edit-title').textContent = 'Change design ' + (i + 1);
        fillEdits();
        invoke({ action: 'save', project_id: view.project.id, chosen: i }).catch(function () {});
      };
    });
    $('#dz-size').onchange = function () {
      var v = this.value;
      var body = { action: 'save', project_id: view.project.id, size_key: v };
      if (v === 'custom') {
        var w = Number(prompt('Width in millimetres (50 to 5000)', '600'));
        var h = Number(prompt('Height in millimetres (50 to 5000)', '400'));
        body.width_mm = w;
        body.height_mm = h;
      }
      invoke(body).then(
        function (res) {
          view.project = res.project;
          drawProject();
        },
        function (err) {
          ctx.toast(friendly(err));
          drawProject();
        },
      );
    };
    var hl = $('#dz-e-headline');
    hl.oninput = function () {
      edit({ headline: hl.value });
    };
    var sub = $('#dz-e-sub');
    sub.oninput = function () {
      edit({ subline: sub.value });
    };
    $('#dz-e-qr').onchange = function () {
      edit({ qr: this.checked });
    };
    $('#dz-bigger').onclick = function () {
      edit({ scale: Math.min(1.4, current().scale + 0.1) });
    };
    $('#dz-smaller').onclick = function () {
      edit({ scale: Math.max(0.7, current().scale - 0.1) });
    };
    $('#dz-more').onclick = function () {
      var btn = this;
      var p = view.project;
      ctx.setBusy(btn, true, 'Designing…');
      designing(true);
      invoke({
        action: 'generate',
        project_id: p.id,
        size_key: p.size_key,
        width_mm: p.width_mm,
        height_mm: p.height_mm,
        look: p.look,
        notes: p.notes,
        palette: p.palette,
        details: p.details,
        qr: current() ? current().qr : true,
        qr_url: p.qr_url,
        use_photo: p.use_photo,
        use_ai_art: p.use_ai_art,
      }).then(
        function (res) {
          designing(false);
          view.project = res.project;
          view.recipes = (res.project.variants || []).map(function (v) {
            return L().normalise(v);
          });
          drawProject();
        },
        function (err) {
          designing(false);
          ctx.setBusy(btn, false);
          ctx.toast(friendly(err));
        },
      );
    };
    $('#dz-say').onsubmit = function (e) {
      e.preventDefault();
      var input = $('#dz-msg');
      var text = input.value.trim();
      if (!text) return;
      say({ message: text });
      input.value = '';
    };
    $('#dz-clip').onclick = function () {
      $('#dz-logo').click();
    };
    $('#dz-logo').onchange = function () {
      var file = this.files && this.files[0];
      this.value = '';
      if (!file) return;
      if (file.size > 4 * 1024 * 1024) return ctx.toast('That logo is over 4 MB. Try a smaller file.');
      var ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
      var path = ctx.uid() + '/' + view.project.id + '/logo-' + Date.now() + '.' + ext;
      var url = URL.createObjectURL(file);
      loadImage(url).then(function (img) {
        sb.storage
          .from('design-uploads')
          .upload(path, file, { contentType: file.type || 'image/jpeg' })
          .then(function (r) {
            if (r.error) return ctx.toast('Couldn’t add that logo: ' + r.error.message);
            say({ logo_path: path, logo_ratio: img ? ratio(img) : null, label: 'Added my logo' });
          });
      });
    };
    $('#dz-buy').onclick = function () {
      pay('single', this);
    };
    $('#dz-buy-pack').onclick = function () {
      pay('pack', this);
    };
  }

  function say(body) {
    var label = body.message || body.label;
    view.messages.push({ role: 'user', body: label });
    view.messages.push({ role: 'assistant', body: '…' });
    drawMessages();
    var sending = view.messages[view.messages.length - 1];
    invoke(Object.assign({ action: 'chat', project_id: view.project.id, variant: view.project.chosen || 0 }, body)).then(
      function (res) {
        sending.body = res.reply || 'Done.';
        if (!body.message) view.messages.splice(view.messages.length - 2, 1);
        var sizeChanged = res.project.size_key !== view.project.size_key;
        view.project = res.project;
        view.recipes = (res.project.variants || []).map(function (v) {
          return L().normalise(v);
        });
        if (sizeChanged) return drawProject();
        drawMessages();
        $('#dz-chat-left').textContent = chatLeft() + ' messages left for this design';
        var i = view.project.chosen || 0;
        var b = $('.dz-design[data-i="' + i + '"]');
        if (b) drawDesign(b.querySelector('canvas'), view.recipes[i], sizeOf(view.project), previewWidth(sizeOf(view.project), 'card'), view.project);
        fillEdits();
      },
      function (err) {
        sending.body = friendly(err);
        drawMessages();
      },
    );
  }

  function openBig(i) {
    var r = view.recipes[i];
    if (!r) return;
    var size = sizeOf(view.project);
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
    drawDesign(el.querySelector('canvas'), r, size, previewWidth(size, 'big'), view.project);
  }

  function pay(product, btn) {
    ctx.setBusy(btn, true, 'Opening payment…');
    invoke({ action: 'checkout', project_id: view.project.id, variant: view.project.chosen || 0, product: product }).then(
      function (res) {
        location.href = res.url;
      },
      function (err) {
        ctx.setBusy(btn, false);
        var box = $('#dz-pay-error');
        box.hidden = false;
        box.textContent = friendly(err);
      },
    );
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

  function purchaseSizes(x) {
    if (x.product === 'pack') return L().PACK.map(function (k) { return L().sizeFor(k); });
    var one = L().sizeFor(x.size_key, x.width_mm, x.height_mm);
    return one ? [one] : [];
  }

  function drawDownloads(paid) {
    var html = '';
    paid.forEach(function (x) {
      var sizes = purchaseSizes(x);
      html +=
        '<div class="card dz-files" data-id="' +
        esc(x.id) +
        '"><div class="row between"><b>Paid ' +
        money(x.price_pence) +
        ' · ' +
        (x.product === 'pack' ? 'Event pack' : esc(sizes[0] ? sizes[0].label : 'Design')) +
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
        '</div><p class="muted small">For the print shop: full-size PDFs' +
        (sizes.some(function (z) { return z.tier === 'print'; }) ? ' with 3mm bleed and crop marks' : '') +
        ', fonts built in. Colours can print slightly duller than on screen. Saved here to download again any time.</p><p class="muted small dz-progress" hidden></p></div>';
    });
    $('#dz-downloads').innerHTML = html;
    $$('#dz-downloads .dz-files').forEach(function (card) {
      var x = paid.filter(function (p) { return p.id === card.dataset.id; })[0];
      $$('button[data-key]', card).forEach(function (b) {
        b.onclick = function () {
          ctx.setBusy(b, true, 'Making…');
          fileFor(x, b.dataset.key).then(
            function (f) {
              ctx.setBusy(b, false);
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

  /** One file of a purchase: { name, url } for a PDF, { name, blob } for a PNG. */
  function fileFor(x, key) {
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
      fileFor(x, z.key)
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
    if (!window.DayliDesignLayout || !C) return ctx.render(ctx.notice('error', 'Designs didn’t load. Refresh the page.'));
    if (!parts[1]) return screenList();
    if (parts[1] === 'new') return screenNew(query || {});
    return screenProject(parts[1], query || {});
  }

  return { screen: screen };
};
