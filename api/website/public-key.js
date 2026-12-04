const crypto = require('crypto');

const ALGORITHM = 'rsa-oaep-aes-gcm-v1';
const MIN_RSA_BITS = 2048;
const PUBLIC_KEY_ENV = 'WEBSITE_VISIT_PUBLIC_KEY';
const PRIVATE_KEY_ENV = 'WEBSITE_VISIT_PRIVATE_KEY';

const jsonHeaders = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'public, max-age=3600, stale-while-revalidate=86400',
};

const normalizePem = (value, label) => {
  const raw = String(value || '').trim();
  if (!raw) return '';

  if (raw.includes('-----BEGIN')) {
    return raw.replace(/\\n/g, '\n');
  }

  const base64 = raw.replace(/\s+/g, '');
  const lines = base64.match(/.{1,64}/g)?.join('\n') || base64;
  return `-----BEGIN ${label}-----\n${lines}\n-----END ${label}-----`;
};

const resolvePublicKey = () => {
  const configuredPublicKey = process.env[PUBLIC_KEY_ENV];
  const configuredPrivateKey = process.env[PRIVATE_KEY_ENV];

  let keyObject;
  if (configuredPublicKey) {
    keyObject = crypto.createPublicKey(normalizePem(configuredPublicKey, 'PUBLIC KEY'));
  } else if (configuredPrivateKey) {
    keyObject = crypto.createPublicKey(normalizePem(configuredPrivateKey, 'PRIVATE KEY'));
  } else {
    const error = new Error(
      `Visit encryption is not configured. Set ${PUBLIC_KEY_ENV} or ${PRIVATE_KEY_ENV}.`,
    );
    error.code = 'CONFIG_MISSING';
    throw error;
  }

  if (keyObject.asymmetricKeyType !== 'rsa') {
    throw new Error('Visit encryption key must be an RSA key.');
  }

  const modulusLength = keyObject.asymmetricKeyDetails?.modulusLength || 0;
  if (modulusLength < MIN_RSA_BITS) {
    throw new Error(`Visit encryption key must be at least ${MIN_RSA_BITS} bits.`);
  }

  return keyObject
    .export({ type: 'spki', format: 'der' })
    .toString('base64');
};

const getAllowedOrigin = (request) => {
  const configuredOrigin = process.env.WEBSITE_VISIT_ALLOWED_ORIGIN || process.env.APP_ORIGIN || '';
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

const setCommonHeaders = (request, response) => {
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('Vary', 'Origin');

  const allowedOrigin = getAllowedOrigin(request);
  if (allowedOrigin) {
    response.setHeader('Access-Control-Allow-Origin', allowedOrigin);
  }
};

module.exports = async function handler(request, response) {
  setCommonHeaders(request, response);

  if (request.method === 'OPTIONS') {
    response.setHeader('Allow', 'GET, OPTIONS');
    response.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    response.setHeader('Access-Control-Allow-Headers', 'Accept, Content-Type');
    response.status(204).end();
    return;
  }

  if (request.method !== 'GET') {
    response.setHeader('Allow', 'GET, OPTIONS');
    response.status(405).json({ ok: false, error: 'Method not allowed.' });
    return;
  }

  try {
    const publicKey = resolvePublicKey();

    Object.entries(jsonHeaders).forEach(([name, value]) => {
      response.setHeader(name, value);
    });
    response.status(200).json({
      ok: true,
      algorithm: ALGORITHM,
      publicKey,
    });
  } catch (error) {
    const isConfigurationError = error?.code === 'CONFIG_MISSING';
    console.error('visit public-key API error:', error?.message || error);

    response.setHeader('Cache-Control', 'no-store');
    response.status(isConfigurationError ? 503 : 500).json({
      ok: false,
      error: isConfigurationError
        ? 'Visit encryption is not configured on the server.'
        : 'Visit encryption key is invalid.',
    });
  }
};
