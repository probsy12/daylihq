/* Dayli HQ: Eventbrite sales on an event's Tickets page (#/tickets/<id>).
 * A small card, "Also selling on Eventbrite?":
 *   not connected       Connect Eventbrite (Eventbrite's own sign-in page, then
 *                       back here with ?eventbrite=connected|failed|cancelled)
 *   connected           pick one of their Eventbrite events and Link it
 *   linked              "60 of 500 sold on Eventbrite", when it was last read,
 *                       Refresh and Unlink; Reconnect if Eventbrite stopped
 *                       letting Dayli read it
 * Everything goes through the eventbrite Edge Function (actions status, start,
 * events, link, refresh, unlink, disconnect). When Dayli's Eventbrite app isn't
 * set up (eventbrite_not_configured) the card stays hidden. Only counts are
 * shown: nobody's name or email comes from Eventbrite.
 * The events list shows the same sold line (soldLine, from
 * organiser_eventbrite_status()). Plain browser JavaScript; the pure helpers
 * are DayliEventbrite.logic (and module.exports, for the unit tests in
 * scripts/site/eventbrite.test.mjs). */
(function () {
  'use strict';

  // --- pure helpers (unit-tested) ---------------------------------------------------

  function num(n) {
    return Number(n || 0).toLocaleString('en-GB');
  }
  /** "60 of 500 sold on Eventbrite" (or "60 sold on Eventbrite" with no total). */
  function soldLine(link) {
    if (!link || link.sold == null) return '';
    return (link.capacity ? num(link.sold) + ' of ' + num(link.capacity) : num(link.sold)) + ' sold on Eventbrite';
  }
  /** "Updated just now", "Updated 3 min ago", "Updated 2 hours ago", "Updated 4 Dec". */
  function agoText(iso, now) {
    var t = Date.parse(iso || '');
    if (!isFinite(t)) return 'Not read yet';
    var s = Math.max(0, Math.round(((now == null ? Date.now() : now) - t) / 1000));
    if (s < 60) return 'Updated just now';
    var m = Math.round(s / 60);
    if (m < 60) return 'Updated ' + m + ' min ago';
    var h = Math.round(m / 60);
    if (h < 24) return 'Updated ' + h + (h === 1 ? ' hour ago' : ' hours ago');
    return 'Updated ' + new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'Europe/London' });
  }
  /** "Sat 13 Mar" for the events list, or ''. */
  function startLabel(iso) {
    var t = Date.parse(iso || '');
    if (!isFinite(t)) return '';
    return new Date(t).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Europe/London' }).replace(',', '');
  }
  /** Percent sold, for the bar (0 to 100), or null with no total. */
  function pct(link) {
    if (!link || !link.capacity) return null;
    return Math.max(0, Math.min(100, Math.round((Number(link.sold || 0) / link.capacity) * 100)));
  }
  var WHY = {
    eventbrite_reconnect: 'Eventbrite stopped letting Dayli see your sales. Connect it again.',
    not_connected: 'Connect Eventbrite first.',
    not_your_eventbrite_event: 'That event isn’t on your Eventbrite account.',
    eventbrite_not_found: 'Eventbrite couldn’t find that event. It may have been deleted.',
    eventbrite_failed: 'Eventbrite didn’t answer. Please try again in a minute.',
    not_linked: 'This event isn’t linked to Eventbrite.',
  };
  function whyNot(code) {
    return WHY[code] || '';
  }
  var BACK = {
    connected: 'Eventbrite connected.',
    failed: 'Couldn’t connect Eventbrite. Please try again.',
    cancelled: 'Eventbrite wasn’t connected.',
  };
  function backText(v) {
    return BACK[v] || '';
  }

  var logic = { soldLine: soldLine, agoText: agoText, startLabel: startLabel, pct: pct, whyNot: whyNot, backText: backText };

  // --- the card on the Tickets page -------------------------------------------------

  /** ctx: { sb, esc, toast, friendly, setBusy }. ev: { id, title }. query: the page's query. */
  function mount(el, ctx, ev, query) {
    var esc = ctx.esc;
    query = query || {};
    el.innerHTML = '';

    function invoke(body) {
      return ctx.sb.functions.invoke('eventbrite', { body: body }).then(function (res) {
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
    function code(err) {
      return (String((err && err.message) || err || '').match(/[a-z_]+$/) || [''])[0];
    }
    function errText(err) {
      return whyNot(code(err)) || ctx.friendly(err);
    }

    // Back from Eventbrite's sign-in: say how it went once, then drop it from the address.
    if (query.eventbrite) {
      var said = backText(query.eventbrite);
      if (said) ctx.toast(said);
      try {
        history.replaceState(null, '', location.pathname + location.search + '#/tickets/' + ev.id);
      } catch (e) {
        /* fine */
      }
    }

    var state = null;
    function linkOf() {
      return ((state && state.links) || []).filter(function (l) {
        return l.event_id === ev.id;
      })[0];
    }

    function start(btn) {
      ctx.setBusy(btn, true, 'Opening Eventbrite…');
      invoke({ action: 'start', event_id: ev.id }).then(
        function (r) {
          if (r && r.url) location.href = r.url;
          else ctx.setBusy(btn, false);
        },
        function (err) {
          ctx.setBusy(btn, false);
          ctx.toast(errText(err));
        },
      );
    }
    // After an action: a 409 eventbrite_reconnect redraws the card with Reconnect.
    function failed(btn, err) {
      ctx.setBusy(btn, false);
      if (code(err) === 'eventbrite_reconnect' && state) {
        state.needs_reconnect = true;
        draw();
      }
      ctx.toast(errText(err));
    }

    function draw() {
      var link = linkOf();
      var html = '<div class="card eb-card" id="eb"><h3>Also selling on Eventbrite?</h3>';
      if (!state.connected) {
        html +=
          '<p class="muted small">Connect your Eventbrite account to see your Eventbrite sales here, next to your Dayli tickets.</p>' +
          '<button type="button" class="btn small" id="eb-connect">Connect Eventbrite</button>';
      } else if (link) {
        var p = pct(link);
        html +=
          '<div class="eb-line"><b>' +
          esc(soldLine(link) || 'Not read yet') +
          '</b>' +
          (p == null ? '' : '<span class="tk-bar"><i style="width: ' + p + '%"></i></span>') +
          '</div><p class="muted small eb-meta">' +
          esc(agoText(link.synced_at)) +
          (link.external_name
            ? ' · ' +
              (link.external_url
                ? '<a href="' + esc(link.external_url) + '" target="_blank" rel="noopener">' + esc(link.external_name) + '</a>'
                : esc(link.external_name))
            : '') +
          '</p><p class="muted small">If this event has a ticket limit, Dayli and Eventbrite share it: Dayli tells Eventbrite how many are left, and both stop selling when the two together reach it.</p>';
      } else if (!state.needs_reconnect) {
        html +=
          '<p class="muted small">Pick your Eventbrite event to show its sales here.</p>' +
          '<div class="eb-pick"><select id="eb-ev" aria-label="Your Eventbrite event" disabled><option>Loading your events…</option></select>' +
          '<button type="button" class="btn small primary" id="eb-link" disabled>Link</button></div>';
      }
      if (state.connected && state.needs_reconnect) {
        html +=
          '<p class="small eb-warn">Eventbrite stopped letting Dayli see your sales.</p>' +
          '<button type="button" class="btn small primary" id="eb-connect">Reconnect Eventbrite</button> ';
      }
      if (state.connected) {
        html +=
          '<div class="eb-acts">' +
          (link && !state.needs_reconnect ? '<button type="button" class="btn small" id="eb-refresh">Refresh</button>' : '') +
          (link ? '<button type="button" class="btn small" id="eb-unlink">Unlink</button>' : '') +
          '<button type="button" class="linkish" id="eb-disconnect">Disconnect Eventbrite</button></div>';
      }
      html += '</div>';
      el.innerHTML = html;

      var connect = el.querySelector('#eb-connect');
      if (connect)
        connect.onclick = function () {
          start(connect);
        };
      var refresh = el.querySelector('#eb-refresh');
      if (refresh)
        refresh.onclick = function () {
          ctx.setBusy(refresh, true, 'Refreshing…');
          invoke({ action: 'refresh', event_id: ev.id }).then(function (r) {
            put(r && r.link);
            draw();
          }, failed.bind(null, refresh));
        };
      var unlink = el.querySelector('#eb-unlink');
      if (unlink)
        unlink.onclick = function () {
          if (!window.confirm('Stop showing this event’s Eventbrite sales here? Nothing changes on Eventbrite.')) return;
          ctx.setBusy(unlink, true, 'Unlinking…');
          invoke({ action: 'unlink', event_id: ev.id }).then(function () {
            state.links = (state.links || []).filter(function (l) {
              return l.event_id !== ev.id;
            });
            draw();
          }, failed.bind(null, unlink));
        };
      var disconnect = el.querySelector('#eb-disconnect');
      if (disconnect)
        disconnect.onclick = function () {
          if (!window.confirm('Disconnect Eventbrite? Dayli stops showing your Eventbrite sales on all your events. Nothing changes on Eventbrite.')) return;
          ctx.setBusy(disconnect, true, 'Disconnecting…');
          invoke({ action: 'disconnect' }).then(function () {
            state = { connected: false, needs_reconnect: false, links: [] };
            draw();
            ctx.toast('Eventbrite disconnected.');
          }, failed.bind(null, disconnect));
        };
      if (el.querySelector('#eb-ev')) fillEvents();
    }

    function put(link) {
      if (!link) return;
      state.links = (state.links || []).filter(function (l) {
        return l.event_id !== link.event_id;
      });
      state.links.push(link);
    }

    function fillEvents() {
      var sel = el.querySelector('#eb-ev');
      var btn = el.querySelector('#eb-link');
      invoke({ action: 'events' }).then(
        function (r) {
          var list = (r && r.events) || [];
          if (!el.contains(sel)) return;
          if (!list.length) {
            sel.innerHTML = '<option>No events on your Eventbrite account yet</option>';
            return;
          }
          sel.innerHTML = list
            .map(function (e) {
              var when = startLabel(e.start);
              return '<option value="' + esc(e.id) + '">' + esc(e.name + (when ? ' · ' + when : '')) + '</option>';
            })
            .join('');
          sel.disabled = false;
          btn.disabled = false;
          btn.onclick = function () {
            ctx.setBusy(btn, true, 'Linking…');
            invoke({ action: 'link', event_id: ev.id, eb_event_id: sel.value }).then(function (res) {
              put(res && res.link);
              draw();
              ctx.toast('Linked.');
            }, failed.bind(null, btn));
          };
        },
        function (err) {
          if (!el.contains(sel)) return;
          if (code(err) === 'eventbrite_reconnect') {
            state.needs_reconnect = true;
            return draw();
          }
          sel.innerHTML = '<option>Couldn’t load your Eventbrite events</option>';
        },
      );
    }

    invoke({ action: 'status' }).then(
      function (r) {
        if (!r || typeof r !== 'object') return;
        state = { connected: !!r.connected, needs_reconnect: !!r.needs_reconnect, links: r.links || [] };
        draw();
      },
      function () {
        // eventbrite_not_configured (or the function isn't there yet): no card.
        el.innerHTML = '';
      },
    );
  }

  var api = { mount: mount, logic: logic, soldLine: soldLine };
  if (typeof window !== 'undefined') window.DayliEventbrite = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = logic;
})();
