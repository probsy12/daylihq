/* Dayli HQ: the teams you play for.
 * Part of hq.js, moved here word for word to make that file smaller. hq.js
 * hands over the helpers this needs (S) the first time one of these screens
 * opens, and calls the screens through DayliHQParts.play. Loaded before
 * hq.js by index.html. */
(function () {
  'use strict';

  window.DayliHQParts = window.DayliHQParts || {};
  window.DayliHQParts.play = function (S) {
    var crest = S.crest;
    var esc = S.esc;
    var friendly = S.friendly;
    var hq = S.hq;
    S.watchHq(function (v) {
      hq = v;
    });
    var load = S.load;
    var loading = S.loading;
    var notice = S.notice;
    var playerPage = S.playerPage;
    var playerShell = S.playerShell;
    var pounds = S.pounds;
    var render = S.render;
    var rpc = S.rpc;
    var sportName = S.sportName;
    var stopChat = S.stopChat;
    var timeOf = S.timeOf;

    function dateBlock(iso, tz) {
      var d = new Date(iso);
      var opt = tz ? { timeZone: tz } : {};
      return (
        '<div class="pl-when"><small>' +
        d.toLocaleDateString('en-GB', Object.assign({ weekday: 'short' }, opt)) +
        '</small><b>' +
        d.toLocaleDateString('en-GB', Object.assign({ day: 'numeric' }, opt)) +
        '</b></div>'
      );
    }

    // #/play: a player's home. What they owe, what's coming up (games and team
    // fixtures), their teams.
    function screenPlay(query) {
      stopChat();
      loading();
      Promise.all([load(true), rpc('player_home')]).then(
        function (r) {
          var h = r[1] || { games: [], fixtures: [], teams: [], owed: [] };
          var f = (query && query.f) || '';
          var first = String(h.name || '').trim().split(/\s+/)[0];
          var items = [];
          if (f !== 'teams') {
            (h.games || []).forEach(function (x) {
              items.push({ at: x.starts_at, html: gameRow(x) });
            });
          }
          if (f !== 'games') {
            (h.fixtures || []).forEach(function (x) {
              items.push({ at: x.starts_at, html: fixtureRow(x) });
            });
          }
          items.sort(function (a, b) {
            return a.at < b.at ? -1 : 1;
          });
          var owed = h.owed || [];
          var owedTotal = owed.reduce(function (s, x) {
            return s + (x.amount || 0);
          }, 0);
          var html =
            (f
              ? '<h1 class="pl-h1">' + (f === 'games' ? 'Your games' : 'Your teams') + '</h1>'
              : '<h1 class="pl-h1">' + (first ? 'Hi ' + esc(first) : 'Hi') + '</h1><p class="muted">Your games and teams, in one place.</p>') +
            (!f && owed.length
              ? '<div class="card pl-card pl-owe"><span class="grow"><b>' +
                pounds(owedTotal) +
                ' to pay</b><small>' +
                esc(owed[0].title + ' · ' + owed[0].organiser) +
                (owed.length > 1 ? ' and ' + (owed.length - 1) + ' more' : '') +
                '</small></span><a class="btn primary" href="#/pg/' +
                esc(owed[0].code) +
                '?t=pay">Pay</a></div>'
              : '') +
            (f !== 'teams'
              ? '<div class="pl-sec">Coming up</div>' +
                (items.length
                  ? items
                      .map(function (x) {
                        return x.html;
                      })
                      .join('')
                  : '<div class="card pl-card"><p class="muted" style="margin:0">Nothing coming up. When someone sends you a game or team link, it shows here.</p></div>')
              : '') +
            (f !== 'games'
              ? '<div class="pl-sec">Your teams</div>' +
                ((h.teams || []).length
                  ? h.teams
                      .map(function (t) {
                        return (
                          '<a class="card pl-card pl-item" href="' +
                          (t.manager ? '#/teams/' + esc(t.calendar_id) : playerPage(t.token)) +
                          '">' +
                          crest(t.name, t.color, 44) +
                          '<span class="grow"><b>' +
                          esc(t.name) +
                          '</b><small>' +
                          esc(sportName(t.sport) + ' · ' + t.players + ' in the squad') +
                          '</small></span><i>›</i></a>'
                        );
                      })
                      .join('')
                  : '<div class="card pl-card"><p class="muted" style="margin:0">No teams yet. Your manager’s team link puts you in the squad.</p></div>')
              : '') +
            (hq.onboarded ? '' : '<p class="small pl-setup"><a href="#/welcome">Run a team, games or events yourself? Set up HQ</a></p>');
          playerShell(html, f || 'home');
        },
        function (err) {
          render(notice('error', esc(friendly(err))));
        },
      );
    }

    function gameRow(x) {
      var status =
        x.status === 'in'
          ? 'You’re in' + (x.side ? ' · ' + (x.side === 'bibs' ? 'Bibs' : 'Colours') : '')
          : x.status === 'waiting'
            ? 'Waiting list'
            : 'Invited';
      return (
        '<a class="card pl-card pl-item" href="#/pg/' +
        esc(x.code) +
        '">' +
        dateBlock(x.starts_at, x.timezone) +
        '<span class="grow"><b>' +
        esc(x.title) +
        '</b><small>' +
        esc(timeOf(x.starts_at, x.timezone) + (x.location ? ' · ' + x.location : '') + ' · ' + status) +
        '</small></span>' +
        (x.status === 'invited' ? '<span class="pl-tag warn">Reply</span>' : x.owe ? '<span class="pl-tag warn">' + pounds(x.owe) + '</span>' : '') +
        '</a>'
      );
    }

    function fixtureRow(x) {
      var title =
        x.kind === 'match' && x.opponent ? x.team + (x.home ? ' v ' : ' @ ') + x.opponent : x.title || (x.kind === 'training' ? 'Training' : x.team);
      var said = { available: 'You said yes', maybe: 'You said maybe', cant: 'You can’t make it' }[x.status] || '';
      var slot = x.slot === 'start' ? 'Starting' : x.slot === 'sub' ? 'Sub' : '';
      return (
        '<a class="card pl-card pl-item" href="' +
        (x.token ? playerPage(x.token) : '#/play') +
        '">' +
        dateBlock(x.starts_at, x.timezone) +
        '<span class="grow"><b>' +
        esc(title) +
        '</b><small>' +
        esc([timeOf(x.starts_at, x.timezone), x.location, slot || said].filter(Boolean).join(' · ')) +
        '</small></span>' +
        (x.ask && !x.status ? '<span class="pl-tag warn">Reply</span>' : '') +
        '</a>'
      );
    }

    return {
      screenPlay: screenPlay,
    };
  };
})();
