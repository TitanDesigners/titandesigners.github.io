/* ==========================================================================
   theme.js — light and dark theme (Teja, 22.12.2026)
   Loaded in the <head> of every page, before the styles, so a page never
   flashes in the wrong theme. The site opens in light; a visitor's choice is
   remembered on their device. The colours themselves are in css/tokens.css.
   ========================================================================== */
(function () {
  'use strict';

  var KEY = 'td.theme', root = document.documentElement, button;
  var ICONS = '<svg class="icon icon--moon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5Z"/></svg>' +
    '<svg class="icon icon--sun" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4"/></svg>';

  function saved() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  function isDark() { return root.dataset.theme === 'dark'; }

  function set(theme) {
    root.dataset.theme = theme;
    if (button) {
      var text = isDark() ? 'Switch to light theme' : 'Switch to dark theme';
      button.setAttribute('aria-label', text);
      button.title = text;
    }
    document.dispatchEvent(new CustomEvent('td:theme'));
  }

  set(saved() === 'dark' ? 'dark' : 'light');

  document.addEventListener('DOMContentLoaded', function () {
    button = document.createElement('button');
    button.type = 'button';
    button.className = 'theme-switch ui-panel';
    button.innerHTML = ICONS;
    button.addEventListener('click', function () {
      var next = isDark() ? 'light' : 'dark';
      try { localStorage.setItem(KEY, next); } catch (e) { /* private window: lasts for this page only */ }
      var calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (document.startViewTransition && !calm) document.startViewTransition(function () { set(next); }); // a soft cross-fade
      else set(next);
    });
    var skip = document.querySelector('.skip-link');
    if (skip) skip.after(button); else document.body.prepend(button);
    set(root.dataset.theme);
  });
})();
