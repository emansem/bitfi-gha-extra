const TOKEN = process.env.BITFI_TOKEN || 'eyJhbGciOiJFUzI1NiIsImtpZCI6IjIyODI0MTcxLTM3MGItNGJmZC1hYmJhLTdlMjhkOWI3NTQ5NCIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJodHRwczovL3V1bHRxZWZ3YWxoeHZtY3l6aWhsLnN1cGFiYXNlLmNvL2F1dGgvdjEiLCJzdWIiOiJjNmQ4YjFmYi03ZWYxLTQ4NGQtOTdlZS03N2Y0Y2Y5NzZiMjYiLCJhdWQiOiJhdXRoZW50aWNhdGVkIiwiZXhwIjoxNzk4NDY3NzAwLCJpYXQiOjE3OTg0NjQxMDAsImVtYWlsIjoia2FzZXkuc2VpZG9uQGZ1bGxjb250Lm9yZyIsInBob25lIjoiIiwiYXBwX21ldGFkYXRhIjp7InByb3ZpZGVyIjoiZW1haWwiLCJwcm92aWRlcnMiOlsiZW1haWwiXX0sInVzZXJfbWV0YWRhdGEiOnsiY291bnRyeSI6IlVTIiwiZW1haWwiOiJrYXNleS5zZWlkb25AZnVsbGNvbnQub3JnIiwiZW1haWxfdmVyaWZpZWQiOnRydWUsInBob25lX3ZlcmlmaWVkIjpmYWxzZSwic3BvbnNvcl91c2VybmFtZSI6IkJpdEZpIiwic3ViIjoiYzZkOGIxZmItN2VmMS00ODRkLTk3ZWUtNzdmNGNmOTc2YjI2IiwidGVybXNfdmVyc2lvbiI6IjIwMjYtMTIifSwicm9sZSI6ImF1dGhlbnRpY2F0ZWQiLCJhYWwiOiJhYWwyIiwiYW1yIjpbeyJtZXRob2QiOiJ0b3RwIiwidGltZXN0YW1wIjoxNzk4NDQwODk4fSx7Im1ldGhvZCI6Im90cCIsInRpbWVzdGFtcCI6MTc5ODQwNjkzMH1dLCJzZXNzaW9uX2lkIjoiNTM3MDRlMmUtYWViMy00OTQ2LWJlYjAtMjc4OWYxNGNkZTQyIiwiaXNfYW5vbnltb3VzIjpmYWxzZX0.zDyXkHrpWYPlT8WER5bROjUmgSCFq3oS9xb13-rqDqVQ7EAZAraEqVBtnRvSQQXfGN7amVCpUOdaCBVSIA_pMQ';
const REFRESH_TOKEN = process.env.BITFI_REFRESH_TOKEN || '3pz52g33jeck';
let currentToken = TOKEN;
const ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InV1bHRxZWZ3YWxoeHZtY3l6aWhsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODk2MzA5ODAsImV4cCI6MjEwNTIwNjk4MH0.4eaBFBavT2k89Aveykx9i9NwRM-pF-KpDDXtBnWHJx4';
const API_BASE = 'https://api.bitfifinance.com';
const AUTH_BASE = 'https://auth.bitfifinance.com';
const REST_BASE = `${AUTH_BASE}/rest/v1`;
const DURATION_MS = Number(process.env.DURATION_MS || 720000);
const CONCURRENCY = Number(process.env.CONCURRENCY || 45);
const TARGET_PER_MIN = Number(process.env.TARGET_PER_MIN || 55);
const ADMIN_PER_MIN = Number(process.env.ADMIN_PER_MIN || 27);
const REST_PER_MIN = Number(process.env.REST_PER_MIN || 240);
const TIMEOUT_MS = Number(process.env.TIMEOUT_MS || 10000);
const LOG_EVERY_MS = 15000;
const SHARDS = 2;

function arg(name, def) {
  const i = process.argv.indexOf(name);
  return i >= 0 && process.argv[i + 1] !== undefined ? process.argv[i + 1] : def;
}
const SHARD = Number(arg('--shard', 0));
const nowIso = new Date().toISOString();

