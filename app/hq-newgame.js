/* Dayli HQ: starting a social game.
 * Part of hq.js, moved here word for word to make that file smaller. hq.js
 * hands over the helpers this needs (S) the first time one of these screens
 * opens, and calls the screens through DayliHQParts.newgame. Loaded before
 * hq.js by index.html. */
(function () {
  'use strict';

  window.DayliHQParts = window.DayliHQParts || {};
  window.DayliHQParts.newgame = function (S) {
    var $ = S.$;
    var $$ = S.$$;
    var GAME_SPORTS = S.GAME_SPORTS;
    var ctx = S.ctx;
    var esc = S.esc;
    var friendly = S.friendly;
    var gameFormat = S.gameFormat;
    var gameSport = S.gameSport;
    var go = S.go;
    var hq = S.hq;
    S.watchHq(function (v) {
      hq = v;
    });
    var invoke = S.invoke;
    var loading = S.loading;
    var nextLike = S.nextLike;
    var render = S.render;
    var rpc = S.rpc;
    var setBusy = S.setBusy;
    var sgPounds = S.sgPounds;
    var state = S.state;
    var toast = S.toast;
    var ymdLocal = S.ymdLocal;

    // "5 v 5", "5 v 6", "2 v 2" for games with sides; otherwise "6 players".
    function sidesLabel(sportKey, places) {
      var s = gameSport(sportKey);
      if (!s.f) return places + ' players';
      var a = Math.floor(places / 2);
      return a + ' v ' + (places - a);
    }

    function chips(name, items, on) {
      return (
        '<div class="ng-chips" data-chips="' +
        name +
        '">' +
        items
          .map(function (x) {
            return '<button type="button" class="ng-chip' + (x[0] === on ? ' on' : '') + '" data-v="' + esc(x[0]) + '">' + esc(x[1]) + '</button>';
          })
          .join('') +
        '</div>'
      );
    }

    var SPORT_ICON = {
      football: '<circle cx="12" cy="12" r="9"/><path d="M12 7l4 3-1.5 4.5h-5L8 10z"/>',
      basketball: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3v18M5.6 5.6c3 3 3 9.8 0 12.8M18.4 5.6c-3 3-3 9.8 0 12.8"/>',
      netball: '<circle cx="12" cy="12" r="9"/><path d="M4 9c5 2 11 2 16 0M4 15c5-2 11-2 16 0M12 3c-3 5-3 13 0 18"/>',
      hockey: '<path d="M14 3l-6 15a3 3 0 01-3 2H3"/><circle cx="18" cy="18" r="2.5"/>',
      padel: '<rect x="6" y="2.5" width="11" height="12" rx="5.5"/><path d="M11.5 14.5V21M9 6h5M9 9h5M9 12h5"/>',
      tennis: '<circle cx="12" cy="12" r="9"/><path d="M5 5.5c3.5 3.5 3.5 9.5 0 13M19 5.5c-3.5 3.5-3.5 9.5 0 13"/>',
      badminton: '<path d="M12 21l-2-8h4z"/><path d="M10 13L6 4M14 13l4-9M12 13V3"/>',
      volleyball: '<circle cx="12" cy="12" r="9"/><path d="M12 3c0 5 3 8 8 9M12 12c-4 3-8 3-9 2M12 12c1-4 4-7 6-7"/>',
      board_games:
        '<rect x="4" y="4" width="16" height="16" rx="3"/><circle cx="9" cy="9" r="1.2"/><circle cx="15" cy="15" r="1.2"/><circle cx="15" cy="9" r="1.2"/><circle cx="9" cy="15" r="1.2"/>',
      other: '<circle cx="12" cy="12" r="9"/><path d="M8 12h8M12 8v8"/>',
    };

    function sportIcon(k, size) {
      return (
        '<svg width="' +
        (size || 28) +
        '" height="' +
        (size || 28) +
        '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
        (SPORT_ICON[k] || SPORT_ICON.other) +
        '</svg>'
      );
    }

    // Start a game: your recent games at the top (again, like last time: one
    // tap fills everything in for next week), or start fresh with a sport
    // tile, its format, and the details as rows you open to change.
    function screenNewGame(query) {
      var onDate = query && /^\d{4}-\d{2}-\d{2}$/.test(query.d || '') && query.d >= ymdLocal(new Date()) ? query.d : null;
      loading();
      var me = state.session && state.session.user ? state.session.user.id : null;
      Promise.all([
        ctx.sb.from('calendars').select('id, name, owner_id'),
        rpc('game_templates').catch(function () {
          return [];
        }),
      ]).then(function (res) {
        var teamIds = {};
        (hq.teams || []).forEach(function (t) {
          teamIds[t.calendar_id] = true;
        });
        var cals = (Array.isArray(res[0].data) ? res[0].data : [])
          .filter(function (c) {
            return (c.owner_id === me && !teamIds[c.id]) || teamIds[c.id];
          })
          .sort(function (a, b) {
            return (teamIds[a.id] ? 1 : 0) - (teamIds[b.id] ? 1 : 0);
          });
        var tomorrow = new Date(Date.now() + 86400000);
        var g = {
          sport: 'football',
          format: '5',
          places: 10,
          day: onDate || ymdLocal(tomorrow),
          time: '19:00',
          place: '',
          weekly: false,
          mins: 60,
          cost: '',
          split: false,
          pitch: '',
          title: '',
          titleTouched: false,
          cal: cals[0] ? cals[0].id : null,
          from: null,
        };
        drawNewGame(g, cals, teamIds, res[1] || [], null);
      });
    }

    function drawNewGame(g, cals, teamIds, templates, open) {
      var keepY = window.scrollY;
      var s = gameSport(g.sport);
      var fmt = gameFormat(s, g.format);
      var whatName = s.f ? (fmt || [null, s.n])[1] : s.n;
      if (!g.titleTouched) {
        g.title =
          g.sport === 'football'
            ? whatName
            : g.sport === 'board_games'
              ? 'Board games night'
              : g.sport === 'other'
                ? 'Game'
                : s.f && s.f.length > 1
                  ? s.n + ' · ' + whatName
                  : s.n;
      }
      var when = new Date(g.day + 'T' + g.time);
      var whenText = isNaN(when.getTime())
        ? 'Pick a day'
        : when.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) + ' · ' + g.time;
      var minsText = { 60: '1 hour', 90: '1½ hours', 120: '2 hours', 180: '3 hours' }[g.mins] || g.mins + ' minutes';

      // A price each, or the pitch fee shared by everyone playing.
      function pitchPence() {
        var v = parseFloat(String(g.pitch || '').replace(/[£,\s]/g, ''));
        return v >= 1 && v <= 1000 ? Math.round(v * 100) : null;
      }
      function sharePence(n) {
        var p = pitchPence();
        return p ? Math.ceil(p / Math.max(1, n) / 10) * 10 : null;
      }
      // Card payments: whether the cost they type will take cards straight away.
      function cardNote() {
        if (!hq.paymentsOn) return 'People pay you in cash, or by bank transfer.';
        if (hq.cardReady) return 'Players can pay this by card in Dayli, straight to your bank.';
        return 'Want players to pay by card in Dayli? You’ll set up Stripe once, right after making the game.';
      }
      function costText() {
        if (g.split) return pitchPence() ? sgPounds(pitchPence()) + ' pitch, split' : 'Split the pitch fee';
        return g.cost ? g.cost + ' each' : 'Free, or say later';
      }
      function splitNote() {
        return pitchPence()
          ? 'If all ' +
              g.places +
              ' play, that’s ' +
              sgPounds(sharePence(g.places)) +
              ' each. Fewer players, a bigger share: it changes as people say yes.'
          : 'Type what the pitch costs. Everyone playing pays an equal share, and it goes down as more say yes.';
      }
      function row(key, label, value, editor) {
        return (
          '<div class="ng-row' +
          (open === key ? ' open' : '') +
          '"><button type="button" class="ng-row-h" data-row="' +
          key +
          '"><span class="muted">' +
          label +
          '</span><b id="ng-v-' +
          key +
          '">' +
          esc(value) +
          '</b><i>' +
          (open === key ? '⌃' : '›') +
          '</i></button>' +
          (open === key ? '<div class="ng-row-e">' + editor + '</div>' : '') +
          '</div>'
        );
      }

      var today = new Date();
      var days = [['today', 'Tonight']];
      for (var i = 1; i <= 6; i++) {
        var d = new Date(today.getTime() + i * 86400000);
        days.push([ymdLocal(d), i === 1 ? 'Tomorrow' : d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric' })]);
      }
      var dayOn = g.day === ymdLocal(today) ? 'today' : g.day;
      var dayKnown = days.some(function (x) {
        return x[0] === dayOn;
      });
      days.push(['pick', 'Another day…']);

      var tpls = (templates || [])
        .map(function (t, i) {
          var nx = nextLike(t.starts_at, t.timezone);
          var nd = new Date(nx.day + 'T' + nx.time);
          var on = g.from === i;
          return (
            '<button type="button" class="ng-tpl' +
            (on ? ' on' : '') +
            '" data-tpl="' +
            i +
            '"><span class="ng-tpl-ic">' +
            sportIcon(t.sport, 26) +
            '</span><span class="grow"><b>' +
            esc(t.title) +
            '</b><small>' +
            esc(
              [
                nd.toLocaleDateString('en-GB', { weekday: 'short' }) + ' ' + nx.time,
                t.location,
                t.places + ' places',
                t.cost,
              ]
                .filter(Boolean)
                .join(' · '),
            ) +
            '</small><em>Next: ' +
            esc(nd.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' })) +
            '</em></span><i>›</i></button>'
          );
        })
        .join('');

      render(
        '<div class="ng ng-start"><div class="ng-top"><a href="#/games" class="ng-link">Cancel</a><b>New game</b><span style="width:48px"></span></div>' +
          '<h1 class="ng-h">Start a game</h1>' +
          (tpls ? '<div class="ng-k">AGAIN, LIKE LAST TIME</div>' + tpls + '<div class="ng-k">OR START FRESH</div>' : '') +
          '<div class="ng-tiles">' +
          GAME_SPORTS.map(function (x) {
            return (
              '<button type="button" class="ng-tile' +
              (x.k === g.sport ? ' on' : '') +
              '" data-sport="' +
              x.k +
              '">' +
              sportIcon(x.k, 28) +
              '<span>' +
              esc(x.n) +
              '</span></button>'
            );
          }).join('') +
          '</div>' +
          (s.f && s.f.length > 1
            ? '<div class="ng-k">' +
              (g.sport === 'football' || g.sport === 'hockey' || g.sport === 'netball' ? 'HOW MANY A SIDE?' : 'WHICH GAME?') +
              '</div><div class="ng-seg">' +
              s.f
                .map(function (f) {
                  return (
                    '<button type="button" class="' +
                    (f[0] === g.format ? 'on' : '') +
                    '" data-format="' +
                    f[0] +
                    '">' +
                    esc(g.sport === 'football' ? f[1].replace('-a-side', '') : f[1]) +
                    '</button>'
                  );
                })
                .join('') +
              '</div>'
            : '') +
          '<div class="ng-rows">' +
          row(
            'when',
            'When',
            whenText,
            chips('day', days, dayKnown ? dayOn : 'pick') +
              '<input type="date" id="ng-date" class="ng-inp" value="' +
              esc(g.day) +
              '"' +
              (dayKnown ? ' hidden' : '') +
              ' />' +
              '<label class="ng-time"><span class="muted">Kick-off</span><input type="time" id="ng-time" step="300" value="' +
              esc(g.time) +
              '" /></label>',
          ) +
          row(
            'where',
            'Where',
            g.place || 'Add a place',
            '<input type="text" id="ng-place" class="ng-inp" maxlength="120" placeholder="Mabley Green, pitch 3" value="' + esc(g.place) + '" />',
          ) +
          row(
            'places',
            'Places',
            g.places + ' · ' + sidesLabel(g.sport, g.places),
            '<div class="ng-step"><button type="button" data-n="-1">−</button><div><b id="ng-n">' +
              g.places +
              '</b><small id="ng-sides">' +
              esc(sidesLabel(g.sport, g.places)) +
              '</small></div><button type="button" data-n="1">+</button></div>',
          ) +
          row(
            'long',
            'How long',
            minsText,
            chips(
              'mins',
              [
                ['60', '1 hour'],
                ['90', '1½ hours'],
                ['120', '2 hours'],
                ['180', '3 hours'],
              ],
              String(g.mins),
            ),
          ) +
          row(
            'cost',
            'Cost',
            costText(),
            '<div class="ng-seg ng-cseg"><button type="button" class="' +
              (g.split ? '' : 'on') +
              '" data-cmode="each">Price each</button><button type="button" class="' +
              (g.split ? 'on' : '') +
              '" data-cmode="split">Split the pitch</button></div>' +
              (g.split
                ? '<label class="ng-money"><span>£</span><input type="text" id="ng-pitch" class="ng-inp" inputmode="decimal" maxlength="7" placeholder="60" value="' +
                  esc(g.pitch) +
                  '" /></label><p class="muted small ng-note" id="ng-split-note">' +
                  esc(splitNote()) +
                  '</p>'
                : '<input type="text" id="ng-cost" class="ng-inp" maxlength="40" placeholder="£5" value="' +
                  esc(g.cost) +
                  '" /><p class="muted small ng-note" id="ng-card-note">' +
                  esc(cardNote()) +
                  '</p>'),
          ) +
          '<label class="ng-row ng-switch-row"><span class="muted">Repeats</span><b>Every week</b><span class="ng-switch"><input type="checkbox" id="ng-weekly"' +
          (g.weekly ? ' checked' : '') +
          ' /><span></span></span></label></div>' +
          '<p class="err" id="ng-err" hidden></p><button class="btn primary ng-go" id="ng-create">Create the game</button></div>',
      );
      window.scrollTo(0, keepY);

      function redraw(nextOpen) {
        drawNewGame(g, cals, teamIds, templates, nextOpen);
      }
      function setText(key, v) {
        var el = document.getElementById('ng-v-' + key);
        if (el) el.textContent = v;
      }
      $$('[data-tpl]').forEach(function (b) {
        b.onclick = function () {
          var t = templates[Number(b.dataset.tpl)];
          var nx = nextLike(t.starts_at, t.timezone);
          g.sport = gameSport(t.sport).k === t.sport ? t.sport : 'other';
          g.format = t.format;
          g.places = t.places;
          g.day = nx.day;
          g.time = nx.time;
          g.place = t.location || '';
          g.weekly = !!t.weekly;
          g.mins = t.minutes || 60;
          g.cost = t.cost || '';
          g.split = !!t.pitch_pence;
          g.pitch = t.pitch_pence ? String(t.pitch_pence / 100) : '';
          g.title = t.title;
          g.titleTouched = true;
          if (t.calendar_id && cals.some(function (c) { return c.id === t.calendar_id; })) g.cal = t.calendar_id;
          g.from = Number(b.dataset.tpl);
          redraw(null);
          toast('Filled in for next ' + new Date(nx.day + 'T' + nx.time).toLocaleDateString('en-GB', { weekday: 'long' }) + '. Check it and create.');
        };
      });
      $$('[data-sport]').forEach(function (b) {
        b.onclick = function () {
          var ns = gameSport(b.dataset.sport);
          g.sport = ns.k;
          g.format = ns.d;
          var f = gameFormat(ns, ns.d);
          g.places = f ? f[2] : ns.places;
          g.mins = ns.mins;
          g.from = null;
          // A past game's name goes with it.
          g.titleTouched = false;
          redraw(open);
        };
      });
      $$('[data-format]').forEach(function (b) {
        b.onclick = function () {
          g.format = b.dataset.format;
          var f = gameFormat(gameSport(g.sport), g.format);
          if (f) g.places = f[2];
          redraw(open);
        };
      });
      $$('[data-row]').forEach(function (b) {
        b.onclick = function () {
          redraw(open === b.dataset.row ? null : b.dataset.row);
        };
      });
      if ($('#ng-place'))
        $('#ng-place').oninput = function () {
          g.place = this.value.trim();
          setText('where', g.place || 'Add a place');
        };
      if ($('#ng-cost'))
        $('#ng-cost').oninput = function () {
          g.cost = this.value.trim();
          setText('cost', costText());
        };
      if ($('#ng-pitch'))
        $('#ng-pitch').oninput = function () {
          g.pitch = this.value.trim();
          setText('cost', costText());
          $('#ng-split-note').textContent = splitNote();
        };
      $$('[data-cmode]').forEach(function (b) {
        b.onclick = function () {
          g.split = b.dataset.cmode === 'split';
          redraw('cost');
        };
      });
      if ($('#ng-date'))
        $('#ng-date').onchange = function () {
          if (this.value) g.day = this.value;
          redraw('when');
        };
      // The phone's own time picker: update the row as it turns, without redrawing (that would close it).
      if ($('#ng-time'))
        $('#ng-time').oninput = $('#ng-time').onchange = function () {
          if (!this.value) return;
          g.time = this.value;
          var w = new Date(g.day + 'T' + g.time);
          if (!isNaN(w.getTime())) setText('when', w.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) + ' · ' + g.time);
        };
      $$('[data-chips]').forEach(function (box) {
        var name = box.dataset.chips;
        $$('.ng-chip', box).forEach(function (b) {
          b.onclick = function () {
            var v = b.dataset.v;
            if (name === 'day') {
              if (v === 'pick') {
                $('#ng-date').hidden = false;
                $('#ng-date').focus();
                return;
              }
              g.day = v === 'today' ? ymdLocal(new Date()) : v;
            }
            if (name === 'mins') g.mins = Number(v);
            redraw(open);
          };
        });
      });
      $$('[data-n]').forEach(function (b) {
        b.onclick = function () {
          var n = g.places + Number(b.dataset.n);
          if (n < 2 || n > 40) return;
          g.places = n;
          $('#ng-n').textContent = n;
          $('#ng-sides').textContent = sidesLabel(g.sport, n);
          setText('places', n + ' · ' + sidesLabel(g.sport, n));
        };
      });
      if (hq.paymentsOn && hq.cardReady === undefined) {
        hq.cardReady = false;
        invoke('payout-setup', { action: 'status' }).then(
          function (st) {
            hq.cardReady = !!(st && st.ready);
            if ($('#ng-card-note')) $('#ng-card-note').textContent = cardNote();
          },
          function () {
            /* leave the note as it is */
          },
        );
      }
      $('#ng-weekly').onchange = function () {
        g.weekly = this.checked;
      };
      $('#ng-create').onclick = function () {
        var button = this;
        var err = $('#ng-err');
        err.hidden = true;
        var start = new Date(g.day + 'T' + g.time);
        var why =
          isNaN(start.getTime()) || start < new Date()
            ? 'Pick a day and time that’s still to come.'
            : g.split && !pitchPence()
              ? 'Type what the pitch costs, like £60 (or choose Price each).'
              : null;
        if (why) {
          err.textContent = why;
          err.hidden = false;
          return;
        }
        setBusy(button, true);
        // No calendar yet (an account made in HQ): games get one of their own.
        (g.cal ? Promise.resolve(g.cal) : rpc('create_calendar', { p_name: 'Games' }))
          .then(function (cal) {
            g.cal = cal;
            return rpc('game_create', {
          p_calendar: g.cal,
          p_title: (g.title || '').trim() || 'Game',
          p_sport: g.sport,
          p_format: g.format,
          p_starts_at: start.toISOString(),
          p_minutes: g.mins,
          p_timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/London',
          p_location: g.place || null,
          p_places: g.places,
          p_cost: g.split ? null : g.cost || null,
          p_weekly: g.weekly,
            });
          })
          .then(function (id) {
            // The pitch fee to split goes on straight after (the game exists by then).
            if (!g.split) return id;
            return rpc('game_set_cost', { p_game: id, p_cost: null, p_pitch_pence: pitchPence() }).then(function () {
              return id;
            });
          })
          .then(
          function (id) {
            go('#/games/' + id + '?made=1');
          },
          function (e) {
            setBusy(button, false);
            err.textContent = friendly(e);
            err.hidden = false;
          },
        );
      };
    }

    return {
      screenNewGame: screenNewGame,
    };
  };
})();
