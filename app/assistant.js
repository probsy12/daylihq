/* Dayli HQ: the Dayli assistant.
 *   #/assistant                  The chat: what the morning check did, what
 *                                needs a yes or no, stats nudges, questions
 *                                about their numbers, and the automations.
 *   #/assistant?tab=link         From one link: paste an event's page, Dayli
 *                                fills in the event, they check it and save.
 *   #/assistant?tab=page         From your what's-on page: Dayli lists the
 *                                events on it; the ticked ones become drafts.
 * The reading is done by the organiser-assistant Edge Function; the page to
 * check and the suggestions are in supabase/migrations/20270105000100_assistant.sql.
 * Nothing is ever saved or published from here without a button being pressed:
 * events are saved with public_event_save, as the event form saves them, and
 * the what's-on list only ever makes drafts.
 * Opened from hq.js, which hands over the helpers. Plain browser JavaScript. */
window.DayliAssistant = function (ctx) {
  'use strict';
  var esc = ctx.esc;
  var $ = ctx.$;
  var $$ = ctx.$$;
  var TZ = 'Europe/London';

  // Everything the screen holds, for whoever is signed in: going to another
  // tab and back keeps what was found.
  var st = blank();
  function blank() {
    return {
      uid: ctx.uid(),
      data: null, // { watch, suggestions } from my_assistant()
      dataAt: 0,
      failed: false,
      asked: false,
      loading: null,
      tab: 'chat',
      chat: null, // assistant_chat(): { messages, week, nudges, weekly_email }
      asking: null, // the question waiting for an answer
      askError: null,
      pendingFill: null, // a link pasted in the chat, for the link tool
      pendingFind: null, // "Check my page now", for the page tool
      link: { url: '', busy: false, error: null, found: null, choices: null },
      page: { url: null, busy: false, error: null, found: null, ticks: [], times: [], added: [], result: null, adding: false },
      mine: null, // my_page(), for where their events usually are
      spots: {}, // address -> { lat, lon }
    };
  }

  // --- the function and its answers ------------------------------------------------

  function ask(body) {
    return ctx.sb.functions.invoke('organiser-assistant', { body: body }).then(function (res) {
      if (!res.error) return res.data || {};
      var c = res.error.context;
      // The allowance (40 links an hour, 12 pages a day) is used up.
      if (c && c.status === 429) throw new Error('rate_limited');
      if (c && c.status === 403) throw new Error('not_organiser');
      // No AI key on the server (503) or the function fell over (500).
      if (c && c.status >= 500) throw new Error('assistant_unavailable');
      if (c && typeof c.json === 'function') {
        return c.json().then(
          function (b) {
            throw new Error((b && (b.error || b.reason)) || res.error.message || 'failed');
          },
          function () {
            throw new Error(res.error.message || 'failed');
          },
        );
      }
      throw new Error(res.error.message || 'failed');
    });
  }
  var WHY = {
    blocked: 'That website doesn’t let Dayli read it. Try the what’s-on page on your own website, or your page on another ticket site.',
    unreachable: 'Dayli couldn’t open that page. Check the link and try again.',
    not_a_page: 'That link isn’t a web page Dayli can read. It may be a picture or a file: paste the link to the event’s own page.',
    no_event: 'Dayli couldn’t find an event on that page. Paste the link to one event’s own page, or add the event by hand.',
    past: 'That event has already happened, so there’s nothing to add.',
    none_found: 'Dayli couldn’t find any dated events on that page. Try the page that lists what’s coming up, or add events one at a time from a link.',
    ai_failed: 'Dayli couldn’t read that page just now. Try again in a minute, or add the event by hand.',
  };
  function why(reason) {
    return WHY[reason] || 'Dayli couldn’t read that page. Try again, or add the event by hand.';
  }
  // Some ticket sites and venue websites block other services from reading
  // their pages, or don't answer them at all. When that happens, say so
  // plainly in a popup: it's the website's choice, not a fault with Dayli.
  var WORK = ['Eventbrite', 'Skiddle', 'Ticket Tailor', 'Fatsoma', 'Dice', 'WeGotTickets'];
  function cantOpen(reason, url) {
    if (reason !== 'blocked' && reason !== 'unreachable') return;
    if (document.querySelector('.as-cant')) return;
    var host = '';
    try {
      host = new URL(/^https?:/i.test(url) ? url : 'https://' + url).hostname.replace(/^www\./, '');
    } catch (e) {
      host = '';
    }
    var site = host ? '<b>' + esc(host) + '</b>' : 'That website';
    var el = document.createElement('div');
    el.className = 'dz-busy as-cant';
    el.innerHTML =
      '<div class="card" role="dialog" aria-modal="true" aria-labelledby="as-cant-h" style="text-align:left"><h3 id="as-cant-h">' +
      (reason === 'blocked' ? 'This website won’t let Dayli read it' : 'This website didn’t open for Dayli') +
      '</h3><p>' +
      site +
      (reason === 'blocked'
        ? ' blocks other services from reading its pages. That’s the website’s own setting, not a problem with Dayli or with your link.'
        : ' didn’t answer when Dayli tried to open it. Some websites turn away other services like Dayli. It isn’t a problem with Dayli. If the link has a typo, fix it and try again.') +
      '</p><p>What you can do:</p><ul class="as-cant-list"><li>Try the what’s-on page on your own website.</li><li>Try your page on another ticket site. ' +
      WORK.join(', ') +
      ' work.</li><li>Or add your events by hand.</li></ul><div class="row" style="justify-content:flex-end;margin-top:14px"><button type="button" class="btn primary" data-ok>OK</button></div></div>';
    document.body.appendChild(el);
    var ok = el.querySelector('[data-ok]');
    function close() {
      el.remove();
      document.removeEventListener('keydown', onKey);
    }
    function onKey(e) {
      if (e.key === 'Escape') close();
    }
    ok.onclick = close;
    el.onclick = function (e) {
      if (e.target === el) close();
    };
    document.addEventListener('keydown', onKey);
    ok.focus();
  }
  function say(ex) {
    var m = String((ex && ex.message) || ex || '');
    if (/rate_limited/.test(m)) return 'You’ve used the assistant a lot for now. Try again a bit later.';
    if (/not_organiser|not_an_organiser/.test(m)) return 'Set up your organiser profile first.';
    if (/bad_url/.test(m)) return 'That doesn’t look like a web address. Check the link and try again.';
    if (/Failed to fetch|Load failed|NetworkError|not_authenticated|JWT expired/.test(m)) return ctx.friendly(ex);
    return 'The assistant isn’t available right now. Please try again later.';
  }
  // A sentence from why() or say() as a notice, its way out made a link.
  function told(text) {
    return ctx.notice(
      'warn',
      esc(text)
        .replace(/add (the event|it) by hand/, '<a href="#/events/new">$&</a>')
        .replace(/add events one at a time from a link/, '<a href="#/assistant?tab=link">$&</a>')
        .replace(/Set up your organiser profile/, '<a href="#/profile">$&</a>'),
    );
  }

  // --- small helpers ---------------------------------------------------------------

  function day(iso, tz) {
    return new Date(iso).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: tz || TZ }).replace(',', '');
  }
  function clock(iso, tz) {
    return new Date(iso)
      .toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: tz || TZ })
      .replace(':00', '')
      .replace(/\s/g, '')
      .toLowerCase();
  }
  // 'YYYY-MM-DD' as "Thu 31 Dec".
  function dayOf(date) {
    var d = new Date(date + 'T12:00:00Z');
    return isNaN(d.getTime()) ? '' : day(d.toISOString(), 'UTC');
  }
  function money(pence) {
    var p = pence / 100;
    return '£' + (p % 1 ? p.toFixed(2) : String(p));
  }
  function hhmm(v) {
    var m = /^(\d{1,2}):(\d{2})/.exec(String(v || ''));
    return m ? (m[1].length < 2 ? '0' : '') + m[1] + ':' + m[2] : '';
  }
  function plusHours(iso, n) {
    return new Date(new Date(iso).getTime() + n * 3600000).toISOString();
  }
  function category(key) {
    return ctx.categories.some(function (c) {
      return c[0] === key;
    })
      ? key
      : 'other';
  }
  function categoryName(key) {
    var hit = ctx.categories.filter(function (c) {
      return c[0] === key;
    })[0];
    return hit ? hit[1] : 'Other';
  }
  // A pasted address, with https:// put on if they left it off. '' if it isn't one.
  function cleanUrl(value) {
    var v = String(value || '').trim();
    if (!v) return '';
    if (!/^https?:\/\//i.test(v)) v = 'https://' + v;
    return /^https?:\/\/[^\s/.]+\.[^\s]+$/i.test(v) && v.length <= 2000 ? v : '';
  }
  function onTab(tab) {
    return /^#\/assistant/.test(location.hash) && st.tab === tab && !!$('#as-body');
  }
  function verified() {
    return !!(ctx.state.organiser && ctx.state.organiser.email_verified_at);
  }
  function canLink() {
    return !!(ctx.state.organiser && ctx.state.organiser.ticket_links_ok);
  }
  function wait(title) {
    return (
      '<div class="card as-wait" role="status"><img class="spin-mark" src="../img/logo.svg" alt="" /><div><b>' +
      esc(title) +
      '</b><div class="hint">This can take 10 to 20 seconds.</div></div></div>'
    );
  }

  // --- where their events are ------------------------------------------------------

  // Their page (name, address, pin): the place for an event that names none.
  function myPage() {
    if (!st.mine) {
      var s = st;
      st.mine = ctx.rpc('my_page').catch(function () {
        s.mine = null;
        return null;
      });
    }
    return st.mine;
  }
  var COMMON = /^(the|and|club|bar|pub|hall|room|rooms|venue|theatre|centre|cafe|café|london)$/;
  function words(name) {
    return String(name || '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter(function (w) {
        return w.length > 2 && !COMMON.test(w);
      });
  }
  // "The Vortex" and "Vortex Jazz Club" are the same place.
  function sameVenue(a, b) {
    var wa = words(a);
    var wb = words(b);
    return wa.some(function (w) {
      return wb.indexOf(w) >= 0;
    });
  }
  function spot(address, venue) {
    var key = address.toLowerCase();
    if (st.spots[key]) return Promise.resolve(st.spots[key]);
    var s = st;
    return ctx.geocode(address, venue || '').then(
      function (found) {
        if (found) s.spots[key] = found;
        return found;
      },
      function () {
        return null;
      },
    );
  }
  // { venue_name, address, lat, lon } for an event: its own address put on the
  // map as the event form does it; with no address, their page's when the
  // event is at their own place.
  function place(venue, address) {
    venue = String(venue || '').trim();
    address = String(address || '').trim();
    return myPage().then(function (pg) {
      var own = !!pg && (!venue || sameVenue(venue, pg.name));
      var out = { venue_name: venue || (own ? pg.name : null) || null, address: address || null, lat: null, lon: null };
      if (address) {
        return spot(address, out.venue_name).then(function (xy) {
          if (xy) {
            out.lat = xy.lat;
            out.lon = xy.lon;
          }
          return out;
        });
      }
      if (!own) return out;
      out.address = pg.address || null;
      if (pg.lat != null && pg.lon != null) {
        out.lat = pg.lat;
        out.lon = pg.lon;
        return out;
      }
      if (!pg.address) return out;
      return spot(pg.address, pg.name).then(function (xy) {
        if (xy) {
          out.lat = xy.lat;
          out.lon = xy.lon;
        }
        return out;
      });
    });
  }

  // --- the screen ------------------------------------------------------------------

  function adopt(d) {
    st.data = { watch: (d && d.watch) || null, suggestions: (d && d.suggestions) || [], recent: (d && d.recent) || [] };
    st.dataAt = Date.now();
    st.failed = false;
    ctx.setCount(st.data.suggestions.length);
  }
  function load() {
    if (st.loading) return st.loading;
    var s = st;
    st.asked = true;
    st.loading = ctx
      .rpc('my_assistant')
      .then(
        function (d) {
          if (s === st) adopt(d);
        },
        function () {
          if (!s.data) s.data = { watch: null, suggestions: [], recent: [] };
          s.failed = true;
        },
      )
      .then(function () {
        s.loading = null;
      });
    return st.loading;
  }
  // For the count on the menu: asks once, quietly.
  function peek() {
    if (st.uid !== ctx.uid()) st = blank();
    if (st.asked || !ctx.uid()) return;
    load();
  }

  var TABS = ['chat', 'link', 'page'];
  var SUBS = {
    chat: 'Your events, checked every morning. Ask anything about them.',
    link: 'Paste a link and Dayli fills in your event for you. Nothing goes live until you check it and press Publish.',
    page: 'Add lots of events at once from your own what’s-on page, and let Dayli keep an eye on it for new ones.',
  };
  function screen(query) {
    if (st.uid !== ctx.uid()) st = blank();
    var tab = TABS.indexOf(query && query.tab) >= 0 ? query.tab : 'chat';
    st.tab = tab;
    // From the venue onboarding: their what's-on page, ready to read.
    if (tab === 'page' && query && /^https:\/\//.test(query.url || '') && !st.page.url) st.page.url = query.url;
    if (!st.data || st.failed || (tab === 'chat' && (!st.chat || st.chat.failed))) {
      ctx.loading();
      var s0 = st;
      return Promise.all([!st.data || st.failed ? load() : null, tab === 'chat' ? loadChat() : null]).then(function () {
        if (s0 === st && /^#\/assistant/.test(location.hash) && st.tab === tab) draw(tab);
      });
    }
    draw(tab);
    if (tab === 'chat') {
      // The numbers and nudges may have moved on.
      if (Date.now() - (st.chat.at || 0) > 30000)
        loadChat().then(function () {
          if (onTab('chat')) side();
        });
      return;
    }
    // The suggestions may have moved on since they were last read.
    if (tab !== 'link' && Date.now() - st.dataAt > 30000) {
      load().then(function () {
        if (onTab(tab)) side();
      });
    }
  }
  function draw(tab) {
    var link = function (key, label) {
      return '<a href="#/assistant' + (key === 'chat' ? '' : '?tab=' + key) + '"' + (key === tab ? ' class="on"' : '') + '>' + esc(label) + '</a>';
    };
    ctx.render(
      '<div class="as"><div class="page-head"><div><h1>Dayli assistant</h1><p class="muted">' +
        esc(SUBS[tab]) +
        '</p></div></div><div class="as-tabs">' +
        link('chat', 'Chat') +
        link('link', 'From one link') +
        link('page', 'From your what’s-on page') +
        '</div><div id="as-body"></div></div>',
    );
    if (tab === 'chat') return chatTab();
    if (tab === 'link') {
      linkTab();
      // A link pasted in the chat: read it straight away.
      if (st.pendingFill) {
        var u = st.pendingFill;
        st.pendingFill = null;
        fill(u);
      }
      return;
    }
    pageTab();
    if (st.pendingFind) {
      var f = st.pendingFind;
      st.pendingFind = null;
      find(f);
    }
  }


  // --- The chat (the default view) ---------------------------------------------------
  // Dayli's side of the thread comes from three places: what the morning check
  // did (my_assistant().recent), what needs a yes or no (the open suggestions),
  // and assistant_messages (stats nudges, and questions with their answers).

  function loadChat() {
    var s = st;
    return ctx.rpc('assistant_chat').then(
      function (c) {
        if (s !== st) return;
        s.chat = c || { messages: [], week: null };
        s.chat.messages = s.chat.messages || [];
        s.chat.at = Date.now();
      },
      function () {
        if (s === st && !s.chat) s.chat = { messages: [], week: null, failed: true, at: Date.now() };
      },
    );
  }
  function onChat() {
    return onTab('chat') && !!$('#ac-thread');
  }
  function dayLabel(d) {
    var now = new Date();
    var a = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    var b = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    var days = Math.round((a - b) / 86400000);
    if (days === 0) return 'Today';
    if (days === 1) return 'Yesterday';
    return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).replace(',', '');
  }
  function timeOf(iso) {
    return new Date(iso).toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: TZ }).replace(/\s/g, '').toLowerCase();
  }
  function hostPath(url) {
    return String(url || '').replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
  }
  function bubble(who, body, cls, acts, attrs) {
    return (
      '<div class="ac-msg"' +
      (attrs || '') +
      '><span class="ac-av" aria-hidden="true">D</span><div class="ac-bub' +
      (cls ? ' ' + cls : '') +
      '"><div class="ac-who">' +
      esc(who) +
      '</div>' +
      body +
      (acts ? '<div class="ac-acts">' + acts + '</div>' : '') +
      '</div></div>'
    );
  }
  function mine(text) {
    return '<div class="ac-msg me"><div class="ac-bub">' + esc(text) + '</div></div>';
  }
  function paras(text) {
    return String(text || '')
      .split(/\n+/)
      .map(function (x) {
        return '<p>' + esc(x) + '</p>';
      })
      .join('');
  }
  var NEXT = {
    analytics: ['#/analytics', 'Open Analytics'],
    events: ['#/events', 'Open your events'],
    poster: ['#/designs/new', 'Make a poster'],
  };
  var CHECK_FAIL = {
    unreachable: 'I couldn’t open your what’s-on page this morning. If the address has changed, update it and I’ll check the new one.',
    none_found: 'I couldn’t find any dated events on your what’s-on page this morning. If they’ve moved to another page, give me the new address.',
    blocked: 'Your website didn’t let me read your what’s-on page this morning. If you use a ticket site, its page for your venue may work instead.',
    error: 'Something went wrong with this morning’s check. I’ll try again tomorrow.',
  };

  /** Everything in the thread, oldest first: [{ at, html }]. */
  function threadItems() {
    var items = [];
    var w = st.data.watch;
    var WHAT = { added: 'Added', moved: 'New time', gone: 'Gone from your page' };

    // What the morning check did, a message a day.
    var days = {};
    (st.data.recent || []).forEach(function (r) {
      if (!r.at) return;
      var k = new Date(r.at).toDateString();
      (days[k] = days[k] || []).push(r);
    });
    Object.keys(days).forEach(function (k) {
      var list = days[k];
      var last = list.reduce(function (a, r) {
        return r.at > a ? r.at : a;
      }, '');
      items.push({
        at: last,
        html: bubble(
          'Dayli · Daily check · ' + timeOf(last),
          '<p>' +
            (w ? 'I checked <a href="' + esc(w.url) + '" target="_blank" rel="noopener">' + esc(hostPath(w.url)) + '</a> and kept your events up to date:' : 'I kept your events up to date:') +
            '</p>' +
            list
              .map(function (r) {
                return (
                  '<div class="ac-line"><span class="vw-tag' +
                  (r.kind === 'gone' ? ' warn' : r.kind === 'added' ? ' ok' : '') +
                  '">' +
                  esc(WHAT[r.kind] || r.kind) +
                  '</span> ' +
                  (r.event_id ? '<a href="#/events/' + encodeURIComponent(r.event_id) + '"><b>' + esc(r.title) + '</b></a>' : '<b>' + esc(r.title) + '</b>') +
                  (r.starts_at ? ' · ' + esc(day(r.starts_at) + ', ' + clock(r.starts_at)) : '') +
                  (r.kind === 'moved' && r.was_starts_at ? ' <span class="hint">(was ' + esc(clock(r.was_starts_at)) + ')</span>' : '') +
                  '</div>'
                );
              })
              .join(''),
        ),
      });
    });

    // This morning's check when it had nothing to do, or couldn't do it.
    if (w && w.enabled && w.last_checked_at && !days[new Date(w.last_checked_at).toDateString()]) {
      if (w.last_result && CHECK_FAIL[w.last_result]) {
        items.push({
          at: w.last_checked_at,
          html: bubble(
            'Dayli · Daily check · ' + timeOf(w.last_checked_at),
            '<p>' + esc(CHECK_FAIL[w.last_result]) + '</p>',
            'need',
            '<a class="btn small" href="#/assistant?tab=page">Check the address</a>',
          ),
        });
      } else {
        items.push({
          at: w.last_checked_at,
          html:
            '<div class="ac-sys">Daily check at ' +
            esc(timeOf(w.last_checked_at)) +
            (typeof w.last_found === 'number' ? ' · ' + w.last_found + (w.last_found === 1 ? ' event' : ' events') + ' on your page' : '') +
            ' · nothing new</div>',
        });
      }
    }

    // What needs a yes or no.
    st.data.suggestions.forEach(function (sg) {
      var p = sg.payload || {};
      var start = p.starts_at || sg.starts_at;
      var title = '<b>' + esc(p.title || sg.title) + '</b>';
      var when = start ? esc(day(start) + ', ' + clock(start)) : '';
      var body;
      var acts;
      if (sg.kind === 'gone') {
        body = title + (when ? ' (' + when + ')' : '') + ' isn’t on your what’s-on page any more. Take it down from Dayli, or keep it if it’s still on?';
        acts = '<button type="button" class="btn small primary" data-act="down">Take it down</button><button type="button" class="btn small" data-act="dismiss">Keep it</button>';
      } else if (sg.kind === 'changed') {
        body = title + ': ' + esc(sg.summary || (start ? 'now starts ' + clock(start) + ' on ' + day(start) + ' on your page' : 'the time has changed on your page')) + '. Change it on Dayli too?';
        acts = '<button type="button" class="btn small primary" data-act="update">Update it</button><button type="button" class="btn small" data-act="dismiss">Leave it</button>';
      } else {
        body = 'I found ' + title + (when ? ' on ' + when : '') + ' on your what’s-on page. Want to add it?' + (sg.summary ? ' <span class="hint">' + esc(sg.summary) + '</span>' : '');
        acts = '<button type="button" class="btn small primary" data-act="review">Check and add it</button><button type="button" class="btn small" data-act="dismiss">Don’t add it</button>';
      }
      items.push({
        at: sg.created_at || new Date().toISOString(),
        html: bubble('Dayli · Needs you', '<p>' + body + '</p>', 'need', acts, ' data-sugg="' + esc(sg.id) + '" id="ac-s-' + esc(sg.id) + '"'),
      });
    });

    // Stats nudges, questions and answers.
    (st.chat.messages || []).forEach(function (m) {
      if (m.role === 'me') return items.push({ at: m.created_at, html: mine(m.body) });
      var d = m.data || {};
      if (m.kind === 'busy' || m.kind === 'quiet') {
        var t = d.title && m.body.indexOf(d.title) === 0 ? '<b>' + esc(d.title) + '</b>' + esc(m.body.slice(d.title.length)) : esc(m.body);
        var id = m.event_id ? encodeURIComponent(m.event_id) : '';
        var acts = id
          ? m.kind === 'busy'
            ? '<a class="btn small primary" href="#/designs/new?event=' + id + '">Make a post</a><a class="btn small" href="#/analytics/' + id + '">See its stats</a>'
            : '<a class="btn small primary" href="#/events/' + id + '">Edit the event</a><a class="btn small" href="#/analytics/' + id + '">See its stats</a>'
          : '';
        return items.push({ at: m.created_at, html: bubble('Dayli · Your stats', '<p>' + t + '</p>', 'stat', acts) });
      }
      var next = NEXT[d.next];
      items.push({ at: m.created_at, html: bubble('Dayli', paras(m.body), '', next ? '<a class="btn small" href="' + next[0] + '">' + esc(next[1]) + '</a>' : '') });
    });

    items.sort(function (a, b) {
      return String(a.at) < String(b.at) ? -1 : String(a.at) > String(b.at) ? 1 : 0;
    });
    return items;
  }

  function threadHtml() {
    var items = threadItems();
    var out = '';
    if (!items.length) {
      var w = st.data.watch;
      out += bubble(
        'Dayli',
        '<p>Hello, I’m Dayli. ' +
          (w && w.enabled ? 'Each morning I check your what’s-on page and keep your events up to date. ' : 'Give me your what’s-on page and I’ll check it each morning and keep your events up to date. ') +
          'I’ll also tell you here when an event gets busy or goes quiet.</p><p>Ask me anything about your events, or paste a link to add one.</p>',
        '',
        w ? '' : '<a class="btn small primary" href="#/assistant/setup">Set up the morning check</a>',
      );
    }
    var lastDay = '';
    items.forEach(function (it) {
      var label = dayLabel(new Date(it.at));
      if (label !== lastDay) {
        out += '<div class="ac-sys ac-day">' + esc(label) + '</div>';
        lastDay = label;
      }
      out += it.html;
    });
    if (st.asking) {
      if (lastDay !== 'Today') out += '<div class="ac-sys ac-day">Today</div>';
      out += mine(st.asking) + bubble('Dayli', '<p class="ac-think"><span class="spin"></span> Looking at your numbers…</p>');
    } else if (st.askError) {
      out += bubble('Dayli', '<p>' + esc(st.askError) + '</p>', 'need');
    }
    return out;
  }

  function pct(cur, prev) {
    cur = Number(cur || 0);
    prev = Number(prev || 0);
    if (!prev) return cur ? 'new' : '';
    var p = Math.round(((cur - prev) / prev) * 100);
    return (p > 0 ? '+' : p < 0 ? '−' : '') + Math.abs(p) + '%';
  }
  function tile(n, label, delta) {
    return (
      '<div class="ac-tile"><b>' +
      esc(Number(n || 0).toLocaleString('en-GB')) +
      '</b><span>' +
      esc(label) +
      (delta ? ' <em class="' + (delta.charAt(0) === '−' ? 'down' : '') + '">' + esc(delta) + '</em>' : '') +
      '</span></div>'
    );
  }
  function sw(key, on, label, sub, disabled) {
    return (
      '<div class="ac-auto"><div><b>' +
      esc(label) +
      '</b><div class="hint">' +
      sub +
      '</div></div>' +
      (key
        ? '<label class="switch"><input type="checkbox" data-sw="' + key + '"' + (on ? ' checked' : '') + (disabled ? ' disabled' : '') + ' aria-label="' + esc(label) + '" /> <span>' + (on ? 'On' : 'Off') + '</span></label>'
        : '') +
      '</div>'
    );
  }
  function sideHtml() {
    var list = st.data.suggestions;
    var w = st.data.watch;
    var c = st.chat || {};
    var wk = c.week;
    var WHY_NEED = { gone: 'gone from your page', changed: 'new time on your page' };
    var h =
      '<div class="card ac-card"><h3>Needs you' +
      (list.length ? ' <span class="ac-count">' + list.length + '</span>' : '') +
      '</h3>' +
      (list.length
        ? list
            .slice(0, 5)
            .map(function (sg) {
              var p = sg.payload || {};
              return '<button type="button" class="ac-need" data-jump="' + esc(sg.id) + '"><b>' + esc(p.title || sg.title) + '</b> ' + esc(WHY_NEED[sg.kind] || 'new on your page') + '</button>';
            })
            .join('') + (list.length > 5 ? '<p class="hint">And ' + (list.length - 5) + ' more in the chat.</p>' : '')
        : '<p class="hint">Nothing needs you right now.</p>') +
      '</div>';
    h +=
      '<div class="card ac-card"><h3>This week</h3>' +
      (wk
        ? '<div class="ac-tiles">' +
          tile(wk.views, 'views', pct(wk.views, wk.views_prev)) +
          tile(wk.ticket_taps, 'ticket taps', pct(wk.ticket_taps, wk.ticket_taps_prev)) +
          tile(wk.saves, 'calendar saves') +
          tile(wk.live, 'events live') +
          '</div><p class="hint">Compared with the week before. Dayli posts in the chat when an event gets busy or goes quiet.</p>'
        : '<p class="hint">Your numbers couldn’t load just now.</p>') +
      '</div>';
    var rows = '';
    if (w) {
      var ran = w.enabled
        ? w.last_checked_at
          ? 'Ran ' + checkedWhen(w.last_checked_at) + (w.last_result === 'ok' && typeof w.last_found === 'number' ? ' · found ' + w.last_found + (w.last_found === 1 ? ' event' : ' events') : '')
          : 'The first check is tomorrow morning'
        : 'Off';
      rows += sw('daily', w.enabled, 'Daily check', esc(ran));
      if (w.confirmed_at) rows += sw('auto', !!w.auto, 'Automatic updates', w.auto ? 'New events go live, times are followed' : 'Off: changes come here to check first');
      else rows += sw('', false, 'Automatic updates', '<a href="#/assistant/setup?url=' + encodeURIComponent(w.url) + '">Turn on</a> to put new events live by themselves');
      if (w.auto && c.weekly_email != null) rows += sw('weekly', !!c.weekly_email, 'Monday email', 'What Dayli did, each Monday morning');
    } else {
      rows += sw('', false, 'Daily check', 'Not set up yet. <a href="#/assistant/setup">Set it up</a>');
    }
    rows += sw('nudges', c.nudges !== false, 'Stats nudges', 'When an event gets busy or goes quiet');
    h +=
      '<div class="card ac-card"><h3>Automations</h3>' +
      rows +
      (w
        ? '<p class="hint ac-url">Checking <a href="' + esc(w.url) + '" target="_blank" rel="noopener">' + esc(hostPath(w.url)) + '</a> · <a href="#/assistant?tab=page">Change</a></p>'
        : '') +
      '</div>';
    return h;
  }

  var CHIPS = [
    ['ask', 'How are my events doing?'],
    ['ask', 'Which event needs a push?'],
    ['check', 'Check my page now'],
    ['link', 'Add an event from a link'],
    ['poster', 'Make a poster'],
  ];
  function chatTab() {
    $('#as-body').innerHTML =
      '<div class="ac"><div class="card ac-main"><div class="ac-thread" id="ac-thread" aria-live="polite"></div>' +
      '<form class="ac-compose" id="ac-form" novalidate><textarea id="ac-text" rows="1" maxlength="500" placeholder="Ask Dayli about your events, or paste a link to add one…" aria-label="Message Dayli"></textarea>' +
      '<button type="submit" class="ac-send" aria-label="Send">↑</button></form>' +
      '<div class="ac-chips">' +
      CHIPS.map(function (c, i) {
        return '<button type="button" class="ac-chip" data-chip="' + i + '">' + esc(c[1]) + '</button>';
      }).join('') +
      '</div></div><aside class="ac-side" id="ac-side"></aside></div>';
    var ta = $('#ac-text');
    ta.oninput = function () {
      ta.style.height = 'auto';
      ta.style.height = Math.min(ta.scrollHeight, 160) + 'px';
    };
    ta.onkeydown = function (e) {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        send();
      }
    };
    $('#ac-form').onsubmit = function (e) {
      e.preventDefault();
      send();
    };
    $$('[data-chip]').forEach(function (b) {
      b.onclick = function () {
        var c = CHIPS[+b.dataset.chip];
        if (c[0] === 'ask') return askDayli(c[1]);
        if (c[0] === 'link') return ctx.go('#/assistant?tab=link');
        if (c[0] === 'poster') return ctx.go('#/designs/new');
        var w = st.data.watch;
        if (!w) return ctx.go('#/assistant/setup');
        st.page.url = w.url;
        st.pendingFind = w.url;
        ctx.go('#/assistant?tab=page');
      };
    });
    chatRefresh(true);
  }
  function send() {
    var ta = $('#ac-text');
    var text = ta.value.trim();
    if (!text || st.asking) return;
    // One link and nothing else: Dayli fills the event in from it.
    if (!/\s/.test(text) && /^(https?:\/\/|www\.)|^[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/i.test(text)) {
      var url = cleanUrl(text);
      if (url) {
        ta.value = '';
        st.link.url = url;
        st.pendingFill = url;
        return ctx.go('#/assistant?tab=link');
      }
    }
    ta.value = '';
    ta.style.height = 'auto';
    askDayli(text);
  }
  function askDayli(q) {
    if (st.asking) return;
    var s = st;
    st.asking = q;
    st.askError = null;
    chatRefresh(true);
    ask({ action: 'ask', question: q })
      .then(
        function (res) {
          if (res && res.ok && Array.isArray(res.messages)) s.chat.messages = s.chat.messages.concat(res.messages);
          else s.askError = 'I couldn’t answer that just now. Try again in a minute.';
        },
        function (ex) {
          var m = String((ex && ex.message) || '');
          s.askError = /rate_limited/.test(m)
            ? 'That’s 30 questions today. Ask me again tomorrow.'
            : /not_organiser/.test(m)
              ? 'Set up your organiser profile first, then ask me again.'
              : 'I couldn’t answer that just now. Try again in a minute.';
          if (s.askError) s.chat.messages = s.chat.messages.concat([{ id: 'q' + Date.now(), role: 'me', kind: 'chat', body: q, data: {}, created_at: new Date().toISOString() }]);
        },
      )
      .then(function () {
        s.asking = null;
        if (s === st && onChat()) chatRefresh(true);
      });
  }
  function chatRefresh(toEnd) {
    var thread = $('#ac-thread');
    if (!thread) return;
    var atEnd = thread.scrollHeight - thread.scrollTop - thread.clientHeight < 80;
    thread.innerHTML = threadHtml();
    if (toEnd || atEnd) thread.scrollTop = thread.scrollHeight;
    var box = $('#ac-side');
    if (box) box.innerHTML = sideHtml();
    ctx.setCount(st.data.suggestions.length);
    bindChat();
  }
  function bindChat() {
    var list = st.data.suggestions;
    $$('#ac-thread [data-sugg]').forEach(function (row) {
      var sg = list.filter(function (x) {
        return x.id === row.dataset.sugg;
      })[0];
      if (!sg) return;
      $$('[data-act]', row).forEach(function (b) {
        b.onclick = function () {
          var act = b.dataset.act;
          if (act === 'review') return reviewSuggestion(sg, b);
          if (act === 'update') return updateFrom(sg, b);
          if (act === 'down') return takeDown(sg, b);
          b.disabled = true;
          decide(sg.id, 'dismissed').then(
            function () {
              side();
            },
            function (ex) {
              b.disabled = false;
              ctx.toast(ctx.friendly(ex));
            },
          );
        };
      });
    });
    $$('#ac-side [data-jump]').forEach(function (b) {
      b.onclick = function () {
        var m = $('#ac-s-' + b.dataset.jump);
        if (!m) return;
        m.scrollIntoView({ behavior: 'smooth', block: 'center' });
        m.classList.add('ac-flash');
        setTimeout(function () {
          m.classList.remove('ac-flash');
        }, 1400);
      };
    });
    $$('#ac-side [data-sw]').forEach(function (box) {
      box.onchange = function () {
        var want = box.checked;
        var key = box.dataset.sw;
        var w = st.data.watch;
        box.disabled = true;
        var done =
          key === 'daily'
            ? watch(w.url, want)
            : key === 'auto'
              ? ctx.rpc('assistant_auto_set', { p_on: want }).then(adopt)
              : ctx.rpc('assistant_prefs_set', key === 'weekly' ? { p_weekly_email: want } : { p_nudges: want }).then(function (p) {
                  if (p) {
                    st.chat.nudges = p.nudges;
                    st.chat.weekly_email = p.weekly_email;
                  }
                });
        done.then(
          function () {
            var SAY = {
              daily: want ? 'Dayli will check your page each morning.' : 'The morning check is off.',
              auto: want ? 'New events on your page will go live by themselves.' : 'Automatic updates are off. Changes come to the chat first.',
              weekly: want ? 'You’ll get the Monday email.' : 'No more Monday emails.',
              nudges: want ? 'Dayli will tell you when an event gets busy or goes quiet.' : 'Stats nudges are off.',
            };
            ctx.toast(SAY[key]);
            chatRefresh();
          },
          function (ex) {
            box.disabled = false;
            box.checked = !want;
            ctx.toast(ctx.friendly(ex));
          },
        );
      };
    });
  }

  // --- From one link ---------------------------------------------------------------

  function linkTab() {
    var L = st.link;
    $('#as-body').innerHTML =
      '<div class="as-ai"><h3><span class="as-spark">D</span> Paste an event link</h3>' +
      '<form class="as-paste" id="as-link" novalidate><input type="url" name="url" placeholder="https://" aria-label="Link to the event’s page" value="' +
      esc(L.url) +
      '" /><button class="btn primary" type="submit"' +
      (L.busy ? ' disabled' : '') +
      '>Fill in</button></form>' +
      '<div class="hint">Works with your own website, Universe, Ticket Tailor, WeGotTickets, Eventbrite, Skiddle, Facebook events and most venue pages.</div></div>' +
      '<div id="as-out"></div>';
    $('#as-link').onsubmit = function (e) {
      e.preventDefault();
      if (L.busy) return;
      var typed = $('#as-link [name=url]').value;
      var url = cleanUrl(typed);
      if (!url) {
        L.url = typed.trim();
        L.found = null;
        L.error = 'Paste the link to the event’s page, like yourwebsite.co.uk/events/quiz-night';
        return linkOut();
      }
      fill(url);
    };
    linkOut();
  }
  function linkOut() {
    var L = st.link;
    var out = $('#as-out');
    if (!out) return;
    if (L.busy) out.innerHTML = wait('Reading the page…');
    else if (L.choices) choicesOut(out, L.choices);
    else if (L.error) out.innerHTML = told(L.error);
    else if (L.found) review(out, L.found);
    else out.innerHTML = '';
  }
  function fill(url) {
    var s = st;
    var L = st.link;
    L.url = url;
    L.busy = true;
    L.error = null;
    L.found = null;
    L.choices = null;
    linkTab();
    ask({ action: 'link', url: url })
      .then(
        function (res) {
          if (res && res.ok && res.event) L.found = found(res.event, 'link', null);
          else if (res && res.reason === 'list' && Array.isArray(res.choices) && res.choices.length) L.choices = res.choices;
          else {
            L.error = why(res && res.reason);
            cantOpen(res && res.reason, url);
          }
        },
        function (ex) {
          L.error = say(ex);
        },
      )
      .then(function () {
        L.busy = false;
        if (s === st && onTab('link')) linkTab();
      });
  }

  // A link to a list of events (a ticket site's search results): tap yours, and Dayli reads its own page.
  function choicesOut(out, choices) {
    out.innerHTML =
      '<div class="card as-choices"><h3>That link is a list of events</h3>' +
      '<div class="hint">Which one is yours? Dayli will read its own page.</div>' +
      choices
        .map(function (c, i) {
          var when = c.date ? dayOf(c.date) : '';
          var sub = [when, c.venue].filter(Boolean).join(' · ');
          return (
            '<button type="button" class="as-choice" data-i="' +
            i +
            '"><b>' +
            esc(c.title) +
            '</b>' +
            (sub ? '<span>' + esc(sub) + '</span>' : '') +
            '</button>'
          );
        })
        .join('') +
      '<div class="hint">Not there? Open your event on the site and copy the link from its own page.</div></div>';
    out.querySelectorAll('.as-choice').forEach(function (b) {
      b.onclick = function () {
        var c = choices[Number(b.getAttribute('data-i'))];
        if (c && /^https:\/\//.test(c.url)) fill(c.url);
      };
    });
  }
  // "2027-03-13" → "Sat 13 Mar 2027" (the year only when it isn't this year).
  function dayOf(date) {
    var d = new Date(date + 'T12:00:00Z');
    if (isNaN(d.getTime())) return '';
    var opts = { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' };
    if (d.getUTCFullYear() !== new Date().getUTCFullYear()) opts.year = 'numeric';
    return d.toLocaleDateString('en-GB', opts).replace(',', '');
  }

  // What was found, as the boxes of the "Check and publish" card hold it.
  function found(ev, from, suggestion) {
    var tz = ev.timezone || TZ;
    var s = ctx.isoToZoned(ev.starts_at, tz);
    var e = ctx.isoToZoned(ev.ends_at, tz);
    var date = ev.date || s.date;
    // Free only when the page says free; no price found is "not known", for them to say.
    var priced = ev.price_from_pence != null && ev.is_free !== true;
    var unknown = ev.is_free !== true && !priced;
    return {
      ev: ev,
      from: from,
      suggestion: suggestion,
      unknown: unknown, // no price on the page: they say how tickets work
      file: null, // a picture of their own, instead of the one found
      cover: null, // { key, path } once a picture is uploaded
      savedId: null,
      // A weekly event ("Tuesday to Saturday, 8am to 5pm"): its days, from the page.
      repeat: Array.isArray(ev.repeat) && ev.repeat.length ? ev.repeat : null,
      f: {
        repeat: Array.isArray(ev.repeat) && ev.repeat.length > 0,
        title: ev.title || '',
        date: date,
        // With doors, Dayli's start is the doors time and "Starts" the other time, if the page gave one.
        doors: hhmm(ev.doors_time),
        start: hhmm(ev.start_time) || (ev.doors_time ? '' : s.time),
        end: hhmm(ev.end_time) || e.time,
        // An end on a later day (a festival): kept, and shown as its own box.
        endDate: e.date && date && e.date > date ? e.date : '',
        price: priced ? (ev.price_from_pence / 100).toFixed(2) : '',
        category: category(ev.category),
        venue: ev.venue_name || '',
        address: ev.address || '',
        description: ev.description || '',
        mode: ev.is_free === true ? 'none' : canLink() && ev.ticket_url ? 'external' : unknown ? '' : 'dayli',
        ticket: ev.ticket_url || '',
        capacity: '',
        tags: (ev.tags || []).join(', '),
        useImage: !!ev.image_url,
      },
    };
  }
  var DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  var WEEK = [1, 2, 3, 4, 5, 6, 0];
  function hourText(t) {
    var m = /^(\d{2}):(\d{2})$/.exec(t || '');
    if (!m) return '';
    var h = Number(m[1]);
    var ap = h >= 12 ? 'pm' : 'am';
    var h12 = h % 12 || 12;
    return h12 + (m[2] === '00' ? '' : '.' + m[2]) + ap;
  }
  function repeatText(days) {
    var sorted = WEEK.map(function (d) {
      return days.filter(function (x) {
        return Number(x.dow) === d;
      })[0];
    }).filter(Boolean);
    var groups = [];
    sorted.forEach(function (x) {
      var times = hourText(x.start) + (x.end ? ' to ' + hourText(x.end) : '');
      var last = groups[groups.length - 1];
      var next = last && WEEK.indexOf(Number(x.dow)) === WEEK.indexOf(Number(last.to)) + 1;
      if (last && last.times === times && next) last.to = x.dow;
      else groups.push({ from: x.dow, to: x.dow, times: times, n: 1 });
      if (last && last.to === x.dow) last.n++;
    });
    return groups
      .map(function (g) {
        var days = g.from === g.to ? DAY_SHORT[g.from] : DAY_SHORT[g.from] + (g.n > 2 ? ' to ' : ' and ') + DAY_SHORT[g.to];
        return days + (g.times ? ' ' + g.times : '');
      })
      .join(', ');
  }
  var FROM = { page: 'from page', ticket_page: 'from ticket page', 'ticket page': 'from ticket page', tickets: 'from ticket page' };
  function fromTag(source) {
    if (!source) return '';
    var label = FROM[String(source).toLowerCase()] || 'from ' + String(source).replace(/_/g, ' ');
    return ' <span class="as-from">' + esc(label) + '</span>';
  }

  function review(out, F) {
    var ev = F.ev;
    var f = F.f;
    var src = ev.sources || {};
    var given = function (v) {
      return v ? ' class="as-filled"' : '';
    };
    var field = function (label, input, extra) {
      return '<label class="field"><span>' + label + '</span>' + input + (extra || '') + '</label>';
    };
    var modes = [
      ['none', 'Free, just turn up'],
      ['dayli', 'Tickets through Dayli'],
    ];
    if (canLink()) modes.push(['external', 'Tickets sold elsewhere']);
    out.innerHTML =
      '<form class="card as-check" id="as-check" novalidate>' +
      '<h3 class="as-check-h">Check and publish <span class="pill as-pill-ok">' +
      (F.from === 'suggestion' ? 'From your what’s-on page' : 'Filled in from your link') +
      '</span></h3>' +
      (ev.notes && ev.notes.length
        ? '<div class="notice warn as-notes">' +
          ev.notes
            .map(function (n) {
              return '<div>' + esc(n) + '</div>';
            })
            .join('') +
          '</div>'
        : '') +
      '<div class="as-check-cols"><div class="as-imgcol"><div class="field-label">Image' +
      (ev.image_url ? fromTag('page') : '') +
      '</div><div class="as-pic" id="as-pic"></div>' +
      '<label class="check as-use" id="as-use-row"><input type="checkbox" name="use_image" /> Use this image</label>' +
      '<label class="btn small"><span id="as-own-label">Change image</span><input type="file" name="own" accept="image/*" hidden /></label></div>' +
      '<div class="as-fields">' +
      field('Title' + fromTag(src.title), '<input type="text" name="title" maxlength="120"' + given(f.title) + ' value="' + esc(f.title) + '" />') +
      '<div class="three as-three">' +
      field('Date' + fromTag(src.date), '<input type="date" name="date"' + given(f.date) + ' value="' + esc(f.date) + '" />') +
      field('Doors', '<input type="time" name="doors"' + given(f.doors) + ' value="' + esc(f.doors) + '" />') +
      field(
        'Starts' + (f.doors || f.start ? '' : ' <span class="as-from as-need">add a time</span>'),
        '<input type="time" name="start"' + given(f.start) + ' value="' + esc(f.start) + '" />',
      ) +
      '</div><div class="three as-three">' +
      field('Ends', '<input type="time" name="end"' + given(f.end) + ' value="' + esc(f.end) + '" />') +
      (f.endDate ? field('End date', '<input type="date" name="endDate" class="as-filled" value="' + esc(f.endDate) + '" />') : '') +
      field(
        'Ticket price (£)' + fromTag(src.price),
        '<input type="text" name="price" inputmode="decimal" placeholder="' + (F.unknown ? 'Not on the page' : 'Free') + '"' + given(f.price) + ' value="' + esc(f.price) + '" />',
      ) +
      field(
        'Category',
        '<select name="category" class="as-filled">' +
          ctx.categories
            .map(function (c) {
              return '<option value="' + c[0] + '"' + (c[0] === f.category ? ' selected' : '') + '>' + esc(c[1]) + '</option>';
            })
            .join('') +
          '</select>',
      ) +
      '</div><div class="two as-two">' +
      field('Venue', '<input type="text" name="venue" maxlength="120"' + given(f.venue) + ' value="' + esc(f.venue) + '" />') +
      field(
        'Address',
        '<input type="text" name="address" maxlength="300" placeholder="Street, town and postcode"' + given(f.address) + ' value="' + esc(f.address) + '" />',
      ) +
      '</div></div></div>' +
      (F.repeat
        ? '<div class="as-repeat"><label class="check"><input type="checkbox" name="repeat"' +
          (f.repeat ? ' checked' : '') +
          ' /> Repeats every week: <b>' +
          esc(repeatText(F.repeat)) +
          '</b>' +
          fromTag('page') +
          '</label><div class="hint">Dayli lists the next six weeks of dates and adds more each week. You can change the days later on the event’s form.</div></div>'
        : '') +
      field(
        'Description' + (f.description ? fromTag('page') : ''),
        '<textarea name="description" maxlength="4000"' + given(f.description) + '>' + esc(f.description) + '</textarea>',
      ) +
      '<div class="three as-three">' +
      field(
        'Tickets',
        '<select name="mode">' +
          (F.unknown ? '<option value="">Please choose</option>' : '') +
          modes
            .map(function (m) {
              return '<option value="' + m[0] + '"' + (m[0] === f.mode ? ' selected' : '') + '>' + esc(m[1]) + '</option>';
            })
            .join('') +
          '</select>',
      ) +
      field('Capacity', '<input type="number" name="capacity" min="1" step="1" placeholder="e.g. 90" value="' + esc(f.capacity) + '" />') +
      field('Tags', '<input type="text" name="tags" placeholder="jazz, live" value="' + esc(f.tags) + '" />') +
      '</div>' +
      '<div id="as-ext" hidden>' +
      field('Ticket link', '<input type="url" name="ticket" maxlength="500" placeholder="https://" value="' + esc(f.ticket) + '" />') +
      '</div>' +
      '<div class="hint" id="as-mode-hint"></div>' +
      '<div class="notice error as-err" id="as-err" hidden></div>' +
      '<div class="actions"><button class="btn primary" type="submit" data-go="publish" id="as-publish">Publish</button>' +
      '<button class="btn" type="submit" data-go="draft">Save as draft</button>' +
      '<button type="button" class="btn" id="as-again">Start again</button></div>' +
      '<p class="hint">Nothing is saved until you press a button. With a doors time, Dayli shows doors as the start and puts the other time in the description. With no end time it ends two and a half hours after the start.</p>' +
      '</form>';

    var form = $('#as-check');
    var err = $('#as-err');
    function picture() {
      var pic = $('#as-pic');
      var url = F.file ? F.fileUrl : ev.image_url || '';
      pic.innerHTML = url
        ? '<img alt="" referrerpolicy="no-referrer" src="' + esc(url) + '" />'
        : '<span>No picture found. You can add one.</span>';
      var img = pic.querySelector('img');
      if (img)
        img.onerror = function () {
          pic.innerHTML = '<span>The picture can’t be shown here, but Dayli will still try to fetch it.</span>';
        };
      $('#as-use-row').hidden = !url;
      $('[name=use_image]', form).checked = f.useImage && !!url;
      $('#as-own-label').textContent = url ? 'Change image' : 'Add a picture';
      pic.classList.toggle('off', !!url && !f.useImage);
    }
    function sync() {
      ['title', 'date', 'doors', 'start', 'end', 'price', 'category', 'venue', 'address', 'description', 'mode', 'capacity', 'tags', 'ticket'].forEach(
        function (name) {
          f[name] = $('[name=' + name + ']', form).value;
        },
      );
      var endDate = $('[name=endDate]', form);
      if (endDate) f.endDate = endDate.value;
      var rep = $('[name=repeat]', form);
      if (rep) f.repeat = rep.checked;
      f.useImage = $('[name=use_image]', form).checked;
      $('#as-pic').classList.toggle('off', !f.useImage);
      $('#as-ext').hidden = f.mode !== 'external';
      $('[name=price]', form).disabled = f.mode === 'none';
      var price = parseFloat(f.price);
      var hint = !f.mode
        ? 'Dayli couldn’t find a price on the page. Please check, and choose whether it’s free or ticketed.'
        : f.mode === 'dayli'
          ? 'After saving you’ll set up the tickets: prices, how many, an early bird.' +
            (isNaN(price) ? '' : ' The page says ' + money(Math.round(price * 100)) + ', which you’ll type in there.')
          : f.mode === 'none'
            ? 'No tickets: people say they’re going in the app.' + (isNaN(price) ? '' : ' The price Dayli found won’t be shown.')
            : 'People are sent to your own ticket page to buy.';
      if (ev.price_note && f.mode !== 'none') hint += ' Price on the page: ' + ev.price_note;
      $('#as-mode-hint').textContent = hint;
      $('#as-publish').textContent = f.mode === 'dayli' ? 'Next: tickets' : 'Publish';
    }
    form.oninput = sync;
    form.onchange = sync;
    $('[name=own]', form).onchange = function () {
      var file = this.files && this.files[0];
      this.value = '';
      if (!file) return;
      if (!/^image\//.test(file.type)) return fail('Choose a picture (JPEG, PNG or WebP).');
      if (file.size > 25 * 1024 * 1024) return fail('That picture is over 25 MB. Choose a smaller one.');
      F.file = file;
      F.fileUrl = URL.createObjectURL(file);
      // A different picture from the one an earlier try uploaded.
      if (F.cover && F.cover.key === 'own') F.cover.key = 'old';
      f.useImage = true;
      picture();
    };
    $('#as-again').onclick = function () {
      st.link.found = null;
      st.link.error = null;
      st.link.url = '';
      linkTab();
      var box = $('#as-link [name=url]');
      if (box) box.focus();
    };
    function fail(message) {
      err.hidden = false;
      err.textContent = message;
      err.scrollIntoView({ block: 'center' });
    }
    form.onsubmit = function (e) {
      e.preventDefault();
      err.hidden = true;
      sync();
      var publish = !!(e.submitter && e.submitter.dataset.go === 'publish');
      var button = e.submitter && e.submitter.form === form ? e.submitter : $('#as-publish');
      saveEvent(F, publish, button, form, fail);
    };
    picture();
    sync();
    // An event that names no place is most likely at their own.
    if (!f.venue && !f.address) {
      myPage().then(function (pg) {
        if (!pg || !document.body.contains(form) || f.venue || f.address) return;
        $('[name=venue]', form).value = pg.name || '';
        $('[name=address]', form).value = pg.address || '';
        sync();
      });
    }
  }

  // The picture Dayli found, fetched by the function (the browser can't read
  // another site's pictures itself), as a file the event form's upload takes.
  function fetchedPicture(url) {
    return ask({ action: 'image', url: url }).then(function (res) {
      if (!res || !res.ok || !res.base64) throw new Error('no_image');
      var bytes = atob(res.base64);
      var buf = new Uint8Array(bytes.length);
      for (var i = 0; i < bytes.length; i++) buf[i] = bytes.charCodeAt(i);
      var type = res.mediaType || 'image/jpeg';
      var name = 'cover.' + (type.split('/')[1] || 'jpg').replace('jpeg', 'jpg').replace(/[^a-z0-9]/g, '');
      try {
        return new File([buf], name, { type: type });
      } catch (e) {
        var blob = new Blob([buf], { type: type });
        blob.name = name;
        return blob;
      }
    });
  }
  // The event's picture, uploaded as the event form uploads one (with its
  // small copy). Resolves its path, or null with F.noPicture set when the
  // picture Dayli found can't be fetched: the event is saved without one.
  function coverFor(F) {
    var key = !F.f.useImage ? null : F.file ? 'own' : F.ev.image_url ? 'found' : null;
    F.noPicture = false;
    if (F.cover && F.cover.key !== key) {
      // A picture uploaded on an earlier try that isn't wanted any more.
      ctx.sb.storage
        .from('hero')
        .remove([F.cover.path, ctx.thumbPath(F.cover.path)])
        .catch(function () {});
      F.cover = null;
    }
    if (!key) return Promise.resolve(null);
    if (F.cover) return Promise.resolve(F.cover.path);
    var file =
      key === 'own'
        ? Promise.resolve(F.file)
        : fetchedPicture(F.ev.image_url).catch(function () {
            return null;
          });
    return file.then(function (picked) {
      if (!picked) {
        F.noPicture = true;
        return null;
      }
      return ctx.uploadCover(picked).then(
        function (path) {
          F.cover = { key: key, path: path };
          return path;
        },
        function (ex) {
          if (key === 'own') throw ex;
          F.noPicture = true;
          return null;
        },
      );
    });
  }

  // Saves the checked event as the event form does: the picture, the link
  // check, public_event_save, then how tickets work. Publishing is a second
  // step, and only when they pressed Publish.
  function saveEvent(F, publish, button, form, fail) {
    var f = F.f;
    var ev = F.ev;
    var tz = ev.timezone || TZ;
    var title = f.title.trim();
    if (!title) return fail('Give the event a title.');
    if (!f.date) return fail('Add the date.');
    // It starts on Dayli at doors when there are doors, as the assistant reads pages.
    var startTime = f.doors || f.start;
    if (!startTime) return fail('Add the time it starts.');
    var startsAt = ctx.zonedToIso(f.date, startTime, tz);
    if (!startsAt) return fail('Check the date and the start time.');
    var endsAt = f.end ? ctx.zonedToIso(f.endDate || f.date, f.end, tz) : plusHours(startsAt, 2.5);
    // Past midnight: the end is the next day.
    if (endsAt && new Date(endsAt) <= new Date(startsAt) && !f.endDate) endsAt = plusHours(endsAt, 24);
    if (!endsAt || new Date(endsAt) <= new Date(startsAt)) return fail('The end has to come after the start.');
    var tags = f.tags
      .split(',')
      .map(function (t) {
        return t.trim().slice(0, 30);
      })
      .filter(Boolean);
    if (tags.length > 8) return fail('Up to 8 tags, please.');
    var mode = f.mode;
    if (!mode) return fail('Choose how tickets work for this event: free, or ticketed.');
    var pence = null;
    var ticket = '';
    if (mode === 'external') {
      var amount = f.price.trim() === '' ? NaN : parseFloat(f.price);
      if (f.price.trim() !== '' && (isNaN(amount) || amount < 0)) return fail('The ticket price doesn’t look right.');
      pence = isNaN(amount) ? null : Math.round(amount * 100);
      ticket = cleanUrl(f.ticket);
      if (f.ticket.trim() && !ticket) return fail('The ticket link must start with http:// or https://.');
    }
    var capacity = f.capacity.trim() === '' ? null : parseInt(f.capacity, 10);
    if (capacity !== null && (isNaN(capacity) || capacity < 1)) return fail('Capacity must be a whole number above 0.');
    // Repeating: the date has to be one of its days; this date's times are the ones on the form.
    var repeatDays = null;
    if (F.repeat && f.repeat) {
      if (mode === 'dayli') return fail('Events with Dayli tickets can’t repeat yet. Untick “Repeats every week”, or choose free entry.');
      var wd = new Date(f.date + 'T12:00:00Z').getUTCDay();
      var mine = F.repeat.filter(function (x) {
        return Number(x.dow) === wd;
      })[0];
      if (!mine) {
        var dayName = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][wd];
        return fail('The date is a ' + dayName + ', which isn’t one of the days it repeats on. Pick a date on one of those days, or untick “Repeats every week”.');
      }
      repeatDays = F.repeat.map(function (x) {
        return Number(x.dow) === wd ? { dow: wd, start: startTime, end: f.end || null } : { dow: Number(x.dow), start: x.start, end: x.end || null };
      });
    }
    var description = f.description.trim();
    // A start after doors has no box of its own on an event: it goes in the words.
    if (f.doors && f.start && f.start !== f.doors) {
      var later = clock(ctx.zonedToIso(f.date, f.start, tz), tz);
      if (description.toLowerCase().replace(/\s|\./g, '').indexOf(later.replace(/\./g, '')) < 0)
        description = (description ? description + '\n\n' : '') + 'Doors ' + clock(startsAt, tz) + ', starts ' + later + '.';
    }

    var buttons = $$('button', form);
    var busy = function (on) {
      buttons.forEach(function (b) {
        b.disabled = on;
      });
      ctx.setBusy(button, on, mode === 'dayli' || !publish ? 'Saving…' : 'Publishing…');
    };
    busy(true);
    var where = null;
    var coverPath = null;
    place(f.venue, f.address)
      .then(function (pl) {
        where = pl;
        return coverFor(F);
      })
      .then(function (path) {
        coverPath = path;
        return ctx.checkLinks([title, description, where.venue_name, where.address, tags.join(' ')], path ? [path] : []);
      })
      .then(function () {
        var payload = {
          title: title,
          category: category(f.category),
          tags: tags,
          description: description || null,
          cover_image_path: coverPath,
          starts_at: startsAt,
          ends_at: endsAt,
          timezone: tz,
          venue_name: where.venue_name,
          address: where.address,
          lat: where.lat,
          lon: where.lon,
          capacity: capacity,
        };
        // With Dayli tickets the price comes from the tickets themselves.
        if (mode !== 'dayli') {
          payload.is_free = mode === 'none' || pence === null;
          payload.price_from_pence = mode === 'none' ? null : pence;
          payload.currency = 'GBP';
          payload.ticket_url = mode === 'external' ? ticket || null : null;
        }
        // A second try after something failed half-way changes the same event.
        if (F.savedId) payload.id = F.savedId;
        return ctx.rpc('public_event_save', { p: payload });
      })
      .then(function (saved) {
        F.savedId = (saved && saved.id) || F.savedId;
        return ctx.rpc('public_event_ticketing_set', { p_id: F.savedId, p_mode: mode });
      })
      .then(function () {
        F.madeDates = 0;
        // Unticked after an earlier save made it repeat: stop it again.
        if (!repeatDays && !F.repeatSaved) return null;
        return ctx.rpc('public_event_repeat_set', { p_id: F.savedId, p_days: repeatDays }).then(function (r) {
          F.repeatSaved = !!repeatDays;
          F.madeDates = (repeatDays && r && r.made) || 0;
        });
      })
      .then(function () {
        var id = F.savedId;
        ctx.state.events = null;
        ctx.state.overview = null;
        st.link.found = null;
        st.link.url = '';
        // A suggestion that became an event is dealt with.
        var done = F.suggestion ? decide(F.suggestion, 'added').catch(function () {}) : Promise.resolve();
        return done.then(function () {
          var noPic = F.noPicture ? ' Dayli couldn’t fetch the picture, so add one there.' : '';
          if (mode === 'dayli') {
            ctx.toast('Saved as a draft. Now the tickets.' + noPic);
            return ctx.go('#/tickets/' + id);
          }
          var more = F.madeDates ? ' Dayli added ' + F.madeDates + ' more ' + (F.madeDates === 1 ? 'date' : 'dates') + ' over the next six weeks.' : '';
          if (!publish) {
            ctx.toast('Saved as a draft.' + more + ' Add anything else here, then publish.' + noPic);
            return ctx.go('#/events/' + id);
          }
          if (!verified()) {
            ctx.toast('Saved as a draft. Confirm your email to publish.');
            return ctx.go('#/verify');
          }
          return ctx
            .rpc('public_event_set_status', { p_id: id, p_status: 'published' })
            .then(function () {
              return repeatDays ? ctx.rpc('public_event_series_apply', { p_id: id }) : null;
            })
            .then(
            function () {
              if (more && !F.noPicture) ctx.toast('Published, with every date for the next six weeks.');
              if (F.noPicture) ctx.toast('Published. Dayli couldn’t fetch the picture, so add one from the event’s form.');
              ctx.state.justPublished = id;
              ctx.go('#/events');
            },
            function (ex) {
              // Saved, but not published (something is missing): its form says what.
              ctx.toast('Saved as a draft: ' + ctx.friendly(ex));
              ctx.go('#/events/' + id);
            },
          );
        });
      })
      .catch(function (ex) {
        busy(false);
        fail(ctx.friendly(ex));
      });
  }

  // --- From your what's-on page ----------------------------------------------------

  function pageTab() {
    var P = st.page;
    var w = st.data.watch;
    if (P.url === null) P.url = w && w.url ? w.url : '';
    $('#as-body').innerHTML =
      '<div class="as-ai"><h3><span class="as-spark">D</span> Your what’s-on page</h3>' +
      '<form class="as-paste" id="as-page" novalidate><input type="url" name="url" placeholder="https://yourwebsite.co.uk/whats-on" aria-label="Your what’s-on page" value="' +
      esc(P.url) +
      '" /><button class="btn primary" type="submit"' +
      (P.busy ? ' disabled' : '') +
      '>Find events</button></form>' +
      '<label class="check as-watch"><input type="checkbox" id="as-watch"' +
      (w && w.enabled ? ' checked' : '') +
      ' /> Check this page every morning and suggest new events to me</label>' +
      '<div class="notice error as-err" id="as-watch-err" hidden></div></div>' +
      '<div class="as-cols"><div id="as-found"></div><div><div id="as-sugg-box" data-short="1"></div><div id="as-daily-box"></div></div></div>';
    var input = $('#as-page [name=url]');
    var box = $('#as-watch');
    var err = $('#as-watch-err');
    input.oninput = function () {
      P.url = input.value;
    };
    $('#as-page').onsubmit = function (e) {
      e.preventDefault();
      if (P.busy) return;
      err.hidden = true;
      var url = cleanUrl(input.value);
      if (!url) {
        P.found = null;
        P.error = 'Paste the address of the page on your website that lists your events, like yourwebsite.co.uk/whats-on';
        return foundCard();
      }
      find(url);
    };
    box.onchange = function () {
      err.hidden = true;
      var now = st.data.watch;
      var url = cleanUrl(input.value) || (now && now.url) || '';
      if (!url) {
        if (box.checked) {
          box.checked = false;
          err.hidden = false;
          err.textContent = 'Paste the address of your what’s-on page first.';
        }
        return;
      }
      var want = box.checked;
      box.disabled = true;
      watch(url, want).then(
        function () {
          box.disabled = false;
          ctx.toast(want ? 'Dayli will check that page each morning.' : 'The morning check is off.');
        },
        function (ex) {
          box.disabled = false;
          box.checked = !want;
          err.hidden = false;
          err.textContent = /bad_url/.test(String(ex && ex.message))
            ? 'That doesn’t look like a web address. It should start with https://'
            : /not_organiser/.test(String(ex && ex.message))
              ? 'Set up your organiser profile first.'
              : ctx.friendly(ex);
        },
      );
    };
    foundCard();
    side();
  }
  function watch(url, on) {
    return ctx.rpc('assistant_watch_set', { p_url: url, p_enabled: on }).then(function (d) {
      adopt(d);
      side();
    });
  }
  function find(url) {
    var s = st;
    var P = st.page;
    P.url = url;
    P.busy = true;
    P.error = null;
    P.found = null;
    P.result = null;
    pageTab();
    ask({ action: 'page', url: url })
      .then(
        function (res) {
          if (res && res.ok && res.events && res.events.length) {
            P.found = { events: res.events, total: typeof res.found === 'number' ? res.found : res.events.length, more: res.more === true };
            P.ticks = res.events.map(function (ev) {
              return !ev.already;
            });
            P.times = res.events.map(function () {
              return '';
            });
            P.added = res.events.map(function () {
              return null;
            });
          } else {
            P.error = why((res && res.reason) || 'none_found');
            cantOpen(res && res.reason, url);
          }
        },
        function (ex) {
          P.error = say(ex);
        },
      )
      .then(function () {
        P.busy = false;
        if (s !== st) return;
        // The page they asked for is the one checked each morning, if that's ticked.
        var w = st.data.watch;
        var box = $('#as-watch');
        var follow = P.found && onTab('page') && box && box.checked && (!w || w.url !== url || !w.enabled) ? watch(url, true).catch(function () {}) : null;
        if (onTab('page')) pageTab();
        return follow;
      });
  }
  function rowStart(i) {
    var ev = st.page.found.events[i];
    if (ev.starts_at) return ev.starts_at;
    return ev.date && st.page.times[i] ? ctx.zonedToIso(ev.date, st.page.times[i], TZ) : null;
  }
  function rowEnd(i, start) {
    var ev = st.page.found.events[i];
    var end = ev.ends_at || (ev.date && ev.end_time ? ctx.zonedToIso(ev.date, hhmm(ev.end_time), TZ) : null);
    if (end && new Date(end) <= new Date(start)) end = plusHours(end, 24);
    return end && new Date(end) > new Date(start) ? end : plusHours(start, 2.5);
  }
  function foundCard() {
    var P = st.page;
    var box = $('#as-found');
    if (!box) return;
    if (P.busy) {
      box.innerHTML = wait('Reading your what’s-on page…');
      return;
    }
    if (P.error) {
      box.innerHTML = told(P.error);
      return;
    }
    if (!P.found) {
      box.innerHTML =
        '<div class="card"><h3>How it works</h3><p class="muted as-how">Paste the address of the page on your website that lists what’s coming up, then press Find events. Dayli shows what it found and you tick the ones to add. They’re added as drafts: nothing goes live until you publish it.</p></div>';
      return;
    }
    var events = P.found.events;
    var already = events.filter(function (ev) {
      return ev.already;
    }).length;
    var result = '';
    if (P.result) {
      var r = P.result;
      var lines = [];
      if (r.added)
        lines.push(
          'Added ' +
            r.added +
            (r.added === 1 ? ' draft' : ' drafts') +
            '. Drafts are only visible to you until you publish them. <a href="#/events">Go to your events</a>',
        );
      if (r.priced) lines.push('Dayli kept the prices it found. To sell tickets on Dayli, open a draft and choose Tickets through Dayli.');
      if (r.noPrice) lines.push(r.noPrice + (r.noPrice === 1 ? ' has' : ' have') + ' no price on your page. Open ' + (r.noPrice === 1 ? 'it' : 'them') + ' to say whether it’s free or ticketed.');
      if (r.noPlace) lines.push(r.noPlace + (r.noPlace === 1 ? ' draft needs' : ' drafts need') + ' the venue and address adding before publishing.');
      if (r.noTime.length)
        lines.push(
          esc(r.noTime.slice(0, 3).join(', ')) +
            (r.noTime.length > 3 ? ' and ' + (r.noTime.length - 3) + ' more' : '') +
            (r.noTime.length === 1 ? ' needs' : ' need') +
            ' a start time. Type one next to it and add it again.',
        );
      r.failed.slice(0, 3).forEach(function (x) {
        lines.push('“' + esc(x.title) + '” wasn’t added: ' + esc(x.why));
      });
      result = ctx.notice(
        r.failed.length || r.noTime.length ? 'warn' : 'info',
        lines
          .map(function (l) {
            return '<div>' + l + '</div>';
          })
          .join(''),
      );
    }
    box.innerHTML =
      '<div class="card"><h3>Found ' +
      P.found.total +
      (P.found.total === 1 ? ' event' : ' events') +
      (already ? ' · ' + already + ' already on Dayli' : '') +
      '</h3>' +
      (P.found.more ? '<p class="hint as-more">This page has more pages; Dayli read the first one.</p>' : '') +
      '<div class="as-bulk"><button type="button" class="btn small" id="as-tick">Tick all new</button><button type="button" class="btn small" id="as-untick">Untick all</button></div>' +
      '<div class="as-list">' +
      events
        .map(function (ev, i) {
          var done = P.added[i];
          var off = !!ev.already || !!done;
          var start = rowStart(i);
          var when = ev.starts_at
            ? esc(day(ev.starts_at)) + '<br />' + esc(clock(ev.starts_at))
            : esc(ev.date ? dayOf(ev.date) : 'No date') +
              (ev.date && !off
                ? '<input type="time" class="as-time" data-time="' + i + '" aria-label="Start time for ' + esc(ev.title) + '" value="' + esc(P.times[i]) + '" />'
                : '');
          var meta = [
            ev.is_free ? 'Free' : ev.price_from_pence != null ? money(ev.price_from_pence) : 'Price not shown on page',
            categoryName(category(ev.category)),
          ].join(' · ');
          var flags = ev.flags || [];
          var pills = done
            ? '<a class="pill as-pill-ok" href="#/events/' + esc(done) + '">Draft added</a>'
            : ev.already
              ? '<span class="pill as-pill-ok">Already listed</span>'
              : (flags.indexOf('check_time') >= 0 || !ev.starts_at ? '<span class="pill as-pill-warn">' + (ev.starts_at ? 'Check time' : 'Add a time') + '</span>' : '') +
                  (flags.indexOf('check_price') >= 0 ? '<span class="pill as-pill-warn">Check price</span>' : '') ||
                '<span class="pill">New</span>';
          return (
            '<div class="as-it' +
            (off ? ' off' : '') +
            '"><input type="checkbox" id="as-c-' +
            i +
            '" data-tick="' +
            i +
            '"' +
            (off ? ' disabled' : P.ticks[i] ? ' checked' : '') +
            ' aria-label="Add ' +
            esc(ev.title) +
            '" /><div class="as-dt' +
            (start || off ? '' : ' none') +
            '">' +
            when +
            '</div><label class="as-what" for="as-c-' +
            i +
            '"><span class="as-t">' +
            esc(ev.title) +
            '</span><span class="as-m">' +
            esc(meta) +
            '</span></label><span class="as-pills">' +
            pills +
            '</span></div>'
          );
        })
        .join('') +
      '</div>' +
      result +
      '<div class="actions as-add-row"><button type="button" class="btn primary" id="as-add"></button><span class="hint">You’ll check each one before it goes live.</span></div></div>';
    var count = function () {
      var n = P.ticks.filter(function (t, i) {
        return t && !events[i].already && !P.added[i];
      }).length;
      var add = $('#as-add');
      add.textContent = n ? 'Add ' + n + ' as ' + (n === 1 ? 'a draft' : 'drafts') : 'Tick the events to add';
      add.disabled = !n || P.adding;
    };
    $$('[data-tick]', box).forEach(function (c) {
      c.onchange = function () {
        P.ticks[Number(c.dataset.tick)] = c.checked;
        count();
      };
    });
    $$('[data-time]', box).forEach(function (t) {
      t.onchange = function () {
        P.times[Number(t.dataset.time)] = t.value;
        t.closest('.as-dt').classList.toggle('none', !t.value);
      };
    });
    var all = function (on) {
      events.forEach(function (ev, i) {
        P.ticks[i] = on && !ev.already && !P.added[i];
      });
      $$('[data-tick]', box).forEach(function (c) {
        if (!c.disabled) c.checked = P.ticks[Number(c.dataset.tick)];
      });
      count();
    };
    $('#as-tick').onclick = function () {
      all(true);
    };
    $('#as-untick').onclick = function () {
      all(false);
    };
    $('#as-add').onclick = addDrafts;
    count();
  }
  // Each ticked event becomes a draft (never published), one at a time.
  function addDrafts() {
    var s = st;
    var P = st.page;
    if (P.adding || !P.found) return;
    var events = P.found.events;
    var todo = [];
    var result = { added: 0, priced: 0, noPrice: 0, noPlace: 0, noTime: [], failed: [] };
    events.forEach(function (ev, i) {
      if (!P.ticks[i] || ev.already || P.added[i]) return;
      if (rowStart(i)) todo.push(i);
      else result.noTime.push(ev.title);
    });
    var button = $('#as-add');
    P.adding = true;
    $$('#as-found input, #as-found button').forEach(function (el) {
      el.disabled = true;
    });
    var stopped = false;
    todo
      .reduce(function (chain, i, n) {
        return chain.then(function () {
          if (stopped) return;
          var ev = events[i];
          if (button && document.body.contains(button)) button.textContent = 'Adding ' + (n + 1) + ' of ' + todo.length + '…';
          var start = rowStart(i);
          return place(ev.venue_name, ev.address)
            .then(function (pl) {
              var paid = !ev.is_free && ev.price_from_pence != null;
              // No price on their page isn't "free": only what the page calls free is.
              var free = ev.is_free === true;
              var payload = {
                title: String(ev.title || '').slice(0, 120),
                category: category(ev.category),
                starts_at: start,
                ends_at: rowEnd(i, start),
                timezone: TZ,
                venue_name: pl.venue_name,
                address: pl.address,
                lat: pl.lat,
                lon: pl.lon,
                is_free: free,
                price_from_pence: paid ? ev.price_from_pence : null,
                currency: 'GBP',
              };
              return ctx.rpc('public_event_save', { p: payload }).then(function (saved) {
                P.added[i] = (saved && saved.id) || true;
                P.ticks[i] = false;
                result.added++;
                if (paid) result.priced++;
                else if (!free) result.noPrice++;
                if (pl.lat == null) result.noPlace++;
              });
            })
            .catch(function (ex) {
              result.failed.push({ title: ev.title, why: ctx.friendly(ex) });
              // The day's allowance of new events, or signed out: the rest would fail the same way.
              if (/rate_limit|not_authenticated|JWT expired|not_an_organiser/.test(String(ex && ex.message))) stopped = true;
            });
        });
      }, Promise.resolve())
      .then(function () {
        P.adding = false;
        P.result = result;
        if (result.added) {
          ctx.state.events = null;
          ctx.state.overview = null;
        }
        if (s === st && onTab('page')) foundCard();
      });
  }

  // --- Suggestions and the daily check ---------------------------------------------

  function decide(id, status) {
    return ctx.rpc('assistant_suggestion_decide', { p_id: id, p_status: status }).then(adopt);
  }
  // The suggestions and the daily check, wherever they are on the screen.
  function side() {
    if ($('#ac-thread')) return chatRefresh();
    var box = $('#as-sugg-box');
    if (box) suggestions(box, box.hasAttribute('data-short'));
    var daily = $('#as-daily-box');
    if (daily) dailyCard(daily);
  }
  function suggestions(box, short) {
    var list = st.data.suggestions;
    var w = st.data.watch;
    var shown = short ? list.slice(0, 4) : list;
    var today = new Date().toDateString();
    var fresh =
      list.length &&
      list.every(function (s) {
        return s.created_at && new Date(s.created_at).toDateString() === today;
      });
    var empty =
      w && w.enabled
        ? 'Nothing new. Dayli checks your what’s-on page each morning.'
        : 'Nothing here yet. ' +
          (short
            ? 'Tick the box above and Dayli will check your what’s-on page each morning and suggest anything new.'
            : 'Add your what’s-on page under “From your what’s-on page” and tick the morning check: anything new will show up here.');
    box.innerHTML =
      '<div class="card"><h3>Suggestions</h3>' +
      (st.failed
        ? '<p class="hint">Dayli couldn’t load your suggestions. <button type="button" class="linkish" id="as-reload">Try again</button></p>'
        : !list.length
          ? '<p class="hint as-none">' + esc(empty) + '</p>'
          : '<p class="hint as-sugg-sub">Found on your what’s-on page' +
            (fresh ? ' this morning' : '') +
            '</p>' +
            shown
              .map(function (s) {
                var p = s.payload || {};
                var changed = s.kind === 'changed';
                var gone = s.kind === 'gone';
                var start = p.starts_at || s.starts_at;
                var title = p.title || s.title;
                var sub = gone
                  ? (start ? day(start) + ', ' + clock(start) + '. ' : '') + 'No longer on your page: take it down, or keep it if it’s still on.'
                  : changed
                  ? s.summary || (start ? 'Now starts ' + clock(start) + ' on your page' : 'The time has changed on your page')
                  : s.summary || (start ? day(start) + ', ' + clock(start) : '');
                var thumb = p.image_url
                  ? '<img alt="" referrerpolicy="no-referrer" src="' + esc(p.image_url) + '" onerror="this.remove()" />'
                  : '';
                var tile = start
                  ? '<b>' + esc(new Date(start).toLocaleDateString('en-GB', { day: 'numeric', timeZone: TZ })) + '</b>' +
                    esc(new Date(start).toLocaleDateString('en-GB', { month: 'short', timeZone: TZ }))
                  : '';
                return (
                  '<div class="as-sugg" data-sugg="' +
                  esc(s.id) +
                  '"><span class="as-thumb">' +
                  tile +
                  thumb +
                  '</span><div class="as-sugg-what"><b>' +
                  esc(title) +
                  '</b><div class="hint">' +
                  esc(sub) +
                  '</div></div><div class="as-sugg-acts"><button type="button" class="btn small' +
                  (changed || gone ? '' : ' primary') +
                  '" data-act="' +
                  (gone ? 'down' : changed ? 'update' : 'review') +
                  '">' +
                  (gone ? 'Take down' : changed ? 'Update' : 'Review') +
                  '</button><button type="button" class="linkish" data-act="dismiss">' +
                  (gone ? 'Keep it' : 'Dismiss') +
                  '</button></div></div>'
                );
              })
              .join('') +
            (short && list.length > shown.length ? '<a class="as-all" href="#/assistant">See all ' + list.length + '</a>' : '') +
            (list.length > 1 ? '<button type="button" class="btn small block as-dismiss-all" id="as-dismiss-all">Dismiss all</button>' : '')) +
      '</div>';
    var reload = $('#as-reload');
    if (reload)
      reload.onclick = function () {
        st.failed = false;
        load().then(function () {
          if ($('#as-sugg-box')) side();
        });
      };
    var all = $('#as-dismiss-all');
    if (all)
      all.onclick = function () {
        if (!confirm('Dismiss all ' + list.length + ' suggestions? They won’t be suggested again.')) return;
        all.disabled = true;
        decide(null, 'dismissed').then(
          function () {
            side();
          },
          function (ex) {
            all.disabled = false;
            ctx.toast(ctx.friendly(ex));
          },
        );
      };
    $$('[data-sugg]', box).forEach(function (row) {
      var s = list.filter(function (x) {
        return x.id === row.dataset.sugg;
      })[0];
      if (!s) return;
      $$('[data-act]', row).forEach(function (b) {
        b.onclick = function () {
          var act = b.dataset.act;
          if (act === 'review') return reviewSuggestion(s, b);
          if (act === 'update') return updateFrom(s, b);
          if (act === 'down') return takeDown(s, b);
          b.disabled = true;
          decide(s.id, 'dismissed').then(
            function () {
              side();
            },
            function (ex) {
              b.disabled = false;
              ctx.toast(ctx.friendly(ex));
            },
          );
        };
      });
    });
  }
  // A new event Dayli spotted: read its own page for the full details (what
  // the what's-on page said if that fails), then the "Check and publish" card.
  function reviewSuggestion(s, button) {
    var p = s.payload || {};
    var url = s.event_url || p.event_url || '';
    var base = {
      title: p.title || s.title,
      date: p.date || null,
      // With no time on their page the suggestion's own starts_at is only a day to sort by.
      starts_at: ('starts_at' in p ? p.starts_at : s.starts_at) || null,
      ends_at: p.ends_at || null,
      category: p.category || null,
      price_from_pence: p.price_from_pence == null ? null : p.price_from_pence,
      is_free: p.is_free == null ? null : p.is_free,
      venue_name: p.venue_name || null,
      image_url: p.image_url || null,
      source_url: url || null,
    };
    var mineSt = st;
    ctx.setBusy(button, true, 'Reading…');
    var got = url
      ? ask({ action: 'link', url: url }).then(
          function (res) {
            return res && res.ok && res.event ? res.event : null;
          },
          function () {
            return null;
          },
        )
      : Promise.resolve(null);
    got.then(function (full) {
      ctx.setBusy(button, false);
      if (mineSt !== st) return;
      var ev = full || base;
      if (full) {
        // Anything the event's own page didn't say, from the what's-on page.
        Object.keys(base).forEach(function (k) {
          if (ev[k] == null || ev[k] === '') ev[k] = base[k];
        });
      } else if (url) {
        ev.notes = ['Dayli couldn’t open the event’s own page just now, so this is what your what’s-on page says. Check it carefully.'];
      }
      st.link.found = found(ev, 'suggestion', s.id);
      st.link.url = url;
      st.link.error = null;
      st.link.busy = false;
      ctx.go('#/assistant?tab=link');
    });
  }
  // Gone from their page: back to their drafts once they say so (never by Dayli itself).
  function takeDown(s, button) {
    if (!s.event_id) return ctx.toast('Dayli can’t tell which event this is about. Open the event and change it there.');
    if (!confirm('Take ' + (s.title || 'this event') + ' off Dayli? It goes back to your drafts, so you can put it back later.')) return;
    ctx.setBusy(button, true, 'Taking down…');
    ctx
      .rpc('public_event_set_status', { p_id: s.event_id, p_status: 'draft' })
      .then(function () {
        ctx.state.events = null;
        ctx.state.overview = null;
        return decide(s.id, 'added').catch(function () {});
      })
      .then(
        function () {
          ctx.toast('Taken off Dayli. It’s in your drafts.');
          side();
        },
        function (ex) {
          ctx.setBusy(button, false);
          ctx.toast(ctx.friendly(ex));
        },
      );
  }
  // A time that changed on their page: the same change on their event, once they agree.
  function updateFrom(s, button) {
    var p = s.payload || {};
    var start = p.starts_at || s.starts_at;
    var title = p.title || s.title;
    if (!s.event_id || !start) return ctx.toast('Dayli can’t tell which event this is about. Open the event and change it there.');
    if (!confirm('Change the start time of ' + title + ' to ' + clock(start) + ' on ' + day(start) + '? If it’s published, everyone going will be told.')) return;
    ctx.setBusy(button, true, 'Updating…');
    // No new end given: the event keeps its length.
    var end = p.ends_at
      ? Promise.resolve(p.ends_at)
      : ctx.sb
          .from('public_events')
          .select('starts_at,ends_at')
          .eq('id', s.event_id)
          .maybeSingle()
          .then(
            function (res) {
              var row = res && res.data;
              if (!row || !row.starts_at || !row.ends_at) return null;
              return new Date(new Date(start).getTime() + (new Date(row.ends_at).getTime() - new Date(row.starts_at).getTime())).toISOString();
            },
            function () {
              return null;
            },
          );
    end
      .then(function (endsAt) {
        var change = { id: s.event_id, starts_at: start };
        if (endsAt) change.ends_at = endsAt;
        return ctx.rpc('public_event_save', { p: change });
      })
      .then(function () {
        ctx.state.events = null;
        ctx.state.overview = null;
        return decide(s.id, 'added').catch(function () {});
      })
      .then(
        function () {
          ctx.toast('Start time changed.');
          side();
        },
        function (ex) {
          ctx.setBusy(button, false);
          ctx.toast(ctx.friendly(ex));
        },
      );
  }
  function checkedWhen(iso) {
    var d = new Date(iso);
    var t = d.toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true }).replace(/\s/g, '').toLowerCase();
    var now = new Date();
    var days = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 86400000);
    if (days === 0) return 'today at ' + t;
    if (days === 1) return 'yesterday at ' + t;
    return 'on ' + d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).replace(',', '') + ' at ' + t;
  }
  function autoOffer() {
    return (
      '<div class="as-auto"><p class="hint">Let Dayli put new events from your page live by itself, and follow any time changes. You check the list once first.</p>' +
      '<a class="btn small" href="#/assistant/setup">Keep my events up to date automatically</a></div>'
    );
  }
  // Automatic updates: the switch, and what Dayli did in the last two weeks.
  function autoCard(w) {
    var on = !!w.auto;
    var recent = (st.data.recent || []).slice(0, 8);
    var WHAT = { added: 'Added', moved: 'New time', gone: 'Gone from your page' };
    return (
      '<div class="as-auto"><div class="as-daily-h"><b>Automatic updates</b><label class="switch"><input type="checkbox" id="as-auto"' +
      (on ? ' checked' : '') +
      ' /> <span>' +
      (on ? 'On' : 'Off') +
      '</span></label></div><p class="hint">' +
      (on
        ? 'New events on your page go live by themselves, and time changes are followed. Anything you edit yourself is left alone.'
        : 'Off. New events and time changes come here as suggestions instead.') +
      '</p>' +
      (recent.length
        ? '<ul class="as-log">' +
          recent
            .map(function (r) {
              return (
                '<li><span class="vw-tag' +
                (r.kind === 'gone' ? ' warn' : '') +
                '">' +
                esc(WHAT[r.kind] || r.kind) +
                '</span> ' +
                (r.event_id ? '<a href="#/events/' + encodeURIComponent(r.event_id) + '">' + esc(r.title) + '</a>' : esc(r.title)) +
                (r.starts_at ? '<span class="hint"> · ' + esc(day(r.starts_at) + ', ' + clock(r.starts_at)) + '</span>' : '') +
                '</li>'
              );
            })
            .join('') +
          '</ul>'
        : '') +
      '</div>'
    );
  }
  function dailyCard(box) {
    var w = st.data.watch;
    if (!w) {
      box.innerHTML =
        '<div class="card"><h3>Daily check</h3><p class="hint as-daily-line">Off. Dayli isn’t checking a page for you yet.</p>' +
        autoOffer() +
        '</div>';
      return;
    }
    var today = w.last_checked_at && new Date(w.last_checked_at).toDateString() === new Date().toDateString();
    var last = today ? 'this morning' : 'last time';
    var RESULT = {
      unreachable: 'Dayli couldn’t open your page ' + last + '.',
      none_found: 'No dated events found on that page.',
      blocked: 'Your website didn’t let Dayli read the page ' + last + '.',
      error: 'Something went wrong with the check ' + last + '. Dayli will try again tomorrow.',
    };
    var line = w.enabled ? 'On · ' + (w.last_checked_at ? 'last checked ' + checkedWhen(w.last_checked_at) : 'the first check is tomorrow morning') : 'Off';
    box.innerHTML =
      '<div class="card"><div class="as-daily-h"><h3>Daily check</h3><label class="switch"><input type="checkbox" id="as-daily"' +
      (w.enabled ? ' checked' : '') +
      ' /> <span id="as-daily-word">' +
      (w.enabled ? 'On' : 'Off') +
      '</span></label></div><p class="hint as-daily-line">' +
      esc(line) +
      '</p><p class="hint as-daily-url">Checking <a href="' +
      esc(w.url) +
      '" target="_blank" rel="noopener">' +
      esc(w.url.replace(/^https?:\/\//, '')) +
      '</a></p>' +
      (w.enabled && w.last_checked_at && RESULT[w.last_result] ? '<div class="notice warn as-daily-res">' + esc(RESULT[w.last_result]) + '</div>' : '') +
      (w.enabled && w.last_checked_at && w.last_result === 'ok' && typeof w.last_found === 'number'
        ? '<p class="hint">It found ' + w.last_found + (w.last_found === 1 ? ' event' : ' events') + ' on the page.</p>'
        : '') +
      (w.confirmed_at ? autoCard(w) : autoOffer()) +
      '</div>';
    var auto = $('#as-auto');
    if (auto)
      auto.onchange = function () {
        var want = auto.checked;
        auto.disabled = true;
        ctx.rpc('assistant_auto_set', { p_on: want }).then(
          function (d) {
            adopt(d);
            side();
            ctx.toast(want ? 'New events on your page will go live by themselves.' : 'Automatic updates are off. New events come as suggestions.');
          },
          function (ex) {
            auto.disabled = false;
            auto.checked = !want;
            ctx.toast(ctx.friendly(ex));
          },
        );
      };
    var sw = $('#as-daily');
    sw.onchange = function () {
      var want = sw.checked;
      sw.disabled = true;
      watch(w.url, want).then(
        function () {
          ctx.toast(want ? 'Dayli will check that page each morning.' : 'The morning check is off.');
          // The tick box on the what's-on tab says the same.
          var tick = $('#as-watch');
          if (tick) tick.checked = want;
        },
        function (ex) {
          sw.disabled = false;
          sw.checked = !want;
          ctx.toast(ctx.friendly(ex));
        },
      );
    };
  }

  // --- Automatic events: the setup step and the one-time check -----------------------
  // #/venue/link (a claimed venue's onboarding) and #/assistant/setup (new sign-ups,
  // and from the assistant). They paste their what's-on or ticket page, check what
  // Dayli found once, and the ticked ones go live; after that the morning check keeps
  // them up to date (organiser-assistant, action auto_start; the rest is server side).
  // opts: { top: the onboarding bar (a bare screen) or none for HQ's own,
  //         back, skip, next: where Back, "I'll add events myself" and done go,
  //         skipLabel, url: their what's-on page if Dayli knows it }
  var A = null;
  function setup(opts) {
    if (!A || A.uid !== ctx.uid() || A.at !== opts.next) {
      A = { uid: ctx.uid(), at: opts.next, url: opts.url || '', busy: false, error: null, found: null, ticks: [], times: [], page: undefined, saving: false };
    }
    A.opts = opts;
    if (A.page === undefined) {
      ctx.loading();
      var mine = A;
      return ctx
        .rpc('my_page')
        .then(
          function (pg) {
            mine.page = pg || null;
          },
          function () {
            mine.page = null;
          },
        )
        .then(function () {
          if (mine === A) drawSetup();
        });
    }
    drawSetup();
  }
  function setupShow(html) {
    var o = A.opts;
    if (o.top) {
      ctx.render(o.top + '<div class="hq-wrap hq-left vw au">' + html + '</div>', true);
      document.body.classList.add('hq-bare');
    } else ctx.render('<div class="au au-in">' + html + '</div>');
  }
  function onSetup() {
    return !!$('.au');
  }
  function needsPlace() {
    return !A.page || A.page.lat == null || A.page.lon == null;
  }
  function drawSetup() {
    if (A.found) return drawCheck();
    var o = A.opts;
    var step = function (title, text) {
      return '<li><div><b>' + esc(title) + '</b><span>' + esc(text) + '</span></div></li>';
    };
    setupShow(
      '<p class="cl-kicker">No double entry</p>' +
        '<h1 class="hq-h1 hq-l">Keep your events up to date, automatically</h1>' +
        '<p class="hq-lead">Where do you put your events now? Paste the link and Dayli adds them for you, so you never type them in twice.</p>' +
        '<form id="au-form" novalidate><label class="au-label" for="au-url">Your what’s-on page or ticket page</label>' +
        '<input type="url" id="au-url" inputmode="url" autocomplete="url" placeholder="e.g. yourvenue.co.uk/whats-on" value="' +
        esc(A.url) +
        '"' +
        (A.busy ? ' disabled' : '') +
        ' /><p class="muted small au-sub">Your own website, or your page on the ticket site you use.</p>' +
        '<div id="au-msg">' +
        (A.busy ? wait('Reading your page…') : A.error ? told(A.error) : '') +
        '</div>' +
        '<h2 class="au-h">How it works</h2><ol class="au-how">' +
        step('Dayli reads your page now', 'and shows you what it found. You check it once.') +
        step('Every morning, Dayli looks again', 'New events go live on Dayli by themselves. If you change a time on your page, Dayli changes it too, and tells anyone who saved the event.') +
        step('Nothing is deleted without asking', 'If an event disappears from your page, we ask you before taking it down.') +
        step('One email on Mondays', 'What was added or changed that week. Nothing to do unless something looks wrong.') +
        '</ol><div class="au-charge"><b>You stay in charge.</b> Anything you edit in Dayli HQ is never overwritten. Turn this off any time in Dayli assistant.</div>' +
        '<div class="hq-foot">' +
        (o.back ? '<a class="btn" href="' + esc(o.back) + '">Back</a>' : '<span></span>') +
        '<div class="au-go"><a class="linkish" href="' +
        esc(o.skip) +
        '">' +
        esc(o.skipLabel || 'I’ll add events myself') +
        '</a><button type="submit" class="btn primary hq-big" id="au-read"' +
        (A.busy ? ' disabled' : '') +
        '>Read my page</button></div></div></form>',
    );
    $('#au-form').onsubmit = function (e) {
      e.preventDefault();
      var url = cleanUrl($('#au-url').value);
      if (!url) {
        A.error = 'That doesn’t look like a web address. Check the link and try again.';
        $('#au-msg').innerHTML = told(A.error);
        return;
      }
      readForSetup(url);
    };
  }
  function readForSetup(url) {
    var mine = A;
    A.url = url;
    A.busy = true;
    A.error = null;
    drawSetup();
    ask({ action: 'page', url: url })
      .then(
        function (res) {
          if (res && res.ok && res.events && res.events.length) {
            mine.found = { events: res.events, more: res.more === true };
            mine.ticks = res.events.map(function (ev) {
              return !ev.already;
            });
            mine.times = res.events.map(function () {
              return '';
            });
          } else {
            mine.error = why((res && res.reason) || 'none_found');
            cantOpen(res && res.reason, url);
          }
        },
        function (ex) {
          mine.error = say(ex);
        },
      )
      .then(function () {
        mine.busy = false;
        if (mine === A && onSetup()) drawSetup();
      });
  }
  function setupStart(i) {
    var ev = A.found.events[i];
    if (ev.starts_at) return ev.starts_at;
    return ev.date && A.times[i] ? ctx.zonedToIso(ev.date, A.times[i], TZ) : null;
  }
  function setupEnd(i, start) {
    var ev = A.found.events[i];
    var end = ev.ends_at || (ev.date && ev.end_time ? ctx.zonedToIso(ev.date, hhmm(ev.end_time), TZ) : null);
    if (end && new Date(end) <= new Date(start)) end = plusHours(end, 24);
    return end && new Date(end) > new Date(start) ? end : plusHours(start, 2.5);
  }
  // What goes live now: ticked, not already on Dayli, with a start time.
  function liveNow() {
    return A.found.events.filter(function (ev, i) {
      return A.ticks[i] && !ev.already && !!setupStart(i);
    }).length;
  }
  function drawCheck() {
    var events = A.found.events;
    var rows = events
      .map(function (ev, i) {
        var start = ev.starts_at;
        var when = start ? day(start) + ', ' + clock(start) + (ev.ends_at ? ' to ' + clock(ev.ends_at) : '') : dayOf(ev.date);
        var cost = ev.is_free ? 'Free' : ev.price_from_pence != null ? money(ev.price_from_pence) : '';
        var noTime = !ev.already && ev.flags && ev.flags.indexOf('check_time') >= 0;
        var noPrice = !ev.already && ev.flags && ev.flags.indexOf('check_price') >= 0;
        return (
          '<div class="au-ev' +
          (ev.already ? ' off' : '') +
          '"><input type="checkbox" id="au-t' +
          i +
          '" data-tick="' +
          i +
          '"' +
          (A.ticks[i] ? ' checked' : '') +
          (ev.already ? ' disabled' : '') +
          ' /><div class="au-ev-main"><label for="au-t' +
          i +
          '"><b>' +
          esc(ev.title) +
          '</b></label><div class="muted small">' +
          esc([when, cost].filter(Boolean).join(' · ')) +
          (ev.already ? ' · Already on Dayli' : '') +
          '</div>' +
          (noTime
            ? '<div class="au-look"><span class="vw-tag warn">Needs a look: no start time on your page</span> <input type="time" class="as-time" data-time="' +
              i +
              '" aria-label="Start time for ' +
              esc(ev.title) +
              '" value="' +
              esc(A.times[i]) +
              '" /></div>'
            : noPrice
              ? '<div class="au-look"><span class="vw-tag">No price on your page</span></div>'
              : '') +
          '</div></div>'
        );
      })
      .join('');
    var placeBox = needsPlace()
      ? '<div class="au-place"><label class="au-label" for="au-address">Where are these events?</label><input type="text" id="au-address" maxlength="200" autocomplete="street-address" placeholder="Your venue’s address and postcode" value="' +
        esc((A.page && A.page.address) || '') +
        '" /><p class="muted small au-sub">Dayli puts your events here on the map. It’s saved to your page too.</p></div>'
      : '';
    var n = events.length;
    setupShow(
      '<p class="cl-kicker">Check once</p>' +
        '<h1 class="hq-h1 hq-l">We found ' +
        (n === 1 ? '1 event' : n + ' events') +
        ' on your page</h1>' +
        '<p class="hq-lead">Have a quick look. Untick anything you don’t want on Dayli. After this, Dayli keeps them up to date by itself.</p>' +
        '<div class="au-list">' +
        rows +
        '</div>' +
        (A.found.more ? '<p class="muted small">Your page is long, so Dayli read as much of it as it could. Anything it missed, you can add by hand.</p>' : '') +
        placeBox +
        '<p class="muted small au-note">Anything that needs a look goes live once you’ve checked it. The rest go live now.</p>' +
        '<div id="au-msg"></div>' +
        '<div class="hq-foot"><button type="button" class="btn" id="au-back">Back</button><button type="button" class="btn primary hq-big" id="au-live">Looks right, put them live</button></div>',
    );
    $$('[data-tick]').forEach(function (box) {
      box.onchange = function () {
        A.ticks[Number(box.dataset.tick)] = box.checked;
      };
    });
    $$('[data-time]').forEach(function (t) {
      t.oninput = function () {
        var i = Number(t.dataset.time);
        A.times[i] = t.value;
        // A time typed in is a yes to that one.
        if (t.value && !A.ticks[i]) {
          A.ticks[i] = true;
          var box = $('#au-t' + i);
          if (box) box.checked = true;
        }
      };
    });
    $('#au-back').onclick = function () {
      A.found = null;
      drawSetup();
    };
    $('#au-live').onclick = function () {
      goLive(this);
    };
  }
  function goLive(button) {
    var mine = A;
    var msg = $('#au-msg');
    var items = [];
    var skip = [];
    A.found.events.forEach(function (ev, i) {
      if (ev.already) return;
      if (!A.ticks[i]) return skip.push({ date: ev.date, title: ev.title });
      var start = setupStart(i);
      // No time yet: left for the morning check to suggest.
      if (!start) return;
      items.push({
        date: ev.date,
        title: String(ev.title || '').slice(0, 120),
        starts_at: start,
        ends_at: setupEnd(i, start),
        category: category(ev.category),
        is_free: ev.is_free === true ? true : ev.is_free === false ? false : null,
        price_from_pence: ev.is_free ? null : ev.price_from_pence == null ? null : ev.price_from_pence,
        event_url: ev.event_url || null,
        image_url: ev.image_url || null,
      });
    });
    msg.innerHTML = '';
    ctx.setBusy(button, true, 'Putting them live…');
    var where = Promise.resolve();
    var addressBox = $('#au-address');
    if (needsPlace()) {
      var address = addressBox ? addressBox.value.trim() : '';
      if (!address) {
        ctx.setBusy(button, false);
        msg.innerHTML = ctx.notice('warn', 'Add the address where your events are, so people can find them.');
        if (addressBox) addressBox.focus();
        return;
      }
      where = ctx.geocode(address, (A.page && (A.page.venue_name || A.page.name)) || '').then(function (spot) {
        if (!spot) throw new Error('no_spot');
        return ctx.rpc('page_save', { p: { address: address, lat: spot.lat, lon: spot.lon } }).then(function (pg) {
          mine.page = pg || mine.page;
        });
      });
    }
    where
      .then(function () {
        return ask({ action: 'auto_start', url: mine.url, events: items.slice(0, 60), skip: skip.slice(0, 100) });
      })
      .then(
        function (res) {
          if (res && res.ok) {
            var added = typeof res.added === 'number' ? res.added : 0;
            if (res.assistant) adopt(res.assistant);
            else st.data = null;
            ctx.state.events = null;
            ctx.state.overview = null;
            if (ctx.state.venue) ctx.state.venue = undefined;
            ctx.toast(added ? (added === 1 ? '1 event is live.' : added + ' events are live.') + ' Dayli will check your page each morning.' : 'Done. Dayli will check your page each morning.');
            var next = mine.opts.next;
            A = null;
            return ctx.go(next);
          }
          ctx.setBusy(button, false);
          if (res && res.reason === 'no_place') {
            mine.page = null;
            return drawCheck();
          }
          if (res && res.reason === 'email_unverified') {
            ctx.state.afterVerify = location.hash;
            msg.innerHTML = ctx.notice('warn', 'Confirm your email first, then come back here. <a href="#/verify">Confirm your email</a>');
            return;
          }
          msg.innerHTML = told(say(new Error((res && res.reason) || 'failed')));
        },
        function (ex) {
          ctx.setBusy(button, false);
          var m = String((ex && ex.message) || '');
          msg.innerHTML = /no_spot/.test(m)
            ? ctx.notice('warn', 'Dayli couldn’t find that address on the map. Check it, with the postcode, and try again.')
            : told(say(ex));
        },
      );
  }

  return { screen: screen, peek: peek, setup: setup };
};
