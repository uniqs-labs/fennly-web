import { API } from '../playwright.config.mjs';

export const PAGES = ['/bauch-reset/', '/de/'];

export function availability(over = {}) {
  return {
    cohort: 'jan-2027', seats_total: 25, seats_left: 25, open: true,
    closes_at: '2027-01-10T22:59:00Z', starts_on: '2027-01-12',
    last_at: null, n_today: 0, n_7d: 0, n_total: 0, ...over,
  };
}

/** Intercepts the program API. `state.get` is what GET answers (changeable during a test);
 * `state.post` answers POST; `state.calls` records the requests. Nothing reaches the network. */
export async function mockApi(page, state) {
  state.calls = [];
  await page.route(`${API}**`, async (route) => {
    const req = route.request();
    state.calls.push({ method: req.method(), url: req.url(), body: req.postData() });
    const headers = { 'access-control-allow-origin': '*' };
    if (req.method() === 'POST') {
      const p = state.post || { status: 200, body: { result: 'ok', availability: state.get } };
      return route.fulfill({ status: p.status, json: p.body, headers });
    }
    return route.fulfill({ status: 200, json: state.get, headers });
  });
}

/** A Berlin wall-clock time as a Date. */
export const berlin = (iso) => new Date(iso);
