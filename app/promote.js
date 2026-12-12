/* Dayli HQ: Promote.
 *   #/promote   their upcoming events and each one's promotion, a Spotlight
 *               for one (7 or 30 days, paid by card through Stripe, or a free
 *               one), the founding organiser offer, and their referral link.
 *               ?spotlight=<id> after paying.
 * Everything comes from promote_overview() and the prices from
 * promotion_settings (supabase/migrations/20270119000100_promote.sql); paying
 * goes through the credits Edge Function (action 'spotlight'). The admin's
 * list of Spotlights and founding organisers is adminMount() (Admin →
 * Tickets & promoted). Never says how many people will see anything.
 * Plain browser JavaScript; the pure helpers are DayliPromote.logic (and
 * module.exports, for the unit tests in scripts/site/promote.test.mjs). */
(function () {
  'use strict';

  var TZ = 'Europe/London';
  var HQ_APP = 'https://daylihq.co.uk/app/';

  // --- pure helpers (unit-tested) -------------------------------------------------

  /** "£19", "£19.50". */
  function pounds(pence) {
    var p = Number(pence || 0);
    return '£' + (p % 100 === 0 ? String(p / 100) : (p / 100).toFixed(2));
  }
  /** A London date: "8 March 2027" (a "YYYY-MM-DD" date stays that day). */
  function longDate(v) {
    var d = /^\d{4}-\d{2}-\d{2}$/.test(String(v)) ? new Date(String(v) + 'T12:00:00Z') : new Date(v);
    return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: TZ });
  }
  /** "8 March": a London date without the year. */
  function dayMonth(v) {
    var d = /^\d{4}-\d{2}-\d{2}$/.test(String(v)) ? new Date(String(v) + 'T12:00:00Z') : new Date(v);
    return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: TZ });
  }
  /** "Sat 14 Dec", with the year when it isn't this year. */
  function shortDate(iso, now) {
    var d = new Date(iso);
    var n = new Date(now == null ? Date.now() : now);
    var sameYear =
      d.toLocaleDateString('en-GB', { year: 'numeric', timeZone: TZ }) === n.toLocaleDateString('en-GB', { year: 'numeric', timeZone: TZ });
    var o = { weekday: 'short', day: 'numeric', month: 'short', timeZone: TZ };
    if (!sameYear) o.year = 'numeric';
    return d.toLocaleDateString('en-GB', o).replace(/,/g, '');
  }
  /** "Sat 14 Dec, 19:30" */
  function when(iso, now) {
    return shortDate(iso, now) + ', ' + new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: TZ });
  }

  /**
   * What the Promote tab says about one event: "Promoted until <date>",
   * "Founding: promoted free" or "Not promoted".
   */
  function statusOf(ev, now) {
    now = now == null ? Date.now() : now;
    var until = ev.promoted_until && Date.parse(ev.promoted_until) > now ? ev.promoted_until : null;
    if (ev.paused) return { key: 'none', label: 'Not promoted', note: 'Dayli has paused promotion on this event' };
    if (until && ev.kind === 'founding') return { key: 'founding', label: 'Founding: promoted free', note: 'While tickets are on sale' };
    if (until && (ev.kind === 'spotlight' || ev.kind === 'dayli')) {
      return { key: ev.kind === 'spotlight' ? 'paid' : 'dayli', label: 'Promoted until ' + shortDate(until, now), note: '' };
    }
    return { key: 'none', label: 'Not promoted', note: '' };
  }

  var WHY = {
    not_found: 'This event isn’t there any more',
    not_yours: 'This isn’t one of your events',
    not_public: 'Publish it to promote it',
    past: 'This event has finished',
    not_dayli: 'Sell tickets on Dayli to promote it',
    paused: 'Promotion paused by Dayli',
    already_promoted: 'Already promoted until it ends',
    no_free_spotlight: 'You have no free Spotlights left',
    bad_plan: 'Pick 7 or 30 days',
  };
  /** Why an event can't have a Spotlight, in words. */
  function whyNot(code) {
    return WHY[code] || '';
  }
  /** Whether a Spotlight button makes sense: one of the plans can be bought. */
  function canSpotlight(ev) {
    return !ev.problem_week || !ev.problem_month;
  }

  /** The founding panel's words, from promote_overview().founding. */
  function foundingText(f) {
    if (f.on) {
      return {
        title: 'You’re a founding organiser',
        lines: [
          f.promo_on
            ? 'Every event you sell tickets for on Dayli is promoted free while its tickets are on sale, until ' + longDate(f.free_until) + '.'
            : 'Free promotion for founding organisers ran until ' + longDate(f.free_until) + '.',
          f.credits_given ? f.credits + ' free poster credits were added to your Dayli credits.' : '',
          'Your venue page shows a Founding organiser badge.',
        ].filter(Boolean),
      };
    }
    if (f.open) {
      return {
        title: 'Become a founding organiser',
        lines: [
          'Start selling tickets on Dayli by ' +
            longDate(f.sale_by) +
            ' to become a founding organiser: free promotion on every ticketed event until ' +
            dayMonth(f.free_until) +
            ', ' +
            f.credits +
            ' free poster credits and a Founding badge.',
        ],
      };
    }
    return { title: 'Founding organisers', lines: ['The founding organiser offer closed on ' + longDate(f.sale_by) + '.'] };
  }

  /** Their referral link: HQ's create-account page with their code. */
  function referralLink(code, base) {
    return (base || HQ_APP) + '?ref=' + encodeURIComponent(code) + '#/create-account';
  }
  /** A referral code from a page address (?ref=…), or null. */
  function refFromSearch(search) {
    var m = /[?&]ref=([a-z0-9]{6,12})(?:&|$)/i.exec(String(search || ''));
    return m ? m[1].toLowerCase() : null;
  }

  /** What Spotlight includes, in plain words (no reach figures). */
  function includes(prices) {
    var w = prices.week;
    var m = prices.month;
    return [
      'Your event sits at the top of Discover in the Dayli app for people in its area, labelled Promoted.',
      'It goes in that area’s weekly What’s On email from Dayli, labelled Promoted.',
      m.days + ' days also gets one post about your event on Dayli’s Instagram, Facebook and TikTok, made by our team.',
      'It runs from when you pay until the ' + w.days + ' or ' + m.days + ' days are up or your event ends, whichever comes first.',
      'Only events selling tickets on Dayli can be promoted. We can’t promise how many people will see it.',
    ];
  }

  var logic = {
    pounds: pounds,
    longDate: longDate,
    dayMonth: dayMonth,
    shortDate: shortDate,
    statusOf: statusOf,
    whyNot: whyNot,
    canSpotlight: canSpotlight,
    foundingText: foundingText,
    referralLink: referralLink,
    refFromSearch: refFromSearch,
    includes: includes,
  };

  // --- the screen ----------------------------------------------------------------------

  function DayliPromote(ctx) {
    var esc = ctx.esc;
    var $ = ctx.$;
    var $$ = ctx.$$;
    var sb = ctx.sb;

    function invoke(body) {
      return sb.functions.invoke('credits', { body: body }).then(function (res) {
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
      if (m === 'stripe_not_configured') return 'Payments aren’t set up yet.';
      var code = (m.match(/[a-z_]+$/) || [''])[0];
      return whyNot(code) || ctx.friendly(err);
    }
    function homeLink() {
      return /(^|\.)daylihq\.co\.uk$/.test(location.hostname) ? location.origin + location.pathname : HQ_APP;
    }

    var badge = '<span class="pm-badge" title="Founding organiser"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.4 6.8 19.1l1-5.8L3.5 9.2l5.9-.9z"/></svg>Founding organiser</span>';

    function screen(query) {
      query = query || {};
      // The Stripe window, once paid: the page that opened it is waiting.
      if (query.popup && window.opener) {
        ctx.render(
          '<div class="card empty"><h2>' +
            (query.cancelled ? 'Payment cancelled' : 'Thanks!') +
            '</h2><p class="muted">' +
            (query.cancelled ? 'Nothing was charged.' : 'Your Spotlight is starting.') +
            ' You can close this window.</p></div>',
        );
        setTimeout(function () {
          window.close();
        }, 1500);
        return;
      }
      ctx.loading();
      ctx.rpc('promote_overview').then(
        function (d) {
          draw(d, query);
        },
        function (err) {
          ctx.render(ctx.notice('error', esc(ctx.friendly(err))));
        },
      );
    }

    function eventRow(ev, d) {
      var st = statusOf(ev);
      var thumb = ev.cover_image_path
        ? '<img src="' + esc(ctx.coverUrl(ev.cover_image_path)) + '" alt="" loading="lazy" onerror="this.remove()" />'
        : '';
      var action;
      if (canSpotlight(ev)) {
        action = '<button type="button" class="btn small' + (st.key === 'none' ? ' primary' : '') + '" data-spot="' + esc(ev.id) + '">Spotlight</button>';
      } else {
        action = '<span class="muted small pm-why">' + esc(whyNot(ev.problem_week || ev.problem_month)) + '</span>';
      }
      return (
        '<div class="pm-ev">' +
        '<span class="pm-thumb">' +
        esc(String(ev.title || '?').charAt(0).toUpperCase()) +
        thumb +
        '</span>' +
        '<span class="pm-what"><b>' +
        esc(ev.title) +
        '</b><span class="muted small">' +
        esc([when(ev.starts_at), ev.venue_name].filter(Boolean).join(' · ')) +
        (ev.social === 'owed' ? ' · Social post coming' : ev.social === 'done' ? ' · Social post made' : '') +
        '</span></span>' +
        '<span class="pm-st ' +
        st.key +
        '">' +
        esc(st.label) +
        (st.note && st.key !== 'none' ? '<small>' + esc(st.note) + '</small>' : '') +
        '</span>' +
        '<span class="pm-act">' +
        action +
        '</span></div>'
      );
    }

    function draw(d, query) {
      var f = foundingText(d.founding);
      var dayli = (d.events || []).filter(function (e) {
        return e.ticketing === 'dayli' && e.status === 'published';
      });
      var others = (d.events || []).filter(function (e) {
        return !(e.ticketing === 'dayli' && e.status === 'published');
      });
      var link = referralLink(d.referral.code, homeLink());
      var html =
        '<div class="page-head"><div><div class="label">Promote</div><h1>Promote your events</h1><p class="muted">Put your ticketed events at the top of Discover and in Dayli’s weekly What’s On email with a Spotlight.</p></div>' +
        (d.founding.on ? '<div>' + badge + '</div>' : '') +
        '</div>';
      if (d.credits > 0) {
        html +=
          '<div class="pm-free card"><b>You have ' +
          (d.credits === 1 ? 'a free Spotlight' : d.credits + ' free Spotlights') +
          '</b><span class="muted small">' +
          d.prices.week.days +
          ' days on any of your ticketed events. Press Spotlight on the one you want.</span></div>';
      }
      html +=
        '<div class="dz-cols wide"><div>' +
        '<div class="card"><h3>Your events</h3>' +
        (dayli.length
          ? '<div class="pm-list">' +
            dayli
              .map(function (e) {
                return eventRow(e, d);
              })
              .join('') +
            '</div>'
          : '<p class="muted small">No upcoming events selling tickets on Dayli. Only those can be promoted. <a href="#/events">Your events</a></p>') +
        (others.length
          ? '<details class="pm-others"><summary class="muted small">' +
            others.length +
            (others.length === 1 ? ' other upcoming event' : ' other upcoming events') +
            ' can’t be promoted</summary><div class="pm-list">' +
            others
              .map(function (e) {
                return eventRow(e, d);
              })
              .join('') +
            '</div></details>'
          : '') +
        '</div>' +
        '<div class="card"><h3>What Spotlight includes</h3>' +
        '<div class="pm-prices"><div><b>' +
        esc(pounds(d.prices.week.pence)) +
        '</b><span>' +
        d.prices.week.days +
        ' days</span></div><div><b>' +
        esc(pounds(d.prices.month.pence)) +
        '</b><span>' +
        d.prices.month.days +
        ' days, plus a social post</span></div></div><ul class="pm-inc">' +
        includes(d.prices)
          .map(function (x) {
            return '<li>' + esc(x) + '</li>';
          })
          .join('') +
        '</ul></div>' +
        '</div><div>' +
        '<div class="card pm-found' +
        (d.founding.on ? ' on' : '') +
        '">' +
        (d.founding.on ? badge : '') +
        '<h3>' +
        esc(f.title) +
        '</h3>' +
        f.lines
          .map(function (x) {
            return '<p class="small">' + esc(x) + '</p>';
          })
          .join('') +
        (d.founding.on && d.founding.since ? '<p class="muted small">Since ' + esc(longDate(d.founding.since)) + '</p>' : '') +
        '</div>' +
        '<div class="card"><h3>Invite another organiser</h3><p class="small">When an organiser who signs up with your link sells their first paid ticket on Dayli, you get a free ' +
        d.prices.week.days +
        '-day Spotlight for any of your events.</p>' +
        '<div class="pm-link"><input type="text" readonly value="' +
        esc(link) +
        '" aria-label="Your referral link" /><button type="button" class="btn small" id="pm-copy">Copy</button></div>' +
        '<p class="muted small">' +
        esc(
          [
            d.referral.signed_up === 1 ? '1 organiser signed up with it' : d.referral.signed_up + ' organisers signed up with it',
            'free Spotlights: ' + d.credits,
          ].join(' · '),
        ) +
        '</p></div>' +
        history(d.purchases) +
        '</div></div>';
      ctx.render(html);
      $('#pm-copy').onclick = function () {
        ctx.copyText(link, 'Link copied');
      };
      $$('[data-spot]').forEach(function (b) {
        b.onclick = function () {
          var ev = (d.events || []).filter(function (e) {
            return e.id === b.dataset.spot;
          })[0];
          if (ev) choose(ev, d);
        };
      });
      if (query.spotlight) waitFor(query.spotlight, null);
    }

    function history(list) {
      if (!list || !list.length) return '';
      return (
        '<div class="card"><h3>Your Spotlights</h3><div class="cr-list">' +
        list
          .map(function (p) {
            return (
              '<div class="row between"><span>' +
              esc(p.title) +
              '<span class="muted small" style="display:block">' +
              esc(
                [
                  p.days + ' days',
                  p.source === 'credit' ? 'free' : p.pence ? pounds(p.pence) : '',
                  p.status === 'refunded' ? 'refunded' : p.ends_at ? 'until ' + shortDate(p.ends_at) : '',
                  p.social_post === 'owed' ? 'social post coming' : p.social_post === 'done' ? 'social post made' : '',
                ]
                  .filter(Boolean)
                  .join(' · '),
              ) +
              '</span></span></div>'
            );
          })
          .join('') +
        '</div></div>'
      );
    }

    /** The choice: 7 days or 30 days (or a free one), then Stripe. */
    function choose(ev, d) {
      var el = document.createElement('div');
      el.className = 'dz-busy cr-pop pm-pop';
      function option(plan) {
        var p = d.prices[plan];
        var problem = ev['problem_' + plan];
        var lines =
          plan === 'week'
            ? ['Top of Discover for people in its area, labelled Promoted', 'In that area’s weekly What’s On email']
            : ['Top of Discover for people in its area, labelled Promoted', 'In that area’s weekly What’s On email', 'One post on Dayli’s Instagram, Facebook and TikTok'];
        return (
          '<div class="crb-pack' +
          (plan === 'month' ? ' hl' : '') +
          (problem ? ' pm-off' : '') +
          '">' +
          (plan === 'month' ? '<span class="crb-tag">With a social post</span>' : '') +
          '<div class="crb-n">' +
          p.days +
          '<span> days</span></div><div class="crb-price">' +
          esc(pounds(p.pence)) +
          '</div><ul>' +
          lines
            .map(function (x) {
              return '<li>' + esc(x) + '</li>';
            })
            .join('') +
          '</ul>' +
          (problem
            ? '<p class="muted small">' + esc(whyNot(problem)) + '</p>'
            : '<button type="button" class="btn block' + (plan === 'month' ? ' primary' : '') + '" data-plan="' + plan + '">Pay ' + esc(pounds(p.pence)) + '</button>') +
          '</div>'
        );
      }
      el.innerHTML =
        '<div class="card" role="dialog" aria-modal="true" aria-label="Spotlight"><div class="row between"><h3 style="margin:0">Spotlight: ' +
        esc(ev.title) +
        '</h3><button type="button" class="linkish" data-close aria-label="Close">Close</button></div>' +
        '<p class="muted small">' +
        esc(when(ev.starts_at)) +
        (ev.venue_name ? ' · ' + esc(ev.venue_name) : '') +
        '. It starts when you pay and stops after the days are up or when the event ends, whichever comes first.</p>' +
        (d.credits > 0 && !ev.problem_week
          ? '<div class="pm-free-use"><span><b>Use a free Spotlight</b><span class="muted small">' +
            d.prices.week.days +
            ' days, no payment. You have ' +
            d.credits +
            '.</span></span><button type="button" class="btn primary" data-free>Use it</button></div>'
          : '') +
        '<div class="pm-plans">' +
        option('week') +
        option('month') +
        '</div><p class="muted small">You pay securely with Stripe. We can’t promise how many people will see it.</p></div>';
      document.body.appendChild(el);
      var stop = false;
      function close() {
        stop = true;
        el.remove();
      }
      el.querySelector('[data-close]').onclick = close;
      el.onclick = function (e) {
        if (e.target === el) close();
      };
      var free = el.querySelector('[data-free]');
      if (free) {
        free.onclick = function () {
          ctx.setBusy(free, true, 'Starting…');
          ctx.rpc('spotlight_use_credit', { p_event: ev.id }).then(
            function (until) {
              close();
              ctx.toast(until ? 'Promoted until ' + shortDate(until) + '.' : 'Your Spotlight is on.');
              screen({});
            },
            function (err) {
              ctx.setBusy(free, false);
              ctx.toast(errText(err));
            },
          );
        };
      }
      $$('[data-plan]', el).forEach(function (b) {
        b.onclick = function () {
          // Opened now (in the click), so the browser allows it.
          var win = window.open('', 'dayli-pay', 'width=520,height=780');
          ctx.setBusy(b, true, 'Opening…');
          invoke({ action: 'spotlight', event_id: ev.id, plan: b.dataset.plan, popup: Boolean(win), back: '#/promote' }).then(
            function (res) {
              if (!win) {
                location.href = res.url;
                return;
              }
              win.location = res.url;
              $('.pm-plans', el).innerHTML =
                '<div class="cr-wait"><span class="spin"></span><div><b>Finish paying in the Stripe window.</b><br /><span class="muted small">Your Spotlight starts as soon as it’s paid.</span></div></div>';
              waitFor(res.purchase_id, function (ok) {
                if (stop) return;
                close();
                if (ok) screen({});
              });
            },
            function (err) {
              if (win) win.close();
              ctx.setBusy(b, false);
              ctx.toast(errText(err));
            },
          );
        };
      });
    }

    /** Waits for Stripe to say it's paid (the webhook turns it on). */
    function waitFor(id, done) {
      var tries = 0;
      if (!done) ctx.toast('Thanks! Starting your Spotlight…');
      (function check() {
        sb.from('spotlight_purchases')
          .select('status, ends_at')
          .eq('id', id)
          .maybeSingle()
          .then(function (r) {
            var s = r.data && r.data.status;
            if (s === 'active') {
              ctx.toast('Your Spotlight is on' + (r.data.ends_at ? ', until ' + shortDate(r.data.ends_at) : '') + '.');
              if (done) return done(true);
              return screen({});
            }
            if (s === 'lapsed' || tries++ > (done ? 300 : 15)) {
              if (!done && s !== 'lapsed') ctx.toast('Your payment is still going through. Refresh in a minute.');
              return done ? done(false) : null;
            }
            setTimeout(check, 2000);
          });
      })();
    }

    // --- admin (Admin → Tickets & promoted) ------------------------------------------

    function adminMount(el) {
      function load(msg) {
        Promise.all([ctx.rpc('promotion_marketing'), ctx.rpc('admin_spotlight_list'), ctx.rpc('admin_founding_list')]).then(
          function (r) {
            drawAdmin(r[0] || {}, r[1] || [], r[2] || [], msg);
          },
          function (err) {
            el.innerHTML = ctx.notice('error', esc(ctx.friendly(err)));
          },
        );
      }
      function drawAdmin(m, list, founding, msg) {
        var now = m.promoted_now || {};
        var s30 = m.spotlights_30d || {};
        el.innerHTML =
          '<div class="card" style="margin-bottom: 16px"><h2>Spotlight</h2>' +
          '<p class="muted small">Paid promotion organisers buy in Dayli HQ → Promote: ' +
          'promoted now ' +
          esc(String(now.spotlight || 0)) +
          ' paid, ' +
          esc(String(now.founding || 0)) +
          ' founding, ' +
          esc(String(now.dayli || 0)) +
          ' by Dayli. Last 30 days: ' +
          esc(String(s30.week || 0)) +
          ' × 7 days, ' +
          esc(String(s30.month || 0)) +
          ' × 30 days, ' +
          esc(String(s30.free || 0)) +
          ' free, ' +
          esc(pounds(s30.revenue_pence || 0)) +
          '. Social posts owed: ' +
          esc(String((m.social_owed || []).length)) +
          '.</p>' +
          (msg ? '<p class="muted small">' + esc(msg) + '</p>' : '') +
          (list.length
            ? list
                .map(function (p) {
                  var social =
                    p.plan !== 'month' || p.status !== 'active'
                      ? ''
                      : p.social_post === 'owed'
                        ? '<button type="button" class="btn small primary" data-posted="' + esc(p.id) + '">Mark posted</button>'
                        : '<span class="muted small">Posted ' +
                          esc(p.social_posted_at ? shortDate(p.social_posted_at) : '') +
                          ' <button type="button" class="linkish small" data-unposted="' +
                          esc(p.id) +
                          '">Undo</button></span>';
                  return (
                    '<div class="hrow"><span><b>' +
                    (p.slug ? '<a href="' + esc((ctx.SITE || '') + '/e/' + p.slug) + '" target="_blank" rel="noopener">' + esc(p.title) + '</a>' : esc(p.title)) +
                    '</b> <span class="muted small">' +
                    esc(
                      [
                        p.organiser,
                        p.email,
                        p.days + ' days',
                        p.source === 'card' ? pounds(p.pence) : p.source === 'credit' ? 'free (referral)' : 'given',
                        p.status === 'refunded' ? 'refunded' : p.until ? 'until ' + shortDate(p.until) : '',
                        p.paid_at ? 'paid ' + shortDate(p.paid_at) : '',
                      ]
                        .filter(Boolean)
                        .join(' · '),
                    ) +
                    '</span></span>' +
                    social +
                    '</div>'
                  );
                })
                .join('')
            : '<p class="muted small">No Spotlights bought yet.</p>') +
          '</div>' +
          '<div class="card" style="margin-bottom: 16px"><h2>Founding organisers</h2>' +
          '<p class="muted small">Organisers whose first Dayli-ticketed event went on sale by the deadline: free promotion on their ticketed events, 50 poster credits once, and a badge. Set automatically; you can add or remove someone here.</p>' +
          '<form id="pm-fo-form" style="display: flex; gap: 8px; flex-wrap: wrap; margin: 12px 0">' +
          '<input type="email" name="email" required placeholder="Organiser’s email" style="flex: 1; min-width: 220px" />' +
          '<button class="btn small" type="submit" data-on="1">Make founding</button><button class="btn small" type="button" id="pm-fo-off">Remove</button></form>' +
          (founding.length
            ? founding
                .map(function (o) {
                  return (
                    '<div class="hrow"><span>' +
                    esc(o.name) +
                    ' <span class="muted small">' +
                    esc(
                      [
                        o.email,
                        o.on ? 'since ' + (o.since ? shortDate(o.since) : '') : 'removed by an admin',
                        o.set_by === 'admin' ? 'set by an admin' : 'earned',
                        o.promoted_now ? o.promoted_now + ' promoted free now' : '',
                      ]
                        .filter(Boolean)
                        .join(' · '),
                    ) +
                    '</span></span>' +
                    (o.on ? '<span class="pm-badge">Founding</span>' : '') +
                    '</div>'
                  );
                })
                .join('')
            : '<p class="muted small">No founding organisers yet.</p>') +
          '</div>';
        $$('[data-posted]', el).forEach(function (b) {
          b.onclick = function () {
            b.disabled = true;
            ctx.rpc('admin_spotlight_mark_posted', { p_purchase: b.dataset.posted, p_done: true }).then(
              function () {
                load('Marked as posted.');
              },
              function (err) {
                load(ctx.friendly(err));
              },
            );
          };
        });
        $$('[data-unposted]', el).forEach(function (b) {
          b.onclick = function () {
            ctx.rpc('admin_spotlight_mark_posted', { p_purchase: b.dataset.unposted, p_done: false }).then(
              function () {
                load('Back on the list of posts owed.');
              },
              function (err) {
                load(ctx.friendly(err));
              },
            );
          };
        });
        var form = $('#pm-fo-form', el);
        function set(on) {
          var email = form.email.value;
          if (!email) return form.email.focus();
          ctx.rpc('admin_founding_set', { p_email: email, p_on: on }).then(
            function (r) {
              load((r && r.name ? r.name : email) + (on ? ' is a founding organiser.' : ' is no longer a founding organiser.'));
            },
            function (err) {
              var m = String((err && err.message) || err || '');
              load(/not_found/.test(m) ? 'No organiser has that email.' : ctx.friendly(err));
            },
          );
        }
        form.onsubmit = function (e) {
          e.preventDefault();
          set(true);
        };
        $('#pm-fo-off', el).onclick = function () {
          set(false);
        };
      }
      load();
    }

    return { screen: screen, adminMount: adminMount };
  }

  DayliPromote.logic = logic;
  if (typeof window !== 'undefined') window.DayliPromote = DayliPromote;
  if (typeof module === 'object' && module && module.exports) module.exports = logic;
})();
