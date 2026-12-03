/* Januar-Bauch-Reset: Platzanzeige, Frist, mobile Leiste und Vormerk-Formular.
 * Texte wörtlich aus 50_Marketing/angebot/landingpage-texte.md (v2), Abschnitte 2, 13 und 14.
 * Die Seite steht vollständig im HTML (Stand: 25 frei); dieses Skript setzt nur die Live-Werte.
 * Daten: GET {api}?cohort=jan-2027 (program-reserve, liest program.availability), alle 60 s,
 * nur solange die Seite sichtbar ist. Ohne API-Adresse (<meta name="fennly-program-api">) bleibt
 * der Stand aus dem HTML stehen und das Formular ist still gesperrt (kein Absenden, kein
 * Fehlertext); ein ruhiger Hinweis erscheint nur, wenn .msg[data-msg="off"] Text hat. Kein Cookie,
 * kein Speicher. Ohne Formular (Anmeldung geschlossen) laufen nur Platzanzeige, Frist und Leiste.
 */
(function () {
  'use strict';

  var TZ = 'Europe/Berlin';
  var COHORT = 'jan-2027';
  var POLL_MS = 60000;

  // ── Reine Funktionen (auch von den Tests über window.FennlyProgram genutzt) ──────────────
  function stage(free) {
    return free >= 11 ? 'calm' : free >= 6 ? 'few' : free >= 2 ? 'scarce' : free === 1 ? 'last' : 'full';
  }

  var TEXT = {
    calm: {
      main: function (f, total) { return ['Noch ', f, ' von ' + total + ' begleiteten Plätzen frei']; },
      pill: 'Januar-Gruppe',
      sub: 'Begrenzt, weil deine Fachkraft jede Frage persönlich beantwortet.',
      short: function (f, total) { return 'Noch ' + f + ' von ' + total + ' frei'; },
    },
    few: {
      main: function (f) { return ['Nur noch ', f, ' begleitete Plätze frei']; },
      pill: 'Januar-Gruppe',
      sub: 'Mehr als die Hälfte der Gruppe steht.',
      short: function (f, total) { return 'Noch ' + f + ' von ' + total + ' frei'; },
    },
    scarce: {
      main: function (f) { return ['Nur noch ', f, ' begleitete Plätze frei']; },
      pill: 'Fast ausgebucht',
      sub: 'Danach erst wieder in der Februar-Gruppe.',
      short: function (f) { return 'Nur noch ' + f + ' frei'; },
    },
    last: {
      main: function () { return ['', 'Letzter', ' begleiteter Platz frei']; },
      pill: 'Letzter Platz',
      sub: 'Wer zuerst vormerkt, ist dabei.',
      short: function () { return 'Letzter Platz frei'; },
    },
    full: {
      main: function () { return ['Begleitete Plätze ausgebucht', '', '']; },
      pill: 'Warteliste offen',
      sub: 'Wird ein Platz frei oder startet die Februar-Gruppe, schreiben wir dir zuerst.',
      short: function () { return 'Ausgebucht, Warteliste offen'; },
    },
  };

  function mainParts(free, total) {
    return TEXT[stage(free)].main(free, total);
  }
  function mainText(free, total) {
    return mainParts(free, total).join('');
  }

  function berlinParts(date) {
    var p = {};
    new Intl.DateTimeFormat('de-DE', {
      timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(date).forEach(function (x) { p[x.type] = x.value; });
    return p;
  }
  function berlinDay(date) {
    var p = berlinParts(date);
    return p.year + '-' + p.month + '-' + p.day;
  }

  /** Frist-Zeile aus closes_at, nie zurückgesetzt. hot = letzte 48 Stunden (Leiste zeigt die Frist). */
  function deadline(now, closes) {
    var ms = closes - now;
    if (ms <= 0) return { text: 'Anmeldung geschlossen', hot: true };
    var c = berlinParts(closes);
    if (berlinDay(now) === berlinDay(closes)) {
      return { text: 'Anmeldeschluss heute um ' + c.hour + ':' + c.minute + ' Uhr', hot: true };
    }
    if (ms <= 48 * 3600e3) {
      return { text: 'Anmeldeschluss in ' + Math.floor(ms / 3600e3) + ' Std. ' + Math.floor((ms % 3600e3) / 60e3) + ' Min.', hot: true };
    }
    var days = Math.ceil(ms / 864e5);
    if (days > 7) return { text: 'Anmeldeschluss: ' + c.weekday + ', ' + c.day + '. ' + c.month, hot: false };
    return { text: 'Noch ' + days + ' Tage bis zum Anmeldeschluss', hot: false };
  }

  /** Aktivitätszeile: stärkstes wahre Signal aus echten Zeitstempeln. Nie Namen, nie "vor 3 Tagen". */
  function activity(a, now) {
    var last = a.last_at ? Date.parse(a.last_at) : NaN;
    var mins = isNaN(last) ? null : Math.max(0, Math.floor((now - last) / 60e3));
    if (mins !== null && mins < 60) return 'Neue Vormerkung vor ' + Math.max(1, mins) + ' Min.';
    if (a.n_today >= 2) return 'Heute ' + a.n_today + ' neue Vormerkungen';
    if (mins !== null && mins < 24 * 60) return 'Letzte Vormerkung vor ' + Math.floor(mins / 60) + ' Std.';
    if (a.n_7d >= 2) return 'Diese Woche ' + a.n_7d + ' neue Vormerkungen';
    if (a.n_total >= 2) return a.n_total + ' Menschen sind schon dabei';
    return '';
  }

  window.FennlyProgram = { stage: stage, mainText: mainText, deadline: deadline, activity: activity };

  // ── Store-Links wie auf der Startseite ──────────────────────────────────────────────────
  // Kampagne für App Store Connect (pt, ct, mt) und Play Console (referrer); bezahlt, wenn
  // gclid, gbraid, wbraid oder utm_medium=cpc in der URL steht. Nichts gespeichert, kein Cookie.
  (function storeLinks() {
    var APPLE_PT = '129105472';
    var PAID = /[?&](gclid|gbraid|wbraid)=/i.test(location.search) ||
               /[?&]utm_medium=cpc(&|$)/i.test(location.search);
    var campaign = (PAID ? 'gads_' : 'web_') + 'de';
    document.querySelectorAll('a.store').forEach(function (a) {
      var u;
      try { u = new URL(a.getAttribute('href')); } catch (e) { return; }
      if (/apps\.apple\.com$/.test(u.hostname)) {
        u.searchParams.set('pt', APPLE_PT);
        u.searchParams.set('ct', campaign);
        u.searchParams.set('mt', '8');
      } else if (/play\.google\.com$/.test(u.hostname)) {
        u.searchParams.set('referrer',
          'utm_source=' + (PAID ? 'google' : 'fennly.app') +
          '&utm_medium=' + (PAID ? 'cpc' : 'web') +
          '&utm_campaign=' + campaign);
      }
      a.href = u.toString();
    });
    // Der passende Store zuerst, wie auf der Startseite.
    var ua = navigator.userAgent || '';
    var isIOS = /iPhone|iPad|iPod/.test(ua) || (/Mac/.test(ua) && navigator.maxTouchPoints > 1);
    var isAndroid = /Android/.test(ua);
    if (isIOS || isAndroid) {
      document.querySelectorAll('.stores').forEach(function (row) {
        var want = row.querySelector(isIOS ? '[data-ios]' : '[data-android]');
        if (want) row.prepend(want);
      });
    }
  })();

  // ── Seite ─────────────────────────────────────────────────────────────────────────────
  var card = document.querySelector('.seat-card');
  if (!card) return;
  var meta = document.querySelector('meta[name="fennly-program-api"]');
  var API = meta && /^https:\/\//.test(meta.content) ? meta.content : '';
  var bar = document.querySelector('.bar');
  var dots = card.querySelectorAll('.dot');

  var state = {
    cohort: COHORT, seats_total: 25, seats_left: 25, open: true,
    closes_at: card.getAttribute('data-closes') || '2027-01-10T22:59:00Z',
    last_at: null, n_today: 0, n_7d: 0, n_total: 0,
  };
  var fresh = false;
  var newDots = [];

  function setMain(el, free, total) {
    var p = mainParts(free, total);
    el.textContent = '';
    el.appendChild(document.createTextNode(p[0]));
    if (p[1] !== '') {
      var b = document.createElement('b');
      b.textContent = String(p[1]);
      el.appendChild(b);
    }
    el.appendChild(document.createTextNode(p[2]));
  }

  function render() {
    var now = Date.now();
    var total = state.seats_total;
    var free = Math.max(0, Math.min(total, state.seats_left));
    var s = stage(free);
    var t = TEXT[s];
    var taken = total - free;
    var dl = deadline(now, Date.parse(state.closes_at));

    card.setAttribute('data-stage', s);
    if (bar) bar.setAttribute('data-stage', s);
    setMain(card.querySelector('.seat-main'), free, total);
    card.querySelector('.seat-pill').textContent = t.pill;
    card.querySelector('.seat-sub').textContent = t.sub;
    var act = fresh ? 'Gerade wurde ein Platz vorgemerkt. Noch ' + free + ' frei.' : activity(state, now);
    var actEl = card.querySelector('.activity');
    actEl.textContent = act;
    actEl.parentNode.hidden = act === '';
    card.querySelector('.deadline-txt').textContent = dl.text;
    for (var i = 0; i < dots.length; i++) {
      dots[i].classList.toggle('taken', i < taken);
      dots[i].classList.toggle('new', newDots.indexOf(i) !== -1);
    }
    var mini = document.querySelector('.seat-mini');
    if (mini) mini.textContent = mainText(free, total) + '.';
    if (bar) {
      bar.querySelector('.b-line').textContent = dl.hot ? dl.text : t.short(free, total);
      bar.querySelector('.b-fill').style.width = (taken / total) * 100 + '%';
    }
    var label = s === 'full' ? 'Auf die Warteliste' : 'Platz vormerken';
    document.querySelectorAll('a.btn[href="#vormerken"]').forEach(function (a) { a.textContent = label; });
    document.querySelectorAll('[data-until]').forEach(function (el) {
      el.hidden = now > Date.parse(el.getAttribute('data-until'));
    });
  }

  function apply(a) {
    if (!a || typeof a.seats_left !== 'number') return;
    var before = state.seats_left;
    var after = a.seats_left;
    fresh = after < before;
    newDots = [];
    if (fresh) {
      var total = a.seats_total || state.seats_total;
      for (var i = total - before; i < total - after; i++) newDots.push(i);
    }
    for (var k in a) if (Object.prototype.hasOwnProperty.call(a, k)) state[k] = a[k];
    render();
  }

  var first = true;
  function poll() {
    if (!API) return render();
    fetch(API + '?cohort=' + COHORT, { headers: { accept: 'application/json' }, cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (a) {
        if (first && a) { first = false; state.seats_left = a.seats_left; } // Erstladen ist kein Live-Moment
        if (a) apply(a); else render();
      })
      .catch(function () { render(); });
  }

  var timer = null;
  function start() {
    if (timer) return;
    poll();
    timer = setInterval(poll, POLL_MS);
  }
  function stop() {
    clearInterval(timer);
    timer = null;
  }
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') start(); else stop();
  });
  render();
  if (document.visibilityState !== 'hidden') start();

  // Kopf-Linie
  var top = document.getElementById('top');
  addEventListener('scroll', function () { top.classList.toggle('scrolled', scrollY > 8); }, { passive: true });

  // Mobile Leiste: sichtbar, wenn der Hero-Button aus dem Bild ist und weder Preis noch Formular
  // noch Fuß im Bild sind (Abschnitt 14).
  var heroCta = document.getElementById('hero-cta');
  var quiet = ['.receipt-col', '#vormerken', 'footer'].map(function (q) { return document.querySelector(q); });
  var ticking = false;
  function inView(el) {
    var r = el.getBoundingClientRect();
    return r.top < innerHeight && r.bottom > 0;
  }
  function updBar() {
    ticking = false;
    if (!bar) return;
    var gone = heroCta.getBoundingClientRect().bottom < 0;
    bar.classList.toggle('show', gone && !quiet.some(inView));
  }
  addEventListener('scroll', function () {
    if (!ticking) { ticking = true; requestAnimationFrame(updBar); }
  }, { passive: true });
  addEventListener('resize', updBar);
  updBar();

  // Vormerk-Formular (Abschnitt 13)
  var form = document.getElementById('res');
  // Solange die Anmeldung geschlossen ist, steht statt des Formulars nur „Anmeldung öffnet bald.“
  // (kein Formular, nichts zu senden, kein Turnstile). Kommt das Formular zurück, läuft alles wie unten.
  if (!form) return;
  var msgs = document.querySelectorAll('.msg');
  function show(k) {
    msgs.forEach(function (m) { m.style.display = m.getAttribute('data-msg') === k ? 'block' : 'none'; });
  }
  function utm() {
    var q = new URLSearchParams(location.search);
    var out = {};
    ['source', 'medium', 'campaign', 'content', 'term'].forEach(function (k) {
      var v = q.get('utm_' + k);
      if (v) out[k] = v.slice(0, 100);
    });
    return out;
  }
  // Ohne API-Adresse (PROGRAM_API_URL nicht gesetzt: vor dem Start oder nach dem Rückweg) ist das
  // Formular still: Felder und Button gesperrt, nichts wird gesendet, kein Fehlertext für alle.
  // Den Hinweis zeigt die Seite nur, wenn .msg[data-msg="off"] Text hat; der Wortlaut fehlt noch
  // in landingpage-texte.md (Abschnitt 13) und wird nicht erfunden.
  if (!API) {
    form.setAttribute('data-off', '');
    form.querySelectorAll('input, select, textarea, button').forEach(function (el) { el.disabled = true; });
    var off = document.querySelector('.msg[data-msg="off"]');
    if (off && off.textContent.trim()) show('off');
  }
  // Cloudflare Turnstile nur mit Site-Key aus dem Build (assets/turnstile.js); ohne Key wie bisher.
  var captcha = API && window.FennlyTurnstile ? window.FennlyTurnstile.attach(form, { action: 'reserve', language: 'de' }) : null;
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (!API) return;
    if (!form.reportValidity()) return;
    var btn = form.querySelector('button[type="submit"]');
    btn.disabled = true;
    var body = {
      cohort: COHORT,
      first_name: form.first_name.value.trim(),
      email: form.email.value.trim(),
      variant: form.variant.value === 'self' ? 'self' : 'guided',
      privacy: form.privacy.checked,
      opt_in: form.opt_in.checked,
      website: form.website.value,
      utm: utm(),
    };
    (captcha ? captcha.token() : Promise.resolve(''))
      .then(function (token) {
        if (captcha) {
          // Mit Turnstile geht nie ein POST ohne Token raus, auch nicht bei einem leeren Token.
          if (typeof token !== 'string' || !token) throw new Error('turnstile');
          body.turnstile_token = token;
        }
        return fetch(API, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      })
      .then(function (r) { return r.json().catch(function () { return null; }); })
      .then(function (d) {
        var r = d && d.result;
        // Double-Opt-in: the form only gets "pending" (check your mail); ok and wait come on the
        // confirmation page after the click. Nothing here tells whether an address is registered.
        if (r === 'pending') {
          show(r);
          form.hidden = true;
          if (d.availability) apply(d.availability);
        } else {
          show('err');
        }
      })
      .catch(function () { show('err'); })
      .then(function () { btn.disabled = false; });
  });
})();
