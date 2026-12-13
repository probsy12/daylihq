/* Dayli HQ: a team's player statistics.
 * Part of hq.js, moved here word for word to make that file smaller. hq.js
 * hands over the helpers this needs (S) the first time one of these screens
 * opens, and calls the screens through DayliHQParts.stats. Loaded before
 * hq.js by index.html. */
(function () {
  'use strict';

  window.DayliHQParts = window.DayliHQParts || {};
  window.DayliHQParts.stats = function (S) {
    var $ = S.$;
    var $$ = S.$$;
    var esc = S.esc;
    var friendly = S.friendly;
    var go = S.go;
    var load = S.load;
    var loading = S.loading;
    var notice = S.notice;
    var render = S.render;
    var rpc = S.rpc;
    var setBusy = S.setBusy;
    var teamById = S.teamById;
    var toast = S.toast;

    // #/teams/<cal>/stats: player statistics. The leaderboard (matches played,
    // starts, and each stat's total) and, for managers, a match's numbers to
    // fill in.
    var STATS_MATCH = null;

    function screenStats(cal, query) {
      loading();
      Promise.all([
        load(),
        rpc('team_stats_summary', { p_calendar: cal }),
        rpc('team_lists', { p_calendar: cal }).catch(function () {
          return null;
        }),
        rpc('team_results', { p_calendar: cal, p_limit: 50 }).catch(function () {
          return [];
        }),
      ]).then(
        function (r) {
          var t = teamById(cal) || { name: 'Team', sport: 'football', calendar_id: cal };
          var summary = r[1] || { matches: 0, players: [] };
          var lists = r[2] || { positions: [], stat_names: [] };
          var matches = (r[3] || []).filter(function (f) {
            return (f.kind || 'match') === 'match';
          });
          var found = [];
          summary.players.forEach(function (p) {
            Object.keys(p.stats || {}).forEach(function (k) {
              found.push(k);
            });
          });
          var statNames = window.DayliSportLists.merge(
            window.DayliSportLists.merge(window.DayliSportLists.stats[t.sport] || [], lists.stat_names || []),
            found,
          );
          var view = query && query.view === 'enter' ? 'enter' : 'board';
          if (view === 'enter') return drawEnter(t, summary, statNames, matches, query);
          drawBoard(t, summary, statNames, query);
        },
        function (err) {
          render(notice('error', esc(friendly(err))));
        },
      );
    }

    function statsHead(t, view) {
      var base = '#/teams/' + t.calendar_id + '/stats';
      return (
        '<div class="page-head"><div><h1>Stats</h1><p class="muted">' +
        esc(t.name) +
        ': who’s played and what they’ve done.</p></div></div>' +
        '<div class="hc-filters st-tabs"><a class="' +
        (view === 'board' ? 'on' : '') +
        '" href="' +
        base +
        '">Leaderboard</a><a class="' +
        (view === 'enter' ? 'on' : '') +
        '" href="' +
        base +
        '?view=enter">Add match stats</a></div>'
      );
    }

    function drawBoard(t, summary, statNames, query) {
      var sortBy = (query && query.sort) || 'apps';
      var players = summary.players.slice().sort(function (a, b) {
        var va = sortBy === 'apps' ? a.apps : sortBy === 'starts' ? a.starts : (a.stats || {})[sortBy] || 0;
        var vb = sortBy === 'apps' ? b.apps : sortBy === 'starts' ? b.starts : (b.stats || {})[sortBy] || 0;
        return vb - va || String(a.name).localeCompare(b.name);
      });
      var used = statNames.filter(function (s) {
        return summary.players.some(function (p) {
          return (p.stats || {})[s];
        });
      });
      var cols = statNames;
      var leaders = used.slice(0, 3).map(function (s) {
        var best = summary.players.slice().sort(function (a, b) {
          return ((b.stats || {})[s] || 0) - ((a.stats || {})[s] || 0);
        })[0];
        return { stat: s, p: best, n: (best.stats || {})[s] || 0 };
      });
      var mostApps = summary.players.slice().sort(function (a, b) {
        return b.apps - a.apps;
      })[0];
      var base = '#/teams/' + t.calendar_id + '/stats?sort=';
      var th = function (key, label) {
        return '<th class="' + (sortBy === key ? 'on' : '') + '"><a href="' + base + encodeURIComponent(key) + '">' + esc(label) + '</a></th>';
      };
      render(
        statsHead(t, 'board') +
          '<div class="st-tiles">' +
          '<div class="card st-tile"><span class="label">Matches played</span><b>' +
          summary.matches +
          '</b></div>' +
          (mostApps && mostApps.apps
            ? '<div class="card st-tile"><span class="label">Most appearances</span><b>' +
              mostApps.apps +
              '</b><small>' +
              esc(mostApps.name) +
              '</small></div>'
            : '') +
          leaders
            .map(function (l) {
              return '<div class="card st-tile"><span class="label">Most ' + esc(l.stat.toLowerCase()) + '</span><b>' + l.n + '</b><small>' + esc(l.p.name) + '</small></div>';
            })
            .join('') +
          '</div>' +
          (summary.players.length
            ? '<div class="card st-table-card"><div class="scroll-x"><table class="st-table"><tr><th>Player</th>' +
              th('apps', 'Played') +
              th('starts', 'Started') +
              cols
                .map(function (s) {
                  return th(s, s);
                })
                .join('') +
              '</tr>' +
              players
                .map(function (p) {
                  return (
                    '<tr><td><b>' +
                    esc(p.name) +
                    '</b>' +
                    (p.position ? '<small>' + esc(p.position) + '</small>' : '') +
                    '</td><td>' +
                    p.apps +
                    '</td><td>' +
                    p.starts +
                    '</td>' +
                    cols
                      .map(function (s) {
                        var v = (p.stats || {})[s];
                        return '<td' + (v ? '' : ' class="zero"') + '>' + (v || '–') + '</td>';
                      })
                      .join('') +
                    '</tr>'
                  );
                })
                .join('') +
              '</table></div><p class="muted small">Played and Started count matches you picked the team for. Tap a heading to sort.</p></div>'
            : notice('info', 'No players yet. Add them on the Squad page or send the join link.')),
      );
    }

    function drawEnter(t, summary, statNames, matches, query) {
      var cal = t.calendar_id;
      if (!matches.length) {
        render(statsHead(t, 'enter') + notice('info', 'Once a match has been played, its stats go here.'));
        return;
      }
      var ev =
        (query && query.m) ||
        (STATS_MATCH &&
          matches.some(function (m) {
            return m.event_id === STATS_MATCH;
          }) &&
          STATS_MATCH) ||
        matches[0].event_id;
      STATS_MATCH = ev;
      var match = matches.filter(function (m) {
        return m.event_id === ev;
      })[0] || matches[0];
      loading();
      rpc('team_stats_event', { p_event: match.event_id }).then(
        function (rows) {
          var have = {};
          (rows || []).forEach(function (x) {
            have[x.player_id + '|' + x.stat] = x.value;
          });
          var label = function (m) {
            return (
              new Date(m.starts_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) +
              ' · ' +
              (m.opponent ? (m.home ? 'v ' : '@ ') + m.opponent : m.title || 'Match') +
              (m.score_us != null && m.score_them != null ? ' · ' + m.score_us + '–' + m.score_them : '')
            );
          };
          render(
            statsHead(t, 'enter') +
              '<div class="card st-enter"><div class="st-enter-top"><label class="field"><span>Match</span><select id="st-match">' +
              matches
                .map(function (m) {
                  return '<option value="' + esc(m.event_id) + '"' + (m.event_id === match.event_id ? ' selected' : '') + '>' + esc(label(m)) + '</option>';
                })
                .join('') +
              '</select></label><div class="st-newstat"><input type="text" id="st-new" maxlength="30" placeholder="Add a stat, like Tackles" /><button class="btn" id="st-new-add">Add stat</button></div></div>' +
              '<div class="scroll-x"><table class="st-table st-grid"><tr><th>Player</th>' +
              statNames
                .map(function (s) {
                  return '<th>' + esc(s) + '</th>';
                })
                .join('') +
              '</tr>' +
              summary.players
                .map(function (p) {
                  return (
                    '<tr><td><b>' +
                    esc(p.name) +
                    '</b></td>' +
                    statNames
                      .map(function (s) {
                        var v = have[p.player_id + '|' + s] || '';
                        return (
                          '<td><input type="number" min="0" max="999" inputmode="numeric" class="st-in" data-p="' +
                          esc(p.player_id) +
                          '" data-s="' +
                          esc(s) +
                          '" data-was="' +
                          v +
                          '" value="' +
                          v +
                          '" aria-label="' +
                          esc(p.name + ' ' + s) +
                          '" /></td>'
                        );
                      })
                      .join('') +
                    '</tr>'
                  );
                })
                .join('') +
              '</table></div><div class="row" style="margin-top:14px"><button class="btn primary" id="st-save">Save stats</button><span class="muted small">Leave a box empty for none.</span></div></div>',
          );
          $('#st-match').onchange = function () {
            STATS_MATCH = this.value;
            go('#/teams/' + cal + '/stats?view=enter&m=' + this.value);
          };
          $('#st-new-add').onclick = function () {
            var name = $('#st-new').value.trim();
            if (!name) return toast('Type the stat’s name');
            rpc('team_add_stat_name', { p_calendar: cal, p_name: name }).then(
              function () {
                toast(name + ' added');
                screenStats(cal, { view: 'enter', m: match.event_id });
              },
              function (err) {
                toast(friendly(err));
              },
            );
          };
          $('#st-save').onclick = function () {
            var changed = $$('.st-in').filter(function (i) {
              return String(i.value) !== String(i.dataset.was);
            });
            if (!changed.length) return toast('Nothing has changed');
            var bad = changed.some(function (i) {
              var n = Number(i.value || 0);
              return !(n >= 0 && n <= 999 && Math.floor(n) === n);
            });
            if (bad) return toast('Use whole numbers from 0 to 999');
            var button = this;
            setBusy(button, true);
            changed
              .reduce(function (p, i) {
                return p.then(function () {
                  return rpc('team_stats_set', {
                    p_event: match.event_id,
                    p_player: i.dataset.p,
                    p_stat: i.dataset.s,
                    p_value: Number(i.value || 0),
                  }).then(function () {
                    i.dataset.was = i.value;
                  });
                });
              }, Promise.resolve())
              .then(
                function () {
                  setBusy(button, false);
                  toast('Stats saved');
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

    return {
      screenStats: screenStats,
    };
  };
})();
