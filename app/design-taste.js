/* Dayli Designer: "Which do you prefer?" — which two real posters to show next.
 * Plain browser JavaScript, no build (also loaded by the vibe test in Node).
 *
 * Someone taps how their poster should feel (or "Not sure"). With a feel,
 * every pair has that feel (or a close one) and differs in one way: the
 * colours, the kind of artwork, picture or lettering first, how busy. Not
 * sure: two sets of four posters, one for each of the eight feels, then
 * the two favourites side by side; the feel they pick is then refined the
 * same way (two more pairs). The example posters are tagged with the
 * feels they suit (style.vibes, see supabase/functions/_shared/design/kit.ts
 * FEELS). Posters for the same kind of event come first when there are
 * enough. */
(function (root) {
  'use strict';

  // The feels to tap, as shown (keys as in FEELS in the kit).
  var FEELS = [
    ['family', 'Playful'],
    ['punk', 'Gritty'],
    ['wine', 'Elegant'],
    ['disco', 'Retro'],
    ['modern', 'Clean'],
    ['fete', 'Cosy'],
    ['techno', 'Neon'],
    ['vintage', 'Vintage'],
  ];
  // Feels close to each other (used when there aren't enough posters with one).
  var NEAR_FEELS = {
    family: ['disco', 'fete'],
    punk: ['techno', 'vintage'],
    wine: ['modern', 'vintage'],
    disco: ['family', 'techno'],
    modern: ['wine', 'techno'],
    fete: ['family', 'vintage'],
    techno: ['punk', 'disco'],
    vintage: ['fete', 'wine'],
  };
  // The kinds of example poster closest to each kind of event.
  var NEAR_KINDS = {
    food_drink: ['food_drink', 'festival', 'market'],
    music: ['gig', 'festival'],
    nightlife: ['gig', 'other', 'festival'],
    comedy: ['comedy', 'theatre'],
    arts_theatre: ['theatre', 'festival'],
    family: ['family', 'community', 'festival'],
    community: ['community', 'family', 'market'],
    market: ['market', 'food_drink', 'community'],
    quiz: ['quiz', 'gig', 'comedy'],
    sport_fitness: ['sport', 'community'],
    classes: ['other', 'community'],
  };
  var DIMS = ['colour', 'style', 'lead', 'amount'];
  var ROUNDS = 5;
  var FEEL_ROUNDS = 3;

  function vibes(e) {
    return (e.style && e.style.vibes) || [];
  }
  function has(e, k) {
    return vibes(e).indexOf(k) >= 0;
  }

  /** A new go: list of examples; opts { feel: a FEELS key or '', category, random }. */
  function start(list, opts) {
    opts = opts || {};
    return {
      list: list,
      feel: opts.feel || '',
      asked: Boolean(opts.feel),
      near: NEAR_KINDS[opts.category || ''] || [],
      rnd: opts.random || Math.random,
      round: 0,
      dim: '',
      shown: {},
      liked: {},
      // Not sure: the feel each poster in a set stands for, the feels in
      // the two sets of four, and the feel picked from each.
      stands: {},
      groups: shuffle(
        FEELS.map(function (f) {
          return f[0];
        }),
        opts.random || Math.random,
      ),
      favourites: [],
      chosen: [],
      passed: [],
    };
  }
  function shuffle(arr, rnd) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(rnd() * (i + 1));
      var t = a[i];
      a[i] = a[j];
      a[j] = t;
    }
    return a;
  }

  function anyOf(s, arr) {
    return arr[Math.floor(s.rnd() * Math.min(arr.length, 8))];
  }
  /** Posters for the same kind of event first, when there are enough of them. */
  function nearFirst(s, arr) {
    var close = arr.filter(function (e) {
      return s.near.indexOf(e.kind) >= 0;
    });
    return close.length >= 4 ? close : arr;
  }

  /** One poster standing for a feel: its main feel first, then any with it. */
  function standFor(s, pool, k) {
    var main = nearFirst(
      s,
      pool.filter(function (e) {
        return vibes(e)[0] === k;
      }),
    );
    if (!main.length)
      main = pool.filter(function (e) {
        return has(e, k);
      });
    if (!main.length) return null;
    var e = anyOf(s, main);
    s.stands[e.id] = k;
    return e;
  }

  /** The next posters to show: two, or four (one per feel) at the start when they're not sure. */
  function next(s) {
    var pool = s.list.filter(function (e) {
      return !s.shown[e.id];
    });
    var out;
    if (!s.feel && s.round < 2) {
      // Not sure: four posters, a different feel each.
      s.dim = 'feel';
      out = [];
      s.groups.slice(s.round * 4, s.round * 4 + 4).forEach(function (k) {
        var e = standFor(
          s,
          pool.filter(function (x) {
            return out.indexOf(x) < 0;
          }),
          k,
        );
        if (e) out.push(e);
      });
    } else if (!s.feel && s.round === 2) {
      // Their two favourite feels, side by side (new posters).
      s.dim = 'feel';
      out = [];
      s.favourites.forEach(function (k) {
        var e = standFor(
          s,
          pool.filter(function (x) {
            return out.indexOf(x) < 0;
          }),
          k,
        );
        if (e) out.push(e);
      });
    } else {
      // A feel: posters with it (or a close one), differing in one way.
      var dim = DIMS[s.round % DIMS.length];
      s.dim = dim;
      var inFeel = pool.filter(function (e) {
        return has(e, s.feel);
      });
      if (inFeel.length < 2)
        inFeel = pool.filter(function (e) {
          return (
            has(e, s.feel) ||
            (NEAR_FEELS[s.feel] || []).some(function (k) {
              return has(e, k);
            })
          );
        });
      if (inFeel.length < 2) inFeel = pool;
      var fits = function (e) {
        return Object.keys(s.liked).every(function (k) {
          return k === dim || !e.style[k] || e.style[k] === s.liked[k];
        });
      };
      var near = nearFirst(s, inFeel);
      var a = anyOf(s, near.filter(fits).length ? near.filter(fits) : near);
      var other = inFeel.filter(function (e) {
        return e.id !== a.id && e.style[dim] && e.style[dim] !== a.style[dim];
      });
      if (!other.length)
        other = inFeel.filter(function (e) {
          return e.id !== a.id;
        });
      if (!other.length)
        other = pool.filter(function (e) {
          return e.id !== a.id;
        });
      out = [a, anyOf(s, other.filter(fits).length ? other.filter(fits) : other)];
    }
    // Too few posters with those feels: any two they haven't seen.
    if (out.length < 2) out = shuffle(pool, s.rnd).slice(0, 2);
    out.forEach(function (e) {
      s.shown[e.id] = true;
    });
    return shuffle(out, s.rnd);
  }

  /** They tapped win over the others shown: true when that was the last. */
  function pick(s, win, others) {
    others = Array.isArray(others) ? others : [others];
    s.chosen.push(win.id);
    others.forEach(function (e) {
      if (e && e.id !== win.id) s.passed.push(e.id);
    });
    var lose = others.filter(function (e) {
      return e && e.id !== win.id;
    })[0];
    if (s.dim === 'feel') {
      var k = s.stands[win.id] || vibes(win)[0] || '';
      if (s.round < 2) {
        if (k) s.favourites.push(k);
      } else s.feel = k || s.favourites[0] || '';
    } else if (lose && win.style[s.dim] && win.style[s.dim] !== lose.style[s.dim]) s.liked[s.dim] = win.style[s.dim];
    s.round++;
    // Not sure, and only one favourite: that's their feel.
    if (!s.feel && s.round === 2 && s.favourites.length < 2) s.feel = s.favourites[0] || '';
    if (!s.feel && s.round >= FEEL_ROUNDS) s.feel = s.favourites[0] || '';
    return s.round >= ROUNDS;
  }

  var api = { FEELS: FEELS, NEAR_FEELS: NEAR_FEELS, NEAR_KINDS: NEAR_KINDS, ROUNDS: ROUNDS, start: start, next: next, pick: pick };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.DayliTaste = api;
})(this);
