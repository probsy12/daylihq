/* Dayli HQ: a venue claims the events Dayli's guides list for it.
 * Plain browser JavaScript, no build.
 *
 * #/claim/<token>, from the link the admin emails to the venue
 * (daylihq.co.uk/app/#/claim/<token>): the venue's upcoming listings, then a
 * free account (or sign in), a confirmed email, and "Claim". An email at the
 * venue's own domain gets them at once; anyone else waits for the admin.
 * The admin side is the Claims tab (#/admin?tab=claims): every venue the
 * guides list, a link for each, and claims waiting for a yes or no.
 * Backend: supabase/migrations/20270101000100_venue_claims.sql. */
window.DayliClaim = function (ctx) {
  'use strict';
  var esc = ctx.esc;
  var $ = ctx.$;
  var rpc = ctx.rpc;
  var KEY = 'dayli-claim';
  var LINK = 'https://daylihq.co.uk/app/#/claim/';

  // The claim someone is part-way through (kept while they sign up).
  function pending(token) {
    try {
      if (token === undefined) return localStorage.getItem(KEY);
      if (token) localStorage.setItem(KEY, token);
      else localStorage.removeItem(KEY);
    } catch (e) {
      /* private mode: the token stays in the address instead */
    }
    return null;
  }
  function clean(raw) {
    var t = String(raw || '').toLowerCase();
    return /^[0-9a-f]{36}$/.test(t) ? t : '';
  }

  function day(iso) {
    var d = new Date(iso);
    return (
      d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) +
      ', ' +
      d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
    );
  }

  function top(signedIn) {
    return (
      '<div class="hq-top"><div class="hq-brand"><img src="../img/icon.svg" alt="" /> Dayli <span>HQ</span></div>' +
      (signedIn ? '<button type="button" class="linkish" id="cl-out">Sign out</button>' : '') +
      '</div>'
    );
  }

  function eventsHtml(p) {
    var list = p.events || [];
    if (!list.length) return '<p class="muted small">No upcoming events listed right now.</p>';
    var more = (p.event_count || 0) - list.length;
    return (
      '<ul class="cl-events">' +
      list
        .map(function (e) {
          return '<li><b>' + esc(e.title) + '</b><span class="muted small">' + esc(day(e.starts_at)) + '</span></li>';
        })
        .join('') +
      '</ul>' +
      (more > 0 ? '<p class="muted small">and ' + more + ' more</p>' : '')
    );
  }

  function lead(p) {
    var n = p.event_count || 0;
    return (
      esc(p.guide_name) +
      ' lists ' +
      (n === 1 ? '1 upcoming event' : n + ' upcoming events') +
      ' at ' +
      esc(p.venue_name) +
      ' on Dayli. Claim ' +
      (n === 1 ? 'it' : 'them') +
      ' to run your own page: change the details, add your other events and sell tickets on Dayli. It’s free.'
    );
  }

  function gone(title, why, signedIn) {
    pending(null);
    ctx.render(
      top(signedIn) + '<div class="hq-wrap hq-join"><h1 class="hq-h1">' + esc(title) + '</h1><p class="hq-lead">' + why + '</p>' +
        (signedIn ? '<a class="btn" href="#/overview">Go to Dayli HQ</a>' : '<a class="btn" href="#/sign-in">Sign in</a>') +
        '</div>',
      true,
    );
    document.body.classList.add('hq-bare');
    wireOut();
  }
  function wireOut() {
    var out = $('#cl-out');
    if (out) out.onclick = ctx.signOut;
  }

  // Same rule as the server (venue_claim_email_matches): the venue's domain or a subdomain.
  function atDomain(address, domain) {
    var d = String(address || '').toLowerCase().split('@')[1] || '';
    return !!domain && !!d && (d === domain || d.slice(-domain.length - 1) === '.' + domain || domain.slice(-d.length - 1) === '.' + d);
  }

  function preview(token) {
    return rpc('venue_claim_preview', { p_token: token });
  }

  // #/claim-page/<slug>, from "Is this your venue? Claim it" on an unclaimed
  // venue page (daylicalendar.co.uk/v/<slug>): that page's claim link, then
  // the claim screen as usual. Signed in or out alike.
  function fromPage(raw, signedIn) {
    var slug = String(raw || '').toLowerCase();
    if (!/^[a-z0-9][a-z0-9-]{0,150}$/.test(slug)) return ctx.go(signedIn ? '#/overview' : '#/sign-in');
    ctx.loading();
    rpc('page_claim_token', { p_slug: slug })
      .then(function (t) {
        var token = clean(t);
        if (!token) throw new Error('no link');
        location.replace('#/claim/' + token);
      })
      .catch(function () {
        gone(
          'This page can’t be claimed here',
          'It may already be run from its own Dayli account. If it’s your venue, use the contact form at daylicalendar.co.uk/support.html and we’ll sort it out.',
          signedIn,
        );
      });
  }

  // Signed out: what the link is for, and an email box that makes the account.
  function screenOut(raw) {
    var token = clean(raw);
    if (!token) return ctx.go('#/sign-in');
    pending(token);
    ctx.loading();
    preview(token).then(
      function (p) {
        if (!p) return gone('This link has expired', 'Reply to the email it came in and we’ll send a new one.', false);
        if (p.status === 'done') return gone('Already claimed', esc(p.venue_name) + ' is already run from its own Dayli account. If that wasn’t you, reply to our email and we’ll sort it out.', false);
        ctx.render(
          top(false) +
            '<div class="hq-wrap hq-join"><p class="cl-kicker">Your events are on Dayli</p><h1 class="hq-h1">Claim ' + esc(p.venue_name) + '</h1>' +
            '<p class="hq-lead">' + lead(p) + '</p>' + eventsHtml(p) +
            '<form id="cl-form" class="hq-join-form" novalidate><label for="cl-email">Your email</label><input type="email" id="cl-email" autocomplete="email" placeholder="you@' + esc(p.site_domain || 'yourvenue.co.uk') + '" />' +
            '<label for="cl-pw">Choose a password</label><input type="password" id="cl-pw" autocomplete="new-password" minlength="8" placeholder="At least 8 characters" />' +
            '<div class="notice error" id="cl-err" hidden></div><button class="btn primary hq-big" type="submit">Create account and claim</button></form>' +
            '<p class="muted small hq-join-note">We email you a 6-digit code once, to check it’s you.' +
            (p.site_domain
              ? ' With an email at ' + esc(p.site_domain) + ' the events are yours straight away; with any other, we check with you first, usually within a day.'
              : ' We then check with you before the events move over, usually within a day.') +
            '</p><p class="small">Already on Dayli? <a href="#/sign-in">Sign in</a> and you’ll claim straight after.</p></div>',
          true,
        );
        document.body.classList.add('hq-bare');
        $('#cl-form').onsubmit = function (e) {
          e.preventDefault();
          var err = $('#cl-err');
          err.hidden = true;
          var address = $('#cl-email').value.trim();
          var pw = $('#cl-pw').value;
          var why = !/^\S+@\S+\.\S+$/.test(address)
            ? 'Enter your email address.'
            : pw.length < 8
              ? 'Choose a password of at least 8 characters.'
              : null;
          if (why) {
            err.textContent = why;
            err.hidden = false;
            return;
          }
          ctx.passwordAuth('create', address, pw, $('#cl-form button[type=submit]'), err);
        };
      },
      function (err) {
        ctx.render(top(false) + '<div class="hq-wrap hq-join">' + ctx.notice('error', esc(ctx.friendly(err))) + '</div>', true);
      },
    );
  }

  // Signed in: the listings and one button.
  function screen(raw) {
    var token = clean(raw);
    if (!token) {
      pending(null);
      return ctx.go('#/overview');
    }
    pending(token);
    ctx.loading();
    preview(token).then(
      function (p) {
        if (!p) return gone('This link has expired', 'Reply to the email it came in and we’ll send a new one.', true);
        if (p.status === 'done' && !p.mine) return gone('Already claimed', esc(p.venue_name) + ' is already run from its own Dayli account. If that wasn’t you, reply to our email and we’ll sort it out.', true);
        if (p.status === 'done') return done(p, null);
        if (p.status === 'pending' && p.mine) return waiting(p);
        if (p.status === 'pending') return gone('Already asked for', 'Someone has already asked to claim ' + esc(p.venue_name) + '. If that wasn’t anyone from your team, reply to our email.', true);
        ctx.render(
          top(true) +
            '<div class="hq-wrap hq-join"><p class="cl-kicker">Your events are on Dayli</p><h1 class="hq-h1">Claim ' + esc(p.venue_name) + '</h1>' +
            '<p class="hq-lead">' + lead(p) + '</p>' + eventsHtml(p) +
            '<div class="notice error" id="cl-err" hidden></div><button class="btn primary hq-big" id="cl-go" type="button">Claim ' + esc(p.venue_name) + '</button>' +
            '<p class="muted small hq-join-note">Signed in as ' +
            esc(ctx.email() || '') +
            '. ' +
            (atDomain(ctx.email(), p.site_domain)
              ? 'That’s an email at ' + esc(p.site_domain) + ', so they’re yours as soon as you claim.'
              : p.site_domain
                ? 'That email isn’t at ' + esc(p.site_domain) + ', so we check with you first, usually within a day.'
                : 'We check with you before the events move over, usually within a day.') +
            '</p><p class="small"><button type="button" class="linkish" id="cl-later">Not now</button></p></div>',
          true,
        );
        document.body.classList.add('hq-bare');
        wireOut();
        $('#cl-later').onclick = function () {
          pending(null);
          ctx.go('#/overview');
        };
        $('#cl-go').onclick = function () {
          go(token, p, this);
        };
      },
      function (err) {
        ctx.render(top(true) + '<div class="hq-wrap hq-join">' + ctx.notice('error', esc(ctx.friendly(err))) + '</div>', true);
        wireOut();
      },
    );
  }

  function go(token, p, button) {
    var err = $('#cl-err');
    err.hidden = true;
    ctx.setBusy(button, true, 'Claiming…');
    rpc('venue_claim', { p_token: token }).then(
      function (r) {
        ctx.setBusy(button, false);
        if (r.status === 'verify') {
          // Needs a confirmed email: the code screen, then back here.
          ctx.toast('First, confirm your email with a code.');
          return ctx.verify();
        }
        if (r.status === 'pending') return waiting(p);
        done(p, r.moved);
      },
      function (ex) {
        ctx.setBusy(button, false);
        var m = String((ex && ex.message) || '');
        if (/already_claimed/.test(m)) return gone('Already claimed', esc(p.venue_name) + ' is already run from its own Dayli account. If that wasn’t you, reply to our email and we’ll sort it out.', true);
        if (/not_allowed/.test(m)) {
          err.textContent = 'This account is one of Dayli’s guides. Sign in with the venue’s own account.';
        } else {
          err.textContent = ctx.friendly(ex);
        }
        err.hidden = false;
      },
    );
  }

  function waiting(p) {
    pending(null);
    ctx.render(
      top(true) +
        '<div class="hq-wrap hq-join"><h1 class="hq-h1">Thanks, we’ll check</h1><p class="hq-lead">Your email isn’t at ' +
        esc(p.site_domain || 'the venue’s web address') +
        ', so someone at Dayli will check it’s you, usually within a day. We may reply to the venue’s email to confirm. Once it’s done, ' +
        esc(p.venue_name) +
        '’s events show up in Dayli HQ under Events.</p><a class="btn" href="#/overview">Go to Dayli HQ</a></div>',
      true,
    );
    document.body.classList.add('hq-bare');
    wireOut();
  }

  function done(p, moved) {
    pending(null);
    var n = moved == null ? p.event_count : moved;
    ctx.render(
      top(true) +
        '<div class="hq-wrap hq-join"><h1 class="hq-h1">' + esc(p.venue_name) + ' is yours</h1><p class="hq-lead">' +
        (n ? (n === 1 ? 'Its upcoming event is' : 'Its ' + n + ' upcoming events are') + ' now on your account, with the same pages, links and people going. ' : '') +
        'Check the details, add a picture of your own, and sell tickets on Dayli when you’re ready.</p>' +
        '<button class="btn primary hq-big" type="button" id="cl-see">See your events</button></div>',
      true,
    );
    document.body.classList.add('hq-bare');
    wireOut();
    $('#cl-see').onclick = function () {
      ctx.reload().then(function () {
        ctx.go('#/events');
      });
    };
  }

  // --- admin: the Claims tab ----------------------------------------------------------

  function adminMount(el) {
    var rows = [];
    var filter = '';
    el.innerHTML = '<p class="muted">Loading…</p>';
    function load() {
      return rpc('admin_venue_claims').then(function (r) {
        rows = r || [];
        draw();
      }, fail);
    }
    function fail(ex) {
      el.innerHTML = ctx.notice('error', esc(ctx.friendly(ex)));
    }
    function status(r) {
      if (r.status === 'done') return '<span class="pill ok">Claimed</span>';
      if (r.status === 'pending') return '<span class="pill warn">Waiting for you</span>';
      if (r.status === 'refused') return '<span class="pill">Turned down</span>';
      if (r.status === 'open') return '<span class="pill">Link made</span>';
      return '';
    }
    function draw() {
      var q = filter.toLowerCase();
      var shown = rows.filter(function (r) {
        return !q || (r.venue_name + ' ' + r.guide_name + ' ' + (r.site_domain || '')).toLowerCase().indexOf(q) >= 0;
      });
      var waitingN = rows.filter(function (r) {
        return r.status === 'pending';
      }).length;
      el.innerHTML =
        '<div class="card"><h3>Venue claims</h3><p class="muted small">Every venue Dayli’s guides list. Email a venue its claim link (to the address in your Venue contacts list); when they open it and sign up, an email at the venue’s own web address gets their events at once, anyone else waits here for a yes or no.</p>' +
        (waitingN ? ctx.notice('warn', waitingN === 1 ? '1 claim is waiting for you.' : waitingN + ' claims are waiting for you.') : '') +
        '<div class="cl-bar"><input type="search" id="cl-q" placeholder="Search venue or guide" value="' + esc(filter) + '" />' +
        '<button class="btn" type="button" id="cl-all">Copy all links as a table</button></div>' +
        '<div class="scroll-x"><table class="cl-table"><thead><tr><th>Venue</th><th>Guide</th><th>Upcoming</th><th>Status</th><th></th></tr></thead><tbody>' +
        shown
          .map(function (r, i) {
            var who =
              r.status === 'pending' || r.status === 'done'
                ? '<div class="muted small">' + esc(r.claimed_by_name || '') + (r.claimed_by_email ? ' · ' + esc(r.claimed_by_email) : '') + '</div>'
                : '';
            var act =
              r.status === 'pending'
                ? '<button class="btn small primary" data-yes="' + i + '">Approve</button> <button class="btn small" data-no="' + i + '">Turn down</button>'
                : r.status === 'done'
                  ? (r.moved ? '<span class="muted small">' + r.moved + ' moved</span>' : '')
                  : '<button class="btn small" data-copy="' + i + '">Copy link</button>';
            return (
              '<tr><td><b>' + esc(r.venue_name) + '</b>' + (r.site_domain ? '<div class="muted small">' + esc(r.site_domain) + '</div>' : '') + '</td><td>' +
              esc(r.guide_name) + '</td><td>' + (r.upcoming || 0) + '</td><td>' + status(r) + who + '</td><td class="nowrap">' + act + '</td></tr>'
            );
          })
          .join('') +
        '</tbody></table></div></div>';
      var qEl = $('#cl-q');
      qEl.oninput = function () {
        filter = qEl.value;
        var pos = qEl.selectionStart;
        draw();
        var again = $('#cl-q');
        again.focus();
        again.setSelectionRange(pos, pos);
      };
      Array.prototype.slice.call(el.querySelectorAll('[data-copy]')).forEach(function (b) {
        b.onclick = function () {
          var r = shown[+b.dataset.copy];
          linkFor(r).then(function (url) {
            copy(url, 'Claim link for ' + r.venue_name + ' copied');
          }, ctx.toastError);
        };
      });
      Array.prototype.slice.call(el.querySelectorAll('[data-yes],[data-no]')).forEach(function (b) {
        b.onclick = function () {
          var yes = b.dataset.yes != null;
          var r = shown[+(yes ? b.dataset.yes : b.dataset.no)];
          if (!confirm(yes ? 'Move ' + r.venue_name + '’s upcoming events to ' + (r.claimed_by_email || 'this account') + '?' : 'Turn down this claim for ' + r.venue_name + '?')) return;
          ctx.setBusy(b, true);
          rpc('admin_venue_claim_decide', { p_claim: r.claim_id, p_approve: yes }).then(function (res) {
            ctx.toast(yes ? 'Approved: ' + (res.moved || 0) + ' events moved' : 'Turned down');
            load();
          }, function (ex) {
            ctx.setBusy(b, false);
            ctx.toastError(ex);
          });
        };
      });
      $('#cl-all').onclick = function () {
        var b = this;
        var todo = shown.filter(function (r) {
          return r.status !== 'done' && r.status !== 'pending';
        });
        ctx.setBusy(b, true, 'Making links…');
        var lines = ['Guide\tVenue\tClaim link'];
        // Every venue without a link gets one in a single call; the rest
        // (a turned-down claim) one at a time below.
        var chain = rpc('admin_venue_claim_links_all')
          .then(function () {
            return rpc('admin_venue_claims');
          })
          .then(function (fresh) {
            var byVenue = {};
            (fresh || []).forEach(function (f) {
              byVenue[f.guide_id + '\n' + f.venue_name] = f;
            });
            todo.forEach(function (r) {
              var f = byVenue[r.guide_id + '\n' + r.venue_name];
              if (f && f.token) {
                r.token = f.token;
                r.status = f.status;
              }
            });
          });
        todo.forEach(function (r) {
          chain = chain.then(function () {
            return linkFor(r).then(function (url) {
              lines.push([r.guide_name, r.venue_name, url].join('\t'));
            });
          });
        });
        chain.then(
          function () {
            ctx.setBusy(b, false);
            copy(lines.join('\n'), todo.length + ' links copied: paste them into a spreadsheet');
            load();
          },
          function (ex) {
            ctx.setBusy(b, false);
            ctx.toastError(ex);
          },
        );
      };
    }
    function linkFor(r) {
      if (r.token && r.status !== 'refused') return Promise.resolve(LINK + r.token);
      return rpc('admin_venue_claim_link', { p_guide: r.guide_id, p_venue: r.venue_name }).then(function (t) {
        r.token = t;
        if (!r.status || r.status === 'refused') r.status = 'open';
        return LINK + t;
      });
    }
    function copy(text, message) {
      var ok = function () {
        ctx.toast(message);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(ok, function () {
          window.prompt('Copy this:', text);
        });
      } else {
        window.prompt('Copy this:', text);
      }
    }
    load();
  }

  return { pending: pending, fromPage: fromPage, screenOut: screenOut, screen: screen, adminMount: adminMount };
};
