/* Dayli for organisers: selling tickets through Dayli. Plain browser
 * JavaScript, no build.
 *   #/payouts           connect Stripe (where ticket money is paid), and each event's tickets
 *   #/tickets/<event>   one page: how it's going, the tickets (each edited in a
 *                       small popup), sale settings, and who's going (check in,
 *                       resend tickets, refund)
 *   #/checkin/<event>   the door: scan or type ticket codes
 * Admin: the Tickets tab (who may sell, the booking fee, the takings).
 * Data from supabase/migrations/20261101000100_tickets.sql and the
 * stripe-connect, ticket-refund, ticket-resend Edge Functions. */
(function () {
  'use strict';

  // --- pure helpers ----------------------------------------------------------
  // No page, no network: DayliTickets.logic (and module.exports, for the unit
  // tests in scripts/site/tickets.test.mjs). Prices and fees as HQ shows and
  // reads them: pinned by those tests, so change with care.

  function pounds(pence) {
    return '£' + (Number(pence || 0) / 100).toFixed(2);
  }
  function fee(s) {
    return Number(s.fee_percent) + '% + ' + Number(s.fee_fixed_pence) + 'p';
  }
  /** When Stripe pays sales into their bank, from the account's own payout schedule. */
  function payoutWhen(s) {
    var first = ' A new account’s first payout can take longer; your Stripe dashboard shows the dates.';
    var d = s ? Number(s.delay_days) : 0;
    if (s && s.interval === 'daily' && d > 0) return 'Stripe pays your sales into your bank about ' + d + ' day' + (d === 1 ? '' : 's') + ' after each payment.' + first;
    if (s && s.interval === 'weekly') return 'Stripe pays your sales into your bank once a week.' + first;
    if (s && s.interval === 'monthly') return 'Stripe pays your sales into your bank once a month.' + first;
    return 'Stripe sets when it pays your sales into your bank.' + first;
  }
  function money(pence) {
    return '£' + (Number(pence || 0) / 100).toFixed(2);
  }
  function penceOf(v) {
    v = String(v == null ? '' : v).replace(/[£,\s]/g, '');
    if (v === '') return null;
    // Only a plain amount like 5, 5.5 or 5.50: "5p" or "1e2" is refused, not guessed.
    if (!/^(\d+(\.\d*)?|\.\d+)$/.test(v)) return NaN;
    return Math.round(parseFloat(v) * 100);
  }
  function countOf(v) {
    v = String(v == null ? '' : v).trim();
    if (!v) return null;
    var x = parseInt(v, 10);
    return isNaN(x) || x < 1 || String(x) !== v.replace(/^0+(?=\d)/, '') ? NaN : x;
  }
  function poundsIn(p) {
    return p == null || isNaN(p) ? '' : (p / 100).toFixed(2);
  }
  function cleanCode(v) {
    return String(v || '').replace(/\s/g, '').toUpperCase();
  }
  function priceLabel(t) {
    if (t.pay_what_you_like) return 'Pay what you like' + (t.price_pence ? ', from ' + money(t.price_pence) : '');
    return t.price_pence ? money(t.price_pence) : 'Free';
  }
  function anyPaid(list) {
    return list.some(function (t) {
      return t.price_pence > 0 || t.pay_what_you_like;
    });
  }

  var logic = {
    pounds: pounds,
    fee: fee,
    payoutWhen: payoutWhen,
    money: money,
    penceOf: penceOf,
    countOf: countOf,
    poundsIn: poundsIn,
    cleanCode: cleanCode,
    priceLabel: priceLabel,
    anyPaid: anyPaid,
  };

  // The page itself. (Not indented a further level, to keep this change small.)
var DayliTickets = function (ctx) {
  var esc = ctx.esc;
  var $ = ctx.$;
  var $$ = ctx.$$;
  var rpc = ctx.rpc;
  var render = ctx.render;
  var notice = ctx.notice;
  var friendly = ctx.friendly;
  var toast = ctx.toast;
  var sb = ctx.sb;

  function invoke(name, body) {
    return sb.functions.invoke(name, { body: body }).then(function (res) {
      if (res.error) {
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
      }
      return res.data;
    });
  }
  function stripeError(err) {
    var m = String((err && err.message) || err || '');
    if (/stripe_not_configured/.test(m)) return 'Ticket sales aren’t open yet: Dayli’s Stripe account still needs connecting.';
    if (/not_approved/.test(m)) return 'Selling tickets isn’t switched on for your account yet.';
    return friendly(err);
  }
  function eventTitle(id) {
    return sb
      .from('public_events')
      .select('id, title, status, starts_at, ends_at, timezone')
      .eq('id', id)
      .maybeSingle()
      .then(function (r) {
        return r.data || { id: id, title: 'Your event' };
      });
  }

  // --- Payouts: connect Stripe ---------------------------------------------------------------


  function payouts(query) {
    ctx.loading();
    // Stripe's latest (and what it still needs, if anything).
    var stripeNow = null;
    invoke('stripe-connect', { action: 'status' })
      .then(
        function (st) {
          stripeNow = st || null;
        },
        function () {},
      )
      .then(function () {
        return Promise.all([
          sb.from('organisers').select('can_sell_tickets, stripe_account_id, stripe_ready').eq('user_id', ctx.uid()).maybeSingle(),
          sb
            .from('public_events')
            .select('id, title, status, starts_at, timezone')
            .eq('organiser_id', ctx.uid())
            .order('starts_at', { ascending: false })
            .limit(50),
          rpc('ticket_fee_settings', {}).catch(function () {
            return { fee_percent: 5, fee_fixed_pence: 30 };
          }),
        ]);
      })
      .then(function (r) {
        var o = (r[0] && r[0].data) || {};
        var events = (r[1] && r[1].data) || [];
        var f = r[2] || { fee_percent: 5, fee_fixed_pence: 30 };
        var status;
        if (!o.can_sell_tickets) {
          status =
            '<h3>Selling tickets through Dayli</h3><p class="sub">Selling tickets isn’t switched on for your account. Email <a href="mailto:admin@daylihq.co.uk">admin@daylihq.co.uk</a> and we’ll look at it. Until then, keep using your own ticket link on each event.</p>';
        } else if (!o.stripe_account_id) {
          status =
            '<h3>Connect Stripe to get paid</h3><p class="sub">Free tickets work already. For paid ones, ticket money goes straight to your own Stripe account, and Stripe pays it into your bank. Setting up takes about five minutes: your details, your bank account, and a check of who you are.</p>' +
            window.DayliStripeType('tk-biz') +
            '<button class="btn primary" id="tk-connect">Connect with Stripe</button>';
        } else if (!o.stripe_ready) {
          status = '<div class="pay-state">' + window.DayliStripeNeeds(stripeNow || {}, { esc: esc, go: 'tk-connect', check: 'tk-check', dash: 'tk-dash', restart: 'tk-restart', small: true }) + '</div>';
        } else {
          status =
            '<h3>Ready to sell tickets <span class="tag ok">connected</span></h3><p class="sub">Ticket money is paid into your Stripe account, and from there into your bank. ' +
            payoutWhen(stripeNow && stripeNow.payout_schedule) +
            '</p><button class="btn" id="tk-dash">Open your Stripe dashboard</button>';
        }
        render(
          '<div class="page-head"><div><h1>Tickets & payouts</h1><p class="muted">Sell tickets on your events through Dayli</p></div>' +
            (o.can_sell_tickets ? '<div class="controls"><a class="btn primary" href="#/scan">Scan tickets</a></div>' : '') +
            '</div>' +
            '<div class="card">' +
            status +
            '</div>' +
            '<div class="card"><h3>How it works</h3><p class="sub">Buyers pay on Stripe’s secure page, in the Dayli app or on the event’s web page (no account needed). A booking fee of ' +
            esc(fee(f)) +
            ' is added on top of each paid order for Dayli (or you can choose to pay it yourself). Stripe’s card fee (from 1.5% + 20p) comes out of your sales, and the money goes straight to your own Stripe account. Free tickets have no fee. Buyers get a ticket with a code for the door; you check them in from your phone. You can refund any order (the booking fee isn’t refunded), and cancelling an event refunds everyone in full.</p></div>' +
            (o.can_sell_tickets
              ? '<div class="card"><h3>Your events</h3>' +
                (events.length
                  ? events
                      .map(function (ev) {
                        return (
                          '<div class="hrow"><span>' +
                          esc(ev.title) +
                          (ev.status !== 'published' ? ' <span class="tag plain">' + esc(ev.status) + '</span>' : '') +
                          '</span><a class="btn small" href="#/tickets/' +
                          esc(ev.id) +
                          '">Tickets</a></div>'
                        );
                      })
                      .join('')
                  : '<p class="muted small">No events yet.</p>') +
                '</div>'
              : ''),
        );
        var c = $('#tk-connect');
        if (c)
          c.onclick = function () {
            ctx.setBusy(c, true, 'Opening Stripe…');
            invoke('stripe-connect', { action: 'start', business_type: $('input[name="tk-biz"]') ? window.DayliStripeType.value(document, 'tk-biz') : undefined }).then(
              function (d) {
                location.href = d.url;
              },
              function (err) {
                ctx.setBusy(c, false);
                toast(stripeError(err));
              },
            );
          };
        var restart = function (button, type, ask) {
          if (!window.confirm(ask)) return;
          ctx.setBusy(button, true, 'Opening Stripe…');
          invoke('stripe-connect', { action: 'restart', business_type: type }).then(
            function (d) {
              location.href = d.url;
            },
            function (err) {
              ctx.setBusy(button, false);
              toast(/account_ready/.test(String((err && err.message) || '')) ? 'Your Stripe account already takes payments, so there’s no need to start again.' : stripeError(err));
            },
          );
        };
        var again = $('#tk-restart');
        if (again)
          again.onclick = function () {
            restart(again, window.DayliStripeType.value(document, 'tk-restart-type'), 'Start again with a new Stripe account? Dayli will use the new one from now on.');
          };
        var me = $('#tk-restart-me');
        if (me)
          me.onclick = function () {
            restart(me, 'individual', 'Start again as yourself, with a new Stripe account? Dayli will use the new one from now on.');
          };
        var k = $('#tk-check');
        if (k)
          k.onclick = function () {
            payouts({ back: '1' });
          };
        var d = $('#tk-dash');
        if (d)
          d.onclick = function () {
            invoke('stripe-connect', { action: 'dashboard' }).then(
              function (r) {
                if (r.url) window.open(r.url, '_blank', 'noopener');
                else toast('Stripe has no dashboard for this account yet.');
              },
              function (err) {
                toast(stripeError(err));
              },
            );
          };
      })
      .catch(function (err) {
        render(notice('error', esc(friendly(err))));
      });
  }

  // --- One event's tickets: small helpers ----------------------------------------------------

  function localInput(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  }
  function fromLocal(v) {
    return v ? new Date(v).toISOString() : null;
  }
  function whenText(v) {
    return v ? new Date(v).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '';
  }

  // --- The Tickets screen ------------------------------------------------------------------------
  // One page: how it's going, the tickets (each with Edit), sale settings in
  // one line, and who's going with a ⋯ menu per booking. Changes happen in
  // small popups.

  function eventScreen(id, query) {
    ctx.loading();
    Promise.all([eventTitle(id), rpc('organiser_ticket_sales', { p_event: id })])
      .then(function (r) {
        page(id, r[0], r[1], query || {});
      })
      .catch(function (err) {
        render(notice('error', esc(friendly(err))));
      });
  }

  // The tickets as the popups edit them: each one's "after" is the ticket it
  // waits for (it goes on sale when that one sells out).
  function typeList(s) {
    var list = (s.types || [])
      .filter(function (t) {
        return !t.hidden;
      })
      .map(function (t) {
        return {
          id: t.id,
          name: t.name,
          price_pence: Number(t.price_pence || 0),
          pay_what_you_like: !!t.pay_what_you_like,
          quantity: t.quantity == null ? null : Number(t.quantity),
          max_per_order: t.max_per_order || 10,
          description: t.description || '',
          access_code: t.access_code || '',
          sales_start: t.sales_start || null,
          sales_end: t.sales_end || null,
          after_type: t.after_type || null,
          sold: Number(t.sold || 0),
        };
      });
    list.forEach(function (t) {
      t.after =
        list.filter(function (x) {
          return x.id && x.id === t.after_type;
        })[0] || null;
    });
    return list;
  }
  // To the server: a ticket always comes after the one it waits for.
  function typesOut(list) {
    var out = [];
    var pos = new Map();
    var place = function (t, depth) {
      if (pos.has(t) || depth > 20) return;
      if (t.after && list.indexOf(t.after) >= 0) place(t.after, depth + 1);
      pos.set(t, out.length);
      out.push(t);
    };
    list.forEach(function (t) {
      place(t, 0);
    });
    return out.map(function (t) {
      return {
        id: t.id || null,
        name: t.name,
        price_pence: t.price_pence || 0,
        pay_what_you_like: !!t.pay_what_you_like,
        quantity: t.quantity,
        max_per_order: t.max_per_order || 10,
        description: t.description || '',
        access_code: t.access_code || '',
        sales_start: t.sales_start,
        sales_end: t.sales_end,
        after: t.after && pos.has(t.after) ? pos.get(t.after) : null,
      };
    });
  }
  function settingsLine(list, s) {
    var lead =
      list.filter(function (t) {
        return !t.after;
      })[0] || list[0];
    if (!lead) return '';
    var start = lead.sales_start;
    var end = lead.sales_end;
    var bits = [
      (start && new Date(start) > new Date() ? 'On sale from ' + whenText(start) : 'On sale now') + ' until ' + (end ? whenText(end) : 'the event starts'),
      'up to ' + (lead.max_per_order || 10) + ' per booking',
    ];
    if (s.capacity) bits.push(s.capacity + ' places in all');
    if (anyPaid(list)) bits.push(s.fee_absorbed ? 'you pay the booking fee' : 'buyer pays the booking fee');
    return bits.join(' · ');
  }

  function page(id, ev, s, query) {
    var list = typeList(s);
    var tt = s.totals || {};
    var when = '';
    try {
      if (ev.starts_at) when = new Date(ev.starts_at).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: ev.timezone || 'Europe/London' }).replace(',', '');
    } catch (e) {
      when = '';
    }
    var paidOn = anyPaid(list);
    var rowsHtml = list
      .map(function (t, i) {
        var pct = t.quantity ? Math.min(100, Math.round((t.sold / t.quantity) * 100)) : 0;
        return (
          '<div class="tk-row"><b>' +
          esc(t.name) +
          (t.access_code ? ' <span class="tag plain">code</span>' : '') +
          '</b><span class="tk-p">' +
          esc(priceLabel(t)) +
          '</span><span class="tk-bar">' +
          (t.quantity ? '<i style="width: ' + pct + '%"></i>' : '') +
          '</span><span class="tk-n">' +
          (t.quantity ? t.sold + ' of ' + t.quantity + ' booked' : t.sold + ' booked') +
          (t.after ? '<small>On sale when ' + esc(t.after.name) + ' sells out</small>' : '') +
          '</span><button type="button" class="btn small" data-edit="' +
          i +
          '">Edit</button></div>'
        );
      })
      .join('');
    render(
      '<div class="page-head"><div><div class="label">' +
        esc([ev.title, when].filter(Boolean).join(' · ')) +
        '</div><h1>Tickets</h1></div><div class="controls"><a class="btn primary" href="#/checkin/' +
        esc(id) +
        '">Check in at the door</a>' +
        (ev.status === 'published' && ctx.share ? '<button type="button" class="btn" id="tk-share">Share link</button>' : '') +
        '</div></div>' +
        '<div id="tk-notice"></div>' +
        '<div class="grid g3 tk-kpis">' +
        ctx.kpi('Going', '<span id="tk-going">' + String(tt.tickets || 0) + '</span>' + (s.capacity ? ' <span class="tk-of">of ' + s.capacity + '</span>' : '') + '<span id="tk-going-eb" class="tk-of"></span>', '') +
        ctx.kpi('Money in', money((tt.gross_pence || 0) - (tt.refunded_pence || 0)), paidOn ? '<span class="tag plain">paid out by Stripe</span>' : '') +
        ctx.kpi('Checked in', String(tt.checked_in || 0), '') +
        '</div>' +
        '<div class="card"><h3>Your tickets</h3>' +
        (list.length ? rowsHtml : '<p class="muted small">No tickets yet. Add one: free, paid, or both.</p>') +
        '<button type="button" class="linkish tk-add" id="tk-add">+ Add a ticket</button>' +
        (list.length ? '<div class="tk-set">' + esc(settingsLine(list, s)) + ' · <button type="button" class="linkish" id="tk-settings">Change</button></div>' : '') +
        '</div>' +
        '<div id="tk-eb"></div>' +
        whoHtml(s),
    );
    // One number of tickets: Going counts the Eventbrite sales too, when the event is linked.
    sb.from('event_ticket_links')
      .select('sold')
      .eq('event_id', id)
      .maybeSingle()
      .then(function (r) {
        var eb = r && r.data && r.data.sold;
        if (!eb || !$('#tk-going')) return;
        $('#tk-going').textContent = String((tt.tickets || 0) + eb);
        $('#tk-going-eb').textContent = ' (' + eb + ' on Eventbrite)';
      });
    // Sales of the same event on Eventbrite, when they link it (eventbrite.js).
    if (window.DayliEventbrite && $('#tk-eb')) {
      window.DayliEventbrite.mount($('#tk-eb'), { sb: sb, esc: esc, toast: toast, friendly: friendly, setBusy: ctx.setBusy }, ev, query);
    }
    var paidNote = function () {
      if (!s.can_sell)
        return notice('info', 'Selling tickets through Dayli isn’t switched on for your account yet. You can set tickets up now; they go on sale once it is. <a href="#/payouts">More</a>');
      if (paidOn && !s.stripe_ready)
        return notice('info', 'Free tickets are on sale; paid ones go on sale once you connect Stripe, so you can be paid. <a href="#/payouts">Connect Stripe</a>');
      if (s.event_status !== 'published' && list.length) return notice('info', 'Tickets go on sale when you publish the event.');
      return '';
    };
    $('#tk-notice').innerHTML = paidNote();
    var reload = function () {
      eventScreen(id);
    };
    var save = function (next, settings, btn, done) {
      var first = !(s.types || []).some(function (t) {
        return !t.hidden;
      });
      if (btn) ctx.setBusy(btn, true, 'Saving…');
      return rpc('organiser_ticket_types_save', { p_event: id, p_types: typesOut(next), p_settings: settings || {} }).then(
        function () {
          if (done) done();
          toast('Saved');
          var plan = { mode: anyPaid(next) ? 'paid' : 'free', others: [] };
          stripeFirst(plan, s, function () {
            if (first) offerPublish(id, reload);
            else reload();
          });
        },
        function (err) {
          if (btn) ctx.setBusy(btn, false);
          var m = String((err && err.message) || '');
          toast(/bad_code/.test(m) ? 'Codes are 3 to 20 letters or numbers.' : /bad_release/.test(m) ? 'A ticket can only wait for one that comes before it.' : friendly(err));
        },
      );
    };
    $$('[data-edit]').forEach(function (b) {
      b.onclick = function () {
        ticketPopup(list, s, list[Number(b.dataset.edit)], save);
      };
    });
    $('#tk-add').onclick = function () {
      ticketPopup(list, s, null, save);
    };
    var st = $('#tk-settings');
    if (st)
      st.onclick = function () {
        settingsPopup(list, s, save);
      };
    var sh = $('#tk-share');
    if (sh)
      sh.onclick = function () {
        ctx.share(id);
      };
    // #/tickets/<id>?share=1 (the weekly report's button) opens the share
    // popup with the event's link and Copy button straight away.
    if (sh && query && query.share != null) ctx.share(id);
    bindWho(id, s, ev);
  }

  // A small popup on the page. Returns { box, close }.
  function popup(html, wide) {
    var box = document.createElement('div');
    box.className = 'pp-wrap';
    box.innerHTML = '<div class="pp-dim"></div><div class="pp-modal tk-pop' + (wide ? ' wide' : '') + '" role="dialog" aria-modal="true">' + html + '</div>';
    document.body.appendChild(box);
    var onKey = function (e) {
      if (e.key === 'Escape') close();
    };
    var close = function () {
      box.remove();
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('hashchange', close);
    };
    document.addEventListener('keydown', onKey);
    window.addEventListener('hashchange', close);
    $('.pp-dim', box).onclick = close;
    $$('[data-close]', box).forEach(function (b) {
      b.onclick = close;
    });
    return { box: box, close: close };
  }

  var PICKS = [
    ['early', 'Early bird'],
    ['u16', 'Under 16s'],
    ['guest', 'Guest list (with a code)'],
    ['vip', 'VIP'],
    ['other', 'Something else'],
  ];

  // Edit a ticket (t), or add one (t null).
  function ticketPopup(list, s, t, save) {
    var adding = !t;
    var sold = t ? t.sold : 0;
    var d = t
      ? { name: t.name, paid: t.price_pence > 0 || t.pay_what_you_like, price: t.price_pence, qty: t.quantity, code: t.access_code, desc: t.description, pwyl: t.pay_what_you_like }
      : { name: '', paid: false, price: null, qty: null, code: '', desc: '', pwyl: false };
    var pick = adding ? (list.length ? '' : 'other') : '';
    var waitFor = null;
    var parents = list.filter(function (x) {
      return !x.after && !list.some(function (y) {
        return y.after === x;
      });
    });
    var priceLocked = !!(t && sold && (t.price_pence > 0 || t.pay_what_you_like));
    var html = function () {
      var lockNote = priceLocked ? '<p class="tk-note">' + sold + ' booked already, so the price stays as it is. To charge a new price, add another ticket.</p>' : '';
      var feeNote = !d.paid
        ? 'Free tickets have no booking fee.'
        : s.fee_absorbed
          ? 'The buyer pays the price you set. Dayli’s booking fee comes out of it.'
          : 'Dayli’s booking fee is added on top for the buyer. You get ' + (d.price ? money(d.price) : 'the full price') + ' per ticket.';
      return (
        '<h2>' + (adding ? 'Add a ticket' : 'Edit ticket') + '</h2>' +
        '<p class="pp-lead">' +
        (adding ? 'Start from one of these, or make your own.' : esc(t.name) + ' · ' + sold + ' booked so far') +
        '</p>' +
        (adding
          ? '<div class="tk-picks">' +
            PICKS.map(function (p) {
              return '<button type="button" class="' + (p[0] === pick ? 'on' : '') + '" data-pick="' + p[0] + '">' + p[1] + '</button>';
            }).join('') +
            '</div>'
          : '') +
        '<label class="field"><span>Name</span><input type="text" maxlength="60" data-v="name" value="' + esc(d.name) + '" /></label>' +
        '<div class="two"><div class="field"><span>Price</span><div class="seg tk-seg"><button type="button" data-paid="0" class="' + (d.paid ? '' : 'on') + '"' + (priceLocked ? ' disabled' : '') + '>Free</button><button type="button" data-paid="1" class="' + (d.paid ? 'on' : '') + '"' + (priceLocked ? ' disabled' : '') + '>Paid</button></div>' +
        (d.paid ? '<span class="pound tk-price"><input type="text" inputmode="decimal" data-v="price" placeholder="5.00" value="' + esc(poundsIn(d.price)) + '"' + (priceLocked ? ' disabled' : '') + ' /></span>' : '') +
        (d.pwyl ? '<small class="muted">Pay what you like: this is the lowest price.</small>' : '') +
        '</div><label class="field"><span>Places</span><input type="number" min="1" data-v="qty" placeholder="No limit" value="' + esc(d.qty || '') + '" /></label></div>' +
        lockNote +
        '<p class="tk-note">' + feeNote + '</p>' +
        (adding && pick === 'early' && parents.length
          ? '<label class="field"><span>When these sell out, put this on sale</span><select data-v="wait"><option value="">Nothing: sell them at the same time</option>' +
            parents
              .map(function (x, i) {
                return '<option value="' + i + '"' + (waitFor === x ? ' selected' : '') + '>' + esc(x.name + ' · ' + priceLabel(x)) + '</option>';
              })
              .join('') +
            '</select></label>' +
            (waitFor ? '<p class="tk-note">' + esc(waitFor.name) + ' stays hidden until the early birds are gone, then goes on sale by itself.</p>' : '')
          : '') +
        (t && t.after ? '<p class="tk-note">Goes on sale when ' + esc(t.after.name) + ' sells out.</p>' : '') +
        '<div class="tk-tog"><span><b>Only with a code</b><small>For a guest list or members. You give people the code.</small></span><label class="tk-sw"><input type="checkbox" data-v="codeon"' + (d.code ? ' checked' : '') + ' /><i></i></label></div>' +
        (d.code !== '' || d.codeOpen ? '<label class="field"><span>The code</span><input type="text" maxlength="20" data-v="code" placeholder="e.g. MEMBERS" value="' + esc(d.code) + '" style="text-transform: uppercase; max-width: 220px" /></label>' : '') +
        '<div class="tk-tog"><span><b>Note for buyers</b><small>e.g. “Includes a drink on arrival”</small></span>' +
        (d.desc || d.descOpen ? '' : '<button type="button" class="linkish" data-v="descadd">Add</button>') +
        '</div>' +
        (d.desc || d.descOpen ? '<label class="field"><input type="text" maxlength="200" data-v="desc" value="' + esc(d.desc) + '" /></label>' : '') +
        '<div class="pp-acts tk-acts">' +
        (adding ? '' : '<button type="button" class="linkish tk-stop" data-v="stop">Stop selling</button>') +
        '<span class="r"><button type="button" class="btn" data-close>Cancel</button><button type="button" class="btn primary" data-v="save">' + (adding ? 'Add ticket' : 'Save') + '</button></span></div>'
      );
    };
    var pop = popup('');
    var modal = $('.pp-modal', pop.box);
    var read = function () {
      var g = function (k) {
        var el = $('[data-v=' + k + ']', modal);
        return el ? el.value : null;
      };
      if (g('name') !== null) d.name = g('name');
      if (g('price') !== null) d.price = penceOf(g('price'));
      if (g('qty') !== null) d.qty = countOf(g('qty'));
      if (g('code') !== null) d.code = cleanCode(g('code'));
      if (g('desc') !== null) d.desc = g('desc');
    };
    var draw = function () {
      modal.innerHTML = html();
      $$('[data-close]', modal).forEach(function (b) {
        b.onclick = pop.close;
      });
      $$('[data-pick]', modal).forEach(function (b) {
        b.onclick = function () {
          read();
          pick = b.dataset.pick;
          var cheapest = list
            .filter(function (x) {
              return x.price_pence > 0;
            })
            .sort(function (x, y) {
              return x.price_pence - y.price_pence;
            })[0];
          waitFor = null;
          if (pick === 'early') {
            d.name = 'Early bird';
            d.paid = true;
            d.price = cheapest ? Math.max(50, Math.round((cheapest.price_pence * 0.8) / 50) * 50) : null;
            d.qty = d.qty || 10;
            waitFor = cheapest && parents.indexOf(cheapest) >= 0 ? cheapest : null;
          } else if (pick === 'u16') {
            d.name = 'Under 16s';
          } else if (pick === 'guest') {
            d.name = 'Guest list';
            d.paid = false;
            d.price = 0;
            d.codeOpen = true;
          } else if (pick === 'vip') {
            d.name = 'VIP';
            d.paid = true;
          } else d.name = '';
          draw();
          var n = $('[data-v=name]', modal);
          if (pick === 'other' && n) n.focus();
        };
      });
      $$('[data-paid]', modal).forEach(function (b) {
        b.onclick = function () {
          read();
          d.paid = b.dataset.paid === '1';
          if (!d.paid) d.price = 0;
          draw();
          var pr = $('[data-v=price]', modal);
          if (pr && d.paid) pr.focus();
        };
      });
      var pr = $('[data-v=price]', modal);
      if (pr)
        pr.oninput = function () {
          read();
          var note = $$('.tk-note', modal);
          if (note.length && d.paid && !s.fee_absorbed) note[note.length - 1 - (t && t.after ? 1 : 0)].textContent = 'Dayli’s booking fee is added on top for the buyer. You get ' + (d.price ? money(d.price) : 'the full price') + ' per ticket.';
        };
      var wait = $('[data-v=wait]', modal);
      if (wait)
        wait.onchange = function () {
          read();
          waitFor = wait.value === '' ? null : parents[Number(wait.value)];
          draw();
        };
      var codeOn = $('[data-v=codeon]', modal);
      codeOn.onchange = function () {
        read();
        d.codeOpen = codeOn.checked;
        if (!codeOn.checked) d.code = '';
        draw();
        var c = $('[data-v=code]', modal);
        if (c) c.focus();
      };
      var da = $('[data-v=descadd]', modal);
      if (da)
        da.onclick = function () {
          read();
          d.descOpen = true;
          draw();
          $('[data-v=desc]', modal).focus();
        };
      var stop = $('[data-v=stop]', modal);
      if (stop)
        stop.onclick = function () {
          var q = sold
            ? 'Stop selling ' + t.name + '? The ' + sold + (sold === 1 ? ' person who’s' : ' people who’ve') + ' booked keep their tickets.'
            : 'Remove ' + t.name + '?';
          if (!confirm(q)) return;
          var next = list.filter(function (x) {
            return x !== t;
          });
          next.forEach(function (x) {
            if (x.after === t) x.after = t.after;
          });
          save(next, null, stop, pop.close);
        };
      $('[data-v=save]', modal).onclick = function () {
        read();
        var name = String(d.name || '').trim();
        if (!name) return toast('Give the ticket a name.');
        if (d.paid && !priceLocked) {
          if (d.price === null || isNaN(d.price)) return toast('Enter a price, or choose Free.');
          if (d.price < 50 && !(d.pwyl && d.price === 0)) return toast('A paid ticket must be at least 50p.');
        }
        if (typeof d.qty === 'number' && isNaN(d.qty)) return toast('Places must be a whole number.');
        if (d.qty && d.qty < sold) return toast(sold + ' are booked already, so places can’t go below that.');
        if ((d.code || d.codeOpen) && !/^[A-Z0-9]{3,20}$/.test(d.code)) return toast('Codes are 3 to 20 letters or numbers.');
        if (waitFor && !d.qty) return toast('Set how many early bird places, so Dayli knows when they’ve sold out.');
        var next = list.slice();
        var lead =
          list.filter(function (x) {
            return !x.after;
          })[0] || null;
        var item = t || {
          id: null,
          sold: 0,
          after: null,
          max_per_order: lead ? lead.max_per_order : 10,
          sales_start: lead ? lead.sales_start : null,
          sales_end: lead ? lead.sales_end : null,
          pay_what_you_like: false,
        };
        item.name = name.slice(0, 60);
        if (!priceLocked) item.price_pence = d.paid ? d.price : 0;
        item.quantity = d.qty || null;
        item.access_code = d.code || '';
        item.description = String(d.desc || '').trim();
        if (!t) {
          next.push(item);
          if (waitFor) {
            waitFor.after = item;
            waitFor.sales_start = null;
          }
        }
        save(next, null, this, pop.close);
      };
      var first = $('[data-v=name]', modal);
      if (first && adding && !pick) first.focus();
    };
    draw();
  }

  function settingsPopup(list, s, save) {
    var lead =
      list.filter(function (x) {
        return !x.after;
      })[0] || list[0];
    var d = {
      startOn: !!(lead.sales_start && new Date(lead.sales_start) > new Date()),
      start: localInput(lead.sales_start),
      endOn: !!lead.sales_end,
      end: localInput(lead.sales_end),
      per: lead.max_per_order || 10,
      absorb: !!s.fee_absorbed,
      cap: s.capacity || null,
    };
    var paid = anyPaid(list);
    var pop = popup('', true);
    var modal = $('.pp-modal', pop.box);
    var seg = function (key, a, b, on) {
      return '<div class="seg tk-seg"><button type="button" data-seg="' + key + '" data-val="0" class="' + (on ? '' : 'on') + '">' + a + '</button><button type="button" data-seg="' + key + '" data-val="1" class="' + (on ? 'on' : '') + '">' + b + '</button></div>';
    };
    var read = function () {
      var g = function (k) {
        var el = $('[data-v=' + k + ']', modal);
        return el ? el.value : null;
      };
      if (g('start') !== null) d.start = g('start');
      if (g('end') !== null) d.end = g('end');
      if (g('cap') !== null) d.cap = countOf(g('cap'));
    };
    var draw = function () {
      modal.innerHTML =
        '<h2>Sale settings</h2><p class="pp-lead">For all tickets to this event.</p>' +
        '<div class="tk-srow"><b>Tickets go on sale</b>' + seg('start', 'Now', 'From a date', d.startOn) +
        (d.startOn ? '<input type="datetime-local" data-v="start" value="' + esc(d.start) + '" />' : '') + '</div>' +
        '<div class="tk-srow"><b>Stop selling</b>' + seg('end', 'When it starts', 'Earlier', d.endOn) +
        (d.endOn ? '<input type="datetime-local" data-v="end" value="' + esc(d.end) + '" />' : '') + '</div>' +
        '<div class="tk-srow"><b>Most tickets in one booking</b><div class="tk-step"><button type="button" data-step="-1" aria-label="Fewer">−</button><span>' + d.per + '</span><button type="button" data-step="1" aria-label="More">+</button></div></div>' +
        '<div class="tk-srow"><b>Total places for the event</b><input type="number" min="1" data-v="cap" placeholder="No limit" value="' + esc(d.cap || '') + '" style="max-width: 140px" /><small>Sales stop at this number, whichever tickets sell. Leave empty for no limit.</small></div>' +
        (paid
          ? '<div class="tk-srow"><b>Booking fee</b>' + seg('absorb', 'Buyer pays it', 'We pay it', d.absorb) +
            '<small>' + (d.absorb ? 'We pay: the buyer pays the ticket price and Dayli’s booking fee comes out of your money.' : 'Buyer pays: the fee is added on top of the ticket price, so you get the full price.') + '</small></div>'
          : '') +
        '<div class="pp-acts tk-acts"><span class="r"><button type="button" class="btn" data-close>Cancel</button><button type="button" class="btn primary" data-v="save">Save</button></span></div>';
      $$('[data-close]', modal).forEach(function (b) {
        b.onclick = pop.close;
      });
      $$('[data-seg]', modal).forEach(function (b) {
        b.onclick = function () {
          read();
          var on = b.dataset.val === '1';
          if (b.dataset.seg === 'start') d.startOn = on;
          else if (b.dataset.seg === 'end') d.endOn = on;
          else d.absorb = on;
          draw();
        };
      });
      $$('[data-step]', modal).forEach(function (b) {
        b.onclick = function () {
          read();
          d.per = Math.max(1, Math.min(50, d.per + Number(b.dataset.step)));
          draw();
        };
      });
      $('[data-v=save]', modal).onclick = function () {
        read();
        if (d.startOn && !d.start) return toast('Choose when tickets go on sale.');
        if (d.endOn && !d.end) return toast('Choose when to stop selling.');
        var start = d.startOn ? fromLocal(d.start) : null;
        var end = d.endOn ? fromLocal(d.end) : null;
        if (start && end && new Date(end) <= new Date(start)) return toast('Sales must stop after they start.');
        if (typeof d.cap === 'number' && isNaN(d.cap)) return toast('Total places must be a whole number.');
        list.forEach(function (x) {
          x.max_per_order = d.per;
          x.sales_end = end;
          if (!x.after) x.sales_start = start;
        });
        var settings = { capacity: d.cap || null };
        if (paid) settings.absorb_fee = d.absorb;
        save(list, settings, this, pop.close);
      };
    };
    draw();
  }

  // --- Who's going ----------------------------------------------------------------------------

  function whoHtml(s) {
    var orders = s.orders || [];
    return (
      '<div class="card"><div class="tk-whohd"><h3>Who’s going</h3>' +
      (orders.length ? '<button type="button" class="linkish" id="tk-csv">Download list</button>' : '') +
      '</div>' +
      (orders.length
        ? '<input type="search" class="tk-search" id="tk-search" placeholder="Search by name" aria-label="Search by name" />' +
          '<div class="scroll-x"><table class="tk-who"><thead><tr><th>Name</th><th>Tickets</th><th class="r">Paid</th><th></th></tr></thead><tbody>' +
          orders
            .map(function (o, i) {
              var paid = Number(o.subtotal_pence || 0) - Math.min(Number(o.refunded_pence || 0), Number(o.subtotal_pence || 0));
              var tags = '';
              if (o.status === 'refunded') tags += ' <span class="tag warn">refunded</span>';
              else if (o.status === 'part_refunded') tags += ' <span class="tag warn">part refunded</span>';
              else if (o.ticket_count && o.checked_count >= o.ticket_count) tags += ' <span class="tag ok">checked in</span>';
              else if (o.checked_count) tags += ' <span class="tag plain">' + o.checked_count + ' of ' + o.ticket_count + ' in</span>';
              return (
                '<tr data-name="' + esc(String(o.buyer || '').toLowerCase()) + '"><td>' + esc(o.buyer || '') + tags + '</td><td>' + esc(o.items || '') + '</td><td class="r">' +
                (o.subtotal_pence ? money(paid) : '–') +
                '</td><td class="r"><button type="button" class="tk-dots" data-menu="' + i + '" aria-label="More for ' + esc(o.buyer || 'this booking') + '">⋯</button></td></tr>'
              );
            })
            .join('') +
          '</tbody></table></div><p class="muted small" id="tk-none" hidden>No one by that name.</p>'
        : '<p class="muted small">No one yet. Share the link to get people booking.</p>') +
      '</div>'
    );
  }

  function bindWho(id, s, ev) {
    var orders = s.orders || [];
    var search = $('#tk-search');
    if (search)
      search.oninput = function () {
        var q = search.value.trim().toLowerCase();
        var shown = 0;
        $$('.tk-who tbody tr').forEach(function (tr) {
          var hit = !q || tr.dataset.name.indexOf(q) >= 0;
          tr.hidden = !hit;
          if (hit) shown++;
        });
        $('#tk-none').hidden = shown > 0;
      };
    var menu = null;
    var closeMenu = function () {
      if (!menu) return;
      menu.remove();
      menu = null;
      document.removeEventListener('click', outside, true);
      window.removeEventListener('scroll', closeMenu, true);
    };
    var outside = function (e) {
      if (menu && !menu.contains(e.target)) closeMenu();
    };
    $$('[data-menu]').forEach(function (b) {
      b.onclick = function (e) {
        e.stopPropagation();
        var was = menu && menu.dataset.for === b.dataset.menu;
        closeMenu();
        if (was) return;
        var o = orders[Number(b.dataset.menu)];
        var live = o.status === 'paid' || o.status === 'part_refunded';
        var owed = Number(o.subtotal_pence || 0) - Math.min(Number(o.refunded_pence || 0), Number(o.subtotal_pence || 0));
        var items = [];
        if (live && o.checked_count < o.ticket_count) items.push(['in', 'Mark as checked in']);
        if (live && o.guest) items.push(['resend', 'Resend tickets']);
        if (o.status === 'paid' && o.subtotal_pence > 0) items.push(['refund', 'Refund ' + money(owed)]);
        menu = document.createElement('div');
        menu.className = 'tk-menu';
        menu.dataset.for = b.dataset.menu;
        menu.innerHTML = items.length
          ? items
              .map(function (it) {
                return (it[0] === 'refund' && items.length > 1 ? '<hr />' : '') + '<button type="button" data-act="' + it[0] + '"' + (it[0] === 'refund' ? ' class="red"' : '') + '>' + esc(it[1]) + '</button>';
              })
              .join('')
          : '<p>' + (o.status === 'refunded' ? 'Refunded. Nothing more to do.' : 'All checked in.') + '</p>';
        document.body.appendChild(menu);
        var r = b.getBoundingClientRect();
        var top = r.bottom + window.scrollY + 4;
        if (r.bottom + menu.offsetHeight + 8 > window.innerHeight) top = r.top + window.scrollY - menu.offsetHeight - 4;
        menu.style.top = top + 'px';
        menu.style.left = Math.max(8, r.right + window.scrollX - menu.offsetWidth) + 'px';
        setTimeout(function () {
          document.addEventListener('click', outside, true);
          window.addEventListener('scroll', closeMenu, true);
        }, 0);
        $$('[data-act]', menu).forEach(function (a) {
          a.onclick = function () {
            var act = a.dataset.act;
            closeMenu();
            if (act === 'in') {
              rpc('organiser_order_check_in', { p_order: o.id }).then(
                function (n) {
                  toast(n ? (n === 1 ? 'Checked in' : n + ' tickets checked in') : 'Already checked in');
                  eventScreen(id);
                },
                function (err) {
                  toast(friendly(err));
                },
              );
            } else if (act === 'resend') {
              invoke('ticket-resend', { order_id: o.id }).then(
                function () {
                  toast('Tickets sent again to ' + (o.buyer || 'them') + '’s email');
                },
                function (err) {
                  var m = String((err && err.message) || '');
                  toast(/too_soon/.test(m) ? 'Their tickets were emailed in the last 10 minutes. Try again a bit later.' : /not_sent/.test(m) ? 'The email didn’t go. Try again in a moment.' : friendly(err));
                },
              );
            } else if (act === 'refund') {
              if (!confirm('Refund ' + (o.buyer || 'this booking') + ' ' + money(owed) + '? They get their ticket money back and their tickets stop working. Dayli’s booking fee isn’t refunded (buyers are told before they pay); cancelling the event refunds everything.')) return;
              invoke('ticket-refund', { order_id: o.id }).then(
                function () {
                  toast('Refunded');
                  eventScreen(id);
                },
                function (err) {
                  toast(stripeError(err));
                },
              );
            }
          };
        });
      };
    });
    window.addEventListener('hashchange', closeMenu, { once: true });
    var csv = $('#tk-csv');
    if (csv)
      csv.onclick = function () {
        var lines = [['Name', 'Tickets', 'Paid (£)', 'Refunded (£)', 'Checked in', 'Status', 'Booked at']];
        orders.forEach(function (o) {
          lines.push([o.buyer || '', o.items || '', (o.subtotal_pence / 100).toFixed(2), ((o.refunded_pence || 0) / 100).toFixed(2), (o.checked_count || 0) + ' of ' + (o.ticket_count || 0), o.status, o.paid_at || '']);
        });
        var text =
          '﻿' +
          lines
            .map(function (l) {
              return l
                .map(function (c) {
                  c = String(c);
                  return /[",\n]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c;
                })
                .join(',');
            })
            .join('\r\n');
        var a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
        a.download = 'going-' + (ev.title || 'event').toLowerCase().replace(/[^a-z0-9]+/g, '-') + '.csv';
        document.body.appendChild(a);
        a.click();
        setTimeout(function () {
          URL.revokeObjectURL(a.href);
          a.remove();
        }, 500);
      };
  }

  // --- Paid tickets with no Stripe: set it up now -------------------------------------------------

  // Saved paid tickets while Stripe isn't connected (or isn't finished): they
  // can't go on sale until it is, so say so and offer to set it up now.
  // then() carries on (the publish question) if they'd rather do it later.
  function stripeFirst(p, s, then) {
    var paid = p.mode !== 'free' || p.others.some(function (o) {
      return o.price;
    });
    if (!paid || !s || s.stripe_ready) return then();
    var box = document.createElement('div');
    box.className = 'pp-wrap';
    box.innerHTML =
      '<div class="pp-dim"></div><div class="pp-modal" role="dialog" aria-modal="true" aria-labelledby="sf-h">' +
      '<div class="pp-kick">Tickets saved</div><h2 id="sf-h">Set up card payments to sell them</h2>' +
      '<p class="pp-lead">Paid tickets go on sale once Stripe is set up, so the money can go straight to your bank. It takes about five minutes: your details, your bank account and a quick check of who you are. One set-up covers your events, games and team payments.</p>' +
      '<div class="notice error" id="sf-err" hidden></div>' +
      '<div class="pp-acts"><button type="button" class="btn" id="sf-later">Later</button><button type="button" class="btn primary" id="sf-go">' +
      (s.stripe_connected ? 'Carry on with Stripe' : 'Set up card payments') +
      '</button></div></div>';
    document.body.appendChild(box);
    var close = function () {
      box.remove();
    };
    $('#sf-later', box).onclick = function () {
      close();
      then();
    };
    $('.pp-dim', box).onclick = function () {
      close();
      then();
    };
    $('#sf-go', box).onclick = function () {
      var btn = this;
      ctx.setBusy(btn, true, 'Opening Stripe…');
      invoke('payout-setup', { action: 'start' }).then(
        function (r) {
          if (r && r.url) location.href = r.url;
          else {
            ctx.setBusy(btn, false);
            location.hash = '#/payments';
            close();
          }
        },
        function (err) {
          ctx.setBusy(btn, false);
          var e = $('#sf-err', box);
          e.textContent = friendly(err);
          e.hidden = false;
        },
      );
    };
  }

  // After saving tickets on a draft: "Publish your event now?", with the card
  // as people will see it and what's still missing. after() runs either way.
  function offerPublish(id, after) {
    Promise.all([
      sb
        .from('public_events')
        .select('id, title, description, cover_image_path, starts_at, timezone, lat, lon, venue_name, status')
        .eq('id', id)
        .maybeSingle()
        .then(function (r) {
          return r.data;
        }),
      rpc('organiser_ticket_sales', { p_event: id }),
      rpc('ticket_test_sales').catch(function () {
        return false;
      }),
    ]).then(
      function (r) {
        var ev = r[0];
        var s = r[1];
        var test = r[2] === true;
        if (!ev || ev.status === 'published') return after();
        var types = (s.types || []).filter(function (t) {
          return !t.hidden;
        });
        var prices = types.map(function (t) {
          return t.price_pence;
        });
        var from = prices.length ? Math.min.apply(null, prices) : 0;
        var paid = types.some(function (t) {
          return t.price_pence > 0 || t.pay_what_you_like;
        });
        var when = '';
        if (ev.starts_at) {
          var d = new Date(ev.starts_at);
          var z = ev.timezone || 'Europe/London';
          try {
            when = (
              d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: z }).replace(',', '') +
              ' · ' +
              d.toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: z }).replace(':00', '').replace(/\s/g, '')
            ).toUpperCase();
          } catch (e) {
            when = d.toDateString();
          }
        }
        var words = String(ev.description || '').trim().split(/\s+/).filter(Boolean).length;
        var items = [
          [!!(ev.title && ev.cover_image_path && words >= 10), 'Title, picture and description'],
          [!!(ev.starts_at && new Date(ev.starts_at) > new Date() && ev.lat != null), 'Date and place on the map'],
          [types.length > 0, (types.length === 1 ? '1 kind of ticket, ' : types.length + ' kinds of ticket, ') + (from ? 'from ' + pounds(from).replace('.00', '') : 'free')],
        ];
        if (!ctx.isVerified()) items.push([false, 'Email confirmed']);
        var noteText = !paid || s.stripe_ready
          ? ''
          : test
            ? 'Test sales are on: people can get these tickets in the Dayli app and nothing is charged. Real payments start once your payouts are connected.'
            : 'Payouts aren’t connected yet. People can see the event and ask to be told; paid tickets go on sale the moment you connect them.';
        var cover = ev.cover_image_path && ctx.coverUrl ? ctx.coverUrl(ev.cover_image_path) : '';
        var box = document.createElement('div');
        box.className = 'pp-wrap';
        box.innerHTML =
          '<div class="pp-dim"></div><div class="pp-modal" role="dialog" aria-modal="true" aria-labelledby="pp-h">' +
          '<div class="pp-kick">Tickets saved</div><h2 id="pp-h">Publish your event now?</h2>' +
          '<p class="pp-lead">It goes into Discover for people nearby' + (types.length ? ', with tickets in the Dayli app.' : '.') + '</p>' +
          '<div class="pp-card"><div class="pp-pic"' + (cover ? ' style="background-image: url(&quot;' + esc(cover) + '&quot;)"' : '') + '></div><div><div class="pp-when">' + esc(when) + '</div><div class="pp-title">' + esc(ev.title || 'Your event') + '</div><div class="pp-meta">' +
          esc([ev.venue_name, from ? 'from ' + pounds(from).replace('.00', '') : types.length ? 'free' : '', s.capacity ? s.capacity + ' places' : ''].filter(Boolean).join(' · ')) +
          '</div></div></div>' +
          '<ul class="pp-chk">' +
          items
            .map(function (it) {
              return '<li class="' + (it[0] ? 'ok' : '') + '"><i></i>' + esc(it[1]) + '</li>';
            })
            .join('') +
          '</ul>' +
          (noteText ? '<div class="pp-note">' + esc(noteText) + '</div>' : '') +
          '<div class="notice error" id="pp-err" hidden></div>' +
          '<div class="pp-acts"><button type="button" class="btn" id="pp-no">Not yet, keep as draft</button><button type="button" class="btn primary" id="pp-yes">Publish now</button></div></div>';
        document.body.appendChild(box);
        var close = function () {
          box.remove();
          document.removeEventListener('keydown', onKey);
        };
        var onKey = function (e) {
          if (e.key === 'Escape') {
            close();
            after();
          }
        };
        document.addEventListener('keydown', onKey);
        $('#pp-no', box).onclick = function () {
          close();
          toast('Kept as a draft. Publish it from Events when you’re ready.');
          after();
        };
        $('.pp-dim', box).onclick = $('#pp-no', box).onclick;
        $('#pp-yes', box).onclick = function () {
          if (!ctx.isVerified()) {
            close();
            toast('Confirm your email first, then publish.');
            return ctx.go('#/verify');
          }
          var btn = this;
          ctx.setBusy(btn, true, 'Publishing…');
          rpc('public_event_set_status', { p_id: id, p_status: 'published' }).then(
            function () {
              close();
              after();
              if (ctx.showLive) ctx.showLive(id);
              else toast('Published. People can find it now.');
            },
            function (err) {
              ctx.setBusy(btn, false);
              var e = $('#pp-err', box);
              e.textContent = friendly(err);
              e.hidden = false;
            },
          );
        };
        $('#pp-yes', box).focus();
      },
      function () {
        after();
      },
    );
  }

  // --- Check-in at the door ------------------------------------------------------------------------

  // The scanner (door-scan.js): camera or typed codes, how many are in, and the
  // guest list kept on the phone so it carries on without signal.
  var scanner = null;
  function stopCamera() {
    if (scanner) {
      scanner.stop();
      scanner = null;
    }
  }

  var DOOR_SITE = 'https://daylihq.co.uk/door/#';
  function checkin(id) {
    stopCamera();
    eventTitle(id).then(function (ev) {
      render(
        '<div class="page-head"><div><h1>Check in</h1><p class="muted">' +
          esc(ev.title) +
          '</p></div><div class="controls"><a class="btn" href="#/tickets/' +
          esc(id) +
          '">Back to tickets</a></div></div>' +
          '<div class="card door-card" id="ci-door"></div>' +
          '<div class="card"><h3>Helpers at the door</h3><p class="muted small">Send a helper a door link: they scan tickets for this event on their own phone, with no Dayli login. It works until a day after the event, or until you turn it off.</p>' +
          '<div id="ci-links" class="door-links"></div>' +
          '<form id="ci-link-form" class="row door-link-form"><input type="text" name="label" maxlength="40" placeholder="Who’s it for? e.g. Front door or Sam" /><button class="btn" type="submit">Make a door link</button></form></div>',
      );
      scanner = window.DayliDoor.mount($('#ci-door'), {
        list: function () {
          return rpc('ticket_door_list', { p_event: id, p_token: null });
        },
        check: function (code) {
          return rpc('organiser_check_in', { p_event: id, p_code: code });
        },
        sync: function (scans) {
          return rpc('ticket_door_sync', { p_event: id, p_token: null, p_scans: scans });
        },
      }, { key: id, esc: esc, toast: toast, jsqr: 'vendor/jsQR.js' });
      doorLinks(id, ev.title);
    });
  }

  // Door links for helpers: make one, share it (copy, WhatsApp), turn it off.
  function doorLinks(id, title) {
    var box = $('#ci-links');
    var form = $('#ci-link-form');
    if (!box || !form) return;
    function draw() {
      rpc('door_links', { p_event: id }).then(
        function (list) {
          list = list || [];
          box.innerHTML = list.length
            ? list
                .map(function (l) {
                  var url = DOOR_SITE + l.token;
                  var text = 'You’re helping at the door for ' + title + '. Open this to scan tickets (no login needed): ' + url;
                  return (
                    '<div class="door-link" data-id="' + esc(l.id) + '"><div><b>' + esc(l.label || 'Door link') + '</b><span class="muted small">Works until ' +
                    esc(new Date(l.expires_at).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })) +
                    '</span></div><div class="row"><a class="btn small primary" href="https://wa.me/?text=' + encodeURIComponent(text) + '" target="_blank" rel="noopener">WhatsApp</a>' +
                    '<button class="btn small" type="button" data-copy="' + esc(url) + '">Copy link</button>' +
                    '<button class="btn small" type="button" data-off>Turn off</button></div></div>'
                  );
                })
                .join('')
            : '<p class="muted small">No door links yet.</p>';
          $$('[data-copy]', box).forEach(function (b) {
            b.onclick = function () {
              var url = b.dataset.copy;
              (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(
                function () {
                  toast('Link copied');
                },
                function () {
                  window.prompt('Copy the door link:', url);
                },
              );
            };
          });
          $$('[data-off]', box).forEach(function (b) {
            b.onclick = function () {
              if (!window.confirm('Turn this door link off? Anyone using it won’t be able to scan any more.')) return;
              rpc('door_link_revoke', { p_id: b.closest('[data-id]').dataset.id }).then(draw, function (err) {
                toast(friendly(err));
              });
            };
          });
        },
        function () {
          box.innerHTML = '';
        },
      );
    }
    form.onsubmit = function (e) {
      e.preventDefault();
      var btn = form.querySelector('button');
      ctx.setBusy(btn, true, 'Making…');
      rpc('door_link_create', { p_event: id, p_label: form.label.value.trim() }).then(
        function () {
          ctx.setBusy(btn, false);
          form.label.value = '';
          draw();
        },
        function (err) {
          ctx.setBusy(btn, false);
          toast(/too_many/.test(String((err && err.message) || '')) ? 'That’s 20 door links for this event. Turn some off first.' : friendly(err));
        },
      );
    };
    draw();
  }

  // "Scan tickets" in the menu: straight to the event on now (or soon); a
  // choice when there are several; the next one when there's none.
  function scanNow() {
    stopCamera();
    ctx.loading();
    rpc('door_events_now', {}).then(
      function (list) {
        list = list || [];
        var on = list.filter(function (e) {
          return e.now;
        });
        if (on.length === 1) return location.replace('#/checkin/' + on[0].id);
        render(
          '<div class="page-head"><div><h1>Scan tickets</h1><p class="muted">' +
            (on.length ? 'Which event are you checking people in for?' : list.length ? 'Nothing on today. Your next event with tickets:' : '') +
            '</p></div></div>' +
            (list.length
              ? '<div class="card">' +
                list
                  .map(function (e) {
                    var when = new Date(e.starts_at).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
                    return (
                      '<a class="hrow door-pick" href="#/checkin/' + esc(e.id) + '"><span><b>' + esc(e.title) + '</b><span class="muted small">' + esc(when) + (e.venue ? ' · ' + esc(e.venue) : '') +
                      '</span></span><span class="door-pick-n">' + (e.checked || 0) + ' of ' + (e.total || 0) + ' in</span></a>'
                    );
                  })
                  .join('') +
                '</div>'
              : notice('info', 'No events with Dayli tickets coming up. Once people have tickets for an event, you can scan them here.')),
        );
      },
      function (err) {
        render(notice('error', esc(friendly(err))));
      },
    );
  }

  // --- Admin: who may sell, the fee, the takings ---------------------------------------------------

  // Admin: what designs (Posters & banners in HQ) cost, and how they're doing.
  function designPrices(box) {
    if (!box) return;
    Promise.all([rpc('design_settings_get', {}), rpc('admin_design_stats', {})]).then(
      function (r) {
        var s = r[0] || {};
        var st = r[1] || {};
        var field = function (name, label, value, step) {
          return (
            '<label class="field" style="margin: 0"><span>' +
            label +
            '</span><input type="number" name="' +
            name +
            '" min="' +
            (step ? '0.5' : '1') +
            '" step="' +
            (step || '1') +
            '" value="' +
            esc(String(value)) +
            '" style="max-width: 110px" /></label>'
          );
        };
        box.innerHTML =
          '<h3>Posters &amp; banners</h3><p class="sub">Designs made by Dayli AI in HQ: free to try, paid to download. ' +
          esc(String(st.designs || 0)) +
          ' designs by ' +
          esc(String(st.people || 0)) +
          ' people · ' +
          esc(String(st.paid || 0)) +
          ' paid (' +
          pounds(st.revenue_pence || 0) +
          ') · ' +
          esc(String(st.images_30d || 0)) +
          ' AI pictures in 30 days. Downloads are paid in Dayli credits (below).</p><form id="tk-design" class="row">' +
          field('goes', 'Free designs per account', s.free_goes || 1) +
          field('chat', 'Changes per design', s.chat_limit || 5) +
          '<button class="btn primary" type="submit" style="align-self: flex-end">Save</button></form>';
        box.querySelector('#tk-design').onsubmit = function (e) {
          e.preventDefault();
          var f = e.target;
          // Pound prices from before credits stay as they were.
          rpc('admin_design_settings_save', {
            p_print: s.price_print_pence || 499,
            p_banner: s.price_banner_pence || 799,
            p_online: s.price_online_pence || 499,
            p_pack: s.price_pack_pence || 1499,
            p_free_goes: Number(f.goes.value),
            p_chat_limit: Number(f.chat.value),
          }).then(
            function () {
              toast('Design allowances saved');
            },
            function (err) {
              toast(friendly(err));
            },
          );
        };
      },
      function (err) {
        box.innerHTML = '<h3>Posters &amp; banners</h3>' + ctx.notice('error', esc(friendly(err)));
      },
    );
  }

  // Admin: Dayli credits: the packs, what things cost, giving credits, sales.
  function creditAdmin(box) {
    if (!box) return;
    Promise.all([rpc('credit_summary', {}), rpc('admin_credit_stats', {})]).then(
      function (r) {
        draw(r[0] || {}, r[1] || {});
      },
      function (err) {
        box.innerHTML = '<h3>Dayli credits</h3>' + ctx.notice('error', esc(friendly(err)));
      },
    );
    function draw(sum, st) {
      var packs = {};
      (sum.packs || []).forEach(function (k) {
        packs[k.pack] = k;
      });
      var pr = sum.prices || {};
      var field = function (name, label, value, step) {
        return (
          '<label class="field" style="margin: 0"><span>' +
          esc(label) +
          '</span><input type="number" name="' +
          name +
          '" min="0" step="' +
          (step || '1') +
          '" value="' +
          esc(String(value)) +
          '" style="max-width: 110px" /></label>'
        );
      };
      box.innerHTML =
        '<h3>Dayli credits</h3><p class="sub">Bought in packs in HQ, last ' +
        esc(String(sum.expiry_months || 12)) +
        ' months. Last 30 days: ' +
        esc(String(st.packs_30d || 0)) +
        ' packs sold (' +
        pounds(st.revenue_30d_pence || 0) +
        '), ' +
        esc(String(st.spent_30d || 0)) +
        ' credits spent. ' +
        esc(String(st.outstanding || 0)) +
        ' credits held by organisers.</p>' +
        '<form id="tk-credit-packs" class="row">' +
        ['small', 'mid', 'large']
          .map(function (k) {
            var pk = packs[k] || {};
            return field('pack_' + k + '_credits', k.charAt(0).toUpperCase() + k.slice(1) + ' pack: credits', pk.credits || 0) + field('pack_' + k + '_pence', 'price (£)', ((pk.pence || 0) / 100).toFixed(2), '0.01');
          })
          .join('') +
        field('expiry_months', 'Months they last', sum.expiry_months || 12) +
        '<button class="btn primary" type="submit" style="align-self: flex-end">Save packs</button></form>' +
        '<form id="tk-credit-prices" class="row" style="margin-top:12px">' +
        field('print_credits', 'Poster, flyer', pr.print) +
        field('online_credits', 'Online size', pr.online) +
        field('banner_credits', 'Banner', pr.banner) +
        field('bespoke_credits', 'Bespoke banner', pr.bespoke) +
        field('extra_size_credits', 'Extra size', pr.extra_size) +
        field('pack_credits', 'Event pack', pr.pack) +
        field('design_credits', 'Another design', pr.design) +
        field('changes_credits', 'More changes', pr.changes) +
        field('changes_per_topup', 'Changes each time', pr.changes_per_topup) +
        '<button class="btn primary" type="submit" style="align-self: flex-end">Save prices</button></form>' +
        '<form id="tk-credit-give" class="row" style="margin-top:12px"><label class="field" style="margin:0"><span>Give credits to (email)</span><input type="email" name="email" required style="min-width:220px" /></label>' +
        field('credits', 'Credits (minus to take away)', 50) +
        '<label class="field" style="margin:0;flex:1"><span>Note (they see it)</span><input type="text" name="note" maxlength="200" placeholder="Thanks for testing" /></label>' +
        '<button class="btn" type="submit" style="align-self: flex-end">Give</button></form>';
      var save = function (form, pence) {
        form.onsubmit = function (e) {
          e.preventDefault();
          var out = {};
          Array.prototype.forEach.call(form.querySelectorAll('input[type=number]'), function (i) {
            out[i.name] = pence.indexOf(i.name) >= 0 ? Math.round(Number(i.value) * 100) : Math.round(Number(i.value));
          });
          rpc('admin_credit_settings_save', { p: out }).then(
            function () {
              toast('Saved');
            },
            function (err) {
              toast(friendly(err));
            },
          );
        };
      };
      save(box.querySelector('#tk-credit-packs'), ['pack_small_pence', 'pack_mid_pence', 'pack_large_pence']);
      save(box.querySelector('#tk-credit-prices'), []);
      box.querySelector('#tk-credit-give').onsubmit = function (e) {
        e.preventDefault();
        var f = e.target;
        rpc('admin_credit_grant', { p_email: f.email.value, p_credits: Math.round(Number(f.credits.value)), p_note: f.note.value || null }).then(
          function (bal) {
            toast('Done. They now have ' + bal + ' credits.');
            f.email.value = '';
            f.note.value = '';
          },
          function (err) {
            toast(/no_such_user/.test(String(err && err.message)) ? 'No Dayli account with that email.' : friendly(err));
          },
        );
      };
    }
  }

  function adminMount(el) {
    el.innerHTML = '<p class="muted">Loading…</p>';
    Promise.all([
      rpc('admin_tickets', {}),
      rpc('ticket_test_sales').catch(function () {
        return false;
      }),
      rpc('ticket_fee_settings').catch(function () {
        return {};
      }),
    ])
      .then(function (r) {
        var d = r[0];
        var testOn = r[1] === true;
        var fees = r[2] || {};
        var t = d.totals || {};
        el.innerHTML =
          '<div class="grid g4">' +
          ctx.kpi('Orders', String(t.orders || 0), '') +
          ctx.kpi('Ticket sales', pounds(t.gross_pence), '<span class="tag plain">to organisers</span>') +
          ctx.kpi('Booking fees', pounds(t.fees_pence), '<span class="tag plain">Dayli’s, before Stripe’s fee</span>') +
          ctx.kpi('Fees this month', pounds(t.this_month_fees_pence), '') +
          '</div>' +
          '<div class="card"><div class="row between"><div><h3>Test sales ' +
          (testOn ? '<span class="tag warn">on</span>' : '<span class="tag plain">off</span>') +
          '</h3><p class="sub">' +
          (testOn
            ? 'Until an organiser’s payouts are connected, paid tickets “sell” in the app straight away and nothing is charged. For trying it out with friends and family.'
            : 'Paid tickets go on sale only once an organiser’s payouts are connected. Before that, people see the price and can ask to be told.') +
          '</p></div><button type="button" class="btn" id="tk-test">' +
          (testOn ? 'Turn test sales off' : 'Turn test sales on') +
          '</button></div></div>' +
          '<div class="card"><h3>Booking fee</h3><p class="sub">Added on top of each paid order. On organisers’ own (direct) Stripe accounts, Stripe’s card fee (about 1.5% + 20p) comes out of their sales; on older Express accounts it comes out of this fee.</p><form id="tk-fee" class="row"><label class="field" style="margin: 0"><span>Percent</span><input type="number" name="pct" step="0.1" min="0" max="50" value="' +
          esc(String(d.fee_percent)) +
          '" style="max-width: 120px" /></label><label class="field" style="margin: 0"><span>Plus (pence)</span><input type="number" name="fixed" min="0" max="1000" value="' +
          esc(String(d.fee_fixed_pence)) +
          '" style="max-width: 120px" /></label><button class="btn primary" type="submit" style="align-self: flex-end">Save</button></form></div>' +
          '<div class="card"><h3>Web booking fee</h3><p class="sub">For people buying on the event’s web page without the app or an account (tickets by email). Shown before they pay, next to the app’s fee. Where an organiser pays the fee, a web order costs them the app’s fee.</p><form id="tk-web-fee" class="row"><label class="field" style="margin: 0"><span>Percent</span><input type="number" name="pct" step="0.1" min="0" max="50" value="' +
          esc(String(fees.web_fee_percent == null ? 8 : fees.web_fee_percent)) +
          '" style="max-width: 120px" /></label><label class="field" style="margin: 0"><span>Plus (pence)</span><input type="number" name="fixed" min="0" max="1000" value="' +
          esc(String(fees.web_fee_fixed_pence == null ? 50 : fees.web_fee_fixed_pence)) +
          '" style="max-width: 120px" /></label><button class="btn primary" type="submit" style="align-self: flex-end">Save</button></form></div>' +
          '<div class="card" id="tk-designs"><h3>Posters &amp; banners</h3><p class="muted small">Loading…</p></div>' +
          '<div class="card" id="tk-credits"><h3>Dayli credits</h3><p class="muted small">Loading…</p></div>' +
          '<div class="card"><div class="row between"><div><h3>Selling tickets is ' +
          (d.open_to_all ? '<span class="tag ok">open to every organiser</span>' : '<span class="tag plain">by invitation</span>') +
          '</h3><p class="sub">' +
          (d.open_to_all
            ? 'Any organiser can set up tickets: free ones straight away, paid ones once they connect Stripe. You can still stop one below.'
            : 'Only organisers you let sell can set up tickets. New organisers wait for you.') +
          '</p></div><button type="button" class="btn" id="tk-open">' +
          (d.open_to_all ? 'Make it invitation only' : 'Open to every organiser') +
          '</button></div></div>' +
          '<div class="card"><h3>Who can sell tickets</h3><p class="sub">' +
          (d.open_to_all ? 'Everyone can, unless you stop them here.' : 'Switch it on for organisers you trust; they then connect Stripe from Tickets & payouts.') +
          '</p>' +
          ((d.organisers || []).length
            ? '<div class="scroll-x"><table><tr><th>Organiser</th><th class="r">Events</th><th class="r">Tickets sold</th><th class="r">Stripe</th><th></th></tr>' +
              d.organisers
                .map(function (o) {
                  return (
                    '<tr><td>' +
                    esc(o.name) +
                    '</td><td class="r">' +
                    esc(String(o.events)) +
                    '</td><td class="r">' +
                    esc(String(o.tickets_sold)) +
                    '</td><td class="r">' +
                    (o.stripe_ready ? '<span class="tag ok">ready</span>' : o.stripe_connected ? '<span class="tag warn">unfinished</span>' : '—') +
                    '</td><td class="r"><button class="btn small ' +
                    (o.can_sell ? '' : 'primary') +
                    '" data-sell="' +
                    esc(o.id) +
                    '" data-on="' +
                    (o.can_sell ? '0' : '1') +
                    '">' +
                    (o.can_sell ? 'Stop selling' : 'Let them sell') +
                    '</button></td></tr>'
                  );
                })
                .join('') +
              '</table></div>'
            : '<p class="muted small">No organisers yet.</p>') +
          '</div>';
        designPrices(el.querySelector('#tk-designs'));
        creditAdmin(el.querySelector('#tk-credits'));
        el.querySelector('#tk-test').onclick = function () {
          var on = !testOn;
          if (!confirm(on ? 'Turn test sales on? Paid tickets will “sell” without payment until payouts are connected.' : 'Turn test sales off? Paid tickets wait for Stripe again. Test tickets already issued stay valid.')) return;
          rpc('admin_ticket_test_sales_set', { p_on: on }).then(
            function () {
              toast(on ? 'Test sales on' : 'Test sales off');
              adminMount(el);
            },
            function (err) {
              toast(friendly(err));
            },
          );
        };
                el.querySelector('#tk-open').onclick = function () {
          var open = !d.open_to_all;
          if (!confirm(open ? 'Open ticket selling to every organiser? Everyone you haven’t stopped can sell straight away.' : 'Make ticket selling invitation only? Organisers who can sell now keep it; new ones wait for you.')) return;
          rpc('admin_ticket_open_save', { p_open: open }).then(
            function () {
              toast(open ? 'Open to every organiser' : 'Invitation only');
              adminMount(el);
            },
            function (err) {
              toast(friendly(err));
            },
          );
        };
        el.querySelector('#tk-web-fee').onsubmit = function (e) {
          e.preventDefault();
          rpc('admin_ticket_web_fee_save', { p_percent: Number(this.pct.value), p_fixed_pence: Number(this.fixed.value) }).then(
            function () {
              toast('Web fee saved');
              adminMount(el);
            },
            function (err) {
              toast(friendly(err));
            },
          );
        };
        el.querySelector('#tk-fee').onsubmit = function (e) {
          e.preventDefault();
          rpc('admin_ticket_fee_save', { p_percent: Number(this.pct.value), p_fixed_pence: Number(this.fixed.value) }).then(
            function () {
              toast('Fee saved');
              adminMount(el);
            },
            function (err) {
              toast(friendly(err));
            },
          );
        };
        Array.prototype.forEach.call(el.querySelectorAll('[data-sell]'), function (b) {
          b.onclick = function () {
            rpc('admin_ticket_seller', { p_organiser: b.dataset.sell, p_can_sell: b.dataset.on === '1' }).then(
              function () {
                adminMount(el);
              },
              function (err) {
                toast(friendly(err));
              },
            );
          };
        });
      })
      .catch(function (err) {
        el.innerHTML = notice('error', esc(friendly(err)));
      });
  }

  /** Cancelling an event: refund every order (no-op when nothing was sold). */
  function refundAll(eventId) {
    return invoke('ticket-refund', { event_id: eventId, all: true }).catch(function () {
      return null;
    });
  }

  return {
    payouts: payouts,
    eventScreen: eventScreen,
    checkin: checkin,
    scanNow: scanNow,
    stopCamera: stopCamera,
    adminMount: adminMount,
    refundAll: refundAll,
  };
};

  DayliTickets.logic = logic;
  if (typeof window !== 'undefined') window.DayliTickets = DayliTickets;
  if (typeof module !== 'undefined' && module.exports) module.exports = logic;
})();
