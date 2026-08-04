const handler = require('./supporters');

const createResponse = () => {
  const response = {
    body: null,
    statusCode: null,
    setHeader: jest.fn(),
    status: jest.fn((statusCode) => {
      response.statusCode = statusCode;
      return response;
    }),
    end: jest.fn((body) => {
      response.body = body ? JSON.parse(body) : null;
      return response;
    }),
  };
  return response;
};

describe('supporters API', () => {
  const originalFetch = global.fetch;
  const originalUrl = process.env.SUPABASE_URL;
  const originalKey = process.env.SUPABASE_ANON_KEY;

  beforeEach(() => {
    process.env.SUPABASE_URL = 'https://project.supabase.co';
    process.env.SUPABASE_ANON_KEY = 'anon-key';
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  });

  afterAll(() => {
    global.fetch = originalFetch;
    if (originalUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = originalUrl;
    if (originalKey === undefined) delete process.env.SUPABASE_ANON_KEY;
    else process.env.SUPABASE_ANON_KEY = originalKey;
  });

  test('clamps the requested result limit', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: jest.fn().mockResolvedValue([]),
    });
    const response = createResponse();

    await handler({ method: 'GET', query: { limit: '1000' } }, response);

    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringContaining('limit=100'),
      expect.any(Object),
    );
    expect(response.statusCode).toBe(200);
  });

  test('does not expose upstream error details', async () => {
    global.fetch = jest.fn().mockRejectedValue(new Error('secret database detail'));
    const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const response = createResponse();

    await handler({ method: 'GET', query: {} }, response);

    expect(response.statusCode).toBe(500);
    expect(response.body.error).toBe('Failed to fetch supporters.');
    expect(JSON.stringify(response.body)).not.toContain('secret database detail');
    consoleSpy.mockRestore();
  });
});
