/* Dayli HQ: who owes what for social games, and card payments set-up.
 * Part of hq.js, moved here word for word to make that file smaller. hq.js
 * hands over the helpers this needs (S) the first time one of these screens
 * opens, and calls the screens through DayliHQParts.owed. Loaded before
 * hq.js by index.html. */
(function () {
  'use strict';

  window.DayliHQParts = window.DayliHQParts || {};
  window.DayliHQParts.owed = function (S) {
    var $ = S.$;
    var $$ = S.$$;
    var esc = S.esc;
    var friendly = S.friendly;
    var go = S.go;
    var invoke = S.invoke;
    var loading = S.loading;
    var notice = S.notice;
    var render = S.render;
    var rpc = S.rpc;
    var setBusy = S.setBusy;
    var sgAgo = S.sgAgo;
    var sgAvatar = S.sgAvatar;
    var sgFirst = S.sgFirst;
    var sgPounds = S.sgPounds;
    var stopChat = S.stopChat;
    var toast = S.toast;

    // #/payments: card payments in one place. One Stripe account covers social
    // games, team subs and tickets; this shows where you are (not started,
    // details still needed, ready) and the one button for the next step.
    function screenPayments(query) {
      stopChat();
      loading();
      invoke('payout-setup', { action: 'status' }).then(
        function (st) {
          drawPayments(st || {}, query || {});
        },
        function (err) {
          var m = String((err && err.message) || '');
          render(
            '<div class="page-head"><div><h1>Card payments</h1></div></div>' +
              notice('info', /not_on/.test(m) ? 'Card payments aren’t switched on for HQ yet.' : esc(friendly(err))),
          );
        },
      );
    }

    function drawPayments(st, query) {
      var step = !st.connected ? 0 : !st.ready ? 1 : 2;
      // Each step done as it really is: details sent, a bank added, payments on.
      var asked = (st.problems || []).length + (st.needs || []).length > 0;
      var done = [Boolean(st.connected && st.submitted && !asked), Boolean(st.bank), Boolean(st.ready)];
      var steps = [
        ['Tell Stripe who you are', 'Your name, date of birth and address. Stripe may ask for photo ID.'],
        ['Add your bank account', 'Where your money goes. Payouts arrive a few days after each payment.'],
        ['Take card payments', 'Players pay by card, Apple Pay or Google Pay for games, subs and tickets.'],
      ];
      var status =
        step === 0
          ? '<div class="pay-state"><span class="pl-pill">Not set up</span><h2>Set up card payments</h2><p class="muted">One Stripe account for all your games, team subs and tickets. It takes about 5 minutes.</p>' +
            window.DayliStripeType('pay-biz') +
            '<button class="btn primary hq-big" id="pay-go">Set up card payments</button></div>'
          : step === 1
            ? '<div class="pay-state">' + window.DayliStripeNeeds(st, { esc: esc, go: 'pay-go', check: 'pay-check', dash: 'pay-dash', restart: 'pay-restart' }) + '</div>'
            : '<div class="pay-state"><span class="pl-pill ok">✓ Card payments are on</span><h2>You’re ready</h2><p class="muted">' +
              (st.payouts
                ? 'Payouts to your bank' + (st.bank && st.bank.last4 ? ' ending ' + esc(st.bank.last4) : '') + ' are on.'
                : 'Stripe is still checking your bank details; payments work in the meantime.') +
              '</p><button class="btn" id="pay-dash">Open your Stripe dashboard</button></div>';
      render(
        '<div class="page-head"><div><h1>Card payments</h1><p class="muted">Money goes straight to your bank through Stripe. Dayli never holds it.</p></div></div>' +
          '<div class="pay-grid"><div class="card">' +
          status +
          '</div><div class="card pay-steps">' +
          steps
            .map(function (s, i) {
              var cls = done[i] ? 'done' : done.indexOf(false) === i ? 'on' : '';
              return (
                '<div class="pay-step ' +
                cls +
                '"><b>' +
                (cls === 'done' ? '✓' : i + 1) +
                '</b><span><strong>' +
                esc(s[0]) +
                '</strong><small>' +
                esc(s[1]) +
                '</small></span></div>'
              );
            })
            .join('') +
          '</div></div>' +
          '<div class="card"><h3>What it costs</h3><div class="pay-fees">' +
          '<div><b>Social games</b><span class="muted small">Players pay a small card fee on top: Stripe’s fee (1.5% + 20p on UK cards) and 20p to Dayli. A £5 game is £5.49 for them; you get the full £5.</span></div>' +
          '<div><b>Team subs and match fees</b><span class="muted small">The same card fee, which players can pay on top (you get it all) or the club can cover.</span></div>' +
          '<div><b>Tickets</b><span class="muted small">A booking fee on top of each order (5% + 20p, or you can cover it); Stripe’s fee comes out of your sales.</span></div>' +
          '</div></div>' +
          '<div class="card"><h3>Where you use it</h3><p class="muted small" style="margin:0">Once you’re set up, turn on card payments for a game (its Payments tab), for team subs and match fees (the team’s Payments page), or for event tickets. The same account is used for all of them.</p></div>',
      );
      function start(button, again) {
        setBusy(button, true, 'Opening Stripe…');
        var ask = again
          ? { action: 'restart', business_type: typeof again === 'string' ? again : window.DayliStripeType.value(document, 'pay-restart-type') }
          : { action: 'start', business_type: $('input[name="pay-biz"]') ? window.DayliStripeType.value(document, 'pay-biz') : undefined };
        invoke('payout-setup', ask).then(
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
      }
      if ($('#pay-go'))
        $('#pay-go').onclick = function () {
          start(this);
        };
      if ($('#pay-check'))
        $('#pay-check').onclick = function () {
          screenPayments({});
        };
      if ($('#pay-restart'))
        $('#pay-restart').onclick = function () {
          if (!window.confirm('Start again with a new Stripe account? Dayli will use the new one from now on.')) return;
          start(this, true);
        };
      if ($('#pay-restart-me'))
        $('#pay-restart-me').onclick = function () {
          if (!window.confirm('Start again as yourself, with a new Stripe account? Dayli will use the new one from now on.')) return;
          start(this, 'individual');
        };
      if ($('#pay-dash'))
        $('#pay-dash').onclick = function () {
          window.open('https://dashboard.stripe.com/', '_blank', 'noopener');
        };
      if (query.back && step === 2) toast('Card payments are on');
      if (query.retry) toast('That link ran out. Press the button to carry on.');
    }

    function owedDate(iso, long) {
      return new Date(iso).toLocaleDateString('en-GB', long ? { weekday: 'short', day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short' });
    }

    function owedWhatsApp(lines) {
      window.open('https://wa.me/?text=' + encodeURIComponent(lines), '_blank', 'noopener');
    }

    function nudgeOne(r) {
      return rpc('game_owed_nudge', { p_who: r.who }).then(function (res) {
        return { r: r, sent: !!(res && res.sent) };
      });
    }

    function screenOwed() {
      loading();
      rpc('game_owed').then(
        function (rows) {
          rows = rows || [];
          var total = rows.reduce(function (t, r) {
            return t + (r.owed_pence || 0);
          }, 0);
          render(
            '<div class="ow"><h1>Owed to you</h1>' +
              (rows.length
                ? '<div class="ow-total"><div class="grow"><b>' +
                  sgPounds(total) +
                  '</b><span>from ' +
                  rows.length +
                  (rows.length === 1 ? ' person' : ' people') +
                  '</span></div><button type="button" class="btn" id="ow-all">Nudge everyone</button></div>' +
                  '<div class="ow-list">' +
                  rows
                    .map(function (r) {
                      return (
                        '<a class="ow-row" href="#/games/owed?p=' +
                        encodeURIComponent(r.who) +
                        '">' +
                        sgAvatar({ id: r.who, name: r.name, avatar_url: r.avatar_url }, 46) +
                        '<span class="grow"><b>' +
                        esc(r.name) +
                        '</b><small>' +
                        r.games +
                        (r.games === 1 ? ' game' : ' games') +
                        ' · since ' +
                        esc(owedDate(r.since)) +
                        (r.nudged_at ? ' · reminded ' + esc(sgAgo(r.nudged_at)) : '') +
                        '</small></span><span class="ow-amt"><small>owes you</small><b>' +
                        sgPounds(r.owed_pence) +
                        '</b></span></a>'
                      );
                    })
                    .join('') +
                  '</div>'
                : '<div class="ow-none"><b>All settled up</b><p class="muted">Nobody owes you anything. People show here once they’ve played (or the price is locked) and haven’t paid.</p></div>') +
              '</div>',
          );
          if (!$('#ow-all')) return;
          $('#ow-all').onclick = function () {
            var button = this;
            if (!confirm('Remind everyone who owes you? People on Dayli get a notification; for the rest, a WhatsApp message opens.')) return;
            setBusy(button, true, 'Nudging…');
            Promise.all(
              rows.map(function (r) {
                return nudgeOne(r).catch(function () {
                  return { r: r, sent: false, skipped: true };
                });
              }),
            ).then(function (res) {
              setBusy(button, false);
              var sent = res.filter(function (x) {
                return x.sent;
              }).length;
              var rest = res.filter(function (x) {
                return !x.sent && !x.skipped && !x.r.user_id;
              });
              toast(sent ? 'Reminded ' + sent + ' on Dayli' : 'Nobody new to remind on Dayli (each person once every 12 hours)');
              if (rest.length) {
                owedWhatsApp(
                  'Still to pay for the games: ' +
                    rest
                      .map(function (x) {
                        return sgFirst(x.r.name) + ' ' + sgPounds(x.r.owed_pence);
                      })
                      .join(', ') +
                    '. Thanks!',
                );
              }
              screenOwed();
            });
          };
        },
        function (err) {
          render(notice('error', esc(friendly(err))));
        },
      );
    }

    function screenOwedPerson(who) {
      loading();
      rpc('game_owed_person', { p_who: who }).then(
        function (d) {
          if (!d) return go('#/games/owed');
          var games = d.games || [];
          var owed = games.filter(function (x) {
            return x.owed;
          });
          render(
            '<div class="ow"><a class="ow-back" href="#/games/owed">‹ Owed to you</a>' +
              '<div class="ow-head">' +
              sgAvatar({ id: d.who, name: d.name, avatar_url: d.avatar_url }, 64) +
              '<div><h1>' +
              esc(d.name) +
              '</h1>' +
              (d.owed_pence
                ? '<p class="ow-owes">owes you <b>' + sgPounds(d.owed_pence) + '</b></p><p class="muted small">Owed since ' + esc(owedDate(d.since, true)) + (d.nudged_at ? ' · reminded ' + esc(sgAgo(d.nudged_at)) : '') + '</p>'
                : '<p class="ow-owes settled">All settled up</p>') +
              '</div></div>' +
              (d.owed_pence
                ? '<div class="ow-btns"><button type="button" class="btn primary" id="ow-nudge">' +
                  (d.user_id ? 'Nudge in Dayli' : 'Remind on WhatsApp') +
                  '</button><button type="button" class="btn" id="ow-settle">Settle up (paid cash)</button></div>'
                : '') +
              '<h2 class="ow-h2">Games</h2><div class="ow-games">' +
              games
                .map(function (x) {
                  var st = x.paid === 'card' ? ['paid', 'Paid by card'] : x.paid ? ['paid', 'Paid cash'] : x.owed ? ['owe', 'Not paid'] : ['soon', 'Not due yet'];
                  return (
                    '<div class="ow-game"><a class="grow" href="#/games/' +
                    esc(x.game_id) +
                    '"><b>' +
                    esc(x.title) +
                    '</b><small>' +
                    esc(owedDate(x.starts_at, true)) +
                    '</small></a><span class="ow-gamt">' +
                    (x.amount ? sgPounds(x.amount) : '') +
                    '</span><span class="ow-st ' +
                    st[0] +
                    '">' +
                    st[1] +
                    '</span>' +
                    (x.owed ? '<button type="button" class="act" data-paid="' + esc(x.place_id) + '">Paid</button>' : '') +
                    '</div>'
                  );
                })
                .join('') +
              '</div>' +
              (owed.length ? '<p class="muted small">Tap Paid when they give you cash for a game. Card payments tick themselves off.</p>' : '') +
              '</div>',
          );
          if ($('#ow-nudge'))
            $('#ow-nudge').onclick = function () {
              var button = this;
              setBusy(button, true);
              nudgeOne(d).then(
                function (x) {
                  setBusy(button, false);
                  if (x.sent) toast(sgFirst(d.name) + ' has been reminded in Dayli');
                  else
                    owedWhatsApp(
                      'Hi ' +
                        sgFirst(d.name) +
                        ', a reminder: ' +
                        sgPounds(d.owed_pence) +
                        ' for ' +
                        owed
                          .map(function (o) {
                            return o.title + ' (' + owedDate(o.starts_at) + ')';
                          })
                          .join(', ') +
                        '. Thanks!',
                    );
                  screenOwedPerson(who);
                },
                function (err) {
                  setBusy(button, false);
                  toast(String(err && err.message).indexOf('rate_limited') >= 0 ? 'Already reminded in the last 12 hours.' : friendly(err));
                },
              );
            };
          if ($('#ow-settle'))
            $('#ow-settle').onclick = function () {
              if (!confirm('Mark everything ' + sgFirst(d.name) + ' owes (' + sgPounds(d.owed_pence) + ') as paid in cash?')) return;
              var button = this;
              setBusy(button, true);
              rpc('game_owed_settle', { p_who: who }).then(
                function () {
                  toast(sgFirst(d.name) + ' is settled up');
                  screenOwedPerson(who);
                },
                function (err) {
                  setBusy(button, false);
                  toast(friendly(err));
                },
              );
            };
          $$('[data-paid]').forEach(function (b) {
            b.onclick = function () {
              setBusy(b, true);
              rpc('game_mark_paid', { p_place: b.dataset.paid, p_paid: 'cash' }).then(
                function () {
                  screenOwedPerson(who);
                },
                function (err) {
                  setBusy(b, false);
                  toast(friendly(err));
                },
              );
            };
          });
        },
        function (err) {
          render(notice('error', esc(friendly(err))));
        },
      );
    }

    return {
      screenOwed: screenOwed,
      screenOwedPerson: screenOwedPerson,
      screenPayments: screenPayments,
    };
  };
})();