const apiPaths = [
  '/me/account-deletion',
  '/me/balances',
  '/me/card-views',
  '/me/community',
  '/me/contracts',
  '/me/contracts/runtime',
  '/me/deposit-address',
  '/me/deposits?limit=50&offset=0',
  '/me/internal-transfers/contacts',
  '/me/internal-transfers?limit=50&offset=0',
  '/me/internal-transfers/recipient?username=BitFi',
  '/me/internal-transfers/runtime',
  '/me/network/members?generation=1&filter=all&limit=10&offset=0',
  '/me/network/members/search?q=BitFi',
  '/me/payment-runtime',
  '/me/profile',
  '/me/public-cards',
  '/me/push/config',
  '/me/rewards?limit=50&offset=0',
  '/me/salaries',
  '/me/scheduled-transfers',
  `/me/scheduled-transfers/capacity?at=${encodeURIComponent(nowIso)}`,
  '/me/security/mfa',
  '/me/security/passkeys',
  '/me/sessions',
  '/me/support/tickets?limit=50&offset=0',
  '/me/support/tickets/00000000-0000-4000-8000-000000000000',
  '/me/telegram',
  '/me/telegram/miniapp-link',
  '/me/transactions?limit=50&offset=0',
  '/me/withdrawal-options',
  '/me/withdrawals?limit=50&offset=0',
  '/me/wrapped/2026',
  '/me/network?period=all',
  '/me/commissions',
  '/public/landing-stats',
  '/public/passkeys',
  '/admin/internal-transfers',
  '/admin/me',
];

const allRoutes = apiPaths.map((p) => {
  const isAdmin = p.startsWith('/admin/');
  const isPublic = p.startsWith('/public/');
  const perMin = isAdmin ? ADMIN_PER_MIN : TARGET_PER_MIN;
  return {
    kind: 'api',
    name: p,
    path: p,
    auth: !isPublic || p.startsWith('/admin/'),
    perMin,
    nextDue: 0,
    pausedUntil: 0,
    backoffMs: 0,
    sent: 0,
    ok: 0,
    c401: 0,
    c429: 0,
    c4xx: 0,
    c5xx: 0,
    cErr: 0,
    lastStatus: 0,
    lastMs: 0,
  };
});

const sub = (() => {
  try {
    const payload = JSON.parse(Buffer.from(currentToken.split('.')[1], 'base64url').toString('utf8'));
    return payload.sub || '';
  } catch (_) {
    return '';
  }
})();

const restAuthHeaders = () => ({ apikey: ANON_KEY, Authorization: `Bearer ${currentToken}`, Accept: 'application/json' });
const restAnonHeaders = () => ({ apikey: ANON_KEY, Authorization: `Bearer ${ANON_KEY}`, Accept: 'application/json' });

const restDefs = [
  { name: 'rest_profiles', method: 'GET', url: `${REST_BASE}/profiles?select=*&limit=1`, headers: restAuthHeaders, body: null },
  { name: 'rest_transactions', method: 'GET', url: `${REST_BASE}/transactions?select=*&limit=50`, headers: restAuthHeaders, body: null },
  { name: 'rest_contracts', method: 'GET', url: `${REST_BASE}/contracts?select=*&limit=50`, headers: restAuthHeaders, body: null },
  { name: 'rest_balances', method: 'GET', url: `${REST_BASE}/balances?select=*&limit=50`, headers: restAuthHeaders, body: null },
  { name: 'rest_internal_transfers', method: 'GET', url: `${REST_BASE}/internal_transfers?select=*&limit=50`, headers: restAuthHeaders, body: null },
  {
    name: 'rpc_sponsor_lookup', method: 'POST', url: `${REST_BASE}/rpc/sponsor_lookup`, headers: () => ({ ...restAnonHeaders(), 'Content-Type': 'application/json' }),
    body: () => JSON.stringify({ p_username: Math.random() < 0.7 ? 'BitFi' : `x${Math.floor(Math.random() * 1e9)}` }),
  },
  {
    name: 'rpc_sponsor_card', method: 'POST', url: `${REST_BASE}/rpc/sponsor_card`, headers: () => ({ ...restAnonHeaders(), 'Content-Type': 'application/json' }),
    body: () => JSON.stringify({ p_username: Math.random() < 0.7 ? 'BitFi' : `x${Math.floor(Math.random() * 1e9)}` }),
  },
  {
    name: 'rpc_my_network_member_search', method: 'POST', url: `${REST_BASE}/rpc/my_network_member_search`, headers: () => ({ ...restAuthHeaders(), 'Content-Type': 'application/json' }),
    body: () => JSON.stringify({ p_query: Math.random() < 0.5 ? 'a' : 'BitFi', p_limit: 50 }),
  },
  {
    name: 'rpc_my_rank', method: 'POST', url: `${REST_BASE}/rpc/my_rank`, headers: () => ({ ...restAuthHeaders(), 'Content-Type': 'application/json' }), body: () => '{}',
  },
];

for (const d of restDefs) {
  allRoutes.push({
    kind: 'rest',
    name: d.name,
    def: d,
    perMin: REST_PER_MIN,
    nextDue: 0,
    pausedUntil: 0,
    backoffMs: 0,
    sent: 0,
    ok: 0,
    c401: 0,
    c429: 0,
    c4xx: 0,
    c5xx: 0,
    cErr: 0,
    lastStatus: 0,
    lastMs: 0,
  });
}

