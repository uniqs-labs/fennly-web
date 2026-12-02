/* Januar-Bauch-Reset: Bestätigungsseite der Vormerkung (Double-Opt-in).
 * Die Mail verlinkt /bauch-reset/bestaetigen/#t=<token>. Der Token steht im #Hash, damit er weder
 * im Server-Log noch im Referer landet. Bestätigt wird erst mit dem Klick auf den Knopf (POST), nie
 * beim bloßen Öffnen: Mail-Scanner, die Links vorab öffnen, bestätigen so nichts. Nach einer
 * endgültigen Antwort (ok, wait, expired, invalid, closed) nimmt die Seite den Token aus der
 * Adresszeile; nach einem Fehler bleibt er, damit Neuladen und ein zweiter Versuch gehen.
 * Ohne API-Adresse (<meta name="fennly-program-api">) ist der Knopf still gesperrt. Kein Cookie,
 * kein Speicher.
 */
(function () {
  'use strict';

  var meta = document.querySelector('meta[name="fennly-program-api"]');
  var API = meta && /^https:\/\//.test(meta.content) ? meta.content : '';
  // #t=<43 Zeichen>, auch mit Anhängseln wie #t=…&utm_source=…
  var m = /^#(?:.*&)?t=([A-Za-z0-9_-]{43})(?:&.*)?$/.exec(location.hash);
  var token = m ? m[1] : '';
  var FINAL = ['ok', 'wait', 'expired', 'invalid', 'closed'];

  var ask = document.getElementById('ask');
  var btn = document.getElementById('confirm');
  var msgs = document.querySelectorAll('.msg');
  function forget() {
    if (!location.hash) return;
    try { history.replaceState(null, '', location.pathname); } catch (e) { /* alte Browser: Hash bleibt */ }
  }
  function show(k) {
    msgs.forEach(function (el) { el.style.display = el.getAttribute('data-msg') === k ? 'block' : 'none'; });
    if (FINAL.indexOf(k) !== -1) {
      ask.hidden = true;
      forget();
    }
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

  var busy = false;
  btn.addEventListener('click', function () {
    if (busy) return;
    busy = true;
    btn.disabled = true;
    fetch(API, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'confirm', token: token }),
    })
      .then(function (r) { return r.json().catch(function () { return null; }); })
      .then(function (d) {
        var r = d && d.result;
        show(FINAL.indexOf(r) !== -1 ? r : 'err');
      })
      .catch(function () { show('err'); })
      .then(function () { busy = false; btn.disabled = false; });
  });
})();
