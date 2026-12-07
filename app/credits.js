/* Dayli HQ: Dayli credits.
 *   #/credits   the balance, buying a pack (Stripe), what things cost, and
 *               what was bought and spent. ?bought=<lot> after paying.
 * Credits are bought only here (Dayli HQ on the web) and last 12 months
 * (credit_settings.expiry_months). Prices of things are shown in credits
 * only; the pound price is on the packs. Plain browser JavaScript. */
window.DayliCredits = function (ctx) {
  'use strict';
  var esc = ctx.esc;
  var $ = ctx.$;
  var $$ = ctx.$$;
  var sb = ctx.sb;

  var summaryP = null;
  /** Balance, packs and prices (cached; refresh() after buying or spending). */
  function summary() {
    if (!summaryP) {
      summaryP = ctx.rpc('credit_summary').catch(function (e) {
        summaryP = null;
        throw e;
      });
    }
    return summaryP;
  }
  function refresh() {
    summaryP = null;
    return summary();
  }

  function n(v) {
    return Number(v || 0).toLocaleString('en-GB');
  }
  function credits(v) {
    return n(v) + (Number(v) === 1 ? ' credit' : ' credits');
  }
  function pounds(p) {
    return '£' + (p / 100).toFixed(2);
  }
  function day(iso) {
    return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  }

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

  var PACK_NOTE = { small: '', mid: 'Most popular', large: 'Best value' };

  /**
   * Buying credits without leaving the page: the packs in a popup; paying in
   * a Stripe window over it (or, if the browser blocks windows, Stripe in this
   * tab, coming back to this page). Resolves the new summary once the credits
   * are in, or null if they close it.
   */
  function buyPopup(opts) {
    opts = opts || {};
    return summary().then(function (s) {
      return new Promise(function (resolve) {
        var el = document.createElement('div');
        el.className = 'dz-busy cr-pop';
        el.innerHTML =
          '<div class="card" role="dialog" aria-modal="true" aria-label="Buy Dayli credits"><div class="row between"><h3 style="margin:0">' +
          esc(opts.title || 'Buy Dayli credits') +
          '</h3><button type="button" class="linkish" data-close aria-label="Close">Close</button></div>' +
          (opts.need ? '<p class="muted small">You need ' + esc(credits(opts.need)) + ' and have ' + esc(credits(s.balance)) + '.</p>' : '<p class="muted small">You have ' + esc(credits(s.balance)) + '.</p>') +
          '<div class="cr-packs">' +
          (s.packs || [])
            .map(function (k) {
              return (
                '<div class="card cr-pack' +
                (k.pack === 'mid' ? ' hl' : '') +
                '">' +
                (PACK_NOTE[k.pack] ? '<span class="cr-tag">' + esc(PACK_NOTE[k.pack]) + '</span>' : '') +
                '<div class="cr-big">' +
                n(k.credits) +
                '<span> credits</span></div><div class="cr-price">' +
                esc(pounds(k.pence)) +
                '</div><button type="button" class="btn' +
                (k.pack === 'mid' ? ' primary' : '') +
                ' block" data-pack="' +
                esc(k.pack) +
                '">Buy</button></div>'
              );
            })
            .join('') +
          '</div><p class="muted small">Credits last ' +
          esc(s.expiry_months) +
          ' months, can only be used on Dayli, and can’t be exchanged for money. You pay securely with Stripe.</p></div>';
        document.body.appendChild(el);
        var stop = false;
        function close(v) {
          stop = true;
          el.remove();
          resolve(v || null);
        }
        el.querySelector('[data-close]').onclick = function () {
          close(null);
        };
        el.onclick = function (e) {
          if (e.target === el) close(null);
        };
        $$('[data-pack]', el).forEach(function (b) {
          b.onclick = function () {
            // Opened now (in the click), so the browser allows it.
            var win = window.open('', 'dayli-pay', 'width=520,height=780');
            ctx.setBusy(b, true, 'Opening…');
            invoke({ action: 'checkout', pack: b.dataset.pack, popup: Boolean(win), back: location.hash.split('?')[0] }).then(
              function (res) {
                if (!win) {
                  location.href = res.url;
                  return;
                }
                win.location = res.url;
                $('.cr-packs', el).innerHTML =
                  '<div class="cr-wait"><span class="spin"></span><div><b>Finish paying in the Stripe window.</b><br /><span class="muted small">Your credits appear here as soon as it’s paid.</span></div></div>';
                waitForLot(res.lot_id);
              },
              function (err) {
                if (win) win.close();
                ctx.setBusy(b, false);
                ctx.toast(err && err.message === 'stripe_not_configured' ? 'Payments aren’t set up yet.' : ctx.friendly(err));
              },
            );
          };
        });
        // Chosen on the page already: straight to paying for it.
        if (opts.pack) {
          var chosen = el.querySelector('[data-pack="' + opts.pack + '"]');
          if (chosen) chosen.onclick();
        }
        function waitForLot(lot) {
          var tries = 0;
          (function check() {
            if (stop) return;
            sb.from('credit_lots')
              .select('status, credits')
              .eq('id', lot)
              .maybeSingle()
              .then(function (r) {
                if (stop) return;
                if (r.data && r.data.status === 'active') {
                  refresh().then(function (fresh) {
                    $('.cr-packs', el).innerHTML =
                      '<div class="cr-wait"><span class="tick">✓</span><div><b>' +
                      esc(credits(r.data.credits)) +
                      ' added.</b><br /><span class="muted small">You now have ' +
                      esc(credits(fresh.balance)) +
                      '.</span></div></div>';
                    setTimeout(function () {
                      close(fresh);
                    }, 1400);
                  });
                  return;
                }
                if (r.data && r.data.status === 'lapsed') return close(null);
                if (tries++ > 300) return close(null);
                setTimeout(check, 2000);
              });
          })();
        }
      });
    });
  }

  function screen(query) {
    query = query || {};
    // The Stripe window, once paid: the page that opened it is waiting.
    if (query.popup && window.opener) {
      ctx.render(
        '<div class="card empty"><h2>' +
          (query.cancelled ? 'Payment cancelled' : 'Thanks!') +
          '</h2><p class="muted">' +
          (query.cancelled ? 'Nothing was charged.' : 'Your credits are being added.') +
          ' You can close this window.</p></div>',
      );
      setTimeout(function () {
        window.close();
      }, 1500);
      return;
    }
    ctx.loading();
    Promise.all([
      refresh(),
      sb.from('credit_lots').select('id, source, pack, credits, remaining, status, note, created_at, paid_at, expires_at').neq('status', 'pending').neq('status', 'lapsed').order('created_at', { ascending: false }).limit(50),
      sb.from('credit_spends').select('credits, kind, what, created_at').order('created_at', { ascending: false }).limit(50),
      ctx.rpc('design_settings_get').catch(function () {
        return {};
      }),
    ]).then(
      function (r) {
        draw(r[0], (r[1] && r[1].data) || [], (r[2] && r[2].data) || [], query || {}, r[3] || {});
      },
      function (err) {
        ctx.render(ctx.notice('error', esc(ctx.friendly(err))));
      },
    );
  }

  var PACK_GOOD = { small: 'Good for a one-off night', mid: 'Good for a month of events', large: 'Good for a busy season' };
  function plural(k, word) {
    return n(k) + ' ' + word + (k === 1 ? '' : 's');
  }
  /** What a number of credits makes: "3 posters", "1 event pack". */
  function buys(c, p) {
    var out = [];
    var posters = p.print ? Math.floor(c / p.print) : 0;
    var packs = p.pack ? Math.floor(c / p.pack) : 0;
    var designs = p.design ? Math.floor(c / p.design) : 0;
    if (posters) out.push(plural(posters, 'poster'));
    if (packs) out.push(plural(packs, 'event pack'));
    else if (designs) out.push(plural(designs, 'more design'));
    return out;
  }
  function perCredit(k) {
    if (!k.credits) return '';
    return (Math.round((k.pence / k.credits) * 10) / 10).toString() + 'p a credit';
  }

  function draw(s, lots, spends, query, design) {
    var p = s.prices || {};
    var mine = buys(s.balance || 0, p);
    var html =
      '<div class="page-head"><div><div class="label">Dayli credits</div><h1>Your credits</h1><p class="muted">Credits pay for poster and banner downloads, more designs and more changes. Your first design is free.</p></div></div>' +
      '<div class="crb-strip card"><div><div class="label">Balance</div><div class="crb-bal">' +
      esc(credits(s.balance)) +
      '</div></div><div class="muted small crb-note">' +
      esc(
        [
          s.next_expiry ? credits(s.next_expiry.credits) + ' expire on ' + day(s.next_expiry.at) : '',
          mine.length ? 'enough for ' + mine[0] : 'Top up below to make posters and banners',
        ]
          .filter(Boolean)
          .join(' · '),
      ) +
      '</div><a class="btn" href="#cr-history">History</a></div>' +
      '<h2 class="crb-h">Top up</h2><p class="muted crb-sub">Pay once, securely with Stripe. No subscription.</p>' +
      '<div class="crb-packs">' +
      (s.packs || [])
        .map(function (k) {
          var hl = k.pack === 'mid';
          var lines = buys(k.credits, p);
          var list = lines.length ? [lines.join(', or ')] : [];
          if (PACK_GOOD[k.pack]) list.push(PACK_GOOD[k.pack]);
          return (
            '<div class="crb-pack' +
            (hl ? ' hl' : '') +
            '">' +
            (PACK_NOTE[k.pack] ? '<span class="crb-tag' + (k.pack === 'large' ? ' o' : '') + '">' + esc(PACK_NOTE[k.pack]) + '</span>' : '') +
            '<div class="crb-n">' +
            n(k.credits) +
            '<span> credits</span></div><div class="crb-price">' +
            esc(pounds(k.pence)) +
            '</div><div class="muted small">' +
            esc(perCredit(k)) +
            '</div><ul>' +
            list
              .map(function (x) {
                return '<li>' + esc(x) + '</li>';
              })
              .join('') +
            '</ul><button type="button" class="btn block' +
            (hl ? ' primary' : '') +
            '" data-pack="' +
            esc(k.pack) +
            '">Buy ' +
            n(k.credits) +
            ' credits</button></div>'
          );
        })
        .join('') +
      '</div>' +
      '<p class="muted small">Credits last ' +
      esc(s.expiry_months) +
      ' months from when you buy them, can only be used on Dayli, and can’t be exchanged for money. Bought here in Dayli HQ.</p>' +
      '<div class="dz-cols wide" style="margin-top:22px"><div>' +
      '<div class="card"><h3>What things cost</h3><div class="cr-list">' +
      '<div class="row between"><span>Your first design (one per account)</span><b class="cr-free">Free</b></div>' +
      '<div class="row between"><span>Changes included with every design</span><b>' +
      esc(design.chat_limit != null ? String(design.chat_limit) : '5') +
      '</b></div>' +
      [
        ['A5 flyer, A4 or A3 poster, Instagram post', p.print],
        ['Large banner or pull-up banner', p.banner],
        ['Bespoke banner (your own size)', p.bespoke],
        ['Each extra size of the same design', p.extra_size],
        ['Event pack: every size, all matching', p.pack],
        ['Another design', p.design],
        [n(p.changes_per_topup) + ' more changes to a design', p.changes],
      ]
        .map(function (row) {
          return '<div class="row between"><span>' + esc(row[0]) + '</span><b>' + esc(credits(row[1])) + '</b></div>';
        })
        .join('') +
      '</div></div>' +
      '</div><div>' +
      '<div class="card" id="cr-history"><h3>History</h3>' +
      history(lots, spends) +
      '</div></div></div>';
    ctx.render(html);
    $$('.crb-pack button[data-pack]').forEach(function (b) {
      b.onclick = function () {
        buyPopup({ pack: b.dataset.pack }).then(function (fresh) {
          if (fresh) screen({});
        });
      };
    });
    var h = $('.crb-strip a[href="#cr-history"]');
    if (h)
      h.onclick = function (e) {
        e.preventDefault();
        var c = $('#cr-history');
        if (c) c.scrollIntoView({ behavior: 'smooth', block: 'start' });
      };
    if (query.bought) waitForPack(query.bought);
  }

  function history(lots, spends) {
    var rows = lots
      .map(function (l) {
        var label =
          l.source === 'grant'
            ? 'From Dayli' + (l.note ? ': ' + l.note : '')
            : l.status === 'refunded'
              ? 'Pack refunded'
              : 'Bought a pack';
        return { at: l.paid_at || l.created_at, text: label, credits: '+' + n(l.credits), sub: l.expires_at && l.status === 'active' ? 'Lasts until ' + day(l.expires_at) : '' };
      })
      .concat(
        spends.map(function (x) {
          return { at: x.created_at, text: x.what, credits: '−' + n(x.credits), sub: '' };
        }),
      )
      .sort(function (a, b) {
        return a.at < b.at ? 1 : -1;
      });
    if (!rows.length) return '<p class="muted small">Nothing yet.</p>';
    return (
      '<div class="cr-list">' +
      rows
        .map(function (r) {
          return (
            '<div class="row between"><span>' +
            esc(r.text) +
            '<span class="muted small" style="display:block">' +
            esc(day(r.at) + (r.sub ? ' · ' + r.sub : '')) +
            '</span></span><b class="' +
            (r.credits.charAt(0) === '+' ? 'cr-plus' : '') +
            '">' +
            esc(r.credits) +
            '</b></div>'
          );
        })
        .join('') +
      '</div>'
    );
  }

  function waitForPack(lot) {
    var tries = 0;
    ctx.toast('Thanks! Adding your credits…');
    (function check() {
      sb.from('credit_lots')
        .select('status')
        .eq('id', lot)
        .maybeSingle()
        .then(function (r) {
          if (r.data && r.data.status === 'active') {
            ctx.toast('Your credits are in.');
            return screen({});
          }
          if (tries++ > 15) return ctx.toast('Your payment is still going through. Refresh in a minute.');
          setTimeout(check, 2000);
        });
    })();
  }

  return { screen: screen, summary: summary, refresh: refresh, credits: credits, buyPopup: buyPopup };
};
