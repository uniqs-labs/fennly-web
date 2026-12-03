/* Themen-Abo on fennly.app: subscribe, confirm and unsubscribe pages (de and en).
 * The page names its role in <body data-guides="subscribe|confirm|unsubscribe">. The API address
 * comes from <meta name="fennly-guides-api"> (build env GUIDES_API_URL, scripts/guides/postbuild.mjs).
 * Every field and button is disabled in the HTML; this script enables them only when the API
 * address is set. So without the address, or without JavaScript, nothing can be sent (and no
 * address ever lands in a URL).
 * Confirm and unsubscribe never run on page load (link scanners open links): the visitor presses
 * the button, the token from the #hash (t= to confirm, u= to unsubscribe) goes in a POST, then it is
 * removed from the address bar. No cookie, no storage.
 */
(function () {
  'use strict';

  var meta = document.querySelector('meta[name="fennly-guides-api"]');
  var API = meta && /^https:\/\//.test(meta.content) ? meta.content : '';
  var role = document.body.getAttribute('data-guides');
  var lang = document.documentElement.lang === 'en' ? 'en' : 'de';
  var form = document.getElementById('guides-form');
  if (!form) return;
  var msgs = document.querySelectorAll('.msg');

  function show(key) {
    var shown = null;
    msgs.forEach(function (m) {
      var on = m.getAttribute('data-msg') === key;
      m.hidden = !on;
      if (on) shown = m;
    });
    var fs = form.querySelector('fieldset');
    if (fs) {
      // the hint describes the topic group only while it is shown
      fs.setAttribute('aria-invalid', key === 'topics' ? 'true' : 'false');
      if (key === 'topics') fs.setAttribute('aria-describedby', 'msg-topics');
      else fs.removeAttribute('aria-describedby');
    }
    if (key === 'topics') {
      // back to the topics: the hint is announced by the live region
      var first = form.querySelector('input[name="topics"]');
      if (first) first.focus();
    } else if (shown) {
      shown.focus();
    }
  }

  function post(body) {
    // no answer within 15 s counts as an error (the button comes back)
    var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 15000) : null;
    return fetch(API, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      cache: 'no-store',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: ctrl ? ctrl.signal : undefined,
    }).then(function (r) {
      if (timer) clearTimeout(timer);
      return r.json().then(function (d) { return { status: r.status, data: d }; }, function () { return { status: r.status, data: null }; });
    });
  }

  if (!API) {
    form.setAttribute('data-off', '');
    return;
  }

  var button = form.querySelector('button[type="submit"]');

  if (role === 'subscribe') {
    form.querySelectorAll('input, button').forEach(function (el) { el.disabled = false; });
    // Cloudflare Turnstile only with a site key from the build (assets/turnstile.js); without one
    // the form sends exactly what it sent before.
    var captcha = window.FennlyTurnstile ? window.FennlyTurnstile.attach(form, { action: 'subscribe', language: lang }) : null;
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      show(null);
      var topics = Array.prototype.map.call(form.querySelectorAll('input[name="topics"]:checked'), function (i) { return i.value; });
      if (topics.length === 0) { show('topics'); return; }
      if (!form.reportValidity()) return;
      button.disabled = true;
      var body = {
        action: 'subscribe',
        email: form.email.value.trim(),
        lang: lang,
        topics: topics,
        consent: form.consent.checked,
        website: form.fennly_hp.value,
      };
      (captcha ? captcha.token() : Promise.resolve('')).then(function (token) {
        if (captcha) {
          // Mit Turnstile geht nie ein POST ohne Token raus, auch nicht bei einem leeren Token.
          if (typeof token !== 'string' || !token) throw new Error('turnstile');
          body.turnstile_token = token;
        }
        return post(body);
      }).then(function (r) {
        if (r.status === 200 && r.data && r.data.result === 'pending') {
          form.hidden = true;
          show('pending');
        } else if (r.status === 429) {
          show('rate');
        } else {
          show('err');
        }
      }, function () { show('err'); }).then(function () { button.disabled = false; });
    });
    return;
  }

  // confirm (#t=…) / unsubscribe (#u=…); a link opened in the same tab only changes the #hash
  addEventListener('hashchange', function () { location.reload(); });
  var m = (role === 'confirm' ? /[#&]t=([A-Za-z0-9_-]{43})(?:&|$)/ : /[#&]u=([A-Za-z0-9_-]{43})(?:&|$)/).exec(location.hash);
  var token = m ? m[1] : '';
  if (!token) {
    form.hidden = true;
    show('invalid');
    return;
  }
  // the language switch keeps the link working
  var other = document.querySelector('a.lang');
  if (other) other.setAttribute('href', other.getAttribute('href').split('#')[0] + location.hash);
  button.disabled = false;
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    show(null);
    button.disabled = true;
    post({ action: role === 'confirm' ? 'confirm' : 'unsubscribe', token: token }).then(function (r) {
      var result = r.status === 200 && r.data ? r.data.result : 'err';
      var known = role === 'confirm' ? ['ok', 'expired', 'invalid'] : ['ok', 'invalid'];
      if (known.indexOf(result) === -1) result = 'err';
      if (result !== 'err') {
        form.hidden = true;
        try { history.replaceState(null, '', location.pathname); } catch (err) { /* old browser */ }
        if (other) other.setAttribute('href', other.getAttribute('href').split('#')[0]);
      }
      show(result);
    }, function () { show('err'); }).then(function () { button.disabled = false; });
  });
})();
