import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { apiFetch, clearTokens, setTokens, tokenStore } from '@/shared/api/client';
import { authApi } from '@/shared/api/authApi';

jest.mock('@/shared/api/client', () => ({
  apiFetch: jest.fn(),
  setTokens: jest.fn(),
  clearTokens: jest.fn(),
  tokenStore: { refreshToken: null },
}));

const fetchApi = jest.mocked(apiFetch);
const setTokenPair = jest.mocked(setTokens);
const clearTokenPair = jest.mocked(clearTokens);

describe('authApi', () => {
  beforeEach(() => {
    fetchApi.mockReset();
    setTokenPair.mockReset();
    clearTokenPair.mockReset();
    tokenStore.refreshToken = null;
  });

  it('normalizes login email and stores snake_case tokens', async () => {
    const response = { access_token: 'access', refresh_token: 'refresh' };
    fetchApi.mockResolvedValue(response as never);

    await authApi.login('  USER@EXAMPLE.COM ', 'password');

    expect(fetchApi).toHaveBeenCalledWith('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'user@example.com', password: 'password' }),
    });
    expect(setTokenPair).toHaveBeenCalledWith('access', 'refresh');
  });

  it('normalizes registration fields and omits an empty optional phone', async () => {
    fetchApi.mockResolvedValue({ id: 'user-1', email: 'user@example.com' } as never);

    await authApi.register({
      email: ' USER@EXAMPLE.COM ',
      password: 'pass',
      firstName: ' Ana ',
      lastName: ' Pérez ',
      phone: '  ',
    });

    expect(fetchApi).toHaveBeenCalledWith('/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email: 'user@example.com', password: 'pass', firstName: 'Ana', lastName: 'Pérez' }),
    });
  });

  it('refreshes and stores camelCase tokens', async () => {
    fetchApi.mockResolvedValue({ accessToken: 'new-access', refreshToken: 'new-refresh' } as never);

    await authApi.refresh('old-refresh');

    expect(fetchApi).toHaveBeenCalledWith('/api/v1/auth/refresh', {
      method: 'POST',
      body: JSON.stringify({ refreshToken: 'old-refresh' }),
    });
    expect(setTokenPair).toHaveBeenCalledWith('new-access', 'new-refresh');
  });

  it('sends logout when a refresh token exists and clears tokens afterward', async () => {
    tokenStore.refreshToken = 'refresh-token';
    fetchApi.mockResolvedValue(undefined as never);

    await authApi.logout();

    expect(fetchApi).toHaveBeenCalledWith('/api/v1/auth/logout', {
      method: 'POST',
      body: JSON.stringify({ refreshToken: 'refresh-token' }),
    });
    expect(clearTokenPair).toHaveBeenCalledTimes(1);
  });

  it('clears tokens even if the logout request fails', async () => {
    tokenStore.refreshToken = 'refresh-token';
    fetchApi.mockRejectedValue(new Error('offline'));

    await expect(authApi.logout()).rejects.toThrow('offline');
    expect(clearTokenPair).toHaveBeenCalledTimes(1);
  });

  it('does not send a logout request when there is no refresh token', async () => {
    await authApi.logout();

    expect(fetchApi).not.toHaveBeenCalled();
    expect(clearTokenPair).toHaveBeenCalledTimes(1);
  });

  it('normalizes reset codes and optional emails before submitting', async () => {
    fetchApi.mockResolvedValue({ message: 'ok' } as never);

    await authApi.verifyResetCode('12-34 567890', ' USER@EXAMPLE.COM ');

    expect(fetchApi).toHaveBeenCalledWith('/api/v1/auth/verify-reset-code', {
      method: 'POST',
      body: JSON.stringify({ code: '123456', email: 'user@example.com' }),
    });
  });

  it('trims reset tokens and omits blank optional emails', async () => {
    fetchApi.mockResolvedValue({ message: 'ok' } as never);

    await authApi.resetPassword(' token ', 'new-password', ' ');

    expect(fetchApi).toHaveBeenCalledWith('/api/v1/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ token: 'token', newPassword: 'new-password' }),
    });
  });

  it('sends email and password verification and forgot-password requests', async () => {
    fetchApi.mockResolvedValue({ message: 'ok' } as never);

    await authApi.verifyEmail('verify-token');
    await authApi.verifyPassword('current-password');
    await authApi.forgotPassword(' USER@EXAMPLE.COM ');

    expect(fetchApi).toHaveBeenNthCalledWith(1, '/api/v1/auth/verify-email', {
      method: 'POST', body: JSON.stringify({ token: 'verify-token' }),
    });
    expect(fetchApi).toHaveBeenNthCalledWith(2, '/api/v1/auth/verify-password', {
      method: 'POST', body: JSON.stringify({ password: 'current-password' }),
    });
    expect(fetchApi).toHaveBeenNthCalledWith(3, '/api/v1/auth/forgot-password', {
      method: 'POST', body: JSON.stringify({ email: 'user@example.com' }),
    });
  });
});
