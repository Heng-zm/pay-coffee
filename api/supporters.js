const DEFAULT_LIMIT = 100;
const MAX_LIMIT = 100;

const safeJson = (res, status, data, cacheControl = 'public, max-age=0, s-maxage=30, stale-while-revalidate=60') => {
  res.status(status);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', cacheControl);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(JSON.stringify(data));
};

const getAllowedOrigin = (request) => {
  const configuredOrigin = process.env.APP_ORIGIN || process.env.WEBSITE_VISIT_ALLOWED_ORIGIN || '';
  const origin = request.headers?.origin || '';

  if (configuredOrigin) return origin === configuredOrigin ? origin : '';
  if (!origin) return '';

  try {
    const originUrl = new URL(origin);
    const host = request.headers?.['x-forwarded-host'] || request.headers?.host || '';
    return host && originUrl.host === host ? origin : '';
  } catch (_error) {
    return '';
  }
};

const sanitizeTableName = (value) => {
  const table = String(value || 'donations').trim();
  return /^[a-zA-Z0-9_]+$/.test(table) ? table : 'donations';
};

const getLimit = (value) => {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return DEFAULT_LIMIT;
  return Math.min(MAX_LIMIT, Math.max(1, parsed));
};

const normalizeSupporter = (item, index) => {
  if (!item || typeof item !== 'object') return null;

  const amount = Number(item.amount ?? item.total ?? item.value ?? 0);
  const name = String(
    item.name || item.full_name || item.display_name || item.username || item.supporter_name || '',
  ).trim();

  if (!name || !Number.isFinite(amount) || amount <= 0) return null;

  const supporter = {
    id: item.id || `${name}-${amount}-${index}`,
    name,
    amount,
    created_at: item.created_at || item.createdAt || item.date || null,
  };

  const currency = item.currency || item.currency_code;
  if (currency) supporter.currency = String(currency).toUpperCase();

  const message = item.message || item.note;
  if (message) supporter.message = String(message);

  const paymentMethod = item.payment_method || item.paymentMethod;
  if (paymentMethod) supporter.payment_method = String(paymentMethod);

  const avatarUrl = item.avatar_url || item.avatarUrl;
  if (avatarUrl) supporter.avatar_url = String(avatarUrl);

  return supporter;
};

module.exports = async function handler(req, res) {
  const allowedOrigin = getAllowedOrigin(req);
  res.setHeader('Vary', 'Origin');
  if (allowedOrigin) res.setHeader('Access-Control-Allow-Origin', allowedOrigin);

  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Accept, Content-Type');
    res.status(204).end();
    return;
  }

  if (req.method !== 'GET') {
    safeJson(res, 405, { ok: false, error: 'Method not allowed.' }, 'no-store');
    return;
  }

  const supabaseUrl = String(process.env.SUPABASE_URL || '').replace(/\/+$/, '');
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY
    || process.env.SUPABASE_PUBLISHABLE_KEY
    || process.env.SUPABASE_ANON_KEY
    || '';
  const table = sanitizeTableName(process.env.SUPABASE_SUPPORTERS_TABLE);
  const limit = getLimit(req.query?.limit);

  if (!supabaseUrl || !supabaseKey) {
    safeJson(res, 200, { ok: true, supporters: [], source: 'empty' });
    return;
  }

  try {
    const headers = {
      apikey: supabaseKey,
      Accept: 'application/json',
    };

    if (!supabaseKey.startsWith('sb_publishable_')) {
      headers.Authorization = `Bearer ${supabaseKey}`;
    }

    const buildUrl = (order) => {
      const orderClause = order ? `&order=${order}` : '';
      return `${supabaseUrl}/rest/v1/${table}?select=*${orderClause}&limit=${limit}`;
    };

    let response = await fetch(buildUrl('amount.desc'), { headers });

    if (response.status === 400) {
      await response.text?.().catch?.(() => '');
      response = await fetch(buildUrl(''), { headers });
    }

    if (!response.ok) {
      throw new Error(`Supabase returned ${response.status}`);
    }

    const rows = await response.json();
    const supporters = Array.isArray(rows)
      ? rows.map(normalizeSupporter).filter(Boolean)
      : [];

    safeJson(res, 200, { ok: true, supporters, source: 'supabase' });
  } catch (error) {
    console.error('supporters API error:', error?.message || error);
    safeJson(res, 500, {
      ok: false,
      supporters: [],
      error: 'Failed to fetch supporters.',
    }, 'no-store');
  }
};
