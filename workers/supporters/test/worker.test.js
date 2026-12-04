import test from 'node:test';
import assert from 'node:assert/strict';
import { handleRequest } from '../src/index.js';

const env = {
  SUPABASE_URL: 'https://project.supabase.co',
  SUPABASE_ANON_KEY: 'anon-key',
  SUPABASE_SUPPORTERS_TABLE: 'supporters',
  ALLOWED_ORIGIN: 'https://pay-coffee-topaz.vercel.app',
};

const makeRequest = (
  url = 'https://worker.example/api/supporters?limit=5',
  init = {},
) => new Request(url, init);

const mockSupabase = (t, rows) => {
  const originalFetch = globalThis.fetch;
  const calls = [];

  globalThis.fetch = async (url, options) => {
    calls.push({ url, options });
    return new Response(JSON.stringify(rows), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  t.after(() => {
    globalThis.fetch = originalFetch;
  });

  return calls;
};

test('returns normalized supporters from Supabase', async (t) => {
  const calls = mockSupabase(t, [
    { id: 1, name: 'Sok', amount: 5, created_at: '2026-01-01' },
    { id: 2, name: '   ', amount: 3 },
    { id: 3, name: 'Dara', amount: 0 },
  ]);

  const response = await handleRequest(makeRequest(), env);
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.ok, true);
  assert.equal(body.source, 'supabase');
  assert.deepEqual(body.supporters, [
    { id: 1, name: 'Sok', amount: 5, created_at: '2026-01-01' },
  ]);
  assert.match(calls[0].url, /limit=5/);
  assert.equal(calls[0].options.headers.apikey, 'anon-key');
});

test('clamps the limit to 100', async (t) => {
  const calls = mockSupabase(t, []);

  await handleRequest(
    makeRequest('https://worker.example/api/supporters?limit=100000'),
    env,
  );

  assert.match(calls[0].url, /limit=100/);
});

test('returns an empty list when Supabase is not configured', async () => {
  const response = await handleRequest(makeRequest(), {});
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.deepEqual(body.supporters, []);
  assert.equal(body.source, 'empty');
});

test('rejects non-GET methods', async () => {
  const response = await handleRequest(
    makeRequest('https://worker.example/api/supporters', { method: 'POST' }),
    env,
  );

  assert.equal(response.status, 405);
});

test('answers CORS preflight', async () => {
  const response = await handleRequest(
    makeRequest('https://worker.example/api/supporters', {
      method: 'OPTIONS',
      headers: { Origin: 'https://pay-coffee-topaz.vercel.app' },
    }),
    env,
  );

  assert.equal(response.status, 204);
  assert.equal(
    response.headers.get('Access-Control-Allow-Origin'),
    'https://pay-coffee-topaz.vercel.app',
  );
});

test('rejects unknown origins', async () => {
  const response = await handleRequest(
    makeRequest('https://worker.example/api/supporters', {
      headers: { Origin: 'https://evil.example' },
    }),
    env,
  );

  assert.equal(response.status, 403);
});

test('hides upstream errors', async (t) => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response('nope', { status: 502 });

  t.after(() => {
    globalThis.fetch = originalFetch;
  });

  const originalError = console.error;
  console.error = () => {};
  t.after(() => {
    console.error = originalError;
  });

  const response = await handleRequest(makeRequest(), env);
  const body = await response.json();

  assert.equal(response.status, 500);
  assert.equal(body.error, 'Failed to fetch supporters.');
});

test('uses only the apikey header for a publishable key', async (t) => {
  const calls = mockSupabase(t, []);

  await handleRequest(makeRequest(), {
    ...env,
    SUPABASE_ANON_KEY: undefined,
    SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
  });

  assert.equal(calls[0].options.headers.apikey, 'sb_publishable_test');
  assert.equal(calls[0].options.headers.Authorization, undefined);
});

test('retries without ORDER BY when the amount column is missing', async (t) => {
  const originalFetch = globalThis.fetch;
  const calls = [];

  globalThis.fetch = async (url) => {
    calls.push(url);
    if (calls.length === 1) {
      return new Response(
        JSON.stringify({ message: 'column donations.amount does not exist' }),
        { status: 400, headers: { 'Content-Type': 'application/json' } },
      );
    }

    return new Response(
      JSON.stringify([{ id: 1, name: 'Sok', amount: 5 }]),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  };

  t.after(() => {
    globalThis.fetch = originalFetch;
  });

  const response = await handleRequest(makeRequest(), env);
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(calls.length, 2);
  assert.match(calls[0], /order=amount\.desc/);
  assert.doesNotMatch(calls[1], /order=/);
  assert.equal(body.supporters[0].name, 'Sok');
});
