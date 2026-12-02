/* Themen-Abo on fennly.app: subscribe, confirm and unsubscribe pages (de and en).
 * The page names its role in <body data-guides="subscribe|confirm|unsubscribe">. The API address
 * comes from <meta name="fennly-guides-api"> (build env GUIDES_API_URL, scripts/guides/postbuild.mjs).
 * Without it every form stays quietly locked: no request, no error text.
 * Confirm and unsubscribe never run on page load (link scanners open links): the visitor presses
 * the button, the token from the #hash goes in a POST, then it is removed from the address bar.
 * No cookie, no storage.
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
    msgs.forEach(function (m) { m.hidden = m.getAttribute('data-msg') !== key; });
  }

  function post(body) {
    return fetch(API, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      cache: 'no-store',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    }).then(function (r) {
      return r.json().then(function (d) { return { status: r.status, data: d }; }, function () { return { status: r.status, data: null }; });
    });
  }

  if (!API) {
    form.setAttribute('data-off', '');
    form.querySelectorAll('input, button').forEach(function (el) { el.disabled = true; });
    return;
  }

  var button = form.querySelector('button[type="submit"]');

  if (role === 'subscribe') {
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var topics = Array.prototype.map.call(form.querySelectorAll('input[name="topics"]:checked'), function (i) { return i.value; });
      if (topics.length === 0) { show('topics'); return; }
      if (!form.reportValidity()) return;
      button.disabled = true;
      post({
        action: 'subscribe',
        email: form.email.value.trim(),
        lang: lang,
        topics: topics,
        consent: form.consent.checked,
        website: form.website.value,
      }).then(function (r) {
        if (r.status === 200 && r.data && r.data.result === 'pending') {
          show('pending');
          form.hidden = true;
        } else if (r.status === 429) {
          show('rate');
        } else {
          show('err');
        }
      }, function () { show('err'); }).then(function () { button.disabled = false; });
    });
    return;
  }

  // confirm / unsubscribe: the token sits in the #hash (t= or u=)
  var m = /[#&](?:t|u)=([A-Za-z0-9_-]{43})(?:&|$)/.exec(location.hash);
  var token = m ? m[1] : '';
  if (!token) {
    show('invalid');
    form.hidden = true;
    return;
  }
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    button.disabled = true;
    post({ action: role === 'confirm' ? 'confirm' : 'unsubscribe', token: token }).then(function (r) {
      var result = r.status === 200 && r.data ? r.data.result : 'err';
      if (role === 'unsubscribe' && result !== 'ok') result = 'err';
      if (result !== 'ok' && result !== 'expired' && result !== 'invalid') result = 'err';
      show(result);
      if (result === 'err') return;
      form.hidden = true;
      try { history.replaceState(null, '', location.pathname); } catch (err) { /* old browser */ }
    }, function () { show('err'); }).then(function () { button.disabled = false; });
  });
})();
