/* Dayli HQ: the More menu on a phone, and an area's settings.
 * Part of hq.js, moved here word for word to make that file smaller. hq.js
 * hands over the helpers this needs (S) the first time one of these screens
 * opens, and calls the screens through DayliHQParts.more. Loaded before
 * hq.js by index.html. */
(function () {
  'use strict';

  window.DayliHQParts = window.DayliHQParts || {};
  window.DayliHQParts.more = function (S) {
    var $ = S.$;
    var ICON = S.ICON;
    var SITE = S.SITE;
    var context = S.context;
    var crest = S.crest;
    var ctx = S.ctx;
    var esc = S.esc;
    var hq = S.hq;
    S.watchHq(function (v) {
      hq = v;
    });
    var load = S.load;
    var loading = S.loading;
    var notice = S.notice;
    var render = S.render;
    var runs = S.runs;
    var spaceDef = S.spaceDef;
    var spaceOf = S.spaceOf;
    var sportName = S.sportName;
    var state = S.state;
    var switcherItems = S.switcherItems;

    // More (phones): switch to another thing you run, then your account.
    function screenMore() {
      if (!hq) return;
      var c = context();
      var tiles = [];
      var here = spaceOf(c);
      var hereDef = spaceDef(here);
      if (here === 'teams')
        hq.teams.forEach(function (t) {
          tiles.push({
            href: '#/teams/' + t.calendar_id,
            key: 'team:' + t.calendar_id,
            name: t.name,
            colour: t.color,
            sub: sportName(t.sport) + ' · ' + t.players + ' in the squad',
          });
        });
      var adds = [];
      if (here === 'teams') adds.push(['#/new-team', '+ Add a team']);
      if (here === 'social') adds.push(['#/games/new', '+ New social game']);
      if (here === 'events') adds.push(['#/events/new', '+ New event']);
      var row = function (href, icon, title, sub, extra) {
        return (
          '<a class="hq-mo-row" href="' +
          href +
          '"' +
          (extra || '') +
          '><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
          ICON[icon] +
          '</svg><span class="grow">' +
          esc(title) +
          (sub ? '<small>' + esc(sub) + '</small>' : '') +
          '</span><i>›</i></a>'
        );
      };
      var mail = ctx.email ? ctx.email() : '';
      render(
        '<div class="hq-more"><h1 class="hq-mo-h">More</h1>' +
          '<div class="hq-mo-lb">SWITCH TO</div><div class="hq-mo-spaces">' +
          switcherItems(c).split('<div class="hq-dd-foot">')[0] +
          '</div>' +
          (tiles.length > 1
            ? '<div class="hq-mo-lb">YOUR TEAMS</div><div class="hq-mo-tiles">' +
              tiles
                .map(function (t) {
                  var on = t.key === c;
                  return (
                    '<a class="hq-mo-tile' +
                    (on ? ' on' : '') +
                    '" href="' +
                    esc(t.href) +
                    '">' +
                    crest(t.name, t.colour, 44) +
                    (on ? '<span class="hq-mo-here">YOU’RE HERE</span>' : '') +
                    '<b>' +
                    esc(t.name) +
                    '</b><small>' +
                    esc(t.sub) +
                    '</small></a>'
                  );
                })
                .join('') +
              '</div>'
            : '') +
          (adds.length
            ? '<div class="hq-mo-adds">' +
              adds
                .map(function (a) {
                  return '<a href="' + a[0] + '">' + esc(a[1]) + '</a>';
                })
                .join('') +
              '</div>'
            : '') +
          '<div class="hq-mo-lb">' +
          esc(hereDef ? 'DAYLI ' + hereDef.name.toUpperCase() : 'HQ') +
          '</div><div class="hq-mo-list hq-mo-cal">' +
          (here === 'events'
            ? row('#/promote', 'megaphone', 'Promote', 'Spotlight your ticketed events') +
              row('#/page', 'globe', 'Your page', 'Photos, about and where to find you') +
              row('#/assistant', 'spark', 'Dayli assistant', 'Chat about your events, checks and stats') +
              row('#/scan', 'scan', 'Scan tickets', 'Check people in at the door')
            : '') +
          row('#/calendar', 'calendar', 'Calendar', 'Everything you run, by date') +
          (hq.paymentsOn ? row('#/payments', 'money', 'Card payments', 'Set up Stripe once, for everything') : '') +
          (c && c.indexOf('team:') === 0
            ? row('#/teams/' + c.slice(5) + '/stats', 'chart', 'Stats', 'Appearances, goals and more') +
              row('#/teams/' + c.slice(5) + '/page', 'globe', 'Public page', 'Cover, badge, about and photos')
            : '') +
          (hereDef ? row('#/settings/' + hereDef.key, 'gear', hereDef.name + ' settings', '') : '') +
          '</div>' +
          '<div class="hq-mo-lb">ACCOUNT</div><div class="hq-mo-list">' +
          row('#/settings', 'person', 'Account settings', mail || '') +
          (state.admin ? row('#/admin', 'shield', 'Admin', '') : '') +
          row(SITE + '/app/', 'phone', 'Open the Dayli app', 'Your own calendar', ' target="_blank" rel="noopener"') +
          row('mailto:admin@daylihq.co.uk', 'help', 'Help', 'admin@daylihq.co.uk') +
          '<button type="button" class="hq-mo-row out" id="hq-mo-out"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
          ICON.out +
          '</svg><span class="grow">Sign out</span></button></div></div>',
      );
      $('#hq-mo-out').onclick = ctx.signOut;
    }

    // A space's settings: what's set up for it, each a step away.
    function screenSpaceSettings(which) {
      var sp = spaceDef(which);
      loading();
      load(true).then(function () {
        if (!runs(sp.run)) {
          return render(
            '<div class="page-head"><div><h1>' +
              esc(sp.name) +
              ' settings</h1></div></div>' +
              notice('info', 'Dayli ' + esc(sp.name) + ' is off for your account. <a href="#/settings">Turn it on</a>'),
          );
        }
        var row = function (href, title, sub, extra) {
          return (
            '<a class="hq-st-row" href="' +
            href +
            '">' +
            (extra || '') +
            '<span class="grow"><b>' +
            esc(title) +
            '</b>' +
            (sub ? '<small>' + esc(sub) + '</small>' : '') +
            '</span><i>›</i></a>'
          );
        };
        var pay = hq.paymentsOn ? row('#/payments', 'Card payments', 'Stripe, set up once for teams, games and events') : '';
        var body = '';
        if (which === 'teams') {
          body =
            '<div class="card hq-st"><h3>Your teams</h3>' +
            (hq.teams.length
              ? hq.teams
                  .map(function (t) {
                    return row('#/teams/' + t.calendar_id, t.name, sportName(t.sport) + ' · ' + t.players + ' in the squad', crest(t.name, t.color, 34));
                  })
                  .join('')
              : '<p class="muted">No teams yet.</p>') +
            '<a class="btn" href="#/new-team" style="margin-top:8px">+ Add a team</a></div>' +
            '<div class="card hq-st"><h3>For each team</h3>' +
            hq.teams
              .map(function (t) {
                return (
                  row('#/teams/' + t.calendar_id + '/page', t.name + ': public page', 'Cover, badge, about and photos') +
                  row('#/teams/' + t.calendar_id + '/payments', t.name + ': payments and reminders', 'Subs, match fees, nudging who owes')
                );
              })
              .join('') +
            '</div>' +
            (pay ? '<div class="card hq-st"><h3>Money</h3>' + pay + '</div>' : '');
        } else if (which === 'social') {
          body =
            '<div class="card hq-st"><h3>Your games</h3>' +
            row('#/games', 'Social games', 'One-off and weekly games, places and waiting lists') +
            row('#/games/owed', 'Owed to you', 'Who still owes for a game') +
            '<a class="btn" href="#/games/new" style="margin-top:8px">+ New game</a></div>' +
            (pay ? '<div class="card hq-st"><h3>Money</h3>' + pay + '</div>' : '');
        } else {
          body =
            '<div class="card hq-st"><h3>You as an organiser</h3>' +
            row('#/profile', 'Organiser profile', state.organiser ? state.organiser.name : 'Your name, logo and about, shown on your events') +
            row('#/payouts', 'Tickets and payouts', 'Selling tickets and where the money goes') +
            row('#/analytics', 'Analytics', 'Who’s looking and where they come from') +
            '</div>';
        }
        render(
          '<div class="page-head"><div><h1>' +
            esc(sp.name) +
            ' settings</h1><p class="muted">Settings for Dayli ' +
            esc(sp.name) +
            '. Your name, email and sign out are in <a href="#/settings">Account settings</a>.</p></div></div>' +
            body,
        );
      });
    }

    return {
      screenMore: screenMore,
      screenSpaceSettings: screenSpaceSettings,
    };
  };
})();
