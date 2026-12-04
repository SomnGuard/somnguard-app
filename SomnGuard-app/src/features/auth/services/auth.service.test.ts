import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { ApiError } from '@/shared/api/client';
import { authApi } from '@/shared/api/authApi';
import { authService } from '@/features/auth/services/auth.service';

jest.mock('@/shared/i18n', () => ({ i18n: { t: (key: string) => key } }));
jest.mock('@/shared/api/client', () => ({
  ApiError: class ApiError extends Error {
    status: number;
    constructor(...details: [number, string]) { super(details[1]); this.status = details[0]; }
  },
}));
jest.mock('@/shared/api/authApi', () => ({
  authApi: {
    login: jest.fn(), register: jest.fn(), forgotPassword: jest.fn(), verifyResetCode: jest.fn(),
    resetPassword: jest.fn(), verifyEmail: jest.fn(), logout: jest.fn(),
  },
}));

const api = jest.mocked(authApi);
const makeJwt = (payload: object) => `header.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.signature`;
const registration = { email: 'a@b.co', password: 'Strong123!', firstName: 'A', lastName: 'B', confirmPassword: 'Strong123!', phone: '3001234567' };

describe('authService', () => {
  beforeEach(() => {
    Object.values(api).forEach((method) => method.mockReset());
  });

  it('normalizes the login email and prefers the JWT subject as user id', async () => {
    api.login.mockResolvedValue({ access_token: makeJwt({ sub: 'user-1' }) });
    await expect(authService.login({ email: ' Johan@Example.COM ', password: 'Secret123!' })).resolves.toEqual({
      id: 'user-1', name: 'johan', email: 'johan@example.com',
    });
    expect(api.login).toHaveBeenCalledWith(' Johan@Example.COM ', 'Secret123!');
  });

  it.each([
    [null, 'person@example.com'],
    ['malformed', 'person@example.com'],
    [makeJwt({ name: 'no subject' }), 'person@example.com'],
  ])('falls back to normalized email when access token %s has no subject', async (token, id) => {
    api.login.mockResolvedValue({ accessToken: token as string | undefined });
    await expect(authService.login({ email: ' Person@Example.com ', password: 'pw' })).resolves.toMatchObject({ id });
  });

  it.each([
    [0, 'common.connectionError'],
    [400, 'auth.errors.invalidCredentials'],
    [401, 'auth.errors.invalidCredentials'],
    [503, 'common.serverError'],
  ])('maps login API status %s to a useful message', async (status, message) => {
    api.login.mockRejectedValue(new ApiError(status, 'failed'));
    await expect(authService.login({ email: 'a@b.co', password: 'pw' })).rejects.toThrow(message);
  });

  it('registers a trimmed full name and normalized response email', async () => {
    api.register.mockResolvedValue({ id: 'user-2', email: ' NEW@EXAMPLE.COM ' });
    await expect(authService.register({ ...registration, email: 'New@Example.com', firstName: ' Ana ', lastName: ' Ruiz ' })).resolves.toEqual({
      id: 'user-2', name: 'Ana Ruiz', email: 'new@example.com',
    });
  });

  it.each([
    ['teléfono ya usado', 'auth.errors.phoneAlreadyRegistered'],
    ['email already exists', 'auth.errors.emailAlreadyRegistered'],
    ['phone and email exist', 'auth.errors.phoneAlreadyRegistered'],
    ['mail server error', 'auth.errors.emailAlreadyRegistered'],
  ])('maps registration duplicate %s', async (message, expected) => {
    api.register.mockRejectedValue(new ApiError(409, message));
    await expect(authService.register(registration)).rejects.toThrow(expected);
  });

  it('propagates a useful registration 4xx and maps connection failures', async () => {
    api.register.mockRejectedValueOnce(new ApiError(422, 'Datos no válidos'));
    await expect(authService.register(registration)).rejects.toThrow('Datos no válidos');
    api.register.mockRejectedValueOnce(new ApiError(0, 'offline'));
    await expect(authService.register(registration)).rejects.toThrow('common.connectionError');
  });

  it('forwards reset request and cleans a reset code before verification', async () => {
    await authService.requestPasswordReset('a@b.co');
    await expect(authService.verifyResetCode('12a-34 56', 'a@b.co')).resolves.toBeUndefined();
    expect(api.verifyResetCode).toHaveBeenCalledWith('123456', 'a@b.co');
    await expect(authService.verifyResetCode('12345')).rejects.toThrow('auth.errors.invalidResetCode');
  });

  it.each([
    ['expired', 'auth.errors.resetCodeExpired'],
    ['code used', 'auth.errors.resetCodeUsed'],
    ['invalid code', 'auth.errors.resetCodeIncorrect'],
    ['other', 'auth.errors.resetCodeInvalid'],
  ])('maps reset code errors: %s', async (message, expected) => {
    api.verifyResetCode.mockRejectedValue(new ApiError(400, message));
    await expect(authService.verifyResetCode('123456')).rejects.toThrow(expected);
  });

  it('maps password reset failures and forwards email verification', async () => {
    api.resetPassword.mockRejectedValueOnce(new ApiError(404, 'missing'));
    await expect(authService.resetPassword('token', 'new-password')).rejects.toThrow('auth.errors.resetAgain');
    api.resetPassword.mockRejectedValueOnce(new ApiError(400, 'expired token'));
    await expect(authService.resetPassword('token', 'new-password')).rejects.toThrow('auth.errors.resetCodeExpired');
    await authService.verifyEmail('verify-token');
    expect(api.verifyEmail).toHaveBeenCalledWith('verify-token');
  });

  it('treats logout as best effort', async () => {
    api.logout.mockRejectedValue(new Error('offline'));
    await expect(authService.logout()).resolves.toBeUndefined();
  });
});
