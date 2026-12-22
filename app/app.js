/* Dayli for organisers: a small single-page app in plain browser JavaScript.
 * Routes live in the hash (#/overview, #/events, #/events/new, #/events/<id>,
 * #/analytics/<id>?tab=…, #/profile). Data comes from the Supabase project in
 * ../config.js through supabase-js (vendor/supabase.js) and the RPCs in
 * supabase/migrations/20261027000100_public_events.sql and
 * 20261028000100_organiser_analytics.sql. The Overview and Analytics screens
 * live in analytics.js; the admin's growth dashboard (#/admin) in admin.js. */
(function () {
  'use strict';

  var cfg = window.DAYLI_CONFIG || {};
  var app = document.getElementById('app');
  var side = document.getElementById('side');
  var topbar = document.getElementById('topbar');
  var tabsNav = document.getElementById('tabs-nav');
  var SITE = 'https://daylicalendar.co.uk';
  // Dayli HQ: the same site with Teams, at daylihq.co.uk/app/ (and the old
  // daylicalendar.co.uk/hq/).
  var HQ = /^\/hq(\/|$)/.test(location.pathname) || /(^|\.)daylihq\.co\.uk$/.test(location.hostname);
  if (HQ) document.documentElement.classList.add('hq');
  var APP_NOTE_KEY = 'dayli_organisers_app_note_seen';

  var sb = null;
  try {
    if (window.supabase && cfg.supabaseUrl && cfg.supabaseAnonKey) {
      sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);
    }
  } catch (e) {
    sb = null;
  }

  var state = {
    ready: false,
    session: null,
    organiser: undefined, // undefined = not loaded yet, null = none
    admin: false, // on the admin list (is_admin()); shows the Admin section
    pendingEmail: null, // an address we've just emailed a code to
    codeSent: false,
    recovery: false,
    events: null,
    overview: null,
    afterVerify: null,
  };

  var CATEGORIES = [
    ['music', 'Music'],
    ['quiz', 'Pub quiz'],
    ['market', 'Market'],
    ['comedy', 'Comedy'],
    ['family', 'Family & kids'],
    ['food_drink', 'Food & drink'],
    ['sport_fitness', 'Sport & fitness'],
    ['arts_theatre', 'Arts & theatre'],
    ['classes', 'Classes'],
    ['nightlife', 'Nightlife'],
    ['community', 'Community'],
    ['other', 'Other'],
  ];
  var TIMEZONES = [
    ['Europe/London', 'United Kingdom (London)'],
    ['Europe/Dublin', 'Ireland (Dublin)'],
    ['Europe/Paris', 'France (Paris)'],
    ['Europe/Berlin', 'Germany (Berlin)'],
    ['Europe/Madrid', 'Spain (Madrid)'],
    ['Europe/Lisbon', 'Portugal (Lisbon)'],
    ['America/New_York', 'US East (New York)'],
    ['America/Los_Angeles', 'US West (Los Angeles)'],
    ['Australia/Sydney', 'Australia (Sydney)'],
    ['UTC', 'UTC'],
  ];

  // --- small helpers -------------------------------------------------------

  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }
  function $(selector, root) {
    return (root || app).querySelector(selector);
  }
  function $$(selector, root) {
    return Array.prototype.slice.call((root || app).querySelectorAll(selector));
  }
  function go(hash) {
    if (location.hash === hash) route();
    else location.hash = hash;
  }
  function toast(message) {
    var t = document.getElementById('toast');
    t.textContent = message;
    t.classList.add('on');
    clearTimeout(toast.timer);
    toast.timer = setTimeout(function () {
      t.classList.remove('on');
    }, 2600);
  }
  function render(html, narrow) {
    app.className = narrow ? 'narrow' : '';
    // An event's own pages (and the like) get a Back link: back where they
    // came from in HQ, or to the list when opened straight from a link.
    app.innerHTML = (state.back ? '<a class="hq-back" href="' + esc(state.back) + '" data-back>‹ Back</a>' : '') + html;
    smallCovers(app);
    window.scrollTo(0, 0);
  }
  // Loading: the Dayli mark turning, as in the app.
  function loading(message) {
    render(
      '<div class="loading-screen" role="status" aria-label="Loading"><img class="spin-mark" src="../img/logo.svg" alt="" />' +
        (message ? '<p class="muted">' + esc(message) + '</p>' : '') +
        '</div>',
    );
  }
  function notice(kind, html) {
    return '<div class="notice ' + kind + '">' + html + '</div>';
  }
  function setBusy(button, busy, label) {
    if (!button) return;
    button.disabled = busy;
    if (busy) {
      button.dataset.label = button.textContent;
      button.textContent = label || 'One moment…';
    } else if (button.dataset.label) {
      button.textContent = button.dataset.label;
    }
  }
  function showError(box, message) {
    if (!box) return toast(message);
    box.hidden = false;
    box.textContent = message;
  }
  function uid() {
    return state.session && state.session.user ? state.session.user.id : null;
  }
  function email() {
    return state.session && state.session.user ? state.session.user.email : null;
  }
  function coverUrl(path) {
    return cfg.supabaseUrl + '/storage/v1/object/public/hero/' + path;
  }
  // The small copy saved next to a cover ("x/123.jpg" -> "x/123.thumb.jpg"), for lists.
  function thumbPath(path) {
    return path.replace(/\.[^./]+$/, '') + '.thumb.jpg';
  }
  // A cover never changes once uploaded (a new one gets a new name): kept a year.
  var COVER_CACHE = '31536000';
  // An event's picture: 1600px at most (about 250 KB instead of a camera's few
  // MB), with the small copy for lists next to it. If the browser can't shrink
  // it, the original goes up. Resolves its path.
  function uploadCover(file) {
    var ext = (String(file.name || '').split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
    var base = uid() + '/public-events/' + Date.now();
    return Promise.all([shrinkPicture(file, { edge: 1600 }, 0.82), shrinkPicture(file, { shortEdge: 480 }, 0.72)]).then(function (out) {
      var full = out[0];
      var thumb = out[1];
      var path = base + (full ? '.jpg' : '.' + ext);
      return sb.storage
        .from('hero')
        .upload(path, full || file, {
          upsert: true,
          contentType: full ? 'image/jpeg' : file.type,
          cacheControl: COVER_CACHE,
        })
        .then(function (res) {
          if (res.error) throw new Error('We couldn’t upload the picture: ' + (res.error.message || 'try again.'));
          if (!thumb) return path;
          return sb.storage
            .from('hero')
            .upload(thumbPath(path), thumb, { upsert: true, contentType: 'image/jpeg', cacheControl: COVER_CACHE })
            .then(
              function () { return path; },
              function () { return path; },
            );
        });
    });
  }
  // The organiser's logo file, uploaded. Resolves its path.
  function uploadLogoFile(file) {
    var path = uid() + '/logo-' + Date.now() + '.' + (file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg');
    return sb.storage
      .from('hero')
      .upload(path, file, { upsert: true, contentType: file.type })
      .then(function (res) {
        if (res.error) throw new Error('We couldn’t upload the logo: ' + (res.error.message || 'try again.'));
        return path;
      });
  }
  // A new logo, saved at once (Your page).
  function uploadLogo(file) {
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) return Promise.reject(new Error('Choose a PNG, JPEG or WebP picture.'));
    if (file.size > 5 * 1024 * 1024) return Promise.reject(new Error('That picture is over 5 MB. Choose a smaller one.'));
    return uploadLogoFile(file).then(function (path) {
      return rpc('organiser_logo_set', { p_path: path }).then(function () {
        if (state.organiser) state.organiser.logo_path = path;
        return path;
      });
    });
  }
  /**
   * A picture shrunk in the browser before upload, as a JPEG: `edge` pixels on
   * its long side at most, or `shortEdge` on its short side (the small copy).
   * Resolves null if the browser can't read it (the original is used instead).
   */
  function shrinkPicture(file, size, quality) {
    function draw(src, w, h, done) {
      var s = size.edge ? Math.min(1, size.edge / Math.max(w, h)) : Math.min(1, size.shortEdge / Math.min(w, h));
      var canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(w * s));
      canvas.height = Math.max(1, Math.round(h * s));
      var ctx = canvas.getContext('2d');
      if (!ctx) return done(null);
      // Transparent PNGs go on white rather than black.
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(src, 0, 0, canvas.width, canvas.height);
      if (!canvas.toBlob) return done(null);
      canvas.toBlob(function (blob) { done(blob || null); }, 'image/jpeg', quality);
    }
    return new Promise(function (resolve) {
      try {
        if (window.createImageBitmap) {
          createImageBitmap(file, { imageOrientation: 'from-image' })
            .then(function (bmp) { draw(bmp, bmp.width, bmp.height, resolve); })
            .catch(function () { viaImg(); });
        } else viaImg();
      } catch (e) {
        viaImg();
      }
      function viaImg() {
        var url = URL.createObjectURL(file);
        var img = new Image();
        img.onload = function () {
          draw(img, img.naturalWidth, img.naturalHeight, function (b) { URL.revokeObjectURL(url); resolve(b); });
        };
        img.onerror = function () { URL.revokeObjectURL(url); resolve(null); };
        img.src = url;
      }
    });
  }
  // Lists show the small copy; a cover from before those existed shows the full one.
  function smallCovers(root) {
    Array.prototype.forEach.call((root || document).querySelectorAll('[data-cover-full]'), function (el) {
      var test = new Image();
      test.onerror = function () { el.style.backgroundImage = 'url("' + el.getAttribute('data-cover-full') + '")'; };
      test.src = el.getAttribute('data-cover-thumb');
    });
  }
  function categoryLabel(key) {
    for (var i = 0; i < CATEGORIES.length; i++)
      if (CATEGORIES[i][0] === key) return CATEGORIES[i][1];
    return 'Other';
  }

  // Server errors come back with a code in message and sometimes a hint.
  function friendly(error) {
    if (!error) return 'Something went wrong.';
    var message = String(error.message || error || '');
    var known = {
      no_place: 'Add the venue and use Find on map so people can find it.',
      in_the_past: 'The event has already ended, so it can’t be published.',
      email_unverified: 'Confirm your email first: we send a code to the address, you type it in.',
      not_an_organiser: 'Set up your organiser profile first.',
      not_authenticated: 'You’ve been signed out. Please sign in again.',
      not_found: 'We couldn’t find that event. It may have been deleted.',
      nudged_recently: 'You nudged them recently. You can nudge again 12 hours after the last time.',
      fixture_over: 'That one has already finished.',
      not_on_dayli: 'They’re not on Dayli yet, so they can’t get a nudge. Send them the invite link.',
      paid_by_card: 'They paid by card. Tap the tick to refund them instead.',
      refund_first: 'Some players paid by card. Refund them in Social games first, then call the game off.',
      bad_amount: 'Type a price between £1 and £100.',
      stripe_failed: 'Stripe didn’t answer. Try again in a moment.',
      account_ready: 'Your Stripe account already takes payments, so there’s no need to start again.',
      stripe_not_configured: 'Card payments aren’t set up on Dayli yet.',
      has_paid_tickets:
        'People have paid for tickets. Cancel the event first so everyone is refunded, then you can delete it.',
      rate_limit: 'You’ve made a lot of events today. Try again tomorrow.',
      bad_status: 'That isn’t a status we know.',
      ticket_url_check: 'The ticket link must start with http:// or https://.',
      ends_at: 'The end has to come after the start.',
      slug_check: 'The title needs at least a few letters or numbers.',
      title_check: 'The title can be up to 120 characters.',
      description_check: 'The description can be up to 4,000 characters.',
      tags_check: 'Up to 8 tags, please.',
      'Failed to fetch': 'We couldn’t reach Dayli. Check your connection and try again.',
      'Load failed': 'We couldn’t reach Dayli. Check your connection and try again.',
      NetworkError: 'We couldn’t reach Dayli. Check your connection and try again.',
      'Invalid login credentials': 'That email and password don’t match.',
      'Email not confirmed': 'Confirm your email first.',
      'Signups not allowed for otp': 'We couldn’t find an account for that email.',
      'Token has expired or is invalid': 'That code is wrong or has expired. Ask for a new one.',
      otp_expired: 'That code has expired. Ask for a new one.',
      'rate limit': 'Too many tries. Wait a minute and try again.',
      'Rate limit': 'Too many tries. Wait a minute and try again.',
      'Password should be': 'Use a password of at least 8 characters.',
      'User already registered': 'There’s already an account for that email. Sign in instead.',
      'JWT expired': 'You’ve been signed out. Please sign in again.',
    };
    // Ticket links (events on Dayli sell their tickets on Dayli).
    var link = /(ticket_link_blocked|link_unchecked|ticket_link_in_image) ?(\S*)/.exec(message);
    if (link) {
      if (link[1] === 'ticket_link_blocked')
        return 'Links to ticket sites aren’t allowed: ' + link[2] + '. Sell tickets on Dayli instead: it only takes a couple of minutes.';
      if (link[1] === 'ticket_link_in_image')
        return 'The picture has a QR code that goes to a ticket site' + (link[2] ? ' (' + link[2] + ')' : '') + '. Use a picture without it, and sell tickets on Dayli instead.';
      return 'We couldn’t check the link ' + link[2] + '. Try saving again, or use the full address.';
    }
    if (message.indexOf('external_tickets_off') !== -1)
      return 'Tickets for events on Dayli are sold on Dayli now. Choose “Tickets through Dayli”.';
    if (message.indexOf('image_unchecked') !== -1) return 'We couldn’t check the picture. Please try saving again.';
    for (var key in known) {
      if (message.indexOf(key) !== -1) return known[key];
    }
    if (error.hint) return error.hint;
    return message || 'Something went wrong.';
  }

  function rpc(name, args) {
    return sb.rpc(name, args || {}).then(function (res) {
      if (res.error) throw res.error;
      return res.data;
    });
  }

  // Before saving: links to ticket sites in the words, shortened links that
  // lead to one, or a QR code on the cover that does (check-links). If the
  // check can't run, the save itself still refuses ticket links.
  function checkLinks(texts, images) {
    return sb.functions
      .invoke('check-links', { body: { texts: texts.filter(Boolean), images: images || [] } })
      .then(
        function (res) {
          var problem = res && res.data && res.data.problem;
          if (!problem) return;
          var sp = problem.indexOf(' ');
          var kind = sp < 0 ? problem : problem.slice(0, sp);
          var url = sp < 0 ? '' : problem.slice(sp + 1);
          throw new Error(
            (kind === 'blocked' ? 'ticket_link_blocked' : kind === 'image' ? 'ticket_link_in_image' : 'link_unchecked') + ' ' + url,
          );
        },
        function () {},
      );
  }

  // --- dates and time zones ------------------------------------------------

  function tzParts(date, tz) {
    var parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: tz,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).formatToParts(date);
    var o = {};
    parts.forEach(function (p) {
      o[p.type] = p.value;
    });
    return {
      year: +o.year,
      month: +o.month,
      day: +o.day,
      hour: +o.hour % 24,
      minute: +o.minute,
      second: +o.second,
    };
  }
  // Offset of tz from UTC at an instant, in milliseconds.
  function tzOffsetMs(date, tz) {
    var p = tzParts(date, tz);
    var asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
    return asUtc - Math.floor(date.getTime() / 1000) * 1000;
  }
  // 'YYYY-MM-DD' + 'HH:MM' in tz -> ISO instant (correct across clock changes).
  function zonedToIso(dateStr, timeStr, tz) {
    if (!dateStr || !timeStr) return null;
    var d = dateStr.split('-').map(Number);
    var t = timeStr.split(':').map(Number);
    var guess = Date.UTC(d[0], d[1] - 1, d[2], t[0], t[1] || 0);
    var off1 = tzOffsetMs(new Date(guess), tz);
    var instant = guess - off1;
    var off2 = tzOffsetMs(new Date(instant), tz);
    if (off2 !== off1) instant = guess - off2;
    return new Date(instant).toISOString();
  }
  function pad(n) {
    return (n < 10 ? '0' : '') + n;
  }
  // ISO instant -> { date: 'YYYY-MM-DD', time: 'HH:MM' } in tz.
  function isoToZoned(iso, tz) {
    if (!iso) return { date: '', time: '' };
    var p = tzParts(new Date(iso), tz);
    return {
      date: p.year + '-' + pad(p.month) + '-' + pad(p.day),
      time: pad(p.hour) + ':' + pad(p.minute),
    };
  }
  function safeTz(tz) {
    try {
      new Intl.DateTimeFormat('en-GB', { timeZone: tz }).format(new Date());
      return tz;
    } catch (e) {
      return 'Europe/London';
    }
  }
  function fmtWhen(startsAt, endsAt, tz) {
    tz = safeTz(tz || 'Europe/London');
    var start = new Date(startsAt);
    var end = new Date(endsAt);
    var dateOpts = {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: tz,
    };
    var timeOpts = { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: tz };
    var day = start.toLocaleDateString('en-GB', dateOpts);
    var endDay = end.toLocaleDateString('en-GB', dateOpts);
    var from = start.toLocaleTimeString('en-GB', timeOpts);
    var to = end.toLocaleTimeString('en-GB', timeOpts);
    return day === endDay
      ? day + ' · ' + from + '–' + to
      : day + ' ' + from + ' – ' + endDay + ' ' + to;
  }
  function fmtPrice(ev) {
    if (ev.is_free || ev.price_from_pence == null) return 'Free';
    try {
      return (
        'From ' +
        new Intl.NumberFormat('en-GB', {
          style: 'currency',
          currency: ev.currency || 'GBP',
        }).format(ev.price_from_pence / 100)
      );
    } catch (e) {
      return 'From ' + (ev.price_from_pence / 100).toFixed(2) + ' ' + ev.currency;
    }
  }

  // --- session and organiser ----------------------------------------------

  function loadOrganiser() {
    if (!uid()) {
      state.organiser = null;
      return Promise.resolve(null);
    }
    return sb
      .from('organisers')
      .select('*')
      .eq('user_id', uid())
      .maybeSingle()
      .then(function (res) {
        if (res.error) throw res.error;
        state.organiser = res.data || null;
        if (state.organiser) claimReferral();
        sendSignupRef();
        return sb.rpc('is_admin').then(
          function (r) {
            state.admin = r.data === true;
            return state.organiser;
          },
          function () {
            state.admin = false;
            return state.organiser;
          },
        );
      });
  }
  // Signed up with another organiser's referral link (?ref=<code>, Promote in
  // HQ): kept until this account is an organiser, then claimed once.
  var REF_KEY = 'dayli_hq_ref';
  function claimReferral() {
    var code = null;
    try {
      code = localStorage.getItem(REF_KEY);
    } catch (e) {
      code = null;
    }
    if (!code) return;
    sb.rpc('organiser_referral_claim', { p_code: code }).then(function (r) {
      if (r.error) return;
      try {
        localStorage.removeItem(REF_KEY);
      } catch (e) {
        /* private mode: fine */
      }
    });
  }
  // A marketing link's ref (?ref=<channel>-<variant>-<code>, kept by
  // ../ref.js): saved once on a new account so Admin → Tests can count it.
  // Referral codes (no dash) are claimReferral's, not this.
  function sendSignupRef() {
    var ref = window.dayliRef ? window.dayliRef() : null;
    if (!ref || ref.indexOf('-') < 0 || !uid()) return;
    sb.rpc('set_signup_ref', { p_ref: ref }).then(function (r) {
      if (r.error) return;
      try {
        localStorage.removeItem('dayli-ref');
      } catch (e) {
        /* private mode: fine */
      }
    });
  }
  function isVerified() {
    return !!(state.organiser && state.organiser.email_verified_at);
  }

  // Where a signed-in person should be: profile first, then a confirmed
  // email, then their events.
  // A link into an event's Tickets page (an email's advert buttons) opened
  // while signed out: kept for this tab, and gone to once signed in.
  var WANTED_KEY = 'dayli_hq_wanted';
  function keepWanted(hash) {
    if (!/^\/tickets\/[0-9a-f-]{36}(\?[\w=&%.-]{0,200})?$/i.test(hash)) return;
    try {
      sessionStorage.setItem(WANTED_KEY, '#' + hash);
    } catch (e) {
      /* private mode: they land on the dashboard instead */
    }
  }
  function takeWanted() {
    var w = null;
    try {
      w = sessionStorage.getItem(WANTED_KEY);
      sessionStorage.removeItem(WANTED_KEY);
    } catch (e) {
      w = null;
    }
    return w;
  }
  function homeHash() {
    // Part-way through claiming a venue (signed up from its claim link).
    var claiming = claim.pending();
    if (claiming) return '#/claim/' + claiming;
    if (state.organiser && isVerified()) {
      var wanted = takeWanted();
      if (wanted) return wanted;
    }
    if (HQ) return hq.homeHash();
    if (!state.organiser) return state.admin ? '#/admin' : '#/profile';
    if (!isVerified()) return '#/verify';
    return '#/overview';
  }

  // The sidebar (wide screens) or top bar + tabs (narrow) show once signed in.
  var menuOpen = false;
  function setShell(signedIn, current) {
    document.body.classList.toggle('auth', !signedIn);
    side.hidden = !signedIn;
    topbar.hidden = !signedIn;
    // HQ draws its own menus once it has loaded: until then, none (not the
    // organiser site's list of tabs, which flashes up first on a phone).
    var menusReady = !HQ || hq.ready();
    tabsNav.hidden = !signedIn || !menusReady;
    document.getElementById('nav').hidden = !menusReady;
    var links = Array.prototype.slice.call(document.querySelectorAll('a[data-route]'));
    links.forEach(function (a) {
      a.classList.toggle('on', a.dataset.route === current);
      if (a.dataset.route === 'admin') a.hidden = !state.admin;
    });
    if (HQ && signedIn && hq.ready()) hq.drawMenus();
    else assistantBadge();
    var account = document.getElementById('account');
    if (signedIn && account) {
      account.innerHTML =
        '<b>' +
        esc(state.organiser ? state.organiser.name : HQ ? 'Dayli HQ' : 'New organiser') +
        '</b><span>' +
        esc(email() || '') +
        (state.organiser ? (isVerified() ? ' · verified' : ' · not confirmed') : '') +
        '</span>';
    }
    closeMenu();
  }
  function closeMenu() {
    menuOpen = false;
    var sheet = document.getElementById('menu-sheet');
    if (sheet) sheet.remove();
    document.getElementById('menu').setAttribute('aria-expanded', 'false');
  }
  document.getElementById('menu').onclick = function () {
    if (menuOpen) return closeMenu();
    menuOpen = true;
    this.setAttribute('aria-expanded', 'true');
    var sheet = document.createElement('div');
    sheet.className = 'menu-sheet';
    sheet.id = 'menu-sheet';
    sheet.innerHTML = HQ
      ? hq.menuSheet() + '<button type="button" class="linkish" id="menu-sign-out" style="padding: 12px">Sign out</button>'
      : '<a href="#/overview">Overview</a><a href="#/events">Events</a><a href="#/analytics">Analytics</a><a href="#/payouts">Tickets &amp; payouts</a><a href="#/profile">Profile</a>' +
      (state.admin ? '<a href="#/admin">Admin</a>' : '') +
      '<a href="#/events/new">+ New event</a><button type="button" class="linkish" id="menu-sign-out" style="padding: 12px">Sign out</button>';
    document.body.appendChild(sheet);
    document.getElementById('menu-sign-out').onclick = signOut;
  };

  // --- router ----------------------------------------------------------------

  // Pages with a Back link, and where it goes when there's nothing in HQ to go back to.
  var BACK_TO = {
    events: function () {
      return '#/events';
    },
    advertise: function () {
      return '#/events';
    },
    tickets: function () {
      return '#/payouts';
    },
    checkin: function (id) {
      return '#/tickets/' + id;
    },
    analytics: function () {
      return '#/analytics';
    },
  };
  function route() {
    if (!state.ready) return;
    var hash = location.hash.replace(/^#/, '');
    if (hash.charAt(0) !== '/') hash = '/overview';
    var parts = hash.split('?')[0].split('/').filter(Boolean);
    var query = {};
    (hash.split('?')[1] || '').split('&').forEach(function (kv) {
      if (!kv) return;
      var i = kv.indexOf('=');
      query[decodeURIComponent(i < 0 ? kv : kv.slice(0, i))] = decodeURIComponent(i < 0 ? '' : kv.slice(i + 1));
    });
    var signedIn = !!state.session;
    state.back = signedIn && parts[1] && BACK_TO[parts[0]] ? BACK_TO[parts[0]](parts[1]) : null;
    if (parts[0] !== 'checkin' && parts[0] !== 'scan') tickets.stopCamera();
    setShell(signedIn && state.organiser !== undefined, parts[0]);

    if (parts[0] === 'reset') return screenReset();
    if (!signedIn) {
      if (parts[0] === 'sign-in' || parts[0] === 'create-account') {
        return screenSignIn(parts[0] === 'create-account' ? 'create' : 'signin');
      }
      if (parts[0] === 'verify' && state.pendingEmail) return screenVerify();
      if (parts[0] === 'claim') return claim.screenOut(parts[1] || '');
      if (parts[0] === 'claim-page') return claim.fromPage(parts[1] || '', false);
      if (HQ && parts[0] === 'join') return hq.screenJoinOut(parts[1] || '');
      if (HQ && (parts[0] === 'game' || parts[0] === 'pg')) return hq.screenGameOut(parts[1] || '', query.want);
      keepWanted(hash);
      return screenSignIn('signin');
    }
    if (state.organiser === undefined) {
      loading();
      return loadOrganiser().then(route, function (err) {
        render(
          notice('error', esc(friendly(err))) + '<button class="btn" id="retry">Try again</button>',
          true,
        );
        $('#retry').onclick = function () {
          loading();
          loadOrganiser().then(route, function () {
            route();
          });
        };
      });
    }
    if (parts[0] === 'claim') return claim.screen(parts[1] || '');
    if (parts[0] === 'claim-page') return claim.fromPage(parts[1] || '', true);
    // A venue that has just claimed: onboarding, or "pending" while Dayli checks.
    if (state.venue === undefined) {
      loading();
      return venue.load().then(route);
    }
    if (parts[0] !== 'events' && parts[0] !== 'venue') state.venueReturn = null;
    if (parts[0] === 'venue') {
      if (parts[1] === 'page') {
        if (!state.organiser || !venue.hasDone()) return go('#/venue');
        return yourPage.screen({ onboard: { next: '#/venue/link', back: '#/venue', top: venue.top(1) } });
      }
      // Step 2: their what's-on or ticket page, kept up to date by Dayli (assistant.js).
      if (parts[1] === 'link') {
        if (!state.organiser || !venue.hasDone()) return go('#/venue');
        return assistant.setup({
          top: venue.top(2),
          back: '#/venue/page',
          skip: '#/venue/events',
          next: '#/venue/done',
          url: venue.whatsOn(),
        });
      }
      // After "put them live": the welcome is done, on to their events.
      if (parts[1] === 'done') return venue.finish('#/events');
      return venue.screen(parts[1] || '');
    }
    if (venue.needsWelcome() && (!parts[0] || parts[0] === 'overview' || parts[0] === 'welcome' || parts[0] === 'home')) return go('#/venue');
    document.body.classList.remove('hq-bare');
    if (HQ) {
      if (!hq.ready()) {
        loading();
        return hq.load().then(route, function (err) {
          render(notice('error', esc(friendly(err))), true);
        });
      }
      var free = ['welcome', 'verify', 'profile', 'reset', 'admin', 'join', 'play', 'game', 'pg', 'me'];
      // Waiting for Dayli to okay a venue claim: that, not HQ's own welcome.
      if (!hq.onboarded() && venue.onlyPending() && ['verify', 'reset', 'admin'].indexOf(parts[0]) < 0) return go('#/venue');
      if (!hq.onboarded() && free.indexOf(parts[0]) < 0) return go(hq.homeHash()); // players: their teams
      // Set up already: signing in again goes straight to HQ, not the welcome.
      if (parts[0] === 'welcome' && hq.onboarded() && !parts[1]) return go(hq.homeHash());
      if (parts[0] === 'welcome') {
        setShell(true, 'welcome');
        if (parts[1] === 'setup') return go('#/new-team'); // old link
        if (parts[1] === 'people') return hq.screenPeople();
        return hq.screenWelcome();
      }
      if (parts[0] === 'settings') {
        setShell(true, 'settings');
        return hq.screenSettings(parts[1]);
      }
      if (parts[0] === 'game' && parts[1]) {
        setShell(true, 'game');
        return hq.screenGame(parts[1], query.want);
      }
      if (parts[0] === 'join') {
        setShell(true, 'join');
        return hq.screenJoin(parts[1] || '');
      }
      if (parts[0] === 'teams' && parts[1] && parts[2] === 'stats') {
        setShell(true, 'teams');
        return hq.screenStats(parts[1], query);
      }
      if (parts[0] === 'payments') {
        setShell(true, 'payments');
        return hq.screenPayments(query);
      }
      if (parts[0] === 'calendar') {
        setShell(true, 'calendar');
        return hq.screenCalendar(query);
      }
      if (parts[0] === 'play') {
        setShell(true, 'play');
        return hq.screenPlay(query);
      }
      if (parts[0] === 'pg' && parts[1]) {
        setShell(true, 'play');
        return hq.screenPlayerGame(parts[1], query);
      }
      if (parts[0] === 'me') {
        setShell(true, 'play');
        return hq.screenMe();
      }
      if (parts[0] === 'new-team') {
        setShell(true, 'teams');
        return hq.screenNewTeam(parts[1] || null, parts[2] || null);
      }
      if (parts[0] === 'more') {
        setShell(true, 'more');
        return hq.screenMore();
      }
      if (parts[0] === 'games') {
        setShell(true, 'games');
        return hq.screenGames(parts[1] || null, query);
      }
      if (parts[0] === 'home' || (parts[0] === 'teams' && !parts[1])) return go(homeHash());
    }
    switch (parts[0]) {
      case 'sign-in':
      case 'create-account':
        return go(homeHash());
      case 'verify':
        return screenVerify();
      case 'profile':
        return screenProfile();
      case 'overview':
        if (!state.organiser) return screenProfile(true);
        setShell(true, 'overview');
        return analytics.screenOverview();
      case 'analytics':
        if (!state.organiser) return screenProfile(true);
        setShell(true, 'analytics');
        return analytics.screenAnalytics(parts[1] || null, query.tab, query.days);
      case 'page':
        // Your page: the organiser's public page at daylicalendar.co.uk/v/…
        if (!parts[1]) {
          if (!state.organiser) return screenProfile(true);
          setShell(true, 'page');
          return yourPage.screen();
        }
        // From a team's public page ("Edit this page in Dayli HQ"): its editor, for its managers.
        if (!HQ) return go(homeHash());
        return sb
          .rpc('team_page_public', { p_slug: parts[1] })
          .then(function (r) {
            go(r.data && r.data.calendar_id ? '#/teams/' + r.data.calendar_id + '/page' : homeHash());
          });
      case 'teams':
        if (!HQ) return go(homeHash());
        setShell(true, 'teams');
        return teams.screen(parts, query);
      case 'admin':
        if (!state.admin) return go(homeHash());
        setShell(true, 'admin');
        return admin.screen(query.tab, query.days);
      case 'payouts':
        if (!state.organiser) return screenProfile(true);
        setShell(true, 'payouts');
        return tickets.payouts(query);
      case 'scan':
        if (!state.organiser) return screenProfile(true);
        setShell(true, 'payouts');
        return tickets.scanNow();
      case 'advertise':
        if (!state.organiser) return screenProfile(true);
        if (!parts[1]) return go('#/events');
        setShell(true, 'events');
        return screenAdvertise(parts[1], query);
      case 'tickets':
      case 'checkin':
        if (!state.organiser) return screenProfile(true);
        if (!parts[1]) return go('#/payouts');
        // Adverts were on the Tickets page: payment returns and emailed links still come here.
        if (parts[0] === 'tickets' && (query.ads != null || query.ad != null || query.ad_cancelled != null)) {
          state.trail.pop();
          return location.replace('#/advertise/' + parts[1] + '?' + hash.split('?')[1]);
        }
        setShell(true, 'payouts');
        return parts[0] === 'tickets' ? tickets.eventScreen(parts[1], query) : tickets.checkin(parts[1]);
      case 'designs':
        if (!state.organiser) return screenProfile(true);
        setShell(true, 'designs');
        return designs.screen(parts, query);
      case 'credits':
        if (!state.organiser) return screenProfile(true);
        setShell(true, 'credits');
        return credits.screen(query);
      case 'promote':
        if (!state.organiser) return screenProfile(true);
        setShell(true, 'promote');
        return promote.screen(query);
      case 'assistant':
        if (!state.organiser) return screenProfile(true);
        setShell(true, 'assistant');
        // Keeping their events up to date from their own page: straight after the
        // profile for someone new (first=1), or from the assistant's daily check.
        if (parts[1] === 'setup')
          return assistant.setup(
            query.first
              ? { skip: '#/events/new', skipLabel: 'I’ll add events myself', next: '#/events' }
              : { back: '#/assistant?tab=page', skip: '#/assistant?tab=page', skipLabel: 'Not now', next: '#/events', url: query.url || '' },
          );
        return assistant.screen(query);
      case 'events':
        if (!state.organiser) return screenProfile(true);
        setShell(true, 'events');
        if (parts[1] === 'new') return screenForm(null, query.from || null);
        if (parts[1] && parts[2] === 'stats') return go('#/analytics/' + parts[1]);
        if (parts[1]) return screenForm(parts[1]);
        return screenEvents();
      default:
        return go('#/overview');
    }
  }

  var analytics = window.DayliAnalytics({
    sb: sb,
    esc: esc,
    $: $,
    $$: $$,
    rpc: rpc,
    render: render,
    loading: loading,
    notice: notice,
    toast: toast,
    go: go,
    friendly: friendly,
    state: state,
    SITE: SITE,
    setBusy: setBusy,
    copyText: copyText,
    isVerified: isVerified,
    fmtWhen: fmtWhen,
    statusBadge: statusBadge,
    categoryLabel: categoryLabel,
    isoToZoned: isoToZoned,
    safeTz: safeTz,
  });
  var tickets = window.DayliTickets({
    sb: sb,
    esc: esc,
    $: $,
    $$: $$,
    rpc: rpc,
    render: render,
    loading: loading,
    notice: notice,
    toast: toast,
    friendly: friendly,
    setBusy: setBusy,
    uid: uid,
    kpi: analytics.ui.kpi,
    go: go,
    isVerified: isVerified,
    coverUrl: coverUrl,
    showLive: function (id) {
      state.events = null;
      showLive(id, true);
    },
    share: function (id) {
      showLive(id, false);
    },
  });
  var credits = window.DayliCredits({
    sb: sb,
    esc: esc,
    $: $,
    $$: $$,
    rpc: rpc,
    render: render,
    loading: loading,
    notice: notice,
    toast: toast,
    friendly: friendly,
    setBusy: setBusy,
  });
  var promote = window.DayliPromote({
    sb: sb,
    esc: esc,
    $: $,
    $$: $$,
    rpc: rpc,
    render: render,
    loading: loading,
    notice: notice,
    toast: toast,
    friendly: friendly,
    setBusy: setBusy,
    coverUrl: coverUrl,
    copyText: copyText,
    SITE: SITE,
  });
  var designs = window.DayliDesigns({
    credits: credits,
    sb: sb,
    esc: esc,
    $: $,
    $$: $$,
    rpc: rpc,
    render: render,
    loading: loading,
    notice: notice,
    toast: toast,
    go: go,
    friendly: friendly,
    setBusy: setBusy,
    uid: uid,
    coverUrl: coverUrl,
    shrinkPicture: shrinkPicture,
    isAdmin: function () {
      return Boolean(state.admin);
    },
  });
  var claim = window.DayliClaim({
    esc: esc,
    $: $,
    rpc: rpc,
    render: render,
    loading: loading,
    notice: notice,
    toast: toast,
    toastError: function (ex) {
      toast(friendly(ex));
    },
    go: go,
    friendly: friendly,
    setBusy: setBusy,
    signOut: function () {
      signOut();
    },
    email: function () {
      return email();
    },
    passwordAuth: function (mode, address, password, button, err) {
      return passwordAuth(mode, address, password, button, err);
    },
    // A confirmed email is needed: the code screen, which comes back here.
    verify: function () {
      state.pendingEmail = email();
      state.codeSent = false;
      state.signupCode = false;
      go('#/verify');
    },
    // After a claim: the venue onboarding, pending or done.
    afterClaim: function () {
      state.venue = undefined;
      state.organiser = undefined;
      if (HQ) hq.reset();
      return loadOrganiser()
        .catch(function () {})
        .then(function () {
          return HQ ? hq.load(true).catch(function () {}) : null;
        })
        .then(function () {
          go('#/venue');
        });
    },
    // After a claim: their organiser profile and HQ's choices again.
    reload: function () {
      state.organiser = undefined;
      if (HQ) hq.reset();
      return loadOrganiser()
        .catch(function () {})
        .then(function () {
          return HQ ? hq.load(true).catch(function () {}) : null;
        });
    },
  });

  var admin = window.DayliAdmin(
    {
      tickets: tickets,
      claim: claim,
      promote: promote,
      sb: sb,
      esc: esc,
      $: $,
      $$: $$,
      rpc: rpc,
      render: render,
      loading: loading,
      notice: notice,
      toast: toast,
      go: go,
      friendly: friendly,
      setBusy: setBusy,
      categoryLabel: categoryLabel,
    },
    analytics.ui,
  );

  var teams = window.DayliTeams({
    sb: sb,
    esc: esc,
    $: $,
    $$: $$,
    rpc: rpc,
    render: render,
    loading: loading,
    notice: notice,
    toast: toast,
    go: go,
    friendly: friendly,
    setBusy: setBusy,
    SITE: SITE,
  });

  // Your page (page.js) and the Dayli assistant (assistant.js).
  var suggestionCount = 0;
  // How many suggestions are waiting, on the assistant's menu item.
  function assistantBadge() {
    if (!state.session || !state.organiser) return;
    assistant.peek();
    // The menus sit outside the screen itself, so the whole document is searched.
    $$('.side-nav a[href="#/assistant"], .tabs-nav a[href="#/assistant"]', document).forEach(function (a) {
      var badge = a.querySelector('.nav-badge');
      if (!suggestionCount) {
        if (badge) a.removeChild(badge);
        return;
      }
      if (!badge) {
        badge = document.createElement('i');
        badge.className = 'nav-badge';
        a.appendChild(badge);
      }
      badge.textContent = suggestionCount > 9 ? '9+' : String(suggestionCount);
    });
  }
  var pagesCtx = {
    sb: sb,
    esc: esc,
    $: $,
    $$: $$,
    rpc: rpc,
    render: render,
    loading: loading,
    notice: notice,
    toast: toast,
    go: go,
    friendly: friendly,
    setBusy: setBusy,
    state: state,
    SITE: SITE,
    uid: uid,
    coverUrl: coverUrl,
    thumbPath: thumbPath,
    coverCache: COVER_CACHE,
    shrinkPicture: shrinkPicture,
    copyText: copyText,
    checkLinks: checkLinks,
    geocode: function (address, venue) {
      return geocode(address, venue);
    },
    zonedToIso: zonedToIso,
    isoToZoned: isoToZoned,
    categories: CATEGORIES,
    uploadCover: uploadCover,
    uploadLogo: uploadLogo,
    setCount: function (n) {
      suggestionCount = n || 0;
      assistantBadge();
    },
  };
  var yourPage = window.DayliPage(pagesCtx);
  var venue = window.DayliVenue({
    esc: esc,
    $: $,
    $$: $$,
    rpc: rpc,
    render: render,
    loading: loading,
    toast: toast,
    go: go,
    setBusy: setBusy,
    state: state,
    SITE: SITE,
    coverUrl: coverUrl,
    thumbPath: thumbPath,
    copyText: copyText,
    signOut: function () {
      signOut();
    },
    home: function () {
      return homeHash();
    },
    reload: function () {
      state.organiser = undefined;
      if (HQ) hq.reset();
      return loadOrganiser()
        .catch(function () {})
        .then(function () {
          return HQ ? hq.load(true).catch(function () {}) : null;
        });
    },
  });
  var assistant = window.DayliAssistant(pagesCtx);

  var hq = window.DayliHQ({
    sb: sb,
    esc: esc,
    $: $,
    $$: $$,
    rpc: rpc,
    render: render,
    loading: loading,
    notice: notice,
    toast: toast,
    go: go,
    friendly: friendly,
    setBusy: setBusy,
    state: state,
    SITE: SITE,
    signOut: function () {
      signOut();
    },
    email: function () {
      return email();
    },
    shrinkPicture: function (file, size, quality) {
      return shrinkPicture(file, size, quality);
    },
    passwordAuth: function (mode, address, password, button, err) {
      return passwordAuth(mode, address, password, button, err);
    },
    codeSignIn: function (address, button, err, message) {
      return codeSignIn(address, button, err, message);
    },
    // The menus were redrawn: the assistant's count goes back on.
    menusDrawn: function () {
      assistantBadge();
    },
  });

  // HQ: its name, and Teams in the menus.
  if (HQ) {
    document.title = 'Dayli HQ';
    document.body.classList.add('hq');
    Array.prototype.slice.call(document.querySelectorAll('.brand span')).forEach(function (el) {
      el.textContent = 'HQ';
      el.classList.add('hq');
    });
    Array.prototype.slice.call(document.querySelectorAll('[data-route="teams"]')).forEach(function (el) {
      el.hidden = false;
    });
  }

  // --- sign in / create account --------------------------------------------

  function screenSignIn(mode) {
    if (HQ && !state.classicSignIn) return screenSignInHQ(mode);
    render(
      '<h1>Dayli for organisers</h1>' +
        '<p class="muted">List your events so people nearby can find them, say they’re going and keep them in their calendars.</p>' +
        '<div class="tabs"><button type="button" data-mode="signin" class="' +
        (mode === 'signin' ? 'on' : '') +
        '">Sign in</button><button type="button" data-mode="create" class="' +
        (mode === 'create' ? 'on' : '') +
        '">Create account</button></div>' +
        '<form class="card" id="auth-form" novalidate>' +
        '<label class="field"><span>Email</span><input type="email" name="email" autocomplete="email" required /></label>' +
        '<div class="notice error" id="err" hidden></div>' +
        '<button class="btn primary block" type="button" id="code">' +
        (mode === 'create' ? 'Create account with an emailed code' : 'Email me a code to sign in') +
        '</button>' +
        '<div class="hint">We email a 6-digit code; no password needed. The same email as the Dayli app works here.</div>' +
        '<div class="actions"><button type="button" class="linkish" id="use-password">' +
        (mode === 'create' ? 'Set a password instead' : 'Sign in with a password instead') +
        '</button></div>' +
        '<div id="pw-block" hidden>' +
        '<label class="field"><span>Password</span><input type="password" name="password" autocomplete="' +
        (mode === 'create' ? 'new-password' : 'current-password') +
        '" minlength="8" />' +
        (mode === 'create' ? '<div class="hint">At least 8 characters.</div>' : '') +
        '</label>' +
        '<button class="btn block" type="submit">' +
        (mode === 'create' ? 'Create account with this password' : 'Sign in with password') +
        '</button>' +
        (mode === 'signin'
          ? '<div class="actions"><button type="button" class="linkish" id="forgot">Forgot password?</button></div>'
          : '') +
        '</div></form>' +
        '<p class="muted small">Signed up in the Dayli app? You already have an account: just email yourself a code. You can add a password later from your profile.</p>',
      true,
    );
    $$('.tabs button').forEach(function (b) {
      b.onclick = function () {
        var keep = $('[name=email]').value;
        screenSignIn(b.dataset.mode);
        $('[name=email]').value = keep;
      };
    });
    var form = $('#auth-form');
    var err = $('#err');
    $('#use-password').onclick = function () {
      var block = $('#pw-block');
      block.hidden = !block.hidden;
      if (!block.hidden) $('[name=password]').focus();
    };
    form.onsubmit = function (e) {
      e.preventDefault();
      err.hidden = true;
      var address = $('[name=email]').value.trim();
      var password = $('[name=password]').value;
      if (!/^\S+@\S+\.\S+$/.test(address)) return showError(err, 'Enter your email address.');
      if ($('#pw-block').hidden) return $('#code').click();
      if (mode === 'create' && password.length < 8)
        return showError(err, 'Use a password of at least 8 characters.');
      if (!password) return showError(err, 'Enter your password.');
      var button = $('button[type=submit]', form);
      setBusy(button, true);
      var p =
        mode === 'create'
          ? sb.auth.signUp({ email: address, password: password, options: { data: { signup_source: 'hq' } } })
          : sb.auth.signInWithPassword({ email: address, password: password });
      p.then(function (res) {
        setBusy(button, false);
        var user = res.data && res.data.user;
        var exists =
          (res.error && mode === 'create' && /already|registered/i.test(res.error.message)) ||
          (!res.error && mode === 'create' && user && user.identities && user.identities.length === 0);
        if (exists) {
          // They signed up in the app (an emailed code, no password): send a
          // code and carry on, rather than turning them away.
          return codeInstead(address, button, 'You already have a Dayli account. We’ve emailed you a code to sign in with.');
        }
        if (res.error) {
          if (mode === 'signin' && /Invalid login credentials/i.test(res.error.message)) {
            return showError(
              err,
              'That email and password don’t match. If you signed up in the Dayli app you may not have a password yet: use “Email me a code to sign in”.',
            );
          }
          return showError(err, friendly(res.error));
        }
        if (!res.data || !res.data.session) {
          // Confirmation by email is on: sign-up has already emailed the
          // 6-digit code, so go straight to typing it in.
          state.pendingEmail = address;
          state.codeSent = true;
          return go('#/verify');
        }
        state.session = res.data.session;
        state.organiser = undefined;
        loadOrganiser().then(
          function () {
            go(homeHash());
          },
          function () {
            go('#/overview');
          },
        );
      }).catch(function (ex) {
        setBusy(button, false);
        showError(err, friendly(ex));
      });
    };
    function codeInstead(address, button, message) {
      setBusy(button, true, 'Sending…');
      sendCode(address, mode === 'create').then(
        function () {
          setBusy(button, false);
          state.pendingEmail = address;
          state.codeSent = true;
          if (message) toast(message);
          go('#/verify');
        },
        function (ex) {
          setBusy(button, false);
          showError(
            err,
            /Signups not allowed|not found/i.test(ex.message || '')
              ? 'We couldn’t find an account for that email. Switch to “Create account”.'
              : friendly(ex),
          );
        },
      );
    }
    $('#code').onclick = function () {
      err.hidden = true;
      var address = $('[name=email]').value.trim();
      if (!/^\S+@\S+\.\S+$/.test(address)) return showError(err, 'Enter your email address first.');
      codeInstead(address, $('#code'), null);
    };
    var forgot = $('#forgot');
    if (forgot) {
      forgot.onclick = function () {
        err.hidden = true;
        var address = $('[name=email]').value.trim();
        if (!/^\S+@\S+\.\S+$/.test(address))
          return showError(err, 'Enter your email address first.');
        setBusy(forgot, true, 'Sending…');
        sb.auth
          .resetPasswordForEmail(address, { redirectTo: location.origin + location.pathname + '?reset=1' })
          .then(function (res) {
            setBusy(forgot, false);
            if (res.error) return showError(err, friendly(res.error));
            toast('Check your email for a link to choose a new password.');
          })
          .catch(function (ex) {
            setBusy(forgot, false);
            showError(err, friendly(ex));
          });
      };
    }
  }

  // Dayli HQ: create an account (email, password, then a one-off code we
  // email) or sign in with email and password. Accounts made in the Dayli
  // app with only a code can still ask for a code.
  function screenSignInHQ(mode) {
    mode = mode === 'create' ? 'create' : 'signin';
    var create = mode === 'create';
    render(
      '<div class="hq-auth"><div class="hq-auth-logo"><img src="../img/icon.svg" alt="" />Dayli <span>HQ</span></div>' +
        '<h1>' +
        (create ? 'Create your account' : 'Welcome back') +
        '</h1><p class="muted">' +
        (create
          ? 'Run your team, games and events. Your account works in the Dayli app too, if you ever want it.'
          : 'Sign in to run your team, games and events.') +
        '</p>' +
        '<div class="hq-auth-tabs" role="tablist"><button type="button" data-mode="signin" class="' +
        (create ? '' : 'on') +
        '">Sign in</button><button type="button" data-mode="create" class="' +
        (create ? 'on' : '') +
        '">Create account</button></div>' +
        '<form id="hq-auth" novalidate>' +
        '<label class="hq-auth-lbl" for="hq-email">Email</label><input type="email" id="hq-email" name="email" class="hq-auth-inp" autocomplete="email" placeholder="you@example.com" />' +
        '<label class="hq-auth-lbl" for="hq-pw">Password</label><input type="password" id="hq-pw" name="password" class="hq-auth-inp" autocomplete="' +
        (create ? 'new-password' : 'current-password') +
        '" minlength="8" placeholder="' +
        (create ? 'At least 8 characters' : 'Your password') +
        '" />' +
        '<div class="notice error" id="err" hidden></div><button class="btn primary hq-auth-go" type="submit">' +
        (create ? 'Create account' : 'Sign in') +
        '</button></form>' +
        (create
          ? '<p class="muted small">We’ll email you a 6-digit code to confirm it’s you. You only need it once.</p>'
          : '<p class="small hq-auth-alt"><button type="button" class="linkish" id="hq-forgot">Forgot password?</button> · <button type="button" class="linkish" id="hq-code">Email me a code instead</button></p>') +
        '</div>',
      true,
    );
    var err = $('#err');
    $$('.hq-auth-tabs button').forEach(function (b) {
      b.onclick = function () {
        var keep = $('#hq-email').value;
        go(b.dataset.mode === 'create' ? '#/create-account' : '#/sign-in');
        setTimeout(function () {
          var input = $('#hq-email');
          if (input && keep) input.value = keep;
        }, 0);
      };
    });
    function address() {
      return $('#hq-email').value.trim();
    }
    $('#hq-auth').onsubmit = function (e) {
      e.preventDefault();
      err.hidden = true;
      var a = address();
      var pw = $('#hq-pw').value;
      if (!/^\S+@\S+\.\S+$/.test(a)) return showError(err, 'Enter your email address.');
      if (create && pw.length < 8) return showError(err, 'Use a password of at least 8 characters.');
      if (!pw) return showError(err, 'Enter your password.');
      passwordAuth(mode, a, pw, $('.hq-auth-go'), err);
    };
    if (!create) {
      $('#hq-code').onclick = function () {
        err.hidden = true;
        var a = address();
        if (!/^\S+@\S+\.\S+$/.test(a)) return showError(err, 'Enter your email address first.');
        codeSignIn(a, this, err, null);
      };
      $('#hq-forgot').onclick = function () {
        err.hidden = true;
        var a = address();
        if (!/^\S+@\S+\.\S+$/.test(a)) return showError(err, 'Enter your email address first.');
        var button = this;
        setBusy(button, true, 'Sending…');
        sb.auth
          .resetPasswordForEmail(a, { redirectTo: location.origin + location.pathname + '?reset=1' })
          .then(function (res) {
            setBusy(button, false);
            if (res.error) return showError(err, friendly(res.error));
            toast('Check your email for a link to choose a new password.');
          })
          .catch(function (ex) {
            setBusy(button, false);
            showError(err, friendly(ex));
          });
      };
    }
  }

  // Email and password: create (then the emailed code) or sign in. Shared by
  // HQ's sign-in and the team join page.
  function passwordAuth(mode, address, password, button, err) {
    setBusy(button, true);
    var p =
      mode === 'create'
        ? sb.auth.signUp({ email: address, password: password, options: { data: { signup_source: 'hq' } } })
        : sb.auth.signInWithPassword({ email: address, password: password });
    return p
      .then(function (res) {
        setBusy(button, false);
        var user = res.data && res.data.user;
        var exists =
          (res.error && mode === 'create' && /already|registered/i.test(res.error.message)) ||
          (!res.error && mode === 'create' && user && user.identities && user.identities.length === 0);
        if (exists) {
          // Already on Dayli: their password signs them in; if it isn't theirs
          // (or they've never set one), a code to sign in with.
          setBusy(button, true);
          return sb.auth.signInWithPassword({ email: address, password: password }).then(function (r2) {
            setBusy(button, false);
            if (!r2.error && r2.data && r2.data.session) return signedIn(r2.data.session);
            return codeSignIn(address, button, err, 'You already have a Dayli account. We’ve emailed you a code to sign in with.');
          });
        }
        if (res.error) {
          if (mode === 'signin' && /Invalid login credentials/i.test(res.error.message)) {
            return showError(
              err,
              'That email and password don’t match. Signed up in the Dayli app? You may not have a password yet: use “Email me a code instead”.',
            );
          }
          if (mode === 'signin' && /not confirmed/i.test(res.error.message)) {
            return codeSignIn(address, button, err, 'Confirm your email first: we’ve sent you a code.');
          }
          return showError(err, friendly(res.error));
        }
        if (!res.data || !res.data.session) {
          // New account: sign-up has emailed the 6-digit code.
          state.pendingEmail = address;
          state.codeSent = true;
          state.signupCode = true;
          return go('#/verify');
        }
        signedIn(res.data.session);
      })
      .catch(function (ex) {
        setBusy(button, false);
        showError(err, friendly(ex));
      });
  }
  function signedIn(session) {
    state.session = session;
    state.organiser = undefined;
    loadOrganiser().then(
      function () {
        go(homeHash());
      },
      function () {
        go(homeHash());
      },
    );
  }
  function codeSignIn(address, button, err, message) {
    setBusy(button, true, 'Sending…');
    return sendCode(address, false).then(
      function () {
        setBusy(button, false);
        state.pendingEmail = address;
        state.codeSent = true;
        state.signupCode = false;
        if (message) toast(message);
        go('#/verify');
      },
      function (ex) {
        setBusy(button, false);
        showError(
          err,
          /Signups not allowed|not found/i.test(ex.message || '')
            ? 'We couldn’t find an account for that email. Choose “Create account”.'
            : friendly(ex),
        );
      },
    );
  }

  function sendCode(address, create) {
    return sb.auth
      .signInWithOtp({
        email: address,
        // Accounts made here say so: Admin → Sign-ups shows them as Dayli HQ.
        options: { shouldCreateUser: Boolean(create), data: create ? { signup_source: 'hq' } : undefined },
      })
      .then(function (res) {
        if (res.error) throw res.error;
      });
  }

  // --- confirm your email ----------------------------------------------------

  function screenVerify() {
    var address = state.pendingEmail || email();
    if (!address) return go('#/sign-in');
    var sent = state.codeSent && state.pendingEmail === address;
    render(
      (HQ
        ? '<div class="hq-auth hq-auth-code"><h1>Check your email</h1><p class="muted">We sent a 6-digit code to <b>' +
          esc(address) +
          '</b>. The email is called “Your Dayli code”.</p>'
        : '<h1>Confirm your email</h1>' +
          '<p class="muted">Before an event goes live we check the address is yours, so people know who’s behind it. We email a 6-digit code to <b>' +
          esc(address) +
          '</b>; type it in here. The email is called “Your Dayli code”.</p>') +
        '<div class="card">' +
        '<div id="step-send"' +
        (sent ? ' hidden' : '') +
        '><button class="btn primary block" id="send">Email me a code</button></div>' +
        '<form id="step-code" novalidate' +
        (sent ? '' : ' hidden') +
        '>' +
        '<label class="field"><span>Code from the email</span><input class="code-input" type="text" name="token" inputmode="numeric" autocomplete="one-time-code" maxlength="8" /></label>' +
        '<div class="notice error" id="err" hidden></div>' +
        '<button class="btn primary block" type="submit">Confirm</button>' +
        '<div class="actions" style="justify-content: space-between">' +
        '<button type="button" class="linkish" id="resend">Send a new code</button>' +
        (state.session ? '<a href="#/overview">Later</a>' : '<a href="#/sign-in">Back</a>') +
        '</div></form></div>' +
        (isVerified() ? notice('info', 'Your email is already confirmed.') : '') +
        (HQ ? '</div>' : ''),
      true,
    );
    var err = $('#err');
    function send(button) {
      setBusy(button, true, 'Sending…');
      // A new account's code comes from sign-up; ask for that one again.
      (state.signupCode
        ? sb.auth.resend({ type: 'signup', email: address }).then(function (r) {
            if (r.error) throw r.error;
          })
        : sendCode(address)
      ).then(
        function () {
          setBusy(button, false);
          state.pendingEmail = address;
          state.codeSent = true;
          $('#step-send').hidden = true;
          $('#step-code').hidden = false;
          $('[name=token]').focus();
          toast('Code sent. Check your inbox (and junk folder).');
        },
        function (ex) {
          setBusy(button, false);
          $('#step-code').hidden = false;
          showError(err, friendly(ex));
        },
      );
    }
    $('#send').onclick = function () {
      send(this);
    };
    $('#resend').onclick = function () {
      send(this);
    };
    $('#step-code').onsubmit = function (e) {
      e.preventDefault();
      err.hidden = true;
      var token = $('[name=token]').value.replace(/\D/g, '');
      if (token.length < 6) return showError(err, 'Enter the 6-digit code from the email.');
      var button = $('button[type=submit]');
      setBusy(button, true, 'Checking…');
      sb.auth
        .verifyOtp({ email: address, token: token, type: 'email' })
        .then(function (res) {
          if (res.error) throw res.error;
          state.session = res.data.session || state.session;
          state.pendingEmail = null;
          state.signupCode = false;
          state.codeSent = false;
          // The new session came from an emailed code, which is what counts.
          return rpc('organiser_mark_verified').catch(function () {
            return false;
          });
        })
        .then(function () {
          return loadOrganiser().catch(function () {});
        })
        .then(function () {
          setBusy(button, false);
          // HQ: straight on to what you run (an organiser profile is only for events).
          if (HQ || claim.pending()) return go(homeHash());
          if (!state.organiser) {
            toast('Email confirmed. Now tell people who you are.');
            return go('#/profile');
          }
          toast(isVerified() ? 'Email confirmed. You can publish events.' : 'Signed in.');
          go(state.afterVerify || takeWanted() || '#/overview');
          state.afterVerify = null;
        })
        .catch(function (ex) {
          setBusy(button, false);
          showError(err, friendly(ex));
        });
    };
  }

  // --- reset password --------------------------------------------------------

  function screenReset() {
    if (!state.session) {
      render(
        '<h1>Choose a new password</h1>' +
          notice(
            'warn',
            'This link has expired or was already used. Go back to <a href="#/sign-in">sign in</a> and use “Forgot password?” again.',
          ),
        true,
      );
      return;
    }
    render(
      '<h1>Choose a new password</h1>' +
        '<form class="card" id="reset-form" novalidate>' +
        '<label class="field"><span>New password</span><input type="password" name="password" autocomplete="new-password" minlength="8" /><div class="hint">At least 8 characters.</div></label>' +
        '<label class="field"><span>Again, to be sure</span><input type="password" name="again" autocomplete="new-password" /></label>' +
        '<div class="notice error" id="err" hidden></div>' +
        '<button class="btn primary block" type="submit">Save password</button></form>',
      true,
    );
    var err = $('#err');
    $('#reset-form').onsubmit = function (e) {
      e.preventDefault();
      err.hidden = true;
      var password = $('[name=password]').value;
      if (password.length < 8) return showError(err, 'Use a password of at least 8 characters.');
      if (password !== $('[name=again]').value)
        return showError(err, 'The two passwords don’t match.');
      var button = $('button[type=submit]');
      setBusy(button, true, 'Saving…');
      sb.auth
        .updateUser({ password: password })
        .then(function (res) {
          setBusy(button, false);
          if (res.error) return showError(err, friendly(res.error));
          state.recovery = false;
          toast('Password saved.');
          go(homeHash());
        })
        .catch(function (ex) {
          setBusy(button, false);
          showError(err, friendly(ex));
        });
    };
  }

  // --- organiser profile -------------------------------------------------------

  function screenProfile(forced) {
    var o = state.organiser || {};
    var first = !state.organiser;
    var initialsOf = function (name) {
      return (name || '?')
        .split(/\s+/)
        .map(function (w) {
          return w.charAt(0);
        })
        .join('')
        .slice(0, 2)
        .toUpperCase();
    };
    var initials = initialsOf(o.name || email());
    var logoUrl = o.logo_path ? coverUrl(o.logo_path) : '';
    var mark = function (id, size) {
      return (
        '<span class="pa-logo" id="' +
        id +
        '" style="width: ' +
        size +
        'px; height: ' +
        size +
        'px; font-size: ' +
        Math.round(size * 0.4) +
        'px' +
        (logoUrl ? '; background-image: url(&quot;' + esc(logoUrl) + '&quot;)' : '') +
        '">' +
        (logoUrl ? '' : esc(initials)) +
        '</span>'
      );
    };
    var steps = first
      ? '<div class="steps"><b>1</b><span>Who you are</span><em></em><b class="off">2</b><span class="off">Confirm email</span><em></em><b class="off">3</b><span class="off">First event</span></div>'
      : '';
    var section = function (title, sub, body) {
      return '<div class="pa-sec"><div><h2>' + title + '</h2><p>' + sub + '</p></div><div>' + body + '</div></div>';
    };
    var form =
      '<form id="profile-form" novalidate>' +
      section(
        'Who you are',
        'Your name or your venue’s, as people will know it. Shown on every event you list.',
        '<div class="pa-logo-row">' +
          mark('avatar', 76) +
          '<div><label class="btn" style="cursor: pointer">Upload a logo<input type="file" name="logo" accept="image/png,image/jpeg,image/webp" hidden /></label>' +
          '<button type="button" class="btn ghost" id="logo-remove"' +
          (logoUrl ? '' : ' hidden') +
          '>Remove</button><div class="muted small" style="margin-top: 6px">Square works best, at least 400 px. Until then your initials stand in.</div></div></div>' +
          '<label class="field"><span>Organiser name</span><input type="text" name="name" maxlength="80" required placeholder="You, your venue or your group" value="' +
          esc(o.name) +
          '" /></label>' +
          '<label class="field"><span>About</span><textarea name="bio" maxlength="1000" placeholder="Stand-up nights in East London pubs since 2019.">' +
          esc(o.bio) +
          '</textarea><div class="hint" id="bio-count"></div></label>',
      ) +
      section(
        'Where to find you',
        'Optional links shown under your name.',
        '<div class="two"><label class="field"><span>Website</span><input type="url" name="website" maxlength="200" placeholder="https://" value="' +
          esc(o.website) +
          '" /></label><label class="field"><span>Instagram</span><input type="text" name="instagram" maxlength="60" placeholder="@yourname" value="' +
          esc(o.instagram) +
          '" /></label></div>',
      ) +
      '<div class="notice error" id="err" hidden></div>' +
      '<div class="pa-save"><button class="btn primary" type="submit">' +
      (first ? 'Continue' : 'Save profile') +
      '</button></div></form>';
    var account = first
      ? ''
      : section(
          'Your account',
          'Signed in as <b>' + esc(email()) + '</b>. ' + (isVerified() ? 'Email confirmed.' : 'Email not confirmed yet: <a href="#/verify">confirm it</a> before publishing.'),
          '<label class="switch"><input type="checkbox" id="alerts"' +
            (o.alerts === false ? '' : ' checked') +
            ' /> Push me when an event reaches 10, 25, 50, 100 going, and a summary the day after each event.</label>' +
            '<p class="muted small" style="margin: 12px 0">The same email works in the Dayli app, where your events show under Events → Hosting. The app signs in with an emailed code.</p>' +
            '<details><summary class="btn small" style="display: inline-flex">Change password</summary>' +
            '<form id="pw-form" novalidate style="margin-top: 12px; max-width: 360px">' +
            '<label class="field"><span>New password</span><input type="password" name="password" autocomplete="new-password" minlength="8" /></label>' +
            '<div class="notice error" id="pw-err" hidden></div>' +
            '<button class="btn small" type="submit">Save password</button></form></details>' +
            '<div class="pa-delete"><b>Delete account</b><p class="muted small">Deletes your account, your page and all your events for good, here and in the Dayli app.</p>' +
            '<button type="button" class="btn small danger" id="del-acct">Delete account…</button></div>',
        );
    var preview =
      '<div class="pa-stick"><div class="label" style="margin-bottom: 10px">How you’ll appear</div>' +
      '<div class="pa-card"><div class="pa-banner"></div><div class="pa-card-body"><div class="pa-who">' +
      mark('pv-avatar', 48) +
      '<div><b id="pv-name">' +
      esc(o.name || 'Your name') +
      '</b><div class="muted small">Organiser on Dayli</div></div></div><p id="pv-bio">' +
      esc(o.bio || 'A few words about you.') +
      '</p><div id="pv-links"></div></div></div>' +
      '<p class="muted small" style="margin-top: 12px">Under every event you list, in the app and on its web page.</p></div>';
    render(
      '<div class="pa"><div class="pa-kick">Profile</div><h1>' +
        (first ? 'Welcome to Dayli' : 'Your organiser profile') +
        '</h1><p class="pa-lead">' +
        (first ? 'Tell people who you are. You can change it any time.' : 'Shown on every event you list. Keep it short and friendly.') +
        '</p>' +
        (forced ? notice('info', 'Set up your profile to start listing events.') : '') +
        steps +
        '<div class="pa-cols"><div>' +
        form +
        account +
        '</div><div>' +
        preview +
        '</div></div></div>',
    );
    var err = $('#err');
    var logoFile = null;
    var logoPath = o.logo_path || null;
    function setMark(url, ini) {
      ['#avatar', '#pv-avatar'].forEach(function (sel) {
        var el = $(sel);
        el.style.backgroundImage = url ? 'url("' + url + '")' : '';
        el.textContent = url ? '' : ini;
      });
    }
    function syncPreview() {
      var name = $('[name=name]').value.trim();
      var bio = $('[name=bio]').value.trim();
      $('#pv-name').textContent = name || 'Your name';
      $('#pv-bio').textContent = bio || 'A few words about you.';
      $('#bio-count').textContent = bio.length ? bio.length + ' of 1000' : '';
      if (!logoFile && !logoPath) setMark('', initialsOf(name));
      var links = [];
      var site = $('[name=website]').value.trim().replace(/^https?:\/\//i, '').replace(/\/$/, '');
      var ig = $('[name=instagram]').value.trim().replace(/^@/, '');
      if (site) links.push(site);
      if (ig) links.push('@' + ig);
      $('#pv-links').innerHTML = links
        .map(function (l) {
          return '<span class="pa-chip">' + esc(l) + '</span>';
        })
        .join('');
    }
    $('#profile-form').oninput = syncPreview;
    syncPreview();
    $('[name=logo]').onchange = function () {
      var file = this.files && this.files[0];
      if (!file) return;
      if (!/^image\/(png|jpeg|webp)$/.test(file.type)) return showError(err, 'Choose a PNG, JPEG or WebP picture.');
      if (file.size > 5 * 1024 * 1024) return showError(err, 'That picture is over 5 MB. Choose a smaller one.');
      logoFile = file;
      setMark(URL.createObjectURL(file), '');
      $('#logo-remove').hidden = false;
    };
    $('#logo-remove').onclick = function () {
      logoFile = null;
      logoPath = null;
      $('[name=logo]').value = '';
      this.hidden = true;
      setMark('', initialsOf($('[name=name]').value.trim()));
    };
    $('#profile-form').onsubmit = function (e) {
      e.preventDefault();
      err.hidden = true;
      var name = $('[name=name]').value.trim();
      if (!name) return showError(err, 'Enter a name.');
      var website = $('[name=website]').value.trim();
      if (website && !/^https?:\/\//i.test(website)) website = 'https://' + website;
      var button = $('button[type=submit]', $('#profile-form'));
      setBusy(button, true, 'Saving…');
      checkLinks([name, $('[name=bio]').value.trim(), website], [])
        .then(function () {
          return rpc('organiser_upsert', {
        p_name: name,
        p_bio: $('[name=bio]').value.trim() || null,
        p_website: website || null,
        p_instagram: $('[name=instagram]').value.trim().replace(/^@/, '') || null,
          });
        })
        .then(function (row) {
          state.organiser = row || state.organiser || { name: name };
          if (!logoFile && logoPath === (o.logo_path || null)) return row;
          var up = Promise.resolve(logoPath);
          if (logoFile) up = uploadLogoFile(logoFile);
          return up.then(function (p) {
            return rpc('organiser_logo_set', { p_path: p }).then(function () {
              state.organiser.logo_path = p;
              logoPath = p;
              logoFile = null;
            });
          });
        })
        .then(function () {
          setBusy(button, false);
          state.overview = null;
          toast('Profile saved.');
          if (first) {
            // Their events next: from their own page automatically, or by hand.
            if (isVerified()) return go('#/assistant/setup?first=1');
            state.afterVerify = '#/assistant/setup?first=1';
            go('#/verify');
          }
        })
        .catch(function (ex) {
          setBusy(button, false);
          showError(err, friendly(ex));
        });
    };
    var alerts = $('#alerts');
    if (alerts) {
      alerts.onchange = function () {
        rpc('organiser_set_alerts', { p_on: alerts.checked })
          .then(function (on) {
            if (state.organiser) state.organiser.alerts = on;
            toast(on ? 'Alerts on.' : 'Alerts off.');
          })
          .catch(function (ex) {
            alert(friendly(ex));
          });
      };
    }
    var del = $('#del-acct');
    if (del) del.onclick = deleteAccount;
    var pw = $('#pw-form');
    if (pw) {
      pw.onsubmit = function (e) {
        e.preventDefault();
        var pwErr = $('#pw-err');
        pwErr.hidden = true;
        var password = $('#pw-form [name=password]').value;
        if (password.length < 8) return showError(pwErr, 'Use a password of at least 8 characters.');
        var button = $('button[type=submit]', pw);
        setBusy(button, true, 'Saving…');
        sb.auth
          .updateUser({ password: password })
          .then(function (res) {
            setBusy(button, false);
            if (res.error) return showError(pwErr, friendly(res.error));
            $('#pw-form [name=password]').value = '';
            toast('Password saved.');
          })
          .catch(function (ex) {
            setBusy(button, false);
            showError(pwErr, friendly(ex));
          });
      };
    }
  }

  // --- events list -----------------------------------------------------------

  // Back to where the event was opened from: the venue onboarding, or the list.
  function afterEventSave() {
    var back = state.venueReturn;
    state.venueReturn = null;
    if (back) state.venue = undefined;
    return back || '#/events';
  }

  function loadEvents() {
    return Promise.all([
      rpc('my_public_events'),
      rpc('my_event_series').then(null, function () {
        return [];
      }),
      // Sales on Eventbrite, for events linked to one (eventbrite.js).
      rpc('organiser_eventbrite_status').then(null, function () {
        return null;
      }),
    ]).then(function (out) {
      state.ebLinks = {};
      ((out[2] && out[2].links) || []).forEach(function (l) {
        state.ebLinks[l.event_id] = l;
      });
      state.series = {};
      (out[1] || []).forEach(function (s) {
        state.series[s.id] = s;
      });
      state.events = out[0] || [];
      return state.events;
    });
  }

  // --- repeating events --------------------------------------------------------

  var DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  var DAY_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  // Monday first, as a week reads in the UK.
  var WEEK = [1, 2, 3, 4, 5, 6, 0];
  // "Every Thursday", "Every Tue to Sat", "Every Mon, Wed and Fri".
  function repeatLabel(days) {
    var dows = WEEK.filter(function (d) {
      return (days || []).some(function (x) {
        return Number(x.dow) === d;
      });
    });
    if (!dows.length) return '';
    if (dows.length === 7) return 'Every day';
    if (dows.length === 1) return 'Every ' + DAY_LONG[dows[0]];
    var idx = dows.map(function (d) {
      return WEEK.indexOf(d);
    });
    var run = idx.every(function (n, i) {
      return i === 0 || n === idx[i - 1] + 1;
    });
    if (run && dows.length > 2) return 'Every ' + DAY_SHORT[dows[0]] + ' to ' + DAY_SHORT[dows[dows.length - 1]];
    var names = dows.map(function (d) {
      return DAY_SHORT[d];
    });
    return 'Every ' + names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1];
  }
  // A weekly series shows as one card: its next date (or its last, when
  // none is coming), with how many more dates follow.
  function groupSeries(rows) {
    var now = Date.now();
    var pick = {};
    var later = {};
    rows.forEach(function (r) {
      if (!r.series_id) return;
      var upcoming = new Date(r.ends_at).getTime() > now;
      var cur = pick[r.series_id];
      if (upcoming) later[r.series_id] = (later[r.series_id] || 0) + 1;
      if (!cur) return (pick[r.series_id] = r);
      var curUp = new Date(cur.ends_at).getTime() > now;
      if (upcoming && (!curUp || r.starts_at < cur.starts_at)) pick[r.series_id] = r;
      else if (!upcoming && !curUp && r.starts_at > cur.starts_at) pick[r.series_id] = r;
    });
    return rows
      .filter(function (r) {
        return !r.series_id || pick[r.series_id] === r;
      })
      .map(function (r) {
        if (!r.series_id) return r;
        var s = (state.series || {})[r.series_id];
        var more = Math.max(0, (later[r.series_id] || 0) - 1);
        return Object.assign({}, r, { _repeat: s ? repeatLabel(s.days) : 'Every week', _more: more });
      });
  }

  function screenEvents() {
    loading();
    loadEvents().then(renderEvents, function (err) {
      render(
        '<div class="page-head"><h1>Your events</h1></div>' +
          notice('error', esc(friendly(err))) +
          '<button class="btn" id="retry">Try again</button>',
      );
      $('#retry').onclick = screenEvents;
    });
  }

  function statusBadge(status) {
    var label =
      status === 'published' ? 'Published' : status === 'cancelled' ? 'Cancelled' : 'Draft';
    return '<span class="badge ' + esc(status) + '">' + label + '</span>';
  }

  function renderEvents() {
    var rows = state.events || [];
    var appNote = '';
    try {
      if (!localStorage.getItem(APP_NOTE_KEY)) {
        appNote = notice(
          'info',
          '<b>Good to know:</b> the same email works in the Dayli app, where your events show under Events → Hosting. The app signs in with an emailed code, not this password. <button type="button" class="linkish" id="note-ok">Got it</button>',
        );
      }
    } catch (e) {
      appNote = '';
    }
    var verifyNote = isVerified()
      ? ''
      : notice(
          'warn',
          'Drafts are fine, but to publish you need to <a href="#/verify">confirm your email</a> first.',
        );
    var html =
      '<div class="page-head"><div><div class="label">Events</div><h1>Your events</h1><p class="muted">' +
      (state.organiser ? 'Listed as <b>' + esc(state.organiser.name) + '</b>.' : '') +
      '</p></div><a class="btn" href="#/assistant?tab=link" data-from-link>Add from a link</a><a class="btn primary" href="#/events/new">+ New event</a></div>' +
      appNote +
      verifyNote;
    if (!rows.length) {
      html +=
        '<div class="card empty"><h2>No events yet</h2><p class="muted">Make your first one: a title, a time and a place is enough to start.</p><a class="btn primary" href="#/events/new">New event</a></div>';
    }
    if (rows.length) html += '<div class="evs">' + groupSeries(rows).map(eventCard).join('') + '</div>';
    render(html);
    if (state.justPublished) {
      var fresh = state.justPublished;
      state.justPublished = null;
      showLive(fresh, true);
    }
    var ok = $('#note-ok');
    if (ok) {
      ok.onclick = function () {
        try {
          localStorage.setItem(APP_NOTE_KEY, '1');
        } catch (e) {
          /* fine */
        }
        ok.closest('.notice').remove();
      };
    }
    $$('[data-act]').forEach(function (button) {
      button.onclick = function (e) {
        var card = button.closest('[data-id]');
        var id = card && card.dataset.id;
        var act = button.dataset.act;
        if (act === 'more') {
          e.stopPropagation();
          return eventMenu(card, button);
        }
        closeEventMenu();
        if (act === 'copy') return copyText(button.dataset.link);
        if (act === 'share') return showLive(id, false);
        var ev = rows.filter(function (r) {
          return r.id === id;
        })[0];
        if (!ev) return;
        if (act === 'delete') return deleteEvent(ev, button);
        setStatus(ev, act, button);
      };
    });
  }

  // --- An event in the list: its picture with the date, the details, the
  // numbers, and its actions in a bar (the rest under More). ---------------

  var EVI = {
    megaphone: '<path d="M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1z"/><path d="M15 9a3 3 0 0 1 0 6"/><path d="M18 6a7 7 0 0 1 0 12"/>',
    share: '<path d="M12 3v12M7 8l5-5 5 5M5 13v6a2 2 0 002 2h10a2 2 0 002-2v-6"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
    ticket: '<path d="M4 8h16v3a2 2 0 000 4v3H4v-3a2 2 0 000-4z"/>',
    chart: '<path d="M5 20V11M12 20V5M19 20v-6"/>',
    poster: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M5 16l4-4 4 4 2-2 4 4"/><circle cx="14.5" cy="8" r="1.5"/>',
    more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
    cal: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>',
    pin: '<path d="M12 21s7-6.2 7-12a7 7 0 10-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="9" r="2.5"/>',
    open: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 01-1 1H5a1 1 0 01-1-1V7a1 1 0 011-1h5"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 00-2-2H6a2 2 0 00-2 2v8a2 2 0 002 2h2"/>',
    again: '<path d="M4 12a8 8 0 0114-5l2 2M20 4v5h-5M20 12a8 8 0 01-14 5l-2-2M4 20v-5h5"/>',
    pause: '<path d="M9 6v12M15 6v12"/>',
    back: '<path d="M9 14l-5-5 5-5M4 9h11a5 5 0 010 10h-3"/>',
    x: '<circle cx="12" cy="12" r="9"/><path d="M9 9l6 6M15 9l-6 6"/>',
    bin: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  };
  function evIcon(name) {
    return (
      '<svg viewBox="0 0 24 24" fill="' +
      (name === 'more' ? 'currentColor' : 'none') +
      '" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      EVI[name] +
      '</svg>'
    );
  }
  // A colour for an event with no picture yet (the same one each time).
  var EV_TINTS = [
    ['#2f6b4f', '#3f8a66'],
    ['#2b4a7a', '#5b80c4'],
    ['#5a3a6e', '#9a6bb5'],
    ['#9a4a2a', '#d9823f'],
    ['#22626a', '#3f98a0'],
  ];
  function evTint(ev) {
    var h = 0;
    String(ev.id || ev.title || '').split('').forEach(function (c) {
      h = (h * 31 + c.charCodeAt(0)) >>> 0;
    });
    var t = EV_TINTS[h % EV_TINTS.length];
    return 'linear-gradient(135deg, ' + t[0] + ', ' + t[1] + ')';
  }
  // "Tue 8 Dec · 7pm–10pm" (the year when it isn't this year).
  function evWhen(ev) {
    var tz = safeTz(ev.timezone || 'Europe/London');
    var start = new Date(ev.starts_at);
    var end = new Date(ev.ends_at);
    var yearOf = function (d) {
      return d.toLocaleDateString('en-GB', { year: 'numeric', timeZone: tz });
    };
    var dateOpts = { weekday: 'short', day: 'numeric', month: 'short', timeZone: tz };
    if (yearOf(start) !== yearOf(new Date())) dateOpts.year = 'numeric';
    var day = function (d) {
      return d.toLocaleDateString('en-GB', dateOpts).replace(',', '');
    };
    var time = function (d) {
      return d
        .toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: tz })
        .replace(':00', '')
        .replace(/\s/g, '')
        .toLowerCase();
    };
    if (isNaN(start)) return '';
    if (isNaN(end) || day(start) === day(end)) return day(start) + ' · ' + time(start) + (isNaN(end) ? '' : '–' + time(end));
    return day(start) + ' ' + time(start) + ' – ' + day(end) + ' ' + time(end);
  }
  function evDateTile(ev) {
    var tz = safeTz(ev.timezone || 'Europe/London');
    var d = new Date(ev.starts_at);
    if (isNaN(d)) return '';
    return (
      '<div class="evc-date"><small>' +
      esc(d.toLocaleDateString('en-GB', { month: 'short', timeZone: tz }).toUpperCase()) +
      '</small><b>' +
      esc(d.toLocaleDateString('en-GB', { day: 'numeric', timeZone: tz })) +
      '</b></div>'
    );
  }
  function evBarItem(icon, label, attrs, main) {
    return (
      (attrs.indexOf('href=') === 0 ? '<a ' : '<button type="button" ') +
      attrs +
      ' class="evc-act' +
      (main ? ' main' : '') +
      '">' +
      evIcon(icon) +
      '<span>' +
      esc(label) +
      '</span>' +
      (attrs.indexOf('href=') === 0 ? '</a>' : '</button>')
    );
  }
  function eventCard(ev) {
    var id = esc(ev.id);
    var past = new Date(ev.ends_at).getTime() < Date.now();
    var live = ev.status === 'published';
    var badge =
      ev.status === 'cancelled'
        ? '<span class="evc-badge cancelled">Cancelled</span>'
        : ev.status === 'draft'
          ? '<span class="evc-badge draft">Draft</span>'
          : past
            ? '<span class="evc-badge past">Past</span>'
            : '<span class="evc-badge live"><i></i>Live</span>';
    var cover = ev.cover_image_path
      ? '<div class="evc-cover pic" style="background-image: url(&quot;' + esc(coverUrl(ev.cover_image_path)) + '&quot;)">'
      : '<div class="evc-cover" style="background-image: ' + evTint(ev) + '"><span class="evc-letter">' + esc((ev.title || '?').trim().charAt(0).toUpperCase()) + '</span>';
    var price = fmtPrice(ev).replace(/\.00\b/, '');
    var ebLink = (state.ebLinks || {})[ev.id];
    var ebSold = ebLink && window.DayliEventbrite ? window.DayliEventbrite.soldLine(ebLink) : '';
    var bar = [];
    if (live && !past) bar.push(evBarItem('share', 'Share', 'data-act="share"', true));
    bar.push(evBarItem('edit', 'Edit', 'href="#/events/' + id + '"'));
    if (ev.status !== 'cancelled' && !past) bar.push(evBarItem('megaphone', 'Advertise', 'href="#/advertise/' + id + '"'));
    if (ev.status !== 'cancelled' && !past) bar.push(evBarItem('poster', 'Poster', 'href="#/designs/new?event=' + id + '"'));
    if (bar.length < 4) bar.push(evBarItem('chart', 'Stats', 'href="#/analytics/' + id + '"'));
    bar.push(evBarItem('more', 'More', 'data-act="more" aria-haspopup="menu"'));
    return (
      '<article class="evc' +
      (ev.status === 'draft' || ev.status === 'cancelled' || past ? ' quiet' : '') +
      '" data-id="' +
      id +
      '">' +
      cover +
      badge +
      evDateTile(ev) +
      '</div><div class="evc-body"><h3>' +
      esc(ev.title) +
      '</h3><div class="evc-line">' +
      evIcon('cal') +
      esc(evWhen(ev)) +
      '</div>' +
      (ev._repeat
        ? '<div class="evc-line evc-repeat">' +
          evIcon('cal') +
          esc(ev._repeat + (ev._more ? ' · ' + ev._more + (ev._more === 1 ? ' more date' : ' more dates') : '')) +
          '</div>'
        : '') +
      (ev.venue_name ? '<div class="evc-line">' + evIcon('pin') + esc(ev.venue_name) + '</div>' : '') +
      '<div class="evc-line">' +
      evIcon('ticket') +
      esc(price) +
      '</div>' +
      (ebSold ? '<div class="evc-line evc-eb">' + evIcon('ticket') + esc(ebSold) + '</div>' : '') +
      '</div>' +
      (ev.status === 'draft'
        ? '<div class="evc-pub"><p>Only you can see this. Publish it to get a link and go into Discover.</p><button type="button" class="btn primary" data-act="published">Publish</button></div>'
        : '<div class="evc-stats"><span><b>' +
          (ev.views || 0) +
          '</b> views</span><span><b>' +
          (ev.going || 0) +
          '</b> going</span><span><b>' +
          (ev.interested || 0) +
          '</b> interested</span><span><b>' +
          (ev.calendar_adds || 0) +
          '</b> cal adds</span></div>') +
      '<nav class="evc-bar">' +
      bar.join('') +
      '</nav></article>'
    );
  }

  // More: everything else for one event, red ones last.
  function closeEventMenu() {
    var m = document.querySelector('.evc-menu');
    if (m) m.remove();
    document.removeEventListener('click', closeEventMenu);
    document.removeEventListener('keydown', closeOnEsc);
  }
  function closeOnEsc(e) {
    if (e.key === 'Escape') closeEventMenu();
  }
  function eventMenu(card, button) {
    var open = card.querySelector('.evc-menu');
    closeEventMenu();
    if (open) return;
    var ev = (state.events || []).filter(function (r) {
      return r.id === card.dataset.id;
    })[0];
    if (!ev) return;
    var id = esc(ev.id);
    var past = new Date(ev.ends_at).getTime() < Date.now();
    var link = SITE + '/e/' + ev.slug;
    var item = function (icon, label, attrs, red) {
      var tag = attrs.indexOf('href=') === 0 ? 'a' : 'button';
      return '<' + tag + (tag === 'button' ? ' type="button"' : '') + ' role="menuitem" class="' + (red ? 'red' : '') + '" ' + attrs + '>' + evIcon(icon) + esc(label) + '</' + tag + '>';
    };
    var top = [];
    var bottom = [];
    // Tickets for all events are in the main menu; this event's are here.
    if (state.organiser && state.organiser.can_sell_tickets && ev.status !== 'cancelled') top.push(item('ticket', 'Tickets', 'href="#/tickets/' + id + '"'));
    if (!card.querySelector('[href="#/analytics/' + ev.id + '"]')) top.push(item('chart', 'Analytics', 'href="#/analytics/' + id + '"'));
    if (!card.querySelector('[href^="#/designs/new"]') && ev.status !== 'cancelled' && !past) top.push(item('poster', 'Poster or banner', 'href="#/designs/new?event=' + id + '"'));
    if (ev.status !== 'draft') {
      top.push(item('open', 'Open the page', 'href="' + esc(link) + '" target="_blank" rel="noopener"'));
      top.push(item('copy', 'Copy link', 'data-act="copy" data-link="' + esc(link) + '"'));
    }
    if (ev.status === 'published' && past) top.push(item('share', 'Share', 'data-act="share"'));
    if (past && ev.status !== 'draft') top.push(item('again', 'Run it again', 'href="#/events/new?from=' + id + '"'));
    if (ev.status === 'published') {
      bottom.push(item('pause', 'Unpublish', 'data-act="draft"'));
      if (!past) bottom.push(item('x', 'Cancel event', 'data-act="cancelled"', true));
    }
    if (ev.status === 'cancelled') bottom.push(item('back', 'Back to draft', 'data-act="draft"'));
    bottom.push(item('bin', 'Delete', 'data-act="delete"', true));
    var menu = document.createElement('div');
    menu.className = 'evc-menu';
    menu.setAttribute('role', 'menu');
    menu.innerHTML = top.join('') + (top.length ? '<hr />' : '') + bottom.join('');
    card.appendChild(menu);
    menu.onclick = function (e) {
      e.stopPropagation();
    };
    // Its buttons work like the card's own.
    $$('[data-act]', menu).forEach(function (b) {
      b.onclick = function () {
        closeEventMenu();
        var act = b.dataset.act;
        if (act === 'copy') return copyText(b.dataset.link);
        if (act === 'share') return showLive(ev.id, false);
        if (act === 'delete') return deleteEvent(ev, button);
        setStatus(ev, act, button);
      };
    });
    $$('a', menu).forEach(function (a) {
      a.addEventListener('click', closeEventMenu);
    });
    setTimeout(function () {
      document.addEventListener('click', closeEventMenu);
      document.addEventListener('keydown', closeOnEsc);
    }, 0);
    var first = menu.querySelector('a, button');
    if (first) first.focus({ preventScroll: true });
  }

  // "Your event is live" (live-share.js): the link, a QR code, where people
  // find it in the app. Right after publishing, and from Share.
  // After publishing: what to do next. Tickets on Dayli: who's booked and the
  // door. Otherwise: who's said they're going.
  function nextSteps(ev) {
    var id = encodeURIComponent(ev.id);
    var tickets = ev.ticketing === 'dayli';
    var out = [
      tickets
        ? { href: '#/tickets/' + id, title: 'See who’s going', sub: 'as people book' }
        : { href: '#/analytics/' + id, title: 'See who’s going', sub: 'as people say they’re coming' },
      { href: '#/designs/new?event=' + id, title: 'Make a poster', sub: 'with the details filled in' },
    ];
    if (tickets) out.push({ href: '#/checkin/' + id, title: 'Check in on the night', sub: 'scan tickets at the door' });
    return out;
  }
  // Advertise: an event's free advert videos, and paying Dayli to run one (ads.js).
  function screenAdvertise(id, query) {
    loading();
    sb.from('public_events')
      .select('id, title, status, starts_at, ends_at, timezone')
      .eq('id', id)
      .maybeSingle()
      .then(
        function (r) {
          var ev = r.data;
          if (!ev) return render(notice('error', 'We couldn’t find that event.') + '<a class="btn" href="#/events">Your events</a>');
          render(
            '<div class="page-head"><div><div class="label">' +
              esc([ev.title, fmtWhen(ev.starts_at, ev.ends_at, ev.timezone)].filter(Boolean).join(' · ')) +
              '</div><h1>Advertise</h1></div></div><div id="adv-mount"></div>',
          );
          if (window.DayliAds) {
            window.DayliAds.mount($('#adv-mount'), { sb: sb, esc: esc, rpc: rpc, toast: toast, friendly: friendly, setBusy: setBusy }, ev, query || {});
          }
        },
        function (err) {
          render(notice('error', esc(friendly(err))));
        },
      );
  }

  function showLive(id, fresh) {
    var find = function () {
      return (state.events || []).filter(function (r) {
        return r.id === id;
      })[0];
    };
    var open = function (ev) {
      if (!ev || ev.status !== 'published' || !ev.slug || !window.DayliLive) return;
      window.DayliLive.show(ev, {
        site: SITE,
        esc: esc,
        toast: toast,
        copyText: copyText,
        fresh: fresh,
        next: nextSteps(ev),
        when: function (e) {
          return fmtWhen(e.starts_at, e.ends_at, e.timezone);
        },
      });
    };
    var ev = find();
    if (ev && ev.status === 'published') return open(ev);
    loadEvents().then(function () {
      open(find());
    }, function () {});
  }

  function copyText(value, said) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(value).then(
        function () {
          toast(said || 'Link copied');
        },
        function () {
          prompt('Copy this link', value);
        },
      );
    } else {
      prompt('Copy this link', value);
    }
  }

  function setStatus(ev, status, button) {
    if (status === 'cancelled') {
      var ok = confirm(
        'Cancel “' +
          ev.title +
          '”?\n\nEveryone who said they’re going or interested will be told, and the event comes off their calendars.' +
          (state.organiser && state.organiser.can_sell_tickets
            ? ' Anyone who bought a ticket through Dayli gets a full refund.'
            : '') +
          ' You can’t undo this for them.',
      );
      if (!ok) return;
    }
    if (status === 'published' && !isVerified()) {
      toast('Confirm your email first.');
      return go('#/verify');
    }
    setBusy(button, true);
    rpc('public_event_set_status', { p_id: ev.id, p_status: status })
      .then(function () {
        if (status === 'published' && ev.series_id) return rpc('public_event_series_apply', { p_id: ev.id });
        return status === 'cancelled' ? tickets.refundAll(ev.id) : null;
      })
      .then(function () {
        state.overview = null;
        toast(
          status === 'published'
            ? 'Published. People can find it now.'
            : status === 'cancelled'
              ? 'Cancelled. Everyone going has been told.'
              : 'Taken off the public list.',
        );
        if (status === 'published') state.justPublished = ev.id;
        screenEvents();
      })
      .catch(function (err) {
        setBusy(button, false);
        var message = friendly(err);
        if (/email_unverified/.test(err.message || '')) {
          toast(message);
          return go('#/verify');
        }
        alert(message);
      });
  }

  function deleteEvent(ev, button) {
    var ok = confirm(
      'Delete “' +
        ev.title +
        '”?' +
        (ev.status === 'published'
          ? '\n\nIt’s published, so everyone going will be told it’s cancelled and it comes off their calendars.'
          : '') +
        '\n\nThis can’t be undone.',
    );
    if (!ok) return;
    setBusy(button, true);
    rpc('public_event_delete', { p_id: ev.id })
      .then(function () {
        state.overview = null;
        toast('Deleted.');
        screenEvents();
      })
      .catch(function (err) {
        setBusy(button, false);
        alert(friendly(err));
      });
  }

  // --- event form --------------------------------------------------------------

  function options(list, selected) {
    return list
      .map(function (item) {
        var value = Array.isArray(item) ? item[0] : item;
        var label = Array.isArray(item) ? item[1] : item;
        return (
          '<option value="' +
          esc(value) +
          '"' +
          (value === selected ? ' selected' : '') +
          '>' +
          esc(label) +
          '</option>'
        );
      })
      .join('');
  }

  function screenForm(id, from) {
    if (!id && !from) return renderForm(null);
    loading();
    sb.from('public_events')
      .select('*')
      .eq('id', id || from)
      .maybeSingle()
      .then(function (res) {
        if (res.error) throw res.error;
        if (res.data && from) {
          // Run it again: the same event with no date, as a new draft.
          var copy = Object.assign({}, res.data);
          delete copy.id;
          delete copy.series_id;
          copy.status = 'draft';
          copy.starts_at = null;
          copy.ends_at = null;
          return renderForm(copy, true);
        }
        if (!res.data) {
          render(
            '<h1>Edit event</h1>' +
              notice('error', 'We couldn’t find that event.') +
              '<a class="btn" href="#/events">Back to your events</a>',
          );
          return;
        }
        if (!res.data.series_id) return renderForm(res.data);
        return sb
          .from('public_event_series')
          .select('id, days, active')
          .eq('id', res.data.series_id)
          .maybeSingle()
          .then(function (sr) {
            var ev = Object.assign({}, res.data);
            if (sr.data && sr.data.active) ev._series = sr.data;
            renderForm(ev);
          });
      })
      .catch(function (err) {
        render(
          '<h1>Edit event</h1>' +
            notice('error', esc(friendly(err))) +
            '<a class="btn" href="#/events">Back to your events</a>',
        );
      });
  }

  // A small street map from OpenStreetMap tiles, with the pin in the middle.
  // Clicking the map moves the pin there. No library: tiles are placed by hand.
  function drawMap(el, lat, lon, zoom, onPick) {
    var w = el.clientWidth || 300;
    var h = el.clientHeight || 200;
    var n = Math.pow(2, zoom) * 256;
    var rad = (lat * Math.PI) / 180;
    var cx = ((lon + 180) / 360) * n;
    var cy = ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * n;
    var left = cx - w / 2;
    var top = cy - h / 2;
    var max = Math.pow(2, zoom);
    var html = '';
    for (var tx = Math.floor(left / 256); tx <= Math.floor((left + w) / 256); tx++) {
      for (var ty = Math.floor(top / 256); ty <= Math.floor((top + h) / 256); ty++) {
        if (ty < 0 || ty >= max) continue;
        var wx = ((tx % max) + max) % max;
        html +=
          '<img alt="" draggable="false" onerror="this.style.visibility=\'hidden\'" src="https://tile.openstreetmap.org/' +
          zoom + '/' + wx + '/' + ty +
          '.png" style="left: ' + Math.round(tx * 256 - left) + 'px; top: ' + Math.round(ty * 256 - top) + 'px" />';
      }
    }
    el.innerHTML =
      html +
      '<span class="po-pin"></span><span class="po-zoom"><button type="button" data-z="1" aria-label="Zoom in">+</button><button type="button" data-z="-1" aria-label="Zoom out">−</button></span>' +
      '<span class="po-attr">© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a></span>';
    Array.prototype.forEach.call(el.querySelectorAll('[data-z]'), function (b) {
      b.onclick = function (e) {
        e.stopPropagation();
        drawMap(el, lat, lon, Math.max(3, Math.min(18, zoom + Number(b.dataset.z))), onPick);
      };
    });
    el.onclick = function (e) {
      if (e.target.closest && e.target.closest('.po-zoom, .po-attr')) return;
      var r = el.getBoundingClientRect();
      var px = left + (e.clientX - r.left);
      var py = top + (e.clientY - r.top);
      var nlon = (px / n) * 360 - 180;
      var nlat = (Math.atan(Math.sinh(Math.PI * (1 - (2 * py) / n))) * 180) / Math.PI;
      onPick(nlat, nlon, zoom);
    };
  }

  // Repeats: every week on some days, at the event's times or each day's own.
  function repeatFields(series, starts, ends) {
    var days = (series && series.days) || [];
    var on = function (d) {
      return days.some(function (x) {
        return Number(x.dow) === d;
      });
    };
    var own = days.some(function (x) {
      return x.start !== days[0].start || (x.end || '') !== (days[0].end || '');
    });
    return (
      '<div class="ef-rep"><div class="ef-f"><span>Repeats</span><select name="repeat" aria-label="Repeats">' +
      '<option value="">Doesn’t repeat</option><option value="weekly"' +
      (days.length ? ' selected' : '') +
      '>Every week</option></select></div>' +
      '<div id="rep-box"' +
      (days.length ? '' : ' hidden') +
      '><div class="rep-days" role="group" aria-label="Which days">' +
      WEEK.map(function (d) {
        return (
          '<label class="rep-day"><input type="checkbox" name="rep_dow" value="' +
          d +
          '"' +
          (on(d) ? ' checked' : '') +
          ' /><span>' +
          DAY_SHORT[d] +
          '</span></label>'
        );
      }).join('') +
      '</div><label class="rep-own"><input type="checkbox" id="rep-own"' +
      (own ? ' checked' : '') +
      ' /> Different times on some days</label><div id="rep-times" class="rep-times"' +
      (own ? '' : ' hidden') +
      '>' +
      days
        .map(function (x) {
          return repeatRow(Number(x.dow), x.start, x.end || '');
        })
        .join('') +
      '</div><p class="muted small ef-hint">Dayli lists the next six weeks of dates and adds more each week. Each date has its own page, so people can say which day they’re coming.' +
      (series ? ' Changes you save here go to every later date.' : '') +
      '</p></div></div>'
    );
  }
  function repeatRow(d, start, end) {
    return (
      '<div class="rep-row" data-dow="' +
      d +
      '"><b>' +
      DAY_LONG[d] +
      '</b><input type="time" name="rep_start_' +
      d +
      '" value="' +
      esc(start) +
      '" aria-label="' +
      DAY_LONG[d] +
      ' start" /><span>to</span><input type="time" name="rep_end_' +
      d +
      '" value="' +
      esc(end) +
      '" aria-label="' +
      DAY_LONG[d] +
      ' end" /></div>'
    );
  }
  // The weekday (0 Sunday) of a YYYY-MM-DD date.
  function weekdayOf(date) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date || '');
    return m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).getUTCDay() : null;
  }
  function wireRepeat() {
    var sel = $('[name=repeat]');
    if (!sel) return;
    var box = $('#rep-box');
    var own = $('#rep-own');
    var rows = $('#rep-times');
    function checkedDays() {
      return WEEK.filter(function (d) {
        var c = $('[name=rep_dow][value="' + d + '"]');
        return c && c.checked;
      });
    }
    // The per-day rows follow the ticked days, keeping what was typed.
    function drawRows() {
      var keep = {};
      $$('.rep-row', rows).forEach(function (r) {
        keep[r.dataset.dow] = [$('[name=rep_start_' + r.dataset.dow + ']', r).value, $('[name=rep_end_' + r.dataset.dow + ']', r).value];
      });
      rows.innerHTML = checkedDays()
        .map(function (d) {
          var k = keep[d] || [$('[name=starts_time]').value, $('[name=ends_time]').value];
          return repeatRow(d, k[0], k[1]);
        })
        .join('');
    }
    sel.onchange = function () {
      box.hidden = sel.value !== 'weekly';
      // First time on: the start date's own weekday.
      if (sel.value === 'weekly' && !checkedDays().length) {
        var wd = weekdayOf($('[name=starts_date]').value);
        var c = wd === null ? null : $('[name=rep_dow][value="' + wd + '"]');
        if (c) c.checked = true;
        drawRows();
      }
    };
    $$('[name=rep_dow]').forEach(function (c) {
      c.onchange = drawRows;
    });
    own.onchange = function () {
      rows.hidden = !own.checked;
      if (own.checked) drawRows();
    };
  }
  // What the form says about repeating: null (it doesn't), or the days, or
  // { error }.
  function readRepeat(mode) {
    var sel = $('[name=repeat]');
    if (!sel || sel.value !== 'weekly') return null;
    if (mode === 'dayli') {
      return { error: 'Events with Dayli tickets can’t repeat yet. Add each date as its own event, or choose another way in.' };
    }
    var dows = WEEK.filter(function (d) {
      var c = $('[name=rep_dow][value="' + d + '"]');
      return c && c.checked;
    });
    if (!dows.length) return { error: 'Choose the days it’s on.' };
    var wd = weekdayOf($('[name=starts_date]').value);
    if (wd !== null && dows.indexOf(wd) < 0) {
      return { error: 'The start date is a ' + DAY_LONG[wd] + ', which isn’t one of the days you chose. Change the date or the days.' };
    }
    var own = $('#rep-own').checked;
    var days = [];
    for (var i = 0; i < dows.length; i++) {
      var d = dows[i];
      var start = own ? ($('[name=rep_start_' + d + ']') || {}).value : $('[name=starts_time]').value;
      var end = own ? ($('[name=rep_end_' + d + ']') || {}).value : $('[name=ends_time]').value;
      if (!start) return { error: 'Add a start time for ' + DAY_LONG[d] + '.' };
      days.push({ dow: d, start: start, end: end || null });
    }
    return { days: days };
  }

  // Dayli picks the type from the title (it can be changed under More details).
  var GUESS = [
    ['quiz', /\bquiz/],
    ['comedy', /comed|stand[ -]?up|open mic/],
    ['music', /\b(gig|band|jazz|blues|music|concert|dj|choir|acoustic|folk|karaoke|orchestra|live music)\b/],
    ['market', /market|craft fair|car boot|makers/],
    ['family', /\b(kids|family|children|toddlers?|half[ -]?term|santa)\b/],
    ['sport_fitness', /\b(run|running|5k|10k|yoga|pilates|football|walk|cycle|cycling|swim|parkrun|fitness|tennis|golf|bootcamp)\b/],
    ['food_drink', /\b(food|supper|dinner|brunch|tasting|wine|beer|gin|curry|bbq|feast|afternoon tea)\b/],
    ['arts_theatre', /theatre|\bplay\b|\bart\b|exhibition|gallery|\bfilm\b|cinema|panto|poetry|ballet/],
    ['classes', /\b(class|workshop|course|lesson|masterclass)\b/],
    ['nightlife', /club night|\bparty\b|disco|rave|new year/],
    ['community', /social|meet[ -]?up|\bclub\b|christmas|bingo|coffee morning|charity|fundraiser|community|volunteer/],
  ];
  function guessCategory(title) {
    var t = String(title || '').toLowerCase();
    for (var i = 0; i < GUESS.length; i++) if (GUESS[i][1].test(t)) return GUESS[i][0];
    return null;
  }
  function catName(key) {
    var c = CATEGORIES.filter(function (x) {
      return x[0] === key;
    })[0];
    return c ? c[1] : 'Other';
  }
  // "The Boathouse, Quayside" -> venue and address. A line that starts with a
  // number or is a postcode is just an address.
  function splitWhere(text) {
    var t = String(text || '').trim();
    if (!t) return { venue: '', address: '' };
    var parts = t.split(',');
    var first = parts[0].trim();
    if (/^\d/.test(first) || UK_POSTCODE.test(first) || parts.length === 1 && /\d/.test(first)) return { venue: '', address: t };
    return { venue: first, address: parts.slice(1).join(',').trim() };
  }

  function renderForm(ev, copying) {
    var editing = !!ev && !copying;
    ev = ev || {};
    var tz = safeTz(ev.timezone || 'Europe/London');
    var starts = isoToZoned(ev.starts_at, tz);
    var ends = isoToZoned(ev.ends_at, tz);
    if (!ev.starts_at) {
      starts = { date: '', time: '' };
      ends = { date: '', time: '' };
    }
    var pounds = ev.price_from_pence != null ? (ev.price_from_pence / 100).toFixed(2) : '';
    // A new event starts with no way in chosen: the organiser picks one.
    var mode = ev.ticketing || (ev.ticket_url || ev.is_free === false ? 'external' : ev.id ? 'none' : null);
    // Selling elsewhere: only events that already do, or organisers an admin approved.
    var canLink = (editing && mode === 'external') || !!(state.organiser && state.organiser.ticket_links_ok);
    if (mode === 'external' && !canLink) mode = 'dayli';
    var hadTickets = ev.ticketing === 'dayli' && !copying;
    var cover = ev.cover_image_path ? coverUrl(ev.cover_image_path) : '';
    var category = ev.category || 'other';
    var catByHand = !!(ev.category && ev.category !== 'other');
    var published = editing && ev.status === 'published';
    var where0 = [ev.venue_name, ev.address].filter(Boolean).join(', ');
    var detailsOpen = !!(ev.description || ev.min_age != null || ev.accessibility || (ev.tags || []).length);
    // The event page's extras: a line under the title, highlights, questions.
    var xHigh = (Array.isArray(ev.highlights) ? ev.highlights : []).map(function (h) {
      return { title: (h && h.title) || '', detail: (h && h.detail) || '' };
    });
    var xFaqs = (Array.isArray(ev.faqs) ? ev.faqs : []).map(function (f) {
      return { q: (f && f.q) || '', a: (f && f.a) || '' };
    });
    var extrasOpen = !!(ev.tagline || xHigh.length || xFaqs.length);
    var CAM =
      '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>';
    var sec = function (title, body, id, hint) {
      return (
        '<section class="ef-sec"' +
        (id ? ' id="' + id + '"' : '') +
        '><div class="ef-sh"><h2>' +
        title +
        '</h2>' +
        (hint ? '<p>' + hint + '</p>' : '') +
        '</div><div class="ef-sb">' +
        body +
        '</div></section>'
      );
    };
    var field = function (label, input) {
      return '<label class="ef-f"><span>' + label + '</span>' + input + '</label>';
    };
    var ENTRY3 = [
      ['none', 'Just turn up', 'No tickets needed'],
      ['dayli', 'Tickets on Dayli', 'Free, paid or both'],
      ['external', 'Ticket link', 'Sold on another site'],
    ];
    render(
      '<div class="ef">' +
        '<div class="ef-top"><div class="ef-kick">' +
        (editing ? 'Edit event' : copying ? 'Run it again' : 'New event') +
        '</div><a class="btn small" href="#/events">Back to events</a></div>' +
        '<h1 class="ef-h1" id="ef-h1"></h1>' +
        '<p class="ef-lead">' +
        (published ? 'This event is live. Changes show in the app as soon as you save.' : 'Four things and it’s ready. Everything else is optional.') +
        '</p>' +
        (published ? notice('info', 'If you change the time or place, everyone going will be told.') : '') +
        (copying ? notice('info', 'Everything but the date is copied from the last one. Set when it is and save.') : '') +
        '<form id="event-form" class="ef-cols" novalidate><div class="ef-main">' +
        // 1. What
        sec(
          '1. What',
          field('Title', '<input type="text" name="title" maxlength="120" required placeholder="e.g. Christmas social, Quiz night, Club run" value="' + esc(ev.title) + '" />') +
            '<div class="sx-auto" id="cat-line"></div>' +
            '<div class="ef-photo" id="pv-cover"' +
            (cover ? ' style="background-image: url(&quot;' + esc(cover) + '&quot;)"' : '') +
            '></div><div class="ef-photo-btns ef-photo-row"><button type="button" class="ef-pbtn" id="cover-remove"' +
            (cover ? '' : ' hidden') +
            '>Remove</button><label class="ef-pbtn">' +
            CAM +
            ' <span id="cover-label">' +
            (cover ? 'Change picture' : 'Add a picture') +
            '</span><input type="file" name="cover" accept="image/*" hidden /></label>' +
            '<button type="submit" class="ef-pbtn" data-go="design" title="Saves first, then Dayli Designer makes a poster with these details">Let Dayli make one</button></div>' +
            '<input type="hidden" name="cover_image_path" value="' + esc(ev.cover_image_path) + '" />',
        ) +
        // 2. When
        sec(
          '2. When',
          '<div class="ef-two">' +
            field('Date', '<input type="date" name="starts_date" required value="' + starts.date + '" />') +
            field('Starts', '<input type="time" name="starts_time" required value="' + starts.time + '" />') +
            '</div>' +
            '<div id="end-box"' + (editing ? '' : ' hidden') + '><div class="ef-two">' +
            field('End date', '<input type="date" name="ends_date" value="' + ends.date + '" />') +
            field('Ends', '<input type="time" name="ends_time" value="' + ends.time + '" />') +
            '</div><div class="ef-tz"><span id="tz-label"></span> · <a href="#" id="tz-change">change</a></div>' +
            '<div id="tz-pick" hidden><select name="timezone" aria-label="Time zone">' + options(TIMEZONES, tz) + '</select></div></div>' +
            '<div class="sx-links"><a href="#" class="sx-link" id="end-add"' + (editing ? ' hidden' : '') + '>+ End time</a>' +
            '<a href="#" class="sx-link" id="rep-add"' + (editing && ev._series ? ' hidden' : '') + '>+ Repeats weekly</a></div>' +
            '<div id="rep-wrap"' + (editing && ev._series ? '' : ' hidden') + '>' + repeatFields(editing ? ev._series : null, starts, ends) + '</div>',
        ) +
        // 3. Where
        sec(
          '3. Where',
          field('Venue or address', '<input type="text" name="where" maxlength="300" autocomplete="off" placeholder="e.g. The Boathouse, Quayside, NE1 3RR" value="' + esc(where0) + '" />') +
            '<div class="sx-auto" id="geo-status"></div>' +
            '<div id="map-wrap" hidden><div class="po-map ef-map" id="po-map"></div><div class="muted small ef-hint" id="map-hint"></div></div>' +
            '<input type="hidden" name="venue_name" value="' + esc(ev.venue_name) + '" /><input type="hidden" name="address" value="' + esc(ev.address) + '" />' +
            '<input type="hidden" name="lat" value="' + esc(ev.lat) + '" /><input type="hidden" name="lon" value="' + esc(ev.lon) + '" />',
          'where-sec',
        ) +
        // 4. Entry
        sec(
          '4. Entry',
          '<div class="sx-3">' +
            ENTRY3.filter(function (m) {
              return m[0] !== 'external' || canLink;
            })
              .map(function (m) {
                return '<button type="button" class="po-opt' + (m[0] === mode ? ' on' : '') + '" data-mode="' + m[0] + '"><span><b>' + m[1] + '</b><span>' + m[2] + '</span></span><i></i></button>';
              })
              .join('') +
            '</div>' +
            '<p class="muted small" id="entry-pick"' + (mode ? ' hidden' : '') + ' style="margin-top: 10px">Pick one. You can change it later.</p>' +
            '<div id="none-fields" class="sx-under"' + (mode === 'none' ? '' : ' hidden') + '>' +
            field('Places <i>optional</i>', '<input type="number" name="capacity" min="1" step="1" placeholder="No limit" value="' + esc(ev.capacity) + '" style="max-width: 160px" />') +
            '<p class="muted small">No tickets. People tap “I’m going” in the app and it goes in their calendar. You see how many are coming.</p></div>' +
            '<div id="dayli-fields" class="sx-under"' + (mode === 'dayli' ? '' : ' hidden') + '>' +
            (hadTickets
              ? '<p class="small">Your tickets are set up. Prices, places and who’s going are on the <a href="#/tickets/' + esc(ev.id) + '">Tickets screen</a>.</p>'
              : '<div class="sx-tk h"><span>Ticket name</span><span>Price</span><span>Places</span><span></span></div><div id="tk-rows"></div>' +
                '<a href="#" class="sx-link" id="tk-add">+ Add a ticket</a>' +
                '<p class="muted small" style="margin-top: 10px">Anyone can book on the web with a name and email, or in the app. Free tickets need nothing else. Paid tickets need Stripe connected once, so you get paid.</p>') +
            '</div>' +
            '<div id="ext-fields" class="sx-under"' + (mode === 'external' ? '' : ' hidden') + '>' +
            field('Ticket link', '<input type="url" name="ticket_url" maxlength="500" placeholder="https://" value="' + esc(ev.ticket_url) + '" />') +
            field('Price from <i>optional</i>', '<input type="number" name="price" step="0.01" min="0" placeholder="12.00" value="' + esc(pounds) + '" style="max-width: 160px" />') +
            '<input type="hidden" name="currency" value="' + esc(ev.currency || 'GBP') + '" />' +
            '<p class="muted small">The Get tickets button sends people to your link. Sales happen there, not in Dayli.</p></div>',
          'entry',
        ) +
        // More details
        sec(
          'More details',
          '<button type="button" class="sx-more" id="more-open"' + (detailsOpen ? ' hidden' : '') + '><b>Description, age, accessibility, tags</b><span>Add ›</span></button>' +
            '<div id="more-box"' + (detailsOpen ? '' : ' hidden') + '>' +
            '<div class="sx-morehd"><span class="muted small">All optional. Fill in what helps people decide.</span><a href="#" class="sx-link" id="more-hide" style="margin: 0">Hide</a></div>' +
            field('Description', '<textarea name="description" class="ef-desc" maxlength="4000" placeholder="What happens, who it’s for, what to bring.">' + esc(ev.description) + '</textarea>') +
            '<div class="ef-f" id="cats-f"><span>Type</span><div class="ef-chips" id="cats">' +
            CATEGORIES.map(function (c) {
              return '<button type="button" class="ef-chip' + (c[0] === category ? ' on' : '') + '" data-cat="' + c[0] + '">' + esc(c[1]) + '</button>';
            }).join('') +
            '</div><input type="hidden" name="category" value="' + esc(category) + '" /></div>' +
            '<div class="ef-two">' +
            field('Minimum age', '<input type="number" name="min_age" min="0" max="99" step="1" placeholder="Any" value="' + esc(ev.min_age) + '" />') +
            field('Accessibility', '<input type="text" name="accessibility" maxlength="500" placeholder="Step-free, hearing loop…" value="' + esc(ev.accessibility) + '" />') +
            '</div>' +
            field('Tags <i>help people find it, comma separated</i>', '<input type="text" name="tags" placeholder="jazz, live, outdoors" value="' + esc((ev.tags || []).join(', ')) + '" />') +
            '</div>',
          'more',
          'Optional',
        ) +
        // Your event page: the parts that help it sell (event page, e/index.html).
        sec(
          'Your event page',
          '<button type="button" class="sx-more" id="x-open"' + (extrasOpen ? ' hidden' : '') + '><b>Tagline, highlights, questions</b><span>Add ›</span></button>' +
            '<div id="x-box"' + (extrasOpen ? '' : ' hidden') + '>' +
            '<div class="sx-morehd"><span class="muted small">Shown on your event page when filled in.</span><a href="#" class="sx-link" id="x-hide" style="margin: 0">Hide</a></div>' +
            '<div class="x-suggest"><button type="button" class="btn small" id="x-suggest">Suggest from your description</button><span class="muted small" id="x-status"></span></div>' +
            field('Tagline <i>one line under the title</i>', '<input type="text" name="tagline" maxlength="80" placeholder="e.g. Back after a sell-out first year" value="' + esc(ev.tagline) + '" />') +
            '<div class="ef-f"><span>Highlights <i>the best things about it, up to 8</i></span><div id="x-high"></div><a href="#" class="sx-link" id="x-high-add">+ Add a highlight</a></div>' +
            '<div class="ef-f"><span>Questions <i>what people ask before they buy, up to 8</i></span><div id="x-faqs"></div><a href="#" class="sx-link" id="x-faq-add">+ Add a question</a></div>' +
            '</div>',
          'extras',
          'Optional',
        ) +
        '</div><aside class="ef-side">' +
        '<div class="ef-lbl">In the Dayli app</div>' +
        '<div class="ef-card"><div class="ef-card-pic" id="pv-pic"></div><div class="ef-card-body"><div class="ef-card-when" id="pv-when"></div><div class="ef-card-title" id="pv-title"></div><div class="ef-card-meta" id="pv-meta"></div></div></div>' +
        '<div class="sx-nearly" id="nearly" hidden></div>' +
        '<p class="muted small sx-nopic" id="nopic" hidden>No picture yet. It’s fine to publish without one, but a picture helps people notice it.</p>' +
        '<div class="notice error" id="err" hidden></div>' +
        '<div class="ef-actions sx-acts">' +
        (published
          ? '<button class="btn primary" type="submit" data-go="save">Save changes</button>'
          : '<button class="btn primary" type="submit" data-go="publish" id="publish-btn">Publish</button>') +
        '</div>' +
        (published ? '' : '<p class="ef-foot sx-draft"><button type="submit" class="linkish" data-go="save">Save as draft</button></p>') +
        '</aside></form></div>',
    );
    var form = $('#event-form');
    var err = $('#err');
    var coverFile = null;
    var endsTouched = !!ev.ends_at;
    var zoom = 16;
    var rows = hadTickets ? null : [{ name: '', price: '', places: '' }];
    var placedFor = ev.lat != null ? where0 : null;

    function drawRows() {
      var box = $('#tk-rows');
      if (!box || !rows) return;
      box.innerHTML = rows
        .map(function (r, i) {
          return (
            '<div class="sx-tk"><input type="text" maxlength="60" data-row="' + i + '" data-k="name" placeholder="' + (i ? 'e.g. Guest' : 'e.g. Entry') + '" value="' + esc(r.name) + '" />' +
            '<input type="text" inputmode="decimal" data-row="' + i + '" data-k="price" placeholder="Free" value="' + esc(r.price) + '" />' +
            '<input type="number" min="1" data-row="' + i + '" data-k="places" placeholder="Any" value="' + esc(r.places) + '" />' +
            (rows.length > 1 ? '<button type="button" class="linkish sx-x" data-row-remove="' + i + '" aria-label="Remove">×</button>' : '<span></span>') +
            '</div>'
          );
        })
        .join('');
      $$('[data-row]', box).forEach(function (el) {
        el.oninput = function () {
          rows[Number(el.dataset.row)][el.dataset.k] = el.value;
          syncPreview();
        };
      });
      $$('[data-row-remove]', box).forEach(function (b) {
        b.onclick = function () {
          rows.splice(Number(b.dataset.rowRemove), 1);
          drawRows();
          syncPreview();
        };
      });
    }
    // Pounds typed -> pence; '' or 'free' is 0; NaN when it doesn't read.
    function penceOfText(v) {
      v = String(v || '').trim().replace(/^£/, '');
      if (!v || /^free$/i.test(v)) return 0;
      var n = Number(v);
      return isNaN(n) || n < 0 ? NaN : Math.round(n * 100);
    }
    function rowsText() {
      if (!rows) return fmtPrice(ev);
      var prices = rows.map(function (r) {
        return penceOfText(r.price);
      }).filter(function (x) {
        return !isNaN(x);
      });
      if (!prices.length) return 'Tickets';
      var lo = Math.min.apply(null, prices);
      var hi = Math.max.apply(null, prices);
      var gbp = function (p) {
        return '£' + (p / 100).toFixed(2).replace('.00', '');
      };
      if (!hi) return 'Free';
      if (!lo) return 'Free, or ' + gbp(hi);
      return lo === hi ? gbp(lo) : 'From ' + gbp(lo);
    }
    function priceText() {
      if (!mode) return 'Entry';
      if (mode === 'none') return 'Free';
      if (mode === 'dayli') return rowsText();
      var amount = parseFloat($('[name=price]').value);
      return isNaN(amount) ? 'Tickets' : fmtPrice({ is_free: false, price_from_pence: Math.round(amount * 100), currency: $('[name=currency]').value || 'GBP' });
    }
    function catLine() {
      var line = $('#cat-line');
      var title = $('[name=title]').value.trim();
      if (!title && !catByHand) {
        line.textContent = 'Dayli picks the type from the title. You can change it.';
        return;
      }
      line.innerHTML = 'Type: <b>' + esc(catName($('[name=category]').value)) + '</b>' + (catByHand ? '' : ', picked by Dayli') + ' · <a href="#" id="cat-change">change</a>';
      $('#cat-change').onclick = function (e) {
        e.preventDefault();
        openMore();
        $('#cats-f').scrollIntoView({ block: 'center', behavior: 'smooth' });
      };
    }
    function setCategory(key, byHand) {
      $('[name=category]').value = key;
      $$('[data-cat]').forEach(function (x) {
        x.classList.toggle('on', x.dataset.cat === key);
      });
      if (byHand) catByHand = true;
    }
    function missing() {
      var out = [];
      var tzNow = $('[name=timezone]').value;
      var iso = zonedToIso($('[name=starts_date]').value, $('[name=starts_time]').value, tzNow);
      if (!$('[name=title]').value.trim()) out.push('A title');
      if (!iso) out.push('The date and start time');
      else if (new Date(iso).getTime() <= Date.now()) out.push('A date in the future');
      if ($('[name=lat]').value === '' || $('[name=lon]').value === '') out.push('Where it is');
      if (!mode) out.push('How people get in (Entry)');
      if (mode === 'external' && !$('[name=ticket_url]').value.trim()) out.push('The ticket link');
      if (!isVerified()) out.push('Confirm your email (we sent you a link)');
      return out;
    }
    function syncPreview() {
      var title = $('[name=title]').value.trim();
      var venue = $('[name=venue_name]').value.trim();
      var tzNow = $('[name=timezone]').value;
      var iso = zonedToIso($('[name=starts_date]').value, $('[name=starts_time]').value, tzNow);
      var when = iso ? new Date(iso) : null;
      $('#ef-h1').textContent = title || (editing ? 'Edit event' : 'New event');
      $('#pv-title').textContent = title || 'Your event title';
      var whenText = '';
      if (when && !isNaN(when.getTime())) {
        var z = safeTz(tzNow);
        var day = when.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: z });
        var time = when
          .toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: z })
          .replace(':00', '')
          .replace(/\s/g, '');
        whenText = (day.replace(',', '') + ' · ' + time).toUpperCase();
      }
      $('#pv-when').textContent = whenText || 'DATE · TIME';
      var placed = $('[name=lat]').value !== '';
      $('#pv-meta').textContent = [venue || (placed ? $('[name=address]').value.split(',')[0] : 'Venue'), priceText()].join(' · ');
      $('#tz-label').textContent = (tzNow.split('/').pop() || tzNow).replace(/_/g, ' ') + ' time';
      if (!catByHand) {
        var g = guessCategory(title);
        setCategory(g || (editing ? category : 'other'));
      }
      catLine();
      var miss = missing();
      var touched = !!(title || $('[name=starts_date]').value || $('[name=where]').value.trim() || mode);
      var nb = $('#nearly');
      if (miss.length && touched && !published) {
        nb.innerHTML =
          '<b>Nearly there.</b> ' + (miss.length === 1 ? 'One thing to add:' : miss.length + ' things to add:') +
          '<ul>' + miss.map(function (m) {
            return '<li>' + esc(m) + '</li>';
          }).join('') + '</ul>';
        nb.hidden = false;
      } else nb.hidden = true;
      var hasCover = !!(coverFile || $('[name=cover_image_path]').value);
      $('#nopic').hidden = hasCover || !title || published;
    }
    function showMap() {
      var lat = parseFloat($('[name=lat]').value);
      var lon = parseFloat($('[name=lon]').value);
      var box = $('#po-map');
      if (isNaN(lat) || isNaN(lon)) {
        $('#map-wrap').hidden = true;
        return;
      }
      drawMap(box, lat, lon, zoom, function (nlat, nlon, z) {
        zoom = z;
        $('[name=lat]').value = nlat.toFixed(6);
        $('[name=lon]').value = nlon.toFixed(6);
        showMap();
        syncPreview();
      });
      $('#map-hint').textContent = 'Not quite right? Click the map where the entrance is.';
    }
    function geoFound() {
      var st = $('#geo-status');
      st.innerHTML = 'Found on the map. <a href="#" id="map-toggle">' + ($('#map-wrap').hidden ? 'Show map' : 'Hide map') + '</a>';
      st.classList.remove('bad');
      $('#map-toggle').onclick = function (e) {
        e.preventDefault();
        var w = $('#map-wrap');
        w.hidden = !w.hidden;
        if (!w.hidden) showMap();
        geoFound();
      };
    }
    function findPlace() {
      var text = $('[name=where]').value.trim();
      var st = $('#geo-status');
      var parts = splitWhere(text);
      $('[name=venue_name]').value = parts.venue;
      $('[name=address]').value = parts.address;
      if (!text) {
        $('[name=lat]').value = '';
        $('[name=lon]').value = '';
        st.textContent = 'We find it on the map so people nearby see it.';
        placedFor = null;
        syncPreview();
        return;
      }
      if (text === placedFor && $('[name=lat]').value !== '') return geoFound();
      $('[name=lat]').value = '';
      $('[name=lon]').value = '';
      st.textContent = 'Finding it on the map…';
      syncPreview();
      geocode(parts.address || text, parts.venue).then(
        function (found) {
          if ($('[name=where]').value.trim() !== text) return;
          if (!found) {
            st.textContent = 'We couldn’t find that. Add the town or postcode.';
            st.classList.add('bad');
            return;
          }
          $('[name=lat]').value = found.lat.toFixed(6);
          $('[name=lon]').value = found.lon.toFixed(6);
          placedFor = text;
          zoom = 16;
          geoFound();
          if (!$('#map-wrap').hidden) showMap();
          syncPreview();
        },
        function () {
          st.textContent = 'The map service didn’t answer. Try again in a moment.';
          st.classList.add('bad');
        },
      );
    }
    function openMore() {
      $('#more-box').hidden = false;
      $('#more-open').hidden = true;
    }
    form.oninput = syncPreview;
    form.onchange = syncPreview;
    $('[name=where]').addEventListener('change', findPlace);
    $('[name=where]').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        findPlace();
      }
    });
    $$('[data-cat]').forEach(function (b) {
      b.onclick = function () {
        setCategory(b.dataset.cat, true);
        syncPreview();
      };
    });
    $$('[data-mode]').forEach(function (b) {
      b.onclick = function () {
        mode = b.dataset.mode;
        $$('[data-mode]').forEach(function (x) {
          x.classList.toggle('on', x === b);
        });
        $('#entry-pick').hidden = true;
        $('#none-fields').hidden = mode !== 'none';
        $('#dayli-fields').hidden = mode !== 'dayli';
        $('#ext-fields').hidden = mode !== 'external';
        syncPreview();
      };
    });
    var tkAdd = $('#tk-add');
    if (tkAdd)
      tkAdd.onclick = function (e) {
        e.preventDefault();
        rows.push({ name: '', price: '', places: '' });
        drawRows();
        var ins = $$('#tk-rows [data-k=name]');
        if (ins.length) ins[ins.length - 1].focus();
      };
    $('#more-open').onclick = openMore;
    $('#more-hide').onclick = function (e) {
      e.preventDefault();
      $('#more-box').hidden = true;
      $('#more-open').hidden = false;
    };
    function drawExtras() {
      $('#x-high').innerHTML = xHigh
        .map(function (h, i) {
          return (
            '<div class="x-row"><input type="text" maxlength="40" data-xh="' + i + '" data-k="title" placeholder="e.g. Live music" value="' + esc(h.title) + '" />' +
            '<input type="text" maxlength="80" data-xh="' + i + '" data-k="detail" placeholder="e.g. all day (optional)" value="' + esc(h.detail) + '" />' +
            '<button type="button" class="linkish sx-x" data-xh-remove="' + i + '" aria-label="Remove">×</button></div>'
          );
        })
        .join('');
      $('#x-faqs').innerHTML = xFaqs
        .map(function (f, i) {
          return (
            '<div class="x-faq"><div class="x-row1"><input type="text" maxlength="120" data-xf="' + i + '" data-k="q" placeholder="e.g. Can I bring the kids?" value="' + esc(f.q) + '" />' +
            '<button type="button" class="linkish sx-x" data-xf-remove="' + i + '" aria-label="Remove">×</button></div>' +
            '<textarea maxlength="400" rows="2" data-xf="' + i + '" data-k="a" placeholder="The answer">' + esc(f.a) + '</textarea></div>'
          );
        })
        .join('');
      $('#x-high-add').hidden = xHigh.length >= 8;
      $('#x-faq-add').hidden = xFaqs.length >= 8;
      $$('[data-xh]').forEach(function (el) {
        el.oninput = function () {
          xHigh[Number(el.dataset.xh)][el.dataset.k] = el.value;
        };
      });
      $$('[data-xf]').forEach(function (el) {
        el.oninput = function () {
          xFaqs[Number(el.dataset.xf)][el.dataset.k] = el.value;
        };
      });
      $$('[data-xh-remove]').forEach(function (b) {
        b.onclick = function () {
          xHigh.splice(Number(b.dataset.xhRemove), 1);
          drawExtras();
        };
      });
      $$('[data-xf-remove]').forEach(function (b) {
        b.onclick = function () {
          xFaqs.splice(Number(b.dataset.xfRemove), 1);
          drawExtras();
        };
      });
    }
    drawExtras();
    $('#x-open').onclick = function () {
      $('#x-box').hidden = false;
      $('#x-open').hidden = true;
    };
    $('#x-hide').onclick = function (e) {
      e.preventDefault();
      $('#x-box').hidden = true;
      $('#x-open').hidden = false;
    };
    $('#x-high-add').onclick = function (e) {
      e.preventDefault();
      if (xHigh.length >= 8) return;
      xHigh.push({ title: '', detail: '' });
      drawExtras();
      var ins = $$('#x-high [data-k=title]');
      if (ins.length) ins[ins.length - 1].focus();
    };
    $('#x-faq-add').onclick = function (e) {
      e.preventDefault();
      if (xFaqs.length >= 8) return;
      xFaqs.push({ q: '', a: '' });
      drawExtras();
      var ins = $$('#x-faqs [data-k=q]');
      if (ins.length) ins[ins.length - 1].focus();
    };
    // Dayli reads the description and suggests them; the organiser keeps,
    // changes or removes each one. Empty parts are filled; ones already
    // written stay, with new highlights and questions added after them.
    $('#x-suggest').onclick = function () {
      var v = function (name) {
        var el = $('[name=' + name + ']');
        return el ? el.value.trim() : '';
      };
      var st = $('#x-status');
      var desc = v('description');
      if (desc.length < 40) {
        st.textContent = 'Write a few lines in the description first (under More details).';
        openMore();
        return;
      }
      var b = this;
      setBusy(b, true, 'Reading…');
      st.textContent = '';
      var priceText = '';
      if (mode === 'external' && v('price')) priceText = 'From £' + v('price');
      sb.functions
        .invoke('organiser-assistant', {
          body: {
            action: 'extras',
            event: {
              title: v('title'),
              description: desc,
              venue_name: v('venue_name') || v('where'),
              when: [v('starts_date'), v('starts_time'), v('ends_time') ? 'to ' + v('ends_time') : ''].filter(Boolean).join(' '),
              price: priceText,
              accessibility: v('accessibility'),
              min_age: v('min_age') === '' ? null : Number(v('min_age')),
            },
          },
        })
        .then(function (res) {
          setBusy(b, false);
          var d = res.data || {};
          if (res.error || !d.ok) {
            var code = d.error || (res.error && res.error.context && res.error.context.status === 429 ? 'rate_limited' : '');
            st.textContent =
              d.reason === 'too_short'
                ? 'Write a few lines in the description first.'
                : code === 'rate_limited'
                  ? 'That’s all the suggestions for today. Try again tomorrow.'
                  : 'Dayli couldn’t suggest anything just now. Try again in a moment.';
            return;
          }
          var tl = $('[name=tagline]');
          if (!tl.value.trim() && d.tagline) tl.value = d.tagline;
          var haveH = xHigh.map(function (h) {
            return h.title.trim().toLowerCase();
          });
          (d.highlights || []).forEach(function (h) {
            if (xHigh.length < 8 && haveH.indexOf(String(h.title).toLowerCase()) < 0) xHigh.push({ title: h.title, detail: h.detail || '' });
          });
          var haveQ = xFaqs.map(function (f) {
            return f.q.trim().toLowerCase();
          });
          (d.faqs || []).forEach(function (f) {
            if (xFaqs.length < 8 && haveQ.indexOf(String(f.q).toLowerCase()) < 0) xFaqs.push({ q: f.q, a: f.a });
          });
          drawExtras();
          var n = (d.highlights || []).length + (d.faqs || []).length + (d.tagline ? 1 : 0);
          st.textContent = n ? 'Suggested from your description. Check each one, change or remove what isn’t right.' : 'Nothing to suggest from this description.';
        })
        .catch(function () {
          setBusy(b, false);
          st.textContent = 'Dayli couldn’t suggest anything just now. Try again in a moment.';
        });
    };
    $('#end-add').onclick = function (e) {
      e.preventDefault();
      syncEnd();
      $('#end-box').hidden = false;
      this.hidden = true;
    };
    $('#rep-add').onclick = function (e) {
      e.preventDefault();
      $('#rep-wrap').hidden = false;
      this.hidden = true;
      var sel = $('[name=repeat]');
      sel.value = 'weekly';
      sel.onchange();
    };
    $('#tz-change').onclick = function (e) {
      e.preventDefault();
      $('#tz-pick').hidden = false;
      this.parentNode.hidden = true;
      $('[name=timezone]').focus();
    };
    // End follows the start by three hours until someone changes it by hand.
    function syncEnd() {
      var tzNow = $('[name=timezone]').value;
      var iso = zonedToIso($('[name=starts_date]').value, $('[name=starts_time]').value, tzNow);
      if (!iso || endsTouched) return;
      var end = isoToZoned(new Date(new Date(iso).getTime() + 3 * 3600000).toISOString(), tzNow);
      $('[name=ends_date]').value = end.date;
      $('[name=ends_time]').value = end.time;
    }
    $('[name=starts_date]').addEventListener('change', syncEnd);
    $('[name=starts_time]').addEventListener('change', syncEnd);
    $('[name=ends_date]').addEventListener('change', function () {
      endsTouched = true;
    });
    $('[name=ends_time]').addEventListener('change', function () {
      endsTouched = true;
    });
    $('[name=cover]').onchange = function () {
      var file = this.files && this.files[0];
      if (!file) return;
      if (!/^image\//.test(file.type)) {
        showError(err, 'Choose a picture (JPEG, PNG or WebP).');
        this.value = '';
        return;
      }
      // It's shrunk before upload, so a big camera photo is fine.
      if (file.size > 25 * 1024 * 1024) {
        showError(err, 'That picture is over 25 MB. Choose a smaller one.');
        this.value = '';
        return;
      }
      coverFile = file;
      var url = URL.createObjectURL(file);
      $('#pv-cover').style.backgroundImage = 'url("' + url + '")';
      $('#pv-pic').style.backgroundImage = 'url("' + url + '")';
      $('#cover-label').textContent = 'Change picture';
      $('#cover-remove').hidden = false;
      syncPreview();
    };
    $('#cover-remove').onclick = function () {
      coverFile = null;
      $('[name=cover]').value = '';
      $('[name=cover_image_path]').value = '';
      $('#pv-cover').style.backgroundImage = '';
      $('#pv-pic').style.backgroundImage = '';
      $('#cover-label').textContent = 'Add a picture';
      this.hidden = true;
      syncPreview();
    };
    if (cover) $('#pv-pic').style.backgroundImage = 'url("' + cover + '")';
    if (placedFor) geoFound();
    else $('#geo-status').textContent = where0 ? 'Not on the map yet. Press Enter to find it.' : 'We find it on the map so people nearby see it.';
    drawRows();
    syncPreview();
    wireRepeat();

    form.onsubmit = function (e) {
      e.preventDefault();
      err.hidden = true;
      var publish = !!(e.submitter && e.submitter.dataset.go === 'publish');
      var design = !!(e.submitter && e.submitter.dataset.go === 'design');
      var v = function (name) {
        return $('[name=' + name + ']').value.trim();
      };
      var title = v('title');
      if (!title) return showError(err, 'Give the event a title.');
      var miss = missing().filter(function (m) {
        return !/^Confirm your email/.test(m);
      });
      if (publish && miss.length) {
        showError(err, 'Nearly there: add ' + miss[0].charAt(0).toLowerCase() + miss[0].slice(1) + ', or save it as a draft.');
        if (/Where/.test(miss[0])) $('[name=where]').focus();
        return;
      }
      var saveMode = mode || 'none';
      var tzNow = v('timezone');
      if (!v('starts_date') || !v('starts_time')) return showError(err, 'Enter the date and when it starts.');
      var startsAt = zonedToIso(v('starts_date'), v('starts_time'), tzNow);
      if (!startsAt) return showError(err, 'Enter when it starts.');
      if (!endsTouched || !v('ends_date') || !v('ends_time')) syncEnd();
      var endsAt = zonedToIso(v('ends_date'), v('ends_time'), tzNow);
      if (!endsAt) return showError(err, 'Enter when it ends.');
      if (new Date(endsAt) <= new Date(startsAt)) {
        $('#end-box').hidden = false;
        $('#end-add').hidden = true;
        return showError(err, 'The end has to come after the start.');
      }
      var tags = v('tags')
        .split(',')
        .map(function (t) {
          return t.trim().slice(0, 30);
        })
        .filter(Boolean);
      if (tags.length > 8) return showError(err, 'Up to 8 tags, please.');
      var repeat = readRepeat(saveMode);
      if (repeat && repeat.error) return showError(err, repeat.error);
      var repeatDays = repeat ? repeat.days : null;
      var inSeries = editing && !!ev._series;
      var madeDates = 0;
      var pence = null;
      var ticket = '';
      if (saveMode === 'external') {
        var amount = v('price') === '' ? NaN : parseFloat(v('price'));
        if (v('price') !== '' && (isNaN(amount) || amount < 0)) return showError(err, 'The “from” price doesn’t look right.');
        pence = isNaN(amount) ? null : Math.round(amount * 100);
        ticket = v('ticket_url');
        if (ticket && !/^https?:\/\//i.test(ticket)) {
          if (/^[\w.-]+\.[a-z]{2,}/i.test(ticket)) ticket = 'https://' + ticket;
          else return showError(err, 'The ticket link must start with http:// or https://.');
        }
      }
      // Tickets typed in here: checked now, saved once the event is.
      var newTypes = null;
      var paidTypes = false;
      if (saveMode === 'dayli' && rows) {
        var filled = rows.filter(function (r) {
          return r.name.trim() || r.price.trim() || r.places.trim();
        });
        if (!filled.length) filled = [{ name: '', price: '', places: '' }];
        newTypes = [];
        for (var i = 0; i < filled.length; i++) {
          var r = filled[i];
          var name = r.name.trim() || (filled.length === 1 ? 'Entry' : '');
          if (!name) return showError(err, 'Give each ticket a name, like Members or Guest.');
          var pp = penceOfText(r.price);
          if (isNaN(pp)) return showError(err, 'The price for ' + name + ' doesn’t look right.');
          if (pp > 0 && pp < 50) return showError(err, 'A paid ticket must be at least 50p (' + name + ').');
          var qty = r.places.trim() === '' ? null : parseInt(r.places, 10);
          if (qty !== null && (isNaN(qty) || qty < 1)) return showError(err, 'Places must be a whole number (' + name + ').');
          if (pp > 0) paidTypes = true;
          newTypes.push({ name: name.slice(0, 60), price_pence: pp, pay_what_you_like: false, quantity: qty, max_per_order: 10, description: '', access_code: '' });
        }
      }
      var lat = v('lat') === '' ? null : parseFloat(v('lat'));
      var lon = v('lon') === '' ? null : parseFloat(v('lon'));
      var capacity = ev.capacity == null ? null : ev.capacity;
      if (saveMode === 'none') {
        capacity = v('capacity') === '' ? null : parseInt(v('capacity'), 10);
        if (capacity !== null && (isNaN(capacity) || capacity < 1)) return showError(err, 'Places must be a whole number above 0.');
      }
      var minAge = v('min_age') === '' ? null : parseInt(v('min_age'), 10);
      if (minAge !== null && (isNaN(minAge) || minAge < 0 || minAge > 99)) return showError(err, 'Minimum age must be between 0 and 99.');

      var button = e.submitter && e.submitter.form === form ? e.submitter : $('button[type=submit]', form);
      setBusy(button, true, publish ? 'Publishing…' : design ? 'Saving…' : 'Saving…');
      var upload = Promise.resolve($('[name=cover_image_path]').value || null);
      if (coverFile) upload = uploadCover(coverFile);
      var savedCover = null;
      upload
        .then(function (coverPath) {
          savedCover = coverPath;
          return checkLinks(
            [title, v('description'), v('venue_name'), v('address'), v('accessibility'), tags.join(' '), v('tagline')]
              .concat(
                xHigh.map(function (h) {
                  return h.title + ' ' + h.detail;
                }),
                xFaqs.map(function (f) {
                  return f.q + ' ' + f.a;
                }),
              )
              .concat(
              (newTypes || []).map(function (t) {
                return t.name;
              }),
            ),
            coverPath ? [coverPath] : [],
          ).then(function () {
            return coverPath;
          });
        })
        .then(function (coverPath) {
          var payload = {
            title: title,
            category: v('category'),
            tags: tags,
            description: v('description') || null,
            cover_image_path: coverPath,
            starts_at: startsAt,
            ends_at: endsAt,
            timezone: tzNow,
            venue_name: v('venue_name') || null,
            address: v('address') || null,
            lat: lat,
            lon: lon,
            capacity: capacity,
            min_age: minAge,
            accessibility: v('accessibility') || null,
          };
          // With Dayli tickets the price comes from the tickets themselves.
          if (saveMode !== 'dayli') {
            payload.is_free = saveMode === 'none' || pence === null;
            payload.price_from_pence = saveMode === 'none' ? null : pence;
            payload.currency = v('currency') || 'GBP';
            payload.ticket_url = saveMode === 'external' ? ticket || null : null;
          }
          if (editing) payload.id = ev.id;
          return rpc('public_event_save', { p: payload });
        })
        .then(function (saved) {
          var id = (saved && saved.id) || ev.id;
          return rpc('public_event_ticketing_set', { p_id: id, p_mode: saveMode })
            .then(function () {
              return newTypes ? rpc('organiser_ticket_types_save', { p_event: id, p_types: newTypes, p_settings: {} }) : null;
            })
            .then(function () {
              if (newTypes) {
                hadTickets = true;
                rows = null;
                ev.ticketing = 'dayli';
              }
              ev.id = id;
              return saved;
            });
        })
        .then(function (saved) {
          // The event page's extras (with a repeating event, its later dates too).
          var id = (saved && saved.id) || ev.id;
          var high = xHigh.filter(function (h) {
            return h.title.trim();
          });
          var faqs = xFaqs.filter(function (f) {
            return f.q.trim() && f.a.trim();
          });
          var tagline = v('tagline');
          var had = !!(ev.tagline || (ev.highlights || []).length || (ev.faqs || []).length);
          if (!had && !tagline && !high.length && !faqs.length) return saved;
          return rpc('public_event_extras_set', { p_id: id, p_tagline: tagline, p_highlights: high, p_faqs: faqs }).then(function (x) {
            if (x) {
              ev.tagline = x.tagline;
              ev.highlights = x.highlights;
              ev.faqs = x.faqs;
            }
            return saved;
          });
        })
        .then(function (saved) {
          // Repeating: the later dates are made, moved or taken away, and
          // take this one's details. Not repeating any more: they go.
          if (!repeatDays && !inSeries) return saved;
          var id = (saved && saved.id) || ev.id;
          return rpc('public_event_repeat_set', { p_id: id, p_days: repeatDays })
            .then(function (r) {
              madeDates = (r && r.made) || 0;
              return repeatDays ? rpc('public_event_series_apply', { p_id: id }) : null;
            })
            .then(function () {
              return saved;
            });
        })
        .then(function (saved) {
          setBusy(button, false);
          state.events = null;
          state.overview = null;
          // A replaced or removed cover (and its small copy) is tidied away.
          if (ev.cover_image_path && ev.cover_image_path !== savedCover) {
            sb.storage
              .from('hero')
              .remove([ev.cover_image_path, thumbPath(ev.cover_image_path)])
              .catch(function () {});
          }
          var id = (saved && saved.id) || ev.id;
          if (design) {
            toast(editing ? 'Saved. Now your picture.' : 'Saved as a draft. Now your picture.');
            return go('#/designs/new?event=' + encodeURIComponent(id));
          }
          var stripeNeeded = paidTypes && !(state.organiser && state.organiser.stripe_ready);
          if (publish) {
            if (!isVerified()) {
              toast('Saved. Confirm your email to publish.');
              return go('#/verify');
            }
            setBusy(button, true, 'Publishing…');
            return rpc('public_event_set_status', { p_id: id, p_status: 'published' })
              .then(function () {
                return repeatDays ? rpc('public_event_series_apply', { p_id: id }) : null;
              })
              .then(
                function () {
                  setBusy(button, false);
                  if (stripeNeeded) {
                    toast('Published. Connect Stripe so the paid tickets go on sale.');
                    return go('#/tickets/' + id);
                  }
                  state.justPublished = id;
                  go(afterEventSave());
                },
                function (ex) {
                  // Saved, but not published (something is missing): say what, from its edit page.
                  setBusy(button, false);
                  toast('Saved as a draft: ' + friendly(ex));
                  go('#/events/' + id);
                },
              );
          }
          if (repeatDays && madeDates) toast('Saved, with ' + madeDates + ' more ' + (madeDates === 1 ? 'date' : 'dates') + ' over the next six weeks.');
          else if (editing) toast('Saved.');
          else if (saved && saved.lat != null) toast('Saved as a draft. Publish it when you’re ready.');
          else toast('Saved as a draft. Add where it is before publishing.');
          go(afterEventSave());
        })
        .catch(function (ex) {
          setBusy(button, false);
          showError(err, friendly(ex));
          err.scrollIntoView({ block: 'center' });
        });
    };
  }

  // Address -> { lat, lon, label }. UK postcodes first (postcodes.io), then
  // OpenStreetMap, then a town lookup as a last resort. null when nothing fits.
  var UK_POSTCODE = /\b([A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2})\b/i;
  function getJson(url) {
    return fetch(url, { headers: { accept: 'application/json' } }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    });
  }
  function geocode(address, venue) {
    var m = address.match(UK_POSTCODE);
    var first = m
      ? getJson(
          'https://api.postcodes.io/postcodes/' + encodeURIComponent(m[1].replace(/\s+/g, '')),
        )
          .then(function (data) {
            var r = data && data.result;
            if (r && typeof r.latitude === 'number')
              return {
                lat: r.latitude,
                lon: r.longitude,
                label: [r.admin_district, r.postcode].filter(Boolean).join(', '),
              };
            return null;
          })
          .catch(function () {
            return null;
          })
      : Promise.resolve(null);
    return first
      .then(function (found) {
        if (found) return found;
        var q = (venue ? venue + ', ' : '') + address;
        return getJson(
          'https://nominatim.openstreetmap.org/search?format=json&limit=1&q=' +
            encodeURIComponent(q),
        )
          .then(function (list) {
            var r = list && list[0];
            if (r && r.lat)
              return { lat: parseFloat(r.lat), lon: parseFloat(r.lon), label: r.display_name };
            if (venue) {
              return getJson(
                'https://nominatim.openstreetmap.org/search?format=json&limit=1&q=' +
                  encodeURIComponent(address),
              ).then(function (again) {
                var s = again && again[0];
                return s && s.lat
                  ? { lat: parseFloat(s.lat), lon: parseFloat(s.lon), label: s.display_name }
                  : null;
              });
            }
            return null;
          })
          .catch(function () {
            return null;
          });
      })
      .then(function (found) {
        if (found) return found;
        var parts = address.split(',').map(function (s) {
          return s.trim();
        });
        var town =
          parts.length > 1
            ? parts[parts.length - 1].replace(UK_POSTCODE, '').trim() || parts[parts.length - 2]
            : parts[0];
        if (!town) return null;
        return getJson(
          'https://geocoding-api.open-meteo.com/v1/search?count=1&name=' + encodeURIComponent(town),
        ).then(function (data) {
          var r = data && data.results && data.results[0];
          if (!r) return null;
          return {
            lat: r.latitude,
            lon: r.longitude,
            label:
              [r.name, r.admin1, r.country].filter(Boolean).join(', ') +
              ' (town centre: check the pin)',
          };
        });
      });
  }

  // --- start ----------------------------------------------------------------------

  // Profile → Delete account: what goes, one more yes, then the
  // delete-account Edge Function (as the app). Not while people hold paid
  // tickets to an event still to come (account_delete_blockers).
  function deleteAccount() {
    var button = $('#del-acct');
    setBusy(button, true, 'Checking…');
    rpc('account_delete_blockers')
      .then(
        function (b) {
          setBusy(button, false);
          deletePopup(b || {});
        },
        function (ex) {
          setBusy(button, false);
          alert(friendly(ex));
        },
      );
  }
  function deletePopup(b) {
    var sold = Number(b.ticket_orders || 0);
    var events = Number(b.events || 0);
    var el = document.createElement('div');
    el.className = 'dz-busy pa-del-pop';
    el.innerHTML = sold
      ? '<div class="card" role="dialog" aria-modal="true" aria-labelledby="del-h" style="text-align:left"><h3 id="del-h">Your account can’t be deleted yet</h3><p>' +
        (sold === 1 ? 'Someone has a paid ticket' : esc(String(sold)) + ' people have paid tickets') +
        ' for your events that haven’t happened yet. Deleting your account would cancel their tickets.</p><p>Email <a href="mailto:admin@daylihq.co.uk">admin@daylihq.co.uk</a> and we’ll sort out refunds with you first.</p>' +
        '<div class="row" style="justify-content:flex-end;margin-top:14px"><button type="button" class="btn primary" data-no>OK</button></div></div>'
      : '<div class="card" role="dialog" aria-modal="true" aria-labelledby="del-h" style="text-align:left"><h3 id="del-h">Delete your account?</h3><p>This deletes, for good:</p><ul class="pa-del-list"><li>your organiser profile and your page</li><li>' +
        (events === 1 ? 'your upcoming event' : events ? 'your ' + esc(String(events)) + ' upcoming events' : 'all your events') +
        ', with their stats, posters and files</li><li>the same account in the Dayli app</li></ul><p>It can’t be undone.</p>' +
        '<label class="field"><span>Type DELETE to confirm</span><input type="text" id="del-word" autocomplete="off" autocapitalize="characters" /></label>' +
        '<div class="notice error" id="del-err" hidden></div>' +
        '<div class="row" style="justify-content:flex-end;margin-top:14px"><button type="button" class="btn" data-no>Cancel</button><button type="button" class="btn primary danger-fill" id="del-go" disabled>Delete account</button></div></div>';
    document.body.appendChild(el);
    function close() {
      el.remove();
      document.removeEventListener('keydown', onKey);
    }
    function onKey(e) {
      if (e.key === 'Escape') close();
    }
    document.addEventListener('keydown', onKey);
    el.querySelector('[data-no]').onclick = close;
    var word = el.querySelector('#del-word');
    var go = el.querySelector('#del-go');
    if (!word) return;
    word.focus();
    word.oninput = function () {
      go.disabled = word.value.trim().toUpperCase() !== 'DELETE';
    };
    go.onclick = function () {
      var errBox = el.querySelector('#del-err');
      errBox.hidden = true;
      setBusy(go, true, 'Deleting…');
      sb.functions
        .invoke('delete-account', { body: {} })
        .then(function (res) {
          if (res.error) {
            var ctxRes = res.error.context;
            var status = ctxRes && ctxRes.status;
            setBusy(go, false);
            if (status === 409) {
              close();
              return rpc('account_delete_blockers').then(deletePopup, function () {
                deletePopup({ ticket_orders: 1 });
              });
            }
            return showError(errBox, 'Your account couldn’t be deleted just now. Try again, or email admin@daylihq.co.uk.');
          }
          if (!res.data || !res.data.deleted) {
            setBusy(go, false);
            return showError(errBox, 'Your account couldn’t be deleted just now. Try again, or email admin@daylihq.co.uk.');
          }
          close();
          signOut();
          toast('Your account has been deleted.');
        })
        .catch(function (ex) {
          setBusy(go, false);
          showError(errBox, friendly(ex));
        });
    };
  }

  function signOut() {
    sb.auth.signOut().catch(function () {});
    state.session = null;
    state.organiser = undefined;
    state.venue = undefined;
    state.events = null;
    state.overview = null;
    go('#/sign-in');
  }
  document.getElementById('sign-out').onclick = signOut;

  // The pages they've been through in HQ, so Back goes back through them and
  // never out of HQ (a step back to the page before counts as going back).
  state.trail = [location.hash];
  window.addEventListener('hashchange', function () {
    var t = state.trail;
    if (t.length > 1 && t[t.length - 2] === location.hash) t.pop();
    else if (t[t.length - 1] !== location.hash) t.push(location.hash);
  });
  window.addEventListener('hashchange', route);
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[data-back]');
    if (!a || state.trail.length < 2) return;
    e.preventDefault();
    history.back();
  });

  if (!sb) {
    state.ready = true;
    render(
      '<h1>Dayli for organisers</h1>' +
        notice('error', 'This page can’t start: its settings are missing. Try again later.'),
      true,
    );
    return;
  }

  if (/[?&]reset=1/.test(location.search)) state.recovery = true;
  (function () {
    var ref = window.DayliPromote && window.DayliPromote.logic.refFromSearch(location.search);
    if (!ref) return;
    try {
      localStorage.setItem(REF_KEY, ref);
    } catch (e) {
      /* private mode: the link just doesn't count */
    }
  })();

  sb.auth.onAuthStateChange(function (event, session) {
    // Supabase asks that we don't call it from inside this callback.
    setTimeout(function () {
      if (event === 'INITIAL_SESSION') return;
      var before = uid();
      state.session = session;
      if (event === 'PASSWORD_RECOVERY') {
        state.recovery = true;
        return go('#/reset');
      }
      if (event === 'SIGNED_OUT') {
        hq.reset();
        state.organiser = undefined;
        state.venue = undefined;
        state.events = null;
        state.overview = null;
        if (state.ready) go('#/sign-in');
        return;
      }
      if (event === 'SIGNED_IN' && uid() !== before) {
        hq.reset();
        state.organiser = undefined;
        state.venue = undefined;
        state.events = null;
        state.overview = null;
        if (state.ready) {
          if (state.recovery) return go('#/reset');
          route();
        }
      }
    }, 0);
  });

  sb.auth
    .getSession()
    .then(function (res) {
      state.session = (res.data && res.data.session) || null;
    })
    .catch(function () {
      state.session = null;
    })
    .then(function () {
      state.ready = true;
      if (state.recovery) {
        history.replaceState(null, '', location.pathname + '#/reset');
      }
      route();
    });
})();
