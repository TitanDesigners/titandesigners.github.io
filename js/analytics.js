/* ==========================================================================
   analytics.js — Google Analytics (container GTM-W3WTVNVP) and the cookie notice
   Every page loads this file in its <head>:
     <script src="/js/analytics.js"></script>
   so the tag ID lives in ONE place. To change or remove analytics later,
   edit only this file.

   Google's script is loaded ONLY after the visitor presses "Accept". The
   choice is kept on their device. "Cookie choices" in Contact on Home shows
   the notice again, so they can change their mind.

   Nothing runs while we test on this computer, on a phone on the same Wi-Fi,
   or on the GitHub preview, so our own testing never shows up in the reports.
   To see the notice there, add ?ga-test to the address, e.g.
   http://localhost:8137/?ga-test
   ========================================================================== */
(function () {
  'use strict';

  var TAG_ID = 'GTM-W3WTVNVP', KEY = 'td.cookies', loaded = false, box;

  var host = location.hostname;
  /* this computer, or a phone on the same Wi-Fi reaching it by a home-network address */
  var isLocal = host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || host === '' ||
                /\.localhost$|\.test$/.test(host) ||
                /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host) ||
                /\.github\.io$/.test(host);   // the GitHub Pages preview, for checking on phones
  var on = !isLocal || /[?&]ga-test\b/.test(location.search);

  function saved() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }

  function load() {
    if (loaded || !on) return;
    loaded = true;
    /* Google's snippet, unchanged */
    window.dataLayer = window.dataLayer || [];
    function gtag() { window.dataLayer.push(arguments); }
    window.gtag = gtag;
    gtag('js', new Date());

    var s = document.createElement('script');
    s.async = true;
    s.src = 'https://www.googletagmanager.com/gtm.js?id=' + TAG_ID;
    document.head.appendChild(s);
  }

  /* remove the cookies Google Analytics has already left on this website */
  function clean() {
    var base = location.hostname.replace(/^www\./, '');
    document.cookie.split('; ').forEach(function (c) {
      var name = c.split('=')[0];
      if (!/^_(ga|gid|gat|gcl)/.test(name)) return;
      ['', '; domain=' + location.hostname, '; domain=.' + base].forEach(function (d) {
        document.cookie = name + '=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/' + d;
      });
    });
  }

  function choose(answer) {
    try { localStorage.setItem(KEY, answer); } catch (e) { /* private window: asked again on the next page */ }
    box.remove(); box = null;
    if (answer === 'yes') load();
    else { clean(); if (loaded) location.reload(); }   // stops a script that is already running
  }

  function ask() {
    if (box) return;
    box = document.createElement('section');
    box.className = 'cookies';
    box.setAttribute('aria-label', 'Cookie choices');
    box.innerHTML = '<p>May we use Google Analytics cookies to see how visitors use this website? They are used only if you accept.</p>' +
      '<div><button type="button" class="btn btn--outline">No, thanks</button><button type="button" class="btn btn--outline">Accept</button></div>';
    var b = box.querySelectorAll('button');
    b[0].addEventListener('click', function () { choose('no'); });
    b[1].addEventListener('click', function () { choose('yes'); });
    document.body.append(box);
  }

  if (saved() === 'yes') load();
  document.addEventListener('DOMContentLoaded', function () {
    if (on && !saved()) ask();
    document.querySelectorAll('[data-cookie-choice]').forEach(function (el) {
      el.addEventListener('click', function () { ask(); if (box) box.querySelector('button').focus(); });
    });
  });
})();
