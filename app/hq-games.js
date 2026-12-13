/* Dayli HQ: social games: the list, and running one game (players, sides, who's paid, chat).
 * Part of hq.js, moved here word for word to make that file smaller. hq.js
 * hands over the helpers this needs (S) the first time one of these screens
 * opens, and calls the screens through DayliHQParts.games. Loaded before
 * hq.js by index.html. */
(function () {
  'use strict';

  window.DayliHQParts = window.DayliHQParts || {};
  window.DayliHQParts.games = function (S) {
    var $ = S.$;
    var $$ = S.$$;
    var ICON = S.ICON;
    var TICK = S.TICK;
    var chatBox = S.chatBox;
    var esc = S.esc;
    var friendly = S.friendly;
    var go = S.go;
    var invoke = S.invoke;
    var loading = S.loading;
    var notice = S.notice;
    var render = S.render;
    var rpc = S.rpc;
    var screenNewGame = S.screenNewGame;
    var screenOwed = S.screenOwed;
    var screenOwedPerson = S.screenOwedPerson;
    var setBusy = S.setBusy;
    var sgAgo = S.sgAgo;
    var sgAvatar = S.sgAvatar;
    var sgCourt = S.sgCourt;
    var sgFirst = S.sgFirst;
    var sgHalf = S.sgHalf;
    var sgPounds = S.sgPounds;
    var sgSheet = S.sgSheet;
    var sgShort = S.sgShort;
    var stopChat = S.stopChat;
    var toast = S.toast;
    var ymdLocal = S.ymdLocal;

    var BIN =
      '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>';

    // "£5", "5 pounds", "£4.50 each" → pence; null when there's no price.
    // A typed cost in pence: "£5" is 500, "150p" is 150 ("£10pp" stays £10).
    function sgPrice(cost) {
      var m = /(\d+(?:\.\d{1,2})?)\s*(p(?![a-z]))?/.exec(String(cost || '').toLowerCase());
      if (!m) return null;
      return Math.round(m[2] ? Number(m[1]) : Number(m[1]) * 100);
    }

    // What a cost takes by card, read as the server does: "£5", "£4.50 each", "150p"; £1 to £100.
    function cardPence(cost) {
      var m = /(\d{1,5}(?:\.\d{1,2})?)\s*(p)?(?![a-z])/.exec(String(cost || '').toLowerCase());
      if (!m) return null;
      var x = Math.round(m[2] ? Number(m[1]) : Number(m[1]) * 100);
      return x >= 100 && x <= 10000 ? x : null;
    }

    function screenGames(gameId, query) {
      if (gameId === 'new') return screenNewGame(query);
      if (gameId === 'owed') return query && query.p ? screenOwedPerson(query.p) : screenOwed();
      loading();
      if (query && query.made && gameId) {
        return rpc('game_view', { p_game: gameId }).then(
          function (g) {
            if (!g) return loadGames(gameId);
            drawGameMade(g);
          },
          function () {
            loadGames(gameId);
          },
        );
      }
      // Back from Stripe's sign-up: check the account before showing the game.
      var back =
        query && query.stripe && gameId
          ? invoke('game-pay', { action: 'status', game_id: gameId }).then(
              function (r) {
                toast(
                  r && r.ready
                    ? 'Card payments are ready. Set a price below.'
                    : 'Stripe is still checking your details. Try again in a few minutes.',
                );
              },
              function () {
                return null;
              },
            )
          : Promise.resolve();
      back.then(function () {
        loadGames(gameId);
      });
    }

    function gamesEmpty() {
      render(
              '<div class="ng ng-empty"><div class="ng-art"><svg width="72" height="72" viewBox="0 0 24 24" fill="none" stroke="#3a61c9" stroke-width="1.6"><circle cx="12" cy="12" r="9"/><path d="M12 7l4 3-1.5 4.5h-5L8 10z"/></svg></div>' +
                '<h1>Your first game</h1><p class="muted">Make it in a minute, share the link, and people take a place.</p><div class="ng-how">' +
                [
                  ['Pick a day, time and place', 'Weekly if it’s every Thursday'],
                  ['Share the link on WhatsApp', 'No app needed to take a place'],
                  ['See who’s in, pick sides, who’s paid', 'A waiting list fills any gaps'],
                ]
                  .map(function (x, i) {
                    return '<div><i>' + (i + 1) + '</i><span><b>' + x[0] + '</b><small>' + x[1] + '</small></span></div>';
                  })
                  .join('') +
                '</div><a class="btn primary ng-go" href="#/games/new">+ Start a game</a></div>',
            );
    }

    // Games: everything coming up (soonest first, the next one outlined), then
    // past games (newest first, 20 at a time). Tap one to open it.
    // Delete a game: it comes off everyone's calendar and they're told.
    function deleteGame(g, done) {
      var past = g.starts_at && new Date(g.starts_at) < new Date();
      var card = (g.players || []).some(function (p) {
        return p.paid === 'card';
      });
      var ok = confirm(
        'Delete ' +
          (g.title || 'this game') +
          '?' +
          (past ? ' It comes off the list and everyone’s calendar.' : ' It comes off everyone’s calendar and they’re told it’s off.') +
          (card ? ' Some players paid by card: refund them first (Payments tab), as deleting doesn’t.' : '') +
          (g.weekly || g.next_game_id ? ' Only this week’s game is deleted.' : ''),
      );
      if (!ok) return Promise.resolve(false);
      return rpc('game_cancel', { p_game: g.id }).then(
        function () {
          toast((g.title || 'Game') + ' deleted');
          if (done) done();
          return true;
        },
        function (err) {
          toast(friendly(err));
          return false;
        },
      );
    }

    function screenGamesList() {
      loading();
      Promise.all([rpc('game_list', { p_past: false }), rpc('game_list', { p_past: true })]).then(
        function (res) {
          var coming = res[0] || [];
          var past = res[1] || [];
          if (!coming.length && !past.length) return gamesEmpty();
          var today = ymdLocal(new Date());
          function dayParts(x) {
            var d = new Date(x.starts_at);
            var o = { timeZone: x.timezone || undefined };
            return {
              wd: d.toLocaleDateString('en-GB', Object.assign({ weekday: 'short' }, o)).toUpperCase(),
              n: d.toLocaleDateString('en-GB', Object.assign({ day: 'numeric' }, o)),
              m: d.toLocaleDateString('en-GB', Object.assign({ month: 'short' }, o)).toUpperCase(),
              t: d.toLocaleTimeString('en-GB', Object.assign({ hour: '2-digit', minute: '2-digit' }, o)),
              ymd: ymdLocal(d),
            };
          }
          function card(x, i) {
            var d = dayParts(x);
            var full = x.playing >= x.places;
            var pct = Math.min(100, Math.round((x.playing / Math.max(1, x.places)) * 100));
            var chips = ['<span class="g">' + x.playing + ' of ' + x.places + ' playing</span>'];
            if (full) chips.push('<span class="g">Full</span>');
            if (x.waiting) chips.push('<span>' + x.waiting + ' waiting</span>');
            if (x.no_reply) chips.push('<span class="y">' + x.no_reply + ' no reply</span>');
            if (x.price_each && x.unpaid) chips.push('<span class="o">' + sgPounds(x.price_each * x.unpaid) + ' to collect</span>');
            if (x.pitch_pence && !x.locked) chips.push('<span>' + sgPounds(x.pitch_pence) + ' pitch, split</span>');
            var tag = d.ymd === today ? 'TODAY' : '';
            return (
              '<a class="gl-card' +
              (i === 0 ? ' next' : '') +
              '" href="#/games/' +
              esc(x.id) +
              '">' +
              (tag ? '<span class="gl-tag">' + tag + '</span>' : '') +
              '<span class="gl-date"><small>' +
              esc(d.wd) +
              '</small><b>' +
              esc(d.n) +
              '</b><i>' +
              esc(d.m) +
              '</i></span><span class="grow"><b class="gl-t">' +
              esc(x.title) +
              '</b><small class="gl-s">' +
              esc([d.t, x.location, x.weekly ? 'weekly' : null].filter(Boolean).join(' · ')) +
              '</small><span class="gl-bar"><i style="width:' +
              pct +
              '%"></i></span><span class="gl-chips">' +
              chips.join('') +
              '</span></span><button type="button" class="gl-del" data-del="' +
              esc(x.id) +
              '" aria-label="Delete ' +
              esc(x.title) +
              '" title="Delete">' +
              BIN +
              '</button><span class="gl-ar">›</span></a>'
            );
          }
          function row(x) {
            var d = dayParts(x);
            var owed = x.price_each && x.unpaid ? x.price_each * x.unpaid : 0;
            return (
              '<a class="gl-row" href="#/games/' +
              esc(x.id) +
              '"><span class="gl-dd"><small>' +
              esc(d.wd) +
              '</small><b>' +
              esc(d.n) +
              '</b></span><span class="grow"><b>' +
              esc(x.title) +
              '</b><small>' +
              esc(d.m.charAt(0) + d.m.slice(1).toLowerCase()) +
              ' · ' +
              x.playing +
              ' played' +
              (x.price_each ? ' · ' + sgPounds(x.price_each) + ' each' : x.cost ? '' : ' · free') +
              '</small></span>' +
              (owed ? '<span class="gl-owed">' + sgPounds(owed) + ' owed</span>' : x.price_each ? '<span class="gl-paid">All paid</span>' : '') +
              '<button type="button" class="gl-del" data-del="' +
              esc(x.id) +
              '" aria-label="Delete ' +
              esc(x.title) +
              '" title="Delete">' +
              BIN +
              '</button><span class="gl-ar">›</span></a>'
            );
          }
          render(
            '<div class="gl"><div class="gl-head"><h1>Games</h1><a class="btn primary" href="#/games/new">+ New game</a></div>' +
              '<div class="gl-k">COMING UP</div>' +
              (coming.length
                ? coming.map(card).join('')
                : '<div class="gl-none">Nothing coming up. <a href="#/games/new">Start a game</a></div>') +
              (past.length
                ? '<div class="gl-k">PAST GAMES</div><div class="gl-past" id="gl-past">' +
                  past.map(row).join('') +
                  '</div>' +
                  (past.length >= 20 ? '<button type="button" class="gl-more" id="gl-more">Show older games</button>' : '')
                : '') +
              '</div>',
          );
          var all = coming.concat(past);
          function wireDelete() {
            $$('[data-del]').forEach(function (b) {
              b.onclick = function (e) {
                e.preventDefault();
                e.stopPropagation();
                var x = all.filter(function (y) {
                  return y.id === b.dataset.del;
                })[0];
                if (!x) return;
                deleteGame(x, function () {
                  var a = b.closest('a');
                  if (a) a.remove();
                });
              };
            });
          }
          wireDelete();
          var last = past.length ? past[past.length - 1].starts_at : null;
          if ($('#gl-more'))
            $('#gl-more').onclick = function () {
              var button = this;
              setBusy(button, true, 'Loading…');
              rpc('game_list', { p_past: true, p_before: last }).then(
                function (more) {
                  more = more || [];
                  $('#gl-past').insertAdjacentHTML('beforeend', more.map(row).join(''));
                  all = all.concat(more);
                  wireDelete();
                  if (more.length) last = more[more.length - 1].starts_at;
                  if (more.length < 20) button.remove();
                  else setBusy(button, false);
                },
                function (err) {
                  setBusy(button, false);
                  toast(friendly(err));
                },
              );
            };
        },
        function (err) {
          render(notice('error', esc(friendly(err))));
        },
      );
    }

    function loadGames(gameId) {
      loading();
      rpc('my_games').then(
        function (rows) {
          var mine = (rows || []).filter(function (g) {
            return g.is_organiser;
          });
          var id = gameId;
          if (!id) return screenGamesList();
          rpc('game_view', { p_game: id }).then(
            function (g) {
              if (!g || !g.is_organiser) {
                return render(notice('info', 'Only the person running this game can manage it here.'));
              }
              drawGame(g, mine);
            },
            function (err) {
              render(notice('error', esc(friendly(err))));
            },
          );
        },
        function (err) {
          render(notice('error', esc(friendly(err))));
        },
      );
    }

    // Straight after making a game: share the link (and, once, how to keep HQ
    // on the home screen like an app).
    function drawGameMade(g) {
      var link = 'https://daylihq.co.uk/g/?c=' + encodeURIComponent(g.code);
      // A cost, card payments on for them, Stripe not ready: offer it now.
      var price = g.pitch_pence ? null : cardPence(g.cost);
      var stripe = g.payments_on && !g.card_ready && (price || g.pitch_pence);
      var when = new Date(g.starts_at).toLocaleString('en-GB', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        hour: '2-digit',
        minute: '2-digit',
        timeZone: g.timezone || undefined,
      });
      var text =
        g.title +
        '\n' +
        when +
        (g.location ? '\n' + g.location : '') +
        (g.cost ? '\n' + g.cost : '') +
        '\n\n' +
        g.places +
        ' places, first come first served. Tap to say you’re in:\n' +
        link;
      var standalone = window.navigator.standalone || (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
      var tipSeen = false;
      try {
        tipSeen = !!localStorage.getItem('dayli_hq_a2hs');
      } catch (e) {
        tipSeen = true;
      }
      var iphone = /iPhone|iPad|iPod/.test(navigator.userAgent);
      render(
        '<div class="ng ng-made"><div class="ng-ok">' +
          TICK.replace('width="16" height="16"', 'width="40" height="40"') +
          '</div><h1>Game on</h1><p class="muted">' +
          esc(g.title + ' · ' + when) +
          (g.location ? '<br>' + esc(g.location) : '') +
          '</p>' +
          (g.payments_on && g.card_ready && g.pay_pence
            ? '<div class="ng-stripe ok"><b>✓ Card payments are on</b><span class="muted small">Players pay ' +
              sgPounds(g.pay_pence) +
              ' by card, Apple Pay or Google Pay from the link or in Dayli (the card fee is on them). You get ' +
              sgPounds(g.price_pence) +
              ' each, straight to your bank.</span></div>'
            : '') +
          (stripe
            ? '<div class="ng-stripe"><b>Let players pay you in Dayli</b><span class="muted small">' +
              (price ? 'They pay ' + sgPounds(price) + ' by card, Apple Pay or Google Pay from the link. ' : 'They pay by card, Apple Pay or Google Pay from the link. ') +
              (g.stripe_connected
                ? 'Stripe needs a few more details first.'
                : 'Set up Stripe once (about 5 minutes) and it’s on for every game you run. The money goes straight to your bank.') +
              '</span><button type="button" class="btn primary" id="ng-stripe">' +
              (g.stripe_connected ? 'Carry on with Stripe' : 'Set up card payments') +
              '</button></div>'
            : '') +
          '<div class="ng-lbl" style="text-align:left">Send this to your group</div><div class="ng-link-box"><span>' +
          esc(link.replace(/^https:\/\//, '')) +
          '</span><button type="button" id="ng-copy">Copy</button></div>' +
          '<a class="btn ng-go ng-wa" target="_blank" rel="noopener" href="https://wa.me/?text=' +
          encodeURIComponent(text) +
          '">Share on WhatsApp</a><a class="btn ng-go" href="#/games/' +
          esc(g.id) +
          '">Open the game</a><p class="muted small">You’re in place 1. People take the rest with the link.</p>' +
          (!standalone && !tipSeen && iphone
            ? '<div class="ng-tip" id="ng-tip"><b>Keep HQ on your home screen</b><div>Opens full screen like an app. No download.</div><ol><li>Tap <b>Share</b> in Safari</li><li>Tap <b>Add to Home Screen</b></li><li>Tap <b>Add</b></li></ol><button type="button" class="btn" id="ng-tip-ok">Got it</button></div>'
            : '') +
          '</div>',
      );
      if ($('#ng-stripe'))
        $('#ng-stripe').onclick = function () {
          var button = this;
          setBusy(button, true, 'Opening Stripe…');
          invoke('game-pay', { action: 'connect', game_id: g.id, back: 'hq' }).then(
            function (r) {
              if (r && r.url) location.href = r.url;
              else setBusy(button, false);
            },
            function (err) {
              setBusy(button, false);
              toast(friendly(err));
            },
          );
        };
      $('#ng-copy').onclick = function () {
        (navigator.clipboard ? navigator.clipboard.writeText(link) : Promise.reject()).then(
          function () {
            toast('Link copied');
          },
          function () {
            window.prompt('Copy this link:', link);
          },
        );
      };
      if ($('#ng-tip-ok'))
        $('#ng-tip-ok').onclick = function () {
          try {
            localStorage.setItem('dayli_hq_a2hs', '1');
          } catch (e) {
            /* private mode */
          }
          $('#ng-tip').remove();
        };
    }

    // A game: Invites (playing, no reply, can't play), the Team sheet (the
    // pitch) and Payments, with Share always there. Settings (places, sides,
    // card payments) sit behind the gear.
    var gameTab = 'invites';

    var gameTabFor = null;

    // A short list of things to do with someone.
    function sgActions(title, items) {
      var s = sgSheet(
        '<div class="gs-acts"><p class="muted small">' +
          esc(title) +
          '</p>' +
          items
            .map(function (x, i) {
              return '<button type="button" class="gs-act' + (x[2] ? ' red' : '') + '" data-i="' + i + '">' + esc(x[0]) + '</button>';
            })
            .join('') +
          '<button type="button" class="gs-act cancel" data-i="-1">Cancel</button></div>',
        'gs-small',
      );
      $$('[data-i]', s.el).forEach(function (b) {
        b.onclick = function () {
          s.close();
          var it = items[Number(b.dataset.i)];
          if (it) it[1]();
        };
      });
    }

    function drawGame(g, mine) {
      if (gameTabFor !== g.id) {
        gameTabFor = g.id;
        // A played game opens on the Team sheet, where the score goes.
        gameTab = g.ends_at && new Date(g.ends_at) < new Date() ? 'teams' : 'invites';
      }
      var players = g.players || [];
      var inn = players.filter(function (p) {
        return p.status === 'in';
      });
      var waiting = players.filter(function (p) {
        return p.status === 'waiting';
      });
      var invites = g.invites || [];
      var noReply = invites.filter(function (p) {
        return p.status === 'invited';
      });
      var cant = invites.filter(function (p) {
        return p.status === 'no';
      });
      var places = g.places;
      var bibs = g.bibs && g.bibs < places ? g.bibs : Math.floor(places / 2);
      // Each person's price: their share of the pitch when it's split.
      var price = g.pitch_pence ? g.share_pence : g.price_pence || sgPrice(g.cost);
      var link = 'https://daylihq.co.uk/g/?c=' + encodeURIComponent(g.code);
      var when = new Date(g.starts_at).toLocaleDateString('en-GB', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        timeZone: g.timezone || undefined,
      });
      var at = new Date(g.starts_at).toLocaleTimeString('en-GB', {
        hour: '2-digit',
        minute: '2-digit',
        timeZone: g.timezone || undefined,
      });

      // Sides: whoever has none yet goes into a free spot (bibs first).
      var side = {};
      var placed = 0;
      inn.forEach(function (p) {
        side[p.id] = p.side || null;
      });
      inn.forEach(function (p) {
        if (side[p.id]) return;
        var nb = inn.filter(function (x) {
          return side[x.id] === 'bibs';
        }).length;
        side[p.id] = nb < bibs ? 'bibs' : 'colours';
        placed++;
      });
      var dirty = placed > 0;
      var undoSide = null;
      // Where each player stands in their half: {place_id: spot number}. Saved
      // with the teams; loaded once (game_spots) and kept while you move people.
      var spot = g.spots || {};
      var undoSpot = null;
      if (!g.spots && g.is_organiser !== false)
        rpc('game_spots', { p_game: g.id }).then(
          function (sp) {
            g.spots = sp || {};
            if (undoSpot) return; // they've already moved someone
            spot = Object.assign({}, g.spots);
            if (gameTab === 'teams') draw();
          },
          function () {
            g.spots = {};
          },
        );
      var chosen = null; // 'fair' or 'random' once Dayli has chosen
      var played = g.ends_at && new Date(g.ends_at) < new Date();

      function refreshGame() {
        rpc('game_view', { p_game: g.id }).then(
          function (ng) {
            if (!ng) return loadGames(g.id);
            var y = window.scrollY;
            drawGame(ng, mine);
            window.scrollTo(0, y);
          },
          function () {
            loadGames(g.id);
          },
        );
      }
      function move(p, to, done) {
        rpc('game_move', { p_place: p.id, p_to: to }).then(
          function () {
            if (done) toast(done);
            refreshGame();
          },
          function (err) {
            toast(friendly(err));
          },
        );
      }
      function refund(placeId, name, amount) {
        if (!confirm('Give ' + name + ' all ' + sgPounds(amount) + ' back? It reaches their card in 5 to 10 days.')) return;
        invoke('game-pay', { action: 'refund', place_id: placeId }).then(
          function () {
            toast(name + ' refunded');
            refreshGame();
          },
          function (err) {
            toast(friendly(err));
          },
        );
      }
      function share() {
        var text =
          g.title +
          ', ' +
          when +
          ' ' +
          at +
          (g.location ? ' at ' + g.location : '') +
          (price ? ', ' + sgPounds(price) + ' each' : '') +
          '. Tap to say if you’re in: ' +
          link;
        if (navigator.share && /Mobi|Android|iPhone|iPad/.test(navigator.userAgent)) {
          navigator.share({ text: text }).catch(function () {
            return null;
          });
          return;
        }
        window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank', 'noopener');
      }

      // --- the three tabs ---
      function item(p, sub) {
        return (
          '<button type="button" class="gi-it" data-who="' +
          esc(p.id) +
          '">' +
          sgAvatar(p, 24) +
          '<span><b>' +
          esc(sgFirst(p.name)) +
          '</b>' +
          (sub ? '<small>' + esc(sub) + '</small>' : '') +
          '</span></button>'
        );
      }
      function col(cls, label, n, body, foot) {
        return (
          '<div class="gi-col ' +
          cls +
          '"><div class="gi-h"><b>' +
          n +
          '</b>' +
          label +
          '</div><div class="gi-body">' +
          (body || '<p class="gi-empty">Nobody yet</p>') +
          '</div>' +
          (foot || '') +
          '</div>'
        );
      }
      function tabInvites() {
        var pct = Math.min(100, Math.round((inn.length / places) * 100));
        var full = inn.length >= places;
        return (
          '<div class="gi-top"><div class="grow"><b>' +
          inn.length +
          ' of ' +
          places +
          ' playing</b><div class="gi-bar"><i style="width:' +
          pct +
          '%"></i></div></div><button type="button" class="btn gi-add" id="gi-add">+ Add players</button></div>' +
          '<div class="gi-cols">' +
          col(
            'yes',
            'PLAYING',
            inn.length,
            inn
              .map(function (p) {
                return item(p, p.user_id && p.user_id === g.organiser_id ? 'You' : '');
              })
              .join('') +
              (waiting.length
                ? '<div class="gi-wl"><b>Waiting list · ' +
                  waiting.length +
                  '</b>' +
                  waiting
                    .map(function (p) {
                      return item(p, 'said yes ' + sgAgo(p.at));
                    })
                    .join('') +
                  '</div>'
                : ''),
            full && !waiting.length ? '<p class="gi-foot muted">Full</p>' : '',
          ) +
          col(
            'pend',
            'NO REPLY',
            noReply.length,
            noReply
              .map(function (p) {
                return item(p, p.guest ? 'WhatsApp' : 'Asked ' + sgAgo(p.at));
              })
              .join(''),
            noReply.some(function (p) {
              return !p.guest;
            })
              ? '<button type="button" class="gi-foot act" id="gi-nudge">Nudge all</button>'
              : '',
          ) +
          col(
            'no',
            'CAN’T PLAY',
            cant.length,
            cant
              .map(function (p) {
                return item(p, sgAgo(p.at));
              })
              .join(''),
          ) +
          '</div><p class="muted small gi-help">Tap someone to move them. People who say yes on the link join your regulars.</p>'
        );
      }
      function tabTeams() {
        function half(top) {
          var which = top ? 'bibs' : 'colours';
          var mine2 = inn.filter(function (p) {
            return side[p.id] === which;
          });
          var cap = Math.max(top ? bibs : places - bibs, mine2.length);
          var spots = sgHalf(cap, top);
          // Each player in their own spot if it's free; the rest fill the gaps.
          var at = new Array(cap);
          var rest = [];
          mine2.forEach(function (p) {
            var k = spot[p.id];
            if (typeof k === 'number' && k >= 0 && k < cap && !at[k]) at[k] = p;
            else rest.push(p);
          });
          rest.forEach(function (p) {
            for (var k = 0; k < cap; k++)
              if (!at[k]) {
                at[k] = p;
                break;
              }
          });
          at.forEach(function (p, k) {
            if (p) spot[p.id] = k;
          });
          return spots
            .map(function (s, i) {
              var p = at[i];
              var pos = 'left:' + s.x.toFixed(1) + '%;top:' + s.y.toFixed(1) + '%';
              var drop = ' data-side="' + which + '" data-i="' + i + '"';
              if (!p) return '<div class="sg-free"' + drop + ' style="' + pos + '">+</div>';
              return (
                '<button type="button" class="sg-pp' +
                (top ? ' b' : '') +
                '" data-p="' +
                esc(p.id) +
                '"' +
                drop +
                ' style="' +
                pos +
                '">' +
                sgAvatar(p, 38) +
                '<b>' +
                esc(sgShort(p.name)) +
                '</b>' +
                (p.paid || !price ? '' : '<i class="sg-owe">' + sgPounds(price) + '</i>') +
                '</button>'
              );
            })
            .join('');
        }
        var nb = inn.filter(function (p) {
          return side[p.id] === 'bibs';
        }).length;
        var scoreCard = !played
          ? ''
          : g.score_bibs != null
            ? '<div class="gt-score done"><span class="grow">Final score <b>Bibs ' +
              g.score_bibs +
              ' – ' +
              g.score_colours +
              ' Colours</b></span><button type="button" class="linkish" id="gt-score">Change</button></div>'
            : inn.length > 1
              ? '<div class="gt-score"><span class="grow"><b>How did it finish?</b><small>Dayli uses the score to make the next teams fair.</small></span><button type="button" class="btn primary" id="gt-score">Add the score</button></div>'
              : '';
        var dayliCard = played
          ? ''
          : chosen
          ? '<div class="gt-chosen"><span class="gt-spark">✦</span><span class="grow">' +
            (chosen === 'fair' ? 'Fair teams chosen from past results' : 'Teams split at random: save the score after games and Dayli makes them fairer') +
            '</span><button type="button" class="linkish" id="gt-again">Again</button></div>'
          : '<div class="gt-dayli"><span class="gt-spark big">✦</span><span class="grow"><b>Let Dayli choose the teams</b><small>Dayli looks at everyone’s past results and splits them into two even sides.</small></span></div>' +
            '<button type="button" class="btn primary gt-choose" id="gt-choose"' +
            (inn.length < 2 ? ' disabled' : '') +
            '>✦ Choose fair teams</button>';
        return (
          scoreCard +
          dayliCard +
          sgCourt(g.sport) +
          '<span class="sg-sl" style="top:10px">BIBS · ' +
          nb +
          ' of ' +
          bibs +
          '</span><span class="sg-sl" style="bottom:10px">COLOURS · ' +
          (inn.length - nb) +
          ' of ' +
          (places - bibs) +
          '</span>' +
          half(true) +
          half(false) +
          '</div><p class="muted small gt-help">' +
          (inn.length ? 'Drag a player to another spot or the other team, or tap to swap sides. ' : 'When people say yes they take a spot here. ') +
          (dirty ? '<b class="ink">Save the teams so everyone sees them.</b>' : g.sides_set ? 'Everyone sees these teams.' : '') +
          '</p><div class="gt-btns">' +
          (undoSide ? '<button type="button" class="btn" id="gt-undo">Undo</button>' : '') +
          '<button type="button" class="btn primary" id="gt-save"' +
          (dirty ? '' : ' disabled') +
          '>' +
          (g.sides_set ? 'Save the teams' : 'Save and show the teams') +
          '</button></div><button type="button" class="gt-mix" id="gt-mix">⇄ Mix them up at random</button>'
        );
      }
      function tabPay() {
        var paid = inn.filter(function (p) {
          return p.paid;
        });
        var owing = inn.filter(function (p) {
          return !p.paid;
        });
        var pct = inn.length ? Math.round((paid.length / inn.length) * 100) : 0;
        var left = g.left_paid || [];
        var lock = !g.pitch_pence
          ? ''
          : g.locked_at
            ? '<div class="gp-lock on"><span class="grow"><b>Price locked at ' +
              sgPounds(price) +
              ' each</b><small>' +
              (g.pay_pence ? 'Players can pay it by card on the link. ' : '') +
              'What each player owes from now on.</small></span><button type="button" class="btn" id="gp-unlock">Unlock</button></div>'
            : '<div class="gp-lock"><span class="grow"><b>' +
              sgPounds(price) +
              ' each with ' +
              Math.max(1, inn.length) +
              ' playing</b><small>It changes as people say yes. It locks by itself after the game, or lock it now.</small></span><button type="button" class="btn primary" id="gp-lock">Lock the price</button></div>';
        return (
          lock +
          '<div class="gi-top"><div class="grow"><b>' +
          (g.pitch_pence
            ? sgPounds(price * paid.length) + ' of the ' + sgPounds(g.pitch_pence) + ' pitch paid'
            : price
              ? sgPounds(price * paid.length) + ' of ' + sgPounds(price * inn.length) + ' paid'
              : paid.length + ' of ' + inn.length + ' paid') +
          '</b><div class="gi-bar"><i style="width:' +
          pct +
          '%"></i></div></div></div>' +
          '<div class="gi-cols two">' +
          col(
            'yes',
            'PAID',
            paid.length,
            paid
              .map(function (p) {
                if (p.paid !== 'card') return item(p, 'Cash');
                // Paid by card: Refund right there, next to the name.
                var amount = g.pay_pence || price;
                return (
                  '<div class="gi-it gi-rfrow"><button type="button" class="gi-rfmain" data-who="' +
                  esc(p.id) +
                  '">' +
                  sgAvatar(p, 24) +
                  '<span><b>' +
                  esc(sgFirst(p.name)) +
                  '</b><small>Card' +
                  (amount ? ' · ' + sgPounds(amount) : '') +
                  '</small></span></button><button type="button" class="gi-rf" data-refund="' +
                  esc(p.id) +
                  '" data-name="' +
                  esc(p.name) +
                  '" data-amount="' +
                  Number(amount || 0) +
                  '">Refund</button></div>'
                );
              })
              .join('') +
              (left.length
                ? '<div class="gi-wl"><b>Left after paying</b>' +
                  left
                    .map(function (p) {
                      return (
                        '<button type="button" class="gi-it" data-refund="' +
                        esc(p.id) +
                        '" data-name="' +
                        esc(p.name) +
                        '" data-amount="' +
                        Number(p.amount_pence) +
                        '">' +
                        sgAvatar(p, 24) +
                        '<span><b>' +
                        esc(sgFirst(p.name)) +
                        '</b><small>Tap to refund ' +
                        sgPounds(p.amount_pence) +
                        '</small></span></button>'
                      );
                    })
                    .join('') +
                  '</div>'
                : ''),
          ) +
          col(
            'owe',
            'NOT PAID',
            owing.length,
            owing
              .map(function (p) {
                return item(p, price ? sgPounds(price) : '');
              })
              .join(''),
            owing.length ? '<button type="button" class="gi-foot act" id="gp-remind">Remind them</button>' : '',
          ) +
          '</div><p class="muted small gi-help">Tap a name to mark them paid or not paid. Card payments come in by themselves.' +
          (g.payments_on && !g.price_pence ? ' <button type="button" class="linkish" id="gp-card">Take card payments</button>' : '') +
          '</p>'
        );
      }

      function draw() {
        var tabs = [
          ['invites', 'Invites', ICON.squad],
          ['teams', 'Team sheet', ICON.ball],
          ['pay', 'Payments', '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M3 10h18M7 15h3"/>'],
          ['chat', 'Chat', '<path d="M4 5h16v11H8l-4 4z"/>'],
        ];
        render(
          '<div class="gm">' +
            '<div class="gm-head"><div class="grow">' +
            '<a class="gm-back" href="#/games">‹ Games</a>' +
            '<h1>' +
            esc(g.title) +
            '</h1><div class="muted gm-meta">' +
            esc([when, at, g.location, g.cost ? (g.pitch_pence ? g.cost : g.cost + ' each') : null].filter(Boolean).join(' · ')) +
            '</div></div><div class="gm-tools"><a class="gm-tool" href="#/games/new" title="New game" aria-label="New game">+</a><button type="button" class="gm-tool" id="gm-gear" title="Settings" aria-label="Settings"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z"/></svg></button></div></div>' +
            '<nav class="gm-tabs">' +
            tabs
              .map(function (t) {
                return (
                  '<button type="button" class="' +
                  (gameTab === t[0] ? 'on' : '') +
                  '" data-tab="' +
                  t[0] +
                  '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">' +
                  t[2] +
                  '</svg><span>' +
                  t[1] +
                  '</span></button>'
                );
              })
              .join('') +
            '<button type="button" class="share" id="gm-share"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 00-8.6 15.1L2 22l5-1.3A10 10 0 1012 2zm5.3 14.2c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .2-3.3-.7-2.8-1.1-4.5-4-4.7-4.2-.1-.2-1.1-1.5-1.1-2.8s.7-2 1-2.3c.2-.3.5-.3.7-.3h.5c.2 0 .4 0 .6.5l.8 2c.1.2.1.3 0 .5l-.4.5-.3.4c-.1.1-.2.3-.1.5.5.8 1 1.4 1.7 2 .8.7 1.5.9 1.7 1 .2.1.4.1.5-.1l.8-.9c.2-.2.3-.2.5-.1l1.9.9c.3.1.4.2.5.3 0 .2 0 .7-.2 1.3z"/></svg><span>Share</span></button></nav>' +
            '<div class="gm-body">' +
            (gameTab === 'teams' ? tabTeams() : gameTab === 'pay' ? tabPay() : gameTab === 'chat' ? '<div class="card pl-card" id="gm-chat"></div>' : tabInvites()) +
            '</div></div>',
        );
        wire();
        if (gameTab === 'chat') chatBox(g.code, $('#gm-chat'));
        else stopChat();
      }

      function find(id) {
        return players.concat(invites).filter(function (x) {
          return x.id === id;
        })[0];
      }
      function whoMenu(p) {
        var first = sgFirst(p.name);
        var me = p.user_id && p.user_id === g.organiser_id;
        if (p.status === 'in') {
          var acts = [
            [me ? 'I can’t play' : first + ' can’t play', function () { move(p, 'no', p.name + ' can’t play'); }],
            ['Take ' + (me ? 'me' : first) + ' out of the game', function () { move(p, 'out', p.name + ' is out'); }, true],
          ];
          if (p.paid === 'card' && !me)
            acts.splice(1, 0, ['Refund ' + first + (g.pay_pence ? ' ' + sgPounds(g.pay_pence) : ''), function () { refund(p.id, p.name, g.pay_pence || price); }]);
          return sgActions(p.name + ' · playing', acts);
        }
        if (p.status === 'waiting') {
          var full = inn.length >= places;
          var n = inn.length + 1;
          var b2 = Math.min(bibs, n - 1);
          return sgActions(p.name + ' · on the waiting list', [
            ['Put ' + first + ' in' + (full ? ' (makes it ' + Math.max(b2, n - b2) + ' v ' + Math.min(b2, n - b2) + ')' : ''), function () { move(p, 'in', first + ' is playing'); }],
            ['Take ' + first + ' off the list', function () { move(p, 'out'); }, true],
          ]);
        }
        if (p.status === 'invited') {
          return sgActions(p.name + ' · no reply yet', [
            [first + ' is playing', function () { move(p, 'in', first + ' is playing'); }],
            [first + ' can’t play', function () { move(p, 'no'); }],
            ['Remove the invite', function () { move(p, 'out'); }, true],
          ]);
        }
        return sgActions(p.name + ' · can’t play', [
          [first + ' is playing after all', function () { move(p, 'in', first + ' is playing'); }],
          ['Remove from the list', function () { move(p, 'out'); }, true],
        ]);
      }
      function payMenu(p) {
        if (p.paid === 'card') return refund(p.id, p.name, g.pay_pence || price);
        var to = p.paid ? null : 'cash';
        if (!to && !confirm('Mark ' + p.name + ' as not paid?')) return;
        p.paid = to;
        draw();
        rpc('game_mark_paid', { p_place: p.id, p_paid: to }).then(null, function (err) {
          p.paid = to ? null : 'cash';
          draw();
          toast(friendly(err));
        });
      }

      function wire() {
        $$('[data-tab]').forEach(function (b) {
          b.onclick = function () {
            gameTab = b.dataset.tab;
            draw();
            window.scrollTo(0, 0);
          };
        });
        $('#gm-share').onclick = share;
        $('#gm-gear').onclick = settings;
        $$('[data-who]').forEach(function (b) {
          b.onclick = function () {
            var p = find(b.dataset.who);
            if (!p) return;
            if (gameTab === 'pay') return payMenu(p);
            whoMenu(p);
          };
        });
        $$('[data-refund]').forEach(function (b) {
          b.onclick = function () {
            refund(b.dataset.refund, b.dataset.name, Number(b.dataset.amount));
          };
        });
        if ($('#gi-add')) $('#gi-add').onclick = addPlayers;
        if ($('#gi-nudge'))
          $('#gi-nudge').onclick = function () {
            var button = this;
            setBusy(button, true, 'Nudging…');
            rpc('game_nudge', { p_game: g.id }).then(
              function (n) {
                setBusy(button, false);
                toast(n ? 'Nudged ' + n + ' on Dayli' + (noReply.some(function (p) { return p.guest; }) ? '. Share the link for the rest.' : '') : 'Nobody to nudge on Dayli. Share the link instead.');
              },
              function (err) {
                setBusy(button, false);
                toast(String(err && err.message).indexOf('rate_limited') >= 0 ? 'You nudged them recently. Try again in a few hours.' : friendly(err));
              },
            );
          };
        $$('.sg-pp[data-p]').forEach(function (el) {
          el.onclick = function () {
            if (el.dataset.dragged) return; // the end of a drag, not a tap
            var id = el.dataset.p;
            keepUndo();
            side[id] = side[id] === 'bibs' ? 'colours' : 'bibs';
            delete spot[id];
            dirty = true;
            draw();
          };
          dragPlayer(el);
        });
        // Drag a player (mouse or finger) onto a spot: an empty one, or
        // someone else's (they swap). Either team.
        function dragPlayer(el) {
          el.onpointerdown = function (e) {
            if (e.button) return;
            var sx = e.clientX;
            var sy = e.clientY;
            var ghost = null;
            var over = null;
            function target(x, y) {
              if (ghost) ghost.style.display = 'none';
              var t = document.elementFromPoint(x, y);
              if (ghost) ghost.style.display = '';
              t = t && t.closest ? t.closest('[data-side][data-i]') : null;
              return t && t !== el ? t : null;
            }
            function move(ev) {
              if (!ghost) {
                if (Math.abs(ev.clientX - sx) + Math.abs(ev.clientY - sy) < 8) return;
                ghost = el.cloneNode(true);
                ghost.className += ' sg-ghost';
                ghost.removeAttribute('style');
                document.body.appendChild(ghost);
                el.classList.add('sg-lift');
              }
              ev.preventDefault();
              ghost.style.left = ev.clientX + 'px';
              ghost.style.top = ev.clientY + 'px';
              // Near the top or bottom of the screen: scroll, to reach the other half.
              if (ev.clientY > window.innerHeight - 50) window.scrollBy(0, 14);
              else if (ev.clientY < 50) window.scrollBy(0, -14);
              var t = target(ev.clientX, ev.clientY);
              if (t !== over) {
                if (over) over.classList.remove('sg-over');
                over = t;
                if (over) over.classList.add('sg-over');
              }
            }
            function up(ev) {
              document.removeEventListener('pointermove', move);
              document.removeEventListener('pointerup', up);
              document.removeEventListener('pointercancel', up);
              if (!ghost) return; // a tap: the click handler swaps sides
              ghost.remove();
              el.classList.remove('sg-lift');
              el.dataset.dragged = '1';
              setTimeout(function () {
                delete el.dataset.dragged;
              }, 50);
              var t = ev.type === 'pointerup' ? target(ev.clientX, ev.clientY) : null;
              if (over) over.classList.remove('sg-over');
              if (!t) return;
              var id = el.dataset.p;
              var toSide = t.dataset.side;
              var toSpot = Number(t.dataset.i);
              var other = t.dataset.p;
              keepUndo();
              if (other) {
                // Swap places with whoever is there.
                side[other] = side[id];
                spot[other] = spot[id];
              }
              side[id] = toSide;
              spot[id] = toSpot;
              dirty = true;
              draw();
            }
            document.addEventListener('pointermove', move, { passive: false });
            document.addEventListener('pointerup', up);
            document.addEventListener('pointercancel', up);
          };
        }
        function saveSides() {
          return rpc('game_set_sides', { p_game: g.id, p_sides: side }).then(function () {
            g.spots = Object.assign({}, spot);
            return rpc('game_set_spots', { p_game: g.id, p_spots: spot });
          });
        }
        function keepUndo() {
          undoSide = Object.assign({}, side);
          undoSpot = Object.assign({}, spot);
        }
        function randomSplit() {
          spot = {};
          var ids = inn
            .map(function (p) {
              return p.id;
            })
            .sort(function () {
              return Math.random() - 0.5;
            });
          var nb = Math.round((ids.length * bibs) / places);
          ids.forEach(function (id, i) {
            side[id] = i < nb ? 'bibs' : 'colours';
          });
        }
        // Two sides whose average ratings are as close as possible: many
        // shuffled snake drafts, each improved by swapping pairs; then one of
        // the best at random (so Again gives another fair split).
        function fairSplit(ratings) {
          spot = {};
          var ids = inn.map(function (p) {
            return p.id;
          });
          var nb = Math.round((ids.length * bibs) / places);
          var r = function (id) {
            return Number(ratings[id]) || 1000;
          };
          function gap(b, c) {
            var sb = 0;
            var sc = 0;
            b.forEach(function (id) {
              sb += r(id);
            });
            c.forEach(function (id) {
              sc += r(id);
            });
            return Math.abs(sb / Math.max(1, b.length) - sc / Math.max(1, c.length));
          }
          var tries = [];
          for (var t = 0; t < 40; t++) {
            var order = ids.slice().sort(function (x, y) {
              return r(y) + Math.random() * 30 - (r(x) + Math.random() * 30);
            });
            var b = [];
            var c = [];
            order.forEach(function (id, i) {
              var toB = Math.floor(i / 2) % 2 === 0 ? i % 2 === 0 : i % 2 === 1;
              if ((toB && b.length < nb) || c.length >= ids.length - nb) b.push(id);
              else c.push(id);
            });
            for (var round = 0, better = true; better && round < 20; round++) {
              better = false;
              for (var i = 0; i < b.length; i++) {
                for (var j = 0; j < c.length; j++) {
                  var nb2 = b.slice();
                  var nc2 = c.slice();
                  nb2[i] = c[j];
                  nc2[j] = b[i];
                  if (gap(nb2, nc2) + 0.01 < gap(b, c)) {
                    b = nb2;
                    c = nc2;
                    better = true;
                  }
                }
              }
            }
            tries.push({ b: b, c: c, gap: gap(b, c) });
          }
          tries.sort(function (x, y) {
            return x.gap - y.gap;
          });
          var good = tries.filter(function (x) {
            return x.gap <= tries[0].gap + 4;
          });
          var pick = good[Math.floor(Math.random() * good.length)];
          pick.b.forEach(function (id) {
            side[id] = 'bibs';
          });
          pick.c.forEach(function (id) {
            side[id] = 'colours';
          });
        }
        function choose(button) {
          if (button) setBusy(button, true, 'Choosing…');
          rpc('game_ratings', { p_game: g.id }).then(
            function (res) {
              keepUndo();
              if (res && res.scored) {
                fairSplit(res.ratings || {});
                chosen = 'fair';
              } else {
                randomSplit();
                chosen = 'random';
              }
              dirty = true;
              draw();
            },
            function (err) {
              if (button) setBusy(button, false);
              toast(friendly(err));
            },
          );
        }
        if ($('#gt-choose'))
          $('#gt-choose').onclick = function () {
            choose(this);
          };
        if ($('#gt-again'))
          $('#gt-again').onclick = function () {
            choose(null);
          };
        if ($('#gt-undo'))
          $('#gt-undo').onclick = function () {
            side = undoSide;
            undoSide = null;
            if (undoSpot) spot = undoSpot;
            undoSpot = null;
            chosen = null;
            draw();
          };
        if ($('#gt-mix'))
          $('#gt-mix').onclick = function () {
            keepUndo();
            randomSplit();
            chosen = null;
            dirty = true;
            draw();
          };
        if ($('#gt-score'))
          $('#gt-score').onclick = function () {
            var sb = g.score_bibs != null ? g.score_bibs : 0;
            var sc = g.score_colours != null ? g.score_colours : 0;
            var sh = sgSheet(
              '<div class="gs-head"><b>How did it finish?</b><button type="button" class="linkish" data-close>Close</button></div>' +
                '<p class="muted small" style="margin:0 0 8px">Dayli uses the score to make the next teams fair.</p>' +
                '<div class="gt-sc"><div class="b"><small>BIBS</small><span><button type="button" data-s="b" data-d="-1">−</button><b id="gt-sb">' +
                sb +
                '</b><button type="button" data-s="b" data-d="1">+</button></span></div><i>v</i><div class="c"><small>COLOURS</small><span><button type="button" data-s="c" data-d="-1">−</button><b id="gt-sc">' +
                sc +
                '</b><button type="button" data-s="c" data-d="1">+</button></span></div></div>' +
                '<button type="button" class="btn primary gs-wide" id="gt-ssave">Save the score</button>' +
                (g.score_bibs != null ? '<button type="button" class="btn gs-wide" id="gt-sclear">Remove the score</button>' : ''),
              'gs-small',
            );
            $('[data-close]', sh.el).onclick = sh.close;
            $$('[data-s]', sh.el).forEach(function (b) {
              b.onclick = function () {
                if (b.dataset.s === 'b') sb = Math.max(0, Math.min(99, sb + Number(b.dataset.d)));
                else sc = Math.max(0, Math.min(99, sc + Number(b.dataset.d)));
                $('#gt-sb', sh.el).textContent = sb;
                $('#gt-sc', sh.el).textContent = sc;
              };
            });
            function saveScore(x, y, button) {
              setBusy(button, true);
              // The teams on the pitch are the ones the score is for.
              (g.sides_set && !dirty ? Promise.resolve() : saveSides())
                .then(function () {
                  return rpc('game_set_score', { p_game: g.id, p_bibs: x, p_colours: y });
                })
                .then(
                function () {
                  sh.close();
                  toast(x === null ? 'Score removed' : 'Score saved: Bibs ' + x + ' – ' + y + ' Colours');
                  refreshGame();
                },
                function (err) {
                  setBusy(button, false);
                  toast(friendly(err));
                },
              );
            }
            $('#gt-ssave', sh.el).onclick = function () {
              saveScore(sb, sc, this);
            };
            if ($('#gt-sclear', sh.el))
              $('#gt-sclear', sh.el).onclick = function () {
                saveScore(null, null, this);
              };
          };
        if ($('#gt-save'))
          $('#gt-save').onclick = function () {
            var button = this;
            setBusy(button, true);
            saveSides().then(
              function () {
                toast('Teams saved. Everyone sees them in Dayli.');
                refreshGame();
              },
              function (err) {
                setBusy(button, false);
                toast(friendly(err));
              },
            );
          };
        if ($('#gp-remind'))
          $('#gp-remind').onclick = function () {
            var owe = inn
              .filter(function (p) {
                return !p.paid;
              })
              .map(function (p) {
                return sgFirst(p.name);
              });
            var text =
              g.title +
              ' (' +
              when +
              ')' +
              (price ? ': ' + sgPounds(price) + ' each' : '') +
              '. Still to pay: ' +
              owe.join(', ') +
              (g.pay_pence ? '. Pay by card here: ' + link : '') +
              '. Thanks!';
            window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank', 'noopener');
          };
        if ($('#gp-card')) $('#gp-card').onclick = settings;
        function lockPrice(on, button) {
          setBusy(button, true);
          rpc('game_lock_price', { p_game: g.id, p_lock: on }).then(
            function () {
              toast(on ? 'Price locked at ' + sgPounds(price) + ' each' : 'Unlocked: the share follows the numbers again');
              refreshGame();
            },
            function (err) {
              setBusy(button, false);
              toast(
                String(err && err.message).indexOf('paid_by_card') >= 0
                  ? 'Someone has paid by card at this price, so it stays locked.'
                  : friendly(err),
              );
            },
          );
        }
        if ($('#gp-lock'))
          $('#gp-lock').onclick = function () {
            if (!confirm('Lock the price at ' + sgPounds(price) + ' each? It won’t change if more people say yes.')) return;
            lockPrice(true, this);
          };
        if ($('#gp-unlock'))
          $('#gp-unlock').onclick = function () {
            lockPrice(false, this);
          };
      }

      // --- Add players: your regulars to invite, or a new name straight in ---
      function addPlayers() {
        var s = sgSheet(
          '<div class="gs-head"><b>Add players</b><button type="button" class="linkish" data-close>Close</button></div>' +
            '<input type="text" id="ga-q" class="ng-inp" maxlength="40" placeholder="Search, or type a new name" autocomplete="off" />' +
            '<div id="ga-new"></div><div class="gs-head small"><span class="muted">YOUR REGULARS</span><button type="button" class="linkish" id="ga-all" hidden>Select all</button></div>' +
            '<div class="ga-list" id="ga-list"><div class="loading-screen small"><img class="spin-mark" src="../img/logo.svg" alt="" /></div></div>' +
            '<button type="button" class="btn primary ga-go" id="ga-go" disabled>Invite</button>' +
            '<p class="muted small ga-note">Dayli users get a notification. Anyone else: tap Share and send the link to your group.</p>',
          'gs-tall',
        );
        var regs = [];
        var picked = {};
        var q = '';
        function key(r) {
          return r.user_id || 'n:' + String(r.name).toLowerCase();
        }
        function list() {
          var shown = regs.filter(function (r) {
            return !q || String(r.name).toLowerCase().indexOf(q.toLowerCase()) >= 0;
          });
          $('#ga-list', s.el).innerHTML = shown.length
            ? shown
                .map(function (r) {
                  var k = key(r);
                  return (
                    '<button type="button" class="ga-row' +
                    (picked[k] ? ' on' : '') +
                    '" data-k="' +
                    esc(k) +
                    '"><span class="ga-ck"></span>' +
                    sgAvatar({ id: k, name: r.name, avatar_url: r.avatar_url }, 34) +
                    '<span class="grow"><b>' +
                    esc(r.name) +
                    '</b><small>' +
                    (r.played ? 'Played ' + r.played + (r.played === 1 ? ' time' : ' times') : 'New regular') +
                    '</small></span><em class="' +
                    (r.user_id ? 'app' : '') +
                    '">' +
                    (r.user_id ? 'Dayli' : 'WhatsApp') +
                    '</em></button>'
                  );
                })
                .join('')
            : '<p class="muted small">' +
              (regs.length ? 'No regular called that.' : 'No regulars yet. Everyone who plays in your games (or says yes on the link) joins this list.') +
              '</p>';
          var exact = regs.some(function (r) {
            return String(r.name).toLowerCase() === q.trim().toLowerCase();
          });
          $('#ga-new', s.el).innerHTML =
            q.trim().length > 1 && !exact
              ? '<button type="button" class="ga-newbtn" id="ga-name">+ Add “' + esc(q.trim()) + '” to Playing</button>'
              : '';
          var n = Object.keys(picked).length;
          $('#ga-go', s.el).disabled = !n;
          $('#ga-go', s.el).textContent = n ? 'Invite ' + n + (n === 1 ? ' player' : ' players') : 'Invite';
          $('#ga-all', s.el).hidden = !regs.length;
          $$('[data-k]', s.el).forEach(function (b) {
            b.onclick = function () {
              if (picked[b.dataset.k]) delete picked[b.dataset.k];
              else picked[b.dataset.k] = true;
              list();
            };
          });
          if ($('#ga-name', s.el))
            $('#ga-name', s.el).onclick = function () {
              var name = q.trim();
              var button = this;
              setBusy(button, true);
              rpc('game_add_name', { p_game: g.id, p_name: name }).then(
                function (r) {
                  s.close();
                  toast(r && r.status === 'waiting' ? name + ' is on the waiting list (the game is full)' : name + ' is playing');
                  refreshGame();
                },
                function (err) {
                  setBusy(button, false);
                  toast(friendly(err));
                },
              );
            };
        }
        $('[data-close]', s.el).onclick = s.close;
        $('#ga-q', s.el).oninput = function () {
          q = this.value;
          list();
        };
        $('#ga-all', s.el).onclick = function () {
          regs.forEach(function (r) {
            picked[key(r)] = true;
          });
          list();
        };
        $('#ga-go', s.el).onclick = function () {
          var users = [];
          var names = [];
          regs.forEach(function (r) {
            if (!picked[key(r)]) return;
            if (r.user_id) users.push(r.user_id);
            else names.push(r.name);
          });
          var button = this;
          setBusy(button, true, 'Inviting…');
          rpc('game_invite_people', { p_game: g.id, p_users: users, p_names: names }).then(
            function (n) {
              s.close();
              toast(
                (n ? 'Invited ' + n : 'Already invited') +
                  (names.length ? '. Share the link so ' + names.map(sgFirst).slice(0, 3).join(', ') + (names.length > 3 ? ' and others' : '') + ' see it.' : ''),
              );
              gameTab = 'invites';
              refreshGame();
            },
            function (err) {
              setBusy(button, false);
              toast(friendly(err));
            },
          );
        };
        rpc('game_regulars', { p_game: g.id }).then(
          function (rows) {
            regs = rows || [];
            list();
          },
          function () {
            regs = [];
            list();
          },
        );
      }

      // --- Settings: places, sides, card payments ---
      function settings() {
        var p0 = places;
        var b0 = bibs;
        var s = sgSheet(
          '<div class="gs-head"><b>Game settings</b><button type="button" class="linkish" data-close>Done</button></div>' +
            '<div class="gs-row"><span><b>Places</b><small>How many can play</small></span><span class="sg-step"><button type="button" data-places="-1">−</button><span id="gs-n">' +
            places +
            '</span><button type="button" data-places="1">+</button></span></div>' +
            '<div class="gs-row"><span><b>Sides</b><small>One side can have one more</small></span><span class="sg-step"><button type="button" data-bibs="-1">−</button><span id="gs-b">' +
            bibs +
            ' v ' +
            (places - bibs) +
            '</span><button type="button" data-bibs="1">+</button></span></div>' +
            '<div class="gs-cost"><div class="gs-row"><span><b>Cost</b><small id="gs-cnote"></small></span></div>' +
            '<div class="ng-seg ng-cseg"><button type="button" data-gc="each">Price each</button><button type="button" data-gc="split">Split the pitch</button></div>' +
            '<div class="gs-cin"><label class="ng-money"><span>£</span><input type="text" id="gs-camt" class="ng-inp" inputmode="decimal" maxlength="7" /></label><button type="button" class="btn" id="gs-csave">Save</button></div></div>' +
            cardBar() +
            '<button type="button" class="btn gs-wide" id="gs-link">Copy the game’s link</button>' +
            '<button type="button" class="btn gs-wide gs-del" id="gs-delete">Delete this game</button>',
          'gs-tall',
        );
        $('#gs-delete', s.el).onclick = function () {
          deleteGame(g, function () {
            s.close();
            go('#/games');
          });
        };
        // Cost: a price each, or the pitch fee split between everyone playing.
        var split = !!g.pitch_pence;
        var amounts = {
          each: !g.pitch_pence && sgPrice(g.cost) ? String(sgPrice(g.cost) / 100) : '',
          split: g.pitch_pence ? String(g.pitch_pence / 100) : '',
        };
        function costMode() {
          $$('[data-gc]', s.el).forEach(function (b) {
            b.classList.toggle('on', (b.dataset.gc === 'split') === split);
          });
          $('#gs-camt', s.el).value = amounts[split ? 'split' : 'each'];
          $('#gs-camt', s.el).placeholder = split ? '60' : '5';
          costNote();
        }
        function costNote() {
          var v = parseFloat(String($('#gs-camt', s.el).value).replace(/[£,\s]/g, ''));
          var n = Math.max(1, inn.length);
          $('#gs-cnote', s.el).textContent = !(v > 0)
            ? split
              ? 'What the pitch costs, shared by everyone playing'
              : 'Leave empty if it’s free'
            : split
              ? 'With ' + n + ' playing now, ' + sgPounds(Math.ceil((v * 100) / n / 10) * 10) + ' each. It goes down as more say yes.'
              : sgPounds(Math.round(v * 100)) + ' each';
        }
        $$('[data-gc]', s.el).forEach(function (b) {
          b.onclick = function () {
            amounts[split ? 'split' : 'each'] = $('#gs-camt', s.el).value;
            split = b.dataset.gc === 'split';
            costMode();
          };
        });
        $('#gs-camt', s.el).oninput = costNote;
        $('#gs-csave', s.el).onclick = function () {
          var raw = String($('#gs-camt', s.el).value).replace(/[£,\s]/g, '');
          var v = raw ? parseFloat(raw) : null;
          if (v !== null && !(v >= 1 && v <= (split ? 1000 : 100))) {
            return toast(split ? 'Type a pitch fee between £1 and £1,000' : 'Type a price between £1 and £100');
          }
          var pence = v === null ? null : Math.round(v * 100);
          var button = this;
          setBusy(button, true);
          rpc('game_set_cost', {
            p_game: g.id,
            p_cost: !split && pence ? sgPounds(pence) : null,
            p_pitch_pence: split ? pence : null,
          }).then(
            function () {
              s.close();
              toast(!pence ? 'The game is free' : split ? 'The pitch is split between everyone playing' : 'Cost saved');
              refreshGame();
            },
            function (err) {
              setBusy(button, false);
              toast(friendly(err));
            },
          );
        };
        costMode();

        var timer = null;
        function save() {
          $('#gs-n', s.el).textContent = places;
          $('#gs-b', s.el).textContent = bibs + ' v ' + (places - bibs);
          clearTimeout(timer);
          timer = setTimeout(function () {
            rpc('game_set_places', { p_game: g.id, p_places: places, p_bibs: bibs }).then(null, function (err) {
              places = p0;
              bibs = b0;
              $('#gs-n', s.el).textContent = places;
              $('#gs-b', s.el).textContent = bibs + ' v ' + (places - bibs);
              toast(friendly(err));
            });
          }, 500);
        }
        $$('[data-places]', s.el).forEach(function (b) {
          b.onclick = function () {
            var p = places + Number(b.dataset.places);
            if (p < 2 || p > 40) return;
            if (p < inn.length) return toast(inn.length + ' are playing: take someone out first.');
            places = p;
            bibs = Math.min(bibs, p - 1);
            if (bibs < 1) bibs = 1;
            save();
          };
        });
        $$('[data-bibs]', s.el).forEach(function (b) {
          b.onclick = function () {
            var nb = bibs + Number(b.dataset.bibs);
            if (nb < 1 || nb > places - 1) return;
            bibs = nb;
            save();
          };
        });
        function done() {
          clearTimeout(timer);
          var changed = places !== p0 || bibs !== b0;
          s.close();
          if (!changed) return;
          rpc('game_set_places', { p_game: g.id, p_places: places, p_bibs: bibs }).then(refreshGame, function (err) {
            toast(friendly(err));
            refreshGame();
          });
        }
        $('[data-close]', s.el).onclick = done;
        $('#gs-link', s.el).onclick = function () {
          (navigator.clipboard ? navigator.clipboard.writeText(link) : Promise.reject()).then(
            function () {
              toast('Link copied. Paste it in your group chat.');
            },
            function () {
              window.prompt('Copy this link:', link);
            },
          );
        };
        if ($('#sg-connect', s.el))
          $('#sg-connect', s.el).onclick = function () {
            var button = this;
            setBusy(button, true);
            invoke('game-pay', { action: 'connect', game_id: g.id, back: 'hq' }).then(
              function (r) {
                if (r && r.url) location.href = r.url;
              },
              function (err) {
                setBusy(button, false);
                toast(friendly(err));
              },
            );
          };
        if ($('#sg-check', s.el))
          $('#sg-check', s.el).onclick = function () {
            s.close();
            screenGames(g.id, { stripe: '1' });
          };
        function setPrice(pence, button) {
          setBusy(button, true);
          rpc('game_set_price', { p_game: g.id, p_price_pence: pence }).then(
            function () {
              s.close();
              toast(pence ? 'Players can pay by card on the link' : 'Card payments off for this game');
              refreshGame();
            },
            function (err) {
              setBusy(button, false);
              toast(friendly(err));
            },
          );
        }
        if ($('#sg-price-save', s.el))
          $('#sg-price-save', s.el).onclick = function () {
            var v = parseFloat(String($('#sg-price', s.el).value).replace(/[£,\s]/g, ''));
            if (!(v >= 1 && v <= 100)) return toast('Type a price between £1 and £100');
            setPrice(Math.round(v * 100), this);
          };
        if ($('#sg-price-off', s.el))
          $('#sg-price-off', s.el).onclick = function () {
            setPrice(null, this);
          };
      }

      // Card payments (hidden until team payments are on): set up Stripe, then a price.
      function cardBar() {
        if (!g.payments_on) return '';
        if (g.pitch_pence && (g.card_ready || !g.locked_at)) {
          return (
            '<div class="sg-card"><div class="grow"><b>Card payments</b><div class="muted small">' +
            (g.locked_at
              ? 'Players can pay their ' + sgPounds(g.share_pence) + ' share by card on the link (the card fee is on them).'
              : 'With the pitch split, cards open once the price is locked (Payments → Lock the price, or after the game).') +
            '</div></div></div>'
          );
        }
        if (!g.card_ready) {
          return (
            '<div class="sg-card"><div class="grow"><b>Take card payments</b><div class="muted small">Players pay on the game’s link or in Dayli with Apple Pay, Google Pay or a card, whenever they like. They cover the card fee; the money goes to your own Stripe account.</div></div>' +
            '<button type="button" class="btn primary" id="sg-connect">' +
            (g.stripe_connected ? 'Finish setting up Stripe' : 'Set up card payments') +
            '</button>' +
            (g.stripe_connected ? '<button type="button" class="btn" id="sg-check">Check again</button>' : '') +
            '</div>'
          );
        }
        var p = g.price_pence;
        return (
          '<div class="sg-card"><b>Card payments</b><span class="sg-money">£<input type="text" id="sg-price" inputmode="decimal" maxlength="6" value="' +
          (p ? (p / 100).toFixed(2) : '') +
          '" placeholder="5.00" /></span><button type="button" class="btn" id="sg-price-save">' +
          (p ? 'Change price' : 'Turn on') +
          '</button><span class="muted small grow">' +
          (g.pay_pence
            ? 'Players pay ' + sgPounds(g.pay_pence) + ' by card (the card fee is on them), you get ' + sgPounds(p) + '.'
            : 'What each player pays you. They can pay on the link, any time.') +
          '</span>' +
          (p ? '<button type="button" class="btn" id="sg-price-off">Turn off</button>' : '') +
          '</div>'
        );
      }

      draw();
    }

    return {
      screenGames: screenGames,
    };
  };
})();
