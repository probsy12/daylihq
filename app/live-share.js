/* Dayli: "Your event is live". Pops up the moment an event is published (from
 * the event form, the Events list or the tickets step), and again from Share
 * on a published event. The link with ways to send it, a QR code for posters,
 * and where people find the event in the Dayli app. Plain browser JavaScript.
 *
 * DayliLive.show(ev, opts)
 *   ev     { title, slug, venue_name, starts_at, ends_at, timezone }
 *   opts   { site, esc, toast, copyText, when(ev), fresh, next }
 *          fresh: just published (otherwise opened again from Share)
 *          next: [{ href, title, sub }] next steps, shown instead of where
 *                people find it when just published
 */
window.DayliLive = (function () {
  'use strict';

  var ICON = {
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>',
    follow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="9" cy="8" r="3.5"/><path d="M3 20c0-3.5 3-5.5 6-5.5s6 2 6 5.5M17 8v6M14 11h6"/></svg>',
    ticket: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 8h16v3a2 2 0 000 4v3H4v-3a2 2 0 000-4z"/></svg>',
    web: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 010 18M12 3a14 14 0 000 18"/></svg>',
  };

  function qrUrl(link, cell) {
    if (!window.qrcode) return '';
    try {
      var q = window.qrcode(0, 'M');
      q.addData(link);
      q.make();
      return q.createDataURL(cell, cell > 4 ? 4 : 1);
    } catch (e) {
      return '';
    }
  }

  // A big, sharp PNG for printing: 16px a square, with a white border.
  function qrPng(link) {
    if (!window.qrcode) return '';
    try {
      var q = window.qrcode(0, 'M');
      q.addData(link);
      q.make();
      var n = q.getModuleCount();
      var cell = 16;
      var pad = 4 * cell;
      var c = document.createElement('canvas');
      c.width = c.height = n * cell + 2 * pad;
      var g = c.getContext('2d');
      g.fillStyle = '#fff';
      g.fillRect(0, 0, c.width, c.height);
      g.fillStyle = '#000';
      for (var r = 0; r < n; r++) for (var k = 0; k < n; k++) if (q.isDark(r, k)) g.fillRect(pad + k * cell, pad + r * cell, cell, cell);
      return c.toDataURL('image/png');
    } catch (e) {
      return '';
    }
  }

  function step(icon, title, text, path, esc) {
    return (
      '<div class="lv-step"><span class="lv-ic">' + icon + '</span><span><b>' + esc(title) + '</b><small>' + esc(text) + '</small>' +
      (path ? '<span class="lv-path">' + esc(path) + '</span>' : '') +
      '</span></div>'
    );
  }

  function show(ev, opts) {
    var esc = opts.esc;
    var toast = opts.toast || function () {};
    var link = opts.site + '/e/' + ev.slug;
    var shown = link.replace(/^https?:\/\//, '');
    var when = opts.when ? opts.when(ev) : '';
    var qr = qrUrl(link, 4);
    var canShare = !!navigator.share;
    var text = (ev.title || 'Our event') + ': ' + link;

    var old = document.querySelector('.lv-wrap');
    if (old) old.remove();
    var box = document.createElement('div');
    box.className = 'lv-wrap';
    box.innerHTML =
      '<div class="lv-dim"></div><div class="lv-modal" role="dialog" aria-modal="true" aria-labelledby="lv-h" tabindex="-1"><div class="lv-cols"><div class="lv-share">' +
      '<span class="lv-ok">✓ Published</span><h2 id="lv-h">' + (opts.fresh ? 'Your event is live' : 'Share your event') + '</h2>' +
      '<p class="lv-sub">' + esc([ev.title, when].filter(Boolean).join(' · ')) + '</p>' +
      '<div class="lv-url"><code>' + esc(shown) + '</code></div>' +
      '<div class="lv-acts' + (canShare ? '' : ' lv-odd') + '">' +
      '<a class="btn lv-wa" href="https://wa.me/?text=' + encodeURIComponent(text) + '" target="_blank" rel="noopener">WhatsApp</a>' +
      '<button type="button" class="btn" data-lv="copy">Copy link</button>' +
      (canShare ? '<button type="button" class="btn" data-lv="share">Share…</button>' : '') +
      '<a class="btn" href="' + esc(link) + '" target="_blank" rel="noopener">Open the page</a>' +
      '</div>' +
      (qr
        ? '<div class="lv-qr"><img src="' + qr + '" alt="QR code for the event page" /><div><b>QR code for posters and flyers</b><small>Scans straight to the event page. <button type="button" class="linkish" data-lv="qr">Download</button></small></div></div>'
        : '') +
      '</div><div class="lv-where">' +
      (opts.fresh && opts.next && opts.next.length
        ? '<h3>What happens now</h3><p>It’s on Dayli now. People nearby see it in the app, and the link works for anyone, app or not.</p><div class="lv-next">' +
          opts.next
            .map(function (n) {
              return '<a class="btn lv-nx" href="' + esc(n.href) + '"><b>' + esc(n.title) + '</b><span>' + esc(n.sub) + '</span></a>';
            })
            .join('') +
          '</div>'
        : '<h3>Where people find it in the Dayli app</h3><p>It’s on Dayli now: no need to do anything else.</p>' +
      step(ICON.search, 'Discover', (ev.venue_name ? 'People near ' + ev.venue_name : 'People nearby') + ' see it, and anyone can search for it by name.', 'Events tab › Discover', esc) +
      step(ICON.follow, 'Following', 'People who follow you see it with your other events.', 'Events tab › Following', esc) +
      step(ICON.ticket, 'Your tickets and calendar', 'Once someone says they’re going or buys a ticket, it’s on their calendar and in Your tickets.', 'Events tab › Your tickets', esc) +
      step(ICON.web, 'Without the app', 'The link above opens the event page for anyone, and they can buy tickets there too.', '', esc)) +
      '</div></div><button type="button" class="btn primary lv-done" data-lv="done">Done</button></div>';
    document.body.appendChild(box);

    function close() {
      box.remove();
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('hashchange', close);
    }
    function onKey(e) {
      if (e.key === 'Escape') close();
    }
    document.addEventListener('keydown', onKey);
    // Moving to another screen closes it (it's about this moment).
    setTimeout(function () {
      if (document.body.contains(box)) window.addEventListener('hashchange', close);
    }, 0);
    box.querySelector('.lv-dim').onclick = close;
    box.querySelector('[data-lv="done"]').onclick = close;
    box.querySelector('[data-lv="copy"]').onclick = function () {
      if (opts.copyText) return opts.copyText(link);
      toast(link);
    };
    var share = box.querySelector('[data-lv="share"]');
    if (share)
      share.onclick = function () {
        navigator.share({ title: ev.title || 'Event', url: link }).catch(function () {
          /* closed the share sheet */
        });
      };
    var dl = box.querySelector('[data-lv="qr"]');
    if (dl)
      dl.onclick = function () {
        var a = document.createElement('a');
        a.href = qrPng(link) || qrUrl(link, 16);
        a.download = (ev.slug || 'event') + '-qr.png';
        document.body.appendChild(a);
        a.click();
        a.remove();
      };
    // Opens at the top (the link first), with the keyboard inside the popup.
    var modal = box.querySelector('.lv-modal');
    modal.focus({ preventScroll: true });
    modal.scrollTop = 0;
    return { close: close };
  }

  return { show: show };
})();
