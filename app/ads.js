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
  };

  // --- the section on the Tickets page ------------------------------------------------

  /**
   * ctx: { sb, esc, rpc, toast, friendly, setBusy }. ev: { id, title, status,
   * ends_at }. query: the page's query (ads, amount, ad, ad_cancelled).
   */
  function mount(el, ctx, ev, query) {
    var esc = ctx.esc;
    query = query || {};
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
              return (
                '<div class="row between ad-row"><span>' +
                esc(orderLine(o)) +
                '</span>' +
                (o.kind === 'keep' && o.status === 'active'
                  ? '<button type="button" class="btn small" data-cancel="' + esc(o.id) + '">Cancel</button>'
                  : '') +
                '</div>'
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
      Array.prototype.slice.call(el.querySelectorAll('[data-pay]')).forEach(function (b) {
        b.onclick = function () {
          var kind = b.dataset.pay;
          var a = amountOf(kind);
          if (!a) return ctx.toast(whyNot('bad_amount'));
          var end = el.querySelector('#ad-end');
          if (kind === 'keep' && !(end && end.value >= range.min && end.value <= range.max)) return ctx.toast(whyNot('bad_end'));
          ctx.setBusy(b, true, 'Opening payment…');
          invoke({ action: 'ad', event_id: ev.id, kind: kind, pounds: a, ends_on: kind === 'keep' ? end.value : undefined }).then(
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
