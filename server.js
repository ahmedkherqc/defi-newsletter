'use strict';

/**
 * Defi newsletter - server.
 *
 * All feeds are fetched here, server side, so the browser never hits a CORS
 * wall. Every source keeps its own cache entry: when a feed dies, its last good
 * items stay on the page (flagged stale) and the rest of the page is unaffected.
 *
 * The server also keeps a daily archive: one JSON snapshot per day under
 * data/, written the first time that day's news is fetched and refreshed while
 * that day is still today. Past days are read-only.
 */

const http = require('node:http');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');

const { activeSources, SHARK_TANK_SCOPE, FALLBACK_THRESHOLD, BLOCKED_OUTLETS } = require('./config/sources');
const { TIMEZONE, YOUTUBE } = require('./config/app');
const { fetchFeed } = require('./lib/feed');
const QUOTES = require('./config/quotes');
const { buildSections } = require('./lib/normalize');

const PORT = Number(process.env.PORT || 3000);
const CACHE_TTL_MS = Math.max(1, Number(process.env.CACHE_TTL_MINUTES || 10)) * 60 * 1000;
const THROTTLE_GAP_MS = 500;
const PUBLIC_DIR = path.join(__dirname, 'public');
const DATA_DIR = path.join(__dirname, 'data');
const YOUTUBE_TTL_MS = 30 * 60 * 1000;

/** id -> { items, fetchedAt, ok, error, lastSuccessAt } */
const sourceState = new Map();
let refreshInFlight = null;
let lastRefreshStartedAt = 0;
let youtubeCache = { at: 0, value: null };

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/* ------------------------------------------------------------------ archive */

fs.mkdirSync(DATA_DIR, { recursive: true });

