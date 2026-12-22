/* ==========================================================================
   projects.js — the Projects canvas (guide 5.2; Teja, 22.12.2026)
   Draws one clump of pictures per category around the centre, and the plain
   list view, from data/projects.json ("clumps" and "projects").
   Adding a project means editing that file only.
   ========================================================================== */
(function () {
  'use strict';

  var TD = window.TD, C = TD.canvas;
  var bySlug = {};

  TD.projects = {
    init: function () {
      fetch('/data/projects.json', { cache: 'no-cache' })
        .then(function (r) { return r.json(); })
        .then(function (data) {
          data.projects.forEach(function (p) { bySlug[p.slug] = p; });
          draw(data.clumps);
        })
        .catch(function (err) { console.error('[projects] could not load data/projects.json:', err); })
        .then(function () {           // the canvas and menu start even if the file is missing
          if (C.init()) {
            TD.ground.init();
            TD.wayfinding.init();
            TD.listView.init();
            TD.reveal.init();
          }
          TD.hub.init();
        });
    }
  };

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    return e;
  }

  /* Unknown facts are never shown */
  function known(v) { return v && String(v).indexOf('[TO CONFIRM]') < 0 ? String(v) : ''; }
  function facts(p) {
    return [known(p.type), known(p.location), p.status === 'in progress' ? 'In progress' : known(p.year)].filter(Boolean).join(' · ');
  }

  function link(p) {
    var a = el('a');
    a.href = p.page || '#project-' + p.slug;
    a.draggable = false;
    if (!p.page) a.addEventListener('click', function (e) { e.preventDefault(); toast('The page for ' + p.name + ' is coming soon.'); });
    return a;
  }

  function draw(clumps) {
    var world = document.querySelector('.world'), kinds = document.querySelector('.kinds'), list = document.querySelector('#list-view ol');

    clumps.forEach(function (c, i) {
      var no = '0' + (i + 1), s = el('section', 'cluster clump'), seen = {};
      s.id = c.id;
      s.dataset.cluster = '';
      s.dataset.x = c.x; s.dataset.y = c.y; s.dataset.w = c.w;
      if (c.small) { s.dataset.mx = c.small.x; s.dataset.mt = c.small.top; s.dataset.mw = 400; s.dataset.tw = 640; } // phones and tablets: one column
      s.dataset.code = no + ' // ' + c.label.toUpperCase();
      s.dataset.name = c.label;
      s.style.setProperty('--h', c.h + 'px');
      s.setAttribute('aria-labelledby', c.id + '-title');
      var h = el('h2', 'clump__title', c.label);
      h.id = c.id + '-title';
      s.append(h);

      c.tiles.forEach(function (t) {
        var p = bySlug[t.slug];
        if (!p) { console.warn('[projects] no project called', t.slug); return; }
        var first = !seen[p.slug], file = t.file || (p.cover && p.cover.file);
        var a = link(p);
        a.className = file ? 'ptile' : 'ptile ptile--text';
        ['x', 'y', 'w', 'h'].forEach(function (k) { a.style.setProperty('--' + k, t[k] + 'px'); });
        a.style.setProperty('--shape', t.w + ' / ' + t.h);
        if (file) {
          var img = el('img');
          img.alt = t.alt || p.cover.alt;
          img.draggable = false;
          img.sizes = t.w + 'px';
          img.srcset = '/assets/projects/' + file + '-400.jpg 400w, /assets/projects/' + file + '-800.jpg 800w';
          img.src = '/assets/projects/' + file + '-800.jpg';
          var pic = el('span', 'pic-img');
          pic.append(img);
          a.append(pic);
        } else a.append(el('span', 'ptile__tag', known(p.tag)));
        var cap = el('span', file ? 'pic-cap' : 'ptile__cap');
        cap.append(el('b', '', p.name), el('span', 'ptile__facts', facts(p)));
        /* the name is written once, below the first picture; the keyboard skips the further ones */
        if (first || !file) a.append(cap);
        else { a.classList.add('is-more'); a.tabIndex = -1; a.setAttribute('aria-hidden', 'true'); }
        s.append(a);
        if (!first) return;
        seen[p.slug] = true;

        var li = el('li'), la = el('a');
        la.href = '#' + c.id;
        la.append(el('span', 'list-view__code t-label', c.label), el('span', 'list-view__name', p.name), el('span', 'list-view__facts t-small', facts(p)));
        la.addEventListener('click', function (e) {
          e.preventDefault(); e.stopImmediatePropagation();
          TD.listView.close(false);
          a.focus({ preventScroll: true });
          var k = C.getCluster(c.id);
          C.glideTo(k.x - k.w / 2 + a.offsetLeft + a.offsetWidth / 2, k.y - k.h / 2 + a.offsetTop + a.offsetHeight / 2, Math.min(1, C.view().w * 0.85 / a.offsetWidth));
        });
        li.append(la);
        list.append(li);
      });
      world.append(s);

      var k = el('a', 'kind');
      k.href = '#' + c.id;
      k.append(el('span', '', c.label), el('span', 'kind__n t-label', String(Object.keys(seen).length)));
      kinds.append(k);
    });
  }

  var timer;
  function toast(text) {
    var t = document.querySelector('.toast');
    t.textContent = text;
    t.hidden = false;
    clearTimeout(timer);
    timer = setTimeout(function () { t.hidden = true; }, 3500);
  }
})();
