/* Cloudflare Turnstile für die Formulare auf fennly.app (Platz vormerken, Themen-Abo).
 * Aktiv nur, wenn der Build einen Site-Key eingetragen hat (<meta name="fennly-turnstile-sitekey">,
 * Build-Variable TURNSTILE_SITE_KEY). Ohne Key lädt nichts von Cloudflare und das Formular bleibt,
 * wie es ist. Mit Key lädt das Skript von Cloudflare erst, wenn jemand das Formular benutzt (Fokus
 * in einem Feld oder Absenden), nicht schon beim Aufruf der Seite. Das Widget zeigt sich nur, wenn
 * Cloudflare eine Interaktion braucht (appearance: interaction-only). Jedes Absenden holt ein
 * frisches Token, weil ein Token nur einmal gilt. Kein Cookie, kein Speicher von uns.
 */
(function () {
  'use strict';

  var SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
  var KEY_RE = /^[0-9A-Za-z_-]{10,100}$/;
  var TIMEOUT_MS = 30000;

  function siteKey() {
    var m = document.querySelector('meta[name="fennly-turnstile-sitekey"]');
    return m && KEY_RE.test(m.content) ? m.content : '';
  }

  var loading = null;
  function load() {
    if (loading) return loading;
    loading = new Promise(function (resolve, reject) {
      if (window.turnstile) return resolve(window.turnstile);
      var s = document.createElement('script');
      s.src = SRC;
      s.async = true;
      s.onload = function () {
        if (window.turnstile) resolve(window.turnstile);
        else { loading = null; reject(new Error('turnstile')); }
      };
      s.onerror = function () { loading = null; reject(new Error('turnstile')); };
      document.head.appendChild(s);
    });
    return loading;
  }

  /** Hängt Turnstile an ein Formular. null ohne Site-Key; sonst { token(): Promise<string> }. */
  function attach(form, opts) {
    var key = siteKey();
    if (!key || !form) return null;
    var box = document.createElement('div');
    box.className = 'ts';
    var submit = form.querySelector('button[type="submit"]');
    form.insertBefore(box, submit);
    var widget = null;
    var waiting = null;

    function settle(err, token) {
      if (!waiting) return;
      var w = waiting;
      waiting = null;
      clearTimeout(w.timer);
      if (err) w.reject(err); else w.resolve(token);
    }

    function ready() {
      return load().then(function (ts) {
        if (widget === null) {
          widget = ts.render(box, {
            sitekey: key,
            action: opts.action,
            language: opts.language || 'auto',
            appearance: 'interaction-only',
            execution: 'execute',
            'response-field': false,
            callback: function (token) { settle(null, token); },
            'error-callback': function () { settle(new Error('turnstile')); },
            'timeout-callback': function () { settle(new Error('turnstile')); },
          });
        }
        return ts;
      });
    }

    form.addEventListener('focusin', function () { ready().catch(function () {}); }, { once: true });

    return {
      token: function () {
        return ready().then(function (ts) {
          return new Promise(function (resolve, reject) {
            settle(new Error('turnstile'));
            waiting = { resolve: resolve, reject: reject, timer: setTimeout(function () { settle(new Error('turnstile')); }, TIMEOUT_MS) };
            ts.reset(widget);
            ts.execute(box);
          });
        });
      },
    };
  }

  window.FennlyTurnstile = { attach: attach, siteKey: siteKey };
})();
