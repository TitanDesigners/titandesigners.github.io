/* ==========================================================================
   core.js — small shared helpers. Loaded first on every page.
   ========================================================================== */
(function () {
  'use strict';

  var TD = (window.TD = window.TD || {});
  var rootStyle = null;

  /* Read a design token from css/tokens.css, so JS never types its own sizes */
  TD.token = function (name) {
    if (!rootStyle) rootStyle = getComputedStyle(document.documentElement);
    return rootStyle.getPropertyValue(name).trim();
  };
  TD.tokenNum = function (name) {
    return parseFloat(TD.token(name)) || 0;
  };
  TD.tokenMs = function (name) {
    var v = TD.token(name);
    if (/ms$/.test(v)) return parseFloat(v);
    if (/s$/.test(v)) return parseFloat(v) * 1000;
    return parseFloat(v) || 0;
  };

  TD.reducedMotion = function () {
    return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  };

  TD.clamp = function (v, min, max) {
    return Math.min(max, Math.max(min, v));
  };

  /* Links marked aria-disabled (e.g. WhatsApp until its number is confirmed) do nothing */
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[aria-disabled="true"]');
    if (a) e.preventDefault();
  });


  /* 4800 -> "4,800", -2400 -> "-2,400" */
  TD.fmt = function (n) {
    return Math.round(n).toLocaleString('en-US');
  };

  /* Session storage that never throws (private windows can block it) */
  TD.session = {
    get: function (key) {
      try { return JSON.parse(sessionStorage.getItem(key)); } catch (e) { return null; }
    },
    set: function (key, value) {
      try { sessionStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* ignore */ }
    }
  };
})();
