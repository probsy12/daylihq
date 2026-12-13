/* Dayli HQ: social adverts for an event, on its Tickets page (#/tickets/<id>).
 *   Keep advertising  a weekly amount (£10, £20 recommended, £30 or their
 *                     own) until an end date, paid weekly by card; cancel
 *                     any time (it stops at the end of the week paid for).
 *   Boost it          a one-off amount (£10, £25 recommended, £50 or their own).
 * Dayli's marketing team runs the Facebook and Instagram advert and emails a
 * weekly report. Paying goes through the credits Edge Function (actions 'ad'
 * and 'ad_cancel', Stripe Checkout in the same tab, back here with ?ad=<id>);
 * the organiser's orders come from my_ad_orders. Links from emails can pick
 * an option: #/tickets/<id>?ads=keep&amount=20 (or ads=boost).
 * Admin → Tickets & promoted lists every paid advert (adminMount).
 * Plain browser JavaScript; the pure helpers are DayliAds.logic (and
 * module.exports, for the unit tests in scripts/site/ads.test.mjs). */
(function () {
  'use strict';

  var TZ = 'Europe/London';
  var KEEP = [10, 20, 30];
  var BOOST = [10, 25, 50];
  var RECOMMENDED = { keep: 20, boost: 25 };
  // People reached per £1, from Dayli's own adverts so far (an estimate).
  var PER_POUND = 95;
  // Advert styles: Dayli's three free 12-second videos, or their own file.
  var STYLES = [
    { n: 1, name: 'Punchy facts', text: 'Big numbers and points pop up one by one, then the price.' },
    { n: 2, name: 'Ticket', text: 'A ticket slides up and the price stub tears off.' },
    { n: 3, name: 'Dayli calendar', text: 'The date lights up in a calendar and your event drops in.' },
    { n: 4, name: 'My own video or picture', text: 'Upload it after paying. You can change it any time.' },
  ];
  var MAX_BYTES = 50 * 1024 * 1024;

  // --- pure helpers (unit-tested) -------------------------------------------------

  function pounds(pence) {
    var p = Number(pence || 0);
    return '£' + (p % 100 === 0 ? String(p / 100) : (p / 100).toFixed(2));
  }
  /** About how many people, to the nearest 50: "about 1,900 people". */
  function reach(poundsAmount) {
    var n = Math.round((Number(poundsAmount) * PER_POUND) / 50) * 50;
    return 'about ' + n.toLocaleString('en-GB') + ' people';
  }
  /** A whole number of pounds from 10 to 500, or null. */
  function cleanAmount(v) {
    var s = String(v == null ? '' : v).replace(/^£/, '').trim();
    if (!/^\d{1,3}$/.test(s)) return null;
    var n = Number(s);
    return n >= 10 && n <= 500 ? n : null;
  }
  /** "YYYY-MM-DD" in London for a time (or now). */
  function londonDay(t) {
    var d = new Date(t == null ? Date.now() : t);
    var parts = d.toLocaleDateString('en-GB', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: TZ }).split('/');
    return parts[2] + '-' + parts[1] + '-' + parts[0];
  }
  function addDays(iso, n) {
    var d = new Date(iso + 'T12:00:00Z');
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  }
  /** "13 March 2027" */
  function longDate(iso) {
    return new Date(iso + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  }
  /** The end dates a weekly advert can have: from a week from today to the event's day. */
  function endRange(eventEndsAt, now) {
    var today = londonDay(now);
    var last = londonDay(eventEndsAt);
    var first = addDays(today, 6);
    return { min: first, max: last, ok: first <= last };
  }
  /** How many weekly payments until the end date (the first is today). */
  function weeksUntil(endIso, now) {
    var today = londonDay(now);
    var days = Math.round((Date.parse(endIso + 'T12:00:00Z') - Date.parse(today + 'T12:00:00Z')) / 864e5);
    return Math.max(1, Math.floor(days / 7) + 1);
  }
  /** One order's line in HQ: "£20 a week until 13 March 2027 · 3 weeks paid". */
  function orderLine(o) {
    var bits = [];
    if (o.kind === 'keep') {
      bits.push(pounds(o.pence) + ' a week');
      if (o.status === 'active') bits.push('until ' + longDate(o.ends_on));
      else if (o.status === 'cancelled') bits.push('cancelled, runs until ' + longDate(o.ends_on));
      else if (o.status === 'ended') bits.push('ended');
      if (o.weeks_paid) bits.push(o.weeks_paid === 1 ? '1 week paid' : o.weeks_paid + ' weeks paid');
    } else {
      bits.push('Boost ' + pounds(o.pence));
    }
    if (o.status === 'refunded') bits.push('refunded');
    else if (o.status !== 'ended') bits.push(o.run_state === 'to_start' ? 'starting soon' : o.run_state === 'running' ? 'running' : 'finished');
    return bits.join(' · ');
  }
  var WHY = {
    bad_amount: 'Choose a whole amount from £10 to £500.',
    bad_end: 'Choose an end date at least a week away, and no later than your event.',
    not_public: 'Publish your event first.',
    past: 'This event has finished.',
    not_yours: 'This isn’t one of your events.',
    not_found: 'This event isn’t there any more.',
    already_weekly: 'This event already has a weekly advert.',
    not_running: 'That advert isn’t running any more.',
    stripe_not_configured: 'Payments aren’t set up yet.',
  };
  function whyNot(code) {
    return WHY[code] || '';
  }

  function styleName(n) {
    var st = STYLES.filter(function (x) {
      return x.n === n;
    })[0];
    return st ? st.name : STYLES[0].name;
  }

  // Why an uploaded file can't be used, or '' if it can. m: { type, size,
  // duration (seconds, video), width (pixels, picture) }.
  function mediaProblem(kind, m) {
    if (!m) return 'Choose a file.';
    if (kind === 'video') {
      if (m.type !== 'video/mp4' && m.type !== 'video/quicktime') return 'The video needs to be an MP4 or MOV file.';
      if (m.size > MAX_BYTES) return 'The video is too big. Please keep it under 50 MB.';
      if (m.duration && m.duration > 60.5) return 'The video is longer than 60 seconds. Please trim it.';
      return '';
    }
    if (m.type !== 'image/jpeg' && m.type !== 'image/png') return 'The picture needs to be a JPG or PNG.';
    if (m.size > MAX_BYTES) return 'The picture is too big. Please keep it under 50 MB.';
    if (m.width && m.width < 1080) return 'The picture is too small. It needs to be at least 1080 pixels wide.';
    return '';
  }

  var logic = {
    pounds: pounds,
    reach: reach,
    cleanAmount: cleanAmount,
    londonDay: londonDay,
    endRange: endRange,
    weeksUntil: weeksUntil,
    orderLine: orderLine,
    whyNot: whyNot,
    longDate: longDate,
    styleName: styleName,
    mediaProblem: mediaProblem,
  };

  // --- the section on the Tickets page ------------------------------------------------

  /**
   * ctx: { sb, esc, rpc, toast, friendly, setBusy }. ev: { id, title, status,
   * ends_at }. query: the page's query (ads, amount, ad, ad_cancelled).
   */
  function mount(el, ctx, ev, query) {
    var esc = ctx.esc;
    query = query || {};
    el.innerHTML = '<div class="ad-free-wrap"></div><div class="ad-paid-wrap"></div>';
    var freeEl = el.firstChild;
    el = el.lastChild;
    function invoke(body) {
      return ctx.sb.functions.invoke('credits', { body: body }).then(function (res) {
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
    function errText(err) {
      var m = String((err && err.message) || err || '');
      return whyNot((m.match(/[a-z_]+$/) || [''])[0]) || ctx.friendly(err);
    }
    var range = endRange(ev.ends_at || ev.starts_at);
    var pick = {
      keep: query.ads === 'keep' ? cleanAmount(query.amount) || RECOMMENDED.keep : RECOMMENDED.keep,
      boost: query.ads === 'boost' ? cleanAmount(query.amount) || RECOMMENDED.boost : RECOMMENDED.boost,
    };
    var own = { keep: KEEP.indexOf(pick.keep) < 0, boost: BOOST.indexOf(pick.boost) < 0 };
    var endOn = range.max;
    var style = 1;
    var byId = {};

    function styleCards() {
      return (
        '<div class="ad-styles">' +
        STYLES.map(function (st) {
          var on = style === st.n;
          var pic =
            st.n < 4
              ? '<video src="ad-styles/style' + st.n + '.mp4" poster="ad-styles/style' + st.n + '.jpg" muted playsinline loop preload="none"></video>'
              : '<span class="ad-style-own" aria-hidden="true">+</span>';
          return (
            '<button type="button" class="ad-style' + (on ? ' on' : '') + '" data-style="' + st.n + '" aria-pressed="' + on + '">' +
            pic +
            '<b>' + esc(st.name) + '</b><span>' + esc(st.text) + '</span></button>'
          );
        }).join('') +
        '</div>'
      );
    }

    // The panel under a running advert: change its style, or upload their own file.
    function editPanel(o) {
      var radios = STYLES.map(function (st) {
        return (
          '<label class="ad-radio"><input type="radio" name="st-' + esc(o.id) + '" value="' + st.n + '"' +
          (o.style === st.n ? ' checked' : '') + ' /> ' + esc(st.name) + '</label>'
        );
      }).join('');
      return (
        '<div class="ad-edit" id="ad-edit-' + esc(o.id) + '" hidden>' +
        radios +
        '<div class="ad-own-files"' + (o.style === 4 ? '' : ' hidden') + '>' +
        '<label class="field"><span>Video (MP4 or MOV, up to 60 seconds and 50 MB)' + (o.has_video ? ' · uploaded' : '') + '</span>' +
        '<input type="file" accept="video/mp4,video/quicktime" data-file="video" /></label>' +
        '<label class="field"><span>Picture (JPG or PNG, at least 1080 pixels wide)' + (o.has_image ? ' · uploaded' : '') + '</span>' +
        '<input type="file" accept="image/jpeg,image/png" data-file="image" /></label>' +
        '<p class="muted small">Upright (9:16), 4:5 or square all work. Dayli’s marketing team checks it before it goes on Facebook and Instagram. If it can’t be used, your advert runs with Punchy facts instead.</p>' +
        '<label class="ad-consent"><input type="checkbox" data-consent /> I own this or have permission to use it, and it can be shown on Facebook and Instagram.</label>' +
        '</div>' +
        '<button type="button" class="btn small primary" data-save="' + esc(o.id) + '">Save</button> <span class="muted small" data-msg></span>' +
        '</div>'
      );
    }

    function options(kind, list, perWeek) {
      var html = list
        .map(function (a) {
          var on = !own[kind] && pick[kind] === a;
          return (
            '<button type="button" class="ad-opt' +
            (on ? ' on' : '') +
            '" data-kind="' +
            kind +
            '" data-amount="' +
            a +
            '" aria-pressed="' +
            on +
            '">' +
            (RECOMMENDED[kind] === a ? '<span class="ad-rec">Recommended</span>' : '<span class="ad-rec ad-rec-none" aria-hidden="true"></span>') +
            '<b>£' +
            a +
            (perWeek ? '<small> a week</small>' : '') +
            '</b><span>' +
            esc(reach(a)) +
            (perWeek ? ' a week' : '') +
            '</span></button>'
          );
        })
        .join('');
      html +=
        '<button type="button" class="ad-opt' +
        (own[kind] ? ' on' : '') +
        '" data-kind="' +
        kind +
        '" data-amount="own" aria-pressed="' +
        own[kind] +
        '"><span class="ad-rec ad-rec-none" aria-hidden="true"></span><b>Your amount</b><span>' +
        PER_POUND +
        ' people per £1</span></button>';
      return '<div class="ad-opts">' + html + '</div>';
    }

    function draw(orders) {
      var live = orders.filter(function (o) {
        return o.status === 'active' || o.status === 'cancelled' || (o.kind === 'boost' && o.status === 'paid' && o.run_state !== 'done');
      });
      var hasWeekly = orders.some(function (o) {
        return o.kind === 'keep' && o.status === 'active';
      });
      var canBuy = ev.status === 'published' && Date.parse(ev.ends_at || ev.starts_at) > Date.now();
      var html =
        '<div class="card ad-card" id="ads"><h3>Advertise on Facebook and Instagram</h3>' +
        '<p class="muted small">Dayli’s marketing team makes and runs an advert for this event on Facebook and Instagram. It’s shown to people who live near the event and are in the age groups most likely to buy, to sell as many tickets as possible. You get a report by email every week. Most of what you pay goes on the advert itself.</p>';
      if (query.ad) html += '<div class="notice info">Thanks, your payment went through. We’ll start your advert and email you when it’s running.</div>';
      if (query.ad_cancelled) html += '<p class="muted small">Payment cancelled. Nothing was charged.</p>';
      if (orders.length) {
        html +=
          '<div class="ad-list">' +
          orders
            .map(function (o) {
              byId[o.id] = o;
              var running = !o.refunded && o.run_state !== 'done' && (o.status === 'paid' || o.status === 'active' || o.status === 'cancelled');
              return (
                '<div class="row between ad-row"><span>' +
                esc(orderLine(o)) +
                (running
                  ? '<br><span class="muted small">Advert style: ' + esc(styleName(o.style)) +
                    (o.style === 4 && !o.has_video && !o.has_image ? ' · waiting for your file' : '') + '</span>'
                  : '') +
                '</span><span class="row ad-row-btns">' +
                (running ? '<button type="button" class="btn small" data-edit="' + esc(o.id) + '">Change</button>' : '') +
                (o.kind === 'keep' && o.status === 'active'
                  ? '<button type="button" class="btn small" data-cancel="' + esc(o.id) + '">Cancel</button>'
                  : '') +
                '</span></div>' +
                (running ? editPanel(o) : '')
              );
            })
            .join('') +
          '</div>';
      }
      if (!canBuy) {
        html += '<p class="muted small">' + (ev.status === 'published' ? 'This event has finished.' : 'Publish your event to advertise it.') + '</p></div>';
        el.innerHTML = html;
        wire(live);
        return;
      }
      html +=
        '<div class="ad-block" id="ad-style"><h4>Pick your advert style</h4><p class="muted small">We make a 12-second video from your event page for Facebook and Instagram, free with any advert. Tap one to see it.</p>' +
        styleCards() +
        '</div>';
      if (range.ok && !hasWeekly) {
        html +=
          '<div class="ad-block" id="ad-keep"><h4>Keep advertising</h4><p class="muted small">A weekly amount, until the date you choose. Cancel any time.</p>' +
          options('keep', KEEP, true) +
          '<label class="field ad-own" data-own="keep"' +
          (own.keep ? '' : ' hidden') +
          '><span>Amount a week (£10 to £500)</span><input type="number" inputmode="numeric" min="10" max="500" step="1" value="' +
          (own.keep ? pick.keep : '') +
          '" data-own-input="keep" /></label>' +
          '<label class="field"><span>Stops after</span><input type="date" id="ad-end" min="' +
          range.min +
          '" max="' +
          range.max +
          '" value="' +
          endOn +
          '" /></label>' +
          '<p class="muted small" id="ad-keep-sum"></p>' +
          '<button type="button" class="btn primary block" data-pay="keep"></button></div>';
      }
      html +=
        '<div class="ad-block" id="ad-boost"><h4>Boost it</h4><p class="muted small">A one-off top-up to show your advert to more people, for example before an early-bird deadline.</p>' +
        options('boost', BOOST, false) +
        '<label class="field ad-own" data-own="boost"' +
        (own.boost ? '' : ' hidden') +
        '><span>Amount (£10 to £500)</span><input type="number" inputmode="numeric" min="10" max="500" step="1" value="' +
        (own.boost ? pick.boost : '') +
        '" data-own-input="boost" /></label>' +
        '<button type="button" class="btn block" data-pay="boost"></button></div>' +
        '<p class="muted small">Pay securely by card, Apple Pay or Google Pay with Stripe. Numbers of people are estimates from Dayli’s adverts so far, not a promise. If an advert can’t run, you get your money back.</p></div>';
      el.innerHTML = html;
      wire(live);
      var paidNow = query.ad && byId[query.ad];
      if (paidNow && paidNow.style === 4 && !paidNow.has_video && !paidNow.has_image) {
        var panel = document.getElementById('ad-edit-' + paidNow.id);
        if (panel) {
          panel.hidden = false;
          if (panel.scrollIntoView) panel.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }
      if (query.ads) {
        var target = document.getElementById(query.ads === 'boost' ? 'ad-boost' : 'ad-keep');
        if (target && target.scrollIntoView) target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }

    function amountOf(kind) {
      if (!own[kind]) return pick[kind];
      var input = el.querySelector('[data-own-input="' + kind + '"]');
      return cleanAmount(input && input.value);
    }
    function refresh() {
      ['keep', 'boost'].forEach(function (kind) {
        var btn = el.querySelector('[data-pay="' + kind + '"]');
        if (!btn) return;
        var a = amountOf(kind);
        btn.disabled = !a;
        btn.textContent = a ? (kind === 'keep' ? 'Pay £' + a + ' a week' : 'Pay £' + a) : 'Choose an amount';
      });
      var sum = el.querySelector('#ad-keep-sum');
      var end = el.querySelector('#ad-end');
      if (sum && end) {
        var a = amountOf('keep');
        var ok = end.value && end.value >= range.min && end.value <= range.max;
        sum.textContent =
          a && ok
            ? 'Up to ' + weeksUntil(end.value) + ' weekly payments of £' + a + ', the first today. It stops after ' + longDate(end.value) + '.'
            : ok
              ? ''
              : 'Choose a date between ' + longDate(range.min) + ' and ' + longDate(range.max) + '.';
      }
    }
    function wire() {
      Array.prototype.slice.call(el.querySelectorAll('.ad-opt')).forEach(function (b) {
        b.onclick = function () {
          var kind = b.dataset.kind;
          own[kind] = b.dataset.amount === 'own';
          if (!own[kind]) pick[kind] = Number(b.dataset.amount);
          Array.prototype.slice.call(el.querySelectorAll('.ad-opt[data-kind="' + kind + '"]')).forEach(function (x) {
            x.classList.toggle('on', x === b);
            x.setAttribute('aria-pressed', String(x === b));
          });
          var field = el.querySelector('[data-own="' + kind + '"]');
          if (field) {
            field.hidden = !own[kind];
            if (own[kind]) field.querySelector('input').focus();
          }
          refresh();
        };
      });
      Array.prototype.slice.call(el.querySelectorAll('[data-own-input], #ad-end')).forEach(function (i) {
        i.oninput = refresh;
      });
      Array.prototype.slice.call(el.querySelectorAll('.ad-style')).forEach(function (b) {
        b.onclick = function () {
          style = Number(b.dataset.style);
          Array.prototype.slice.call(el.querySelectorAll('.ad-style')).forEach(function (x) {
            var on = x === b;
            x.classList.toggle('on', on);
            x.setAttribute('aria-pressed', String(on));
            var v = x.querySelector('video');
            if (v) {
              if (on) {
                var p = v.play();
                if (p && p.catch) p.catch(function () {});
              } else v.pause();
            }
          });
        };
      });
      Array.prototype.slice.call(el.querySelectorAll('[data-edit]')).forEach(function (b) {
        b.onclick = function () {
          var panel = document.getElementById('ad-edit-' + b.dataset.edit);
          if (panel) panel.hidden = !panel.hidden;
        };
      });
      Array.prototype.slice.call(el.querySelectorAll('.ad-edit input[type="radio"]')).forEach(function (r) {
        r.onchange = function () {
          var files = r.closest('.ad-edit').querySelector('.ad-own-files');
          if (files) files.hidden = r.value !== '4';
        };
      });
      Array.prototype.slice.call(el.querySelectorAll('[data-save]')).forEach(function (b) {
        b.onclick = function () {
          save(b.dataset.save, b);
        };
      });
      Array.prototype.slice.call(el.querySelectorAll('[data-pay]')).forEach(function (b) {
        b.onclick = function () {
          var kind = b.dataset.pay;
          var a = amountOf(kind);
          if (!a) return ctx.toast(whyNot('bad_amount'));
          var end = el.querySelector('#ad-end');
          if (kind === 'keep' && !(end && end.value >= range.min && end.value <= range.max)) return ctx.toast(whyNot('bad_end'));
          ctx.setBusy(b, true, 'Opening payment…');
          invoke({ action: 'ad', event_id: ev.id, kind: kind, pounds: a, ends_on: kind === 'keep' ? end.value : undefined, style: style }).then(
            function (r) {
              if (r && r.url) location.href = r.url;
              else throw new Error('failed');
            },
            function (err) {
              ctx.setBusy(b, false);
              refresh();
              ctx.toast(errText(err));
            },
          );
        };
      });
      Array.prototype.slice.call(el.querySelectorAll('[data-cancel]')).forEach(function (b) {
        b.onclick = function () {
          if (b.dataset.sure !== '1') {
            b.dataset.sure = '1';
            b.textContent = 'Tap again to cancel';
            return;
          }
          ctx.setBusy(b, true, 'Cancelling…');
          invoke({ action: 'ad_cancel', order_id: b.dataset.cancel }).then(
            function (r) {
              ctx.toast(r && r.until ? 'Cancelled. It runs until ' + longDate(londonDay(r.until)) + ', the end of the week you’ve paid for.' : 'Cancelled.');
              load();
            },
            function (err) {
              ctx.setBusy(b, false);
              ctx.toast(errText(err));
            },
          );
        };
      });
      refresh();
    }
    // Reads what's needed to check a file: a video's length, a picture's width.
    function measure(kind, file) {
      return new Promise(function (resolve) {
        var m = { type: file.type, size: file.size };
        var url = URL.createObjectURL(file);
        var done = function () {
          URL.revokeObjectURL(url);
          resolve(m);
        };
        if (kind === 'video') {
          var v = document.createElement('video');
          v.preload = 'metadata';
          v.onloadedmetadata = function () {
            m.duration = v.duration;
            done();
          };
          v.onerror = done;
          v.src = url;
        } else {
          var img = new Image();
          img.onload = function () {
            m.width = img.naturalWidth;
            done();
          };
          img.onerror = done;
          img.src = url;
        }
        setTimeout(done, 8000);
      });
    }
    function extOf(kind, file) {
      if (kind === 'video') return file.type === 'video/quicktime' ? 'mov' : 'mp4';
      return file.type === 'image/png' ? 'png' : 'jpg';
    }
    function save(orderId, btn) {
      var panel = document.getElementById('ad-edit-' + orderId);
      var o = byId[orderId] || {};
      var msg = panel.querySelector('[data-msg]');
      var picked = panel.querySelector('input[type="radio"]:checked');
      var st = picked ? Number(picked.value) : o.style || 1;
      var files = {};
      ['video', 'image'].forEach(function (k) {
        var input = panel.querySelector('[data-file="' + k + '"]');
        if (input && input.files && input.files[0]) files[k] = input.files[0];
      });
      var consent = panel.querySelector('[data-consent]');
      if (st === 4) {
        if (!files.video && !files.image && !o.has_video && !o.has_image) return (msg.textContent = 'Add a video or a picture.');
        if (!consent || !consent.checked) return (msg.textContent = 'Please tick to confirm you can use it.');
      }
      ctx.setBusy(btn, true, 'Saving…');
      var kinds = st === 4 ? Object.keys(files) : [];
      Promise.all(
        kinds.map(function (k) {
          return measure(k, files[k]).then(function (m) {
            var why = mediaProblem(k, m);
            if (why) throw new Error(why);
          });
        }),
      )
        .then(function () {
          return ctx.sb.auth.getUser();
        })
        .then(function (u) {
          var uid = u && u.data && u.data.user && u.data.user.id;
          if (kinds.length && !uid) throw new Error('Please sign in again.');
          var paths = {};
          return Promise.all(
            kinds.map(function (k) {
              var path = uid + '/' + orderId + '/' + k + '.' + extOf(k, files[k]);
              paths[k] = path;
              return ctx.sb.storage
                .from('ad-media')
                .upload(path, files[k], { upsert: true, contentType: files[k].type })
                .then(function (r) {
                  if (r.error) throw new Error('That file didn’t upload. Please try again.');
                });
            }),
          ).then(function () {
            return ctx.rpc('ad_set_style', {
              p_order: orderId,
              p_style: st,
              p_video: paths.video || null,
              p_image: paths.image || null,
              p_consent: st === 4,
            });
          });
        })
        .then(
          function () {
            ctx.toast('Saved. Dayli’s marketing team will use it from their next check.');
            load();
          },
          function (err) {
            ctx.setBusy(btn, false);
            msg.textContent = String((err && err.message) || err || '').replace(/^.*?(needs_file|needs_consent|bad_file|finished)$/, function (_, c) {
              return (
                {
                  needs_file: 'Add a video or a picture.',
                  needs_consent: 'Please tick to confirm you can use it.',
                  bad_file: 'That file didn’t save. Please try again.',
                  finished: 'This advert has finished.',
                }[c] || c
              );
            });
          },
        );
    }

    function load() {
      ctx.rpc('my_ad_orders', { p_event: ev.id }).then(
        function (orders) {
          draw(orders || []);
        },
        function () {
          draw([]);
        },
      );
    }
    load();
    freeAdverts(freeEl, ctx, ev, function (n) {
      // "Advertise this": that style, then the paid options.
      style = n;
      Array.prototype.slice.call(el.querySelectorAll('.ad-style')).forEach(function (x) {
        var on = Number(x.dataset.style) === n;
        x.classList.toggle('on', on);
        x.setAttribute('aria-pressed', String(on));
      });
      var target = el.querySelector('#ad-keep') || el.querySelector('#ad-boost') || el.querySelector('#ads');
      if (target && target.scrollIntoView) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  // --- Free adverts: three videos made from the event's details ----------------------------
  // Previews play straight away in the page (advert-kit/optN.html in a sandboxed
  // frame, with the soundtrack); the MP4s to download are made by the ad-videos
  // function's job and take a few minutes.
  var POSTER_T = { 1: 10.5, 2: 9.6, 3: 4.2 };
  function freeAdverts(box, ctx, ev, advertise) {
    var esc = ctx.esc;
    if (!window.DayliAdvert || ev.status === 'cancelled') return;
    var finished = Date.parse(ev.ends_at || ev.starts_at) < Date.now();
    if (finished) return;
    var canAdvertise = ev.status === 'published';
    var advert = null;
    var files = {};
    var state = null; // null | 'queued' | 'making' | 'done' | 'failed'
    var shown = false;
    var playing = null;
    var timer = null;

    function call(body) {
      return ctx.sb.functions.invoke('ad-videos', { body: body }).then(function (res) {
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
    function details() {
      return Promise.all([
        ctx.sb
          .from('public_events')
          .select('title, description, category, starts_at, ends_at, timezone, venue_name, address, is_free, price_from_pence, tagline, highlights, cover_image_path')
          .eq('id', ev.id)
          .maybeSingle(),
        ctx.sb.auth.getUser().then(function (u) {
          var id = u && u.data && u.data.user && u.data.user.id;
          return id ? ctx.sb.from('organisers').select('name').eq('user_id', id).maybeSingle() : { data: null };
        }),
      ]).then(function (r) {
        var row = r[0].data;
        if (!row) throw new Error('not_found');
        var photo = row.cover_image_path ? ctx.sb.storage.from('hero').getPublicUrl(row.cover_image_path).data.publicUrl : '';
        var base = new URL('advert-kit/', location.href).href;
        advert = window.DayliAdvert.build(row, { photo: photo, organiser: (r[1].data && r[1].data.name) || '', base: base });
      });
    }
    function line() {
      if (state === 'queued' || state === 'making') return 'Making your videos to download. It takes about 3 minutes, and you can leave this page.';
      if (state === 'done') return 'Ready. Download them to post on your own Instagram, Facebook or TikTok.';
      if (state === 'failed') return 'Your videos to download couldn’t be made this time.';
      return '';
    }
    function draw() {
      var html =
        '<div class="card ad-card" id="ad-free"><h3>Your free adverts</h3>' +
        '<p class="muted small">Three 12-second videos with music, made from your event’s details. Post them yourself, or let Dayli run one as a paid advert on Facebook and Instagram.</p>';
      if (!shown) {
        html += '<button type="button" class="btn primary block" data-free-make>Make my free adverts</button></div>';
        box.innerHTML = html;
        box.querySelector('[data-free-make]').onclick = function () {
          make(this);
        };
        return;
      }
      html +=
        '<div class="ad-free">' +
        STYLES.slice(0, 3)
          .map(function (st) {
            var mp4 = files['advert-style' + st.n + '.mp4'];
            return (
              '<div class="ad-free-card"><div class="ad-free-frame"><iframe title="' + esc(st.name) + ' advert" sandbox="allow-scripts" tabindex="-1" src="advert-kit/opt' + st.n +
              '.html#' + encodeURIComponent(JSON.stringify(advert)) + '" data-n="' + st.n + '"></iframe>' +
              '<button type="button" class="ad-free-play" data-play="' + st.n + '" aria-label="Play with sound"><span aria-hidden="true"></span></button></div>' +
              '<b>' + esc(st.name) + '</b>' +
              (mp4 ? '<a class="btn small block" href="' + esc(mp4) + '" download="dayli-advert-' + st.n + '.mp4">Download video</a>' : '') +
              (canAdvertise ? '<button type="button" class="btn small block" data-use="' + st.n + '">Advertise it from £10</button>' : '') +
              '</div>'
            );
          })
          .join('') +
        '</div>' +
        '<p class="muted small" data-free-line>' + esc(line()) + '</p>' +
        (state === 'failed' ? '<button type="button" class="btn small" data-free-again>Try again</button> ' : '') +
        (state === 'done' ? '<button type="button" class="btn small" data-free-again>Make them again</button> ' : '') +
        '<p class="muted small">Changed your event? Make them again to update the videos. The words come from your event’s title, date, place, price and highlights.</p>' +
        '</div>';
      stop();
      box.innerHTML = html;
      wire();
    }
    function fit() {
      Array.prototype.slice.call(box.querySelectorAll('.ad-free-frame')).forEach(function (f) {
        var i = f.querySelector('iframe');
        if (i) i.style.transform = 'scale(' + f.clientWidth / 1080 + ')';
      });
    }
    function post(n, t) {
      var i = box.querySelector('iframe[data-n="' + n + '"]');
      if (i && i.contentWindow) i.contentWindow.postMessage({ t: t }, '*');
    }
    function stop() {
      if (!playing) return;
      playing.audio.pause();
      cancelAnimationFrame(playing.raf);
      var b = box.querySelector('[data-play="' + playing.n + '"]');
      if (b) b.classList.remove('on');
      post(playing.n, POSTER_T[playing.n]);
      playing = null;
    }
    function play(n) {
      var was = playing && playing.n;
      stop();
      if (was === n) return;
      var audio = new Audio('advert-kit/track' + n + '.m4a');
      var p = { n: n, audio: audio, raf: 0 };
      playing = p;
      var b = box.querySelector('[data-play="' + n + '"]');
      if (b) b.classList.add('on');
      function tick() {
        if (playing !== p) return;
        post(n, Math.min(12, audio.currentTime));
        if (audio.ended) return stop();
        p.raf = requestAnimationFrame(tick);
      }
      var go = audio.play();
      if (go && go.catch) go.catch(function () {});
      p.raf = requestAnimationFrame(tick);
    }
    function wire() {
      fit();
      Array.prototype.slice.call(box.querySelectorAll('iframe')).forEach(function (i) {
        i.onload = function () {
          post(Number(i.dataset.n), POSTER_T[i.dataset.n]);
        };
      });
      Array.prototype.slice.call(box.querySelectorAll('[data-play]')).forEach(function (b) {
        b.onclick = function () {
          play(Number(b.dataset.play));
        };
      });
      Array.prototype.slice.call(box.querySelectorAll('[data-use]')).forEach(function (b) {
        b.onclick = function () {
          stop();
          advertise(Number(b.dataset.use));
        };
      });
      var again = box.querySelector('[data-free-again]');
      if (again) {
        again.onclick = function () {
          start(again);
        };
      }
    }
    function errText(err) {
      var m = String((err && err.message) || err || '');
      if (/too_many/.test(m)) return 'You’ve made a lot of videos today. Please try again tomorrow.';
      if (/not_available/.test(m)) return 'Videos to download aren’t available right now. The previews above still work.';
      return ctx.friendly(err);
    }
    function start(btn) {
      if (btn) ctx.setBusy(btn, true, 'Starting…');
      return call({ action: 'make', event_id: ev.id }).then(
        function (r) {
          state = (r && r.job && r.job.status) || 'queued';
          files = {};
          draw();
          poll();
        },
        function (err) {
          if (btn) ctx.setBusy(btn, false);
          ctx.toast(errText(err));
        },
      );
    }
    function make(btn) {
      ctx.setBusy(btn, true, 'Making…');
      details().then(
        function () {
          shown = true;
          draw();
          start();
        },
        function (err) {
          ctx.setBusy(btn, false);
          ctx.toast(ctx.friendly(err));
        },
      );
    }
    function poll() {
      clearTimeout(timer);
      if (state !== 'queued' && state !== 'making') return;
      timer = setTimeout(function () {
        if (!document.body.contains(box)) return;
        call({ action: 'status', event_id: ev.id }).then(function (r) {
          var was = state;
          state = (r && r.job && r.job.status) || state;
          files = (r && r.files) || {};
          if (state !== was) draw();
          poll();
        }, poll);
      }, 15000);
    }
    window.addEventListener('resize', fit);
    draw();
    // Made before: show them straight away, with the downloads.
    call({ action: 'status', event_id: ev.id }).then(
      function (r) {
        if (!r || !r.job) return;
        return details().then(function () {
          state = r.job.status;
          files = r.files || {};
          shown = true;
          draw();
          poll();
        });
      },
      function () {},
    );
  }

  // --- Admin: every paid advert ----------------------------------------------------------

  function adminMount(el, ctx) {
    var esc = ctx.esc;
    function load() {
      ctx.rpc('admin_ad_orders').then(draw, function (err) {
        el.innerHTML = ctx.notice('error', esc(ctx.friendly(err)));
      });
    }
    function draw(list) {
      list = list || [];
      var todo = list.filter(function (o) {
        return (o.status === 'paid' || o.status === 'active') && o.run_state === 'to_start';
      }).length;
      el.innerHTML =
        '<div class="card" style="margin-bottom: 16px"><h2>Social adverts' +
        (todo ? ' <span class="tag">' + todo + ' to start</span>' : '') +
        '</h2><p class="muted small">Paid in Dayli HQ on an event’s Tickets page. Start each one on Facebook and Instagram, then mark it running. Refunds go through Stripe’s dashboard and show here.</p>' +
        (list.length
          ? '<div class="cr-list">' +
            list
              .map(function (o) {
                return (
                  '<div class="row between ad-row"><span><b>' +
                  esc(o.event_title) +
                  '</b><span class="muted small" style="display:block">' +
                  esc([o.organiser, o.email, orderLine(o), o.paid_pence ? pounds(o.paid_pence) + ' paid so far' : ''].filter(Boolean).join(' · ')) +
                  (o.slug ? ' · <a href="https://daylicalendar.co.uk/e/' + esc(o.slug) + '" target="_blank" rel="noopener">event page</a>' : '') +
                  '</span></span><span class="row" style="gap: 6px">' +
                  ['to_start', 'running', 'done']
                    .map(function (st) {
                      return (
                        '<button type="button" class="btn small' +
                        (o.run_state === st ? ' primary' : '') +
                        '" data-ad="' +
                        esc(o.id) +
                        '" data-st="' +
                        st +
                        '">' +
                        (st === 'to_start' ? 'To start' : st === 'running' ? 'Running' : 'Done') +
                        '</button>'
                      );
                    })
                    .join('') +
                  '</span></div>'
                );
              })
              .join('') +
            '</div>'
          : '<p class="muted small">None yet.</p>') +
        '</div>';
      Array.prototype.slice.call(el.querySelectorAll('[data-ad]')).forEach(function (b) {
        b.onclick = function () {
          ctx.setBusy(b, true, '…');
          ctx.rpc('admin_ad_order_state', { p_id: b.dataset.ad, p_state: b.dataset.st }).then(load, function (err) {
            ctx.setBusy(b, false);
            ctx.toast(ctx.friendly(err));
          });
        };
      });
    }
    load();
  }

  var api = { mount: mount, adminMount: adminMount, logic: logic };
  if (typeof window !== 'undefined') window.DayliAds = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = logic;
})();