const routes = allRoutes.filter((_, i) => i % SHARDS === SHARD);

const totals = {
  sent: 0, ok: 0, c401: 0, c429: 0, c4xx: 0, c5xx: 0, cErr: 0, timeouts: 0,
  statuses: {},
};
let win = { sent: 0, ok: 0, c429: 0, c4xx: 0, c5xx: 0, cErr: 0, timeouts: 0 };
const start = Date.now();
let inFlight = 0;
let samples5xx = 0;
let samples429 = 0;
let refreshState = { attempted: false, at: 0, ok: false };
let lastAuthFailLog = 0;

function log(msg) {
  console.log(`[${new Date().toISOString()}] shard=${SHARD} ${msg}`);
}

function parseRetryMs(res) {
  const ra = res.headers.get('retry-after');
  if (ra) {
    const n = Number(ra);
    if (Number.isFinite(n) && n >= 0) return Math.min(n * 1000, 90000);
    const d = Date.parse(ra);
    if (Number.isFinite(d)) return Math.max(0, Math.min(d - Date.now(), 90000));
  }
  const xr = res.headers.get('x-ratelimit-reset');
  if (xr) {
    const n = Number(xr);
    if (Number.isFinite(n) && n >= 0) {
      if (n > 1e9) return Math.max(0, Math.min(n * 1000 - Date.now(), 90000));
      return Math.min(n * 1000, 90000);
    }
  }
  return -1;
}

async function tryRefresh(reason) {
  if (!REFRESH_TOKEN || refreshState.attempted) return;
  if (Date.now() - refreshState.at < 15000) return;
  refreshState.attempted = true;
  refreshState.at = Date.now();
  try {
    const res = await fetch(`${AUTH_BASE}/auth/v1/token?grant_type=refresh_token`, {
      method: 'POST',
      headers: { apikey: ANON_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: REFRESH_TOKEN }),
      signal: AbortSignal.timeout(12000),
    });
    const txt = await res.text();
    if (res.ok) {
      const data = JSON.parse(txt);
      if (data.access_token) {
        currentToken = data.access_token;
        refreshState.ok = true;
        log(`[refresh] ${reason} ok new_exp=${data.expires_at || '?'} expires_in=${data.expires_in || '?'}`);
        return;
      }
    }
    log(`[refresh] ${reason} failed status=${res.status} body=${txt.slice(0, 120)}`);
  } catch (e) {
    log(`[refresh] ${reason} error=${String(e && e.message || e).slice(0, 120)}`);
  }
}

