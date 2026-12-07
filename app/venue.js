/* Dayli HQ: a venue's first visit after claiming its listings.
 *   #/venue          Pending: the claim waits for Dayli's okay, and what will
 *                    move over once it's given. Done: welcome, what's ready
 *                    and what's left, and other venues at the same address.
 *   #/venue/page     Step 1 of 4: their page, already filled in (page.js in
 *                    its onboarding mode; Dayli's description is a draft).
 *   #/venue/link     Step 2 of 4: their what's-on or ticket page, so Dayli keeps
 *                    their events up to date (assistant.js, setup).
 *   #/venue/events   Step 3 of 4: their events, each with what it's missing.
 *   #/venue/live     Step 4 of 4: their link, sharing, and tickets later.
 *   #/venue/done     After "put them live" on step 2: welcome done, on to #/events.
 * Reads my_venue_welcome() and my_page(); "Go to Dayli HQ" marks it seen
 * (venue_claim_welcomed). Backend: supabase/migrations/20270112000400_venue_welcome.sql.
 * Opened from app.js, which hands over the helpers. Plain browser JavaScript. */
window.DayliVenue = function (ctx) {
  'use strict';
  var esc = ctx.esc;
  var $ = ctx.$;
  var $$ = ctx.$$;
  var state = ctx.state;

  // --- data ------------------------------------------------------------------------

  // state.venue: undefined = not asked yet, null = nothing to show, else
  // { claims, events, also, whats_on_url, page }.
  function load() {
    return ctx
      .rpc('my_venue_welcome')
      .then(function (w) {
        if (!w || !(w.claims || []).length) {
          state.venue = null;
          return null;
        }
        return ctx
          .rpc('my_page')
          .catch(function () {
            return null;
          })
          .then(function (pg) {
            w.page = pg;
            state.venue = w;
            return w;
          });
      })
      .catch(function () {
        state.venue = null;
        return null;
      });
  }
  function claims(status) {
    return ((state.venue && state.venue.claims) || []).filter(function (c) {
      return c.status === status;
    });
  }
  // The newest done claim they haven't been welcomed for yet.
  function fresh() {
    return claims('done').filter(function (c) {
      return !c.welcomed;
    })[0];
  }
  // Something to show them first: a new claim, one waiting, or one turned down.
  function needsWelcome() {
    if (!state.venue) return false;
    return !!fresh() || claims('pending').length > 0 || claims('refused').length > 0;
  }
  // Waiting for Dayli's okay with nothing else on their account yet.
  function onlyPending() {
    return !!state.venue && claims('pending').length > 0 && claims('done').length === 0;
  }

  // --- bits ------------------------------------------------------------------------

  function when(iso, tz) {
    var d = new Date(iso);
    var opts = { timeZone: tz || 'Europe/London' };
    return (
      d.toLocaleDateString('en-GB', Object.assign({ weekday: 'short', day: 'numeric', month: 'short' }, opts)) +
      ', ' +
      d.toLocaleTimeString('en-GB', Object.assign({ hour: '2-digit', minute: '2-digit' }, opts))
    );
  }
  function shortDay(iso, tz) {
    return new Date(iso).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: tz || 'Europe/London' });
  }
  function price(e) {
    if (e.is_free) return 'free';
    if (e.price_from_pence != null) return 'from £' + (e.price_from_pence / 100).toFixed(2).replace(/\.00$/, '');
    return '';
  }
  function tickets(e) {
    if (e.ticketing === 'dayli') return 'tickets on Dayli';
    if (e.ticketing === 'external') return 'tickets on your site';
    return '';
  }
  function plural(n, one, many) {
    return n === 1 ? '1 ' + one : n + ' ' + many;
  }
  function pageLink() {
    var pg = state.venue && state.venue.page;
    return pg ? ctx.SITE + '/v/' + pg.slug : ctx.SITE;
  }

  function top(step) {
    return (
      '<div class="hq-top"><div class="hq-brand"><img src="../img/icon.svg" alt="" /> Dayli <span>HQ</span></div>' +
      (step ? '<span class="vw-step">Step ' + step + ' of 4</span>' : '<button type="button" class="linkish" id="vw-out">Sign out</button>') +
      '</div>'
    );
  }
  function show(html, step) {
    ctx.render(top(step) + '<div class="hq-wrap hq-left vw">' + html + '</div>', true);
    document.body.classList.add('hq-bare');
    var out = $('#vw-out');
    if (out) out.onclick = ctx.signOut;
  }
  function tick(done, title, sub) {
    return (
      '<li class="vw-check' +
      (done ? ' done' : '') +
      '"><span class="vw-tick" aria-hidden="true">' +
      (done ? '✓' : '') +
      '</span><div><b>' +
      title +
      '</b>' +
      (sub ? '<div class="muted small">' + sub + '</div>' : '') +
      '</div><span class="sr-only">' +
      (done ? 'Done' : 'Still to do') +
      '</span></li>'
    );
  }

  // --- #/venue ----------------------------------------------------------------------

  function screen(part) {
    if (state.venue === undefined) {
      ctx.loading();
      return load().then(function () {
        screen(part);
      });
    }
    if (!state.venue) return ctx.go(ctx.home());
    if (part === 'events') return screenEvents();
    if (part === 'live') return screenLive();
    var c = fresh();
    if (c) return screenWelcome(c);
    if (claims('pending').length) return screenPending(claims('pending')[0]);
    if (claims('refused').length) return screenRefused(claims('refused')[0]);
    return ctx.go(ctx.home());
  }

  function screenPending(c) {
    var list = c.waiting_events || [];
    show(
      '<p class="cl-kicker">Claim pending</p>' +
        '<h1 class="hq-h1 hq-l">' +
        esc(c.venue_name) +
        ' <span class="vw-pending">Pending</span></h1>' +
        '<p class="hq-lead">Thanks. Someone at Dayli is checking that you run ' +
        esc(c.venue_name) +
        ', usually within a day. We may email the venue to confirm. Once it’s okayed, ' +
        (list.length ? (list.length === 1 ? 'this event moves' : 'these ' + list.length + ' events move') + ' to your account and your page is' : 'your page is') +
        ' ready to check and edit here.</p>' +
        (list.length
          ? '<ul class="cl-events">' +
            list
              .slice(0, 8)
              .map(function (e) {
                return '<li><b>' + esc(e.title) + '</b><span class="muted small">' + esc(when(e.starts_at, e.timezone)) + '</span></li>';
              })
              .join('') +
            '</ul>' +
            (list.length > 8 ? '<p class="muted small">and ' + (list.length - 8) + ' more</p>' : '')
          : '') +
        '<div class="hq-foot"><span class="muted small">Come back to this page any time to see where it’s got to.</span>' +
        '<button type="button" class="btn" id="vw-again">Check again</button></div>',
    );
    $('#vw-again').onclick = function () {
      var b = this;
      ctx.setBusy(b, true, 'Checking…');
      state.venue = undefined;
      load().then(function () {
        if (fresh()) ctx.reload().then(function () { screen(); });
        else {
          ctx.setBusy(b, false);
          ctx.toast('Still pending. We’ll get to it soon.');
        }
      });
    };
  }

  function screenRefused(c) {
    show(
      '<h1 class="hq-h1 hq-l">We couldn’t confirm ' +
        esc(c.venue_name) +
        '</h1><p class="hq-lead">We weren’t able to check that you run ' +
        esc(c.venue_name) +
        ', so its events stay listed by ' +
        esc(c.guide_name) +
        ' for now. If it is yours, email admin@daylihq.co.uk with your role at the venue and we’ll sort it out.</p>' +
        '<div class="hq-foot"><span></span><button type="button" class="btn primary hq-big" id="vw-ok">OK</button></div>',
    );
    $('#vw-ok').onclick = function () {
      ctx.rpc('venue_claim_welcomed').catch(function () {});
      state.venue = undefined;
      ctx.go(ctx.home());
    };
  }

  function screenWelcome(c) {
    var w = state.venue;
    var pg = w.page || {};
    var evs = w.events || [];
    var noWords = evs.filter(function (e) {
      return !e.has_description;
    }).length;
    var stock = evs.filter(function (e) {
      return e.stock_picture;
    }).length;
    var pageBits = ['address', 'map'].filter(function (k) {
      return k === 'map' ? pg.lat != null : !!pg[k];
    });
    if (pg.bio) pageBits.unshift('description');
    if (pg.website) pageBits.push('website');
    if (pg.kind) pageBits.push('venue type');
    var names = evs.slice(0, 2).map(function (e) {
      return esc(e.title) + ' (' + esc(shortDay(e.starts_at, e.timezone)) + ')';
    });
    show(
      '<p class="cl-kicker">Welcome to Dayli HQ</p>' +
        '<h1 class="hq-h1 hq-l">' +
        esc(c.venue_name) +
        ' is yours</h1>' +
        '<p class="hq-lead">We’ve set up your page and moved your events over. Check them, add your own photos and you’re ready to go.</p>' +
        '<ul class="vw-checks">' +
        tick(true, 'Your venue page', pageBits.length ? 'Your ' + pageBits.join(', ').replace(/, ([^,]*)$/, ' and $1') + ', filled in from what’s public' : 'Ready for your details') +
        tick(
          evs.length > 0,
          evs.length ? plural(evs.length, 'upcoming event', 'upcoming events') : 'No upcoming events yet',
          names.length ? names.join(', ') + (evs.length > 2 ? ' and ' + (evs.length - 2) + ' more' : '') : 'Add your first one in the next steps',
        ) +
        tick(!!pg.cover_path && !!pg.logo_path, 'Your own cover photo and logo', pg.cover_path ? (pg.logo_path ? '' : 'Add your logo') : 'Your page uses a picture from your events for now') +
        (evs.length ? tick(noWords === 0 && stock === 0, 'Event details', [noWords ? plural(noWords, 'event has', 'events have') + ' no description' : '', stock ? plural(stock, 'uses', 'use') + ' a stock picture' : ''].filter(Boolean).join('; ') || 'All filled in') : '') +
        '</ul>' +
        (w.also || [])
          .map(function (a) {
            return (
              '<div class="vw-also"><b>' +
              esc(a.name) +
              ' too?</b><p>It has its own page on Dayli' +
              (a.upcoming ? ' with ' + plural(a.upcoming, 'event', 'events') + (a.next ? ' (' + esc(a.next.title) + ', ' + esc(shortDay(a.next.starts_at, a.next.timezone)) + ')' : '') : '') +
              ', at the same web address. Add it to your account too. Dayli checks it’s yours before it moves over.</p><a class="btn small" href="#/claim-page/' +
              encodeURIComponent(a.slug) +
              '">Add ' +
              esc(a.name) +
              '</a></div>'
            );
          })
          .join('') +
        '<div class="hq-foot"><button type="button" class="linkish" id="vw-skip">Skip for now</button><a class="btn primary hq-big" href="#/venue/page">Check your page</a></div>',
    );
    $('#vw-skip').onclick = finish;
  }

  // --- #/venue/events (step 3) ------------------------------------------------------

  function screenEvents() {
    var w = state.venue;
    var evs = w.events || [];
    show(
      '<h1 class="hq-h1 hq-l">Your events</h1>' +
        '<p class="hq-lead">' +
        (evs.length ? 'These were on Dayli already. Check the details; anything you change shows straight away.' : 'Nothing coming up yet. Add your first event, or go back a step and let Dayli add them from your website.') +
        '</p>' +
        '<div class="vw-events">' +
        evs
          .map(function (e) {
            var pic = e.cover_image_path ? ctx.coverUrl(ctx.thumbPath ? ctx.thumbPath(e.cover_image_path) : e.cover_image_path) : '';
            var tags = [];
            if (e.status === 'draft') tags.push('<span class="vw-tag">Draft</span>');
            if (!e.has_description) tags.push('<span class="vw-tag warn">No description</span>');
            if (e.stock_picture) tags.push('<span class="vw-tag warn">Stock picture</span>');
            var meta = [when(e.starts_at, e.timezone), price(e), tickets(e)].filter(Boolean).join(' · ');
            return (
              '<div class="vw-ev"><span class="vw-pic"' +
              (pic ? ' style="background-image:url(&quot;' + esc(pic) + '&quot;)"' : '') +
              '></span><div class="vw-ev-main"><b>' +
              esc(e.title) +
              '</b><div class="muted small">' +
              esc(meta) +
              '</div>' +
              (tags.length ? '<div class="vw-tags">' + tags.join('') + '</div>' : '') +
              '</div><a class="btn small" data-edit href="#/events/' +
              encodeURIComponent(e.id) +
              '">Edit</a></div>'
            );
          })
          .join('') +
        '<a class="vw-add" data-edit href="#/events/new">+ Add another event</a>' +
        '</div>' +
        '<p class="muted small vw-note">Dayli’s own listings of your venue stop now, so nothing is added twice. Anything not on your what’s-on page, add here.</p>' +
        '<div class="hq-foot"><a class="btn" href="#/venue/link">Back</a><a class="btn primary hq-big" href="#/venue/live">Next</a></div>',
      3,
    );
    // Editing one comes back here afterwards.
    $$('[data-edit]').forEach(function (a) {
      a.addEventListener('click', function () {
        state.venueReturn = '#/venue/events';
        state.venue = undefined; // read again on the way back
      });
    });
  }

  // --- #/venue/live (step 4) --------------------------------------------------------

  function screenLive() {
    var w = state.venue;
    var pg = w.page || {};
    var link = pageLink();
    var pic = pg.cover_path || pg.event_cover;
    var next = (w.events || []).filter(function (e) {
      return e.status === 'published';
    })[0];
    show(
      '<h1 class="hq-h1 hq-l">You’re live</h1>' +
        '<p class="hq-lead">Your page is now run by you. What you change shows in the Dayli app straight away, and on your page within about half an hour.</p>' +
        '<div class="vw-mini"><div class="vw-mini-hero"' +
        (pic ? ' style="background-image:linear-gradient(0deg,rgba(0,0,0,.55),rgba(0,0,0,0)),url(&quot;' + esc(ctx.coverUrl(pic)) + '&quot;)"' : '') +
        '><h2>' +
        esc(pg.name || '') +
        '</h2></div><div class="vw-mini-in"><span class="muted">' +
        esc([pg.kind, pg.area].filter(Boolean).join(' · ')) +
        '</span>' +
        (next ? '<div><b>Next up:</b> ' + esc(next.title) + ', ' + esc(shortDay(next.starts_at, next.timezone)) + '</div>' : '') +
        '</div></div>' +
        '<div class="vw-url" id="vw-url">' +
        esc(link.replace(/^https?:\/\//, '')) +
        '</div>' +
        '<div class="vw-two"><button type="button" class="btn" id="vw-copy">Copy link</button>' +
        (navigator.share ? '<button type="button" class="btn" id="vw-share">Share</button>' : '<a class="btn" target="_blank" rel="noopener" href="' + esc(link) + '">Open your page</a>') +
        '</div>' +
        '<div class="card vw-tix"><b>Sell tickets on Dayli</b><p class="muted small">Free to set up. Money goes straight to your bank through Stripe.</p><a class="btn small" href="#/payouts">Set it up</a> <span class="muted small">or later, from Tickets</span></div>' +
        '<div class="hq-foot"><a class="btn" href="#/venue/events">Back</a><button type="button" class="btn primary hq-big" id="vw-done">Go to Dayli HQ</button></div>',
      4,
    );
    $('#vw-copy').onclick = function () {
      ctx.copyText(link);
    };
    var share = $('#vw-share');
    if (share)
      share.onclick = function () {
        navigator.share({ title: pg.name || 'Dayli', url: link }).catch(function () {});
      };
    $('#vw-done').onclick = finish;
  }

  // Done with the welcome: by default to the overview; after "put them live"
  // on step 2, straight to their events (#/venue/done).
  function finish(to) {
    ctx.rpc('venue_claim_welcomed').catch(function () {});
    state.venue = null;
    ctx.go(typeof to === 'string' ? to : '#/overview');
  }

  return {
    load: load,
    screen: screen,
    top: top,
    whatsOn: function () {
      return (state.venue && state.venue.whats_on_url) || '';
    },
    hasDone: function () {
      return claims('done').length > 0;
    },
    needsWelcome: needsWelcome,
    onlyPending: onlyPending,
    finish: finish,
  };
};
