# Titan Designers website

Plain HTML, CSS and JavaScript. The rules are in `../titan-designers-website-build-guide.md`.

## See the site on this computer

The pages read data files (like `data/menus.json`), and browsers block that when
you just double-click an HTML file. So the site needs a tiny local server.

1. Open PowerShell in this folder (`titan-designers-site`).
2. Run: `powershell -ExecutionPolicy Bypass -File serve.ps1`
3. Open http://localhost:8137/ (Home) or http://localhost:8137/test/ (the canvas test page).
   On this computer the `[TO CONFIRM]` placeholders show with dashed borders, so the layout can be checked.
   Add `?live` (http://localhost:8137/?live) to see the page as visitors will: placeholders hidden.
   On the real website they are always hidden until filled in.
4. To stop the server, press Ctrl+C in that PowerShell window (or close it).

The server only answers your own computer. Nothing goes on the internet.

## Test on your phone (same Wi-Fi)

**One-time setup** (Windows needs an administrator for these):

1. Only on your own trusted Wi-Fi: Settings → Network & internet → Wi-Fi → your network →
   Network profile type → **Private**. (On "Public", Windows blocks other devices, which is right for cafés.)
2. Open **PowerShell as administrator** (Start menu → type PowerShell → right-click → Run as administrator)
   and run these two lines:

   ```
   netsh http add urlacl url=http://+:8137/ user="$env:USERDOMAIN\$env:USERNAME"
   New-NetFirewallRule -DisplayName "Titan test server (port 8137)" -Direction Inbound -Protocol TCP -LocalPort 8137 -Action Allow -Profile Private -RemoteAddress LocalSubnet
   ```

   The first lets the test server listen on the Wi-Fi. The second opens only port 8137, only on Private
   networks, and only to devices on your own Wi-Fi.

**Each time you test:** in this folder, run `powershell -ExecutionPolicy Bypass -File serve.ps1 -Lan`.
It prints an address like `http://192.168.1.104:8137/test/`. Type that into your phone's browser
(phone on the same Wi-Fi). Google Analytics stays off for these test visits.

**To undo the setup later** (administrator PowerShell):

```
netsh http delete urlacl url=http://+:8137/
Remove-NetFirewallRule -DisplayName "Titan test server (port 8137)"
```

## What is here

| File | What it does |
|---|---|
| `index.html` | Home: logo at the centre, project windows, and a network of About, Process (placeholders) and Start a project |
| `js/form.js` | The enquiry form: checks, spam trap, sending |
| `js/glimpses.js` | The project windows on Home that fade in and out (reads `data/projects.json`) |
| `data/projects.json` | Every project's facts (guide 3.2). Six launch projects so far; four filled from the portfolio |
| `assets/projects/<slug>/cover-400.jpg`, `cover-800.jpg` | Cover photos, copied from the portfolio presentation |
| `css/pages.css` | Page-specific styles (Home sections, placeholders, project windows) |
| `css/tokens.css` | Every colour, font, size and timing. The only place values are typed. |
| `css/base.css` | Fonts, reset, text styles, focus ring |
| `css/components.css` | Buttons, cards, HUD, minimap, pointers, hub and ring menu |
| `css/canvas.css` | The infinite canvas and its ground |
| `js/analytics.js` | Google tag for Google Analytics (GTM-W3WTVNVP). Switched off on localhost; add `?ga-test` to test it. |
| `js/core.js` | Small shared helpers (reads tokens) |
| `js/canvas.js` | Drag, zoom, inertia, glide, keyboard; no edges anywhere |
| `js/ground.js` | Seeded ambient marks and dashed axes |
| `js/wayfinding.js` | HUD, adaptive minimap, edge pointers, list view |
| `js/reveal.js` | The "unfold" reveal of cards |
| `js/hub.js` | Floating logo hub and ring menu (reads `data/menus.json`) |
| `data/menus.json` | The menu for each page. All are PLACEHOLDERS for now. |
| `test/index.html` | The test page |
| `serve.ps1` | The local test server |

## Every new page must have

- `<script src="/js/analytics.js"></script>` as the first thing after `<meta charset="utf-8">` in `<head>`
  (Google Analytics, decided by Teja on 04.12.2026). Never paste the Google snippet into a page itself.

## Adding the real People and Process content (Home)

In `index.html`, each placeholder card is marked `data-placeholder` and holds `[TO CONFIRM]`.
Replace the `[TO CONFIRM]` text with the real words (and a photo in `assets/people/`), then remove
`data-placeholder` from that card. When a section has real content, also remove `data-placeholder`
from the section itself (`id="people"` or `id="process"`), from its line in the List view, and from
the "Begin" link. Cards still marked `data-placeholder` stay hidden.

## Google reviews (Home, "05 // Reviews")

The reviews are copied word for word from the studio's Google listing (not loaded live), so they never
change by themselves. In `index.html`, each review is one `<figure class="review">` block: copy a block to
add a new review, or delete one to remove it. Keep the client's exact words; show the year, not "2 weeks ago".
The "See all reviews on Google" button opens the listing: `https://maps.google.com/?cid=2198878192242758514`.

## Enquiry form (Start a project)

The form checks what visitors type and is ready, but it needs a sending service to email
architect@titandesigners.com. In `index.html`, the `<form id="enquiry" ...>` line has two settings:
`data-endpoint` (where to send) and `data-key` (the service's key). While they are empty, the form tells
visitors to use WhatsApp instead. With Web3Forms, for example: `data-endpoint="https://api.web3forms.com/submit"`
and `data-key="<the access key Web3Forms emails you>"` (this key is meant to be public).
The sending code is `js/form.js`.

The WhatsApp buttons use +91 88615 16419: `https://wa.me/918861516419?text=...`.

## Still temporary

- The logo files in `assets/logo/` were taken from the shapes in `Assets/Logos/Titan design logo.ai`.
  Approved by Teja on 01.12.2026 as they are: all-maroon / all-cream.
  Decision (Teja, 01.12.2026): the logo does not include the tagline. This is final, not a gap.
- The ring-menu "drilldown" option (guide 4.4) is read from the data but not built yet; menus open "together".
