/* Dayli HQ: posters, flyers, banners and social images, made by Dayli Designer.
 *   #/designs            your designs
 *   #/designs/new        a new design, as a chat (?event=<id> starts from an event)
 *   #/designs/<id>       the design: the chat on one side, the poster on the
 *                        other (SAMPLE across it), the other sizes, downloads
 * Dayli Designer asks what they're making (several sizes at once) and explains the
 * price in Dayli credits; Seedream paints the artwork in the style of a
 * poster they like and Claude Haiku sets the words, checked and fixed (the
 * design Edge Function). Posters are drawn, measured and made into print
 * files here in the browser (design-poster.js, design-kit.js); prices come
 * from design-credits.js. Designs made before posters (recipes,
 * design-canvas.js) can still be downloaded. Plain browser JavaScript. */
(function () {
  'use strict';

  // --- pure helpers ----------------------------------------------------------
  // No page, no network: DayliDesigns.logic (and module.exports, for the unit
  // tests in scripts/site/designs.test.mjs).

  function previewWidth(size, box) {
    var aspect = size.w / size.h;
    var maxH = box === 'big' ? 520 : box === 'thumb' ? 150 : 340;
    var maxW = box === 'big' ? 640 : box === 'thumb' ? 170 : 250;
    return Math.round(Math.min(maxW, maxH * aspect));
  }
  function isPoster(x) {
    return Boolean(x && x.recipe && x.recipe.kind === 'poster');
  }
  /** Width (CSS pixels) for a poster's frame in a box. */
  function frameWidth(frame, box) {
    var aspect = frame.w / frame.h;
    var maxH = box === 'big' ? 620 : box === 'thumb' ? 150 : box === 'chip' ? 64 : 560;
    var maxW = box === 'big' ? 720 : box === 'thumb' ? 170 : box === 'chip' ? 84 : 460;
    return Math.round(Math.min(maxW, maxH * aspect));
  }
  function eventLabel(e) {
    var when = e.starts_at ? new Date(e.starts_at).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: e.timezone || 'Europe/London' }) : '';
    return [e.title, when, e.venue_name].filter(Boolean).join(', ');
  }
  /** "14 January, 8pm" from a date and a time picker. */
  function whenText(date, time) {
    if (!date) return '';
    var d = new Date(date + 'T' + (time || '12:00'));
    if (isNaN(d.getTime())) return '';
    var day = d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
    if (!time) return day;
    var h = d.getHours();
    var m = d.getMinutes();
    return day + ', ' + ((h % 12) || 12) + (m ? ':' + String(m).padStart(2, '0') : '') + (h < 12 ? 'am' : 'pm');
  }
  /** The selling points as a list (kept as "a | b | c" with the details). */
  function pointsOf(v) {
    return (Array.isArray(v) ? v : String(v || '').split('|'))
      .map(function (x) {
        return String(x).trim();
      })
      .filter(Boolean)
      .slice(0, 30);
  }
  /** A list (a line-up of bands, the stalls, the times): one per line, as many as they need (60 at most). */
  function lineupOf(v) {
    return (Array.isArray(v) ? v : String(v || '').split(/\||\n/))
      .map(function (x) {
        return String(x).trim();
      })
      .filter(Boolean)
      .slice(0, 60);
  }
  /** Light (up to 5 things), some (6 to 8) or lots (9 or more), as the server picks designs. */
  function levelForWords(n) {
    return n <= 5 ? 'light' : n <= 8 ? 'medium' : 'busy';
  }
  /** Their answers in a sentence: "your logo, small, at the top". */
  function placeWords(place) {
    var role = { logo: 'your logo', sponsor: 'the sponsor’s logo', photo: 'your photo', other: 'your picture' }[place.role] || 'your picture';
    var where = { top: 'at the top', title: 'next to the title', bottom: 'at the bottom', auto: 'where it looks best' }[place.where] || 'where it looks best';
    return role + ', ' + (place.size || 'medium') + ', ' + where;
  }
  /** The request never got an answer (the connection dropped), as opposed to an error from Dayli. */
  function lostReply(err) {
    var name = (err && err.name) || '';
    return name === 'FunctionsFetchError' || name === 'FunctionsRelayError' || name === 'FunctionsHttpError' || /failed to send|load failed|network|fetch/i.test((err && err.message) || '');
  }

  var logic = {
    previewWidth: previewWidth,
    isPoster: isPoster,
    frameWidth: frameWidth,
    eventLabel: eventLabel,
    whenText: whenText,
    pointsOf: pointsOf,
    lineupOf: lineupOf,
    levelForWords: levelForWords,
    placeWords: placeWords,
    lostReply: lostReply,
  };

  // The page itself. (Not indented a further level, to keep this change small.)
