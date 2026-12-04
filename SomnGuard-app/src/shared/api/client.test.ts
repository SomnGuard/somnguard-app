import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';

type Client = typeof import('@/shared/api/client');
let client: Client;
let persisted: {
  persistStoredTokens: jest.MockedFunction<(accessToken: string | null, refreshToken: string | null) => void>;
  clearStoredTokens: jest.MockedFunction<() => void>;
};
let fetchMock: jest.MockedFunction<typeof fetch>;

function response(status: number, body?: unknown, textOverride?: string): Response {
  const text = textOverride ?? (body === undefined ? '' : JSON.stringify(body));
  return {
    status,
    ok: status >= 200 && status < 300,
    text: jest.fn(async () => text),
    json: jest.fn(async () => body),
  } as unknown as Response;
}

function loadClient() {
  jest.resetModules();
  process.env.EXPO_PUBLIC_API_URL = 'http://api.local';
  jest.doMock('@/shared/api/sessionStore', () => ({ persistStoredTokens: jest.fn(), clearStoredTokens: jest.fn() }));
  // The module must load after the env var and token-store mock are installed.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  client = require('@/shared/api/client') as Client;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  persisted = require('@/shared/api/sessionStore');
}

describe('shared API client', () => {
  beforeEach(() => {
    loadClient();
    fetchMock = jest.fn() as jest.MockedFunction<typeof fetch>;
    Object.defineProperty(globalThis, 'fetch', { configurable: true, writable: true, value: fetchMock });
  });

  afterEach(() => { delete process.env.EXPO_PUBLIC_API_URL; });

  it('requires an API URL before the client can load', () => {
    jest.resetModules();
    delete process.env.EXPO_PUBLIC_API_URL;
    jest.isolateModules(() => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      expect(() => require('@/shared/api/client')).toThrow('EXPO_PUBLIC_API_URL no definida');
    });
  });

  it('keeps tokens in memory and mirrors set/clear operations to storage', () => {
    client.setTokens('access-1', 'refresh-1');
    expect(client.tokenStore).toEqual({ accessToken: 'access-1', refreshToken: 'refresh-1' });
    expect(persisted.persistStoredTokens).toHaveBeenCalledWith('access-1', 'refresh-1');
    client.clearTokens();
    expect(client.tokenStore).toEqual({ accessToken: null, refreshToken: null });
    expect(persisted.clearStoredTokens).toHaveBeenCalledTimes(1);
  });

  it('adds JSON and bearer headers and returns parsed success data', async () => {
    client.setTokens('access-1', 'refresh-1');
    fetchMock.mockResolvedValue(response(200, { ok: true }));
    await expect(client.apiFetch('/api/v1/me')).resolves.toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledWith('http://api.local/api/v1/me', expect.objectContaining({
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer access-1' },
      signal: expect.any(AbortSignal),
    }));
  });

  it('returns undefined for 204 and preserves caller headers', async () => {
    fetchMock.mockResolvedValue(response(204));
    await expect(client.apiFetch('/empty', { headers: { Accept: 'application/json' } })).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenCalledWith('http://api.local/empty', expect.objectContaining({ headers: { 'Content-Type': 'application/json', Accept: 'application/json' } }));
  });

  it.each(['Failed to fetch', 'Network request failed', 'ETIMEDOUT'])('sanitizes network failure “%s”', async (message) => {
    fetchMock.mockRejectedValue(new Error(message));
    await expect(client.apiFetch('/private')).rejects.toMatchObject({ status: 0, message: expect.stringContaining('No hay conexión') });
  });

  it('maps abort to a connection error without exposing the URL', async () => {
    const error = new Error('aborted'); error.name = 'AbortError';
    fetchMock.mockRejectedValue(error);
    await expect(client.apiFetch('/private')).rejects.toMatchObject({ status: 0, message: expect.stringContaining('No hay conexión') });
  });

  it('silently refreshes an expired access token and retries once', async () => {
    client.setTokens('expired', 'refresh-1');
    fetchMock.mockResolvedValueOnce(response(401, { message: 'expired' }));
    fetchMock.mockResolvedValueOnce(response(200, { access_token: 'fresh', refresh_token: 'refresh-2' }));
    fetchMock.mockResolvedValueOnce(response(200, { value: 3 }));
    await expect(client.apiFetch('/api/v1/events')).resolves.toEqual({ value: 3 });
    expect(fetchMock).toHaveBeenNthCalledWith(2, 'http://api.local/api/v1/auth/refresh', expect.objectContaining({ method: 'POST' }));
    expect(fetchMock).toHaveBeenNthCalledWith(3, 'http://api.local/api/v1/events', expect.objectContaining({ headers: expect.objectContaining({ Authorization: 'Bearer fresh' }) }));
    expect(client.tokenStore).toEqual({ accessToken: 'fresh', refreshToken: 'refresh-2' });
  });

  it('does not refresh authentication endpoints and clears tokens when refresh is rejected', async () => {
    client.setTokens('expired', 'refresh-1');
    fetchMock.mockResolvedValue(response(401, { message: 'invalid' }));
    await expect(client.apiFetch('/api/v1/auth/login')).rejects.toMatchObject({ status: 401 });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    fetchMock.mockReset();
    fetchMock.mockResolvedValueOnce(response(401, { message: 'expired' }));
    fetchMock.mockResolvedValueOnce(response(401, { message: 'refresh denied' }));
    await expect(client.apiFetch('/api/v1/me')).rejects.toMatchObject({ status: 401 });
    expect(client.tokenStore).toEqual({ accessToken: null, refreshToken: null });
  });

  it.each([
    [{ message: 'invalid email' }, 'invalid email'], [{ msg: 'bad name' }, 'bad name'],
    [{ error: 'denied' }, 'denied'], [{ detail: 'not found' }, 'not found'],
    [{ errors: ['first issue'] }, 'first issue'], [{ errors: [{ message: 'field issue' }] }, 'field issue'],
    [{ errors: [{ msg: 'second field issue' }] }, 'second field issue'], [{ title: 'invalid' }, 'invalid'],
  ])('extracts API error messages from response bodies', async (body, expected) => {
    fetchMock.mockResolvedValue(response(400, body));
    await expect(client.apiFetch('/api/v1/test')).rejects.toMatchObject({ status: 400, message: expected });
  });

  it('hides backend URLs and HTML responses while preserving safe short text', async () => {
    fetchMock.mockResolvedValueOnce(response(500, undefined, 'https://api.local:8080/private'));
    await expect(client.apiFetch('/api/v1/test')).rejects.toMatchObject({ status: 500, message: expect.stringContaining('No hay conexión') });
    fetchMock.mockResolvedValueOnce(response(502, undefined, '<html>proxy error</html>'));
    await expect(client.apiFetch('/api/v1/test')).rejects.toMatchObject({ status: 502, message: expect.stringContaining('Ocurrió un error') });
    fetchMock.mockResolvedValueOnce(response(400, undefined, 'short text error'));
    await expect(client.apiFetch('/api/v1/test')).rejects.toMatchObject({ status: 400, message: 'short text error' });
  });

  it('uses a generic server message when reading the response body fails', async () => {
    const failedRead = jest.fn(async () => { throw new Error('stream failed'); });
    fetchMock.mockResolvedValue({ status: 500, ok: false, text: failedRead } as unknown as Response);
    await expect(client.apiFetch('/api/v1/test')).rejects.toMatchObject({ status: 500, message: expect.stringContaining('Ocurrió un error') });
  });
});
