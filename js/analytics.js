/* ==========================================================================
   analytics.js — the Google tag for Google Analytics (container GTM-W3WTVNVP)
   Every page loads this file in its <head>:
     <script src="/js/analytics.js"></script>
   so the tag ID lives in ONE place. To change or remove analytics later,
   edit only this file.

   It does the same as the snippet Google gives ("Set up a Google tag"),
   with one addition: it does NOT run while we test on this computer
   (localhost) or on a phone on the same Wi-Fi (addresses like 192.168.x.x),
   so our own testing never shows up in the studio's reports.
   To test the tag locally on purpose, add ?ga-test to the address, e.g.
   http://localhost:8137/test/?ga-test
   ========================================================================== */
(function () {
  'use strict';

  var TAG_ID = 'GTM-W3WTVNVP';

  var host = location.hostname;
  /* this computer, or a phone on the same Wi-Fi reaching it by a home-network address */
  var isLocal = host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || host === '' ||
                /\.localhost$|\.test$/.test(host) ||
                /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host) ||
                /\.github\.io$/.test(host);   // the GitHub Pages preview, for checking on phones
  if (isLocal && !/[?&]ga-test\b/.test(location.search)) return;

  /* Google's snippet, unchanged */
  window.dataLayer = window.dataLayer || [];
  function gtag() { window.dataLayer.push(arguments); }
  window.gtag = gtag;
  gtag('js', new Date());

  var s = document.createElement('script');
  s.async = true;
  s.src = 'https://www.googletagmanager.com/gtm.js?id=' + TAG_ID;
  document.head.appendChild(s);
})();
