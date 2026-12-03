/* Januar-Bauch-Reset: Bestätigungsseite der Vormerkung (Double-Opt-in).
 * Die Mail verlinkt /bauch-reset/bestaetigen/#t=<token>. Der Token steht im #Hash, damit er weder
 * im Server-Log noch im Referer landet. Bestätigt wird erst mit dem Klick auf den Knopf (POST), nie
 * beim bloßen Öffnen: Mail-Scanner, die Links vorab öffnen, bestätigen so nichts. Nach einer
 * endgültigen Antwort (ok, wait, expired, invalid, closed) ersetzt die Seite den Token in der
 * Adresszeile durch die Antwort (#ok, #wait, …), sodass Neuladen dieselbe Antwort zeigt, ohne
 * Request und ohne Token im Verlauf; nach einem Fehler bleibt der Token für einen zweiten Versuch.
 * Ein Request, der nach 15 Sekunden nicht antwortet, gilt als Fehler.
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
  function remember(k) {
    try { history.replaceState(null, '', location.pathname + '#' + k); } catch (e) { /* alte Browser: Hash bleibt */ }
  }
  function show(k) {
    msgs.forEach(function (el) { el.style.display = el.getAttribute('data-msg') === k ? 'block' : 'none'; });
    if (FINAL.indexOf(k) !== -1) {
      ask.hidden = true;
      remember(k);
    }
  }

  // Neuladen nach einer endgültigen Antwort: dieselbe Antwort, kein Request
  var done = /^#(ok|wait|expired|invalid|closed)$/.exec(location.hash);
  if (done) {
    show(done[1]);
    return;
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
    var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 15000) : null;
    fetch(API, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'confirm', token: token }),
      signal: ctrl ? ctrl.signal : undefined,
    })
      .then(function (r) { return r.json().catch(function () { return null; }); })
      .then(function (d) {
        var r = d && d.result;
        show(FINAL.indexOf(r) !== -1 ? r : 'err');
      })
      .catch(function () { show('err'); })
      .then(function () { clearTimeout(timer); busy = false; btn.disabled = false; });
  });
})();
