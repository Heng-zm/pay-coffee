/**
 * Cloudflare Worker: public supporters API.
 *
 * This is a drop-in replacement for the old Render (and Vercel fallback)
 * supporters endpoint. It reads the Supabase REST API with an anon key and
 * returns a small, normalized JSON list:
 *
 *   GET /api/supporters?limit=100
 *
 * Environment (see wrangler.toml):
 *   SUPABASE_URL               Supabase project URL
 *   SUPABASE_ANON_KEY          Recommended public read key
 *   SUPABASE_SERVICE_ROLE_KEY  Optional fallback
 *   SUPABASE_SUPPORTERS_TABLE  Defaults to "supporters"
 *   ALLOWED_ORIGIN             Comma-separated origins or "*"
 */

const DEFAULT_LIMIT = 100;
const MAX_LIMIT = 100;
const CACHE_SECONDS = 30;
const SUPPORTER_FIELDS = 'id,name,amount,created_at';

const BASE_CORS_HEADERS = Object.freeze({
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Accept, Content-Type',
  'Access-Control-Max-Age': '86400',
  Vary: 'Origin',
});

const jsonResponse = (body, status, headers = {}) => new Response(JSON.stringify(body), {
  status,
  headers: {
    'Content-Type': 'application/json; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    ...headers,
  },
});

const getAllowedOrigin = (env, request) => {
  const configured = String(env.ALLOWED_ORIGIN || '').trim();
  const origin = request.headers.get('origin') || '';

  if (!configured || configured === '*') return '*';
  if (!origin) return '';

  const allowed = configured
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);

  return allowed.includes(origin) ? origin : '';
};

const corsHeaders = (env, request) => {
  const allowOrigin = getAllowedOrigin(env, request);
  const headers = { ...BASE_CORS_HEADERS };
  if (allowOrigin) headers['Access-Control-Allow-Origin'] = allowOrigin;
  return headers;
};

const sanitizeTableName = (value) => {
  const table = String(value || 'supporters').trim();
  return /^[a-zA-Z0-9_]+$/.test(table) ? table : 'supporters';
};

const getLimit = (request) => {
  let requested = null;

  try {
    requested = new URL(request.url).searchParams.get('limit');
  } catch (_error) {
    requested = null;
  }

  const parsed = Number.parseInt(requested, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return DEFAULT_LIMIT;
  return Math.min(MAX_LIMIT, Math.max(1, parsed));
};

const normalizeSupporter = (item, index) => {
  if (!item || typeof item !== 'object') return null;

  const amount = Number(item.amount ?? item.total ?? item.value ?? 0);
  const name = String(
    item.name || item.full_name || item.display_name || item.username || '',
  ).trim();

  if (!name || !Number.isFinite(amount) || amount <= 0) return null;

  return {
    id: item.id || `${name}-${amount}-${index}`,
    name,
    amount,
    created_at: item.created_at || item.createdAt || item.date || null,
  };
};

const fetchSupporters = async (env, limit) => {
  const supabaseUrl = String(env.SUPABASE_URL || '').replace(/\/+$/, '');
  const supabaseKey = env.SUPABASE_ANON_KEY || env.SUPABASE_SERVICE_ROLE_KEY || '';

  if (!supabaseUrl || !supabaseKey) {
    return { supporters: [], source: 'empty' };
  }

  const table = sanitizeTableName(env.SUPABASE_SUPPORTERS_TABLE);
  const url = `${supabaseUrl}/rest/v1/${table}?select=${SUPPORTER_FIELDS}&order=amount.desc&limit=${limit}`;

  const response = await fetch(url, {
    headers: {
      apikey: supabaseKey,
      Authorization: `Bearer ${supabaseKey}`,
      Accept: 'application/json',
    },
  });

  if (!response.ok) {
    throw new Error(`Supabase returned ${response.status}`);
  }

  const rows = await response.json();
  const supporters = Array.isArray(rows)
    ? rows.map(normalizeSupporter).filter(Boolean)
    : [];

  return { supporters, source: 'supabase' };
};

const getCache = () => {
  try {
    return typeof caches !== 'undefined' && caches.default ? caches.default : null;
  } catch (_error) {
    return null;
  }
};

// Origin is part of the cache key so a response cached for one origin never
// gets served with another origin's Access-Control-Allow-Origin header.
const cacheKeyFor = (request) => {
  const url = new URL(request.url);
  const origin = request.headers.get('origin') || '';
  if (origin) url.searchParams.set('__cors_origin', origin);
  return new Request(url.toString(), { method: 'GET' });
};

export async function handleRequest(request, env = {}, ctx = {}) {
  const cors = corsHeaders(env, request);

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: cors });
  }

  if (request.method !== 'GET') {
    return jsonResponse({ ok: false, error: 'Method not allowed.' }, 405, {
      ...cors,
      Allow: 'GET, OPTIONS',
      'Cache-Control': 'no-store',
    });
  }

  const configured = String(env.ALLOWED_ORIGIN || '').trim();
  const origin = request.headers.get('origin') || '';
  const originAllowed = !configured
    || configured === '*'
    || configured.split(',').map((value) => value.trim()).includes(origin);

  if (origin && !originAllowed) {
    return jsonResponse({ ok: false, error: 'Origin not allowed.' }, 403, {
      ...cors,
      'Cache-Control': 'no-store',
    });
  }

  const limit = getLimit(request);
  const cache = getCache();
  const cacheKey = cacheKeyFor(request);

  if (cache) {
    const cached = await cache.match(cacheKey);
    if (cached) return cached;
  }

  try {
    const { supporters, source } = await fetchSupporters(env, limit);
    const response = jsonResponse({ ok: true, supporters, source }, 200, {
      ...cors,
      'Cache-Control': source === 'supabase'
        ? `public, max-age=${CACHE_SECONDS}, s-maxage=${CACHE_SECONDS}, stale-while-revalidate=60`
        : 'public, max-age=10',
    });

    if (cache && source === 'supabase') {
      const cachePut = cache.put(cacheKey, response.clone());
      if (typeof ctx.waitUntil === 'function') ctx.waitUntil(cachePut);
      else await cachePut;
    }

    return response;
  } catch (error) {
    console.error('supporters worker error:', error?.message || error);
    return jsonResponse(
      { ok: false, supporters: [], error: 'Failed to fetch supporters.' },
      500,
      { ...cors, 'Cache-Control': 'no-store' },
    );
  }
}

const worker = {
  fetch: handleRequest,
};

export default worker;
