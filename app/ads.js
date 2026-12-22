/* Dayli HQ: social adverts for an event, on its Advertise page (#/advertise/<id>).
 *   Keep advertising  a weekly amount (£10, £20 recommended, £30 or their
 *                     own) until an end date, paid weekly by card; cancel
 *                     any time (it stops at the end of the week paid for).
 *   Boost it          a one-off amount (£10, £25 recommended, £50 or their own).
 * Dayli's marketing team runs the Facebook and Instagram advert and emails a
 * weekly report. Layout: a banner for the advert that's running (its video,
 * amount, dates, Boost / Change video / Cancel), then one card in three steps:
 * 1 pick a video (the three free adverts, or their own file), 2 every week or
 * just once and how much, 3 pay. Paying goes through the credits Edge Function (actions 'ad'
 * and 'ad_cancel', Stripe Checkout in the same tab, back here with ?ad=<id>);
 * the organiser's orders come from my_ad_orders. Links from emails can pick
 * an option: #/advertise/<id>?ads=keep&amount=20 (or ads=boost; older
 * #/tickets/<id> links with these are sent on to it).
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
    // Layout (option B): a banner for the advert that's running, then one card
    // in three steps: 1 pick a video (the free adverts), 2 how much, 3 pay.
    // The free adverts box is drawn once and kept; the rest redraws on load().
    el.innerHTML =
      '<div class="ad-live-wrap"></div>' +
      '<div class="card ad-card" id="ads"><div class="ad-head"></div>' +
      '<div class="ad-block ad-step" id="ad-step1"><h4><span class="ad-num">1</span>Pick a video</h4>' +
      '<div class="ad-free-wrap"></div><div class="ad-own-wrap"></div><div class="ad-dl-wrap"></div></div>' +
      '<div class="ad-rest"></div></div>';
    var liveEl = el.querySelector('.ad-live-wrap');
    var card = el.querySelector('#ads');
    var headEl = card.querySelector('.ad-head');
    var stepOne = card.querySelector('#ad-step1');
    var freeEl = card.querySelector('.ad-free-wrap');
    var ownEl = card.querySelector('.ad-own-wrap');
    var dlEl = card.querySelector('.ad-dl-wrap');
    var restEl = card.querySelector('.ad-rest');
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
    var mode = query.ads === 'boost' ? 'boost' : 'keep';
    var canPick = false;
    var picked = false; // they chose a video themselves
    var byId = {};
    var free = null;
    var liveOrder = null; // the advert running now, if any
    var wasUsable = false;
    // A scene advert picked for the paid advert ("Use for my paid advert"):
    // { key, shape, name }. Kept for this event while they pay, and added to
    // the advert as its video once it's paid for and the video is made.
    var SCENE_PICK = 'dayli-ad-scene:' + ev.id;
    var scenePick = null;
    try {
      scenePick = JSON.parse(sessionStorage.getItem(SCENE_PICK) || 'null');
    } catch (_) {
      scenePick = null;
    }
    function keepPick(v) {
      scenePick = v;
      try {
        if (v) sessionStorage.setItem(SCENE_PICK, JSON.stringify(v));
        else sessionStorage.removeItem(SCENE_PICK);
      } catch (_) {
        /* private browsing: kept for this page only */
      }
    }
    if (scenePick && !query.ad) style = 4;

    // Without the free adverts (no event details yet), the stock style videos.
    function stockCards() {
      return (
        '<div class="ad-free">' +
        STYLES.slice(0, 3)
          .map(function (st) {
            return (
              '<div class="ad-free-card ad-pick-card" data-n="' + st.n + '"><span class="ad-uses">In your advert</span>' +
              '<div class="ad-free-frame"><video src="ad-styles/style' + st.n + '.mp4" poster="ad-styles/style' + st.n +
              '.jpg" muted playsinline loop preload="none"></video></div>' +
              '<b>' + esc(st.name) + '</b>' +
              '<button type="button" class="btn small block" data-pick="' + st.n + '">Pick this one</button></div>'
            );
          })
          .join('') +
        '</div>'
      );
    }
    // Shows which video is picked, in step 1 and the stock cards.
    function markPick() {
      Array.prototype.slice.call(card.querySelectorAll('.ad-pick-card')).forEach(function (c) {
        var on = canPick && Number(c.dataset.n) === style;
        c.classList.toggle('on', on);
        var b = c.querySelector('[data-pick]');
        if (b) {
          b.hidden = !canPick;
          b.textContent = on ? 'Chosen' : 'Pick this one';
          b.classList.toggle('primary', on);
          b.setAttribute('aria-pressed', String(on));
        }
      });
    }
    // On a phone the videos are a row to swipe: start it at the chosen one.
    function showChosen() {
      var row = freeEl.querySelector('.ad-free');
      var on = row && row.querySelector('.ad-pick-card.on');
      if (on && row.scrollWidth > row.clientWidth) row.scrollLeft = on.offsetLeft - row.firstChild.offsetLeft;
    }
    card.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-pick]');
      if (!b || !card.contains(b)) return;
      if (free) free.stop();
      style = Number(b.dataset.pick);
      picked = true;
      if (scenePick) {
        keepPick(null);
        if (free) free.redraw();
      }
      markPick();
      refresh();
    });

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

    // Running now: still being paid for or shown. The banner shows the weekly
    // one if there is one, otherwise the newest boost.
    function isRunning(o) {
      return !o.refunded && o.run_state !== 'done' && (o.status === 'paid' || o.status === 'active' || o.status === 'cancelled');
    }
    function banner(main, others) {
      var weekly = main.kind === 'keep';
      var stats = weekly
        ? [
            [pounds(main.pence), 'a week'],
            [main.ends_on ? shortDay(main.ends_on) : '–', main.status === 'cancelled' ? 'cancelled, runs until' : 'stops after'],
            [pounds(main.paid_pence || 0), 'paid so far'],
            ['Weekly', 'report by email'],
          ]
        : [
            [pounds(main.pence), 'boost'],
            [main.run_state === 'to_start' ? 'Soon' : 'Now', main.run_state === 'to_start' ? 'starting' : 'running'],
            [pounds(main.paid_pence || main.pence), 'paid'],
            ['Weekly', 'report by email'],
          ];
      var starting = main.run_state === 'to_start';
      return (
        '<div class="ad-live">' +
        '<div class="ad-live-frame ad-free-frame" data-live-style="' + esc(String(main.style || 1)) + '"></div>' +
        '<div class="ad-live-body"><div class="row between ad-live-top"><h2>' +
        (starting ? 'Your advert starts soon' : 'Your advert is running') +
        '</h2><span class="ad-chip">' + (starting ? 'Starting soon' : 'Running') + '</span></div>' +
        '<p class="small">On Facebook and Instagram, shown to people near the event who are most likely to buy. Video: ' +
        esc(styleName(main.style)) +
        (main.style === 4 && !main.has_video && !main.has_image ? ' (waiting for your file)' : '') +
        '.</p>' +
        '<div class="ad-live-stats">' +
        stats
          .map(function (s) {
            return '<div><b>' + esc(s[0]) + '</b>' + esc(s[1]) + '</div>';
          })
          .join('') +
        '</div>' +
        '<div class="row ad-live-btns">' +
        (canBuy() ? '<button type="button" class="btn small" data-go-boost>Boost it</button>' : '') +
        '<button type="button" class="btn small" data-edit="' + esc(main.id) + '">Change video</button>' +
        (weekly && main.status === 'active' ? '<button type="button" class="btn small" data-cancel="' + esc(main.id) + '">Cancel weekly</button>' : '') +
        '</div>' +
        editPanel(main) +
        (others.length
          ? '<div class="ad-live-more">' +
            others
              .map(function (o) {
                return (
                  '<div class="row between ad-row"><span>' + esc(orderLine(o)) + '</span>' +
                  (isRunning(o) ? '<button type="button" class="btn small" data-edit="' + esc(o.id) + '">Change video</button>' : '') +
                  '</div>' + (isRunning(o) ? editPanel(o) : '')
                );
              })
              .join('') +
            '</div>'
          : '') +
        '</div></div>'
      );
    }
    // "16 Jan" from "2027-01-16".
    function shortDay(iso) {
      return new Date(String(iso).slice(0, 10) + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: TZ });
    }
    function canBuy() {
      return ev.status === 'published' && Date.parse(ev.ends_at || ev.starts_at) > Date.now();
    }

    function draw(orders) {
      orders.forEach(function (o) {
        byId[o.id] = o;
      });
      var running = orders.filter(isRunning);
      var main =
        running.filter(function (o) {
          return o.kind === 'keep';
        })[0] || running[running.length - 1];
      var others = orders.filter(function (o) {
        return o !== main;
      });
      var hasWeekly = orders.some(function (o) {
        return o.kind === 'keep' && o.status === 'active';
      });
      var weeklyOk = range.ok && !hasWeekly;
      if (!weeklyOk) mode = 'boost';
      canPick = canBuy();
      liveOrder = main && !main.refunded && main.run_state !== 'done' ? main : null;
      // A boost starts with the running advert's video.
      if (main && !picked && !scenePick && main.style) style = main.style;

      if (!free) {
        if (canPick) {
          if (!freeEl.firstChild) freeEl.innerHTML = stockCards();
        } else stepOne.hidden = true;
      }
      // The scene adverts offer "Use for my paid advert" once there's one to use it in.
      var usable = canPick || !!liveOrder;
      if (free && usable !== wasUsable) free.redraw();
      wasUsable = usable;
      liveEl.innerHTML = main ? banner(main, others) : '';
      if (main && free) free.showIn(liveEl.querySelector('[data-live-style]'));

      var head =
        '<h3>' + (!canPick ? 'Your free adverts' : main ? 'Boost your advert' : 'Create an advert') + '</h3>' +
        '<p class="muted small">' +
        (canPick
          ? 'Free videos made from your event. Download them to post yourself, or let Dayli’s marketing team run one as an advert on Facebook and Instagram, shown to people near the event who are most likely to buy. Most of what you pay goes on the advert itself.'
          : 'Free videos made from your event, to download and post yourself.') +
        '</p>';
      if (query.ad) head += '<div class="notice info">Thanks, your payment went through. We’ll start your advert and email you when it’s running.</div>';
      if (query.ad_cancelled) head += '<p class="muted small">Payment cancelled. Nothing was charged.</p>';
      if (!main && others.length) {
        head +=
          '<div class="ad-list">' +
          others
            .map(function (o) {
              return '<div class="row between ad-row"><span>' + esc(orderLine(o)) + '</span></div>';
            })
            .join('') +
          '</div>';
      }
      headEl.innerHTML = head;
      stepOne.querySelector('h4').innerHTML = canPick ? '<span class="ad-num">1</span>Pick a video' : 'Videos';
      ownEl.innerHTML = canPick
        ? scenePick
          ? '<div class="ad-pick-card ad-own-pick on" data-n="4"><span class="ad-style-own" aria-hidden="true">✓</span>' +
            '<span><b>' + esc(scenePick.name || 'Your scene advert') + '</b><span class="muted small">The filmed scene advert you picked below. Added to your advert after paying.</span></span></div>'
          : '<div class="ad-pick-card ad-own-pick" data-n="4"><span class="ad-style-own" aria-hidden="true">+</span>' +
            '<span><b>My own video or picture</b><span class="muted small">Upload it after paying. You can change it any time.</span></span>' +
            '<button type="button" class="btn small" data-pick="4">Pick this one</button></div>'
        : '';
      markPick();
      showChosen();

      if (!canPick) {
        restEl.innerHTML =
          '<p class="muted small">' + (ev.status === 'published' ? 'This event has finished.' : 'Publish your event to advertise it.') + '</p>';
        wire();
        return;
      }
      var html = '<div class="ad-block ad-step" id="ad-step2"><h4><span class="ad-num">2</span>Choose how much</h4>';
      if (weeklyOk) {
        html +=
          '<div class="ad-seg" role="group" aria-label="How often">' +
          '<button type="button" data-mode="keep" aria-pressed="' + (mode === 'keep') + '"' + (mode === 'keep' ? ' class="on"' : '') + '>Every week</button>' +
          '<button type="button" data-mode="boost" aria-pressed="' + (mode === 'boost') + '"' + (mode === 'boost' ? ' class="on"' : '') + '>Just once</button></div>';
        html +=
          '<div id="ad-keep"' + (mode === 'keep' ? '' : ' hidden') + '><p class="muted small">A weekly amount, until the date you choose. Cancel any time.</p>' +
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
          '" /></label></div>';
      }
      html +=
        '<div id="ad-boost"' + (mode === 'boost' ? '' : ' hidden') + '><p class="muted small">' +
        (main ? 'A one-off top-up to show your advert to more people, for example before an early-bird deadline.' : 'A one-off amount, shown over the next few days.') +
        '</p>' +
        options('boost', BOOST, false) +
        '<label class="field ad-own" data-own="boost"' +
        (own.boost ? '' : ' hidden') +
        '><span>Amount (£10 to £500)</span><input type="number" inputmode="numeric" min="10" max="500" step="1" value="' +
        (own.boost ? pick.boost : '') +
        '" data-own-input="boost" /></label></div></div>';
      html +=
        '<div class="ad-paybar"><div class="ad-paybar-sum"><span class="ad-num">3</span><span><b id="ad-sum"></b>' +
        '<span class="muted small" id="ad-keep-sum"></span></span></div>' +
        '<button type="button" class="btn primary" data-pay></button></div>' +
        '<p class="muted small">Pay securely by card, Apple Pay or Google Pay with Stripe. Numbers of people are estimates from Dayli’s adverts so far, not a promise. If an advert can’t run, you get your money back.</p>';
      restEl.innerHTML = html;
      wire();
      var paidNow = query.ad && byId[query.ad];
      if (paidNow && scenePick && !scenePick.order) {
        keepPick(Object.assign({}, scenePick, { order: paidNow.id }));
        attachScene();
      } else if (paidNow && paidNow.style === 4 && !paidNow.has_video && !paidNow.has_image) {
        var panel = document.getElementById('ad-edit-' + paidNow.id);
        if (panel) {
          panel.hidden = false;
          if (panel.scrollIntoView) panel.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }
      if (query.ads) {
        var target = document.getElementById('ad-step2');
        if (target && target.scrollIntoView) target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }

    function amountOf(kind) {
      if (!own[kind]) return pick[kind];
      var input = el.querySelector('[data-own-input="' + kind + '"]');
      return cleanAmount(input && input.value);
    }
    function refresh() {
      var btn = el.querySelector('[data-pay]');
      if (!btn) return;
      var a = amountOf(mode);
      var sum = el.querySelector('#ad-sum');
      var note = el.querySelector('#ad-keep-sum');
      var end = el.querySelector('#ad-end');
      note.textContent = '';
      if (mode === 'keep') {
        var ok = end && end.value && end.value >= range.min && end.value <= range.max;
        btn.disabled = !a || !ok;
        btn.textContent = a ? 'Pay £' + a + ' and start' : 'Choose an amount';
        sum.textContent = a ? '£' + a + ' a week' + (ok ? ' until ' + longDate(end.value) : '') : 'Choose an amount';
        note.textContent =
          a && ok
            ? 'Up to ' + weeksUntil(end.value) + ' weekly payments, the first today. Video: ' + styleName(style) + '.'
            : ok
              ? ''
              : 'Choose a date between ' + longDate(range.min) + ' and ' + longDate(range.max) + '.';
      } else {
        btn.disabled = !a;
        btn.textContent = a ? 'Pay £' + a : 'Choose an amount';
        sum.textContent = a ? '£' + a + (el.querySelector('.ad-live') ? ' boost, ' + reach(a).replace(/ people$/, ' more people') : ' once, ' + reach(a)) : 'Choose an amount';
        note.textContent = a ? 'One payment. Video: ' + styleName(style) + '.' : '';
      }
    }
    function setMode(m) {
      mode = m;
      Array.prototype.slice.call(el.querySelectorAll('[data-mode]')).forEach(function (x) {
        var on = x.dataset.mode === m;
        x.classList.toggle('on', on);
        x.setAttribute('aria-pressed', String(on));
      });
      var k = el.querySelector('#ad-keep');
      var b = el.querySelector('#ad-boost');
      if (k) k.hidden = m !== 'keep';
      if (b) b.hidden = m !== 'boost';
      refresh();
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
      Array.prototype.slice.call(el.querySelectorAll('[data-mode]')).forEach(function (b) {
        b.onclick = function () {
          setMode(b.dataset.mode);
        };
      });
      var go = el.querySelector('[data-go-boost]');
      if (go) {
        go.onclick = function () {
          setMode('boost');
          var target = document.getElementById('ad-step1');
          if (target && target.scrollIntoView) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        };
      }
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
      var pay = el.querySelector('[data-pay]');
      if (pay) {
        pay.onclick = function () {
          var kind = mode;
          var a = amountOf(kind);
          if (!a) return ctx.toast(whyNot('bad_amount'));
          var end = el.querySelector('#ad-end');
          if (kind === 'keep' && !(end && end.value >= range.min && end.value <= range.max)) return ctx.toast(whyNot('bad_end'));
          ctx.setBusy(pay, true, 'Opening payment…');
          invoke({ action: 'ad', event_id: ev.id, kind: kind, pounds: a, ends_on: kind === 'keep' ? end.value : undefined, style: style }).then(
            function (r) {
              if (r && r.url) location.href = r.url;
              else throw new Error('failed');
            },
            function (err) {
              ctx.setBusy(pay, false);
              refresh();
              ctx.toast(errText(err));
            },
          );
        };
      }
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

    // "Use for my paid advert" on a scene advert.
    function useScene(key, shape, name) {
      if (canPick) {
        // Before paying: it becomes the advert's video (style 4, added after).
        keepPick({ key: key, shape: shape, name: name });
        style = 4;
        picked = true;
        if (free) {
          if (free.fileFor(key, shape)) free.redraw();
          else free.make(key);
        }
        draw(Object.keys(byId).map(function (k) {
          return byId[k];
        }));
        var step = document.getElementById('ad-step2');
        if (step && step.scrollIntoView) step.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }
      if (!liveOrder) return ctx.toast('There’s no paid advert for this event to use it in.');
      if (!window.confirm('Use ' + name + ' in your running advert? Dayli’s marketing team will switch to it at their next check.')) return;
      keepPick({ key: key, shape: shape, name: name, order: liveOrder.id });
      if (free && !free.fileFor(key, shape)) free.make(key);
      attachScene();
    }
    // Adds the picked scene advert to its paid advert once the video is made
    // (it's copied in as the advert's own video).
    var attaching = false;
    function attachScene() {
      var pickNow = scenePick;
      if (!pickNow || !pickNow.order || attaching || !free) return;
      var url = free.fileFor(pickNow.key, pickNow.shape);
      if (!url) return; // made later: free adverts call back with the files
      attaching = true;
      ctx.sb.auth
        .getUser()
        .then(function (u) {
          var uid = u && u.data && u.data.user && u.data.user.id;
          if (!uid) throw new Error('Please sign in again.');
          return fetch(url)
            .then(function (r) {
              if (!r.ok) throw new Error('That video didn’t load. Please try again.');
              return r.blob();
            })
            .then(function (blob) {
              var path = uid + '/' + pickNow.order + '/video.mp4';
              return ctx.sb.storage
                .from('ad-media')
                .upload(path, blob, { upsert: true, contentType: 'video/mp4' })
                .then(function (r) {
                  if (r.error) throw new Error('That video didn’t save. Please try again.');
                  return ctx.rpc('ad_set_style', { p_order: pickNow.order, p_style: 4, p_video: path, p_image: null, p_consent: true });
                });
            });
        })
        .then(
          function () {
            attaching = false;
            keepPick(null);
            ctx.toast('Your advert will use ' + (pickNow.name || 'that video') + '.');
            if (free) free.redraw();
            load();
          },
          function (err) {
            attaching = false;
            ctx.toast(ctx.friendly(err));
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
    var hooks = {
      canUse: function () {
        return canPick || !!liveOrder;
      },
      chosen: function () {
        return scenePick && scenePick.key;
      },
      use: useScene,
      files: function () {
        if (scenePick && scenePick.order) setTimeout(attachScene, 0);
      },
    };
    free = freeAdverts(freeEl, dlEl, ctx, ev, function (ok) {
      if (!ok) {
        // No previews: the stock style videos instead.
        free = null;
        if (canPick) freeEl.innerHTML = stockCards();
        else if (!ownEl.firstChild) stepOne.hidden = true;
      } else {
        // The previews are in: the running advert's video in the banner too.
        var spot = liveEl.querySelector('[data-live-style]');
        if (spot && !spot.firstChild) free.showIn(spot);
      }
      markPick();
      showChosen();
    }, hooks);
    load();
  }

  // --- Free adverts: videos made from the event's details ------------------------------------
  // Previews play straight away in the page (advert-kit/optN.html, or for a
  // filmed scene advert-kit/scene.html over the scene's clip, in a sandboxed
  // frame, with the soundtrack); the MP4s to download are made by the
  // ad-videos function's job when the organiser ticks some and asks for them,
  // and take a few minutes. The drawn ones are step 1 of the advert card: the
  // pick buttons are wired by mount. drawn(ok) runs after each drawing (ok
  // false: the event's details couldn't be read). Gives { stop, showIn }, or
  // null when there's nothing to show.
  var POSTER_T = { 1: 10.5, 2: 9.6, 3: 4.2 };
  var SCENE_T = 8;
  var SCENE_STYLES = ['Big title', 'Ticket', 'Now you do'];
  // Styles 2 and 3 open on a short AI-made clip (a ticket in a hand, someone on
  // a sofa) before the event's own scene: [clip, seconds].
  var OPENER = { 2: ['ticket', 2], 3: ['sofa', 4.5] };
  // hooks (from mount, for the paid advert): use(key, shape) when they press
  // "Use for my paid advert", canUse() whether to offer it, files(files) with
  // each status answer. Gives { stop, showIn, fileFor, make } too.
  function freeAdverts(box, dlBox, ctx, ev, drawn, hooks) {
    hooks = hooks || {};
    var esc = ctx.esc;
    var kit = window.DayliAdvert;
    if (!kit || ev.status === 'cancelled') return null;
    var finished = Date.parse(ev.ends_at || ev.starts_at) < Date.now();
    if (finished) return null;
    var advert = null;
    var words = null; // for the scene adverts
    var shown = []; // scene ids on show: the two that suit the event, then any added
    var files = {};
    var pending = null; // the job under way: { status, sets }
    var failed = false; // the last job didn't finish
    var ticked = {}; // 'style1', 'market-2': ticked to download
    var shape = '916'; // the scene adverts' shape: '916' (9:16) or '45' (4:5)
    var boxHtml = '';
    var playing = null;
    var timer = null;
    var spots = []; // other places showing a preview (the running advert's banner)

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
          .select('title, description, category, starts_at, ends_at, timezone, venue_name, address, is_free, price_from_pence, ticketing, tagline, highlights, cover_image_path')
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
        var o = { photo: photo, organiser: (r[1].data && r[1].data.name) || '', base: base };
        advert = kit.build(row, o);
        words = kit.scene(row, o);
        kit.scenesFor(row).forEach(show);
      });
    }
    function show(id) {
      if (shown.indexOf(id) < 0 && sceneName(id)) shown.push(id);
    }
    function sceneOf(id) {
      return kit.SCENES.filter(function (x) {
        return x.id === id;
      })[0];
    }
    function sceneName(id) {
      var sc = sceneOf(id);
      return sc ? sc.name : '';
    }
    // A ticked video's file, in the shape shown: advert-market-2(-45).mp4.
    function fileName(key, ext) {
      return 'advert-' + key + (/^style/.test(key) || shape !== '45' ? '' : '-45') + '.' + (ext || 'mp4');
    }
    // From the status answer: what's made, what's under way.
    function took(r) {
      files = (r && r.files) || {};
      pending = (r && r.pending) || null;
      failed = !pending && !!(r && r.job && r.job.status === 'failed');
      Object.keys(files).forEach(function (f) {
        var m = /^advert-([a-z][a-z-]*?)-[123](?:-45)?\.mp4$/.exec(f);
        if (m) show(m[1]);
      });
      ((pending && pending.sets) || []).forEach(function (id) {
        if (id !== 'drawn') show(id);
      });
      if (hooks.files) hooks.files(files, !!pending);
    }
    function line() {
      if (pending) return 'Making your videos to download. It takes about 5 minutes, and you can leave this page.';
      if (failed) return 'Your last videos couldn’t be made. Tick them and press Download to try again.';
      return 'To post them yourself on Instagram, Facebook or TikTok, tick the videos you want, here or above, and download them. The first time, they take about 5 minutes to make.';
    }
    function tickBox(key, name) {
      return (
        '<label class="ad-tick"><input type="checkbox" data-tick="' + key + '" aria-label="Download ' + esc(name) + '"' +
        (ticked[key] ? ' checked' : '') + ' /></label>'
      );
    }
    function frameHtml(n) {
      var st = STYLES[n - 1];
      return (
        '<iframe title="' + esc(st.name) + ' advert" sandbox="allow-scripts" tabindex="-1" src="advert-kit/opt' + n +
        '.html#' + encodeURIComponent(JSON.stringify(advert)) + '" data-t="' + POSTER_T[n] + '"></iframe>' +
        '<button type="button" class="ad-free-play" data-play="' + n + '" aria-label="Play with sound"><span aria-hidden="true"></span></button>'
      );
    }
    function sceneHtml(id, n) {
      var name = SCENE_STYLES[n - 1] + ', ' + sceneName(id);
      var real = (sceneOf(id) || {}).real;
      var head = [n, shape === '45' ? '45' : '', real ? 'real' : ''].filter(Boolean).join(',');
      var open = OPENER[n];
      var key = id + '-' + n;
      return (
        '<div class="ad-free-card ad-scene-card"><div class="ad-free-frame" data-scene="' + n + '">' +
        '<video muted playsinline preload="none" poster="advert-kit/scenes/' + id + '.jpg" src="advert-kit/scenes/' + id + '-s.mp4"></video>' +
        (open
          ? '<video class="ad-opener" muted playsinline preload="none" src="advert-kit/scenes/' + open[0] + '-s.mp4" data-cut="' + open[1] + '" hidden></video>'
          : '') +
        '<iframe title="' + esc(name) + ' advert" sandbox="allow-scripts" tabindex="-1" src="advert-kit/scene.html#' + head + '|' +
        encodeURIComponent(JSON.stringify(words)) + '" data-t="' + SCENE_T + '"></iframe>' +
        '<button type="button" class="ad-free-play" data-play="' + n + '" aria-label="Play ' + esc(name) + ' with sound"><span aria-hidden="true"></span></button>' +
        tickBox(key, name) +
        '</div><b>' + esc(SCENE_STYLES[n - 1]) + '<span class="muted small">' + esc(sceneName(id)) + '</span></b>' +
        (hooks.canUse && hooks.canUse()
          ? '<button type="button" class="linkish small ad-use" data-use="' + key + '"' + (hooks.chosen && hooks.chosen() === key ? ' aria-pressed="true"' : '') + '>' +
            (hooks.chosen && hooks.chosen() === key ? 'In your paid advert' : 'Use for my paid advert') + '</button>'
          : '') +
        '</div>'
      );
    }
    function count() {
      return Object.keys(ticked).filter(function (k) {
        return ticked[k];
      }).length;
    }
    function draw() {
      if (!advert) {
        box.innerHTML = boxHtml = '<p class="muted small">Loading your videos…</p>';
        return;
      }
      var more = kit.SCENES.filter(function (x) {
        return shown.indexOf(x.id) < 0;
      });
      var html =
        '<div class="ad-free">' +
        STYLES.slice(0, 3)
          .map(function (st) {
            return (
              '<div class="ad-free-card ad-pick-card" data-n="' + st.n + '"><span class="ad-uses">In your advert</span>' +
              '<div class="ad-free-frame">' + frameHtml(st.n) + tickBox('style' + st.n, st.name) + '</div>' +
              '<b>' + esc(st.name) + '</b>' +
              '<button type="button" class="btn small block" data-pick="' + st.n + '" hidden>Pick this one</button>' +
              '</div>'
            );
          })
          .join('') +
        '</div>' +
        '<p class="muted small ad-swipe">Swipe to see all 3 videos.</p>';
      var scenes =
        '<h4 class="ad-scenes-head">On a filmed scene</h4>' +
        '<p class="muted small">The same words over a short film. The sport scenes are real film; the others are made with AI and say “Illustrative scene” in the corner.</p>' +
        '<div class="ad-seg ad-shape" role="group" aria-label="Shape">' +
        '<button type="button" data-shape="916" aria-pressed="' + (shape === '916') + '"' + (shape === '916' ? ' class="on"' : '') + '>Tall 9:16 · Reels, Stories</button>' +
        '<button type="button" data-shape="45" aria-pressed="' + (shape === '45') + '"' + (shape === '45' ? ' class="on"' : '') + '>4:5 · Feed</button></div>' +
        '<div class="ad-scenes' + (shape === '45' ? ' s45' : '') + '">' +
        shown
          .map(function (id) {
            return sceneHtml(id, 1) + sceneHtml(id, 2) + sceneHtml(id, 3);
          })
          .join('') +
        (more.length
          ? '<label class="ad-more"><span class="ad-more-plus" aria-hidden="true">+</span><b>More scenes</b>' +
            '<select data-more aria-label="More scenes"><option value="">Pick one</option>' +
            more
              .map(function (x) {
                return '<option value="' + x.id + '">' + esc(x.name) + '</option>';
              })
              .join('') +
            '</select></label>'
          : '') +
        '</div>';
      var n = count();
      var dl =
        scenes +
        '<p class="muted small" data-free-line>' + esc(line()) + '</p>' +
        '<button type="button" class="btn small primary" data-free-dl' + (n ? '' : ' disabled') + '>Download selected (' + n + ')</button> ' +
        '<p class="muted small">Changed your event? The videos use its title, date, place, price and highlights, so tick them and press Make again to update them.' +
        ' <button type="button" class="btn small" data-free-again' + (n && !pending ? '' : ' hidden') + '>Make again</button></p>';
      stop();
      // The drawn row stays as it is unless it changed (redrawing it stops its
      // previews loading).
      if (html !== boxHtml) box.innerHTML = boxHtml = html;
      dlBox.innerHTML = dl;
      wire();
      drawn(true);
    }
    // In step 1's row or the download box.
    function all(q) {
      return Array.prototype.slice.call(box.querySelectorAll(q)).concat(Array.prototype.slice.call(dlBox.querySelectorAll(q)));
    }
    function frames() {
      spots = spots.filter(function (s) {
        return document.body.contains(s);
      });
      return all('.ad-free-frame').concat(spots);
    }
    function fit() {
      frames().forEach(function (f) {
        var i = f.querySelector('iframe');
        if (i && f.clientWidth) i.style.transform = 'scale(' + f.clientWidth / 1080 + ')';
      });
    }
    function post(frame, t) {
      var i = frame && frame.querySelector('iframe');
      if (i && i.contentWindow) i.contentWindow.postMessage({ t: t }, '*');
    }
    function stop() {
      if (!playing) return;
      playing.audio.pause();
      cancelAnimationFrame(playing.raf);
      playing.btn.classList.remove('on');
      Array.prototype.slice.call(playing.frame.querySelectorAll('video')).forEach(function (v) {
        v.pause();
        v.style.filter = '';
        if (v.classList.contains('ad-opener')) v.hidden = true;
        v.load(); // back to its still
      });
      var i = playing.frame.querySelector('iframe');
      post(playing.frame, Number(i && i.dataset.t) || 0);
      playing = null;
    }
    function play(btn) {
      var frame = btn.closest('.ad-free-frame');
      var n = Number(btn.dataset.play);
      var was = playing && playing.btn;
      stop();
      if (was === btn) return;
      var scene = frame.dataset.scene;
      var audio = new Audio('advert-kit/' + (scene ? 'scene-track' : 'track') + n + '.m4a');
      var video = frame.querySelector('video:not(.ad-opener)');
      var opener = frame.querySelector('.ad-opener');
      var cut = opener ? Number(opener.dataset.cut) : 0;
      var p = { n: n, frame: frame, btn: btn, audio: audio, raf: 0 };
      playing = p;
      btn.classList.add('on');
      function sync(v, at) {
        if (v && Math.abs(v.currentTime - at) > 0.3) v.currentTime = at;
      }
      function tick() {
        if (playing !== p) return;
        var t = Math.min(12, audio.currentTime);
        post(frame, t);
        if (opener) {
          opener.hidden = t >= cut;
          if (t < cut) sync(opener, t);
        }
        sync(video, Math.max(0, t - cut));
        // Style 2: the scene comes in blurred and sharpens.
        if (video && n === 2 && scene) video.style.filter = t >= cut && t < cut + 2 ? 'blur(' + Math.round(10 * (1 - Math.max(0, t - cut - 1.3) / 0.7)) + 'px)' : '';
        if (audio.ended) return stop();
        p.raf = requestAnimationFrame(tick);
      }
      [video, opener].forEach(function (v) {
        if (!v) return;
        var vp = v.play();
        if (vp && vp.catch) vp.catch(function () {});
      });
      var go = audio.play();
      if (go && go.catch) go.catch(function () {});
      p.raf = requestAnimationFrame(tick);
    }
    function wireFrames(root) {
      Array.prototype.slice.call(root.querySelectorAll('iframe')).forEach(function (i) {
        i.onload = function () {
          post(i.parentNode, Number(i.dataset.t) || 0);
        };
      });
      Array.prototype.slice.call(root.querySelectorAll('[data-play]')).forEach(function (b) {
        b.onclick = function () {
          play(b);
        };
      });
    }
    function counted() {
      var n = count();
      var b = dlBox.querySelector('[data-free-dl]');
      if (b) {
        b.disabled = !n;
        b.textContent = 'Download selected (' + n + ')';
      }
      var again = dlBox.querySelector('[data-free-again]');
      if (again) again.hidden = !n || !!pending;
    }
    function wire() {
      fit();
      wireFrames(box);
      wireFrames(dlBox);
      all('[data-tick]').forEach(function (c) {
        c.onchange = function () {
          ticked[c.dataset.tick] = c.checked;
          counted();
        };
      });
      Array.prototype.slice.call(dlBox.querySelectorAll('[data-shape]')).forEach(function (b) {
        b.onclick = function () {
          if (shape === b.dataset.shape) return;
          shape = b.dataset.shape;
          draw();
        };
      });
      Array.prototype.slice.call(dlBox.querySelectorAll('[data-use]')).forEach(function (b) {
        b.onclick = function () {
          if (hooks.use) hooks.use(b.dataset.use, shape, sceneName(setOf(b.dataset.use)) + ', ' + SCENE_STYLES[Number(b.dataset.use.slice(-1)) - 1]);
        };
      });
      var more = dlBox.querySelector('[data-more]');
      if (more) {
        more.onchange = function () {
          if (!more.value) return;
          show(more.value);
          draw();
        };
      }
      var dl = dlBox.querySelector('[data-free-dl]');
      if (dl) {
        dl.onclick = function () {
          download(dl);
        };
      }
      var again = dlBox.querySelector('[data-free-again]');
      if (again) {
        again.onclick = function () {
          make(again, true);
        };
      }
    }
    // What a ticked video is made by: 'drawn' or its scene.
    function setOf(key) {
      return /^style/.test(key) ? 'drawn' : key.replace(/-[123]$/, '');
    }
    function tickedKeys() {
      return Object.keys(ticked).filter(function (k) {
        return ticked[k];
      });
    }
    // Downloads the ticked videos that are made; starts making the rest.
    function download(btn) {
      var keys = tickedKeys();
      var ready = keys.filter(function (k) {
        return files[fileName(k)];
      });
      ready.forEach(function (k, i) {
        setTimeout(function () {
          var a = document.createElement('a');
          a.href = files[fileName(k)];
          a.download = 'dayli-' + fileName(k).replace('-45.', '-4x5.');
          document.body.appendChild(a);
          a.click();
          a.remove();
        }, i * 700);
      });
      if (ready.length < keys.length) make(btn, false);
    }
    // Makes the ticked videos that aren't made yet (all ticked ones: again).
    function make(btn, again) {
      if (pending) {
        ctx.toast('Your videos are still being made. Please try again in a few minutes.');
        return;
      }
      var sets = [];
      tickedKeys().forEach(function (k) {
        var s = setOf(k);
        if ((again || !files[fileName(k)]) && sets.indexOf(s) < 0) sets.push(s);
      });
      return start(sets, btn);
    }
    // Starts a job for these sets: as many as one job makes (12 videos: the
    // drawn styles are 3, a scene 6 in its two shapes); the rest wait.
    function start(sets, btn) {
      if (!sets.length) return;
      var room = 12;
      var now = sets.filter(function (s) {
        var n = s === 'drawn' ? 3 : 6;
        if (n > room) return false;
        room -= n;
        return true;
      });
      var later = now.length < sets.length;
      sets = now;
      if (btn) ctx.setBusy(btn, true, 'Starting…');
      return call({ action: 'make', event_id: ev.id, sets: sets }).then(
        function (r) {
          pending = (r && r.job) || { status: 'queued', sets: sets };
          failed = false;
          if (later) ctx.toast('Making the first ones now. Press Download again for the rest when they’re ready.');
          draw();
          poll();
        },
        function (err) {
          if (btn) ctx.setBusy(btn, false);
          ctx.toast(errText(err));
        },
      );
    }
    // The made file for a scene advert (key like market-2), or '' if it isn't
    // made yet; make(key) starts making it.
    function fileFor(key, sh) {
      return files['advert-' + key + (sh === '45' ? '-45' : '') + '.mp4'] || '';
    }
    function makeOne(key) {
      if (pending) {
        draw();
        return Promise.resolve();
      }
      ticked[key] = true;
      return start([setOf(key)], null);
    }
    // A preview of style n (from the spot's data-live-style) somewhere else.
    function showIn(spot) {
      if (!spot || !advert) return;
      var n = Number(spot.dataset.liveStyle);
      if (n >= 1 && n <= 3) {
        spot.innerHTML = frameHtml(n);
        if (spots.indexOf(spot) < 0) spots.push(spot);
        wireFrames(spot);
        fit();
      } else {
        spot.innerHTML = '<span class="ad-live-own">Your own video or picture</span>';
      }
    }
    function errText(err) {
      var m = String((err && err.message) || err || '');
      if (/too_many/.test(m)) return 'You’ve made a lot of videos today. Please try again tomorrow.';
      if (/not_available/.test(m)) return 'Videos to download aren’t available right now. The previews above still work.';
      return ctx.friendly(err);
    }
    function poll() {
      clearTimeout(timer);
      if (!pending) return;
      timer = setTimeout(function () {
        if (!document.body.contains(box)) return;
        call({ action: 'status', event_id: ev.id }).then(function (r) {
          took(r);
          if (!pending) {
            draw();
            if (!failed) ctx.toast('Your videos are ready. Press Download selected.');
          }
          if (pending) poll();
        }, poll);
      }, 15000);
    }
    window.addEventListener('resize', fit);
    draw();
    // The previews need only the event's details; downloads made before show too.
    Promise.all([
      details(),
      call({ action: 'status', event_id: ev.id }).catch(function () {
        return null;
      }),
    ]).then(
      function (r) {
        if (r[1]) took(r[1]);
        draw();
        poll();
      },
      function () {
        box.innerHTML = boxHtml = '';
        dlBox.innerHTML = '';
        drawn(false);
      },
    );
    return {
      stop: stop,
      showIn: showIn,
      fileFor: fileFor,
      make: makeOne,
      redraw: function () {
        if (advert) draw();
      },
    };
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