async function hit(route) {
  inFlight++;
  totals.sent++;
  win.sent++;
  route.sent++;
  const t0 = Date.now();
  let url;
  let headers;
  let method = 'GET';
  let body;
  if (route.kind === 'api') {
    url = API_BASE + route.path;
    headers = {
      Accept: 'application/json, text/plain, */*',
      'Cache-Control': 'no-cache',
      Pragma: 'no-cache',
      Origin: 'https://bitfifinance.com',
      Referer: route.path.startsWith('/admin/') ? 'https://bitfifinance.com/admin' : 'https://bitfifinance.com/',
      'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    };
    if (route.auth) headers.Authorization = `Bearer ${currentToken}`;
  } else {
    const d = route.def;
    url = d.url;
    method = d.method;
    headers = d.headers();
    body = d.body ? d.body() : undefined;
    headers['User-Agent'] = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
  }
  try {
    const res = await fetch(url, {
      method,
      headers,
      body,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const status = res.status;
    route.lastStatus = status;
    totals.statuses[status] = (totals.statuses[status] || 0) + 1;
    if (status === 429) {
      route.c429++; win.c429++; totals.c429++;
      let wait = parseRetryMs(res);
      if (wait < 0) wait = route.backoffMs ? Math.min(route.backoffMs * 2, 60000) : 5000;
      route.backoffMs = wait;
      route.pausedUntil = Date.now() + wait + 250 + Math.random() * 500;
      if (samples429 < 6) {
        samples429++;
        log(`429 route=${route.name} ms=${Date.now() - t0} limit=${res.headers.get('x-ratelimit-limit') || ''} reset=${res.headers.get('x-ratelimit-reset') || ''} retry-after=${res.headers.get('retry-after') || ''} cf-ray=${res.headers.get('cf-ray') || ''}`);
      }
      await res.arrayBuffer().catch(() => {});
    } else {
      route.backoffMs = 0;
      if (status >= 500) {
        route.c5xx++; win.c5xx++; totals.c5xx++;
        const txt = await res.text().catch(() => '');
        if (samples5xx < 20) {
          samples5xx++;
          log(`5xx route=${route.name} status=${status} ms=${Date.now() - t0} cf-ray=${res.headers.get('cf-ray') || ''} retry-after=${res.headers.get('retry-after') || ''} body=${txt.replace(/\s+/g, ' ').slice(0, 160)}`);
        }
      } else if (status === 401) {
        route.c401++; win.c4xx++; totals.c401++; totals.c4xx++;
        await res.arrayBuffer().catch(() => {});
        if (totals.c401 >= 20 && Date.now() - lastAuthFailLog > 5000) {
          lastAuthFailLog = Date.now();
          if (!refreshState.attempted) {
            log(`[auth] 401 count=${totals.c401} token may be expired; attempting refresh`);
            tryRefresh('401-watch');
          }
        }
      } else if (status >= 400) {
        route.c4xx++; win.c4xx++; totals.c4xx++;
        await res.arrayBuffer().catch(() => {});
      } else {
        route.ok++; win.ok++; totals.ok++;
        await res.arrayBuffer().catch(() => {});
      }
    }
    route.lastMs = Date.now() - t0;
  } catch (e) {
    route.cErr++; win.cErr++; totals.cErr++;
    route.lastMs = Date.now() - t0;
    const isTimeout = e && (e.name === 'TimeoutError' || /timeout/i.test(String(e.message)));
    if (isTimeout) { totals.timeouts++; win.timeouts++; }
    const key = isTimeout ? 'timeout' : 'neterr';
    totals.statuses[key] = (totals.statuses[key] || 0) + 1;
  } finally {
    inFlight--;
  }
}

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

for (const r of routes) r.nextDue = start + Math.random() * (60000 / r.perMin);

const tick = setInterval(() => {
  if (inFlight >= CONCURRENCY) return;
  const now = Date.now();
  const due = shuffle(routes.filter((r) => now >= r.nextDue && now >= r.pausedUntil));
  for (const r of due) {
    if (inFlight >= CONCURRENCY) break;
    r.nextDue = now + (60000 / r.perMin) * (0.9 + Math.random() * 0.2);
    hit(r);
  }
}, 25);

function topStatuses() {
  return Object.entries(totals.statuses)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([k, v]) => `${k}:${v}`)
    .join(',');
}

function statsLine() {
  const elapsed = Math.max(0.001, (Date.now() - start) / 1000);
  const rps = (totals.sent / elapsed).toFixed(2);
  const wrps = (win.sent / (LOG_EVERY_MS / 1000)).toFixed(2);
  const now = Date.now();
  const paused = routes.filter((r) => now < r.pausedUntil).length;
  return `sent=${totals.sent} ok=${totals.ok} 401=${totals.c401} 429=${totals.c429} 4xx=${totals.c4xx} 5xx=${totals.c5xx} timeouts=${totals.timeouts} err=${totals.cErr} rps=${rps} win_rps=${wrps} paused=${paused}/${routes.length} inflight=${inFlight} statuses={${topStatuses()}}`;
}

let done = false;
function finish(code) {
  if (done) return;
  done = true;
  clearInterval(tick);
  clearInterval(logTimer);
  clearTimeout(endTimer);
  log(`[final] ${statsLine()}`);
  const per = routes.map((r) => `${r.name} sent=${r.sent} ok=${r.ok} 401=${r.c401} 429=${r.c429} 4xx=${r.c4xx} 5xx=${r.c5xx} err=${r.cErr} last=${r.lastStatus}/${r.lastMs}ms`);
  console.log(`[final-routes] ${per.join(' | ')}`);
  process.exit(code);
}

const logTimer = setInterval(() => {
  log(statsLine());
  win = { sent: 0, ok: 0, c429: 0, c4xx: 0, c5xx: 0, cErr: 0, timeouts: 0 };
}, LOG_EVERY_MS);

const endTimer = setTimeout(() => finish(0), DURATION_MS);

process.on('SIGTERM', () => finish(0));
process.on('SIGINT', () => finish(0));

(async () => {
  let ip = 'unknown';
  try {
    const r = await fetch('https://api.ipify.org?format=json', { signal: AbortSignal.timeout(6000) });
    if (r.ok) ip = (await r.json()).ip || 'unknown';
  } catch (_) {}
  log(`[start] ip=${ip} shard=${SHARD}/${SHARDS} routes=${routes.length} concurrency=${CONCURRENCY} targetPerMin=${TARGET_PER_MIN} adminPerMin=${ADMIN_PER_MIN} restPerMin=${REST_PER_MIN} durationMs=${DURATION_MS} timeoutMs=${TIMEOUT_MS} sub=${sub} tokenExp=${(() => { try { return JSON.parse(Buffer.from(currentToken.split('.')[1], 'base64url').toString('utf8')).exp; } catch (_) { return 0; } })()}`);
  log(`route order: ${routes.map((r) => r.name).join(' ')}`);
})();
