/* Dayli HQ: the shell around teams, games and events. Asks what someone runs
 * (hq_prefs, supabase/migrations/20261111000400_hq_prefs.sql) and builds the
 * menus, the switcher and the home page from that; Settings changes it.
 *   #/welcome            1. your name (a new account) and what you run
 *   #/welcome/people     2. bring people in (invite links; a new team)
 *   #/new-team[/<cal>/positions|players]   set up a team in three steps
 *   #/teams/<cal>/stats  player statistics (leaderboard, add a match's numbers)
 *   #/join/<code>        a player joins a team from its link (account, name,
 *                        "which one is you?") and gets their team page
 *   #/play               the teams you play for
 *   #/game/<code>        from a game's link, signed out: sign in first (then your name)
 *   #/pg/<code>          a game for a player: Game, Team sheet, Pay, Chat
 *   #/me                 a player's account
 *   #/calendar           everything you run, by month
 *   #/payments           card payments: one Stripe set-up for games, teams, tickets
 *   #/settings           what you run, account
 *   #/home               the first thing you run
 *   #/games[/<id>]       social games: add players, Bibs v Colours, who's paid
 * Only at /hq/ (app.js). */
(function () {
  'use strict';

  // --- pure helpers ----------------------------------------------------------
  // No page, no network: DayliHQ.logic (and module.exports, for the unit tests
  // in scripts/site/hq.test.mjs).

  function spaceOf(c) {
    if (!c) return null;
    if (c === 'games') return 'social';
    if (c === 'events') return 'events';
    return 'teams';
  }
  function cleanCode(c) {
    return String(c || '')
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '');
  }
  function playerPage(token) {
    return '../t/?p=' + encodeURIComponent(token);
  }
  function calHref(it) {
    if (it.kind === 'game') return '#/games/' + it.id;
    if (it.kind === 'event') return '#/events/' + it.id;
    return '#/teams/' + it.calendar_id + '/fixture/' + it.id;
  }
  function ymd(d) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function hhmm(iso) {
    return new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  }
  // A "new" link for a given day (yyyy-mm-dd): the form opens on that date.
  function onDay(href, day) {
    return day ? href + (href.indexOf('?') >= 0 ? '&' : '?') + 'd=' + day : href;
  }
  function timeOf(iso, tz) {
    return new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: tz || undefined });
  }
  function dayOf(iso, tz) {
    return new Date(iso).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: tz || undefined });
  }
  function ordinalWord(n) {
    var s = n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th';
    return n + s;
  }
  function sgShort(name) {
    var w = String(name || '')
      .split(/\s+/)
      .filter(Boolean);
    return w.length > 1 ? w[0] + ' ' + w[w.length - 1].charAt(0) + '.' : w[0] || '';
  }
  function sgHalf(n, top) {
    var rest = n - 1;
    var rows = rest > 1 ? [rest - Math.floor(rest / 2), Math.floor(rest / 2)] : rest === 1 ? [1] : [];
    var spots = n > 0 ? [{ x: 50, y: top ? 9 : 91 }] : [];
    var ys = top ? [25, 41] : [75, 59];
    rows.forEach(function (cnt, r) {
      for (var j = 0; j < cnt; j++) spots.push({ x: cnt === 1 ? 50 : 16 + (j * 68) / (cnt - 1), y: ys[r] });
    });
    return spots;
  }
  function gameFormat(s, f) {
    return (
      (s.f || []).filter(function (x) {
        return x[0] === f;
      })[0] || null
    );
  }
  function ymdLocal(d) {
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }
  // The next time a past game's weekday and time comes round (from tomorrow on).
  function nextLike(iso, tz) {
    var then = new Date(iso);
    var hm = then.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: tz || undefined });
    var wd = Number(
      ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(then.toLocaleDateString('en-GB', { weekday: 'short', timeZone: tz || undefined })),
    );
    var d = new Date();
    d.setDate(d.getDate() + 1);
    for (var i = 0; i < 7 && d.getDay() !== wd; i++) d.setDate(d.getDate() + 1);
    return { day: ymdLocal(d), time: hm };
  }
  function sgAgo(iso) {
    if (!iso) return '';
    var m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
    if (m < 1) return 'just now';
    if (m < 60) return m + 'm ago';
    if (m < 60 * 24) return Math.round(m / 60) + 'h ago';
    return Math.round(m / 1440) + 'd ago';
  }
  function sgFirst(name) {
    return String(name || '').split(/\s+/)[0] || name;
  }

  var logic = {
    spaceOf: spaceOf,
    cleanCode: cleanCode,
    playerPage: playerPage,
    calHref: calHref,
    ymd: ymd,
    hhmm: hhmm,
    onDay: onDay,
    timeOf: timeOf,
    dayOf: dayOf,
    ordinalWord: ordinalWord,
    sgShort: sgShort,
    sgHalf: sgHalf,
    gameFormat: gameFormat,
    ymdLocal: ymdLocal,
    nextLike: nextLike,
    sgAgo: sgAgo,
    sgFirst: sgFirst,
  };

  var DayliHQ = function (ctx) {
    var esc = ctx.esc;
    var $ = ctx.$;
    var $$ = ctx.$$;
    var rpc = ctx.rpc;
    var render = ctx.render;
    var loading = ctx.loading;
    var notice = ctx.notice;
    var toast = ctx.toast;
    var go = ctx.go;
    var friendly = ctx.friendly;
    var setBusy = ctx.setBusy;
    var state = ctx.state;
    var SITE = ctx.SITE;
    var CTX_KEY = 'dayli_hq_context';
    // An Edge Function; its own error code (e.g. 'already_paid') when it fails.
    function invoke(name, body) {
      return ctx.sb.functions.invoke(name, { body: body }).then(function (res) {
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

    var RUNS = [
      {
        key: 'teams',
        title: 'A team or club',
        text: 'A squad that plays together all season, with fixtures and a manager.',
        points: ['Fixtures, results, training', 'Who’s available, pick the team', 'Collect subs and match fees'],
        like: 'Like: Sunday league side, netball team, kids’ club',
        colour: '#6e56cf',
        bg: '#ede8fb',
        icon: '<circle cx="9" cy="8" r="3"/><circle cx="17" cy="9" r="2.5"/><path d="M3 20c0-3 3-5 6-5s6 2 6 5M15 15c3 0 6 1.5 6 4"/>',
      },
      {
        key: 'games',
        title: 'Social games',
        text: 'Pick-up games anyone can join: one-off or every week, first come first served.',
        points: ['Share one link, spaces fill up', 'Waiting list, bibs and colours', 'Track who’s paid'],
        like: 'Like: Thursday five-a-side, Sunday basketball, padel doubles',
        colour: '#3a61c9',
        bg: '#e8eefb',
        icon: '<circle cx="12" cy="12" r="9"/><path d="M12 7l4 3-1.5 4.5h-5L8 10z"/>',
      },
      {
        key: 'events',
        title: 'Events',
        text: 'Things the public can find and go to, with tickets if you like.',
        points: ['List events people nearby find', 'Sell tickets, check in at the door', 'See who’s coming and from where'],
        like: 'Like: quiz night, yoga class, tournament, market',
        colour: '#d9741c',
        bg: '#fff4e8',
        icon: '<path d="M3 8h18v3a2 2 0 000 4v3H3v-3a2 2 0 000-4z M14 8v10"/>',
      },
    ];
    // HQ's three spaces, each like its own site: its colour, menu and settings.
    var SPACES = [
      { key: 'teams', run: 'teams', name: 'Teams', colour: '#6e56cf', soft: '#ede8fb', icon: 'shield' },
      { key: 'social', run: 'games', name: 'Social', colour: '#3a61c9', soft: '#e8eefb', icon: 'ball' },
      { key: 'events', run: 'events', name: 'Events', colour: '#d9741c', soft: '#fff4e8', icon: 'ticket' },
    ];
    function spaceDef(k) {
      return SPACES.filter(function (x) {
        return x.key === k;
      })[0];
    }
    var LAST_TEAM = 'dayli_hq_last_team';
    // Where a space opens: the team you were last on, your games, your events.
    function spaceHome(k) {
      if (k === 'social') return '#/games';
      if (k === 'events') return state.organiser ? '#/overview' : '#/profile';
      var last = null;
      try {
        last = localStorage.getItem(LAST_TEAM);
      } catch (e) {
        last = null;
      }
      if (last && valid('team:' + last)) return '#/teams/' + last;
      return hq && hq.teams.length ? '#/teams/' + hq.teams[0].calendar_id : '#/new-team';
    }
    function spaceMark(sp, size) {
      var z = size || 34;
      return (
        '<span class="hq-spm" style="width:' +
        z +
        'px;height:' +
        z +
        'px;background:' +
        sp.colour +
        '"><svg width="' +
        Math.round(z * 0.55) +
        '" height="' +
        Math.round(z * 0.55) +
        '" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
        ICON[sp.icon] +
        '</svg></span>'
      );
    }
    function spaceSub(sp) {
      if (sp.key === 'teams')
        return hq.teams.length
          ? hq.teams
              .map(function (t) {
                return t.name;
              })
              .join(', ')
          : 'Fixtures, squad and subs';
      if (sp.key === 'social') return 'Pick-up games anyone can join';
      return state.organiser ? state.organiser.name : 'Events and tickets';
    }
    var SPORTS = [
      ['football', 'Football'],
      ['netball', 'Netball'],
      ['rugby', 'Rugby'],
      ['cricket', 'Cricket'],
      ['hockey', 'Hockey'],
      ['basketball', 'Basketball'],
      ['volleyball', 'Volleyball'],
      ['other', 'Something else'],
    ];
    var COLOURS = ['#6E56CF', '#2F6B4F', '#3A61C9', '#D9741C', '#B4432F', '#1C1A17'];

    var hq = null; // { runs: [], onboarded, has: {teams, games, events}, teams: [...] }
    // The screens in the hq-*.js files keep their own copy of hq. It is replaced
    // (not changed in place) on every load and on sign-out, so they are told.
    var hqWatchers = [];
    function watchHq(f) {
      hqWatchers.push(f);
    }
    function hqChanged() {
      hqWatchers.forEach(function (f) {
        f(hq);
      });
    }

    // --- data -------------------------------------------------------------------

    function load(force) {
      if (hq && !force) return Promise.resolve(hq);
      return Promise.all([
        rpc('hq_prefs_get'),
        rpc('my_teams').catch(function () {
          return [];
        }),
        rpc('team_payments_on').catch(function () {
          return false;
        }),
      ]).then(function (r) {
        var p = r[0] || { runs: [], onboarded: false, has: {} };
        hq = {
          runs: p.runs || [],
          // Said what they run = set up (older accounts stopped on the old second page).
          onboarded: !!p.onboarded || (p.runs || []).length > 0,
          has: p.has || {},
          teams: (r[1] || []).filter(function (t) {
            return t.my_role === 'manager' && !t.sample;
          }),
          paymentsOn: r[2] === true,
          // Teams they play for (someone else manages): their team pages.
          playing: (r[1] || []).filter(function (t) {
            return t.my_role !== 'manager' && !t.sample;
          }),
        };
        hqChanged();
        return hq;
      });
    }
    function runs(k) {
      return !!hq && hq.runs.indexOf(k) >= 0;
    }
    function reset() {
      hq = null;
      hqChanged();
    }

    // Which thing the menus are about: a team, games or events.
    function context() {
      var m = location.hash.match(/^#\/teams\/([0-9a-f-]{36})/);
      if (m) return 'team:' + m[1];
      var h = location.hash.split('?')[0];
      if (/^#\/games/.test(h)) return 'games';
      if (/^#\/(overview|events|analytics|payouts|tickets|checkin|designs|credits|promote|profile|assistant|settings\/events)/.test(h) || h === '#/page') return 'events';
      if (h === '#/settings/social') return runs('games') ? 'games' : null;
      if (h === '#/settings/teams' && runs('teams')) {
        var home = spaceHome('teams').match(/^#\/teams\/([0-9a-f-]{36})/);
        if (home) return 'team:' + home[1];
      }
      var saved = null;
      try {
        saved = localStorage.getItem(CTX_KEY);
      } catch (e) {
        saved = null;
      }
      if (saved && valid(saved)) return saved;
      return firstContext();
    }
    function valid(c) {
      if (!hq) return false;
      if (c === 'games') return runs('games');
      if (c === 'events') return runs('events');
      var id = c.slice(5);
      return (
        runs('teams') &&
        hq.teams.some(function (t) {
          return t.calendar_id === id;
        })
      );
    }
    function firstContext() {
      if (!hq) return null;
      if (runs('teams') && hq.teams.length) return 'team:' + hq.teams[0].calendar_id;
      if (runs('games')) return 'games';
      if (runs('events')) return 'events';
      return null;
    }
    function remember(c) {
      try {
        localStorage.setItem(CTX_KEY, c);
        if (c.indexOf('team:') === 0) localStorage.setItem(LAST_TEAM, c.slice(5));
      } catch (e) {
        /* private mode: fine */
      }
    }
    function contextHome(c) {
      if (!c) return runs('teams') ? '#/new-team' : '#/settings';
      if (c === 'games') return '#/games';
      if (c === 'events') return state.organiser ? '#/overview' : '#/profile';
      return '#/teams/' + c.slice(5);
    }
    function homeHash() {
      var joining = pendingJoin();
      if (joining && joining.indexOf('g:') === 0) return '#/pg/' + joining.split(':')[1];
      if (joining) return '#/join/' + joining;
      if (!hq || !hq.onboarded) return hq && hq.playing.length ? '#/play' : '#/welcome';
      return contextHome(context());
    }

    // --- the menus ----------------------------------------------------------------

    function crest(name, colour, size) {
      var s = size || 34;
      var ini = String(name || '?')
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map(function (w) {
          return w.charAt(0).toUpperCase();
        })
        .join('');
      return (
        '<span class="hq-cr" style="width:' +
        s +
        'px;height:' +
        s +
        'px;font-size:' +
        Math.round(s * 0.38) +
        'px;background:' +
        esc(colour || '#2f6b4f') +
        '">' +
        esc(ini) +
        '</span>'
      );
    }
    var ICON = {
      fixtures: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
      calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4M7.5 14h2M11 14h2M14.5 14h2M7.5 17.5h2M11 17.5h2"/>',
      squad: '<circle cx="9" cy="8" r="3"/><circle cx="17" cy="9" r="2.5"/><path d="M3 20c0-3 3-5 6-5s6 2 6 5M15 15c3 0 6 1.5 6 4"/>',
      money: '<rect x="2" y="6" width="20" height="13" rx="2"/><path d="M2 10h20"/>',
      home: '<path d="M3 12l9-8 9 8M5 10v10h14V10"/>',
      chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
      brush: '<path d="M14.5 4.5l5 5L10 19H5v-5z"/><path d="M12.5 6.5l5 5"/>',
      coin: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="5"/>',
      globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
      ticket: '<path d="M4 8h16v3a2 2 0 000 4v3H4v-3a2 2 0 000-4z"/>',
      scan: '<path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M7 12h10"/>',
      person: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>',
      ball: '<circle cx="12" cy="12" r="9"/><path d="M12 7l4 3-1.5 4.5h-5L8 10z"/>',
      gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/>',
      shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>',
      more: '<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>',
      plus: '<path d="M12 5v14M5 12h14"/>',
      list: '<path d="M5 6h14M5 12h14M5 18h9"/>',
      card: '<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M7 15h4"/>',
      phone: '<rect x="6" y="2" width="12" height="20" rx="3"/><path d="M11 18h2"/>',
      help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6M12 17h.01"/>',
      out: '<path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10"/>',
      spark: '<path d="M11 4l1.7 4.8L17.5 10.5l-4.8 1.7L11 17l-1.7-4.8L4.5 10.5l4.8-1.7z"/><path d="M18.5 15v4M16.5 17h4"/>',
      megaphone: '<path d="M3 10v4h4l6 4V6L7 10z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>',
    };
    function link(href, icon, label, on) {
      return (
        '<a href="' +
        href +
        '" class="' +
        (on ? 'on' : '') +
        '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">' +
        ICON[icon] +
        '</svg>' +
        esc(label) +
        '</a>'
      );
    }
    // Wide screens: a section for each thing you run (Social games, each team,
    // Events), each with its own pages; then Calendar and Settings.
    function sectionHead(name, colour, on) {
      return (
        '<div class="hq-sec-h' +
        (on ? ' on' : '') +
        '">' +
        crest(name, colour, 22) +
        '<span>' +
        esc(name) +
        '</span></div>'
      );
    }
    function allSections() {
      var h = location.hash.split('?')[0];
      var c = context();
      var sp = spaceOf(c);
      var out = '';
      if (sp === 'teams') {
        hq.teams.forEach(function (t) {
          var key = 'team:' + t.calendar_id;
          out += sectionHead(t.name, t.color, c === key) + menuLinks(key, true);
        });
        out += '<a class="hq-sec-add" href="#/new-team">+ Add a team</a>';
      } else if (sp === 'social') {
        out += menuLinks('games', true) + '<a class="hq-sec-add" href="#/games/new">+ New game</a>';
      } else if (sp === 'events') {
        out += menuLinks('events', true) + '<a class="hq-sec-add" href="#/events/new">+ New event</a>';
      }
      var def = spaceDef(sp);
      out +=
        '<div class="hq-navgap"></div>' +
        link('#/calendar', 'calendar', 'Calendar', h === '#/calendar') +
        (hq.paymentsOn ? link('#/payments', 'money', 'Card payments', h === '#/payments') : '') +
        (def ? link('#/settings/' + def.key, 'gear', def.name + ' settings', h === '#/settings/' + def.key) : '') +
        link('#/settings', 'person', 'Account', h === '#/settings');
      if (state.admin) out += link('#/admin', 'shield', 'Admin', /^#\/admin/.test(h));
      return out;
    }
    function menuLinks(c, bare) {
      var h = location.hash.split('?')[0];
      var out = '';
      if (c && c.indexOf('team:') === 0) {
        var id = c.slice(5);
        var base = '#/teams/' + id;
        out +=
          link(base, 'home', 'Home', h === base) +
          link(base + '/fixtures', 'fixtures', 'Fixtures & results', h === base + '/fixtures' || h.indexOf(base + '/fixture/') === 0 || h === base + '/new') +
          link(base + '/squad', 'squad', 'Squad', h === base + '/squad') +
          link(base + '/payments', 'money', 'Payments', h === base + '/payments') +
          link(base + '/stats', 'chart', 'Stats', h === base + '/stats') +
          link(base + '/page', 'globe', 'Public page', h === base + '/page');
      } else if (c === 'games') {
        out +=
          link('#/games', 'ball', 'Social games', /^#\/games/.test(h) && !/^#\/games\/owed/.test(h)) +
          link('#/games/owed', 'money', 'Owed to you', /^#\/games\/owed/.test(h));
      } else if (c === 'events') {
        out +=
          link('#/overview', 'home', 'Overview', h === '#/overview') +
          link('#/events', 'fixtures', 'Events', /^#\/events/.test(h)) +
          link('#/page', 'globe', 'Your page', h === '#/page') +
          link('#/assistant', 'spark', 'Dayli assistant', /^#\/assistant/.test(h)) +
          link('#/analytics', 'chart', 'Analytics', /^#\/analytics/.test(h)) +
          link('#/payouts', 'ticket', 'Tickets & payouts', /^#\/(payouts|tickets)/.test(h)) +
          link('#/scan', 'scan', 'Scan tickets', /^#\/(scan|checkin)/.test(h)) +
          link('#/designs', 'brush', 'Posters & banners', /^#\/designs/.test(h)) +
          link('#/promote', 'megaphone', 'Promote', /^#\/promote/.test(h)) +
          link('#/credits', 'coin', 'Dayli credits', /^#\/credits/.test(h)) +
          link('#/profile', 'person', 'Profile', h === '#/profile');
      }
      if (bare) return out;
      out +=
        '<div class="hq-navgap"></div>' +
        link('#/calendar', 'calendar', 'Calendar', h === '#/calendar') +
        (hq.paymentsOn ? link('#/payments', 'money', 'Card payments', h === '#/payments') : '') +
        link('#/settings', 'gear', 'Settings', h === '#/settings');
      if (state.admin) out += link('#/admin', 'shield', 'Admin', /^#\/admin/.test(h));
      return out;
    }
    // Phones: the pages of what you're running now along the bottom, and More,
    // where you switch to another team, the games or the events.
    function bottomBar(c) {
      var h = location.hash.split('?')[0];
      var item = function (href, icon, label, on, cls) {
        return (
          '<a href="' +
          href +
          '" class="' +
          (on ? 'on' : '') +
          (cls ? ' ' + cls : '') +
          '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
          ICON[icon] +
          '</svg><span>' +
          label +
          '</span></a>'
        );
      };
      var out = '';
      if (c && c.indexOf('team:') === 0) {
        var base = '#/teams/' + c.slice(5);
        out +=
          item(base, 'home', 'Home', h === base) +
          item(base + '/fixtures', 'fixtures', 'Fixtures', h === base + '/fixtures' || h.indexOf(base + '/fixture/') === 0 || h === base + '/new') +
          item(base + '/squad', 'squad', 'Squad', h === base + '/squad') +
          item(base + '/payments', 'money', 'Payments', h === base + '/payments');
      } else if (c === 'games') {
        out +=
          item('#/games', 'ball', 'Games', /^#\/games/.test(h) && !/^#\/games\/owed/.test(h)) +
          item('#/games/owed', 'money', 'Owed', /^#\/games\/owed/.test(h));
      } else if (c === 'events') {
        out +=
          item('#/overview', 'home', 'Overview', h === '#/overview') +
          item('#/events', 'fixtures', 'Events', /^#\/events/.test(h)) +
          item('#/payouts', 'ticket', 'Tickets', /^#\/(payouts|tickets|checkin)/.test(h)) +
          item('#/analytics', 'chart', 'Analytics', /^#\/analytics/.test(h));
      }
      out += item('#/more', 'more', 'More', /^#\/(more|settings|admin|calendar|payments|assistant|promote)/.test(h) || h === '#/page');
      return out;
    }
    function switcherItems(c) {
      var here = spaceOf(c);
      var mail = ctx.email ? ctx.email() : '';
      return (
        SPACES.map(function (sp) {
          var on = runs(sp.run);
          return (
            '<a class="hq-dd-sp' +
            (sp.key === here ? ' on' : '') +
            (on ? '' : ' off') +
            '" href="' +
            (on ? spaceHome(sp.key) : '#/settings') +
            '">' +
            spaceMark(sp, 36) +
            '<span class="grow"><b>Dayli ' +
            esc(sp.name) +
            '</b><small>' +
            esc(on ? spaceSub(sp) : 'Turn it on in your account') +
            '</small></span>' +
            (sp.key === here ? '<i class="hq-dd-tick">✓</i>' : '') +
            '</a>'
          );
        }).join('') +
        '<div class="hq-dd-foot"><span>' +
        esc(myName || mail || 'Your account') +
        (myName && mail ? '<small>' + esc(mail) + '</small>' : '') +
        '</span><a href="#/settings">Account settings</a><button type="button" class="linkish" id="hq-dd-out">Sign out</button></div>'
      );
    }
    function current(c) {
      if (!c) return { name: 'Dayli HQ', sub: 'Pick what you run', colour: '#2f6b4f' };
      if (c === 'games') return { name: 'Social games', sub: 'One-off and weekly', colour: '#3a61c9' };
      if (c === 'events')
        return {
          name: state.organiser ? state.organiser.name : 'Your events',
          sub: state.organiser && state.organiser.founding_organiser ? 'Founding organiser' : 'Events and tickets',
          colour: '#1c1a17',
        };
      var t = hq.teams.filter(function (x) {
        return 'team:' + x.calendar_id === c;
      })[0];
      return t
        ? { name: t.name, sub: sportName(t.sport) + (t.format && /^\d+$/.test(t.format) ? ' · ' + t.format + '-a-side' : ''), colour: t.color }
        : { name: 'Team', sub: '', colour: '#2f6b4f' };
    }
    function sportName(s) {
      var f = SPORTS.filter(function (x) {
        return x[0] === s;
      })[0];
      return f ? (f[0] === 'other' ? 'Team' : f[1]) : String(s || 'Team');
    }
    function upsell() {
      var missing = RUNS.filter(function (r) {
        return !runs(r.key);
      });
      if (!missing.length) return '';
      var r = missing[0];
      var lines = {
        teams: ['Running a full team too?', 'Fixtures, a squad and subs…'],
        games: ['Run social games too?', 'Five-a-side, padel, board games…'],
        events: ['Also run events?', 'Quiz night, tournament, fun day…'],
      }[r.key];
      return (
        '<div class="hq-up"><b>' +
        esc(lines[0]) +
        '</b>' +
        esc(lines[1]) +
        ' <a href="#/settings">Turn it on</a></div>'
      );
    }

    // Draws the sidebar (wide) and the tabs (narrow) for where we are.
    function drawMenus() {
      if (!hq) return;
      var c = context();
      if (c) remember(c);
      var cur = current(c);
      var nav = document.getElementById('nav');
      var tabs = document.getElementById('tabs-nav');
      var sw = document.getElementById('hq-switch');
      if (!sw) {
        sw = document.createElement('div');
        sw.id = 'hq-switch';
        nav.parentNode.insertBefore(sw, nav);
      }
      var sp = spaceDef(spaceOf(c));
      document.documentElement.style.setProperty('--space', sp ? sp.colour : '#2f6b4f');
      document.documentElement.style.setProperty('--space-soft', sp ? sp.soft : '#e4efe8');
      document.body.setAttribute('data-space', sp ? sp.key : '');
      sw.innerHTML =
        '<button type="button" class="hq-sw" id="hq-sw-btn" aria-expanded="false">' +
        (sp ? spaceMark(sp, 36) : crest(cur.name, cur.colour, 36)) +
        '<span class="grow"><small>Dayli</small><b>' +
        esc(sp ? sp.name : 'HQ') +
        '</b></span><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M7 10l5 5 5-5"/></svg></button><div class="hq-dd" id="hq-dd" hidden>' +
        switcherItems(c) +
        '</div>';
      nav.innerHTML = allSections();
      nav.classList.add('hq-nav', 'hq-nav-secs');
      sw.classList.remove('hq-sw-phone');
      // Phones: the bottom bar carries the pages, so no tabs along the top.
      tabs.innerHTML = '';
      tabs.classList.add('hq-empty-tabs');
      // Phones: where you are, in the top corner; tap it to switch (More).
      var topbar = document.getElementById('topbar');
      var chip = document.getElementById('hq-ctx');
      if (topbar && !chip) {
        chip = document.createElement('a');
        chip.id = 'hq-ctx';
        chip.className = 'hq-ctx';
        chip.href = '#/more';
        topbar.insertBefore(chip, document.getElementById('menu'));
      }
      if (chip) {
        chip.innerHTML =
          (sp ? spaceMark(sp, 24) : crest(cur.name, cur.colour, 24)) +
          '<span>' +
          esc(sp ? sp.name + (sp.key === 'teams' && hq.teams.length > 1 ? ' · ' + cur.name : '') : cur.name) +
          '</span><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><path d="M7 10l5 5 5-5"/></svg>';
        chip.setAttribute('aria-label', 'You’re in Dayli ' + (sp ? sp.name : 'HQ') + '. Switch');
      }
      var bar = document.getElementById('hq-bottom');
      if (!bar) {
        bar = document.createElement('nav');
        bar.id = 'hq-bottom';
        bar.className = 'hq-bottom';
        document.body.appendChild(bar);
      }
      bar.innerHTML = bottomBar(c);
      if (ctx.menusDrawn) ctx.menusDrawn();
      var up = document.getElementById('hq-upsell');
      if (!up) {
        up = document.createElement('div');
        up.id = 'hq-upsell';
        nav.parentNode.insertBefore(up, nav.nextSibling);
      }
      up.innerHTML = upsell();
      var btn = document.getElementById('hq-sw-btn');
      var dd = document.getElementById('hq-dd');
      btn.onclick = function (e) {
        e.stopPropagation();
        dd.hidden = !dd.hidden;
        btn.setAttribute('aria-expanded', String(!dd.hidden));
      };
      var ddOut = document.getElementById('hq-dd-out');
      if (ddOut) ddOut.onclick = ctx.signOut;
      document.addEventListener(
        'click',
        function () {
          dd.hidden = true;
        },
        { once: true },
      );
    }
    // the More menu on a phone, and an area's settings: in hq-more.js.
    var morePart = null;
    function moreScreens() {
      if (!morePart) {
        morePart = window.DayliHQParts.more({
          $: $,
          ICON: ICON,
          SITE: SITE,
          context: context,
          crest: crest,
          ctx: ctx,
          esc: esc,
          hq: hq,
          load: load,
          loading: loading,
          notice: notice,
          render: render,
          runs: runs,
          spaceDef: spaceDef,
          spaceOf: spaceOf,
          sportName: sportName,
          state: state,
          switcherItems: switcherItems,
          watchHq: watchHq,
        });
      }
      return morePart;
    }
    function screenMore() {
      return moreScreens().screenMore.apply(this, arguments);
    }
    function screenSpaceSettings() {
      return moreScreens().screenSpaceSettings.apply(this, arguments);
    }

    function menuSheet() {
      if (!hq) return '';
      var c = context();
      return switcherItems(c) + '<div class="hq-navgap"></div>' + menuLinks(c);
    }

    // --- welcome ---------------------------------------------------------------------

    var chosen = null; // the choice while going through the welcome steps
    var myName = null; // the account's name ('' until they give one)
    var TICK =
      '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 13l4 4L19 7"/></svg>';

    function steps(n) {
      if (n === 1) return ''; // the welcome is one page now
      var names = ['What you run', 'Bring people in'];
      return (
        '<div class="hq-steps">' +
        names
          .map(function (name, i) {
            var cls = i + 1 < n ? 'done' : i + 1 === n ? 'on' : '';
            return (
              (i ? '<span class="hq-line"></span>' : '') +
              '<div class="hq-st ' +
              cls +
              '"><span class="n">' +
              (i + 1 < n ? '✓' : i + 1) +
              '</span>' +
              name +
              '</div>'
            );
          })
          .join('') +
        '</div>'
      );
    }
    function topBar(n) {
      return (
        '<div class="hq-top"><div class="hq-brand"><img src="../img/icon.svg" alt="" /> Dayli <span>HQ</span></div>' +
        steps(n) +
        '<button type="button" class="linkish" id="hq-out">Sign out</button></div>'
      );
    }
    function wireTop() {
      var b = $('#hq-out');
      if (b) b.onclick = ctx.signOut;
    }

    // The account's name. An account made here starts without one; players and
    // guests see it on games, teams and events.
    function uid() {
      return state.session && state.session.user ? state.session.user.id : null;
    }
    function loadName() {
      if (myName !== null) return Promise.resolve(myName);
      return ctx.sb
        .from('profiles')
        .select('display_name')
        .eq('id', uid())
        .maybeSingle()
        .then(function (r) {
          myName = (r.data && r.data.display_name) || '';
          return myName;
        });
    }
    function saveName(name) {
      var patch = { display_name: name };
      return ctx.sb
        .from('profiles')
        .update(patch)
        .eq('id', uid())
        .then(function (r) {
          if (r.error) throw r.error;
          myName = name;
        });
    }

    function screenWelcome() {
      loading();
      Promise.all([load(true), loadName()]).then(
        function () {
          // Nothing ticked for someone new: they say what they run.
          if (!chosen) chosen = hq.runs.slice();
          drawWelcome();
        },
        function (err) {
          render(notice('error', esc(friendly(err))));
        },
      );
    }
    function drawWelcome() {
      render(
        topBar(1) +
          '<div class="hq-wrap"><h1 class="hq-h1">What are you running?</h1><p class="hq-lead">Pick all that apply. HQ shows only what you need.</p>' +
          (myName
            ? ''
            : '<div class="hq-name"><label for="hq-name">Your name</label><input type="text" id="hq-name" maxlength="60" autocomplete="name" placeholder="e.g. Sam Taylor" /><p class="muted small">Players and guests see this on your teams, games and events.</p></div>') +
          '<div class="hq-choices">' +
          RUNS.map(function (r) {
            var on = chosen.indexOf(r.key) >= 0;
            return (
              '<button type="button" class="hq-ch' +
              (on ? ' on' : '') +
              '" data-run="' +
              r.key +
              '"><span class="hq-tick">' +
              (on ? TICK : '') +
              '</span><span class="hq-ic" style="background:' +
              r.bg +
              '"><svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="' +
              r.colour +
              '" stroke-width="1.8">' +
              r.icon +
              '</svg></span><h3>' +
              esc(r.title) +
              '</h3><p>' +
              esc(r.text) +
              '</p><ul>' +
              r.points
                .map(function (p) {
                  return '<li>' + esc(p) + '</li>';
                })
                .join('') +
              '</ul><span class="hq-ex">' +
              esc(r.like) +
              '</span></button>'
            );
          }).join('') +
          '</div><div class="hq-stone"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#2f6b4f" stroke-width="2">' +
          ICON.gear +
          '</svg><div><b>Not set in stone.</b> <span class="muted">Start running games or events later? Add them any time in <b class="ink">Settings → What you run</b>, and HQ adds the menus for them. Nothing you’ve set up is lost if you switch something off.</span></div></div>' +
          '<div class="hq-foot"><span class="muted" id="hq-picked"></span><button class="btn primary hq-big" id="hq-next">Continue</button></div></div>',
      );
      document.body.classList.add('hq-bare');
      wireTop();
      function picked() {
        var names = RUNS.filter(function (r) {
          return chosen.indexOf(r.key) >= 0;
        }).map(function (r) {
          return r.title.replace('A team or club', 'Team or club');
        });
        $('#hq-picked').innerHTML = names.length ? '<b class="ink">' + esc(names.join(' + ')) + '</b> picked' : 'Pick at least one';
        $('#hq-next').disabled = !names.length;
      }
      $$('[data-run]').forEach(function (b) {
        b.onclick = function () {
          var k = b.dataset.run;
          var i = chosen.indexOf(k);
          if (i >= 0) chosen.splice(i, 1);
          else chosen.push(k);
          // Change the card in place: redrawing the page would jump the view.
          var on = chosen.indexOf(k) >= 0;
          b.classList.toggle('on', on);
          b.querySelector('.hq-tick').innerHTML = on ? TICK : '';
          picked();
        };
      });
      picked();
      $('#hq-next').onclick = function () {
        var input = $('#hq-name');
        var name = input ? input.value.trim() : myName;
        if (!name) {
          input.focus();
          return toast('Add your name');
        }
        var button = this;
        setBusy(button, true);
        (input ? saveName(name) : Promise.resolve())
          .then(function () {
            // One page: once they've said what they run, HQ is set up for good.
            return rpc('hq_prefs_set', { p_runs: chosen, p_done: true });
          })
          .then(function () {
            chosen = null;
            return load(true);
          })
          .then(
            function () {
              // Running a team and no team yet: set it up (name, logo, players). Else HQ.
              go(runs('teams') && !hq.teams.length ? '#/new-team' : homeHash());
            },
            function (err) {
              setBusy(button, false);
              toast(friendly(err));
            },
          );
      };
    }

    // A new team: name, sport, colour. On Bring people in (no team yet) and on
    // its own page from "+ Add a team".
    function teamForm() {
      return (
        '<div class="hq-new"><label>Team name<input type="text" id="t-name" maxlength="60" placeholder="e.g. Clapton Juniors U12" /></label>' +
        '<div class="field-label">Sport</div><div class="hq-chips" id="t-sport">' +
        SPORTS.map(function (s, i) {
          return '<button type="button" data-v="' + s[0] + '" class="' + (i === 0 ? 'on' : '') + '">' + esc(s[1]) + '</button>';
        }).join('') +
        '</div><div class="field-label">Team colour</div><div class="hq-sws" id="t-colour">' +
        COLOURS.map(function (c, i) {
          return (
            '<button type="button" aria-label="Colour ' + c + '" data-v="' + c + '" class="' + (i === 0 ? 'on' : '') + '" style="background:' + c + '"></button>'
          );
        }).join('') +
        '</div><button class="btn primary" id="t-make">Create the team</button></div>'
      );
    }
    function wireTeamForm(done) {
      function pick(id) {
        $$('#' + id + ' button').forEach(function (b) {
          b.onclick = function () {
            $$('#' + id + ' button').forEach(function (x) {
              x.classList.toggle('on', x === b);
            });
          };
        });
      }
      pick('t-sport');
      pick('t-colour');
      $('#t-make').onclick = function () {
        var name = $('#t-name').value.trim();
        if (!name) return toast('Give the team a name');
        var button = this;
        setBusy(button, true);
        rpc('team_create', {
          p_name: name,
          p_sport: $('#t-sport button.on').dataset.v,
          p_league: null,
          p_color: $('#t-colour button.on').dataset.v,
          p_sample: false,
        }).then(
          function (id) {
            toast(name + ' is set up');
            done(id);
          },
          function (err) {
            setBusy(button, false);
            toast(friendly(err));
          },
        );
      };
    }

    // --- new team: 1 sport (and who plays), 2 profile, 3 squad -------------------------

    // setting up a new team in three steps: in hq-newteam.js.
    var newteamPart = null;
    function newteamScreens() {
      if (!newteamPart) {
        newteamPart = window.DayliHQParts.newteam({
          $: $,
          $$: $$,
          COLOURS: COLOURS,
          crest: crest,
          ctx: ctx,
          drawMenus: drawMenus,
          esc: esc,
          friendly: friendly,
          go: go,
          load: load,
          loading: loading,
          notice: notice,
          render: render,
          rpc: rpc,
          setBusy: setBusy,
          sgAvatar: sgAvatar,
          sgSheet: sgSheet,
          sportName: sportName,
          teamById: teamById,
          toast: toast,
        });
      }
      return newteamPart;
    }
    function screenNewTeam() {
      return newteamScreens().screenNewTeam.apply(this, arguments);
    }
    function teamById(cal) {
      return (
        (hq &&
          hq.teams.filter(function (t) {
            return t.calendar_id === cal;
          })[0]) ||
        null
      );
    }

    // a team's player statistics: in hq-stats.js.
    var statsPart = null;
    function statsScreens() {
      if (!statsPart) {
        statsPart = window.DayliHQParts.stats({
          $: $,
          $$: $$,
          esc: esc,
          friendly: friendly,
          go: go,
          load: load,
          loading: loading,
          notice: notice,
          render: render,
          rpc: rpc,
          setBusy: setBusy,
          teamById: teamById,
          toast: toast,
        });
      }
      return statsPart;
    }
    function screenStats() {
      return statsScreens().screenStats.apply(this, arguments);
    }

    function screenPeople() {
      loading();
      load(true).then(function () {
        if (!hq.runs.length) return go('#/welcome');
        var codes = {};
        var ids = hq.teams.map(function (t) {
          return t.calendar_id;
        });
        (ids.length
          ? ctx.sb
              .from('calendars')
              .select('id, join_code')
              .in('id', ids)
              .then(function (r) {
                (r.data || []).forEach(function (c) {
                  codes[c.id] = c.join_code;
                });
              })
          : Promise.resolve()
        ).then(function () {
          drawPeople(codes);
        });
      });
    }
    function drawPeople(codes) {
      var rows = '';
      var newTeam = runs('teams') && !hq.teams.length;
      if (runs('teams')) {
        rows += hq.teams
          .map(function (t) {
            var url = codes[t.calendar_id] ? 'https://daylihq.co.uk/join/?code=' + codes[t.calendar_id] : null;
            return (
              '<div class="hq-tm">' +
              crest(t.name, t.color, 44) +
              '<div class="grow"><b>' +
              esc(t.name) +
              '</b><div class="muted small">' +
              t.players +
              ' in the squad so far. Players tap the link to join.</div></div>' +
              (url
                ? '<button class="btn" data-copy="' +
                  esc(url) +
                  '">Copy link</button><a class="btn hq-wa" target="_blank" rel="noopener" href="https://wa.me/?text=' +
                  encodeURIComponent('Join ' + t.name + ' on Dayli for fixtures and who’s playing: ' + url) +
                  '">WhatsApp</a>'
                : '') +
              '</div>'
            );
          })
          .join('');
        if (newTeam)
          rows +=
            '<div class="hq-tm hq-tm-new"><div class="grow"><b>Your team</b><div class="muted small">Make your team and its join link appears here. Or skip this and add it later.</div>' +
            teamForm() +
            '</div></div>';
      }
      if (runs('games'))
        rows +=
          '<div class="hq-tm">' +
          crest('G', '#3a61c9', 44) +
          '<div class="grow"><b>Social games</b><div class="muted small">Each game has its own link: share it from the game when you make one.</div></div></div>';
      if (runs('events'))
        rows +=
          '<div class="hq-tm">' +
          crest(state.organiser ? state.organiser.name : 'E', '#1c1a17', 44) +
          '<div class="grow"><b>Events</b><div class="muted small">Every event gets a page to share. People nearby find published events in the Dayli app.</div></div></div>';
      render(
        topBar(2) +
          '<div class="hq-wrap hq-left"><h1 class="hq-h1 hq-l">Bring people in</h1><p class="hq-lead2">Send the link to your group chat. Anyone who joins sees fixtures and games straight away.</p><div class="hq-found">' +
          rows +
          '</div><div class="hq-foot"><a class="btn" href="#/welcome">Back</a><button class="btn primary hq-big" id="hq-done">Go to HQ</button></div></div>',
      );
      document.body.classList.add('hq-bare');
      wireTop();
      if (newTeam) wireTeamForm(screenPeople);
      $$('[data-copy]').forEach(function (b) {
        b.onclick = function () {
          var url = b.dataset.copy;
          (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(
            function () {
              toast('Link copied');
            },
            function () {
              window.prompt('Copy this link:', url);
            },
          );
        };
      });
      $('#hq-done').onclick = function () {
        var button = this;
        setBusy(button, true);
        rpc('hq_prefs_set', { p_runs: hq.runs, p_done: true }).then(
          function () {
            chosen = null;
            return load(true);
          },
          function (err) {
            setBusy(button, false);
            toast(friendly(err));
            throw err;
          },
        ).then(function () {
          go(homeHash());
        });
      };
    }

    // --- players: join a team from its link, then their team pages ----------------------
    // The team's link (daylihq.co.uk/join/?code=…) lands on #/join/<code>. A player
    // makes a Dayli account with their email (works here and in the Dayli app),
    // joins the squad, says which name is theirs if the manager added them by
    // hand, and gets their own team page (/t/?p=…): can you play, what you owe,
    // the team once it's picked. No calendar to set up.

    var JOIN_KEY = 'dayli-hq-join';
    function pendingJoin(code) {
      try {
        if (code === undefined) return localStorage.getItem(JOIN_KEY);
        if (code) localStorage.setItem(JOIN_KEY, code);
        else localStorage.removeItem(JOIN_KEY);
      } catch (e) {
        /* private mode: the code stays in the address instead */
      }
      return null;
    }
    function bareTop(signedIn) {
      return (
        '<div class="hq-top"><div class="hq-brand"><img src="../img/icon.svg" alt="" /> Dayli <span>HQ</span></div>' +
        (signedIn ? '<button type="button" class="linkish" id="hq-out">Sign out</button>' : '') +
        '</div>'
      );
    }

    // joining a team from its link, and opening a game from its link: in hq-join.js.
    var joinPart = null;
    function joinScreens() {
      if (!joinPart) {
        joinPart = window.DayliHQParts.join({
          $: $,
          $$: $$,
          SITE: SITE,
          bareTop: bareTop,
          cleanCode: cleanCode,
          crest: crest,
          ctx: ctx,
          esc: esc,
          friendly: friendly,
          go: go,
          homeHash: homeHash,
          load: load,
          loadName: loadName,
          loading: loading,
          pendingJoin: pendingJoin,
          playerPage: playerPage,
          render: render,
          rpc: rpc,
          saveName: saveName,
          setBusy: setBusy,
          toast: toast,
          wireTop: wireTop,
        });
      }
      return joinPart;
    }
    function screenJoinOut() {
      return joinScreens().screenJoinOut.apply(this, arguments);
    }
    function screenJoin() {
      return joinScreens().screenJoin.apply(this, arguments);
    }
    function screenGameOut() {
      return joinScreens().screenGameOut.apply(this, arguments);
    }
    function screenGame() {
      return joinScreens().screenGame.apply(this, arguments);
    }

    // --- calendar: everything you run, by month ------------------------------------------
    // #/calendar?m=2026-11&d=2026-11-15. Games, team fixtures and training, and
    // events (hq_calendar). A month grid with the day's list beside it (below on
    // phones); filter by what it is; tap through to the game, fixture or event.

    // everything you run, by month: in hq-calendar.js.
    var calendarPart = null;
    function calendarScreens() {
      if (!calendarPart) {
        calendarPart = window.DayliHQParts.calendar({
          $: $,
          $$: $$,
          calHref: calHref,
          esc: esc,
          friendly: friendly,
          hhmm: hhmm,
          hq: hq,
          load: load,
          loading: loading,
          notice: notice,
          onDay: onDay,
          render: render,
          rpc: rpc,
          runs: runs,
          watchHq: watchHq,
          ymd: ymd,
        });
      }
      return calendarPart;
    }
    function screenCalendar() {
      return calendarScreens().screenCalendar.apply(this, arguments);
    }

    // --- players: a game (#/pg/<code>), their home (#/play), You (#/me) ---------------
    // Someone with a Dayli account who plays (rather than runs): a game's details
    // with their place, the team sheet, paying and the chat; their games, team
    // fixtures and teams in one list. Bare pages with their own bottom bar for
    // people who don't run anything; inside the usual HQ menus for those who do.

    function pounds(p) {
      var v = (p || 0) / 100;
      return '£' + (v % 1 ? v.toFixed(2) : v.toFixed(0));
    }
    function playerShell(html, tab) {
      var bare = !hq || !hq.onboarded;
      if (!bare) return render('<div class="pl">' + html + '</div>');
      var item = function (href, key, label, icon) {
        return (
          '<a href="' +
          href +
          '" class="' +
          (tab === key ? 'on' : '') +
          '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
          ICON[icon] +
          '</svg><span>' +
          label +
          '</span></a>'
        );
      };
      render(
        bareTop(true) +
          '<div class="pl pl-bare">' +
          html +
          '</div><nav class="pl-bar">' +
          item('#/play', 'home', 'Home', 'home') +
          item('#/play?f=games', 'games', 'Games', 'ball') +
          item('#/play?f=teams', 'teams', 'Teams', 'squad') +
          item('#/me', 'me', 'You', 'person') +
          '</nav>',
      );
      document.body.classList.add('hq-bare');
      wireTop();
    }

    // The game chat (players and the organiser), also on the organiser's game page.
    var chatTimer = null;
    function stopChat() {
      if (chatTimer) clearInterval(chatTimer);
      chatTimer = null;
    }
    function chatBox(code, holder) {
      stopChat();
      var hash = location.hash;
      var last = '';
      holder.innerHTML =
        '<div class="pl-chat"><div class="pl-msgs" id="pl-msgs"><p class="muted small">Loading the chat…</p></div>' +
        '<form class="pl-send" id="pl-send"><input type="text" id="pl-text" maxlength="1000" placeholder="Message the group" autocomplete="off" /><button class="btn primary" type="submit">Send</button></form></div>';
      function draw(list) {
        var box = $('#pl-msgs');
        if (!box) return stopChat();
        var key = JSON.stringify(list.map(function (m) { return m.id; }));
        if (key === last) return;
        last = key;
        box.innerHTML = list.length
          ? list
              .map(function (m) {
                return (
                  '<div class="pl-msg' +
                  (m.me ? ' me' : '') +
                  '">' +
                  (m.me ? '' : '<b>' + esc(m.name || 'Player') + (m.organiser ? ' · organiser' : '') + '</b>') +
                  '<span>' +
                  esc(m.body) +
                  '</span><small>' +
                  esc(timeOf(m.created_at)) +
                  '</small></div>'
                );
              })
              .join('')
          : '<p class="muted small">No messages yet. Say hello, or ask who’s bringing the bibs.</p>';
        box.scrollTop = box.scrollHeight;
      }
      function pull() {
        if (location.hash !== hash) return stopChat();
        return rpc('game_chat', { p_code: code }).then(
          function (list) {
            draw(list || []);
          },
          function (err) {
            var box = $('#pl-msgs');
            if (box) box.innerHTML = '<p class="muted small">' + esc(friendly(err)) + '</p>';
            stopChat();
          },
        );
      }
      pull();
      chatTimer = setInterval(pull, 8000);
      $('#pl-send').onsubmit = function (e) {
        e.preventDefault();
        var input = $('#pl-text');
        var text = input.value.trim();
        if (!text) return;
        input.value = '';
        rpc('game_chat_send', { p_code: code, p_body: text }).then(pull, function (err) {
          input.value = text;
          toast(friendly(err));
        });
      };
    }

    // a game as a player sees it: Game, Team sheet, Pay, Chat: in hq-playergame.js.
    var playergamePart = null;
    function playergameScreens() {
      if (!playergamePart) {
        playergamePart = window.DayliHQParts.playergame({
          $: $,
          ICON: ICON,
          chatBox: chatBox,
          cleanCode: cleanCode,
          dayOf: dayOf,
          esc: esc,
          friendly: friendly,
          go: go,
          homeHash: homeHash,
          invoke: invoke,
          load: load,
          loadName: loadName,
          loading: loading,
          notice: notice,
          ordinalWord: ordinalWord,
          playerShell: playerShell,
          pounds: pounds,
          render: render,
          rpc: rpc,
          setBusy: setBusy,
          sgAvatar: sgAvatar,
          sgCourt: sgCourt,
          sgHalf: sgHalf,
          stopChat: stopChat,
          timeOf: timeOf,
          toast: toast,
        });
      }
      return playergamePart;
    }
    function screenPlayerGame() {
      return playergameScreens().screenPlayerGame.apply(this, arguments);
    }

    // the teams you play for: in hq-play.js.
    var playPart = null;
    function playScreens() {
      if (!playPart) {
        playPart = window.DayliHQParts.play({
          crest: crest,
          esc: esc,
          friendly: friendly,
          hq: hq,
          load: load,
          loading: loading,
          notice: notice,
          playerPage: playerPage,
          playerShell: playerShell,
          pounds: pounds,
          render: render,
          rpc: rpc,
          sportName: sportName,
          stopChat: stopChat,
          timeOf: timeOf,
          watchHq: watchHq,
        });
      }
      return playPart;
    }
    function screenPlay() {
      return playScreens().screenPlay.apply(this, arguments);
    }

    // #/me: their account, for people who only play.
    function screenMe() {
      stopChat();
      loading();
      Promise.all([load(), loadName()]).then(function () {
        var mail = ctx.email ? ctx.email() : '';
        playerShell(
          '<h1 class="pl-h1">You</h1><div class="card pl-card"><label class="field"><span>Your name</span><input type="text" id="me-name" maxlength="60" value="' +
            esc(myName || '') +
            '" /></label><p class="muted small">' +
            esc(mail) +
            '</p><button class="btn" id="me-out">Sign out</button></div>' +
            '<div class="card pl-card"><b>Run something yourself?</b><p class="muted small">A team, social games or events: set up Dayli HQ with the same account.</p><a class="btn" href="#/welcome">Set up HQ</a></div>' +
            '<div class="card pl-card"><b>The Dayli app</b><p class="muted small">Optional: your games and teams in a calendar, with reminders. Sign in with the same email.</p><a class="btn" target="_blank" rel="noopener" href="' +
            SITE +
            '/download/">Get the app</a></div>',
          'me',
        );
        $('#me-out').onclick = ctx.signOut;
        $('#me-name').onchange = function () {
          var v = this.value.trim();
          if (!v) return toast('Add your name');
          saveName(v).then(
            function () {
              toast('Name saved');
            },
            function (err) {
              toast(friendly(err));
            },
          );
        };
      });
    }

    // who owes what for social games, and card payments set-up: in hq-owed.js.
    var owedPart = null;
    function owedScreens() {
      if (!owedPart) {
        owedPart = window.DayliHQParts.owed({
          $: $,
          $$: $$,
          esc: esc,
          friendly: friendly,
          go: go,
          invoke: invoke,
          loading: loading,
          notice: notice,
          render: render,
          rpc: rpc,
          setBusy: setBusy,
          sgAgo: sgAgo,
          sgAvatar: sgAvatar,
          sgFirst: sgFirst,
          sgPounds: sgPounds,
          stopChat: stopChat,
          toast: toast,
        });
      }
      return owedPart;
    }
    function screenOwed() {
      return owedScreens().screenOwed.apply(this, arguments);
    }
    function screenOwedPerson() {
      return owedScreens().screenOwedPerson.apply(this, arguments);
    }
    function screenPayments() {
      return owedScreens().screenPayments.apply(this, arguments);
    }

    // --- settings ----------------------------------------------------------------------

    function screenSettings(which) {
      if (spaceDef(which)) return screenSpaceSettings(which);
      loading();
      Promise.all([load(true), loadName()]).then(function () {
        var sel = hq.runs.slice();
        function draw() {
          render(
            '<div class="page-head"><div><h1>Account settings</h1><p class="muted">Your account, and which spaces HQ shows: Dayli Teams, Social and Events. Each space has its own settings in its menu.</p></div></div>' +
              '<div class="card"><h3>Your spaces</h3><p class="sub">Turn on what you need; HQ adds the menus. Turning something off only hides it: your teams, games and events stay as they are.</p><div class="hq-set">' +
              RUNS.map(function (r) {
                var on = sel.indexOf(r.key) >= 0;
                return (
                  '<button type="button" class="hq-set-it' +
                  (on ? ' on' : '') +
                  '" data-run="' +
                  r.key +
                  '"><span class="hq-ic sm" style="background:' +
                  r.bg +
                  '"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="' +
                  r.colour +
                  '" stroke-width="1.8">' +
                  r.icon +
                  '</svg></span><span class="grow"><b>' +
                  esc('Dayli ' + { teams: 'Teams', games: 'Social', events: 'Events' }[r.key]) +
                  '</b><small>' +
                  esc(r.text) +
                  '</small></span><span class="hq-toggle"><span></span></span></button>'
                );
              }).join('') +
              '</div><div class="row" style="margin-top:12px"><button class="btn primary" id="hq-save">Save</button><span class="muted small" id="hq-saved"></span></div></div>' +
              '<div class="card"><h3>Account</h3><p class="sub">Your Dayli account. If you ever want the Dayli calendar app, sign in there with the same email.</p>' +
              '<label class="field"><span>Your name</span><input type="text" id="hq-myname" maxlength="60" autocomplete="name" value="' +
              esc(myName || '') +
              '" /></label><p class="muted small">' +
              esc((state.session && state.session.user && state.session.user.email) || '') +
              '</p>' +
              (runs('events') ? '<a class="btn" href="#/profile">Organiser profile</a> ' : '') +
              '<button class="btn" id="hq-signout">Sign out</button> <a class="btn" href="#/welcome">Go through the welcome again</a></div>',
          );
          $$('[data-run]').forEach(function (b) {
            b.onclick = function () {
              var k = b.dataset.run;
              var i = sel.indexOf(k);
              if (i >= 0) sel.splice(i, 1);
              else sel.push(k);
              b.classList.toggle('on', sel.indexOf(k) >= 0); // in place, so the page doesn't jump
            };
          });
          $('#hq-signout').onclick = ctx.signOut;
          $('#hq-myname').onchange = function () {
            var name = this.value.trim();
            if (!name) return toast('Add your name');
            saveName(name).then(
              function () {
                toast('Name saved');
              },
              function (err) {
                toast(friendly(err));
              },
            );
          };
          $('#hq-save').onclick = function () {
            if (!sel.length) return toast('Keep at least one turned on');
            var button = this;
            setBusy(button, true);
            rpc('hq_prefs_set', { p_runs: sel, p_done: true })
              .then(function () {
                return load(true);
              })
              .then(
                function () {
                  toast('Saved');
                  drawMenus();
                  setBusy(button, false);
                  if (runs('teams') && !hq.teams.length) go('#/new-team');
                },
                function (err) {
                  setBusy(button, false);
                  toast(friendly(err));
                },
              );
          };
        }
        draw();
      });
    }

    // --- social games: add players, Bibs v Colours on the pitch, who's paid ----------

    var SG_COL = ['#3a61c9', '#b4432f', '#2f6b4f', '#d9741c', '#6e56cf', '#1c7a8c', '#8a5a2b', '#c2417a'];
    function sgAvatar(p, size) {
      var s = size || 28;
      var k = String(p.id || p.name || '');
      var h = 0;
      for (var i = 0; i < k.length; i++) h = (h * 31 + k.charCodeAt(i)) >>> 0;
      var ini = String(p.name || '?')
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map(function (w) {
          return w.charAt(0).toUpperCase();
        })
        .join('');
      return p.avatar_url
        ? '<img class="th-av" style="width:' + s + 'px;height:' + s + 'px" src="' + esc(p.avatar_url) + '" alt="" />'
        : '<span class="th-av" style="background:' +
            SG_COL[h % SG_COL.length] +
            ';width:' +
            s +
            'px;height:' +
            s +
            'px;font-size:' +
            Math.round(s * 0.38) +
            'px">' +
            esc(ini) +
            '</span>';
    }
    function sgPounds(p) {
      var v = p / 100;
      return '£' + (v % 1 ? v.toFixed(2) : v.toFixed(0));
    }
    // Where each player stands in their half: the keeper at the end, the rest
    // in two rows towards halfway.
    // The playing area for the team sheet, drawn for the game's sport: bibs at
    // the top, colours at the bottom. Lines are boxes placed in percentages.
    function sgCourt(sport) {
      function l(cls, css) {
        return '<div class="ln' + (cls ? ' ' + cls : '') + '" style="' + css + '"></div>';
      }
      var k = gameSport(sport).k;
      var lines;
      if (k === 'basketball') {
        lines =
          l('', 'left:4%;right:4%;top:3%;bottom:3%;border-radius:4px') +
          l('half', '') +
          l('', 'left:50%;top:50%;width:22%;aspect-ratio:1;border-radius:50%;transform:translate(-50%,-50%)') +
          // The keys, free-throw circles, three-point arcs and hoops.
          l('', 'left:35%;right:35%;top:3%;height:20%') +
          l('', 'left:35%;right:35%;bottom:3%;height:20%') +
          l('', 'left:50%;top:23%;width:30%;aspect-ratio:1;border-radius:50%;transform:translate(-50%,-50%);border-style:dashed') +
          l('', 'left:50%;top:77%;width:30%;aspect-ratio:1;border-radius:50%;transform:translate(-50%,-50%);border-style:dashed') +
          l('', 'left:10%;right:10%;top:3%;height:31%;border-top:0;border-radius:0 0 50% 50%/0 0 100% 100%') +
          l('', 'left:10%;right:10%;bottom:3%;height:31%;border-bottom:0;border-radius:50% 50% 0 0/100% 100% 0 0') +
          l('hoop', 'left:50%;top:6.5%') +
          l('hoop', 'left:50%;top:93.5%');
      } else if (k === 'netball') {
        lines =
          l('', 'left:4%;right:4%;top:3%;bottom:3%') +
          l('half', 'top:34.3%') +
          l('half', 'top:65.7%') +
          l('', 'left:50%;top:50%;width:12%;aspect-ratio:1;border-radius:50%;transform:translate(-50%,-50%)') +
          l('', 'left:26%;right:26%;top:3%;height:15%;border-top:0;border-radius:0 0 50% 50%/0 0 100% 100%') +
          l('', 'left:26%;right:26%;bottom:3%;height:15%;border-bottom:0;border-radius:50% 50% 0 0/100% 100% 0 0');
      } else if (k === 'hockey') {
        lines =
          l('', 'left:4%;right:4%;top:3%;bottom:3%;border-radius:4px') +
          l('half', '') +
          l('half dash', 'top:26%') +
          l('half dash', 'top:74%') +
          l('', 'left:22%;right:22%;top:3%;height:16%;border-top:0;border-radius:0 0 50% 50%/0 0 100% 100%') +
          l('', 'left:22%;right:22%;bottom:3%;height:16%;border-bottom:0;border-radius:50% 50% 0 0/100% 100% 0 0') +
          l('', 'left:44%;right:44%;top:1%;height:2%;border-bottom:0') +
          l('', 'left:44%;right:44%;bottom:1%;height:2%;border-top:0');
      } else if (k === 'tennis' || k === 'badminton' || k === 'padel') {
        var side = k === 'padel' ? 4 : 10;
        var inner = k === 'padel' ? null : k === 'tennis' ? 18 : 15;
        var svc = k === 'tennis' ? 26 : k === 'padel' ? 20 : 40;
        var back = k === 'badminton' ? 8.5 : null;
        lines =
          '<div class="court-in" style="left:' + side + '%;right:' + side + '%"></div>' +
          l('', 'left:' + side + '%;right:' + side + '%;top:5%;bottom:5%') +
          (inner ? l('', 'left:' + inner + '%;width:0;top:5%;bottom:5%;border-width:0 0 0 2px') : '') +
          (inner ? l('', 'right:' + inner + '%;width:0;top:5%;bottom:5%;border-width:0 2px 0 0') : '') +
          l('half', 'top:' + svc + '%;left:' + (inner || side) + '%;right:' + (inner || side) + '%') +
          l('half', 'top:' + (100 - svc) + '%;left:' + (inner || side) + '%;right:' + (inner || side) + '%') +
          (back ? l('half', 'top:' + back + '%;left:' + side + '%;right:' + side + '%') + l('half', 'top:' + (100 - back) + '%;left:' + side + '%;right:' + side + '%') : '') +
          // The centre service line runs from service line to service line,
          // except badminton's, which runs out to the back.
          (k === 'badminton'
            ? l('', 'left:50%;width:0;top:5%;height:' + (svc - 5) + '%;border-width:0 0 0 2px') +
              l('', 'left:50%;width:0;bottom:5%;height:' + (svc - 5) + '%;border-width:0 0 0 2px')
            : l('', 'left:50%;width:0;top:' + svc + '%;bottom:' + svc + '%;border-width:0 0 0 2px')) +
          l('net', 'left:' + (side - 2) + '%;right:' + (side - 2) + '%');
      } else if (k === 'volleyball') {
        lines =
          '<div class="court-in" style="left:12%;right:12%;top:8%;bottom:8%"></div>' +
          l('', 'left:12%;right:12%;top:8%;bottom:8%') +
          l('half', 'top:36%;left:12%;right:12%') +
          l('half', 'top:64%;left:12%;right:12%') +
          l('net', 'left:9%;right:9%');
      } else if (k === 'board_games') {
        lines = '<div class="board"></div>';
      } else if (k === 'football') {
        lines =
          '<div class="ln box"></div><div class="ln half"></div><div class="ln circle"></div><div class="ln area top"></div><div class="ln area bottom"></div>';
      } else {
        lines = l('', 'left:4%;right:4%;top:3%;bottom:3%;border-radius:10px') + l('half', '');
      }
      return '<div class="sg-pitch gt-pitch court-' + k + '">' + lines;
    }

    // social games: the list, and running one game (players, sides, who's paid, chat): in hq-games.js.
    var gamesPart = null;
    function gamesScreens() {
      if (!gamesPart) {
        gamesPart = window.DayliHQParts.games({
          $: $,
          $$: $$,
          ICON: ICON,
          TICK: TICK,
          chatBox: chatBox,
          esc: esc,
          friendly: friendly,
          go: go,
          invoke: invoke,
          loading: loading,
          notice: notice,
          render: render,
          rpc: rpc,
          screenNewGame: screenNewGame,
          screenOwed: screenOwed,
          screenOwedPerson: screenOwedPerson,
          setBusy: setBusy,
          sgAgo: sgAgo,
          sgAvatar: sgAvatar,
          sgCourt: sgCourt,
          sgFirst: sgFirst,
          sgHalf: sgHalf,
          sgPounds: sgPounds,
          sgSheet: sgSheet,
          sgShort: sgShort,
          stopChat: stopChat,
          toast: toast,
          ymdLocal: ymdLocal,
        });
      }
      return gamesPart;
    }
    function screenGames() {
      return gamesScreens().screenGames.apply(this, arguments);
    }

    // --- a new social game (game_create) -------------------------------------------------
    // Two short steps for a phone: what (the sport, then its format, which sets
    // how many can play), when and where; then places, length, cost and a
    // summary. It goes on your own calendar, or a team's you manage, and you
    // take the first place.
    var GAME_SPORTS = [
      {
        k: 'football',
        n: 'Football',
        d: '5',
        mins: 60,
        f: [
          ['5', '5-a-side', 10],
          ['6', '6-a-side', 12],
          ['7', '7-a-side', 14],
          ['8', '8-a-side', 16],
          ['11', '11-a-side', 22],
        ],
      },
      {
        k: 'basketball',
        n: 'Basketball',
        d: '5',
        mins: 60,
        f: [
          ['5', '5 v 5', 10],
          ['3x3', '3 v 3', 6],
        ],
      },
      { k: 'netball', n: 'Netball', d: '7', mins: 60, f: [['7', '7-a-side', 14]] },
      { k: 'hockey', n: 'Hockey', d: '7', mins: 60, f: [['7', '7-a-side', 14], ['11', '11-a-side', 22]] },
      { k: 'padel', n: 'Padel', d: 'doubles', mins: 90, f: [['doubles', 'Doubles', 4]] },
      {
        k: 'tennis',
        n: 'Tennis',
        d: 'doubles',
        mins: 60,
        f: [
          ['doubles', 'Doubles', 4],
          ['singles', 'Singles', 2],
        ],
      },
      {
        k: 'badminton',
        n: 'Badminton',
        d: 'doubles',
        mins: 60,
        f: [
          ['doubles', 'Doubles', 4],
          ['singles', 'Singles', 2],
        ],
      },
      {
        k: 'volleyball',
        n: 'Volleyball',
        d: '6',
        mins: 90,
        f: [
          ['6', '6-a-side', 12],
          ['beach', 'Beach 2 v 2', 4],
        ],
      },
      { k: 'board_games', n: 'Board games', d: null, mins: 180, places: 6 },
      { k: 'other', n: 'Something else', d: null, mins: 60, places: 10 },
    ];
    function gameSport(k) {
      return (
        GAME_SPORTS.filter(function (s) {
          return s.k === k;
        })[0] || GAME_SPORTS[0]
      );
    }

    // starting a social game: in hq-newgame.js.
    var newgamePart = null;
    function newgameScreens() {
      if (!newgamePart) {
        newgamePart = window.DayliHQParts.newgame({
          $: $,
          $$: $$,
          GAME_SPORTS: GAME_SPORTS,
          ctx: ctx,
          esc: esc,
          friendly: friendly,
          gameFormat: gameFormat,
          gameSport: gameSport,
          go: go,
          hq: hq,
          invoke: invoke,
          loading: loading,
          nextLike: nextLike,
          render: render,
          rpc: rpc,
          setBusy: setBusy,
          sgPounds: sgPounds,
          state: state,
          toast: toast,
          watchHq: watchHq,
          ymdLocal: ymdLocal,
        });
      }
      return newgamePart;
    }
    function screenNewGame() {
      return newgameScreens().screenNewGame.apply(this, arguments);
    }

    // --- Owed to you: who owes what across your games, like a running tab ---

    // A sheet from the bottom (a panel on wide screens). Returns close().
    function sgSheet(html, cls) {
      var dim = document.createElement('div');
      dim.className = 'gs-dim';
      var box = document.createElement('div');
      box.className = 'gs-sheet ' + (cls || '');
      box.innerHTML = '<div class="gs-grab"></div>' + html;
      document.body.appendChild(dim);
      document.body.appendChild(box);
      function close() {
        dim.remove();
        box.remove();
        document.removeEventListener('keydown', onKey);
      }
      function onKey(e) {
        if (e.key === 'Escape') close();
      }
      dim.onclick = close;
      document.addEventListener('keydown', onKey);
      return { el: box, close: close };
    }

    return {
      load: load,
      reset: reset,
      runs: runs,
      ready: function () {
        return !!hq;
      },
      onboarded: function () {
        return !!hq && hq.onboarded;
      },
      homeHash: homeHash,
      drawMenus: drawMenus,
      menuSheet: menuSheet,
      screenWelcome: screenWelcome,
      screenNewTeam: screenNewTeam,
      screenStats: screenStats,
      screenPayments: screenPayments,
      screenJoin: screenJoin,
      screenJoinOut: screenJoinOut,
      screenPlay: screenPlay,
      screenGame: screenGame,
      screenPlayerGame: screenPlayerGame,
      screenMe: screenMe,
      screenGameOut: screenGameOut,
      screenCalendar: screenCalendar,
      screenPeople: screenPeople,
      screenSettings: screenSettings,
      screenGames: screenGames,
      screenMore: screenMore,
    };
  };

  DayliHQ.logic = logic;
  if (typeof window !== 'undefined') window.DayliHQ = DayliHQ;
  if (typeof module !== 'undefined' && module.exports) module.exports = logic;
})();
