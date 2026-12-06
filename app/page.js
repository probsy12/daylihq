/* Dayli HQ: Your page.
 *   #/page   the organiser's public page at daylicalendar.co.uk/v/<address>:
 *            cover photo, gallery, what they are, where to find them. Their
 *            upcoming events show on it by themselves.
 * Reads my_page() and saves with page_save(p)
 * (supabase/migrations/20270104000100_pages.sql). Photos go in the public
 * hero bucket under the organiser's own folder: <uid>/page/…
 * Opened from hq.js, which hands over the helpers. Plain browser JavaScript. */
window.DayliPage = function (ctx) {
  'use strict';
  var esc = ctx.esc;
  var $ = ctx.$;
  var $$ = ctx.$$;

  var KINDS = [
    'Pub',
    'Bar',
    'Music venue',
    'Jazz club',
    'Theatre',
    'Comedy club',
    'Museum',
    'Gallery',
    'Café',
    'Community hall',
    'Church',
    'Market',
    'Sports club',
    'Promoter',
    'Festival',
  ];
  var MAX_PHOTOS = 12;
  var SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
  var SLUG_RULE = 'Use lowercase letters, numbers and hyphens, 3 to 80 characters, like the-old-crown.';

  function head(pg) {
    var address = pg ? ctx.SITE.replace(/^https?:\/\//, '') + '/v/' + pg.slug : '';
    return (
      '<div class="page-head"><div><h1>Your page</h1><p class="muted">' +
      (pg
        ? 'This is your public page at <b class="yp-url" id="yp-url">' + esc(address) + '</b>. Your upcoming events show on it automatically.'
        : 'Your own page on Dayli, with your photos, what you are and everything you have coming up.') +
      '</p></div>' +
      (pg
        ? '<div class="controls"><a class="btn" id="yp-view" target="_blank" rel="noopener" href="' +
          esc(ctx.SITE + '/v/' + pg.slug) +
          '">View live page</a><button type="button" class="btn" id="yp-copy">Copy link</button></div>'
        : '') +
      '</div>'
    );
  }

  // In a venue's onboarding (#/venue/page): step 1 of 3, with Back and
  // "Save and next" instead of the usual header and Save button.
  function onboardHead(pg, ob) {
    var address = ctx.SITE.replace(/^https?:\/\//, '') + '/v/' + pg.slug;
    return (
      '<div class="page-head"><div><h1>Your page</h1><p class="muted">We’ve filled this in from what’s public. Change anything, add your own photos, then save. It’s your public page at <b class="yp-url" id="yp-url">' +
      esc(address) +
      '</b>.</p></div><div class="controls"><a class="btn" id="yp-view" target="_blank" rel="noopener" href="' +
      esc(ctx.SITE + '/v/' + pg.slug) +
      '">View live page</a><button type="button" class="btn" id="yp-copy">Copy link</button></div></div>'
    );
  }

  function screen(opts) {
    var ob = (opts && opts.onboard) || null;
    ctx.loading();
    ctx.rpc('my_page').then(
      function (pg) {
        if (!pg) {
          ctx.render(
            head(null) +
              '<div class="card empty"><h2>Set up your profile first</h2><p class="muted">Your page is made from your organiser profile. Add your name there and come back.</p><a class="btn primary" href="#/profile">Set up your profile</a></div>',
          );
          return;
        }
        draw(pg, ob);
      },
      function (err) {
        ctx.render(head(null) + ctx.notice('error', esc(ctx.friendly(err))) + '<button class="btn" id="yp-retry">Try again</button>');
        $('#yp-retry').onclick = function () {
          screen(opts);
        };
      },
    );
  }

  function initials(name) {
    return String(name || '?')
      .split(/\s+/)
      .map(function (w) {
        return w.charAt(0);
      })
      .join('')
      .slice(0, 2)
      .toUpperCase();
  }
  function day(iso, tz) {
    return new Date(iso).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: tz }).replace(',', '');
  }
  function clock(iso, tz) {
    return new Date(iso)
      .toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: tz })
      .replace(':00', '')
      .replace(/\s/g, '')
      .toLowerCase();
  }
  function price(ev) {
    if (ev.is_free) return 'Free';
    if (ev.price_from_pence == null) return ev.ticketing === 'dayli' ? 'Tickets' : '';
    var p = ev.price_from_pence / 100;
    return '£' + (p % 1 ? p.toFixed(2) : String(p));
  }
  function when(ev) {
    var tz = ev.timezone || 'Europe/London';
    try {
      return [day(ev.starts_at, tz), clock(ev.starts_at, tz), price(ev)].filter(Boolean).join(' · ');
    } catch (e) {
      return '';
    }
  }
  // What they typed, as it is saved.
  function webAddress(v) {
    v = String(v || '').trim();
    return v && !/^https?:\/\//i.test(v) ? 'https://' + v : v;
  }
  // A web address as its box shows it: without the https:// everyone leaves off.
  function shortWeb(v) {
    return String(v || '').replace(/^https:\/\//i, '');
  }
  function tidySlug(v) {
    return String(v || '')
      .trim()
      .toLowerCase()
      .replace(/[\s_]+/g, '-');
  }

  function draw(pg, ob) {
    // What is saved now, to tell what has changed.
    var saved = snapshot(pg);
    // The photos as they stand: { path } once saved, { file, url } when just chosen.
    var cover = pg.cover_path ? { path: pg.cover_path } : null;
    var gallery = (pg.gallery || []).map(function (p) {
      return { path: p };
    });
    var logoPath = pg.logo_path || null;
    var busy = false;

    function snapshot(p) {
      return {
        slug: p.slug || '',
        name: p.name || '',
        bio: p.bio || '',
        website: p.website || '',
        instagram: p.instagram || '',
        kind: p.kind || '',
        area: p.area || '',
        address: p.address || '',
        notes: p.notes || '',
        hidden: !!p.hidden,
        cover_path: p.cover_path || null,
        gallery: (p.gallery || []).slice(),
        event_cover: p.event_cover || null,
        events: p.events || [],
      };
    }
    var field = function (label, input, hint) {
      return '<label class="field"><span>' + label + '</span>' + input + (hint ? '<div class="hint">' + hint + '</div>' : '') + '</label>';
    };
    var text = function (name, value, max, placeholder, type) {
      return (
        '<input type="' +
        (type || 'text') +
        '" name="' +
        name +
        '" maxlength="' +
        max +
        '" placeholder="' +
        esc(placeholder || '') +
        '" value="' +
        esc(value) +
        '" />'
      );
    };

    ctx.render(
      (ob ? ob.top + '<div class="hq-wrap hq-left vw vw-wide">' : '') +
        '<div class="yp' +
        (ob ? ' yp-onboard' : '') +
        '">' +
        (ob ? onboardHead(pg, ob) : head(pg)) +
        '<div id="yp-hidden-note">' +
        (pg.hidden ? ctx.notice('warn', 'Your page is hidden at the moment. Nobody else can see it until you untick “Hide my page for now” and save.') : '') +
        '</div>' +
        '<form id="yp-form" class="yp-cols" novalidate><div class="yp-main">' +
        // Photos
        '<div class="card"><h3>Photos</h3>' +
        '<div class="field-label">Cover photo</div>' +
        '<div class="yp-cover" id="yp-cover"><span class="yp-cover-note" id="yp-cover-note"></span><div class="ef-photo-btns"><button type="button" class="ef-pbtn" id="yp-cover-remove" hidden>Remove</button>' +
        '<label class="ef-pbtn"><span id="yp-cover-label">Add a cover photo</span><input type="file" id="yp-cover-file" accept="image/*" hidden /></label></div></div>' +
        '<div class="hint yp-gap">Wide photo, at least 1600 × 600. Use your own photos only.</div>' +
        '<div class="field-label">Logo</div>' +
        '<div class="yp-logo-row"><span class="yp-logo" id="yp-logo"></span><label class="btn small">Change<input type="file" id="yp-logo-file" accept="image/png,image/jpeg,image/webp" hidden /></label>' +
        '<span class="hint">Square works best. It saves as soon as you choose it.</span></div>' +
        '<div class="field-label yp-gal-label">Gallery (up to ' +
        MAX_PHOTOS +
        ') <span class="yp-count" id="yp-gal-count"></span></div>' +
        '<div class="yp-gal" id="yp-gal"></div>' +
        '<input type="file" id="yp-gal-file" accept="image/*" multiple hidden />' +
        '</div>' +
        // About
        '<div class="card"><h3>About</h3>' +
        field('Page name', text('name', saved.name, 80, 'You, your venue or your group')) +
        '<div class="two yp-two">' +
        field('Type', '<input type="text" name="kind" maxlength="40" list="yp-kinds" placeholder="e.g. Jazz club" value="' + esc(saved.kind) + '" />') +
        field('Area', text('area', saved.area, 80, 'e.g. Dalston, London')) +
        '</div><datalist id="yp-kinds">' +
        KINDS.map(function (k) {
          return '<option value="' + esc(k) + '"></option>';
        }).join('') +
        '</datalist>' +
        '<label class="field"><span>Bio' +
        (pg.bio_by_dayli ? ' <span class="vw-tag" id="yp-bio-tag">Written by Dayli</span>' : '') +
        '</span><textarea name="bio" maxlength="1000" placeholder="Who you are and what people can expect.">' +
        esc(saved.bio) +
        '</textarea>' +
        (pg.bio_by_dayli ? '<div class="hint" id="yp-bio-draft">We wrote this from what’s public about you. Edit it to make it yours.</div>' : '') +
        '<div class="hint" id="yp-bio-count"></div></label>' +
        '</div>' +
        // Find us
        '<div class="card"><h3>Find us</h3>' +
        field('Address', text('address', saved.address, 200, 'Street, town and postcode')) +
        field('Opening and access notes', text('notes', saved.notes, 300, 'e.g. Doors usually 7:30pm. Step-free via the lift.')) +
        '<div class="two yp-two">' +
        field('Website', '<input type="text" name="website" maxlength="200" inputmode="url" autocapitalize="none" placeholder="yourwebsite.co.uk" value="' + esc(shortWeb(saved.website)) + '" />') +
        field('Instagram', text('instagram', saved.instagram ? '@' + saved.instagram : '', 60, '@yourname')) +
        '</div>' +
        '<label class="field"><span>Page address</span><div class="yp-slug"><span class="yp-slug-pre">' +
        esc(ctx.SITE.replace(/^https?:\/\//, '')) +
        '/v/</span><input type="text" name="slug" maxlength="80" autocapitalize="none" autocomplete="off" spellcheck="false" value="' +
        esc(saved.slug) +
        '" /></div></label>' +
        '<div class="hint yp-slug-hint" id="yp-slug-hint"></div>' +
        '<label class="switch yp-switch"><input type="checkbox" name="hidden"' +
        (saved.hidden ? ' checked' : '') +
        ' /> Hide my page for now</label>' +
        '<div class="hint">While it’s hidden nobody else can open your page. Your events stay listed on Dayli as usual.</div>' +
        '</div>' +
        '<div class="notice error" id="yp-err" hidden></div>' +
        '<div class="actions yp-actions">' +
        (ob
          ? '<a class="btn" href="' + esc(ob.back) + '">Back</a><button class="btn primary" type="submit" id="yp-save">Save and next</button>'
          : '<button class="btn primary" type="submit" id="yp-save" disabled>Save changes</button>') +
        '<button type="button" class="btn yp-see" id="yp-see">See the preview</button>' +
        '<span class="hint" id="yp-state"></span></div>' +
        '<p class="hint">Changes show on your page within about half an hour.</p>' +
        '</div>' +
        // Live preview
        '<aside class="yp-side" id="yp-side"><div class="field-label">Live preview</div><div class="yp-phone"><div class="yp-in">' +
        '<div class="yp-pv-cover" id="pv-cover"></div>' +
        '<div class="yp-pv-name" id="pv-name"></div><div class="muted" id="pv-sub"></div>' +
        '<div class="yp-pv-btns"><span class="btn small primary">Follow</span><span class="btn small">Share</span></div>' +
        '<div class="yp-pv-h">Coming up</div><div class="yp-pv-list" id="pv-events"></div>' +
        '<div class="yp-pv-h" id="pv-about-h">About</div><div id="pv-bio"></div>' +
        '</div></div></aside></form></div>' +
        (ob ? '</div>' : ''),
      !!ob,
    );
    if (ob) document.body.classList.add('hq-bare');

    var form = $('#yp-form');
    var err = $('#yp-err');
    var v = function (name) {
      return $('[name=' + name + ']', form).value.trim();
    };
    function fail(message) {
      err.hidden = false;
      err.textContent = message;
      err.scrollIntoView({ block: 'center' });
    }
    function picture(item) {
      return item ? item.url || ctx.coverUrl(item.path) : '';
    }

    // --- what has changed --------------------------------------------------------
    function changes() {
      var c = {};
      var name = v('name');
      if (name && name !== saved.name) c.name = name;
      if (v('bio') !== saved.bio) c.bio = v('bio') || null;
      var site = webAddress(v('website'));
      if (site !== saved.website) c.website = site || null;
      var ig = v('instagram').replace(/^@/, '');
      if (ig !== saved.instagram) c.instagram = ig || null;
      ['kind', 'area', 'address', 'notes'].forEach(function (k) {
        if (v(k) !== saved[k]) c[k] = v(k) || null;
      });
      var slug = tidySlug(v('slug'));
      if (slug !== saved.slug) c.slug = slug;
      var hidden = $('[name=hidden]', form).checked;
      if (hidden !== saved.hidden) c.hidden = hidden;
      return c;
    }
    function photosChanged() {
      if ((cover ? cover.path || 'new' : null) !== saved.cover_path) return true;
      if (gallery.length !== saved.gallery.length) return true;
      return gallery.some(function (g, i) {
        return g.path !== saved.gallery[i];
      });
    }
    function dirty() {
      return photosChanged() || Object.keys(changes()).length > 0 || !v('name');
    }

    // --- drawing -----------------------------------------------------------------
    function drawCover() {
      var box = $('#yp-cover');
      var shownUrl = picture(cover) || (saved.event_cover ? ctx.coverUrl(saved.event_cover) : '');
      box.style.backgroundImage = shownUrl ? 'url("' + shownUrl + '")' : '';
      box.classList.toggle('empty', !shownUrl);
      $('#yp-cover-note').textContent = cover ? '' : saved.event_cover ? 'For now your page shows a picture from your events' : 'No cover photo yet';
      $('#yp-cover-label').textContent = cover ? 'Change' : 'Add a cover photo';
      $('#yp-cover-remove').hidden = !cover;
    }
    function drawLogo() {
      var el = $('#yp-logo');
      el.style.backgroundImage = logoPath ? 'url("' + ctx.coverUrl(logoPath) + '")' : '';
      el.textContent = logoPath ? '' : initials(v('name') || saved.name);
    }
    function drawGallery() {
      $('#yp-gal').innerHTML =
        gallery
          .map(function (g, i) {
            return (
              '<div class="yp-ph" style="background-image: url(&quot;' +
              esc(picture(g)) +
              '&quot;)"><button type="button" class="yp-x" data-remove="' +
              i +
              '" aria-label="Remove photo ' +
              (i + 1) +
              '">×</button></div>'
            );
          })
          .join('') +
        (gallery.length < MAX_PHOTOS ? '<button type="button" class="yp-add" id="yp-gal-add">+ Add photos</button>' : '');
      $('#yp-gal-count').textContent = gallery.length ? gallery.length + ' of ' + MAX_PHOTOS : '';
      $$('[data-remove]', form).forEach(function (b) {
        b.onclick = function () {
          gallery.splice(Number(b.dataset.remove), 1);
          drawGallery();
          sync();
        };
      });
      var add = $('#yp-gal-add');
      if (add)
        add.onclick = function () {
          $('#yp-gal-file').click();
        };
    }
    function drawPreview() {
      var name = v('name') || 'Your name';
      var bio = v('bio');
      var shownUrl = picture(cover) || (saved.event_cover ? ctx.coverUrl(saved.event_cover) : '');
      var pv = $('#pv-cover');
      pv.style.backgroundImage = shownUrl ? 'url("' + shownUrl + '")' : '';
      pv.classList.toggle('empty', !shownUrl);
      $('#pv-name').textContent = name;
      $('#pv-sub').textContent = [v('kind'), v('area')].filter(Boolean).join(' · ');
      var next = saved.events.slice(0, 3);
      $('#pv-events').innerHTML = next.length
        ? next
            .map(function (ev) {
              return '<div class="yp-pv-ev"><b>' + esc(ev.title) + '</b><span>' + esc(when(ev)) + '</span></div>';
            })
            .join('')
        : '<div class="yp-pv-ev"><span>Your upcoming events will show here once they’re published.</span></div>';
      $('#pv-about-h').hidden = !bio;
      $('#pv-bio').textContent = bio.length > 120 ? bio.slice(0, 120).replace(/\s+\S*$/, '') + '…' : bio;
    }
    function sync() {
      var bio = $('[name=bio]', form).value;
      $('#yp-bio-count').textContent = bio.length ? bio.length.toLocaleString('en-GB') + ' of 1,000 characters' : '';
      var slug = tidySlug(v('slug'));
      $('#yp-slug-hint').textContent =
        slug !== saved.slug
          ? 'Your page will move to ' + ctx.SITE.replace(/^https?:\/\//, '') + '/v/' + slug + '. The old link will stop working.'
          : 'The page address is the end of your link. ' + SLUG_RULE.replace(/, like .*$/, '.');
      if (!logoPath) drawLogo();
      drawPreview();
      var changed = dirty();
      if (!busy) $('#yp-save').disabled = ob ? false : !changed;
      $('#yp-state').textContent = changed ? 'You have changes that aren’t saved yet.' : '';
      // Closing the tab with changes not saved: the browser asks first.
      window.onbeforeunload = changed
        ? function (e) {
            e.preventDefault();
            e.returnValue = '';
            return '';
          }
        : null;
    }
    // Leaving for another screen: nothing to ask about any more.
    window.addEventListener(
      'hashchange',
      function () {
        window.onbeforeunload = null;
      },
      { once: true },
    );

    // --- photos ------------------------------------------------------------------
    function usable(file) {
      if (!/^image\//.test(file.type)) return 'Choose a picture (JPEG, PNG or WebP).';
      // It's shrunk before upload, so a big camera photo is fine.
      if (file.size > 25 * 1024 * 1024) return 'That picture is over 25 MB. Choose a smaller one.';
      return null;
    }
    $('#yp-cover-file').onchange = function () {
      var file = this.files && this.files[0];
      this.value = '';
      if (!file) return;
      var problem = usable(file);
      if (problem) return fail(problem);
      err.hidden = true;
      cover = { file: file, url: URL.createObjectURL(file) };
      drawCover();
      sync();
    };
    $('#yp-cover-remove').onclick = function () {
      cover = null;
      drawCover();
      sync();
    };
    $('#yp-gal-file').onchange = function () {
      var files = Array.prototype.slice.call(this.files || []);
      this.value = '';
      if (!files.length) return;
      err.hidden = true;
      var room = MAX_PHOTOS - gallery.length;
      var problem = null;
      files.slice(0, room).forEach(function (file) {
        var p = usable(file);
        if (p) problem = p;
        else gallery.push({ file: file, url: URL.createObjectURL(file) });
      });
      if (files.length > room) problem = 'The gallery holds ' + MAX_PHOTOS + ' photos, so only the first ' + room + ' were added.';
      drawGallery();
      sync();
      if (problem) fail(problem);
    };
    $('#yp-logo-file').onchange = function () {
      var file = this.files && this.files[0];
      this.value = '';
      if (!file) return;
      err.hidden = true;
      ctx.toast('Uploading your logo…');
      ctx.uploadLogo(file).then(
        function (path) {
          logoPath = path;
          drawLogo();
          ctx.toast('Logo changed.');
        },
        function (ex) {
          fail(ctx.friendly(ex));
        },
      );
    };
    // One photo into the organiser's folder, shrunk first. Resolves its path.
    function upload(file, name, edge) {
      return ctx.shrinkPicture(file, { edge: edge }, 0.85).then(function (blob) {
        var ext = blob ? 'jpg' : (String(file.name || '').split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
        var path = ctx.uid() + '/page/' + name + '.' + ext;
        return ctx.sb.storage
          .from('hero')
          .upload(path, blob || file, { upsert: true, contentType: blob ? 'image/jpeg' : file.type, cacheControl: ctx.coverCache })
          .then(function (res) {
            if (res.error) throw new Error('We couldn’t upload a photo: ' + (res.error.message || 'try again.'));
            return path;
          });
      });
    }
    // Every photo just chosen goes up, one at a time; each then has its path.
    function uploadNew(button) {
      var stamp = Date.now();
      var jobs = [];
      if (cover && cover.file) jobs.push({ item: cover, name: 'cover-' + stamp, edge: 1600 });
      gallery.forEach(function (g, i) {
        if (g.file) jobs.push({ item: g, name: 'g-' + stamp + '-' + i, edge: 1400 });
      });
      return jobs.reduce(function (chain, job, i) {
        return chain.then(function () {
          button.textContent = 'Uploading photo ' + (i + 1) + ' of ' + jobs.length + '…';
          return upload(job.item.file, job.name, job.edge).then(function (path) {
            job.item.path = path;
            delete job.item.file;
          });
        });
      }, Promise.resolve());
    }

    // --- saving ------------------------------------------------------------------
    function explain(ex) {
      var m = String((ex && ex.message) || ex || '');
      if (m.indexOf('slug_taken') !== -1) return 'That address is taken. Try another.';
      if (m.indexOf('bad_slug') !== -1) return 'That page address won’t work. ' + SLUG_RULE;
      if (m.indexOf('bad_path') !== -1) return 'One of the photos couldn’t be used. Take it off, add it again and save.';
      if (m.indexOf('not_found') !== -1) return 'Set up your organiser profile first.';
      return ctx.friendly(ex);
    }
    form.onsubmit = function (e) {
      e.preventDefault();
      if (busy) return;
      err.hidden = true;
      // Onboarding: nothing changed, on to the next step.
      if (ob && !dirty()) {
        window.onbeforeunload = null;
        return ctx.go(ob.next);
      }
      var c = changes();
      if (!v('name')) return fail('Give your page a name.');
      if ('slug' in c && (!SLUG.test(c.slug) || c.slug.length < 3 || c.slug.length > 80)) return fail('That page address won’t work. ' + SLUG_RULE);
      var button = $('#yp-save');
      busy = true;
      ctx.setBusy(button, true, 'Saving…');
      var was = { cover_path: saved.cover_path, gallery: saved.gallery.slice() };
      uploadNew(button)
        .then(function () {
          button.textContent = 'Saving…';
          if (photosChanged()) {
            c.cover_path = cover ? cover.path : null;
            c.gallery = gallery.map(function (g) {
              return g.path;
            });
          }
          // The words that show in public are checked as the profile's are.
          if ('name' in c || 'bio' in c || 'website' in c || 'notes' in c) return ctx.checkLinks([c.name, c.bio, c.website, c.notes], []);
        })
        .then(function () {
          // A new address is found on the map, as an event's is.
          if (!('address' in c)) return;
          if (!c.address) {
            c.lat = null;
            c.lon = null;
            return;
          }
          return ctx.geocode(c.address, v('name')).then(function (found) {
            c.lat = found ? found.lat : null;
            c.lon = found ? found.lon : null;
          });
        })
        .then(function () {
          return ctx.rpc('page_save', { p: c });
        })
        .then(function (fresh) {
          busy = false;
          ctx.setBusy(button, false);
          if (!fresh) throw new Error('not_found');
          // Photos taken off the page are tidied away (only ones from this screen).
          var keep = [fresh.cover_path].concat(fresh.gallery || []);
          var gone = [was.cover_path]
            .concat(was.gallery)
            .filter(function (p) {
              return p && keep.indexOf(p) < 0 && p.indexOf(ctx.uid() + '/page/') === 0;
            });
          if (gone.length)
            ctx.sb.storage
              .from('hero')
              .remove(gone)
              .catch(function () {});
          saved = snapshot(fresh);
          cover = fresh.cover_path ? { path: fresh.cover_path, url: cover && cover.path === fresh.cover_path ? cover.url : null } : null;
          gallery = (fresh.gallery || []).map(function (path) {
            var had = gallery.filter(function (g) {
              return g.path === path;
            })[0];
            return had || { path: path };
          });
          // The organiser's name and words live on their profile: keep HQ's copy in step.
          if (ctx.state.organiser) {
            ctx.state.organiser.name = fresh.name;
            ctx.state.organiser.bio = fresh.bio;
            ctx.state.organiser.website = fresh.website;
            ctx.state.organiser.instagram = fresh.instagram;
          }
          ctx.state.overview = null;
          $('[name=slug]', form).value = saved.slug;
          $('[name=website]', form).value = shortWeb(saved.website);
          $('#yp-url').textContent = ctx.SITE.replace(/^https?:\/\//, '') + '/v/' + saved.slug;
          $('#yp-view').href = ctx.SITE + '/v/' + saved.slug;
          $('#yp-hidden-note').innerHTML = saved.hidden
            ? ctx.notice('warn', 'Your page is hidden at the moment. Nobody else can see it until you untick “Hide my page for now” and save.')
            : '';
          drawCover();
          drawGallery();
          sync();
          ctx.toast('Saved. Changes show on your page within about half an hour.');
          if (ob) {
            window.onbeforeunload = null;
            ctx.go(ob.next);
          }
        })
        .catch(function (ex) {
          busy = false;
          ctx.setBusy(button, false);
          drawGallery();
          drawCover();
          sync();
          fail(explain(ex));
        });
    };

    $('#yp-copy').onclick = function () {
      ctx.copyText(ctx.SITE + '/v/' + saved.slug);
    };
    $('#yp-see').onclick = function () {
      $('#yp-side').scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
    $('[name=slug]', form).addEventListener('blur', function () {
      this.value = tidySlug(this.value);
      sync();
    });
    form.oninput = sync;
    form.onchange = sync;
    drawCover();
    drawLogo();
    drawGallery();
    sync();
  }

  return { screen: screen };
};
