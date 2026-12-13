/* Dayli HQ: a game as a player sees it: Game, Team sheet, Pay, Chat.
 * Part of hq.js, moved here word for word to make that file smaller. hq.js
 * hands over the helpers this needs (S) the first time one of these screens
 * opens, and calls the screens through DayliHQParts.playergame. Loaded before
 * hq.js by index.html. */
(function () {
  'use strict';

  window.DayliHQParts = window.DayliHQParts || {};
  window.DayliHQParts.playergame = function (S) {
    var $ = S.$;
    var ICON = S.ICON;
    var chatBox = S.chatBox;
    var cleanCode = S.cleanCode;
    var dayOf = S.dayOf;
    var esc = S.esc;
    var friendly = S.friendly;
    var go = S.go;
    var homeHash = S.homeHash;
    var invoke = S.invoke;
    var load = S.load;
    var loadName = S.loadName;
    var loading = S.loading;
    var notice = S.notice;
    var ordinalWord = S.ordinalWord;
    var playerShell = S.playerShell;
    var pounds = S.pounds;
    var render = S.render;
    var rpc = S.rpc;
    var setBusy = S.setBusy;
    var sgAvatar = S.sgAvatar;
    var sgCourt = S.sgCourt;
    var sgHalf = S.sgHalf;
    var stopChat = S.stopChat;
    var timeOf = S.timeOf;
    var toast = S.toast;

    function screenPlayerGame(raw, query) {
      var code = cleanCode(raw);
      if (!code) return go(homeHash());
      stopChat();
      loading();
      // Back from paying: ask Stripe first, so the page shows it paid now.
      var back =
        query && query.paid && !query.tries && /^cs_[A-Za-z0-9_]+$/.test(query.s || '')
          ? invoke('game-pay', { action: 'confirm', session: query.s }).catch(function () {})
          : Promise.resolve();
      Promise.all([load(), loadName(), back.then(function () {
        return rpc('game_player', { p_code: code });
      })]).then(
        function (r) {
          if (!r[1]) return go('#/game/' + code); // a name first
          var g = r[2];
          if (!g) {
            return playerShell(
              '<h1 class="pl-h1">This link doesn’t work</h1><p class="muted">Ask the organiser to send the game’s link again.</p>',
              'games',
            );
          }
          if (query && query.paid && g.mine && !g.mine.paid && !query.tries) {
            toast('Payment received. Just checking with the bank…');
          }
          drawPlayerGame(g, (query && query.t) || 'game', query || {});
        },
        function (err) {
          render(notice('error', esc(friendly(err))));
        },
      );
    }

    function drawPlayerGame(g, tab, query) {
      var me = g.mine || null;
      var tz = g.timezone;
      var inn = g.players.filter(function (p) {
        return p.status === 'in';
      });
      var waiting = g.players.filter(function (p) {
        return p.status === 'waiting';
      });
      var owes = me && me.status === 'in' && g.price_pence && !me.paid;
      var base = '#/pg/' + g.code;
      var tabs = [
        ['game', 'Game', ICON.ball],
        ['sheet', 'Team sheet', ICON.squad],
        ['pay', 'Pay', ICON.money],
        ['chat', 'Chat', '<path d="M4 5h16v11H8l-4 4z"/>'],
      ];
      var head =
        '<a class="pl-back" href="#/play">‹ Your games</a><h1 class="pl-h1">' +
        esc(g.title) +
        '</h1><p class="muted small pl-meta">' +
        esc(dayOf(g.starts_at, tz) + ' · ' + timeOf(g.starts_at, tz)) +
        (g.location
          ? ' · ' +
            esc(g.location) +
            ' · <a target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=' +
            encodeURIComponent(g.location) +
            '">Directions</a>'
          : '') +
        '</p>' +
        '<nav class="gm-tabs pl-tabs">' +
        tabs
          .map(function (t) {
            return (
              '<a class="' +
              (tab === t[0] ? 'on' : '') +
              '" href="' +
              base +
              '?t=' +
              t[0] +
              '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">' +
              t[2] +
              '</svg><span>' +
              t[1] +
              '</span></a>'
            );
          })
          .join('') +
        '</nav>';
      var body = '';
      if (tab === 'game') {
        var pill = !me
          ? '<span class="pl-pill">Not in yet</span>'
          : me.status === 'in'
            ? '<span class="pl-pill ok">✓ You’re in · place ' + me.position + ' of ' + g.places + '</span>'
            : me.status === 'waiting'
              ? '<span class="pl-pill warn">' + ordinalWord(me.position) + ' on the waiting list</span>'
              : me.status === 'invited'
                ? '<span class="pl-pill warn">You’re invited</span>'
                : '<span class="pl-pill">You can’t make it</span>';
        var on = me && (me.status === 'in' || me.status === 'waiting') ? 'in' : me && me.status === 'no' ? 'no' : '';
        body +=
          '<div class="card pl-card"><div class="pl-pills">' +
          pill +
          (owes ? '<a class="pl-pill warn" href="' + base + '?t=pay">' + pounds(g.pay_pence) + ' to pay</a>' : '') +
          (me && me.paid ? '<span class="pl-pill ok">Paid</span>' : '') +
          '</div>' +
          (g.upcoming
            ? '<div class="pl-seg"><button type="button" id="pl-in" class="' +
              (on === 'in' ? 'on' : '') +
              '">' +
              (g.taken >= g.places && on !== 'in' ? 'Join the waiting list' : 'I’m in') +
              '</button><button type="button" id="pl-no" class="' +
              (on === 'no' ? 'on' : '') +
              '">Can’t make it</button></div><p class="muted small">' +
              (on === 'in'
                ? 'Can’t make it any more? Tap it and your place goes to the first on the waiting list.'
                : esc(g.organiser) + ' sees your answer straight away.') +
              '</p>'
            : '<p class="muted small">This game has been played.</p>') +
          '</div>' +
          '<div class="card pl-card"><div class="pl-row"><b>' +
          inn.length +
          ' of ' +
          g.places +
          ' playing</b><span class="muted small">' +
          Math.max(0, g.places - inn.length) +
          ' left · ' +
          waiting.length +
          ' waiting</span></div><div class="pl-bar-fill"><b style="width:' +
          Math.min(100, Math.round((inn.length / Math.max(1, g.places)) * 100)) +
          '%"></b></div><div class="pl-avs">' +
          inn
            .map(function (p) {
              return '<div class="pl-av' + (p.me ? ' me' : '') + '">' + sgAvatar({ id: p.name, name: p.name }, 38) + '<span>' + esc(p.me ? 'You' : p.name) + '</span></div>';
            })
            .join('') +
          Array.apply(null, Array(Math.max(0, g.places - inn.length)))
            .map(function () {
              return '<div class="pl-av"><i class="pl-free">?</i><span>Free</span></div>';
            })
            .join('') +
          '</div>' +
          (waiting.length
            ? '<p class="muted small">Waiting: ' +
              waiting
                .map(function (p) {
                  return esc(p.me ? 'You' : p.name);
                })
                .join(', ') +
              '</p>'
            : '') +
          '</div>' +
          (g.notes
            ? '<div class="card pl-card"><b>From ' + esc(g.organiser) + '</b><p class="muted" style="margin:4px 0 0;white-space:pre-wrap">' + esc(g.notes) + '</p></div>'
            : '');
      } else if (tab === 'sheet') {
        if (!g.sides_set) {
          body += notice('info', 'The teams aren’t picked yet. ' + esc(g.organiser) + ' picks Bibs v Colours nearer the time, and they show here.');
        } else {
          var bibs = inn.filter(function (p) {
            return p.side === 'bibs';
          });
          var cols = inn.filter(function (p) {
            return p.side === 'colours';
          });
          var half = function (list, top) {
            return sgHalf(list.length, top)
              .map(function (s, i) {
                var p = list[i];
                return (
                  '<div class="sg-pp pl-pp' +
                  (top ? ' b' : '') +
                  (p.me ? ' me' : '') +
                  '" style="left:' +
                  s.x.toFixed(1) +
                  '%;top:' +
                  s.y.toFixed(1) +
                  '%">' +
                  sgAvatar({ id: p.name, name: p.name }, 38) +
                  '<b>' +
                  esc(p.me ? 'You' : p.name) +
                  '</b></div>'
                );
              })
              .join('');
          };
          var mine = me && me.side;
          body +=
            '<div class="card pl-card">' +
            sgCourt(g.sport) +
            '<span class="sg-sl" style="top:10px">BIBS · ' +
            bibs.length +
            '</span><span class="sg-sl" style="bottom:10px">COLOURS · ' +
            cols.length +
            '</span>' +
            half(bibs, true) +
            half(cols, false) +
            '</div></div>' +
            (mine
              ? '<div class="card pl-card"><b>You’re in ' +
                (mine === 'bibs' ? 'Bibs' : 'Colours') +
                '</b><p class="muted small" style="margin:4px 0 0">' +
                (mine === 'bibs' ? 'Bring a light top; bibs go over it.' : 'Bring a dark top.') +
                '</p></div>'
              : '');
        }
      } else if (tab === 'pay') {
        if (!g.price_pence) {
          body += notice('info', 'There’s nothing to pay for this game through Dayli.' + (g.cost ? ' ' + esc(g.organiser) + ' says: ' + esc(g.cost) + '.' : ''));
        } else if (!me || me.status !== 'in') {
          body += notice('info', 'Take a place first, then you can pay here.');
        } else if (me.paid) {
          body += '<div class="card pl-card pl-paybox"><span class="pl-pill ok">✓ ' + (me.paid === 'card' ? 'Paid by card' : 'Paid in cash') + '</span><p class="muted">Thanks, you’re all square for this game.</p></div>';
        } else {
          var fee = (g.pay_pence || 0) - (g.price_pence || 0);
          body +=
            '<div class="card pl-card pl-paybox"><div class="muted small">Your place</div><div class="pl-big">' +
            pounds(g.card ? g.pay_pence : g.price_pence) +
            '</div>' +
            (g.card
              ? '<div class="muted small">' +
                pounds(g.price_pence) +
                ' to ' +
                esc(g.organiser) +
                (fee > 0 ? ' + ' + (fee < 100 ? fee + 'p' : pounds(fee)) + ' card fee' : '') +
                '</div><button class="btn primary hq-big" id="pl-pay">Pay ' +
                pounds(g.pay_pence) +
                '</button><p class="muted small">Card, Apple Pay or Google Pay on Stripe’s secure page. Or pay ' +
                esc(g.organiser) +
                ' in cash and they’ll mark it.</p>'
              : '<p class="muted small">Pay ' + esc(g.organiser) + ' in cash or by bank transfer; they’ll mark it here.</p>') +
            '</div>';
        }
        if ((g.history || []).length) {
          body +=
            '<div class="pl-sec">With ' +
            esc(g.organiser) +
            '</div><div class="card pl-card pl-list">' +
            g.history
              .map(function (h) {
                return (
                  '<div class="pl-line"><span class="grow"><b>' +
                  esc(dayOf(h.starts_at)) +
                  '</b> <span class="muted small">' +
                  esc(h.code === g.code ? 'this game' : h.title) +
                  '</span></span>' +
                  (h.paid
                    ? '<span class="pl-tag ok">' + (h.paid === 'card' ? 'Paid by card' : 'Cash') + '</span>'
                    : '<span class="pl-tag warn">' + pounds(h.amount) + '</span>') +
                  '</div>'
                );
              })
              .join('') +
            '</div>';
        }
      } else if (tab === 'chat') {
        body += '<div class="card pl-card" id="pl-chat-holder"></div>';
      }
      playerShell(head + body, 'games');
      if (tab === 'chat') {
        if (!me && !g.is_organiser) {
          $('#pl-chat-holder').innerHTML = '<p class="muted">Take a place (or say you can’t make it) to join the chat.</p>';
        } else chatBox(g.code, $('#pl-chat-holder'));
      }
      function act(p) {
        return p.then(
          function () {
            screenPlayerGame(g.code, { t: 'game' });
          },
          function (err) {
            toast(friendly(err));
          },
        );
      }
      if ($('#pl-in'))
        $('#pl-in').onclick = function () {
          if (me && (me.status === 'in' || me.status === 'waiting')) return;
          act(rpc('game_join', { p_game: g.id, p_code: g.code }));
        };
      if ($('#pl-no'))
        $('#pl-no').onclick = function () {
          if (me && me.status === 'no') return;
          if (me && me.status === 'in' && me.paid === 'card' && !confirm('Give up your place? You paid by card: ask ' + g.organiser + ' about a refund.')) return;
          act(me && (me.status === 'in' || me.status === 'waiting') ? rpc('game_leave', { p_game: g.id }) : rpc('game_decline_code', { p_code: g.code }));
        };
      if ($('#pl-pay'))
        $('#pl-pay').onclick = function () {
          var button = this;
          setBusy(button, true, 'Opening…');
          invoke('game-pay', { action: 'pay', game_id: g.id, back: 'hq' }).then(
            function (d) {
              if (d && d.url) location.href = d.url;
              else {
                setBusy(button, false);
                toast('That didn’t work. Try again in a moment.');
              }
            },
            function (err) {
              setBusy(button, false);
              toast(friendly(err));
            },
          );
        };
      // Back from paying: Stripe tells Dayli a moment later.
      if (query.paid && me && me.status === 'in' && !me.paid) {
        var tries = Number(query.tries || 0);
        if (tries < 5)
          setTimeout(function () {
            if (location.hash.indexOf('#/pg/' + g.code) !== 0) return;
            screenPlayerGame(g.code, { t: tab, paid: 1, tries: tries + 1 });
          }, 1500);
      }
    }

    return {
      screenPlayerGame: screenPlayerGame,
    };
  };
})();