var DayliDesigns = function (ctx) {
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
    no_ai: 'Dayli Designer isn’t available just now. Please try again in a minute.',
    no_design: 'Make the poster first.',
    not_enough_credits: 'You don’t have enough Dayli credits for that. Buy a pack on the Dayli credits page.',
    needs_credits: 'You’ve had your free design. A new design uses Dayli credits.',
    art_failed: 'The artwork couldn’t be painted just now. Please try again.',
    busy: 'Dayli was busy for a moment and that didn’t finish.',
    failed: 'Something went wrong on Dayli’s side.',
    no_pictures: 'Painted artwork isn’t switched on just now.',
    bad_picture: 'The poster couldn’t be checked. Please try again.',
    bad_svg: 'That didn’t save: the words couldn’t be read. Please try again.',
    ai_failed: 'Dayli Designer didn’t answer that time. Please try again.',
    stripe_not_configured: 'Payments aren’t set up yet. Please try again later.',
    bad_size: 'That size doesn’t work. Custom sizes are 50 to 5000 mm each way.',
    not_paid: 'That isn’t paid for yet.',
    reply_lost: 'The connection dropped before your poster came back, and it wasn’t made.',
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
  function sizeOf(p) {
    return L().sizeFor(p.size_key, p.width_mm, p.height_mm) || L().sizeFor('a4');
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
          '<div class="page-head"><div><div class="label">Posters &amp; banners</div><h1>Your designs</h1><p class="muted">Posters, flyers, banners and social images, designed by Dayli Designer from your event. Free to try: downloads use Dayli credits.</p></div>' +
          '<a class="btn primary" href="#/designs/new">+ New design</a></div><div id="dz-check"></div>';
        drawExamplesToCheck();
        if (!rows.length) {
          html +=
            '<div class="card empty"><h2>No designs yet</h2><p class="muted">Pick an event and a size, show Dayli Designer a poster you like, and it designs a new one in that style. Change anything by asking.</p><a class="btn primary" href="#/designs/new">Design a poster or banner</a></div>';
          return ctx.render(html);
        }
        html += '<div class="dz-list">';
        rows.forEach(function (p) {
          var size = p.poster ? posterSize(p.poster) : sizeOf(p);
          html +=
            '<div class="dz-cell"><a class="card dz-item" href="#/designs/' +
            esc(p.id) +
            '"><div class="dz-thumb"><canvas data-id="' +
            esc(p.id) +
            '"></canvas></div><div><b>' +
            esc(p.title || 'Design') +
            '</b><div class="muted small">' +
            esc(size.label + ' · ' + size.dims) +
            '</div>' +
            (paid[p.id] ? '<span class="tag ok">Paid</span>' : '') +
            '</div></a><button type="button" class="dz-del" data-del="' +
            esc(p.id) +
            '" aria-label="Delete ' +
            esc(p.title || 'design') +
            '">Delete</button></div>';
        });
        ctx.render(html + '</div>');
        $$('[data-del]').forEach(function (b) {
          var row = rows.filter(function (x) {
            return x.id === b.dataset.del;
          })[0];
          b.onclick = function () {
            deleteDesign(row.id, row.title, !!paid[row.id]).then(function (gone) {
              if (gone) screenList();
            });
          };
        });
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

  /**
   * Deletes a design (and its chat and pictures' records) after asking. A
   * paid design's downloads go with it: the asking says so.
   */
  function deleteDesign(id, title, paid) {
    return new Promise(function (resolve) {
      var el = document.createElement('div');
      el.className = 'dz-busy';
      el.innerHTML =
        '<div class="card" role="dialog" aria-modal="true" style="text-align:left"><h3>Delete “' +
        esc(title || 'this design') +
        '”?</h3><p>' +
        (paid
          ? 'You’ve paid to download this design. Deleting it removes it and its downloads from Dayli HQ, so save your files first. This can’t be undone.'
          : 'It goes for good, with its chat. This can’t be undone.') +
        '</p><div class="row" style="justify-content:flex-end;margin-top:14px"><button type="button" class="btn" data-no>Keep it</button><button type="button" class="btn danger" data-yes>Delete</button></div></div>';
      document.body.appendChild(el);
      el.querySelector('[data-no]').onclick = function () {
        el.remove();
        resolve(false);
      };
      el.querySelector('[data-yes]').onclick = function () {
        var b = this;
        b.disabled = true;
        b.textContent = 'Deleting…';
        ctx.rpc('design_project_delete', { p_id: id }).then(
          function (ok) {
            el.remove();
            if (!ok) ctx.toast('That design couldn’t be deleted.');
            else ctx.toast('Design deleted.');
            resolve(!!ok);
          },
          function (err) {
            el.remove();
            ctx.toast('That design couldn’t be deleted: ' + friendly(err));
            resolve(false);
          },
        );
      };
    });
  }

  // --- size and style -------------------------------------------------------------

  function uuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      var r = (Math.random() * 16) | 0;
      return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
    });
  }

  /**
   * A picture's real colours, for the colours step: the commonest strong
   * colours first (a crowd photo's greys don't count), far apart from each
   * other, leaving out paper white and ink black; up to 6.
   */
  function paletteOf(img) {
    var size = 80;
    var c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    var g = c.getContext('2d');
    g.drawImage(img, 0, 0, size, size);
    var data = g.getImageData(0, 0, size, size).data;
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
    var sat = function (rgb) {
      var hi = Math.max(rgb[0], rgb[1], rgb[2]);
      return hi ? (hi - Math.min(rgb[0], rgb[1], rgb[2])) / hi : 0;
    };
    var plain = function (rgb) {
      var hi = Math.max(rgb[0], rgb[1], rgb[2]);
      var lo = Math.min(rgb[0], rgb[1], rgb[2]);
      return hi < 40 || (lo > 225 && hi - lo < 20);
    };
    var ranked = Object.keys(buckets)
      .map(function (k) {
        var b = buckets[k];
        var rgb = [b.r / b.n, b.g / b.n, b.b / b.n];
        return { n: b.n, rgb: rgb, score: b.n * (0.15 + sat(rgb)) };
      })
      .filter(function (x) {
        return x.n >= 20 && !plain(x.rgb);
      })
      .sort(function (a, b) {
        return b.score - a.score;
      });
    var out = [];
    var far = function (x) {
      return out.every(function (o) {
        return Math.hypot(o[0] - x.rgb[0], o[1] - x.rgb[1], o[2] - x.rgb[2]) > 70;
      });
    };
    ranked.forEach(function (x) {
      if (out.length < 6 && sat(x.rgb) >= 0.2 && far(x)) out.push(x.rgb);
    });
    // A picture with few strong colours: its commonest others too.
    ranked.forEach(function (x) {
      if (out.length < 3 && far(x)) out.push(x.rgb);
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


  // --- posters --------------------------------------------------------------------

  function posterSize(entry) {
    return L().sizeFor(entry.size_key, entry.width_mm, entry.height_mm) || L().sizeFor('a4');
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

  var upCache = {};
  /** One of their own pictures, as a data: URL (to draw it inside a poster). */
  function uploadData(path) {
    if (!upCache[path]) {
      upCache[path] = pictureUrl(path)
        .then(function (url) {
          if (!url) throw new Error('missing');
          return fetch(url);
        })
        .then(function (r) {
          return r.blob();
        })
        .then(function (blob) {
          return new Promise(function (ok) {
            var fr = new FileReader();
            fr.onload = function () {
              ok(fr.result);
            };
            fr.readAsDataURL(blob);
          });
        });
      upCache[path].catch(function () {
        delete upCache[path];
      });
    }
    return upCache[path];
  }
  /** A clean poster with their pictures in it, ready to draw. */
  function prep(svg) {
    return svg ? P.withPictures(svg, uploadData) : Promise.resolve(svg);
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
    return Promise.all([artOf(entry), prep(svg)]).then(function (r) {
      var art = r[0];
      return P.canvas(r[1], entry.frame, Math.round(w * dpr), Math.round(h * dpr), {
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
          hooks.status('Dayli Designer is looking it over…');
          var w = 700;
          return Promise.all([artOf(e), prep(svg)])
            .then(function (r) {
              return P.canvas(r[1], e.frame, w, Math.round((w * e.frame.h) / e.frame.w), { art: r[0], qrText: e.qr ? hooks.qrText || 'https://daylicalendar.co.uk' : null });
            })
            .then(function (c) {
            return invoke(
              Object.assign({ action: 'poster_check', png: c.toDataURL('image/jpeg', 0.85), code_problems: problems }, target),
            );
          });
        })
        .then(function (res) {
          var fixedSome = res.fixed && res.fixed.length;
          return (hooks.fit && fixedSome ? hooks.fit(res.poster) : Promise.resolve(res.poster)).then(function (next) {
            if (fixedSome) hooks.fixed(next, res.fixed);
            if (res.done) return next;
            return round(next);
          });
        });
    }
    return round(entry);
  }

  // --- the chat ------------------------------------------------------------------
  //
  // One screen for a design, like a chat: Dayli Designer on the left asks what
  // they're making (several sizes at once) and explains the price in credits,
  // takes a poster they like, and builds it on the right while they watch
  // (the artwork paints in, the words appear line by line, every word is
  // checked). Then they change it by chatting, see the other sizes, and
  // download with credits. Phones: the poster on top, the chat below.

  var view = null; // { mode, project, purchases, settings, query, busy, sel, form, freeLeft, events }
  var cs = null; // Dayli credits: balance, prices (credit_summary)

  function wait(ms) {
    return new Promise(function (r) {
      setTimeout(r, ms);
    });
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
  function chatLeft() {
    return Math.max(0, view.settings.chat_limit + (view.project.changes_bought || 0) - view.project.messages_used);
  }
  function paidOnes() {
    return view.purchases.filter(function (x) {
      return x.status === 'paid';
    });
  }
  function mainEntry() {
    return view.project && view.project.poster;
  }
  /** What's on the stage: the poster, or the preview of another size. */
  function current() {
    var main = mainEntry();
    if (!main) return null;
    if (view.sel && view.sel !== main.size_key) return (view.project.previews || {})[view.sel] || main;
    return main;
  }
  function selKey() {
    var main = mainEntry();
    return view.sel && main && view.sel !== main.size_key ? view.sel : undefined;
  }
  /** The sizes they want, the design's own first. */
  function wanted() {
    var main = mainEntry();
    var keys = (view.project && view.project.sizes && view.project.sizes.length ? view.project.sizes : main ? [main.size_key] : []).slice();
    if (main && keys.indexOf(main.size_key) < 0) keys.unshift(main.size_key);
    return keys
      .map(function (k) {
        return main && k === main.size_key ? posterSize(main) : L().sizeFor(k);
      })
      .filter(Boolean);
  }
  function fresh(p) {
    var main = mainEntry();
    return Boolean(p && p.svg && main && p.base_at === main.at);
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
        (enough ? '<button type="button" class="btn primary" data-yes>Use ' + esc(cr(cost)) + '</button>' : '<button type="button" class="btn primary" data-buy>Buy credits</button>') +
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
      var buy = el.querySelector('[data-buy]');
      if (buy)
        buy.onclick = function () {
          el.remove();
          buyCredits(cost).then(function (fresh) {
            if (fresh && fresh.balance >= cost) confirmSpend(what, cost).then(resolve);
            else resolve(false);
          });
        };
    });
  }

  /** The buy-credits popup; the balance everywhere on the page follows. */
  function buyCredits(need) {
    return ctx.credits.buyPopup(need ? { need: need, title: 'Buy credits for this' } : {}).then(function (fresh) {
      if (fresh) {
        cs = fresh;
        showBalance();
        drawTools();
      }
      return fresh;
    });
  }

  function afterSpend(res) {
    if (res && res.balance != null && cs) cs.balance = res.balance;
    showBalance();
    ctx.credits.refresh().then(
      function (x) {
        cs = x;
        showBalance();
      },
      function () {},
    );
  }

  // --- the screen ----------------------------------------------------------------------

  function shell(title) {
    return (
      '<div class="dzc"><div class="dzc-head"><a href="#/designs" class="dzc-back" aria-label="Your designs">‹</a><b id="dzc-title">' +
      esc(title) +
      '</b><button type="button" class="dzc-del" id="dzc-del" hidden>Delete</button><a class="cr-chip" href="#/credits" id="dzc-bal">Dayli credits</a></div>' +
      '<div class="dzc-main"><section class="dzc-stage" id="dzc-stage"><div class="dzc-pill" id="dzc-pill" hidden></div><div class="dzc-paperbox" id="dzc-paperbox"></div><div class="dzc-cap" id="dzc-cap"></div><p class="dzc-print" id="dzc-print" hidden></p><div class="dzc-sizes" id="dzc-sizes"></div><div class="dzc-tools" id="dzc-tools"></div><div id="dz-downloads"></div></section>' +
      '<section class="dzc-chat"><div class="dzc-msgs" id="dzc-msgs" aria-live="polite"></div><div class="dzc-left" id="dzc-left"></div>' +
      '<form class="dzc-say" id="dzc-say"><label class="dzc-clip" id="dzc-clip" title="Add a picture" aria-label="Add a picture">+<input type="file" id="dzc-file" accept="image/*" multiple hidden /></label><textarea id="dzc-in" rows="1" maxlength="600" autocomplete="off" placeholder="Message Dayli Designer…" aria-label="Message Dayli Designer"></textarea><button class="dzc-send" type="submit" aria-label="Send">↑</button></form></section></div></div>'
    );
  }
  function showBalance() {
    var b = $('#dzc-bal');
    if (!b) return;
    b.textContent = (cs ? cr(cs.balance) : 'Dayli credits') + ' · Buy';
    b.onclick = function (e) {
      e.preventDefault();
      buyCredits(0);
    };
  }
  // --- the chat follows its newest message (like Claude) ------------------------------
  // While they're at the bottom of the chat (or have just tapped or typed in
  // it), each new message and anything that grows (a card filling in, a
  // picture loading) keeps the newest message in view. Scrolling away (or
  // the poster being made, which scrolls up to it on a phone) stops that
  // until they come back down or tap in the chat again.

  var follow = true;
  function phone() {
    return Boolean(window.matchMedia && window.matchMedia('(max-width: 860px)').matches);
  }
  /** On a phone the page scrolls: what covers the bottom of the screen (the message box and HQ's bar). */
  function coveredBelow() {
    var say = $('#dzc-say');
    var bar = document.querySelector('.hq-bottom');
    var h = say ? say.offsetHeight : 0;
    if (bar && getComputedStyle(bar).position === 'fixed' && getComputedStyle(bar).display !== 'none') h += bar.offsetHeight;
    return h;
  }
  /** How far the end of the chat is below what they can see (0 or less: in view). */
  function belowView() {
    var m = $('#dzc-msgs');
    if (!m) return 0;
    if (!phone()) return m.scrollHeight - m.scrollTop - m.clientHeight;
    return m.getBoundingClientRect().bottom - (window.innerHeight - coveredBelow());
  }
  /** On a phone the message box sits just above HQ's bar (not behind it). */
  function placeSay() {
    var say = $('#dzc-say');
    var bar = document.querySelector('.hq-bottom');
    if (!say) return;
    var on = Boolean(bar && phone() && getComputedStyle(bar).position === 'fixed' && getComputedStyle(bar).display !== 'none');
    say.style.bottom = on ? bar.offsetHeight + 'px' : '';
    say.style.paddingBottom = on ? '10px' : '';
  }
  function scrollDown(force) {
    var m = $('#dzc-msgs');
    if (!m) return;
    placeSay();
    if (force) follow = true;
    if (!follow) return;
    if (!phone()) {
      m.scrollTop = m.scrollHeight;
      return;
    }
    var by = belowView() + 12;
    if (by > 1) window.scrollBy({ top: by, behavior: 'smooth' });
  }
  /** Once per chat screen: keeps following as it grows, and notices when they scroll away. */
  function followChat() {
    var m = $('#dzc-msgs');
    if (!m || m.dataset.follow) return;
    m.dataset.follow = '1';
    follow = true;
    var lastY = window.scrollY;
    var onScroll = function () {
      if (!document.body.contains(m)) return window.removeEventListener('scroll', onScroll);
      // Only their own scrolling up stops it (not the page growing, nor scrolling down).
      var up = phone() ? window.scrollY < lastY - 4 : false;
      lastY = window.scrollY;
      if (up && belowView() > 120) follow = false;
      else if (belowView() < 60) follow = true;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    m.addEventListener(
      'scroll',
      function () {
        if (!phone()) follow = belowView() < 60;
      },
      { passive: true },
    );
    // Tapping or typing in the chat: they're with the newest step.
    m.addEventListener('pointerdown', function () {
      follow = true;
    });
    var place = function () {
      if (!document.body.contains(m)) return window.removeEventListener('resize', place);
      placeSay();
    };
    window.addEventListener('resize', place);
    var box = $('#dzc-in');
    if (box)
      box.addEventListener('focus', function () {
        follow = true;
      });
    if (window.ResizeObserver) {
      var grew = new ResizeObserver(function () {
        scrollDown();
      });
      grew.observe(m);
    }
  }
  /** A message from Dayli Designer (returns its bubble). */
  function ai(html) {
    var el = document.createElement('div');
    el.className = 'dzc-ai';
    el.innerHTML = '<div class="dzc-av">D</div><div class="dzc-bub">' + html + '</div>';
    $('#dzc-msgs').appendChild(el);
    followChat();
    scrollDown();
    return el.querySelector('.dzc-bub');
  }
  /** Their message (with a Change or Remove link while it can be changed). */
  function me(html, edit) {
    var el = document.createElement('div');
    el.className = 'dzc-me';
    el.innerHTML = html + (edit ? '<button type="button" class="dzc-edit">' + esc(edit.label || 'Change') + '</button>' : '');
    $('#dzc-msgs').appendChild(el);
    if (edit)
      el.querySelector('.dzc-edit').onclick = function () {
        if (view.busy || view.mode !== 'new') return;
        edit.run(el);
      };
    followChat();
    scrollDown(true);
    return el;
  }
  /** Remembers where a step's card is in the chat (so they can go back to it). */
  function stepAt(step, bubble) {
    var f = view.form;
    (f.stepEls = f.stepEls || {})[step] = bubble.parentNode;
  }
  /**
   * Back to a step (the feel, or the colours): its card and everything after
   * it go, and it's asked again, then the steps after it.
   */
  function goBack(step) {
    var f = view.form;
    if (view.busy || view.mode !== 'new') return;
    var order = ['taste', 'colours', 'design'];
    var from = order.indexOf(step);
    var el = (f.stepEls || {})[step];
    if (el && el.parentNode) {
      // The style comes first, before the details and their logos: those stay, and only the style is asked again.
      if (step !== 'taste') while (el.nextSibling) el.parentNode.removeChild(el.nextSibling);
      el.parentNode.removeChild(el);
    }
    // The colours and design come after the style, so they're asked again too.
    var later = step === 'taste' ? (f.stepEls || {}).colours || (f.stepEls || {}).design : null;
    if (later && later.parentNode) {
      while (later.nextSibling) later.parentNode.removeChild(later.nextSibling);
      later.parentNode.removeChild(later);
    }
    if (from <= 0) {
      f.tasteDone = false;
      f.tasteBox = null;
      f.describing = false;
      f.taste = null;
      f.feel = '';
      if (f.lookFromTaste) {
        f.look = '';
        f.lookFromTaste = false;
      }
    }
    // Colours taken from their colour scheme stay when only the style changes.
    if (from <= 1 && !(step === 'taste' && f.colourWords === SCHEME_WORDS)) {
      f.coloursDone = false;
      f.coloursBox = null;
      f.palette = [];
      f.colourWords = '';
    }
    f.designDone = false;
    f.designBox = null;
    f.layoutId = null;
    f.planShown = false;
    f.makeBtn = null;
    nextStep();
  }
  /** Before the poster is made, their answers can be changed. */
  function lockAnswers() {
    $$('.dzc-edit').forEach(function (b) {
      b.remove();
    });
  }
  function typing(text) {
    var b = ai('<span class="dzc-dots"><i></i><i></i><i></i></span>' + (text ? ' <span class="muted small">' + esc(text) + '</span>' : ''));
    return b.parentNode;
  }
  /** A checklist in a message: set(i) marks the step in progress. */
  function steps(intro, list) {
    var b = ai(
      intro +
        '<div class="dzc-steps">' +
        list
          .map(function (t, i) {
            return '<div class="step wait" data-i="' + i + '"><span class="dot"></span>' + esc(t) + '</div>';
          })
          .join('') +
        '</div>',
    );
    function set(n) {
      $$('.step', b).forEach(function (el) {
        var i = Number(el.dataset.i);
        el.className = 'step ' + (i < n ? 'done' : i === n ? 'on' : 'wait');
        el.firstChild.className = i < n ? 'tick' : i === n ? 'spin' : 'dot';
        el.firstChild.textContent = i < n ? '✓' : '';
      });
    }
    return { set: set, done: function () { set(list.length); } };
  }
  function pill(text) {
    var el = $('#dzc-pill');
    if (!el) return;
    el.hidden = !text;
    el.innerHTML = text ? '<span class="spin"></span>' + esc(text) : '';
  }
  function chips(items, cls) {
    return (
      '<div class="chips dzc-chips' +
      (cls ? ' ' + cls : '') +
      '">' +
      items
        .map(function (it) {
          return '<button type="button" class="chip' + (it.on ? ' on' : '') + '" data-k="' + esc(it.k) + '">' + esc(it.label) + (it.sub ? '<small>' + esc(it.sub) + '</small>' : '') + '</button>';
        })
        .join('') +
      '</div>'
    );
  }

  // --- the stage ------------------------------------------------------------------

  function stageSize(frame) {
    var box = $('#dzc-paperbox');
    var phone = window.innerWidth < 860;
    var maxW = Math.max(160, (box && box.clientWidth) || 440);
    var maxH = phone ? Math.round(window.innerHeight * 0.4) : Math.min(640, Math.round(window.innerHeight * 0.68));
    var w = Math.min(maxW, (maxH * frame.w) / frame.h);
    return { w: Math.round(w), h: Math.round((w * frame.h) / frame.w) };
  }
  function frameOf(size) {
    return window.DayliDesignKit.posterFrame(size, true);
  }
  function caption(size) {
    var c = $('#dzc-cap');
    if (c) c.textContent = size ? size.label + ' · ' + size.dims : '';
  }
  function emptyStage(size) {
    var d = stageSize(frameOf(size));
    $('#dzc-paperbox').innerHTML =
      '<div class="dzc-empty" style="width:' + d.w + 'px;height:' + d.h + 'px"><div>Your ' + esc(size.label) + ' appears here</div></div>';
    caption(size);
  }
  /** On a phone (the poster above the chat): scrolls up to the poster. */
  function showStage() {
    var s = $('#dzc-stage');
    if (s && phone()) {
      follow = false;
      s.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }
  /** While the artwork is painted: the sample, blurred, washing in. */
  function paintingStage(size, sample) {
    var d = stageSize(frameOf(size));
    $('#dzc-paperbox').innerHTML =
      '<div class="dzc-painting" style="width:' + d.w + 'px;height:' + d.h + 'px">' + (sample ? '<div class="dzc-wash" style="background-image:url(&quot;' + esc(sample) + '&quot;)"></div>' : '') + '<div class="dzc-shimmer"></div></div>';
    caption(size);
  }
  /** Draws an entry on the stage (svg: the words to show, if not all of them). */
  function drawStage(entry, opts) {
    opts = opts || {};
    var box = $('#dzc-paperbox');
    if (!box) return Promise.resolve();
    var d = stageSize(entry.frame);
    var btn = box.querySelector('.dzc-paper');
    if (!btn) {
      box.innerHTML =
        '<div class="dzc-paperwrap"><button type="button" class="dz-poster dzc-paper" aria-label="See it bigger"><canvas></canvas><div class="dzc-rings"></div></button>' +
        '<span class="dzc-hint" id="dzc-hint" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4"/></svg><span></span></span>' +
        '<button type="button" class="dzc-zoom" id="dzc-zoom" hidden aria-label="See it bigger" title="See it bigger"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21M10.5 7.5v6M7.5 10.5h6"/></svg></button></div>';
      btn = box.querySelector('.dzc-paper');
      btn.onclick = posterTap;
      $('#dzc-zoom').onclick = openBig;
      syncEdit();
    }
    if (opts.reveal) btn.classList.add('reveal');
    $('.dzc-rings', btn).innerHTML = '';
    var svg = opts.svg != null ? opts.svg : wordsOf(entry);
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    caption(posterSize(entry));
    return Promise.all([artOf(entry), prep(svg || wordsOf(Object.assign({}, entry, { svg: '' })))]).then(function (r) {
      var art = r[0];
      return P.canvas(r[1], entry.frame, Math.round(d.w * dpr), Math.round(d.h * dpr), {
        canvas: btn.querySelector('canvas'),
        sample: !opts.clean,
        art: art,
        qrText: entry.qr && entry.svg && !opts.noQr ? view.project.qr_url || 'https://daylicalendar.co.uk' : null,
      }).then(function (c) {
        c.style.width = d.w + 'px';
        c.style.height = d.h + 'px';
        if (opts.reveal) setTimeout(function () { btn.classList.remove('reveal'); }, 50);
      });
    });
  }
  /** The words appear line by line. */
  function buildWords(entry) {
    var full = P.clean(entry.svg);
    if (!full) return drawStage(entry);
    var n = P.lineCount(full);
    var k = 0;
    function next() {
      k++;
      return drawStage(entry, { svg: P.firstLines(full, k), noQr: k < n }).then(function () {
        if (k < n) return wait(320).then(next);
      });
    }
    return next();
  }
  /** Rings round what a change moved or added. */
  function ringChanges(before, after) {
    if (!before || !after || !before.svg || !after.svg || before.art !== after.art) return Promise.resolve();
    return Promise.all([P.boxes(P.clean(before.svg), before.frame), P.boxes(P.clean(after.svg), after.frame)]).then(function (r) {
      var old = r[0];
      var changed = r[1].filter(function (b) {
        return !old.some(function (o) {
          return o.words === b.words && Math.abs(o.x - b.x) < 6 && Math.abs(o.y - b.y) < 6 && Math.abs(o.w - b.w) < b.w * 0.08 && Math.abs(o.h - b.h) < b.h * 0.08;
        });
      });
      var btn = $('#dzc-paperbox .dzc-paper');
      if (!btn || !changed.length) return;
      var k = btn.querySelector('canvas').clientWidth / after.frame.w;
      $('.dzc-rings', btn).innerHTML = changed
        .slice(0, 6)
        .map(function (b, i) {
          return (
            '<div class="ring" style="left:' + Math.round(b.x * k - 6) + 'px;top:' + Math.round(b.y * k - 6) + 'px;width:' + Math.round(b.w * k + 12) + 'px;height:' + Math.round(b.h * k + 12) + 'px"></div>' +
            (i === 0 ? '<div class="tag" style="left:' + Math.round(b.x * k - 6) + 'px;top:' + Math.max(0, Math.round(b.y * k - 26)) + 'px">Changed</div>' : '')
          );
        })
        .join('');
    });
  }

  function openBig() {
    var entry = current();
    if (!entry || !entry.svg) return;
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

  // --- picking sizes, and what they cost -------------------------------------------------

  /** A size picker in a message: tick several, then Done. */
  function askSizes(intro, picked, done) {
    var groups = {};
    L().SIZES.forEach(function (z) {
      (groups[z.group] = groups[z.group] || []).push(z);
    });
    var on = {};
    (picked || []).forEach(function (k) {
      on[k] = true;
    });
    var html = intro;
    ['Print', 'Banners', 'Online'].forEach(function (g) {
      html +=
        '<div class="dzc-group">' +
        g +
        '</div>' +
        chips(
          (groups[g] || []).map(function (z) {
            return { k: z.key, label: z.label, sub: z.dims, on: on[z.key] };
          }),
        );
    });
    html +=
      '<div class="dzc-group">Other</div>' +
      chips([
        { k: 'pack', label: 'Event pack', sub: 'every size, all matching', on: on.pack },
        { k: 'custom', label: 'Custom size', sub: 'your own size' },
      ]) +
      '<div class="row" style="margin-top:10px"><button type="button" class="btn primary small" data-done disabled>Done</button><span class="muted small" data-count></span></div>';
    var b = ai(html);
    if (view.mode === 'new') view.form.sizesBox = b;
    var custom = null;
    function count() {
      var n = Object.keys(on).filter(function (k) {
        return on[k];
      }).length;
      b.querySelector('[data-done]').disabled = !n;
      b.querySelector('[data-count]').textContent = on.pack ? 'Every size' : n ? n + (n === 1 ? ' size' : ' sizes') : 'Tick all you need';
    }
    $$('.chip', b).forEach(function (c) {
      c.onclick = function () {
        var k = c.dataset.k;
        if (k === 'custom' && !on.custom) {
          var w = Number(prompt('Width in millimetres (50 to 5000)', '1000'));
          var h = Number(prompt('Height in millimetres (50 to 5000)', '1000'));
          custom = L().sizeFor('custom', w, h);
          if (!custom) return ctx.toast(ERRORS.bad_size);
        }
        on[k] = !on[k];
        c.classList.toggle('on', on[k]);
        count();
      };
    });
    count();
    b.querySelector('[data-done]').onclick = function () {
      $$('button', b).forEach(function (x) {
        x.disabled = true;
      });
      if (view.form && view.form.sizesBox === b) view.form.sizesBox = null;
      var pack = Boolean(on.pack);
      var sizes = (pack ? L().PACK : Object.keys(on).filter(function (k) { return on[k] && k !== 'custom' && k !== 'pack'; }))
        .map(function (k) {
          return L().sizeFor(k);
        })
        .filter(Boolean);
      if (on.custom && custom) sizes.unshift(custom);
      me(
        esc(pack ? 'The event pack' : sizes.map(function (z) { return z.label; }).join(', ')),
        view.mode === 'new'
          ? {
              run: function (el) {
                el.remove();
                askSizes('Which sizes would you like?', (pack ? ['pack'] : sizes.map(function (z) { return z.key; })), done);
              },
            }
          : null,
      );
      done(sizes, pack);
    };
  }

  /** Dayli Designer explains what it costs, in credits. */
  function quote(sizes, pack, intro) {
    var p = prices();
    var c = window.DayliDesignCredits.downloadCost(sizes, p);
    var rows = pack
      ? '<div class="r"><span>Event pack: every size, all matching</span><b>' + esc(cr(p.pack)) + '</b></div>'
      : c.items
          .map(function (it, i) {
            return '<div class="r"><span>' + esc(it.label) + (i ? ' <span class="muted">(extra size)</span>' : '') + '</span><b>' + esc(cr(it.credits)) + '</b></div>';
          })
          .join('') + (c.items.length > 1 ? '<div class="r tot"><span>All ' + c.items.length + ' sizes</span><b>' + esc(cr(c.total)) + '</b></div>' : '');
    var b = ai(
      (intro || '') +
        '<div class="price">' +
        rows +
        '</div>' +
        (!pack && c.packIsBetter
          ? '<p>The <b>event pack</b> gives you every size, all matching, for <b>' + esc(cr(p.pack)) + '</b>, which is better value. <button type="button" class="linkish" data-pack>Switch to the event pack</button></p>'
          : '') +
        '<p class="muted small">You use credits only when you download. You have ' +
        esc(cr(balanceNow())) +
        '. <button type="button" class="linkish" data-buy-credits>Buy credits</button></p>',
    );
    b.querySelector('[data-buy-credits]').onclick = function () {
      buyCredits(0);
    };
    return b;
  }

  // --- a new design ------------------------------------------------------------------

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
        var events = (r[1] || []).filter(function (e) {
          return e.status !== 'cancelled';
        });
        view = {
          mode: 'new',
          settings: r[0],
          events: events,
          freeLeft: Math.max(0, (r[0].free_goes || 1) - ((r[3] && r[3].count) || 0)),
          query: query || {},
          purchases: [],
          busy: false,
          form: { id: uuid(), event: null, details: {}, sizes: [], pack: false, refs: [], thumbs: [], palette: [], look: '', notes: [], qr: true },
        };
        ctx.render(shell('New design'));
        showBalance();
        bindComposer();
        $('#dzc-paperbox').innerHTML = '<div class="dzc-empty dzc-start"><div>Your poster appears here</div></div>';
        var ev = null;
        events.forEach(function (e) {
          if (e.id === view.query.event) ev = e;
        });
        consultStart(ev);
      },
      function (err) {
        ctx.render(ctx.notice('error', esc(friendly(err))));
      },
    );
  }


  /** The words on the design (the event's own unless they change them). */
  function stepWords(then) {
    var e = view.form.event;
    var d = view.form.details;
    var field = function (k, label, ph, max) {
      return '<label class="field"><span>' + esc(label) + '</span><input type="text" data-w="' + k + '" maxlength="' + max + '" value="' + esc(d[k] || '') + '" placeholder="' + esc(ph ? (e ? ph : 'e.g. ' + ph) : '') + '" /></label>';
    };
    var b = ai(
      (e ? 'Here are the words. Leave a box empty to use the event’s own.' : 'Tell me the details for the poster.') +
        '<div class="dzc-form">' +
        field('headline', 'Main title (the biggest words)', e ? e.title : 'Quiz Night', 60) +
        field('when', 'When', e ? new Date(e.starts_at).toLocaleString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit', timeZone: e.timezone || 'Europe/London' }) : 'Thursday 11 December · 8pm', 120) +
        field('where', 'Where', e ? e.venue_name || '' : 'The Crown, Truro', 120) +
        field('price', 'Price', e ? (e.is_free ? 'Free entry' : '') : '£2 entry', 60) +
        field('extra', 'Extra line (optional)', 'Win a £50 bar tab', 120) +
        (e ? '' : '<label class="field"><span>QR code goes to (optional)</span><input type="url" data-w="qr_url" placeholder="https://" /></label>') +
        '<button type="button" class="btn primary small" data-done>Done</button></div>',
    );
    view.form.wordsBox = b;
    b.querySelector('[data-done]').onclick = function () {
      var out = {};
      $$('input[data-w]', b).forEach(function (i) {
        if (i.value.trim()) out[i.dataset.w] = i.value.trim();
      });
      if (!e && !out.headline) {
        var title = b.querySelector('input[data-w="headline"]');
        title.focus();
        title.classList.add('dzc-need');
        return ai('What’s it called? Type it in <b>Main title</b> above (the grey words are only examples), or just tell me about the event below.');
      }
      $$('input[data-w]', b).forEach(function (i) {
        i.disabled = true;
      });
      view.form.wordsBox = null;
      this.disabled = true;
      view.form.qr_url = out.qr_url || null;
      delete out.qr_url;
      view.form.details = out;
      me(esc(Object.keys(out).length ? Object.keys(out).map(function (k) { return out[k]; }).join(' · ') : 'Use the event’s words'), {
        run: function (el) {
          el.remove();
          stepWords(null);
        },
      });
      if (then) then();
    };
  }

  function stepSizes() {
    var e = view.form.event;
    askSizes(
      'Hi! I’ll design something for <b>' +
        esc(e ? e.title : view.form.details.headline || 'your event') +
        '</b>. What are we making? Tick everything you need.' +
        (e ? ' <button type="button" class="linkish" data-words>Change the words</button>' : ''),
      [],
      function (sizes, pack) {
        useSizes(sizes, pack);
        var b = quote(
          sizes,
          pack,
          (view.freeLeft ? 'Great choice. <b>Designing it is free</b>, with ' + esc(view.settings.chat_limit) + ' changes. ' : 'You’ve had your free design, so this one uses <b>' + esc(cr(prices().design)) + '</b> to make, with ' + esc(view.settings.chat_limit) + ' changes. ') +
            'To download ' +
            (sizes.length > 1 || pack ? 'them' : 'it') +
            ' without the SAMPLE mark:',
        );
        var sw = b.querySelector('[data-pack]');
        if (sw)
          sw.onclick = function () {
            sw.disabled = true;
            view.form.pack = true;
            me('The event pack');
            ai('Done: the event pack, every size, all matching, for ' + esc(cr(prices().pack)) + '.');
          };
        if (!view.form.styleAsked) stepStyle();
      },
    );
    view.form.sizesAsked = true;
    var w = $$('[data-words]').pop();
    if (w)
      w.onclick = function () {
        w.disabled = true;
        stepWords(null);
      };
  }

  /** The sizes they chose; the design is made at the dearest print size (the others from it). */
  function useSizes(sizes, pack) {
    view.form.sizes = sizes;
    view.form.pack = pack;
    var printed = sizes.filter(function (z) {
      return z.tier !== 'online';
    });
    var c = window.DayliDesignCredits.downloadCost(printed.length ? printed : sizes, prices());
    var mainKey = pack ? 'a4' : c.items[0].key;
    view.form.main =
      sizes.filter(function (z) {
        return z.key === mainKey;
      })[0] || sizes[0];
    emptyStage(view.form.main);
  }

  // --- Dayli Designer, a marketing and design expert, talks the design through ------------------

  /** Their words, safe, with **bold** kept. */
  function said(text) {
    return esc(text)
      .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
      .replace(/\n\n/g, '<br /><br />');
  }
  // The first thing asked: just what they picture on it (the date, prices and so on come next).
  // The steps, in order: the style, the details, their logos and colours, a design; then it's made.
  var STEPS_SAY = 'We’ll go step by step: **how it looks**, then **the details**, then **your logos and colours**, then **a design**, and then I’ll make it.';
  var SCHEME_WORDS = 'the colours from their picture';
  var PICTURE_HINT = 'e.g. bright and fun, a band on a stage, balloons…';
  /**
   * Every new design is made as an A4 poster first; the other sizes Dayli
   * Designer suggests are kept to add afterwards (made only when they ask,
   * so nobody pays to paint sizes no one uses).
   */
  function startSizes() {
    var f = view.form;
    var a4 = L().sizeFor('a4');
    var later = (f.suggested || [])
      .filter(function (k) {
        return k !== 'a4' && k !== 'custom';
      })
      .map(function (k) {
        return L().sizeFor(k);
      })
      .filter(Boolean);
    f.sizes = [a4].concat(later);
    f.pack = false;
    f.main = a4;
    emptyStage(a4);
  }
  function consultStart(ev) {
    var f = view.form;
    f.consult = true;
    f.chat = [];
    startSizes();
    var hello;
    if (ev) {
      f.event = ev;
      hello = 'Hi! I’m Dayli Designer. Let’s make a poster for **' + ev.title + '**.\n\n' + STEPS_SAY;
      f.chat.push({ role: 'assistant', text: hello });
      ai(said(hello));
      $('#dzc-in').placeholder = PICTURE_HINT;
      nextStep();
      return;
    }
    hello = 'Hi! I’m Dayli Designer. Let’s make a poster.\n\n' + STEPS_SAY;
    f.chat.push({ role: 'assistant', text: hello });
    ai(said(hello));
    $('#dzc-in').placeholder = PICTURE_HINT;
    if (view.events.length) eventChoices(true);
    nextStep();
  }
  /** Their Dayli events as buttons (or a new one). quiet: offered as a shortcut under the greeting. */
  function eventChoices(quiet) {
    var b = ai(
      (quiet ? '<span class="muted small">Or start from one of your events:</span>' : 'Your events:') +
        chips(
          view.events
            .slice(0, 8)
            .map(function (e) {
              return { k: e.id, label: e.title };
            })
            .concat([{ k: '', label: 'Something new' }]),
          'evs',
        ),
    );
    $$('.evs .chip', b).forEach(function (c) {
      c.onclick = function () {
        if (view.busy) return;
        $$('.evs .chip', b).forEach(function (x) {
          x.disabled = true;
        });
        c.classList.add('on');
        var e = view.events.filter(function (x) {
          return x.id === c.dataset.k;
        })[0];
        if (!e) {
          view.form.event = null;
          me('Something new');
          view.form.chat.push({ role: 'user', text: 'It’s a new event, not one on Dayli yet.' });
          nextStep();
          return;
        }
        view.form.event = e;
        consultTurn('It’s for ' + eventLabel(e) + '.');
      };
    });
  }
  /** Quick replies: tapping one says it. */
  function bindQuick(b) {
    $$('.qr .chip', b).forEach(function (c) {
      c.onclick = function () {
        if (view.busy) return;
        consultTurn(c.dataset.k);
      };
    });
  }
  function consultState() {
    var f = view.form;
    return {
      events: view.events.slice(0, 12).map(eventLabel),
      event: f.event ? eventLabel(f.event) : null,
      details: f.details,
      sizes: f.sizes.map(function (z) {
        return z.label;
      }),
      look: f.look,
      notes: f.notes,
      pictures: (f.pics || [])
        .filter(function (x) {
          return x.use;
        })
        .map(function (x) {
          return x.use === 'colours' ? 'a picture whose colours to use (not on the poster)' : x.use === 'style' ? 'a poster whose style to copy' : x.use === 'subject' ? 'their own photo, to turn into the artwork' : 'a picture to put on as it is (' + placeWords(x.place || {}) + ')';
        }),
      plan_shown: Boolean(f.planShown),
      steps_done: { words: Boolean(f.infoDone), branding: Boolean(f.brandingDone), taste: Boolean(f.tasteDone), colours: Boolean(f.coloursDone), design: Boolean(f.designDone) },
    };
  }
  /**
   * One turn of the conversation: what they said (or tapped), and Dayli Designer's
   * answer, with quick replies and whatever it wants to show (their events,
   * the size picker, add a picture, the plan). quiet: not shown as theirs.
   */
  function consultTurn(text, quiet) {
    var f = view.form;
    if (view.busy) {
      // Told while Dayli Designer is answering (a picture's answer): it hears it next.
      if (quiet) (f.queued = f.queued || []).push(text);
      return;
    }
    if (!quiet) me(esc(text));
    if (!quiet && f.picturesAsked && !f.brandingDone && (f.pics || []).length && brandingAnswered()) {
      f.brandingDone = true;
      if (f.brandBox) $$('[data-brand-done], [data-brand-skip]', f.brandBox).forEach(function (x) { x.disabled = true; });
    }
    f.chat.push({ role: 'user', text: text });
    var t = typing('');
    view.busy = true;
    invoke({ action: 'poster_consult', messages: f.chat, state: consultState() }).then(
      function (res) {
        t.remove();
        view.busy = false;
        f.details = Object.assign({}, f.details || {}, res.details || {});
        var waiting = (f.queued || []).splice(0);
        if (res.look) f.look = res.look;
        if (res.notes && res.notes.length) f.notes = res.notes;
        if (res.sizes && res.sizes.length) {
          f.suggested = res.sizes;
          startSizes();
        }
        var reply = res.reply || 'Got it.';
        f.chat.push({ role: 'assistant', text: reply });
        var b = ai(said(reply));
        if (waiting.length) return consultTurn(waiting.join(' '), true);
        // Every picture they added is answered: the branding is done (more can be added with + any time).
        if (f.picturesAsked && !f.brandingDone && (f.pics || []).length && brandingAnswered()) {
          f.brandingDone = true;
          if (f.brandBox)
            $$('[data-brand-done], [data-brand-skip]', f.brandBox).forEach(function (x) {
              x.disabled = true;
            });
        }
        if (res.make && f.planShown && f.sizes.length && f.infoDone && !needDetails()) return makeIt(f.makeBtn || b);
        nextStep(res);
      },
      function (err) {
        t.remove();
        view.busy = false;
        // Without Dayli Designer's help, the questions one by one.
        f.consult = false;
        ai('I’m having trouble thinking just now (' + esc(friendly(err)) + '), so let’s do it step by step.');
        if (!f.event && !f.details.headline) stepWords(stepSizes);
        else if (!f.sizes.length) stepSizes();
        else stepStyle();
      },
    );
  }
  /**
   * The steps, one after another: what goes on the poster, their branding,
   * the colours, a design; then the plan. After that, the chat shows the plan
   * again when Dayli Designer says so (or when its answer couldn't be read).
   */
  function nextStep(res) {
    var f = view.form;
    res = res || {};
    if (!f.tasteDone) {
      if (copyingStyle()) f.tasteDone = true;
      else {
        if (!f.tasteBox) describeCard();
        else bringBack(f.tasteBox);
        return;
      }
    }
    if (!f.infoDone) {
      if (!f.detailsBox) detailsForm();
      else bringBack(f.detailsBox);
      return;
    }
    if (!f.brandingDone) {
      if (!f.picturesAsked) {
        f.picturesAsked = true;
        pictureButton();
      } else bringBack(f.brandBox);
      return;
    }
    if (!f.coloursDone) {
      if (!f.coloursBox) coloursCard();
      else bringBack(f.coloursBox);
      return;
    }
    if (!f.designDone) {
      if (!f.designBox) designsCard();
      else bringBack(f.designBox);
      return;
    }
    if (res.widget === 'plan' || res.make || !res.reply) showPlan();
    else if (res.widget === 'event' && view.events.length) eventChoices();
  }
  /**
   * The step they still need to answer, moved down under the latest message:
   * after a chat it can be far up the page, and Dayli Designer's "the next
   * screen" would point at nothing they can see.
   */
  function bringBack(box) {
    var row = box && box.closest ? box.closest('.dzc-ai') : null;
    if (!row || !row.parentNode) return;
    $('#dzc-msgs').appendChild(row);
    scrollDown();
  }
  /** They've added a poster whose style to copy (so it's their style: no "Which do you prefer?"). */
  function copyingStyle() {
    return (view.form.pics || []).some(function (x) {
      return x.use === 'style';
    });
  }
  /** Still missing the essentials (a Dayli event has them all): the title, when and where. */
  function needDetails() {
    var f = view.form;
    if (f.event) return false;
    var d = f.details || {};
    return !(d.headline && d.when && d.where);
  }
  // A safety ceiling only: as many as they need, really.
  var MAX_POINTS = 30;
  var POINT_EG = ['10 local breweries', 'Live music', 'Street food', 'Meet the brewers'];
  /** Boxes for selling points, four to start and more as they need (up to 6 get a box each on the poster; more are set as a list). */
  function pointsFields(points) {
    var out = '';
    for (var i = 0; i < Math.max(4, points.length); i++) out += pointInput(points[i] || '', i);
    return (
      '<div class="field"><span>Highlights (optional: up to 6 get their own box; more are set as a list)</span><div class="dzc-points">' +
      out +
      '</div>' +
      (points.length < MAX_POINTS ? '<button type="button" class="dzc-more" data-more-h>+ Add another</button>' : '') +
      '</div>'
    );
  }
  function pointInput(v, i) {
    return '<input type="text" data-h maxlength="40" value="' + esc(v) + '" placeholder="' + (i < 4 ? 'e.g. ' + esc(POINT_EG[i]) : 'Another highlight') + '" />';
  }
  /** The "+ Add another" under the highlights: one more box each time. */
  function bindMorePoints(b, changed) {
    var more = b.querySelector('[data-more-h]');
    if (!more) return;
    more.onclick = function () {
      var boxes = b.querySelector('.dzc-points');
      var n = $$('input[data-h]', boxes).length;
      if (n >= MAX_POINTS) return;
      boxes.insertAdjacentHTML('beforeend', pointInput('', n));
      var added = $$('input[data-h]', boxes)[n];
      if (changed) {
        added.addEventListener('input', changed);
      }
      added.focus();
      if (n + 1 >= MAX_POINTS) more.remove();
    };
  }
  function lineupField(lines) {
    return (
      '<label class="field"><span>Line-up or list (optional: one per line, set as a list)</span><textarea data-lineup rows="3" placeholder="e.g. The Shadows 8pm&#10;Red Kites 9pm&#10;Mac &amp; the Jacks 10pm">' +
      esc(lines.join('\n')) +
      '</textarea></label>'
    );
  }
  function pointsFrom(box) {
    return $$('input[data-h]', box)
      .map(function (i) {
        return i.value.trim();
      })
      .filter(Boolean);
  }
  /**
   * The event's details in one short form (not one question at a time):
   * what Dayli Designer already took from the chat is filled in.
   */
  function detailsForm() {
    var f = view.form;
    var e = f.event;
    // From their Dayli event, when they picked one (what they said in the chat comes first).
    var fromEvent = e ? eventFields(e) : {};
    var d = Object.assign({}, fromEvent, f.details || {});
    var paid = d.price && !/free/i.test(d.price);
    var field = function (label, html) {
      return '<label class="field"><span>' + esc(label) + '</span>' + html + '</label>';
    };
    var b = ai(
      (e ? 'Here’s what goes on your poster, from your event.' : 'Here’s what goes on your poster.') +
        ' Edit anything, tap my ideas to add them, or add your own.' +
        '<div class="dzc-form dzc-details">' +
        field('Title', '<input type="text" data-f="headline" maxlength="60" value="' + esc(d.headline || '') + '" placeholder="e.g. House Party" />') +
        '<div class="dzc-two">' +
        field('Date', '<input type="date" data-f="date" value="' + esc(d.date || '') + '" />') +
        field('Start time', '<input type="time" data-f="time" value="' + esc(d.time || '') + '" />') +
        '</div>' +
        (d.when ? '<p class="muted small dzc-said">You said: ' + esc(d.when) + '</p>' : '') +
        field('Where', '<input type="text" data-f="where" maxlength="120" value="' + esc(d.where || '') + '" placeholder="e.g. 29 Wren Road, London" />') +
        '<div class="dzc-two">' +
        field('Entry', '<select data-f="entry"><option value="free"' + (paid ? '' : ' selected') + '>Free</option><option value="paid"' + (paid ? ' selected' : '') + '>Ticket price</option></select>') +
        field('Price', '<input type="text" data-f="price" maxlength="40" value="' + esc(paid ? d.price : '') + '" placeholder="e.g. £5"' + (paid ? '' : ' disabled') + ' />') +
        '</div>' +
        field('Offer (optional)', '<input type="text" data-f="offer" maxlength="60" value="' + esc(d.offer || '') + '" placeholder="e.g. 20% off if you book by 1 January" />') +
        pointsFields(pointsOf(d.highlights)) +
        lineupField(lineupOf(d.lineup)) +
        field('Extra line (optional)', '<input type="text" data-f="extra" maxlength="120" value="' + esc(d.extra || '') + '" placeholder="e.g. Bring a bottle" />') +
        '<label class="dzc-check"><input type="checkbox" data-f="qr"' + (f.qr === false ? '' : ' checked') + ' /> A QR code to book or find out more</label>' +
        '<div class="dzc-ideas" data-ideas><span class="muted small">Thinking of ideas to add…</span></div>' +
        '<p class="dzc-amount" data-amount></p>' +
        '<button type="button" class="btn primary small" data-done>Done</button></div>',
    );
    f.detailsBox = b;
    // How much goes on it: that decides which designs fit.
    var amount = function () {
      var n = infoCount(b);
      var level = levelForWords(n);
      b.querySelector('[data-amount]').innerHTML =
        'That’s <b>' + (level === 'light' ? 'a little info' : level === 'medium' ? 'some info' : 'lots of info') + '</b>: I’ll show designs with room for all of it.';
      return level;
    };
    $$('input, select, textarea', b).forEach(function (x) {
      x.addEventListener('input', amount);
      x.addEventListener('change', amount);
    });
    bindMorePoints(b, amount);
    amount();
    showIdeas(b, amount);
    var get = function (k) {
      return b.querySelector('[data-f="' + k + '"]');
    };
    get('entry').onchange = function () {
      get('price').disabled = this.value !== 'paid';
      if (this.value === 'paid') get('price').focus();
    };
    b.querySelector('[data-done]').onclick = function () {
      var title = get('headline').value.trim();
      var when = whenText(get('date').value, get('time').value) || (get('date').value ? '' : d.when || '');
      var where = get('where').value.trim();
      var missing = [!title && 'the title', !when && 'the date', !where && 'where it is'].filter(Boolean);
      if (missing.length) {
        [['headline', !title], ['date', !when], ['where', !where]].forEach(function (x) {
          get(x[0]).classList.toggle('dzc-need', Boolean(x[1]));
        });
        return ctx.toast('Add ' + missing.join(' and ') + '.');
      }
      var price = get('entry').value === 'paid' ? get('price').value.trim() || 'Tickets' : 'Free';
      var extra = get('extra').value.trim();
      var offer = get('offer').value.trim();
      var points = pointsFrom(b);
      var lineup = lineupOf(b.querySelector('[data-lineup]').value);
      f.level = amount();
      f.qr = get('qr').checked;
      $$('input, select, button', b).forEach(function (x) {
        x.disabled = true;
      });
      f.detailsBox = null;
      f.infoDone = true;
      f.details = Object.assign({}, f.details, { headline: title, when: when, where: where, price: price, offer: offer, highlights: points.join(' | '), lineup: lineup.join(' | '), extra: extra });
      var summary = [title, when, where, price, offer, points.join(', '), lineup.join(', '), extra].filter(Boolean).join(' · ');
      me(esc(summary));
      consultTurn(
        'The details: title “' +
          title +
          '”, ' +
          when +
          ', at ' +
          where +
          ', ' +
          price +
          (offer ? ', offer “' + offer + '”' : '') +
          (points.length ? ', highlights: ' + points.join(', ') : '') +
          (lineup.length ? ', a list to set: ' + lineup.join(', ') : '') +
          (extra ? ', extra line “' + extra + '”' : '') +
          '.',
        true,
      );
    };
  }

  /** A Dayli event's details for the form: title, date and time (in its own time zone), place, price. */
  function eventFields(e) {
    var out = { headline: e.title || '', where: e.venue_name || '' };
    if (e.starts_at) {
      try {
        var parts = new Intl.DateTimeFormat('en-GB', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: e.timezone || 'Europe/London' }).formatToParts(new Date(e.starts_at));
        var get = function (t) {
          return (parts.filter(function (p) { return p.type === t; })[0] || {}).value || '';
        };
        out.date = get('year') + '-' + get('month') + '-' + get('day');
        out.time = (get('hour') === '24' ? '00' : get('hour')) + ':' + get('minute');
      } catch (err) {
        /* leave the date for them */
      }
    }
    if (e.is_free) out.price = 'Free';
    else if (e.price_from_pence) {
      var cur = String(e.currency || 'gbp').toLowerCase();
      var sign = { gbp: '£', eur: '€', usd: '$' }[cur];
      out.price = (sign || cur.toUpperCase() + ' ') + (e.price_from_pence % 100 ? (e.price_from_pence / 100).toFixed(2) : e.price_from_pence / 100);
    }
    return out;
  }
  /** How many things go on the poster: the title, when, where and price, each selling point, the offer and the extra line. */
  function infoCount(box) {
    var val = function (k) {
      var x = box.querySelector('[data-f="' + k + '"]');
      return x && !x.disabled ? x.value.trim() : '';
    };
    var list = box.querySelector('[data-lineup]');
    // A list's lines are short: two count as one thing.
    return (
      ['headline', 'date', 'where'].filter(val).length +
      (box.querySelector('[data-f="entry"]').value === 'paid' ? 1 : 0) +
      pointsFrom(box).length +
      (val('offer') ? 1 : 0) +
      (val('extra') ? 1 : 0) +
      Math.ceil((list ? lineupOf(list.value).length : 0) / 2)
    );
  }
  /**
   * Dayli Designer's ideas for the words, as chips to tap into the form
   * (selling points into the highlight boxes, an offer, an extra line), and
   * two palettes for the colours step, kept for later.
   */
  function showIdeas(b, changed) {
    var f = view.form;
    var box = b.querySelector('[data-ideas]');
    var said = f.chat
      .filter(function (m) {
        return m.role === 'user';
      })
      .map(function (m) {
        return m.text;
      });
    invoke({ action: 'poster_ideas', state: { event: f.event ? eventLabel(f.event) : '', details: f.details, notes: f.notes, said: said.slice(-6) } }).then(
      function (res) {
        f.ideas = res || {};
        var chipsHtml = (f.ideas.highlights || [])
          .map(function (h) {
            return '<button type="button" class="chip" data-idea="h" data-v="' + esc(h) + '">+ ' + esc(h) + '</button>';
          })
          .concat(f.ideas.offer ? ['<button type="button" class="chip" data-idea="offer" data-v="' + esc(f.ideas.offer) + '">+ Offer: ' + esc(f.ideas.offer) + '</button>'] : [])
          .concat(f.ideas.extra ? ['<button type="button" class="chip" data-idea="extra" data-v="' + esc(f.ideas.extra) + '">+ ' + esc(f.ideas.extra) + '</button>'] : []);
        if (!chipsHtml.length) return box.remove();
        box.innerHTML = '<span class="dzc-ideas-h">My ideas: tap to add</span><div class="chips">' + chipsHtml.join('') + '</div>';
        $$('[data-idea]', box).forEach(function (c) {
          c.onclick = function () {
            if (c.disabled) return;
            var v = c.dataset.v;
            if (c.dataset.idea === 'h') {
              var inputs = $$('input[data-h]', b);
              var same = inputs.filter(function (i) { return i.value.trim() === v; })[0];
              if (same) same.value = '';
              else {
                var empty = inputs.filter(function (i) { return !i.value.trim(); })[0];
                if (!empty && inputs.length < MAX_POINTS) {
                  b.querySelector('.dzc-points').insertAdjacentHTML('beforeend', pointInput('', inputs.length));
                  empty = $$('input[data-h]', b)[inputs.length];
                  empty.addEventListener('input', changed);
                }
                if (!empty) return ctx.toast('That’s a lot of highlights: clear one first.');
                empty.value = v;
              }
            } else {
              var input = b.querySelector('[data-f="' + c.dataset.idea + '"]');
              input.value = input.value.trim() === v ? '' : v;
            }
            var on = c.dataset.idea === 'h' ? $$('input[data-h]', b).some(function (i) { return i.value.trim() === v; }) : b.querySelector('[data-f="' + c.dataset.idea + '"]').value.trim() === v;
            c.classList.toggle('on', on);
            c.textContent = (on ? '✓ ' : '+ ') + (c.dataset.idea === 'offer' ? 'Offer: ' : '') + v;
            changed();
          };
        });
      },
      function () {
        f.ideas = {};
        box.remove();
      },
    );
  }

  /** Every picture they added has been uploaded and they've said how to use it. */
  function brandingAnswered() {
    return !(view.form.pics || []).some(function (x) {
      return !x.ready || !x.use || (x.use === 'asis' && !x.place);
    });
  }
  /** Two places to add pictures in the chat: their logos (put on as they are) and a colour scheme (its colours used). */
  function pictureButton() {
    var f = view.form;
    var box = function (kind, title, sub) {
      return (
        '<div class="dzc-drop" data-drop="' + kind + '"><div class="dzc-drop-pics" data-pics></div><button type="button" class="dzc-drop-add" data-pic aria-label="' + esc(title) + '"><span class="dzc-drop-plus" aria-hidden="true">+</span><b>' + esc(title) + '</b><small>' + esc(sub) + '</small></button></div>'
      );
    };
    var b = ai(
      'Got any branding? Add your logos and I’ll put each one where you say. Add a colour scheme (a past flyer, your website, anything in your colours) and I’ll use its colours. Then tap Done.' +
        box('asis', 'Add your logos', 'Your logo, sponsors’ logos or a photo, put on as it is. Tap here or drop it in.') +
        box('colours', 'Add a colour scheme', 'A picture in your colours. It won’t be on the poster. Tap here or drop it in.') +
        '<div class="row" style="margin-top:8px;flex-wrap:wrap;gap:8px"><button type="button" class="btn primary small" data-brand-done>Done</button><button type="button" class="btn small" data-brand-skip>Skip: I don’t have any</button></div>',
    );
    f.brandBox = b;
    var finishHtml = function (html) {
      if (!brandingAnswered()) return ctx.toast('Tell me where each logo goes first.');
      $$('[data-brand-done], [data-brand-skip]', b).forEach(function (x) {
        x.disabled = true;
      });
      f.brandingDone = true;
      me(html);
      nextStep();
    };
    var finish = function (said) {
      finishHtml(esc(said));
    };
    b.querySelector('[data-brand-done]').onclick = function () {
      var logos = (f.pics || []).filter(function (x) {
        return x.use === 'asis';
      });
      var scheme = (f.pics || []).some(function (x) {
        return x.use === 'colours';
      });
      if (!logos.length && !scheme) return finish('No branding');
      finishHtml(
        (logos.length ? '<div class="small">' + (logos.length === 1 ? 'My logo' : 'My logos') + '</div><div class="dzc-done-pics">' + logos.map(function (x) { return '<img class="dzc-thumb" src="' + esc(x.url) + '" alt="Your logo" />'; }).join('') + '</div>' : '') +
          (scheme && (f.palette || []).length ? '<div class="small">My colours</div>' + swatchRow(f.palette) : ''),
      );
    };
    b.querySelector('[data-brand-skip]').onclick = function () {
      finish('No branding');
    };
    $$('[data-drop]', b).forEach(function (drop) {
      var kind = drop.dataset.drop;
      drop.querySelector('[data-pic]').onclick = function () {
        if (f.brandingDone) return;
        f.dropKind = kind;
        $('#dzc-file').click();
      };
      drop.ondragover = function (e) {
        e.preventDefault();
        drop.classList.add('over');
      };
      drop.ondragleave = function () {
        drop.classList.remove('over');
      };
      drop.ondrop = function (e) {
        e.preventDefault();
        drop.classList.remove('over');
        var files = Array.prototype.filter.call((e.dataTransfer && e.dataTransfer.files) || [], function (x) {
          return /^image\//.test(x.type);
        });
        if (files.length) addSamples(files, kind);
      };
    });
    bindQuick(b);
  }
  /** Here's the plan: everything it'll be made from, to confirm. */
  function showPlan() {
    var f = view.form;
    var d = f.details || {};
    var e = f.event;
    var row = function (label, value) {
      return value ? '<div class="r"><span>' + esc(label) + '</span><b>' + esc(value) + '</b></div>' : '';
    };
    var pics = (f.pics || []).filter(function (x) {
      return x.use;
    });
    // Copying a poster's style: its layout unless they picked one of the designs.
    var copying = pics.some(function (x) {
      return x.use === 'style';
    });
    var b = ai(
      '<div class="dzc-plan"><div class="dzc-plan-h">Here’s the plan</div>' +
        row('Title', d.headline || (e && e.title)) +
        row('When', d.when || (e && eventLabel(e).split(', ').slice(1, 2)[0])) +
        row('Where', d.where || (e && e.venue_name)) +
        row('Price', d.price) +
        row('Offer', d.offer) +
        row('Highlights', pointsOf(d.highlights).join(', ')) +
        row('Line-up', lineupOf(d.lineup).join(', ')) +
        row('Extra line', d.extra) +
        row('Style', f.look) +
        (f.palette && f.palette.length ? '<div class="r"><span>Colours</span><b>' + swatchRow(f.palette) + '</b></div>' : '') +
        row('Design', f.designName || (copying ? 'Like your poster' : '')) +
        row(
          'Pictures',
          pics
            .map(function (x) {
              return x.use === 'colours' ? 'use its colours' : x.use === 'style' ? 'copy a poster’s style' : x.use === 'subject' ? 'your photo as the artwork' : placeWords(x.place || {});
            })
            .join('; '),
        ) +
        row('Making', 'An A4 poster') +
        row(
          'Add after',
          f.sizes
            .slice(1)
            .map(function (z) {
              return z.label;
            })
            .join(', '),
        ) +
        row('To download the A4', cr(window.DayliDesignCredits.downloadCost([f.main], prices()).total) + ' (no SAMPLE mark)') +
        (f.notes.length ? '<ul class="dzc-plan-notes">' + f.notes.map(function (n) { return '<li>' + esc(n) + '</li>'; }).join('') + '</ul>' : '') +
        '</div><div class="row" style="margin-top:10px;flex-wrap:wrap;gap:8px"><button type="button" class="btn primary" data-make>Make my A4 poster' +
        (view.freeLeft ? ' · free' : ' · ' + esc(cr(prices().design))) +
        '</button><button type="button" class="btn" data-change>Change something</button></div>',
    );
    f.planShown = true;
    f.makeBtn = b.querySelector('[data-make]');
    f.makeBtn.onclick = function () {
      makeIt(this);
    };
    b.querySelector('[data-change]').onclick = function () {
      var q = 'Sure: what would you like to change?';
      f.chat.push({ role: 'assistant', text: q });
      ai(said(q));
      $('#dzc-in').focus();
    };
  }

  // --- "Which do you prefer?": real posters in pairs --------------------------------

  var T = function () {
    return window.DayliTaste;
  };
  var examplesP = null;
  function examplesList() {
    if (!examplesP) {
      examplesP = invoke({ action: 'poster_examples' }).then(
        function (res) {
          return (res && res.examples) || [];
        },
        function (err) {
          examplesP = null;
          throw err;
        },
      );
    }
    return examplesP;
  }
  /** One example poster to tap, with its credit (the licence asks for it), linked to where it's from. */
  function exampleCard(e) {
    var credit = esc(e.credit || '');
    return (
      '<figure class="dzc-ex"><button type="button" data-pick="' + esc(e.id) + '" aria-label="I prefer this one"><img src="' + esc(e.image) + '" alt="' + esc(e.title || 'A poster') + '" /></button>' +
      '<figcaption>' + (e.page_url ? '<a href="' + esc(e.page_url) + '" target="_blank" rel="noopener">' + credit + '</a>' : credit) + '</figcaption></figure>'
    );
  }
  /**
   * The first step: they describe in their own words how they want the
   * poster to look (typed in the box below). Not sure? They can pick a feel
   * and their favourite real posters instead (tasteCard).
   */
  function describeCard() {
    var f = view.form;
    var b = ai(
      said('**Describe how you want your poster to look**: the feel, the colours, what’s in the picture. For example: “bright and fun, a band on a stage with people dancing, balloons”.') +
        '<div><button type="button" class="dzc-more" data-describe-unsure>Not sure: show me some posters</button></div>',
    );
    f.tasteBox = b;
    f.describing = true;
    stepAt('taste', b);
    $('#dzc-in').placeholder = PICTURE_HINT;
    var unsure = b.querySelector('[data-describe-unsure]');
    unsure.onclick = function () {
      if (f.tasteDone || view.busy) return;
      unsure.parentNode.removeChild(unsure);
      f.describing = false;
      f.tasteBox = null;
      tasteCard();
    };
  }
  /** What they typed while "Describe how you want your poster to look" was asked: their look. */
  function describedLook(text) {
    var f = view.form;
    if (!f.describing || f.tasteDone) return;
    f.describing = false;
    f.tasteDone = true;
    f.look = text;
    f.lookFromTaste = true;
    if (f.tasteBox)
      $$('[data-describe-unsure]', f.tasteBox).forEach(function (x) {
        x.parentNode.removeChild(x);
      });
    f.tasteBox = null;
  }
  /**
   * How should it feel, then which do you prefer? They tap a feel (playful,
   * gritty, elegant…) or "Not sure", then pick their favourite of two real
   * posters (free to show, with their credit), five times: the pairs come
   * from design-taste.js. Dayli Designer then looks at the posters they
   * picked and says the vibe they share, for the colours, the design and
   * the painter.
   */
  function tasteCard() {
    var f = view.form;
    var b = ai(
      'How should your poster feel? Tap one, then pick your favourite of a few real posters so I can see the look you like.' +
        '<div class="dzc-taste" data-taste><div class="dzc-feels">' +
        T()
          .FEELS.map(function (x) {
            return '<button type="button" class="dzc-feel" data-feel="' + x[0] + '">' + esc(x[1]) + '</button>';
          })
          .join('') +
        '<button type="button" class="dzc-feel" data-feel="">Not sure: show me</button></div></div>' +
        '<button type="button" class="dzc-more" data-taste-skip>Skip this</button>',
    );
    f.tasteBox = b;
    stepAt('taste', b);
    var box = b.querySelector('[data-taste]');
    var skip = b.querySelector('[data-taste-skip]');
    var feelLabel = function (k) {
      var x = T().FEELS.filter(function (y) {
        return y[0] === k;
      })[0];
      return x ? x[1] : '';
    };
    var finish = function (taste) {
      if (f.tasteDone) return;
      f.tasteDone = true;
      f.tasteBox = null;
      if (skip.parentNode) skip.remove();
      if (taste && taste.summary) {
        f.taste = taste;
        if (!f.look && taste.look) {
          f.look = taste.look;
          f.lookFromTaste = true;
        }
        ai(said(taste.summary) + ' I’ll suggest colours and designs to match, and paint your poster with that feel.');
      } else if (taste) ai('I couldn’t work out what your picks have in common just now, so I’ll go by the event.');
      nextStep();
    };
    skip.onclick = function () {
      box.innerHTML = '';
      me('Skip');
      finish(null);
    };
    var play = function (feel) {
      box.innerHTML = '<span class="muted small">Finding posters…</span>';
      examplesList().then(
        function (list) {
          if (f.tasteDone) return;
          if (list.length < T().ROUNDS * 2) {
            var word = feelLabel(feel).toLowerCase();
            return finish(feel ? { summary: 'You want it to feel ' + word + '.', vibe: word, look: '', style: '', colour: 'any', amount: 'any' } : null);
          }
          var game = T().start(list, { feel: feel, category: (f.event && f.event.category) || '' });
          var show = function () {
            var two = T().next(game);
            box.innerHTML = '<div class="dzc-taste-n">' + (game.round + 1) + ' of ' + T().ROUNDS + ' · <button type="button" class="dzc-back" data-feel-back>Change the feel</button></div>' + (two.length > 2 ? '<div class="dzc-taste-h">Which one feels most like your event?</div>' : '') + '<div class="dzc-pair">' + two.map(exampleCard).join('') + '</div>';
            box.querySelector('[data-feel-back]').onclick = function () {
              goBack('taste');
            };
            $$('[data-pick]', box).forEach(function (btn) {
              btn.onclick = function () {
                if (f.tasteDone) return;
                var win = two.filter(function (e) {
                  return e.id === btn.dataset.pick;
                })[0];
                if (!win) return;
                if (
                  !T().pick(
                    game,
                    win,
                    two.filter(function (e) {
                      return e !== win;
                    }),
                  )
                )
                  return show();
                box.innerHTML = '<span class="muted small">Looking at the posters you picked…</span>';
                if (skip.parentNode) skip.remove();
                invoke({ action: 'poster_taste', chosen: game.chosen, passed: game.passed, feel: game.feel, state: { event: f.event ? eventLabel(f.event) : '', details: f.details } }).then(
                  function (taste) {
                    box.innerHTML = '';
                    finish(taste);
                  },
                  function () {
                    box.innerHTML = '';
                    finish({});
                  },
                );
              };
            });
          };
          show();
        },
        function () {
          box.innerHTML = '';
          finish(null);
        },
      );
    };
    $$('[data-feel]', box).forEach(function (chip) {
      chip.onclick = function () {
        if (f.tasteDone) return;
        var feel = chip.dataset.feel;
        me(feel ? esc(feelLabel(feel)) : 'Not sure', {
          label: 'Change',
          run: function () {
            goBack('taste');
          },
        });
        f.feel = feel;
        play(feel);
      };
    });
  }

  // Palettes for when Dayli Designer's own ideas aren't there.
  var BRIGHT = ['#1fa2ff', '#ffcf3a', '#ff5a36', '#2ec27e', '#8e5cff'];
  var MUTED = ['#f3e6cc', '#22313f', '#c27c3a', '#8a3b2e', '#6d7f6a'];
  function swatchRow(pal) {
    return '<span class="dzc-sw">' + pal.map(function (c) { return '<i style="background:' + esc(c) + '"></i>'; }).join('') + '</span>';
  }
  /**
   * The colours: their branding's (read from what they added), bright, soft
   * and muted (Dayli Designer's for the event), their own, or Dayli's choice.
   */
  function coloursCard() {
    var f = view.form;
    var ideas = f.ideas || {};
    var brand = f.brand || [];
    var opts = [];
    if (brand.length >= 2) opts.push({ k: 'brand', name: 'Your branding', hint: 'The colours from what you added', pal: brand, words: 'their branding colours' });
    opts.push({ k: 'bright', name: 'Bright and colourful', hint: 'Big, bold colours that pop from across a room', pal: (ideas.bright || []).length >= 3 ? ideas.bright : BRIGHT, words: 'bright and colourful' });
    opts.push({ k: 'muted', name: 'Soft and muted', hint: 'Softer, classic colours', pal: (ideas.muted || []).length >= 3 ? ideas.muted : MUTED, words: 'soft and muted' });
    opts.push({ k: 'own', name: 'My own colours', hint: 'Pick them', pal: null, words: 'their own colours' });
    opts.push({ k: 'dayli', name: 'Let Dayli choose', hint: 'Colours to suit the event', pal: [], words: '' });
    var taste = f.taste || {};
    var pick = opts[0].k === 'brand' ? 'brand' : taste.colour === 'bright' ? 'bright' : taste.colour === 'muted' || taste.colour === 'dark' ? 'muted' : opts[0].k;
    var own = (brand.length >= 3 ? brand : opts[0].pal || BRIGHT).slice(0, 4);
    while (own.length < 3) own.push('#ffffff');
    var b = ai(
      (brand.length >= 2
        ? 'Pick your colours. The first set is from your branding.'
        : taste.colour && taste.colour !== 'any'
          ? 'Pick your colours. I’ve suggested the set that matches the posters you picked.'
          : 'Pick your colours.') +
        '<div class="dzc-colours">' +
        opts
          .map(function (o, i) {
            return (
              '<button type="button" class="dzc-opt' + (o.k === pick ? ' on' : '') + '" data-c="' + o.k + '" aria-pressed="' + (o.k === pick) + '">' +
              '<span class="dzc-opt-h"><span class="dzc-rd"></span><b>' + esc(o.name) + '</b>' + (o.k === pick ? '<i>Suggested</i>' : '') + '</span>' +
              '<small>' + esc(o.hint) + '</small>' +
              (o.pal && o.pal.length ? swatchRow(o.pal) : '') +
              (o.k === 'own' ? '<span class="dzc-own">' + own.map(function (c, j) { return '<input type="color" data-own="' + j + '" value="' + esc(c) + '" aria-label="Colour ' + (j + 1) + '" />'; }).join('') + '</span>' : '') +
              '</button>'
            );
          })
          .join('') +
        '</div><button type="button" class="btn primary small" data-colours>Use these colours</button>',
    );
    f.coloursBox = b;
    stepAt('colours', b);
    var choose = function (k) {
      pick = k;
      $$('.dzc-opt', b).forEach(function (x) {
        x.classList.toggle('on', x.dataset.c === k);
        x.setAttribute('aria-pressed', String(x.dataset.c === k));
      });
    };
    $$('.dzc-opt', b).forEach(function (x) {
      x.onclick = function () {
        if (!f.coloursDone) choose(x.dataset.c);
      };
    });
    $$('input[data-own]', b).forEach(function (x) {
      x.addEventListener('input', function () {
        choose('own');
      });
      x.addEventListener('click', function (ev) {
        ev.stopPropagation();
        choose('own');
      });
    });
    b.querySelector('[data-colours]').onclick = function () {
      var o = opts.filter(function (x) {
        return x.k === pick;
      })[0];
      f.palette =
        pick === 'own'
          ? $$('input[data-own]', b).map(function (x) {
              return x.value.toLowerCase();
            })
          : (o.pal || []).slice(0, 6);
      f.colourWords = o.words;
      f.coloursDone = true;
      f.coloursBox = null;
      $$('button, input', b).forEach(function (x) {
        x.disabled = true;
      });
      me(esc(o.name) + (f.palette.length ? ' ' + swatchRow(f.palette) : ''), {
        label: 'Change',
        run: function () {
          goBack('colours');
        },
      });
      nextStep();
    };
  }

  /**
   * A design: eight from the layout library that fit what goes on the poster
   * (each drawn as it will be for it: a box per selling point, their logos in
   * its logo strip), picked by Dayli Designer for the event and drawn in their
   * colours, its choice first. "More like this" swaps in the closest ones to
   * the design they've tapped. Copying a sample's style follows the sample's
   * own layout, so that's a choice too.
   */
  function designsCard() {
    var f = view.form;
    var pics = (f.pics || []).filter(function (x) {
      return x.use;
    });
    // A poster to copy the style of: its own layout is a choice too (first, and chosen).
    var sample = pics.filter(function (x) {
      return x.use === 'style';
    })[0];
    var b = ai(
      (sample
        ? 'Keep your poster’s layout, or pick one of these 8 designs in its style.'
        : 'Here are 8 designs with room for everything on your poster, in your colours' + (f.taste ? ', picked to suit the style you like.' : '.')) +
        '<div class="dzc-designs" data-designs></div>',
    );
    f.designBox = b;
    stepAt('design', b);
    var box = b.querySelector('[data-designs]');
    var state = {
      event: f.event ? eventLabel(f.event) + (f.event.category ? ' (' + String(f.event.category).replace(/_/g, ' ') + ')' : '') : '',
      details: f.details || {},
      look: f.look,
      notes: f.notes,
      level: f.level || 'medium',
      colours: f.colourWords || '',
      taste: f.taste ? ((f.taste.vibe ? 'The feel: ' + f.taste.vibe + '. ' : '') + f.taste.summary + ' ' + f.taste.style).trim() : '',
      photo: pics.some(function (x) { return x.use === 'subject'; }),
      logo: pics.some(function (x) { return x.use === 'asis' && x.place && x.place.role === 'logo'; }),
      logos: pics.filter(function (x) { return x.use === 'asis' && x.place && (x.place.role === 'logo' || x.place.role === 'sponsor'); }).length,
    };
    var waiting = function () {
      var w = '';
      for (var i = 0; i < 8; i++) w += '<span class="dzc-lay-t wait"></span>';
      return '<div class="dzc-lay-g">' + w + '</div>';
    };
    box.innerHTML = waiting();
    var done = function (list) {
      f.designDone = true;
      f.designBox = null;
      if (!list.length) {
        f.layoutId = null;
        ai('I couldn’t fetch the designs just now, so I’ll lay it out myself.');
        return showPlan();
      }
      showPlan();
    };
    var seen = [];
    var top = '';
    var draw = window.DayliLayoutSketch;
    var line = function (l) {
      if (!l) return '';
      return (l.id === 'sample' ? 'Like your poster' : l.id === top ? 'I’d go with this one' : esc(l.name)) + (l.why ? ': ' + esc(l.why) : '') + '.';
    };
    var show = function (list) {
      list.forEach(function (l) {
        if (seen.indexOf(l.id) < 0) seen.push(l.id);
      });
      var pick = function (id) {
        return list.filter(function (l) { return l.id === id; })[0];
      };
      box.innerHTML =
        '<p class="dzc-why" data-why>' + line(pick(f.layoutId) || list[0]) + '</p>' +
        '<div class="dzc-lay-g">' +
        list
          .map(function (l) {
            var on = l.id === f.layoutId;
            return (
              '<button type="button" class="dzc-lay-t' + (on ? ' on' : '') + '" data-id="' + esc(l.id) + '" aria-pressed="' + on + '" title="' + esc(l.name) + '">' +
              (l.url ? '<img class="dzc-lay-img" src="' + esc(l.url) + '" alt="" />' : draw.sketch(f.palette && f.palette.length ? draw.recolour(l, f.palette) : l, 'des' + l.id)) +
              '<b>' + esc(l.name) + '</b>' +
              (l.id === 'sample' ? '<i>Your poster</i>' : l.id === top && !sample ? '<i>Suggested</i>' : '') +
              '</button>'
            );
          })
          .join('') +
        '</div><div class="dzc-des-act"><button type="button" class="btn primary small" data-use>Use this design</button>' +
        '<button type="button" class="btn small" data-more' + (f.layoutId === 'sample' ? ' disabled' : '') + '>More like this</button></div>';
      var more = box.querySelector('[data-more]');
      $$('.dzc-lay-t', box).forEach(function (t) {
        t.onclick = function () {
          if (f.designDone || view.busy) return;
          f.layoutId = t.dataset.id;
          $$('.dzc-lay-t', box).forEach(function (x) {
            x.classList.toggle('on', x === t);
            x.setAttribute('aria-pressed', String(x === t));
          });
          box.querySelector('[data-why]').innerHTML = line(pick(t.dataset.id));
          more.disabled = t.dataset.id === 'sample';
        };
      });
      box.querySelector('[data-use]').onclick = function () {
        var l = pick(f.layoutId);
        f.designName = l ? l.name : '';
        // Like their poster: the sample's own layout (no library design).
        if (f.layoutId === 'sample') f.layoutId = null;
        this.disabled = true;
        more.disabled = true;
        me('This design: ' + esc(f.designName));
        done(list);
      };
      // The closest designs to the one they've tapped, that still fit; it stays first and chosen.
      more.onclick = function () {
        if (f.designDone || view.busy || !f.layoutId || f.layoutId === 'sample') return;
        var liked = f.layoutId;
        more.disabled = true;
        invoke({ action: 'poster_layouts', state: state, like: liked, shown: seen }).then(
          function (res) {
            var next = (res && res.layouts) || [];
            if (next.length < 2) {
              more.disabled = false;
              return ctx.toast('That’s all the designs like this one.');
            }
            show((sample ? [list[0]] : []).concat(next));
          },
          function () {
            more.disabled = false;
            ctx.toast('Couldn’t fetch more just now. Try again.');
          },
        );
      };
    };
    invoke({ action: 'poster_layouts', state: state }).then(
      function (res) {
        var list = (res && res.layouts) || [];
        top = (res && res.top) || (list[0] && list[0].id);
        if (!list.length) return done([]);
        if (sample) list = [{ id: 'sample', name: 'Like your poster', why: 'its own layout, with your words', url: sample.url }].concat(list);
        f.layoutId = sample ? 'sample' : top;
        show(list);
      },
      function () {
        done([]);
      },
    );
  }

  function stepStyle() {
    view.form.styleAsked = true;
    var b = ai(
      'Tap <b>+</b> below to add a picture: a poster whose style you like, or a logo or photo to put on it. I’ll ask how to use each one. Or pick a look:' +
        chips(
          LOOKS.map(function (l) {
            return { k: l, label: l };
          }),
          'looks',
        ) +
        '<p class="muted small">Anything else? Just type it below: colours, the feel, an extra line.</p>' +
        '<button type="button" class="btn primary" data-make>Make my poster' +
        (view.freeLeft ? '' : ' · ' + esc(cr(prices().design))) +
        '</button>',
    );
    $$('.looks .chip', b).forEach(function (c) {
      c.onclick = function () {
        var was = view.form.look === c.dataset.k;
        view.form.look = was ? '' : c.dataset.k;
        $$('.looks .chip', b).forEach(function (x) {
          x.classList.toggle('on', x.dataset.k === view.form.look);
        });
      };
    });
    view.form.makeBtn = b.querySelector('[data-make]');
    b.querySelector('[data-make]').onclick = function () {
      makeIt(this);
    };
  }

  /**
   * Setting up: Dayli Designer reads what they typed (the title, when, where,
   * price, sizes, anything else, or "make it"), fills in what it can, and the
   * chat carries on from the next thing it still needs.
   */
  function intake(text) {
    var f = view.form;
    var row = me(esc(text), {
      label: 'Remove',
      run: function (el) {
        el.remove();
        f.notes = f.notes.filter(function (t) {
          return t !== row.dataset.note;
        });
      },
    });
    var t = typing('');
    view.busy = true;
    invoke({
      action: 'poster_intake',
      message: text,
      state: {
        event: f.event ? f.event.title : '',
        details: f.details,
        sizes: f.sizes.map(function (z) {
          return z.key;
        }),
        has_sample: f.refs.length > 0,
      },
    }).then(
      function (res) {
        t.remove();
        view.busy = false;
        var d = res.details || {};
        // A pending words form gets what they said; otherwise it's kept for the poster.
        var box = f.wordsBox;
        Object.keys(d).forEach(function (k) {
          if (box) {
            var input = box.querySelector('input[data-w="' + k + '"]');
            if (input) input.value = d[k];
          } else f.details[k] = d[k];
        });
        if (res.note) {
          f.notes.push(res.note);
          row.dataset.note = res.note;
        }
        ai(esc(res.ack || 'Got it.'));
        if (box && (d.headline || f.event)) box.querySelector('[data-done]').click();
        // Sizes they named: ticked, and that question answered.
        var sizesBox = f.sizesBox;
        if (sizesBox && res.sizes && res.sizes.length && !f.sizes.length) {
          res.sizes.forEach(function (k) {
            var chip = sizesBox.querySelector('.chip[data-k="' + k + '"]');
            if (chip && !chip.classList.contains('on')) chip.click();
          });
          var done = sizesBox.querySelector('[data-done]');
          if (done && !done.disabled) done.click();
        }
        carryOn(res.make);
      },
      function (err) {
        t.remove();
        view.busy = false;
        // Kept as a note all the same.
        f.notes.push(text);
        row.dataset.note = text;
        ai('Got it. I’ll include that. (' + esc(friendly(err)) + ')');
        carryOn(false);
      },
    );
  }
  /** After they've typed while setting up: the next thing still needed, or make it. */
  function carryOn(make) {
    var f = view.form;
    if (!f.event && !f.details.headline) {
      if (!f.wordsBox) stepWords(f.sizes.length ? null : stepSizes);
      if (make) ai('I just need the event’s name first: type it in <b>Main title</b> above, or tell me.');
      return;
    }
    if (!f.sizes.length) {
      if (!f.sizesBox) stepSizes();
      if (make) ai('Tick the sizes you need above, then I’ll make it.');
      return;
    }
    if (!f.styleAsked) stepStyle();
    if (make && f.makeBtn && !f.makeBtn.disabled) makeIt(f.makeBtn);
    else if (make) ai('Tap <b>Make my poster</b> when you’re ready.');
  }

  var PICTURE_USES = [
    { k: 'colours', label: 'Use its colours', sub: 'I’ll use the colours from this picture (a logo, a flyer, a colour scheme). It won’t be on the poster.' },
    { k: 'asis', label: 'Put it on as it is', sub: 'A logo or photo, kept exactly as it is. I’ll ask where it goes and how big, and design around it.' },
  ];
  var PLACE_ASKS = [
    {
      key: 'role',
      ask: 'What is it?',
      opts: [
        { k: 'logo', label: 'Our logo' },
        { k: 'sponsor', label: 'A sponsor’s logo' },
        { k: 'photo', label: 'A photo' },
        { k: 'other', label: 'Something else' },
      ],
    },
    {
      key: 'where',
      ask: 'Where should it go?',
      opts: [
        { k: 'top', label: 'At the top' },
        { k: 'title', label: 'Next to the title' },
        { k: 'bottom', label: 'At the bottom' },
        { k: 'auto', label: 'You decide' },
      ],
    },
    {
      key: 'size',
      ask: 'How big?',
      opts: [
        { k: 'small', label: 'Small' },
        { k: 'medium', label: 'Medium' },
        { k: 'large', label: 'Large' },
      ],
    },
  ];
  /**
   * Talks a picture through, one question at a time (what it is, where it
   * goes, how big), then done({ role, where, size }) so the design is made
   * around it, not just dropped in a corner.
   */
  function askPlacement(done, into) {
    var place = {};
    (function next(i) {
      if (i >= PLACE_ASKS.length) return done(place);
      var q = PLACE_ASKS[i];
      var html = esc(q.ask) + chips(q.opts, 'places');
      var b;
      // In the logos box, under the logo, while it's open.
      if (into) {
        b = document.createElement('div');
        b.className = 'dzc-drop-ask';
        b.innerHTML = html;
        into.appendChild(b);
      } else b = ai(html);
      $$('.places .chip', b).forEach(function (c) {
        c.onclick = function () {
          if (place[q.key]) return;
          place[q.key] = c.dataset.k;
          $$('.places .chip', b).forEach(function (x) {
            x.disabled = true;
          });
          c.classList.add('on');
          next(i + 1);
        };
      });
    })(0);
  }

  /** Asks how to use a picture (one clear question, three answers); then(k) with their answer. */
  function askPictureUse(intro, then, extra, into) {
    var html = esc(intro) + chips(PICTURE_USES.concat(extra || []), 'dzc-choices uses');
    var b;
    if (into) {
      b = document.createElement('div');
      b.className = 'dzc-drop-ask';
      b.innerHTML = html;
      into.appendChild(b);
    } else b = ai(html);
    $$('.uses .chip', b).forEach(function (c) {
      c.onclick = function () {
        // While setting up, a picture's answer is fine any time (it waits for Dayli Designer if it's busy).
        if (view.busy && view.mode !== 'new') return;
        $$('.uses .chip', b).forEach(function (x) {
          x.classList.toggle('on', x === c);
        });
        then(c.dataset.k, b);
      };
    });
    return b;
  }

  /**
   * Pictures added while setting up a design: each is asked about (copy its
   * style, or put it on as it is) and kept for
   * when the poster is made. One photo can be the artwork at a time.
   */
  function addSamples(files, kind) {
    var f = view.form;
    f.pics = f.pics || [];
    files = Array.prototype.slice.call(files || [], 0, 5 - f.pics.length);
    if (!files.length) return ctx.toast('That’s 5 pictures already.');
    var uid = ctx.uid();
    files.forEach(function (file, i) {
      var png = file.type === 'image/png' || file.type === 'image/webp';
      ctx.shrinkPicture(file, { edge: 2000 }, 0.88).then(function (blob) {
        blob = blob || file;
        var ext = blob.type === 'image/png' ? 'png' : blob.type === 'image/webp' ? 'webp' : 'jpg';
        var path = uid + '/' + f.id + '/pic-' + Date.now() + '-' + i + '.' + ext;
        var url = URL.createObjectURL(blob);
        var pic = { path: path, url: url, use: null, w: 0, h: 0, ready: false };
        f.pics.push(pic);
        var forget = function (el) {
          el.remove();
          if (pic.box) pic.box.remove();
          f.pics = f.pics.filter(function (x) {
            return x !== pic;
          });
          syncPictures();
        };
        // In the branding box while it's open; otherwise in the chat.
        var tray = kind && f.brandBox && !f.brandingDone ? f.brandBox.querySelector('[data-drop="' + kind + '"] [data-pics]') : null;
        var row;
        if (tray) {
          row = document.createElement('div');
          row.className = 'dzc-drop-pic';
          row.innerHTML = '<img class="dzc-thumb" src="' + esc(url) + '" alt="Your picture" /><button type="button" class="dzc-drop-x" aria-label="Remove this picture">×</button>';
          tray.appendChild(row);
          row.querySelector('.dzc-drop-x').onclick = function () {
            if (!f.brandingDone) forget(row);
          };
        } else row = me('<img class="dzc-thumb" src="' + esc(url) + '" alt="Your picture" />', { label: 'Remove', run: forget });
        loadImage(url).then(function (img) {
          if (!img) return;
          pic.w = img.naturalWidth;
          pic.h = img.naturalHeight;
          pic.colours = paletteOf(img).slice(0, 5);
          if (kind === 'colours' && row && row.className === 'dzc-drop-pic' && pic.colours.length) row.insertAdjacentHTML('beforeend', swatchRow(pic.colours));
          f.brand = f.brand || [];
          paletteOf(img).forEach(function (c) {
            if (f.brand.length < 6 && f.brand.indexOf(c) < 0) f.brand.push(c);
          });
        });
        sb.storage
          .from('design-uploads')
          .upload(path, blob, { contentType: blob.type || (png ? 'image/png' : 'image/jpeg') })
          .then(function (r) {
            if (r.error) {
              row.remove();
              f.pics = f.pics.filter(function (x) {
                return x !== pic;
              });
              return ai('I couldn’t add that picture: ' + esc(r.error.message));
            }
            pic.ready = true;
            var answer = function (k) {
              if (k === 'subject') {
                f.pics.forEach(function (x) {
                  if (x !== pic && x.use === 'subject') {
                    x.use = 'style';
                    if (x.box) $$('.uses .chip', x.box).forEach(function (c) { c.classList.toggle('on', c.dataset.k === 'style'); });
                  }
                });
              }
              pic.use = k;
              syncPictures();
              var tell = function (what) {
                if (f.consult) consultTurn('I’ve added a picture: ' + what + '.', true);
              };
              if (k === 'colours') {
                return loadImage(url).then(function (img) {
                  var cols = pic.colours || (img ? paletteOf(img).slice(0, 5) : []);
                  if (!cols.length) return ai('I couldn’t read colours from that picture. You can pick colours when we get to them.');
                  f.palette = cols.slice(0, 5);
                  f.colourWords = SCHEME_WORDS;
                  f.coloursDone = true;
                  if (f.coloursBox) {
                    $$('button, input', f.coloursBox).forEach(function (x) {
                      x.disabled = true;
                    });
                    f.coloursBox = null;
                  }
                  if (f.consult) return tell('its colours to use for the poster: ' + f.palette.join(', '));
                  if (!tray) ai('Got it: I’ll use these colours. ' + swatchRow(f.palette));
                });
              }
              if (k === 'asis') {
                if (pic.place) return ai('Got it: ' + esc(placeWords(pic.place)) + '. I’ll design the poster around it.');
                if (!tray) ai('Great, I’ll put it on as it is and design around it. A few quick questions:');
                return askPlacement(function (place) {
                  pic.place = place;
                  if (f.consult) return tell('put it on as it is: ' + placeWords(place));
                  if (!tray) ai('Got it: ' + esc(placeWords(place)) + '. I’ll design the poster around it.');
                }, tray ? row : undefined);
              }
              if (f.consult) return tell(k === 'style' ? 'a poster whose style to copy (the picture itself won’t be on it)' : 'my own photo, to turn into the artwork');
              ai(k === 'style' ? 'Got it: I’ll design yours in this poster’s style, with fresh artwork.' : 'Got it: I’ll turn this photo into the poster’s artwork, keeping it recognisable.');
            };
            // Added in one of the boxes: it's already said what it's for.
            if (kind) answer(kind);
            else pic.box = askPictureUse('How should I use this picture?', answer, undefined, tray ? row : undefined);
          });
      });
    });
  }
  /** The pictures' answers, as what the poster is made from. */
  function syncPictures() {
    var f = view.form;
    var pics = (f.pics || []).filter(function (x) {
      return x.ready;
    });
    f.refs = pics.filter(function (x) { return x.use === 'style'; }).map(function (x) { return x.path; }).slice(0, 3);
    f.thumbs = pics.filter(function (x) { return x.use === 'style' || x.use === 'subject'; }).map(function (x) { return x.url; });
    var subject = pics.filter(function (x) { return x.use === 'subject'; })[0];
    f.subject = subject ? subject.path : null;
    f.asIs = pics.filter(function (x) { return x.use === 'asis'; });
  }

  function makeIt(btn) {
    var f = view.form;
    if (!f.sizes.length) return ctx.toast('Pick the sizes first.');
    var paid = !view.freeLeft;
    (paid ? confirmSpend('A new design', prices().design) : Promise.resolve(true)).then(function (go) {
      if (!go) return;
      btn.disabled = true;
      view.busy = true;
      lockAnswers();
      me('Make my poster');
      var main = f.main;
      var st = steps('Here goes (about a minute: keep this page open, as your phone can drop it if you switch apps):', [f.subject ? 'Reading your photo' : f.refs.length ? 'Reading your sample' : 'Choosing a style', 'Painting the artwork', 'Setting the words', 'Checking every word']);
      st.set(0);
      pill(f.subject ? 'Reading your photo…' : f.refs.length ? 'Reading your sample…' : 'Choosing a style…');
      paintingStage(main, f.thumbs[0]);
      showStage();
      var timer = setTimeout(function () {
        st.set(1);
        pill('Painting the artwork… (about a minute)');
      }, 7000);
      var e = f.event;
      invoke({
        action: 'poster',
        new_id: f.id,
        event_id: e ? e.id : null,
        size_key: main.key,
        width_mm: main.w,
        height_mm: main.h,
        sizes: (f.pack ? L().PACK : f.sizes.map(function (z) { return z.key; })).filter(function (k) { return k !== 'custom'; }),
        look: f.look,
        notes: f.notes
          .concat(f.colourWords ? ['Colours: ' + f.colourWords] : [])
          .concat(f.taste && f.taste.vibe ? ['The feel: ' + f.taste.vibe] : [])
          .concat(f.taste && f.taste.style ? ['The style they like: ' + f.taste.style] : [])
          .join('. '),
        palette: f.palette,
        references: f.refs,
        subject: f.subject || null,
        layout_id: f.layoutId || null,
        pictures: (f.asIs || []).map(function (x) {
          var pl = x.place || {};
          return { path: x.path, role: pl.role || 'other', where: pl.where || 'auto', size: pl.size || 'medium', ratio: x.w && x.h ? x.w / x.h : 1 };
        }),
        details: f.details,
        qr: f.qr,
        qr_url: f.qr_url || null,
        // Painted into the artwork in a styled title, as on the mock-ups.
        title_style: 'painted',
        use_photo: false,
        use_ai_art: false,
        use_credits: paid,
      })
        .catch(function (err) {
          // Painting takes about a minute: the reply can be lost (a phone's screen
          // locks, the signal drops) after the poster was made. Look for it first.
          if (!lostReply(err)) throw err;
          pill('Checking whether your poster was made…');
          return madeAlready(f.id).then(function (project) {
            if (!project) throw new Error('reply_lost');
            return { project: project };
          });
        })
        .then(function (res) {
          clearTimeout(timer);
          if (paid) afterSpend(null);
          history.replaceState(null, '', '#/designs/' + res.project.id);
          view.mode = 'project';
          view.project = res.project;
          view.sel = res.project.poster.size_key;
          $('#dzc-title').textContent = res.project.title || 'Your design';
          st.set(2);
          pill('Setting the words…');
          return drawStage(res.project.poster, { reveal: true, svg: '', noQr: true })
            .then(function () {
              return wordsFor(res.project.id);
            })
            .then(function (r) {
              view.project = r.project;
              return buildWords(r.project.poster);
            });
        })
        .then(function () {
          st.set(3);
          return runCheck(true);
        })
        .then(
          function () {
            st.done();
            view.busy = false;
            pill('');
            finished(true);
          },
          function (err) {
            clearTimeout(timer);
            view.busy = false;
            pill('');
            btn.disabled = false;
            ai(esc(friendly(err)) + (view.project ? ' Refresh to try the words again.' : ' Tap Make my poster to try again.'));
          },
        );
    });
  }

  /**
   * A new design whose reply was lost: its poster, once the artwork is saved
   * (the painting may still be going), checked every few seconds for up to
   * three minutes. Null if it never appears.
   */
  function madeAlready(id, needWords) {
    var until = Date.now() + (needWords ? 90000 : 180000);
    var look = function () {
      return sb
        .from('design_projects')
        .select('*')
        .eq('id', id)
        .maybeSingle()
        .then(
          function (r) {
            var p = r.data && r.data.poster;
            return p && p.art && (!needWords || p.svg) ? r.data : null;
          },
          function () {
            return null;
          },
        )
        .then(function (project) {
          if (project || Date.now() > until) return project;
          return new Promise(function (ok) {
            setTimeout(ok, 5000);
          }).then(look);
        });
    };
    return look();
  }

  /**
   * The words set on a design's new artwork. If the reply is lost (the phone
   * dropped it), the words may still have been set: look for them, and ask
   * once more if they weren't.
   */
  function wordsFor(id, redo) {
    var entry = view.project && view.project.id === id ? view.project.poster : null;
    return measuredAreas(entry)
      .then(function (areas) {
        var ask = { action: 'poster_words', project_id: id, areas: areas, redo: Boolean(redo) };
        return invoke(ask).catch(function (err) {
          if (!lostReply(err)) throw err;
          pill('Checking whether the words were set…');
          return madeAlready(id, true).then(function (project) {
            if (project) return { project: project };
            pill('Setting the words…');
            return invoke(ask);
          });
        });
      })
      .then(function (res) {
        return fitWords({ project_id: id }, res.project.poster).then(function (fitted) {
          return fitted ? { project: fitted } : res;
        });
      });
  }
  /** The artwork's empty areas (boxes, bands, badges), measured exactly; none if it can't be read. */
  function measuredAreas(entry) {
    if (!entry || !entry.art) return Promise.resolve([]);
    return artOf(entry)
      .then(function (img) {
        return P.areas(img, entry.frame);
      })
      .catch(function () {
        return [];
      });
  }
  /**
   * Each group of words fitted inside its measured area (so nothing sits on
   * an edge or across two boxes), and saved. The project, or null when
   * nothing needed moving.
   */
  function fitWords(target, entry) {
    var list = entry && entry.svg && entry.areas && entry.areas.art === entry.art ? entry.areas.list : null;
    if (!list || !list.length) return Promise.resolve(null);
    return P.fit(P.clean(entry.svg), entry.frame, list)
      .then(function (r) {
        if (!r.moved) return null;
        return invoke(Object.assign({ action: 'poster_edit', svg: r.svg, fitted: true }, target)).then(function (res) {
          return res.project;
        });
      })
      .catch(function () {
        return null;
      });
  }

  /** Two ways to change it: tell Dayli Designer, or edit it by hand (tap the poster). */
  function waysToChange(b) {
    $$('.ways .chip', b).forEach(function (c) {
      c.onclick = function () {
        if (c.dataset.k === 'edit') return editByHand();
        var input = $('#dzc-in');
        if (input && !input.disabled) input.focus();
      };
    });
    return b;
  }
  var WAYS = [
    { k: 'tell', label: 'Change something by telling me' },
    { k: 'edit', label: 'Edit it yourself', sub: 'free' },
  ];

  /** The poster is ready: what next. */
  function finished(first) {
    var size = posterSize(mainEntry());
    if (first) {
      var others = wanted().length - 1;
      waysToChange(
        ai(
          'Here’s your <b>' +
            esc(size.label) +
            '</b>. I checked every word: all clear and readable. Change anything by telling me, like “bigger title” or “make it night-time”, or tap the poster to edit it yourself.' +
            (others > 0 ? ' When you’re happy, tap a size card below to make it from this one (free).' : ' Want it in other sizes too? Tap <b>+ Sizes</b> below.') +
            chips(WAYS, 'ways'),
        ),
      );
    }
    drawSizes();
    drawTools();
    drawLeft();
    bindComposer();
  }

  // --- a design (after it's made) ---------------------------------------------------------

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
          mode: 'project',
          project: r[0].data,
          purchases: r[2].data || [],
          settings: r[3],
          query: query || {},
          busy: false,
          sel: r[0].data.poster ? r[0].data.poster.size_key : null,
        };
        if (!view.project.poster) return drawOld();
        ctx.render(shell(view.project.title || 'Your design'));
        showBalance();
        var size = posterSize(view.project.poster);
        waysToChange(
          ai('Here’s your <b>' + esc(size.label) + '</b>. Change anything by telling me, or tap the poster to edit it yourself. Download it when you’re happy.' + chips(WAYS, 'ways')),
        );
        (r[1].data || []).forEach(function (m) {
          if (m.role === 'user') me(esc(m.body));
          else ai(esc(m.body));
        });
        var p = view.project.poster;
        drawStage(p).catch(function (err) {
          ai(esc(friendly(err)));
        });
        finished(false);
        if (paidOnes().length) drawDownloads(paidOnes());
        if (view.query.bought) creditsArrived(view.query.bought);
        if (p.art && !p.svg) setWords();
        else if (p.art && brokenWords(p)) setWords(true);
        else if (p.rounds < 2) runCheck(false);
        if (view.query.paid) waitForPayment(view.query.paid);
      },
      function (err) {
        ctx.render(ctx.notice('error', esc(friendly(err))));
      },
    );
  }

  /** Designs made with the older designer: their files only. */
  function drawOld() {
    var p = view.project;
    var paid = paidOnes();
    ctx.render(
      '<div class="page-head"><div><div class="label"><a href="#/designs">Posters &amp; banners</a></div><h1>' +
        esc(p.title || 'Your design') +
        '</h1></div></div>' +
        ctx.notice('info', 'This design was made with Dayli’s older designer. <a href="#/designs/new' + (p.event_id ? '?event=' + esc(p.event_id) : '') + '">Start a new design</a> for a poster in the style you like.') +
        (paid.length ? '<div id="dz-downloads"></div>' : ''),
    );
    if (paid.length) drawDownloads(paid);
  }

  /** The words saved on a poster can't be shown (so they'd seem to vanish). */
  function brokenWords(entry) {
    return Boolean(entry && entry.svg && (/parsererror/i.test(entry.svg) || !P.clean(entry.svg)));
  }
  /** Sets the words on new artwork (if that step didn't finish before, or what was saved can't be shown). */
  function setWords(redo) {
    var id = view.project.id;
    view.busy = true;
    pill('Setting the words…');
    if (redo) ai('Your poster’s words didn’t come out right, so I’m setting them again.');
    wordsFor(id, redo).then(
      function (res) {
        if (!view || !view.project || view.project.id !== id) return;
        view.project = res.project;
        buildWords(res.project.poster).then(function () {
          runCheck(false);
        });
      },
      function (err) {
        if (!view || !view.project || view.project.id !== id) return;
        view.busy = false;
        pill('');
        ai('I couldn’t set the words: ' + esc(friendly(err)) + ' Refresh to try again.');
      },
    );
  }

  /** The automatic check of what's on the stage. */
  function runCheck(quiet) {
    var id = view.project.id;
    var key = selKey();
    var entry = current();
    if (!entry || !entry.svg || entry.rounds >= 2) return Promise.resolve();
    view.busy = true;
    lock();
    var fixes = 0;
    var target = Object.assign({ project_id: id }, key ? { size_key: key } : {});
    return checkPoster(target, entry, {
      qrText: view.project.qr_url,
      // A fix keeps its groups in their measured areas: fitted again.
      fit: function (next) {
        return fitWords(target, next).then(function (project) {
          if (!project) return next;
          return key ? (project.previews || {})[key] || next : project.poster;
        });
      },
      status: function (t) {
        pill(t);
      },
      fixed: function (next, problems) {
        if (!view.project || view.project.id !== id) return;
        fixes += problems.length;
        store(key, next);
        drawStage(next);
      },
    }).then(
      function (done) {
        if (!view.project || view.project.id !== id) return;
        store(key, done);
        view.busy = false;
        pill('');
        lock();
        if (!quiet && fixes) ai('I checked it over and tidied up ' + fixes + (fixes === 1 ? ' thing.' : ' things.'));
      },
      function (err) {
        view.busy = false;
        pill('');
        lock();
        if (!quiet) ai('I couldn’t finish checking it: ' + esc(friendly(err)));
      },
    );
  }
  function store(key, entry) {
    if (!key) view.project.poster = entry;
    else {
      view.project.previews = Object.assign({}, view.project.previews || {});
      view.project.previews[key] = entry;
    }
  }

  /** Can the poster on the stage be edited now (tapping it opens the editor)? */
  function editable() {
    var e = view.mode === 'project' && current();
    return Boolean(e && e.svg && !view.busy && !view.editing);
  }
  /** The poster's hint ("Click to edit") and magnifier follow whether it can be edited. */
  function syncEdit() {
    var paper = $('.dzc-paper');
    var hint = $('#dzc-hint');
    var zoom = $('#dzc-zoom');
    var on = editable();
    if (paper) {
      paper.classList.toggle('dzc-editable', on);
      paper.setAttribute('aria-label', on ? 'Edit this poster' : 'See it bigger');
    }
    if (hint) {
      hint.hidden = !on;
      var touch = window.matchMedia && window.matchMedia('(hover: none)').matches;
      hint.querySelector('span').textContent = touch ? 'Tap to edit' : 'Click to edit';
    }
    if (zoom) zoom.hidden = !on;
    var print = $('#dzc-print');
    if (print) {
      print.hidden = !on;
      var tap = window.matchMedia && window.matchMedia('(hover: none)').matches ? 'Tap' : 'Click';
      print.textContent = tap + ' the poster to change the words, colours or pictures yourself. If there’s something you can’t change, just ask Dayli Designer in the chat and it’ll do it for you.';
    }
  }
  /**
   * Tapping the poster: the editor, with the words they tapped already picked
   * (ready to type). Before there's a poster to edit, it's shown bigger.
   */
  function posterTap(e) {
    if (!editable()) return openBig();
    var entry = current();
    var canvas = $('.dzc-paper canvas');
    var r = canvas && canvas.getBoundingClientRect();
    var pick =
      r && r.width && e && e.clientX != null
        ? { x: ((e.clientX - r.left) / r.width) * entry.frame.w, y: ((e.clientY - r.top) / r.height) * entry.frame.h }
        : null;
    editByHand(pick);
  }

  function lock() {
    syncEdit();
    var input = $('#dzc-in');
    if (input) input.disabled = Boolean(view.busy) || (view.mode === 'project' && !chatLeft());
    var del = $('#dzc-del');
    if (del) {
      del.hidden = view.mode !== 'project' || !view.project;
      del.disabled = Boolean(view.busy);
      del.onclick = function () {
        deleteDesign(view.project.id, view.project.title, paidOnes().length > 0).then(function (gone) {
          if (gone) location.hash = '#/designs';
        });
      };
    }
    $$('#dzc-tools button, #dzc-sizes button').forEach(function (b) {
      b.disabled = Boolean(view.busy);
    });
    drawLeft();
  }

  function drawLeft() {
    var el = $('#dzc-left');
    if (!el) return;
    if (view.mode !== 'project' || !view.project) {
      el.innerHTML = '';
      return;
    }
    var p = prices();
    el.innerHTML = chatLeft()
      ? esc(chatLeft() + (chatLeft() === 1 ? ' change' : ' changes') + ' left for this design')
      : 'That’s all the changes for this design. <button type="button" class="linkish" id="dzc-more-changes">' + esc((p.changes_per_topup || 10) + ' more changes · ' + cr(p.changes)) + '</button>';
    var more = $('#dzc-more-changes');
    if (more) {
      more.disabled = Boolean(view.busy);
      more.onclick = buyChanges;
    }
  }

  /** The sizes they want: the poster, and a preview of each other size. */
  var ICON = {
    edit: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4"/></svg>',
    words: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 6h14M12 6v13M8 19h8"/></svg>',
    sizes: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="9" height="13" rx="1.5"/><rect x="14" y="9" width="7" height="9" rx="1.5"/></svg>',
    download: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>',
  };

  /**
   * The sizes they want as cards, each with a little picture of it (the one
   * showing is picked); a size not made yet is a dashed card to make it, and
   * a last card adds or changes sizes.
   */
  function drawSizes() {
    var box = $('#dzc-sizes');
    if (!box || !view.project) return;
    var main = mainEntry();
    var missing = wanted().filter(function (z) {
      var p = (view.project.previews || {})[z.key];
      return z.key !== main.size_key && !fresh(p);
    });
    var html =
      '<div class="dzs-strip">' +
      wanted()
        .map(function (z) {
          var isMain = z.key === main.size_key;
          var p = isMain ? main : (view.project.previews || {})[z.key];
          var made = Boolean(p && p.svg);
          var on = made && (view.sel || main.size_key) === z.key;
          var note = made ? (isMain || fresh(p) ? '' : 'Out of date') : 'Make it · free';
          return (
            '<button type="button" class="dzs-card' +
            (on ? ' on' : '') +
            (made ? '' : ' todo') +
            '" data-k="' +
            esc(z.key) +
            '"><span class="dzs-pic">' +
            (made ? '<canvas data-thumb="' + esc(z.key) + '"></canvas>' : '<i>+</i>') +
            '</span><b>' +
            esc(z.label) +
            '</b>' +
            (note ? '<small>' + esc(note) + '</small>' : '') +
            '</button>'
          );
        })
        .join('') +
      '<button type="button" class="dzs-card add" id="dzc-change-sizes"><span class="dzs-pic"><i>+</i></span><b>Sizes</b><small>Add or change</small></button>' +
      '</div>' +
      (missing.length > 1 ? '<button type="button" class="linkish dzs-all" id="dzc-make-sizes">Make all ' + missing.length + ' other sizes · free</button>' : '');
    box.innerHTML = html;
    $$('canvas[data-thumb]', box).forEach(function (c) {
      var k = c.getAttribute('data-thumb');
      var p = k === main.size_key ? main : (view.project.previews || {})[k];
      if (p) drawPoster(c, p, 'chip', view.project.qr_url).catch(function () {});
    });
    $$('.dzs-card[data-k]', box).forEach(function (b) {
      b.onclick = function () {
        if (view.busy) return;
        var k = b.dataset.k;
        var p = k === main.size_key ? main : (view.project.previews || {})[k];
        if (!p || !p.svg) return makeSizes([L().sizeFor(k)]);
        view.sel = k;
        drawSizes();
        drawStage(p);
        if (p.rounds < 2) runCheck(false);
      };
    });
    var mk = $('#dzc-make-sizes');
    if (mk)
      mk.onclick = function () {
        makeSizes(missing);
      };
    $('#dzc-change-sizes').onclick = function () {
      changeSizes();
    };
  }

  /** Free previews of other sizes (each about a minute; made side by side). */
  function makeSizes(list) {
    if (!list.length || view.busy) return;
    view.busy = true;
    lock();
    me('Make my ' + (list.length === 1 ? list[0].label : 'other sizes'));
    var st = steps('On it. Each size gets its own artwork, rearranged to fit, then I check every word:', list.map(function (z) { return z.label; }));
    st.set(0);
    pill('Making ' + (list.length === 1 ? 'the ' + list[0].label : list.length + ' sizes') + '… (about a minute)');
    var id = view.project.id;
    var done = 0;
    Promise.all(
      list.map(function (z) {
        var ask = function () {
          return invoke({ action: 'poster_preview', project_id: id, size_key: z.key });
        };
        // A passing hiccup on Dayli's side: tried once more before saying so.
        return ask()
          .catch(function (err) {
            if (err && (err.message === 'busy' || err.message === 'failed')) return ask();
            throw err;
          })
          .then(function (res) {
          var p = (res.project.previews || {})[z.key];
          store(z.key, p);
          done++;
          st.set(done);
          drawSizes();
          return p;
        });
      }),
    ).then(
      function () {
        st.done();
        view.busy = false;
        pill('');
        view.sel = list[0].key;
        drawSizes();
        drawTools();
        lock();
        drawStage((view.project.previews || {})[list[0].key]).then(function () {
          runCheck(true);
        });
        ai('Here ' + (list.length === 1 ? 'it is' : 'they are') + '. Tap a size above the poster to see it. You can change any size by telling me while it’s showing.');
      },
      function (err) {
        view.busy = false;
        pill('');
        lock();
        drawSizes();
        ai('I couldn’t make every size: ' + esc(friendly(err)) + ' Tap the size to try again.');
      },
    );
  }

  function changeSizes() {
    var main = mainEntry();
    askSizes('Which sizes would you like? Your ' + esc(posterSize(main).label) + ' stays as it is.', wanted().map(function (z) { return z.key; }), function (sizes, pack) {
      var keys = (pack ? L().PACK : sizes.map(function (z) { return z.key; })).filter(function (k) { return k !== 'custom'; });
      invoke({ action: 'save', project_id: view.project.id, sizes: keys }).then(
        function (res) {
          view.project.sizes = res.project.sizes;
          drawSizes();
          drawTools();
          quote(wanted(), pack, 'Done. To download them without the SAMPLE mark:');
        },
        function (err) {
          ai(esc(friendly(err)));
        },
      );
    });
  }

  /** After it's made: new words on the same artwork (one of the changes). */
  function changeWords() {
    if (view.busy) return;
    if (!chatLeft()) return ai('That’s all the changes for this design. You can get more below the message box.');
    var p = view.project;
    var d = p.details || {};
    var field = function (k, label, max) {
      return '<label class="field"><span>' + esc(label) + '</span><input type="text" data-w="' + k + '" maxlength="' + max + '" value="' + esc(d[k] || '') + '" /></label>';
    };
    var b = ai(
      'Change any of the words, or the link the QR code goes to. Leave a box empty to use the event’s own.' +
        '<div class="dzc-form">' +
        field('headline', 'Main title (the biggest words)', 60) +
        field('when', 'When', 120) +
        field('where', 'Where', 120) +
        field('price', 'Price', 60) +
        field('offer', 'Offer', 60) +
        pointsFields(pointsOf(d.highlights)) +
        lineupField(lineupOf(d.lineup)) +
        field('extra', 'Extra line', 120) +
        '<label class="field"><span>QR code goes to</span><input type="url" data-w="qr_url" value="' +
        esc(p.qr_url || '') +
        '" placeholder="https://" /></label><button type="button" class="btn primary small" data-done>Use these words</button></div>',
    );
    bindMorePoints(b);
    b.querySelector('[data-done]').onclick = function () {
      var out = {};
      var qr;
      $$('input[data-w]', b).forEach(function (i) {
        i.disabled = true;
        if (i.dataset.w === 'qr_url') qr = i.value.trim() || undefined;
        else if (i.value.trim()) out[i.dataset.w] = i.value.trim();
      });
      out.highlights = pointsFrom(b);
      out.lineup = lineupOf(b.querySelector('[data-lineup]').value).join(' | ');
      b.querySelector('[data-lineup]').disabled = true;
      $$('input[data-h]', b).forEach(function (i) {
        i.disabled = true;
      });
      this.disabled = true;
      var before = current();
      me('Change the words');
      var t = typing('Setting the new words…');
      view.busy = true;
      lock();
      pill('Setting the new words…');
      invoke({ action: 'poster_details', project_id: p.id, details: out, qr_url: qr }).then(
        function (res) {
          t.remove();
          view.project = Object.assign(view.project, res.project);
          view.sel = res.project.poster.size_key;
          ai('Done: the new words are on. I’m checking it over now.');
          drawStage(res.project.poster).then(function () {
            return ringChanges(before, res.project.poster);
          });
          drawSizes();
          view.busy = false;
          lock();
          runCheck(false);
        },
        function (err) {
          t.remove();
          view.busy = false;
          pill('');
          lock();
          ai(esc(friendly(err)));
        },
      );
    };
  }

  /**
   * Editing by hand, like Canva (design-edit.js, full screen): type on the
   * poster, fonts, colours from the artwork, effects, badges and shapes,
   * their own pictures, layers. Free; saved to the size showing, and their
   * new words, fonts and colours copied onto the other sizes if they like.
   * Asking Dayli Designer from the editor saves first, then sends the request.
   */
  function editByHand(pick) {
    var entry = current();
    if (!entry || !entry.svg || view.busy) return;
    if (brokenWords(entry)) {
      if (entry.art && entry === view.project.poster) return setWords(true);
      return ai('These words couldn’t be read, so they can’t be edited. Ask me to set them again.');
    }
    var key = selKey();
    var id = view.project.id;
    var main = mainEntry();
    var others = [main ? { key: undefined, entry: main } : null]
      .concat(
        Object.keys(view.project.previews || {}).map(function (k) {
          return { key: k, entry: view.project.previews[k] };
        }),
      )
      .filter(function (x) {
        return x && x.entry && x.entry.svg && x.key !== key;
      });
    view.busy = true;
    view.editing = true;
    lock();
    pill('Opening the editor…');
    Promise.all([entry.art ? pictureUrl(entry.art) : Promise.resolve(null), P.loadPageFonts()])
      .then(function (r) {
        pill('');
        return window.DayliPosterEditor.open(document.body, {
          svg: P.clean(entry.svg),
          frame: entry.frame,
          art: r[0],
          kitDefs: window.DayliDesignKit.KIT_DEFS,
          picture: uploadData,
          upload: uploadPicture,
          paintedTitle: entry.painted_title || '',
          pick: pick && typeof pick.x === 'number' ? pick : null,
          changesLeft: chatLeft(),
          sizes: others.map(function (x) {
            return posterSize(x.entry).label;
          }),
          onCancel: function () {
            done(null);
          },
          onDone: function (svg, opts) {
            done(svg, opts);
          },
          onAI: function (svg, message) {
            done(svg, null, message);
          },
        });
      })
      .catch(function (err) {
        done(null);
        ai('The editor didn’t open: ' + esc(friendly(err)));
      });
    function saveOne(k, svg) {
      return invoke(Object.assign({ action: 'poster_edit', project_id: id, svg: svg }, k ? { size_key: k } : {})).then(function (res) {
        var saved = k ? (res.project.previews || {})[k] : res.project.poster;
        store(k, saved);
        return saved;
      });
    }
    function done(svg, opts, message) {
      view.editing = false;
      if (!svg) {
        view.busy = false;
        pill('');
        lock();
        return drawStage(current());
      }
      pill('Saving…');
      saveOne(key, svg)
        .then(function (saved) {
          // Their new words, fonts and colours on the other sizes too.
          var copies = opts && opts.allSizes && opts.edits && opts.edits.length ? others : [];
          return copies
            .reduce(function (chain, x) {
              return chain.then(function (n) {
                var next = applyEdits(P.clean(x.entry.svg), opts.edits);
                return next && next !== P.clean(x.entry.svg) ? saveOne(x.key, next).then(function () { return n + 1; }) : n;
              });
            }, Promise.resolve(0))
            .then(function (n) {
              return { saved: saved, copied: n };
            });
        })
        .then(
          function (r) {
            view.busy = false;
            pill('');
            lock();
            drawSizes();
            if (message) return say(message);
            return drawStage(r.saved)
              .then(function () {
                return P.measure(P.clean(r.saved.svg), r.saved.frame);
              })
              .then(function (problems) {
                ai(
                  (r.copied ? 'Saved your changes, and copied them onto ' + r.copied + ' other size' + (r.copied === 1 ? '' : 's') + '. ' : 'Saved your changes. ') +
                    (problems.length ? 'A couple of things to look at: ' + esc(problems.slice(0, 3).join('; ')) + '.' : 'Every word is clear of the edges.'),
                );
              });
          },
          function (err) {
            view.busy = false;
            pill('');
            lock();
            drawStage(current());
            ai('I couldn’t save your changes: ' + esc(friendly(err)));
          },
        );
    }
  }

  /**
   * Their hand edits to the words (each line's new words, font and colour)
   * copied onto another size's words layer, matched by the words it had.
   */
  function applyEdits(svgText, edits) {
    if (!svgText) return null;
    var doc = new DOMParser().parseFromString(svgText, 'image/svg+xml');
    if (doc.getElementsByTagName('parsererror').length) return null;
    var norm = function (t) {
      return (t || '').replace(/\s+/g, ' ').trim();
    };
    Array.prototype.forEach.call(doc.getElementsByTagName('text'), function (t) {
      var was = norm(t.textContent);
      var e = edits.filter(function (x) {
        return norm(x.from).toLowerCase() === was.toLowerCase();
      })[0];
      if (!e) return;
      if (norm(e.to) && norm(e.to) !== was) {
        var path = t.getElementsByTagName('textPath')[0];
        if (path) path.textContent = e.to;
        else t.textContent = e.to;
        t.removeAttribute('textLength');
        t.removeAttribute('lengthAdjust');
      }
      if (e.font) {
        Array.prototype.forEach.call(t.querySelectorAll('[font-family]'), function (k) {
          k.removeAttribute('font-family');
        });
        t.setAttribute('font-family', e.font);
      }
      if (e.fill && (t.getAttribute('fill') || '').indexOf('url(') < 0) t.setAttribute('fill', e.fill);
    });
    return new XMLSerializer().serializeToString(doc.documentElement);
  }

  /** One of their own pictures (a logo, a sponsor) for the poster. */
  function uploadPicture(file) {
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) return Promise.reject(new Error('Use a PNG, JPEG or WebP picture.'));
    // Logos keep their see-through background (PNG/WebP); big photos are made smaller.
    var keep = file.type !== 'image/jpeg' && file.size <= 4 * 1024 * 1024;
    return (keep ? Promise.resolve(file) : ctx.shrinkPicture(file, { edge: 2400 }, 0.9))
      .then(function (blob) {
        blob = blob || file;
        var ext = blob.type === 'image/png' ? 'png' : blob.type === 'image/webp' ? 'webp' : 'jpg';
        var path = ctx.uid() + '/' + view.project.id + '/img-' + Date.now() + '.' + ext;
        return sb.storage
          .from('design-uploads')
          .upload(path, blob, { contentType: blob.type || 'image/jpeg' })
          .then(function (r) {
            if (r.error) throw new Error(r.error.message);
            var url = URL.createObjectURL(blob);
            return loadImage(url).then(function (img) {
              return { path: path, url: url, w: img ? img.naturalWidth : 0, h: img ? img.naturalHeight : 0 };
            });
          });
      });
  }

  /** Download (credits): all the sizes they want, or the event pack. */
  function drawTools() {
    var box = $('#dzc-tools');
    if (!box || !view.project) return;
    var main = mainEntry();
    var p = prices();
    var c = window.DayliDesignCredits.downloadCost(wanted(), p);
    var from = c.packIsBetter ? p.pack : c.total;
    box.innerHTML =
      '<div class="dzt-row">' +
      '<button type="button" class="dzt" id="dzc-hand">' + ICON.edit + 'Edit poster</button>' +
      (main.art ? '<button type="button" class="dzt" id="dzc-change-words">' + ICON.words + 'Change the words</button>' : '') +
      '<button type="button" class="dzt dzt-go" id="dzc-download">' + ICON.download + 'Download · ' + esc(cr(from)) + '</button>' +
      '</div><div class="notice error" id="dz-pay-error" hidden></div>';
    $('#dzc-hand').onclick = function () {
      editByHand();
    };
    var cw = $('#dzc-change-words');
    if (cw) cw.onclick = changeWords;
    $('#dzc-download').onclick = openDownload;
  }

  /**
   * Download, without the SAMPLE mark: what each size costs in credits, the
   * total, the event pack when it's better value, and their balance.
   */
  function openDownload() {
    var p = prices();
    var sizes = wanted();
    var c = window.DayliDesignCredits.downloadCost(sizes, p);
    var have = balanceNow();
    var el = document.createElement('div');
    el.className = 'dz-busy';
    var rows = c.items
      .map(function (it, i) {
        return '<div class="r"><span>' + esc(it.label) + (i ? ' <span class="muted">(extra size)</span>' : '') + '</span><b>' + esc(cr(it.credits)) + '</b></div>';
      })
      .join('');
    var all = sizes.length === 1 ? 'Download your ' + sizes[0].label : 'Download all ' + sizes.length + ' sizes';
    el.innerHTML =
      '<div class="card dz-dl" role="dialog" aria-modal="true" aria-label="Download"><h3>Download, without the SAMPLE mark</h3>' +
      '<div class="price">' +
      rows +
      (c.items.length > 1 ? '<div class="r tot"><span>All ' + c.items.length + ' sizes</span><b>' + esc(cr(c.total)) + '</b></div>' : '') +
      '</div>' +
      '<button type="button" class="dz-opt' + (c.packIsBetter ? '' : ' best') + '" data-buy="' + (sizes.length === 1 ? 'single' : 'bundle') + '"><b>' + esc(all) + '</b><span>' + esc(cr(c.total)) + '</span></button>' +
      '<button type="button" class="dz-opt' + (c.packIsBetter ? ' best' : '') + '" data-buy="pack"><b>The event pack</b><small>Every size, all matching: posters, flyers, banners and social' + (c.packIsBetter ? '. Better value.' : '.') + '</small><span>' + esc(cr(p.pack)) + '</span></button>' +
      '<p class="muted small">You have ' + esc(cr(have)) + '. <button type="button" class="linkish" data-buy-credits>Buy credits</button></p>' +
      '<div class="row" style="justify-content:flex-end"><button type="button" class="btn" data-no>Close</button></div></div>';
    document.body.appendChild(el);
    var close = function () {
      el.remove();
    };
    el.onclick = function (e) {
      if (e.target === el) close();
    };
    el.querySelector('[data-no]').onclick = close;
    el.querySelector('[data-buy-credits]').onclick = function () {
      close();
      buyCredits(0);
    };
    $$('.dz-opt', el).forEach(function (b) {
      b.onclick = function () {
        close();
        pay(b.dataset.buy, $('#dzc-download'));
      };
    });
  }

  function pay(product, btn) {
    var p = prices();
    var sizes = wanted();
    var cost = product === 'pack' ? p.pack : window.DayliDesignCredits.downloadCost(product === 'single' ? sizes.slice(0, 1) : sizes, p).total;
    var what = product === 'pack' ? 'The event pack: every size, all matching' : product === 'single' ? 'Download your ' + sizes[0].label : 'Download ' + sizes.length + ' sizes';
    confirmSpend(what, cost).then(function (go) {
      if (!go) return;
      ctx.setBusy(btn, true, 'Unlocking…');
      invoke({
        action: 'unlock',
        project_id: view.project.id,
        product: product,
        sizes: sizes.map(function (z) {
          return z.key;
        }),
      }).then(
        function (res) {
          afterSpend(res);
          return sb
            .from('design_purchases')
            .select('*')
            .eq('project_id', view.project.id)
            .order('created_at', { ascending: false })
            .then(function (r) {
              if (r.data) view.purchases = r.data;
              ctx.setBusy(btn, false);
              drawDownloads(paidOnes());
              ai('Done! Your files are ready to download, with no SAMPLE mark. Each size is checked over before it downloads.');
              var d = $('#dz-downloads');
              if (d && d.scrollIntoView) d.scrollIntoView({ behavior: 'smooth' });
            });
        },
        function (err) {
          ctx.setBusy(btn, false);
          var box = $('#dz-pay-error');
          box.hidden = false;
          box.innerHTML = err && err.message === 'not_enough_credits' ? 'You don’t have enough credits for that. <button type="button" class="linkish" data-buy-credits>Buy credits</button>' : esc(friendly(err));
          var bc = box.querySelector('[data-buy-credits]');
          if (bc)
            bc.onclick = function () {
              buyCredits(cost);
            };
        },
      );
    });
  }

  /** More changes for this design, for credits. */
  function buyChanges() {
    var p = prices();
    confirmSpend((p.changes_per_topup || 10) + ' more changes to this design', p.changes).then(function (go) {
      if (!go) return;
      view.busy = true;
      lock();
      invoke({ action: 'more_changes', project_id: view.project.id }).then(
        function (res) {
          afterSpend(res);
          view.project = Object.assign(view.project, { changes_bought: res.project.changes_bought });
          view.busy = false;
          lock();
          ai('Added ' + (p.changes_per_topup || 10) + ' more changes. What would you like to change?');
        },
        function (err) {
          view.busy = false;
          lock();
          ctx.toast(friendly(err));
        },
      );
    });
  }

  // --- the message box -----------------------------------------------------------

  function bindComposer() {
    var form = $('#dzc-say');
    if (!form) return;
    $('#dzc-clip').hidden = false;
    // The + by the message box: the picture's use is asked (not the box they last tapped).
    $('#dzc-clip').onclick = function (e) {
      // A box's "Add your logos" opens the same file picker, whose click bubbles up here.
      if (e && e.target && e.target.id === 'dzc-file') return;
      if (view.form) view.form.dropKind = null;
    };
    $('#dzc-in').placeholder = view.mode === 'new' ? 'Tell me about your event…' : 'Make the title bigger, add balloons…';
    $('#dzc-file').onchange = function () {
      var files = this.files;
      if (view.mode === 'new') {
        addSamples(files, view.form.dropKind);
        view.form.dropKind = null;
      } else if (files && files[0]) chatPicture(files[0]);
      this.value = '';
    };
    var input = $('#dzc-in');
    // Grows a few lines as they type, then scrolls (like a chat app).
    var grow = function () {
      if (!input.value) {
        input.style.height = '';
        input.style.overflowY = 'hidden';
        return;
      }
      input.style.height = 'auto';
      input.style.height = Math.min(input.scrollHeight + 2, 132) + 'px';
      input.style.overflowY = input.scrollHeight > 130 ? 'auto' : 'hidden';
    };
    input.oninput = grow;
    input.onkeydown = function (e) {
      // Enter sends on a computer; on a phone it's a new line (send with the arrow).
      var touch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && !touch) {
        e.preventDefault();
        if (form.requestSubmit) form.requestSubmit();
        else form.onsubmit(new Event('submit'));
      }
    };
    form.onsubmit = function (e) {
      if (e && e.preventDefault) e.preventDefault();
      var text = input.value.trim();
      if (!text || view.busy) return;
      input.value = '';
      grow();
      if (view.mode === 'new') {
        if (!view.form.consult) return intake(text);
        describedLook(text);
        return consultTurn(text);
      }
      if (!chatLeft()) {
        drawLeft();
        return ai('That’s all the changes for this design. You can get more below the message box.');
      }
      say(text);
    };
    lock();
  }

  /**
   * A picture added in the chat once the poster is made: put it on the poster
   * (a logo, a sponsor, a photo), or use it as the idea for the artwork.
   */
  function chatPicture(file) {
    if (view.busy || !view.project) return;
    var entry = current();
    if (!entry || !entry.svg) return;
    var row = me('<span class="muted small">Adding your picture…</span>');
    uploadPicture(file).then(
      function (pic) {
        row.innerHTML = '<img class="dzc-thumb" src="' + esc(pic.url) + '" alt="Your picture" />';
        askPictureUse(
          'How should I use this picture?',
          function (k, b) {
            $$('.uses .chip', b).forEach(function (x) {
              x.disabled = true;
            });
            if (k === 'asis') {
              ai('Great, I’ll put it on as it is and fit the design around it. A few quick questions:');
              return askPlacement(function (place) {
                placeIt(pic, place);
              });
            }
            if (k === 'no') return ai('No problem.');
            if (k === 'colours') {
              var local = URL.createObjectURL(file);
              return loadImage(local).then(function (img) {
                var cols = img ? paletteOf(img).slice(0, 5) : [];
                if (!cols.length) return ai('I couldn’t read colours from that picture.');
                if (!chatLeft()) return ai('That’s all the changes for this design. You can get more below the message box.');
                say('Change the poster’s colours to these: ' + cols.join(', '));
              });
            }
            view.pendingRef = pic.path;
            view.pendingUse = k;
            $('#dzc-in').placeholder = 'Anything about how it should look? Or tap Go ahead.';
            var go = ai('I’ll repaint the artwork around your photo, keeping it recognisable (one of your changes). Anything about how it should look? Type it, or tap Go ahead.' + chips([{ k: 'go', label: 'Go ahead' }], 'gos'));
            $$('.gos .chip', go).forEach(function (c) {
              c.onclick = function () {
                c.disabled = true;
                if (!chatLeft()) return ai('That’s all the changes for this design. You can get more below the message box.');
                say('Turn my photo into the artwork');
              };
            });
          },
          [{ k: 'no', label: 'Never mind' }],
        );
      },
      function (err) {
        row.remove();
        ai('I couldn’t add that picture: ' + esc(friendly(err)));
      },
    );
  }
  /**
   * Their picture worked into the poster as they described it: Dayli Designer sets
   * the words again around it (free), then checks it over.
   */
  function placeIt(pic, place) {
    var entry = current();
    if (!entry || !entry.art) return putOnPoster(pic);
    var key = selKey();
    var before = entry;
    me(esc(placeWords(place).replace(/^./, function (c) { return c.toUpperCase(); })));
    var t = typing('Fitting it into the design…');
    view.busy = true;
    lock();
    pill('Fitting it in…');
    invoke(
      Object.assign(
        { action: 'poster_place', project_id: view.project.id, picture: { path: pic.path, role: place.role, where: place.where, size: place.size, ratio: pic.w && pic.h ? pic.w / pic.h : 1 } },
        key ? { size_key: key } : {},
      ),
    ).then(
      function (res) {
        t.remove();
        var saved = key ? (res.project.previews || {})[key] : res.project.poster;
        store(key, saved);
        view.busy = false;
        pill('');
        lock();
        ai('Done: ' + esc(placeWords(place)) + '. Tap the poster if you’d like to move it or change its size.');
        drawStage(saved).then(function () {
          return ringChanges(before, saved);
        });
        runCheck(false);
      },
      function (err) {
        t.remove();
        view.busy = false;
        pill('');
        lock();
        ai('I couldn’t fit it in: ' + esc(friendly(err)));
      },
    );
  }

  /** Their picture on the poster, bottom left, saved as a hand edit (free). */
  function putOnPoster(pic, quiet) {
    var entry = current();
    var key = selKey();
    var f = entry.frame;
    var doc = new DOMParser().parseFromString(P.clean(entry.svg), 'image/svg+xml');
    var root = doc.documentElement;
    var w = Math.round(f.w * 0.28);
    var h = pic.w && pic.h ? Math.round((w * pic.h) / pic.w) : w;
    var im = doc.createElementNS('http://www.w3.org/2000/svg', 'image');
    im.setAttribute('data-upload', pic.path);
    im.setAttribute('x', String(f.margin));
    im.setAttribute('y', String(Math.max(f.margin, f.h - f.margin - (f.bottomClear || 0) - h)));
    im.setAttribute('width', String(w));
    im.setAttribute('height', String(h));
    im.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    root.appendChild(im);
    view.busy = true;
    lock();
    pill('Adding it…');
    return invoke(Object.assign({ action: 'poster_edit', project_id: view.project.id, svg: new XMLSerializer().serializeToString(root) }, key ? { size_key: key } : {})).then(
      function (res) {
        var saved = key ? (res.project.previews || {})[key] : res.project.poster;
        store(key, saved);
        view.busy = false;
        pill('');
        lock();
        drawStage(saved);
        ai(quiet ? 'I’ve put your picture on at the bottom left: tap the poster to move it or change its size.' : 'Added it at the bottom left. Tap the poster to move it or change its size.');
      },
      function (err) {
        view.busy = false;
        pill('');
        lock();
        ai('I couldn’t add it: ' + esc(friendly(err)));
      },
    );
  }

  function say(text) {
    var id = view.project.id;
    var key = selKey();
    var before = current();
    var ref = view.pendingRef || null;
    var use = view.pendingUse || 'style';
    view.pendingRef = null;
    view.pendingUse = null;
    $('#dzc-in').placeholder = 'Make the title bigger, add balloons…';
    me(esc(text));
    var t = typing(ref ? (use === 'subject' ? 'Turning your photo into the artwork… (about a minute)' : 'Repainting the artwork in its style… (about a minute)') : 'Working on it… (if the artwork needs repainting, this takes about a minute)');
    view.busy = true;
    lock();
    pill('Changing your poster…');
    invoke(Object.assign({ action: 'poster_chat', project_id: id, message: text, size_key: key }, ref ? { reference: ref, use: use } : {})).then(
      function (res) {
        if (!view.project || view.project.id !== id) return;
        t.remove();
        view.project = Object.assign(view.project, { messages_used: res.project.messages_used, poster: res.project.poster, previews: res.project.previews });
        ai(esc(res.reply || 'Done.'));
        var after = current();
        drawStage(after).then(function () {
          return ringChanges(before, after);
        });
        drawSizes();
        view.busy = false;
        lock();
        runCheck(false);
      },
      function (err) {
        t.remove();
        view.busy = false;
        pill('');
        lock();
        ai(esc(friendly(err)));
      },
    );
  }

  /** Back from paying for credits: they appear once Stripe says it's paid. */
  function creditsArrived(lot) {
    var tries = 0;
    (function check() {
      sb.from('credit_lots')
        .select('status, credits')
        .eq('id', lot)
        .maybeSingle()
        .then(function (r) {
          if (r.data && r.data.status === 'active') {
            return ctx.credits.refresh().then(function (fresh) {
              cs = fresh;
              showBalance();
              drawTools();
              ai(esc(cr(r.data.credits)) + ' added. You now have ' + esc(cr(fresh.balance)) + '.');
            });
          }
          if (tries++ < 20) setTimeout(check, 2000);
        });
    })();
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
            if (view.purchases.some(function (x) { return x.id === purchaseId && x.status === 'paid'; })) drawDownloads(paidOnes());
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
        (x.product === 'pack' ? 'Event pack' : x.product === 'bundle' ? sizes.length + (sizes.length === 1 ? ' size' : ' sizes') : esc(sizes[0] ? sizes[0].label : 'Design')) +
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
        'Colours can print slightly duller than on screen. Saved here to download again any time.</p><p class="muted small dz-progress" hidden></p>' +
        (isPoster(x) ? '<div class="dz-share" data-share hidden></div>' : '') +
        '</div>';
    });
    $('#dz-downloads').innerHTML = html;
    if (paid.some(isPoster)) drawShares(paid);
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

  // --- "Can Dayli show this?" ------------------------------------------------------

  var SHARE_TEXT = {
    none:
      '<b>Can Dayli show this poster?</b><p class="muted small">Other organisers would see it as an example when they choose a style in Dayli Designer, credited “Made with Dayli Designer”. Dayli checks it first, and you can stop it any time.</p>' +
      '<div class="row"><button type="button" class="btn small" data-share-yes>Yes, show it</button></div>',
    pending: '<b>Thanks for sharing this poster.</b><p class="muted small">Dayli is checking it before showing it to other organisers.</p><button type="button" class="dzc-more" data-share-stop>Don’t show it</button>',
    approved: '<b>Dayli shows this poster to other organisers</b><p class="muted small">It’s an example in Dayli Designer, credited “Made with Dayli Designer”.</p><button type="button" class="dzc-more" data-share-stop>Stop showing it</button>',
    declined: '<b>Dayli isn’t showing this poster as an example.</b><p class="muted small">Thanks for offering it.</p>',
  };

  /** Under each downloaded poster: may Dayli show it to other organisers? */
  function drawShares(paid) {
    invoke({ action: 'poster_shares' }).then(
      function (res) {
        var status = {};
        ((res && res.shares) || []).forEach(function (s) {
          status[s.purchase_id] = s.status;
        });
        paid.filter(isPoster).forEach(function (x) {
          var box = $('#dz-downloads .dz-files[data-id="' + x.id + '"] [data-share]');
          if (box) shareBox(box, x, status[x.id] || 'none');
        });
      },
      function () {},
    );
  }

  function shareBox(box, x, status) {
    box.hidden = false;
    box.innerHTML = SHARE_TEXT[status] || SHARE_TEXT.none;
    var yes = $('[data-share-yes]', box);
    var stop = $('[data-share-stop]', box);
    if (yes)
      yes.onclick = function () {
        ctx.setBusy(yes, true, 'Sharing…');
        sharePicture(x)
          .then(function (jpeg) {
            return invoke({ action: 'poster_share', purchase_id: x.id, jpeg: jpeg });
          })
          .then(
            function (res) {
              shareBox(box, x, res.status || 'pending');
            },
            function (err) {
              ctx.setBusy(yes, false);
              ctx.toast(friendly(err));
            },
          );
      };
    if (stop)
      stop.onclick = function () {
        stop.disabled = true;
        invoke({ action: 'poster_unshare', purchase_id: x.id }).then(
          function () {
            shareBox(box, x, 'none');
          },
          function (err) {
            stop.disabled = false;
            ctx.toast(friendly(err));
          },
        );
      };
  }

  /** The poster they bought (its main size), as a 600px-wide JPEG to show as an example. */
  function sharePicture(x) {
    var entry = x.recipe.sizes[x.recipe.main];
    var svg = entry && P.clean(entry.svg);
    if (!svg) return Promise.reject(new Error('This poster didn’t come out right. Please contact us.'));
    var w = 600;
    return Promise.all([artOf(entry), prep(svg)])
      .then(function (r) {
        return P.canvas(r[1], entry.frame, w, Math.round((w * entry.frame.h) / entry.frame.w), { art: r[0], qrText: entry.qr ? x.qr_url || 'https://daylicalendar.co.uk' : null });
      })
      .then(function (c) {
        return c.toDataURL('image/jpeg', 0.85);
      });
  }

  // --- the admin: organisers' posters to check -------------------------------------

  /** On Your designs, for the admin: posters organisers offered, to show as examples or not. */
  function drawExamplesToCheck() {
    if (!ctx.isAdmin || !ctx.isAdmin()) return;
    invoke({ action: 'examples_to_check' }).then(
      function (res) {
        var list = (res && res.examples) || [];
        var box = $('#dz-check');
        if (!box || !list.length) return;
        box.innerHTML =
          '<div class="card dz-check"><h3>Posters to check (' + list.length + ')</h3><p class="muted small">Organisers offered these as examples for “Which do you prefer?”. Show the good ones, and nothing that looks private.</p><div class="dz-check-list">' +
          list
            .map(function (e) {
              return (
                '<figure class="dz-check-one" data-ex="' + esc(e.id) + '"><a href="' + esc(e.image) + '" target="_blank" rel="noopener"><img src="' + esc(e.image) + '" alt="' + esc(e.title) + '" /></a>' +
                '<figcaption><b>' + esc(e.title) + '</b> <span class="muted small">' + esc(e.kind) + '</span></figcaption>' +
                '<div class="row"><button type="button" class="btn small primary" data-ok>Show it</button><button type="button" class="btn small" data-no>Don’t show</button></div></figure>'
              );
            })
            .join('') +
          '</div></div>';
        $$('.dz-check-one', box).forEach(function (fig) {
          var decide = function (approve, btn) {
            ctx.setBusy(btn, true, approve ? 'Reading its style…' : 'Saving…');
            invoke({ action: 'example_review', id: fig.dataset.ex, approve: approve }).then(
              function () {
                fig.innerHTML = '<p class="muted small">' + (approve ? 'Shown as an example.' : 'Not shown.') + '</p>';
              },
              function (err) {
                ctx.setBusy(btn, false);
                ctx.toast(friendly(err));
              },
            );
          };
          $('[data-ok]', fig).onclick = function () {
            decide(true, this);
          };
          $('[data-no]', fig).onclick = function () {
            decide(false, this);
          };
        });
      },
      function () {},
    );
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
        return Promise.all([artOf(entry), prep(svg)]).then(function (r) {
          return { entry: entry, svg: r[1], art: r[0] };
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

  DayliDesigns.logic = logic;
  if (typeof window !== 'undefined') window.DayliDesigns = DayliDesigns;
  if (typeof module !== 'undefined' && module.exports) module.exports = logic;
})();
