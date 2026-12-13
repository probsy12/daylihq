/* Dayli HQ: joining a team from its link, and opening a game from its link.
 * Part of hq.js, moved here word for word to make that file smaller. hq.js
 * hands over the helpers this needs (S) the first time one of these screens
 * opens, and calls the screens through DayliHQParts.join. Loaded before
 * hq.js by index.html. */
(function () {
  'use strict';

  window.DayliHQParts = window.DayliHQParts || {};
  window.DayliHQParts.join = function (S) {
    var $ = S.$;
    var $$ = S.$$;
    var SITE = S.SITE;
    var bareTop = S.bareTop;
    var cleanCode = S.cleanCode;
    var crest = S.crest;
    var ctx = S.ctx;
    var esc = S.esc;
    var friendly = S.friendly;
    var go = S.go;
    var homeHash = S.homeHash;
    var load = S.load;
    var loadName = S.loadName;
    var loading = S.loading;
    var pendingJoin = S.pendingJoin;
    var playerPage = S.playerPage;
    var render = S.render;
    var rpc = S.rpc;
    var saveName = S.saveName;
    var setBusy = S.setBusy;
    var toast = S.toast;
    var wireTop = S.wireTop;

    // Signed out: who's inviting, and an email box that makes the account.
    function screenJoinOut(raw) {
      var code = cleanCode(raw);
      if (!code) return go('#/sign-in');
      pendingJoin(code);
      render(
        bareTop(false) +
          '<div class="hq-wrap hq-join"><div id="hj-crest"></div><h1 class="hq-h1" id="hj-title">Join the team</h1><p class="hq-lead" id="hj-sub">Checking the invitation…</p>' +
          '<form id="hj-form" class="hq-join-form" novalidate><label for="hj-email">Your email</label><input type="email" id="hj-email" autocomplete="email" placeholder="you@example.com" />' +
          '<label for="hj-pw">Choose a password</label><input type="password" id="hj-pw" autocomplete="new-password" minlength="8" placeholder="At least 8 characters" />' +
          '<div class="notice error" id="hj-err" hidden></div><button class="btn primary hq-big" type="submit">Create account and join</button></form>' +
          '<p class="muted small hq-join-note">We email you a 6-digit code once, to check it’s you. That makes your free Dayli account: use it here, or in the Dayli app if you ever want your fixtures in a calendar.</p>' +
          '<p class="small">Already on Dayli? <a href="#/sign-in">Sign in</a> and you’ll join straight after.</p></div>',
        true,
      );
      document.body.classList.add('hq-bare');
      rpc('calendar_invite_preview', { p_code: code }).then(
        function (rows) {
          if (!$('#hj-title')) return; // moved on already
          var row = rows && rows[0];
          if (!row) {
            pendingJoin(null);
            $('#hj-title').textContent = 'This link has expired';
            $('#hj-sub').textContent = 'Ask your manager to send the team’s link again.';
            $('#hj-form').hidden = true;
            return;
          }
          $('#hj-crest').innerHTML = crest(row.name, '#2f6b4f', 64);
          $('#hj-title').textContent = 'Join ' + row.name;
          $('#hj-sub').textContent =
            (row.member_count === 1 ? '1 person is' : row.member_count + ' people are') +
            ' in already. Say if you can play, pay subs and see the team when it’s picked.';
        },
        function () {
          if (!$('#hj-sub')) return;
          $('#hj-sub').textContent = 'Say if you can play, pay subs and see the team when it’s picked.';
        },
      );
      $('#hj-form').onsubmit = function (e) {
        e.preventDefault();
        var err = $('#hj-err');
        err.hidden = true;
        var address = $('#hj-email').value.trim();
        var pw = $('#hj-pw').value;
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
        ctx.passwordAuth('create', address, pw, $('#hj-form button[type=submit]'), err);
      };
    }

    // Signed in: your name (a new account), join, "which one is you?", done.
    function screenJoin(raw) {
      var code = cleanCode(raw);
      if (!code) return go(homeHash());
      pendingJoin(code);
      loading();
      loadName().then(function (name) {
        if (name) return doJoin(code);
        render(
          bareTop(true) +
            '<div class="hq-wrap hq-join"><h1 class="hq-h1">One more thing</h1><p class="hq-lead">What’s your name? Your manager and the squad see it.</p>' +
            '<form id="hj-form" class="hq-join-form" novalidate><label for="hj-name">Your name</label><input type="text" id="hj-name" maxlength="60" autocomplete="name" placeholder="e.g. Sam Taylor" />' +
            '<button class="btn primary hq-big" type="submit">Join the team</button></form></div>',
        );
        document.body.classList.add('hq-bare');
        wireTop();
        $('#hj-name').focus();
        $('#hj-form').onsubmit = function (e) {
          e.preventDefault();
          var value = $('#hj-name').value.trim();
          if (!value) return toast('Add your name');
          var button = $('#hj-form button[type=submit]');
          setBusy(button, true);
          saveName(value).then(
            function () {
              doJoin(code);
            },
            function (err) {
              setBusy(button, false);
              toast(friendly(err));
            },
          );
        };
      });
    }

    function doJoin(code) {
      loading();
      rpc('join_calendar', { p_code: code })
        .then(function (cal) {
          pendingJoin(null);
          if (!cal) throw new Error('expired');
          return rpc('team_join_info', { p_calendar: cal }).then(
            function (info) {
              return info;
            },
            function () {
              return { calendar_id: cal, notTeam: true };
            },
          );
        })
        .then(
          function (info) {
            load(true).then(function () {
              if (info.notTeam) return drawJoined(info);
              if (info.role === 'manager') return go('#/teams/' + info.calendar_id);
              if ((info.unclaimed || []).length) return drawClaim(info);
              // In the squad (just now or already): straight to their team
              // page, where they say if they can play.
              openTeamPage(info);
            });
          },
          function (err) {
            pendingJoin(null);
            render(
              bareTop(true) +
                '<div class="hq-wrap hq-join"><h1 class="hq-h1">That didn’t work</h1><p class="hq-lead">' +
                esc(
                  err && err.message === 'expired'
                    ? 'This team link has expired. Ask your manager to send it again.'
                    : friendly(err),
                ) +
                '</p><a class="btn" href="' +
                homeHash() +
                '">Go to Dayli HQ</a></div>',
            );
            document.body.classList.add('hq-bare');
            wireTop();
          },
        );
    }

    // The manager may have added them by name already: one tap and the squad
    // lists them once.
    function drawClaim(info) {
      render(
        bareTop(true) +
          '<div class="hq-wrap hq-join"><div>' +
          crest(info.name, info.color || '#2f6b4f', 64) +
          '</div><h1 class="hq-h1">Which one is you?</h1><p class="hq-lead">' +
          esc(info.name) +
          '’s manager added these names. Tap yours so you’re only listed once.</p><div class="hq-claim">' +
          info.unclaimed
            .map(function (p) {
              return '<button type="button" class="btn hq-claim-it" data-claim="' + esc(p.id) + '">' + esc(p.name) + '</button>';
            })
            .join('') +
          '</div><button type="button" class="linkish" id="hj-none">I’m not on the list</button></div>',
      );
      document.body.classList.add('hq-bare');
      wireTop();
      $$('[data-claim]').forEach(function (b) {
        b.onclick = function () {
          setBusy(b, true);
          rpc('team_claim_player', { p_player: b.dataset.claim })
            .then(function () {
              return rpc('team_join_info', { p_calendar: info.calendar_id });
            })
            .then(openTeamPage, function (err) {
              setBusy(b, false);
              toast(friendly(err));
            });
        };
      });
      $('#hj-none').onclick = function () {
        openTeamPage(info);
      };
    }

    function openTeamPage(info) {
      if (!info || !info.token) return drawJoined(info || {});
      location.href = playerPage(info.token);
    }

    function drawJoined(info) {
      render(
        bareTop(true) +
          '<div class="hq-wrap hq-join"><div>' +
          crest(info.name || 'D', info.color || '#2f6b4f', 64) +
          '</div><h1 class="hq-h1">You’re in' +
          (info.name ? ' ' + esc(info.name) : '') +
          '</h1>' +
          (info.notTeam
            ? '<p class="hq-lead">It’s a shared calendar: it shows in the Dayli app.</p><a class="btn primary hq-big" href="' +
              SITE +
              '/download/">Get the Dayli app</a>'
            : '<p class="hq-lead">Your team page is where you say if you can play, pay what you owe and see the team when it’s picked.</p><a class="btn primary hq-big" href="' +
              playerPage(info.token) +
              '">Open your team page</a>') +
          '<p class="muted small hq-join-note">Find it again any time at <b class="ink">daylihq.co.uk</b>: sign in with your email. Your Dayli account works in the Dayli app too, if you ever want your fixtures in a calendar.</p>' +
          '<p class="small"><a href="#/welcome">Run a team, games or events yourself? Set up HQ</a></p></div>',
      );
      document.body.classList.add('hq-bare');
      wireTop();
    }

    // #/game/<code>?want=in|no: from a social game's page (daylihq.co.uk/g/),
    // a Dayli account first (email, password, a code once), then your name if
    // it's new, then back to the game page, which takes the place.
    function screenGameOut(raw, want) {
      var code = cleanCode(raw);
      if (!code) return go('#/sign-in');
      want = want === 'no' ? 'no' : 'in';
      pendingJoin('g:' + code + ':' + want);
      render(
        bareTop(false) +
          '<div class="hq-wrap hq-join"><div class="card pl-card pl-gamecard"><div class="kicker small muted" id="hj-kick">A GAME ON DAYLI</div><h1 class="hq-h1" id="hj-title">Take your place</h1><p class="muted" id="hj-sub">Checking the game…</p></div>' +
          '<h2 class="hq-h2 pl-signh">Sign in to take your place</h2>' +
          '<div class="hq-auth-tabs hj-seg" role="tablist"><button type="button" data-mode="signin">I have an account</button><button type="button" data-mode="create">I’m new to Dayli</button></div>' +
          '<form id="hj-form" class="hq-join-form" novalidate><label for="hj-email">Your email</label><input type="email" id="hj-email" autocomplete="email" placeholder="you@example.com" />' +
          '<label for="hj-pw" id="hj-pw-l">Your password</label><input type="password" id="hj-pw" autocomplete="current-password" placeholder="Your password" />' +
          '<div class="notice error" id="hj-err" hidden></div><button class="btn primary hq-big" type="submit" id="hj-go">Sign in</button>' +
          '<p class="small hj-alt" id="hj-alt"><button type="button" class="linkish" id="hj-code">No password? Email me a code</button></p></form>' +
          '<p class="muted small hq-join-note" id="hj-note">We email you a 6-digit code once, to check it’s you. Your free Dayli account works for every game and team on Dayli HQ, and in the Dayli app if you ever want it.</p></div>',
        true,
      );
      document.body.classList.add('hq-bare');
      rpc('game_public', { p_code: code }).then(
        function (g) {
          if (!$('#hj-sub')) return;
          if (!g) {
            pendingJoin(null);
            $('#hj-title').textContent = 'This link has expired';
            $('#hj-sub').textContent = 'Ask the organiser to send the game’s link again.';
            $('#hj-form').hidden = true;
            return;
          }
          var when = new Date(g.starts_at).toLocaleString('en-GB', {
            weekday: 'short',
            day: 'numeric',
            month: 'short',
            hour: '2-digit',
            minute: '2-digit',
            timeZone: g.timezone || undefined,
          });
          $('#hj-title').textContent = g.title;
          if (g.organiser) $('#hj-kick').textContent = (g.organiser + '’s game').toUpperCase();
          $('#hj-sub').textContent =
            when + (g.location ? ' · ' + g.location : '') + ' · ' + g.taken + ' of ' + g.places + ' places taken';
        },
        function () {
          if ($('#hj-sub')) $('#hj-sub').textContent = 'Make your free Dayli account to carry on.';
        },
      );
      // Signing in (email and password) or making an account. Remembered on
      // this browser, so someone who has signed in before sees Sign in first.
      var mode = 'signin';
      try {
        if (!localStorage.getItem('dayli_hq_had_account')) mode = 'create';
      } catch (ex) {
        /* private mode: new first */
      }
      function setMode(m) {
        mode = m;
        $$('.hj-seg button').forEach(function (b) {
          b.classList.toggle('on', b.dataset.mode === m);
        });
        var create = m === 'create';
        $('#hj-pw-l').textContent = create ? 'Choose a password' : 'Your password';
        $('#hj-pw').setAttribute('autocomplete', create ? 'new-password' : 'current-password');
        $('#hj-pw').placeholder = create ? 'At least 8 characters' : 'Your password';
        $('#hj-go').textContent = create ? 'Create account' : 'Sign in';
        $('#hj-alt').hidden = create;
        $('#hj-note').hidden = !create;
        $('#hj-err').hidden = true;
      }
      $$('.hj-seg button').forEach(function (b) {
        b.onclick = function () {
          setMode(b.dataset.mode);
        };
      });
      setMode(mode);
      $('#hj-code').onclick = function () {
        var address = $('#hj-email').value.trim();
        var err = $('#hj-err');
        if (!/^\S+@\S+\.\S+$/.test(address)) {
          err.textContent = 'Enter your email address first.';
          err.hidden = false;
          return;
        }
        ctx.codeSignIn(address, this, err, 'We’ve emailed you a code to sign in with.');
      };
      $('#hj-form').onsubmit = function (e) {
        e.preventDefault();
        var err = $('#hj-err');
        err.hidden = true;
        var address = $('#hj-email').value.trim();
        var pw = $('#hj-pw').value;
        var why = !/^\S+@\S+\.\S+$/.test(address)
          ? 'Enter your email address.'
          : mode === 'create' && pw.length < 8
            ? 'Choose a password of at least 8 characters.'
            : !pw
              ? 'Enter your password.'
              : null;
        if (why) {
          err.textContent = why;
          err.hidden = false;
          return;
        }
        try {
          localStorage.setItem('dayli_hq_had_account', '1');
        } catch (ex) {
          /* fine */
        }
        ctx.passwordAuth(mode, address, pw, $('#hj-go'), err);
      };
    }

    function screenGame(raw, want) {
      var code = cleanCode(raw);
      if (!code) return go(homeHash());
      want = want === 'no' ? 'no' : 'in';
      loading();
      loadName().then(function (name) {
        if (name) {
          pendingJoin(null);
          return go('#/pg/' + code);
        }
        pendingJoin('g:' + code + ':' + want);
        render(
          bareTop(true) +
            '<div class="hq-wrap hq-join"><h1 class="hq-h1">One more thing</h1><p class="hq-lead">What’s your name? The organiser and the other players see it.</p>' +
            '<form id="hj-form" class="hq-join-form" novalidate><label for="hj-name">Your name</label><input type="text" id="hj-name" maxlength="60" autocomplete="name" placeholder="e.g. Sam Taylor" />' +
            '<button class="btn primary hq-big" type="submit">Back to the game</button></form></div>',
        );
        document.body.classList.add('hq-bare');
        wireTop();
        $('#hj-name').focus();
        $('#hj-form').onsubmit = function (e) {
          e.preventDefault();
          var value = $('#hj-name').value.trim();
          if (!value) return toast('Add your name');
          var button = $('#hj-form button[type=submit]');
          setBusy(button, true);
          saveName(value).then(
            function () {
              pendingJoin(null);
              go('#/pg/' + code);
            },
            function (err) {
              setBusy(button, false);
              toast(friendly(err));
            },
          );
        };
      });
    }

    return {
      screenJoinOut: screenJoinOut,
      screenJoin: screenJoin,
      screenGameOut: screenGameOut,
      screenGame: screenGame,
    };
  };
})();