/** The archive keys days in the app timezone, not the server's. */
function dayKey(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

function snapshotPath(dateKey) {
  return path.join(DATA_DIR, `${dateKey}.json`);
}

function isDayKey(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

async function saveSnapshot(payload) {
  const date = dayKey();
  if (!payload.sections.some((section) => section.items.length)) return;
  const snapshot = {
    date,
    timezone: TIMEZONE,
    generatedAt: payload.generatedAt,
    sections: payload.sections.map((section) => ({
      id: section.id,
      usedFallback: section.usedFallback,
      counts: section.counts,
      items: section.items,
    })),
  };
  try {
    await fsp.writeFile(snapshotPath(date), JSON.stringify(snapshot));
  } catch (error) {
    console.error('could not write snapshot', date, error.message);
  }
}

async function listArchive() {
  let files = [];
  try {
    files = await fsp.readdir(DATA_DIR);
  } catch {
    return { timezone: TIMEZONE, today: dayKey(), days: [] };
  }

  const days = [];
  for (const file of files) {
    const date = file.replace(/\.json$/, '');
    if (!file.endsWith('.json') || !isDayKey(date)) continue;
    try {
      const snapshot = JSON.parse(await fsp.readFile(path.join(DATA_DIR, file), 'utf8'));
      const counts = {};
      let total = 0;
      for (const section of snapshot.sections || []) {
        counts[section.id] = section.items ? section.items.length : 0;
        total += counts[section.id];
      }
      days.push({ date, generatedAt: snapshot.generatedAt || null, counts, total });
    } catch {
      // A half-written file must not break the calendar.
    }
  }

  days.sort((a, b) => (a.date < b.date ? 1 : -1));
  return { timezone: TIMEZONE, today: dayKey(), days };
}

async function readSnapshot(dateKeyValue) {
  if (!isDayKey(dateKeyValue)) return null;
  try {
    return JSON.parse(await fsp.readFile(snapshotPath(dateKeyValue), 'utf8'));
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------- feeds */

function applyResult(result) {
  const id = result.source.id;
  const previous = sourceState.get(id);
  const now = Date.now();

  if (result.ok) {
    sourceState.set(id, {
      items: result.items,
      fetchedAt: now,
      ok: true,
      error: null,
      lastSuccessAt: now,
    });
    return;
  }

  sourceState.set(id, {
    // A dead feed keeps serving its last good items rather than blanking out.
    items: previous ? previous.items : [],
    fetchedAt: now,
    ok: false,
    error: result.error || 'unknown error',
    lastSuccessAt: previous ? previous.lastSuccessAt : null,
  });
}

async function refreshAll() {
  if (refreshInFlight) return refreshInFlight;

  refreshInFlight = (async () => {
    lastRefreshStartedAt = Date.now();
    const sources = activeSources();

    const groups = new Map();
    for (const source of sources) {
      const key = source.throttle || `solo:${source.id}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(source);
    }

    const tasks = [];
    for (const [key, list] of groups) {
      if (key.startsWith('solo:')) {
        tasks.push(fetchFeed(list[0]).then(applyResult));
      } else {
        tasks.push(
          (async () => {
            for (let i = 0; i < list.length; i += 1) {
              if (i > 0) await sleep(THROTTLE_GAP_MS);
              const result = await fetchFeed(list[i]);
              applyResult(result);
            }
          })()
        );
      }
    }

    await Promise.all(tasks);
  })();

  try {
    await refreshInFlight;
  } finally {
    refreshInFlight = null;
  }
}

function needsRefresh() {
  const sources = activeSources();
  return sources.some((source) => {
    const state = sourceState.get(source.id);
    return !state || Date.now() - state.fetchedAt > CACHE_TTL_MS;
  });
}

async function getNews({ waitForFresh = true } = {}) {
  const empty = sourceState.size === 0;
  if (empty) {
    await refreshAll();
  } else if (needsRefresh()) {
    if (waitForFresh) await refreshAll();
    else refreshAll().catch(() => {});
  }

  const sources = activeSources();
  const results = sources.map((source) => {
    const state = sourceState.get(source.id) || { items: [], ok: false, error: 'not fetched yet' };
    return { source, items: state.items, ok: state.ok, error: state.error };
  });

  const now = Date.now();
  const sections = buildSections(results, { now, fallbackThreshold: FALLBACK_THRESHOLD, blockedOutlets: BLOCKED_OUTLETS });

  return {
    app: 'Defi newsletter',
    generatedAt: new Date(now).toISOString(),
    cacheTtlMinutes: CACHE_TTL_MS / 60000,
    timezone: TIMEZONE,
    sharkTankScope: SHARK_TANK_SCOPE,
    sections,
    sources: sources.map((source) => {
      const state = sourceState.get(source.id) || {};
      return {
        id: source.id,
        name: source.name,
        section: source.section,
        group: source.group || null,
        region: source.region,
        ok: Boolean(state.ok),
        error: state.ok ? null : state.error || 'not fetched yet',
        itemCount: (state.items || []).length,
        lastSuccessAt: state.lastSuccessAt ? new Date(state.lastSuccessAt).toISOString() : null,
        stale: !state.ok && Boolean(state.items && state.items.length),
      };
    }),
  };
}

/* ----------------------------------------------------------------- youtube */

/** Reads a channel's newest upload from its public RSS feed. */
async function newestChannelVideo(channelId) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${channelId}`, {
      signal: controller.signal,
      headers: { 'user-agent': 'Mozilla/5.0 (compatible; NewsDesk/1.0)' },
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const xml = await response.text();
    const entry = (xml.match(/<entry>[\s\S]*?<\/entry>/) || [''])[0];
    const videoId = (entry.match(/<yt:videoId>([\w-]{11})<\/yt:videoId>/) || [])[1];
    const title = (entry.match(/<title>([^<]+)<\/title>/) || [])[1];
    if (!videoId) throw new Error('no video in channel feed');
    return { videoId, title: title || '' };
  } finally {
    clearTimeout(timer);
  }
}

async function resolveYouTube() {
  if (youtubeCache.value && Date.now() - youtubeCache.at < YOUTUBE_TTL_MS) return youtubeCache.value;

  let value = null;
  if (YOUTUBE.videoId) {
    value = { mode: 'video', videoId: YOUTUBE.videoId, title: '', query: '' };
  } else if (YOUTUBE.playlistId) {
    value = { mode: 'playlist', playlistId: YOUTUBE.playlistId, title: '', query: '' };
  } else if (YOUTUBE.channelId) {
    try {
      const video = await newestChannelVideo(YOUTUBE.channelId);
      value = { mode: 'video', videoId: video.videoId, title: video.title, query: '' };
    } catch (error) {
      value = null;
    }
  }

  if (!value) {
    // YouTube retired the embedded search player, so this mode links out instead
    // of rendering an error box.
    value = {
      mode: 'search',
      query: YOUTUBE.searchQuery || 'news summary',
      title: '',
      searchUrl: `https://www.youtube.com/results?search_query=${encodeURIComponent(YOUTUBE.searchQuery || 'news summary')}`,
    };
  }

  youtubeCache = { at: Date.now(), value };
  return value;
}

/* ------------------------------------------------------------------ routes */

function applyQueryFilters(payload, params) {
  const section = (params.get('section') || 'all').toLowerCase();
  const region = (params.get('region') || 'all').toLowerCase();
  const query = (params.get('q') || '').trim().toLowerCase();
  const limit = Number(params.get('limit') || 0);

  const sections = payload.sections
    .filter((entry) => section === 'all' || entry.id === section)
    .map((entry) => {
      let items = entry.items;
      if (region === 'eg' || region === 'world') {
        items = items.filter((item) => item.region === region);
      }
      if (query) {
        items = items.filter((item) =>
          `${item.title} ${item.summary} ${item.outlet}`.toLowerCase().includes(query)
        );
      }
      if (limit > 0) items = items.slice(0, limit);
      return {
        ...entry,
        items,
        counts: {
          total: items.length,
          eg: items.filter((item) => item.region === 'eg').length,
          world: items.filter((item) => item.region === 'world').length,
        },
      };
    });

  return { ...payload, sections };
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

function sendJson(res, status, body) {
  const data = JSON.stringify(body);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': Buffer.byteLength(data),
  });
  res.end(data);
}

function serveStatic(req, res, pathname) {
  const relative = pathname === '/' ? 'index.html' : decodeURIComponent(pathname).replace(/^\/+/, '');
  const filePath = path.join(PUBLIC_DIR, relative);

  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403).end('forbidden');
    return;
  }

  fs.readFile(filePath, (error, data) => {
    if (error) {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('not found');
      return;
    }
    res.writeHead(200, {
      'content-type': MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream',
      'cache-control': 'no-cache',
    });
    res.end(data);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);

  if (url.pathname === '/api/news') {
    try {
      const force = url.searchParams.get('refresh') === '1';
      if (force) await refreshAll();
      const payload = await getNews({ waitForFresh: true });
      payload.youtube = await resolveYouTube();
      saveSnapshot(payload).catch(() => {});
      sendJson(res, 200, applyQueryFilters(payload, url.searchParams));
    } catch (error) {
      sendJson(res, 500, { error: 'feed refresh failed', detail: String(error && error.message) });
    }
    return;
  }

  if (url.pathname === '/api/archive') {
    try {
      sendJson(res, 200, await listArchive());
    } catch (error) {
      sendJson(res, 500, { error: 'archive unavailable', detail: String(error && error.message) });
    }
    return;
  }

  if (url.pathname.startsWith('/api/archive/')) {
    const dateKeyValue = url.pathname.replace('/api/archive/', '').replace(/\/+$/, '');
    const snapshot = await readSnapshot(dateKeyValue);
    if (!snapshot) {
      sendJson(res, 404, { error: 'no snapshot for that day', date: dateKeyValue });
      return;
    }
    sendJson(res, 200, { ...snapshot, readOnly: snapshot.date !== dayKey() });
    return;
  }

  if (url.pathname === '/api/quotes') {
    sendJson(res, 200, { quotes: QUOTES });
    return;
  }

  if (url.pathname === '/api/health') {
    sendJson(res, 200, {
      ok: true,
      sources: activeSources().length,
      cached: sourceState.size,
      timezone: TIMEZONE,
      lastRefreshStartedAt: lastRefreshStartedAt ? new Date(lastRefreshStartedAt).toISOString() : null,
    });
    return;
  }

  if (url.pathname === '/favicon.ico') {
    res.writeHead(204).end();
    return;
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { 'content-type': 'text/plain; charset=utf-8' }).end('method not allowed');
    return;
  }

  serveStatic(req, res, url.pathname);
});

// Warm the cache so the first page load is already populated.
refreshAll()
  .then(() => getNews({ waitForFresh: false }))
  .then((payload) => saveSnapshot(payload))
  .catch(() => {});

server.listen(PORT, () => {
  console.log(`Defi newsletter running on http://localhost:${PORT}`);
  console.log(
    `Sources: ${activeSources().length} | cache: ${CACHE_TTL_MS / 60000} min | shark tank: ${SHARK_TANK_SCOPE} | archive: ${DATA_DIR} (${TIMEZONE})`
  );
});

function shutdown() {
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 3000).unref();
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
