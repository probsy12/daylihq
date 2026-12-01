/* Dayli: the ticket scanner at the door, for the organiser in HQ (tickets.js)
 * and for helpers with a door link (/door/). Plain browser JavaScript, no build.
 *
 * Scans with the camera (BarcodeDetector, or jsQR) or a typed code. The guest
 * list is kept on the phone, so scanning carries on without signal: a ticket
 * is checked against the list and marked in, and the scan is sent when the
 * signal's back (with the time it was scanned). Shows how many are in.
 *
 * DayliDoor.mount(root, api, opts) → { stop() }
 *   api.list()        → Promise<{ tickets: [{c, s, n, t, at}], checked, total }>
 *   api.check(code)   → Promise<{ result, name, type, at }>
 *   api.sync(scans)   → Promise<{ results: [{code, result, name, at, scanned_at}], checked, total }>
 *   opts.key          where the list is kept on this phone (one per event)
 *   opts.jsqr         where vendor/jsQR.js is (when there's no BarcodeDetector)
 *   opts.esc, opts.toast
 */
window.DayliDoor = (function () {
  'use strict';

  var RESULTS = {
    ok: ['ok', '✓ Valid: welcome in'],
    used: ['bad', 'Already checked in'],
    refunded: ['bad', 'Refunded: not valid'],
    wrong_event: ['bad', 'This ticket is for another event'],
    not_found: ['bad', 'No ticket with that code'],
    not_listed: ['bad', 'Not on the saved guest list'],
  };

  function read(key) {
    try {
      return JSON.parse(localStorage.getItem(key) || 'null');
    } catch (e) {
      return null;
    }
  }
  function write(key, v) {
    try {
      localStorage.setItem(key, JSON.stringify(v));
    } catch (e) {
      /* full or private mode: still works while the page is open */
    }
  }
  function offline(err) {
    var m = String((err && (err.message || err.name)) || err || '');
    return navigator.onLine === false || /fetch|network|load failed|timed? ?out|abort/i.test(m);
  }
  function hhmm(iso) {
    var d = iso ? new Date(iso) : null;
    return d && !isNaN(d) ? d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '';
  }

  function mount(root, api, opts) {
    var esc = opts.esc;
    var toast = opts.toast || function () {};
    var key = 'dayli-door-' + opts.key;
    // { tickets: {CODE: {s, n, t, at}}, at, checked, total, queue: [{code, at}] }
    var store = read(key) || { tickets: {}, at: null, checked: 0, total: 0, queue: [] };
    store.queue = store.queue || [];
    var stream = null;
    var timer = null;
    var busy = false;
    var last = '';
    var stopped = false;

    root.innerHTML =
      '<div class="door-top"><div class="door-count"><b data-in>0</b> <span>of <span data-total>0</span> in</span></div><span class="door-net" data-net></span></div>' +
      '<div class="door-bar"><i data-bar></i></div>' +
      '<div class="ci-result" data-result>Scan a ticket’s code, or type it.</div>' +
      '<form class="row door-type" data-form><input type="text" name="code" placeholder="Ticket code" autocomplete="off" autocapitalize="characters" /><button class="btn primary" type="submit">Check</button></form>' +
      '<button class="btn block door-cam" type="button" data-camera>Scan with the camera</button>' +
      '<video playsinline muted data-video class="door-video" hidden></video>' +
      '<p class="muted small door-saved" data-saved></p>';
    var $ = function (s) {
      return root.querySelector(s);
    };

    function save() {
      write(key, store);
    }
    function counts() {
      var codes = Object.keys(store.tickets);
      if (codes.length) {
        store.total = codes.filter(function (c) {
          return store.tickets[c].s !== 'refunded';
        }).length;
        store.checked = codes.filter(function (c) {
          return store.tickets[c].s === 'used';
        }).length;
      }
      $('[data-in]').textContent = store.checked || 0;
      $('[data-total]').textContent = store.total || 0;
      $('[data-bar]').style.width = store.total ? Math.min(100, Math.round((100 * store.checked) / store.total)) + '%' : '0';
      var waiting = store.queue.length;
      var net = $('[data-net]');
      var off = navigator.onLine === false;
      net.className = 'door-net ' + (off ? 'off' : waiting ? 'wait' : 'on');
      net.textContent = off ? (waiting ? 'Offline · ' + waiting + ' to send' : 'Offline') : waiting ? waiting + ' to send' : 'Online';
      $('[data-saved]').textContent = store.at
        ? 'Guest list saved on this phone at ' + hhmm(store.at) + ', so scanning works without signal.'
        : 'The guest list will be saved on this phone so scanning works without signal.';
    }
    function show(r, code, local) {
      var m = RESULTS[r.result] || ['bad', 'Couldn’t check that'];
      var who = r.name ? esc(r.name) + (r.type ? ' · ' + esc(r.type) : '') : '';
      var extra = r.result === 'used' && r.at ? (who ? ' · ' : '') + 'at ' + hhmm(r.at) : r.result === 'not_found' || r.result === 'not_listed' ? esc(code) : '';
      var box = $('[data-result]');
      box.className = 'ci-result ' + m[0];
      box.innerHTML =
        '<b>' + m[1] + '</b>' +
        (who || extra ? '<div class="small">' + who + extra + '</div>' : '') +
        (local ? '<div class="small door-local">' + (r.result === 'ok' ? 'Checked offline: it’ll be sent when there’s signal.' : r.result === 'not_listed' ? 'Bought since the list was saved, or for another event: check it when there’s signal.' : 'From the saved guest list.') + '</div>' : '');
      if (navigator.vibrate) navigator.vibrate(m[0] === 'ok' ? 80 : [60, 60, 60]);
    }
    // The guest list, kept on the phone.
    function refresh() {
      return api.list().then(function (d) {
        if (stopped || !d) return;
        var t = {};
        (d.tickets || []).forEach(function (x) {
          t[String(x.c).toUpperCase()] = { s: x.s, n: x.n || '', t: x.t || '', at: x.at || null };
        });
        // Scans still to send stay "in" here.
        store.queue.forEach(function (q) {
          if (t[q.code] && t[q.code].s === 'valid') t[q.code].s = 'used';
        });
        store.tickets = t;
        store.at = d.at || new Date().toISOString();
        save();
        counts();
      });
    }
    // Scans made without signal, sent now (one send at a time).
    var syncing = null;
    function sync() {
      if (syncing) return syncing;
      if (!store.queue.length || navigator.onLine === false) return Promise.resolve();
      var sending = store.queue.slice();
      syncing = api.sync(sending).then(function (d) {
        store.queue = store.queue.slice(sending.length);
        var clash = ((d && d.results) || []).filter(function (r) {
          return r.result === 'used' && r.at && r.scanned_at && new Date(r.at) < new Date(r.scanned_at) - 1000;
        });
        if (clash.length)
          toast(
            clash.length === 1
              ? 'One ticket you let in offline had already been checked in at another door (' + (clash[0].name || clash[0].code) + ').'
              : clash.length + ' tickets you let in offline had already been checked in at another door.',
          );
        save();
        counts();
      });
      syncing.then(
        function () {
          syncing = null;
        },
        function () {
          syncing = null;
        },
      );
      return syncing;
    }
    function tick() {
      if (stopped || navigator.onLine === false) return counts();
      sync()
        .then(refresh)
        .catch(function () {
          counts();
        });
    }

    function checkLocal(code) {
      var t = store.tickets[code];
      if (!t) return show({ result: 'not_listed' }, code, true);
      if (t.s === 'refunded') return show({ result: 'refunded', name: t.n, type: t.t }, code, true);
      if (t.s === 'used') return show({ result: 'used', name: t.n, type: t.t, at: t.at }, code, true);
      t.s = 'used';
      t.at = new Date().toISOString();
      store.queue.push({ code: code, at: t.at });
      save();
      counts();
      show({ result: 'ok', name: t.n, type: t.t }, code, true);
    }
    function check(code) {
      code = String(code || '')
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, '');
      if (!code || busy) return;
      if (navigator.onLine === false) return checkLocal(code);
      busy = true;
      api
        .check(code)
        .then(
          function (r) {
            var t = store.tickets[code];
            if (t && (r.result === 'ok' || r.result === 'used')) {
              t.s = 'used';
              t.at = t.at || r.at || new Date().toISOString();
            }
            if (r.result === 'ok' && !t) store.checked = (store.checked || 0) + 1;
            save();
            counts();
            show(r, code, false);
          },
          function (err) {
            if (offline(err)) return checkLocal(code);
            toast(String((err && err.message) || 'Couldn’t check that'));
          },
        )
        .then(function () {
          busy = false;
        });
    }

    $('[data-form]').onsubmit = function (e) {
      e.preventDefault();
      check(this.code.value);
      this.code.value = '';
    };
    $('[data-camera]').onclick = function () {
      var video = $('[data-video]');
      var btn = this;
      navigator.mediaDevices
        .getUserMedia({ video: { facingMode: 'environment' } })
        .then(function (s) {
          stream = s;
          video.srcObject = s;
          video.hidden = false;
          btn.hidden = true;
          return video.play();
        })
        .then(function () {
          return 'BarcodeDetector' in window ? new window.BarcodeDetector({ formats: ['qr_code'] }) : loadJsQr(opts.jsqr);
        })
        .then(function (detector) {
          var canvas = document.createElement('canvas');
          var g = canvas.getContext('2d', { willReadFrequently: true });
          (function look() {
            if (!stream || stopped || !document.body.contains(video)) return stopCamera();
            var found;
            if (detector && detector.detect) {
              found = detector.detect(video).then(function (codes) {
                return codes[0] && codes[0].rawValue;
              });
            } else {
              canvas.width = video.videoWidth;
              canvas.height = video.videoHeight;
              g.drawImage(video, 0, 0);
              var img = g.getImageData(0, 0, canvas.width, canvas.height);
              var r = window.jsQR(img.data, img.width, img.height);
              found = Promise.resolve(r && r.data);
            }
            found.then(
              function (code) {
                // The same code in front of the camera counts once.
                if (code && code !== last) {
                  last = code;
                  check(code);
                  setTimeout(function () {
                    last = '';
                  }, 3000);
                }
                setTimeout(look, 250);
              },
              function () {
                setTimeout(look, 500);
              },
            );
          })();
        })
        .catch(function () {
          toast('The camera isn’t available. Type the code instead.');
        });
    };
    function stopCamera() {
      if (stream) {
        stream.getTracks().forEach(function (t) {
          t.stop();
        });
        stream = null;
      }
    }
    var onOnline = function () {
      tick();
    };
    var onOffline = function () {
      counts();
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    counts();
    tick();
    timer = setInterval(tick, 30000);

    return {
      stop: function () {
        stopped = true;
        stopCamera();
        clearInterval(timer);
        window.removeEventListener('online', onOnline);
        window.removeEventListener('offline', onOffline);
      },
    };
  }

  function loadJsQr(src) {
    if (window.jsQR) return Promise.resolve(null);
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = src || 'vendor/jsQR.js';
      s.onload = function () {
        resolve(null);
      };
      s.onerror = reject;
      document.head.appendChild(s);
    });
  }

  return { mount: mount };
})();
