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

  function buy(pack, btn) {
    ctx.setBusy(btn, true, 'Opening payment…');
    invoke({ action: 'checkout', pack: pack }).then(
      function (res) {
        location.href = res.url;
      },
      function (err) {
        ctx.setBusy(btn, false);
        ctx.toast(err && err.message === 'stripe_not_configured' ? 'Payments aren’t set up yet.' : ctx.friendly(err));
      },
    );
  }

  var PACK_NOTE = { small: '', mid: 'Most popular', large: 'Best value' };

  function screen(query) {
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

  function draw(s, lots, spends, query, design) {
    var p = s.prices || {};
    var html =
      '<div class="page-head"><div><div class="label">Dayli credits</div><h1>Your credits</h1><p class="muted">Use credits for poster and banner downloads, more designs and more changes. Your first design is free.</p></div></div>' +
      '<div class="cr-top"><div class="card cr-balance"><div class="label">Balance</div><div class="cr-big">' +
      n(s.balance) +
      '<span> credits</span></div>' +
      (s.next_expiry
        ? '<p class="muted small">' + esc(credits(s.next_expiry.credits)) + ' expire on ' + esc(day(s.next_expiry.at)) + '.</p>'
        : '<p class="muted small">Buy a pack below to get started.</p>') +
      '</div>' +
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
      '</div></div>' +
      '<p class="muted small">Credits last ' +
      esc(s.expiry_months) +
      ' months from when you buy them, can only be used on Dayli, and can’t be exchanged for money. Bought here in Dayli HQ.</p>' +
      '<div class="dz-cols wide" style="margin-top:18px"><div>' +
      '<div class="card"><h3>What things cost</h3><div class="cr-list">' +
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
      '<div class="row between"><span>Your first design (one per account)</span><b class="cr-free">Free</b></div>' +
      '<div class="row between"><span>Changes included with every design</span><b>' +
      esc(design.chat_limit != null ? String(design.chat_limit) : '5') +
      '</b></div></div></div>' +
      '</div><div>' +
      '<div class="card"><h3>History</h3>' +
      history(lots, spends) +
      '</div></div></div>';
    ctx.render(html);
    $$('.cr-pack button[data-pack]').forEach(function (b) {
      b.onclick = function () {
        buy(b.dataset.pack, b);
      };
    });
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

  return { screen: screen, summary: summary, refresh: refresh, credits: credits };
};
