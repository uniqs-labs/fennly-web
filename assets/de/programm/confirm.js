/* Januar-Bauch-Reset: Bestätigungsseite der Vormerkung (Double-Opt-in).
 * Die Mail verlinkt /bauch-reset/bestaetigen/#t=<token>. Der Token steht im #Hash, damit er weder
 * im Server-Log noch im Referer landet; die Seite nimmt ihn beim Laden aus der Adresszeile.
 * Bestätigt wird erst mit dem Klick auf den Knopf (POST), nie beim bloßen Öffnen: Mail-Scanner, die
 * Links vorab öffnen, bestätigen so nichts. Antworten: ok, wait (§13), expired, invalid, closed, err.
 * Ohne API-Adresse (<meta name="fennly-program-api">) ist der Knopf still gesperrt. Kein Cookie,
 * kein Speicher.
 */
(function () {
  'use strict';

  var meta = document.querySelector('meta[name="fennly-program-api"]');
  var API = meta && /^https:\/\//.test(meta.content) ? meta.content : '';
  var m = /^#t=([A-Za-z0-9_-]{43})$/.exec(location.hash);
  var token = m ? m[1] : '';
  if (location.hash) {
    try { history.replaceState(null, '', location.pathname); } catch (e) { /* alte Browser: Hash bleibt */ }
  }

  var ask = document.getElementById('ask');
  var btn = document.getElementById('confirm');
  var msgs = document.querySelectorAll('.msg');
  function show(k) {
    msgs.forEach(function (el) { el.style.display = el.getAttribute('data-msg') === k ? 'block' : 'none'; });
    if (k && k !== 'err') ask.hidden = true;
  }

  if (!API) {
    btn.disabled = true;
    var off = document.querySelector('.msg[data-msg="off"]');
    if (off && off.textContent.trim()) show('off');
    return;
  }
  if (!token) {
    show('invalid');
    return;
  }

  btn.addEventListener('click', function () {
    btn.disabled = true;
    fetch(API, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'confirm', token: token }),
    })
      .then(function (r) { return r.json().catch(function () { return null; }); })
      .then(function (d) {
        var r = d && d.result;
        show(r === 'ok' || r === 'wait' || r === 'expired' || r === 'invalid' || r === 'closed' ? r : 'err');
      })
      .catch(function () { show('err'); })
      .then(function () { btn.disabled = false; });
  });
})();
