/* ==========================================================================
   form.js — the enquiry form in "Start a project" (guide 5.4)
   - Checks the fields when the visitor presses "Send enquiry". Each error
     names the field and says how to fix it. The form is never cleared on error.
   - A hidden "honeypot" field catches spam robots: if it is filled in, the
     message is quietly dropped.
   - The message is sent to the address on the form's data-endpoint, which
     emails it to architect@titandesigners.com. Until a sending service is
     set up (see README, "Enquiry form"), the form says so instead of sending.
   ========================================================================== */
(function () {
  'use strict';

  var TD = window.TD;
  var SUCCESS = 'Thank you. We have your enquiry and will reply soon. — Heartful Regards, Titan Designers';
  var FAILED = 'Sorry, your enquiry could not be sent just now. Please try again in a moment, or message us on WhatsApp.';
  var NOT_CONNECTED = 'The form is not connected to email yet (it is being set up). Please message us on WhatsApp for now.';

  var CHECKS = {
    name: function (v) { return v ? '' : 'Please enter your name.'; },
    contact: function (v) {
      if (!v) return 'Please enter a phone number or an email address, so we can reply.';
      var isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
      var digits = v.replace(/\D/g, '').length;
      return (isEmail || digits >= 8) ? '' : 'Please check the phone number or email address: it looks incomplete.';
    },
    type: function (v) { return v ? '' : 'Please choose a project type.'; },
    about: function (v) { return v ? '' : 'Please tell us a little about your project.'; },
    link: function (v) {
      if (!v) return '';
      return /^https?:\/\/\S+\.\S+/.test(v) ? '' : 'Please enter the full web link, starting with https://';
    }
  };

  TD.enquiry = {
    init: function () {
      var form = document.getElementById('enquiry');
      if (!form) return;
      var status = form.querySelector('.enquiry__status');
      var button = form.querySelector('button[type="submit"]');

      function say(text) { status.textContent = text; status.hidden = !text; }

      function check(name) {
        var el = form.elements[name];
        var msg = CHECKS[name](el.value.trim());
        var out = document.getElementById(el.getAttribute('aria-describedby'));
        el.setAttribute('aria-invalid', msg ? 'true' : 'false');
        if (out) { out.textContent = msg; out.hidden = !msg; }
        return !msg;
      }

      /* once a field has shown an error, re-check it as the visitor fixes it */
      Object.keys(CHECKS).forEach(function (name) {
        form.elements[name].addEventListener('input', function () {
          if (this.getAttribute('aria-invalid') === 'true') check(name);
        });
      });

      form.addEventListener('submit', function (e) {
        e.preventDefault();
        say('');
        var bad = Object.keys(CHECKS).filter(function (name) { return !check(name); });
        if (bad.length) {
          say('Please check the ' + (bad.length === 1 ? 'field' : bad.length + ' fields') + ' marked below.');
          form.elements[bad[0]].focus();
          return;
        }

        /* a robot filled the hidden field: pretend all is well, send nothing */
        if (form.elements.website.value) { say(SUCCESS); form.reset(); return; }

        var endpoint = form.dataset.endpoint;
        if (!endpoint) { say(NOT_CONNECTED); return; }

        var v = function (n) { return form.elements[n].value.trim(); };
        var contact = v('contact');
        var data = {
          access_key: form.dataset.key || undefined,
          subject: 'New enquiry from the website: ' + v('type'),
          from_name: 'Titan Designers website',
          name: v('name'),
          contact: contact,
          email: /@/.test(contact) ? contact : undefined,   // lets the studio reply straight from the email
          project_type: v('type'),
          location: v('location'),
          about: v('about'),
          link: v('link')
        };

        button.disabled = true;
        button.textContent = 'Sending…';
        fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
          body: JSON.stringify(data)
        })
          .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r; })
          .then(function () { say(SUCCESS); form.reset(); })
          .catch(function (err) { console.error('[form]', err); say(FAILED); })   // the form keeps what was typed
          .then(function () { button.disabled = false; button.textContent = 'Send enquiry'; });
      });
    }
  };
})();

/* Phones and tablets: a button opens and closes the enquiry form (Teja, 22.12.2026).
   On a computer the form is always open (css/pages.css). */
(function () {
  'use strict';
  var button = document.querySelector('.enquiry-open');
  if (!button) return;
  button.addEventListener('click', function () {
    button.setAttribute('aria-expanded', String(button.getAttribute('aria-expanded') !== 'true'));
    button.dispatchEvent(new Event('toggle')); // tells the canvas the section changed height
  });
})();
