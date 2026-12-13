/* Dayli HQ: everything you run, by month.
 * Part of hq.js, moved here word for word to make that file smaller. hq.js
 * hands over the helpers this needs (S) the first time one of these screens
 * opens, and calls the screens through DayliHQParts.calendar. Loaded before
 * hq.js by index.html. */
(function () {
  'use strict';

  window.DayliHQParts = window.DayliHQParts || {};
  window.DayliHQParts.calendar = function (S) {
    var $ = S.$;
    var $$ = S.$$;
    var calHref = S.calHref;
    var esc = S.esc;
    var friendly = S.friendly;
    var hhmm = S.hhmm;
    var hq = S.hq;
    S.watchHq(function (v) {
      hq = v;
    });
    var load = S.load;
    var loading = S.loading;
    var notice = S.notice;
    var onDay = S.onDay;
    var render = S.render;
    var rpc = S.rpc;
    var runs = S.runs;
    var ymd = S.ymd;

    var CAL_KINDS = {
      game: { label: 'Social game', colour: '#3a61c9', filter: 'games' },
      match: { label: 'Match', colour: '#2f6b4f', filter: 'teams' },
      training: { label: 'Training', colour: '#6e56cf', filter: 'teams' },
      event: { label: 'Event', colour: '#d9741c', filter: 'events' },
    };

    var calFilter = 'all';

    function calKind(it) {
      return CAL_KINDS[it.kind] || { label: 'Team', colour: '#6e56cf', filter: 'teams' };
    }

    function calColour(it) {
      return it.kind === 'match' && it.color ? it.color : calKind(it).colour;
    }

    function calTitle(it) {
      if (it.kind === 'match' && it.opponent) return (it.home ? 'v ' : '@ ') + it.opponent;
      return it.title || calKind(it).label;
    }

    function calSub(it) {
      var bits = [];
      if (it.team) bits.push(it.team);
      bits.push(calKind(it).label);
      if (it.kind === 'game' && it.places) bits.push(it.taken + ' of ' + it.places + ' playing');
      if (it.kind === 'event' && it.status && it.status !== 'published') bits.push(it.status === 'cancelled' ? 'Cancelled' : 'Draft');
      if (it.location) bits.push(it.location);
      return bits.join(' · ');
    }

    function screenCalendar(query) {
      query = query || {};
      var today = new Date();
      var m = /^(\d{4})-(\d{2})$/.exec(query.m || '');
      var first = m ? new Date(Number(m[1]), Number(m[2]) - 1, 1) : new Date(today.getFullYear(), today.getMonth(), 1);
      var picked = /^\d{4}-\d{2}-\d{2}$/.test(query.d || '')
        ? query.d
        : first.getMonth() === today.getMonth() && first.getFullYear() === today.getFullYear()
          ? ymd(today)
          : ymd(first);
      // Six weeks from the Monday on or before the 1st.
      var start = new Date(first);
      start.setDate(1 - ((first.getDay() + 6) % 7));
      var end = new Date(start);
      end.setDate(start.getDate() + 42);
      loading();
      Promise.all([load(), rpc('hq_calendar', { p_from: start.toISOString(), p_to: end.toISOString() })]).then(
        function (r) {
          drawCalendar(first, start, picked, r[1] || []);
        },
        function (err) {
          render(notice('error', esc(friendly(err))));
        },
      );
    }

    function drawCalendar(first, start, picked, items) {
      var kinds = [['all', 'Everything']];
      if (runs('games')) kinds.push(['games', 'Games']);
      if (runs('teams')) kinds.push(['teams', 'Teams']);
      if (runs('events')) kinds.push(['events', 'Events']);
      if (kinds.length === 2) kinds = [];
      var shown = items.filter(function (it) {
        return calFilter === 'all' || calKind(it).filter === calFilter;
      });
      var byDay = {};
      shown.forEach(function (it) {
        var k = ymd(new Date(it.starts_at));
        (byDay[k] = byDay[k] || []).push(it);
      });
      var monthKey = first.getFullYear() + '-' + String(first.getMonth() + 1).padStart(2, '0');
      var prev = new Date(first.getFullYear(), first.getMonth() - 1, 1);
      var next = new Date(first.getFullYear(), first.getMonth() + 1, 1);
      var mk = function (d) {
        return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
      };
      var todayKey = ymd(new Date());
      var cells = '';
      for (var i = 0; i < 42; i++) {
        var d = new Date(start);
        d.setDate(start.getDate() + i);
        var k = ymd(d);
        var list = byDay[k] || [];
        cells +=
          '<a class="hc-day' +
          (d.getMonth() !== first.getMonth() ? ' out' : '') +
          (k === todayKey ? ' today' : '') +
          (k === picked ? ' on' : '') +
          '" href="#/calendar?m=' +
          monthKey +
          '&d=' +
          k +
          '"><span class="hc-n">' +
          d.getDate() +
          '</span>' +
          list
            .slice(0, 3)
            .map(function (it) {
              return (
                '<span class="hc-pill" style="--c:' +
                esc(calColour(it)) +
                '"><b>' +
                hhmm(it.starts_at) +
                '</b> ' +
                esc(calTitle(it)) +
                '</span>'
              );
            })
            .join('') +
          (list.length > 3 ? '<span class="hc-more">+' + (list.length - 3) + ' more</span>' : '') +
          '<span class="hc-dots">' +
          list
            .slice(0, 4)
            .map(function (it) {
              return '<i style="background:' + esc(calColour(it)) + '"></i>';
            })
            .join('') +
          '</span></a>';
      }
      function side(day) {
        var dayItems = byDay[day] || [];
        var pd = new Date(day + 'T12:00:00');
        return (
          '<h3>' +
          esc(pd.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })) +
          '</h3>' +
          (dayItems.length
            ? dayItems
                .map(function (it) {
                  return (
                    '<a class="hc-item" href="' +
                    esc(calHref(it)) +
                    '" style="--c:' +
                    esc(calColour(it)) +
                    '"><span class="hc-time">' +
                    hhmm(it.starts_at) +
                    (it.ends_at ? '<small>' + hhmm(it.ends_at) + '</small>' : '') +
                    '</span><span class="grow"><b>' +
                    esc(calTitle(it)) +
                    '</b><small>' +
                    esc(calSub(it)) +
                    '</small></span><i>›</i></a>'
                  );
                })
                .join('')
            : '<p class="muted">Nothing on this day.</p>')
        );
      }
      var adds = [];
      if (runs('games')) adds.push(['#/games/new', 'New social game']);
      if (runs('teams'))
        hq.teams.forEach(function (t) {
          adds.push(['#/teams/' + t.calendar_id + '/new', 'Fixture for ' + t.name]);
        });
      if (runs('events')) adds.push(['#/events/new', 'New event']);
      render(
        '<div class="hc">' +
          '<div class="page-head"><div><h1>Calendar</h1><p class="muted">Everything you run, by date.</p></div>' +
          (adds.length
            ? '<div class="hc-add"><button class="btn primary" id="hc-add">+ Add</button><div class="hc-add-menu" id="hc-add-menu" hidden>' +
              adds
                .map(function (a) {
                  return '<a data-base="' + esc(a[0]) + '" href="' + esc(onDay(a[0], picked)) + '">' + esc(a[1]) + '</a>';
                })
                .join('') +
              '</div></div>'
            : '') +
          '</div>' +
          '<div class="hc-bar"><div class="hc-nav"><a class="hc-arrow" href="#/calendar?m=' +
          mk(prev) +
          '" aria-label="Previous month">‹</a><h2>' +
          first.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }) +
          '</h2><a class="hc-arrow" href="#/calendar?m=' +
          mk(next) +
          '" aria-label="Next month">›</a><a class="btn hc-today" href="#/calendar">Today</a></div>' +
          (kinds.length
            ? '<div class="hc-filters">' +
              kinds
                .map(function (f) {
                  return '<button type="button" class="' + (calFilter === f[0] ? 'on' : '') + '" data-f="' + f[0] + '">' + esc(f[1]) + '</button>';
                })
                .join('') +
              '</div>'
            : '') +
          '</div>' +
          '<div class="hc-body"><div class="hc-grid"><div class="hc-wd">' +
          ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
            .map(function (w) {
              return '<span>' + w + '</span>';
            })
            .join('') +
          '</div><div class="hc-days">' +
          cells +
          '</div></div>' +
          '<div class="hc-side" id="hc-side">' +
          side(picked) +
          '</div></div></div>',
      );
      $$('[data-f]').forEach(function (b) {
        b.onclick = function () {
          calFilter = b.dataset.f;
          drawCalendar(first, start, picked, items);
        };
      });
      // A day in this month: show its list where it is (no reload, no jump to
      // the top); on phones, scroll down to the list under the grid.
      $$('.hc-day').forEach(function (a) {
        a.onclick = function (e) {
          if (a.classList.contains('out')) return; // another month: load it
          e.preventDefault();
          var day = (a.getAttribute('href').match(/d=(\d{4}-\d{2}-\d{2})/) || [])[1];
          if (!day) return;
          picked = day;
          $$('.hc-day.on').forEach(function (x) {
            x.classList.remove('on');
          });
          a.classList.add('on');
          var box = $('#hc-side');
          box.innerHTML = side(day);
          // + Add now makes things on this day.
          $$('#hc-add-menu a[data-base]').forEach(function (l) {
            l.setAttribute('href', onDay(l.dataset.base, day));
          });
          try {
            history.replaceState(null, '', a.getAttribute('href'));
          } catch (ex) {
            /* the address just doesn't update */
          }
          if (window.matchMedia && window.matchMedia('(max-width: 1100px)').matches) {
            box.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
        };
      });
      var add = $('#hc-add');
      if (add)
        add.onclick = function (e) {
          e.stopPropagation();
          var menu = $('#hc-add-menu');
          menu.hidden = !menu.hidden;
          document.addEventListener(
            'click',
            function () {
              menu.hidden = true;
            },
            { once: true },
          );
        };
    }

    return {
      screenCalendar: screenCalendar,
    };
  };
})();
