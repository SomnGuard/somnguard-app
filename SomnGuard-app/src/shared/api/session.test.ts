import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { authApi } from '@/shared/api/authApi';
import { clearTokens, tokenStore } from '@/shared/api/client';
import { clearStoredTokens, readStoredTokens } from '@/shared/api/sessionStore';
import { clearSession, restoreSession } from './session';

jest.mock('@/shared/api/authApi', () => ({ authApi: { refresh: jest.fn() } }));
jest.mock('@/shared/api/client', () => ({ clearTokens: jest.fn(), tokenStore: { accessToken: null, refreshToken: null } }));
jest.mock('@/shared/api/sessionStore', () => ({ clearStoredTokens: jest.fn(), readStoredTokens: jest.fn() }));

const refresh = jest.mocked(authApi.refresh);
const clearMemory = jest.mocked(clearTokens);
const read = jest.mocked(readStoredTokens);
const clearDisk = jest.mocked(clearStoredTokens);

describe('session restore', () => {
  beforeEach(() => {
    refresh.mockReset(); clearMemory.mockReset(); read.mockReset(); clearDisk.mockReset();
    tokenStore.accessToken = null; tokenStore.refreshToken = null;
  });
  it('does not refresh when there are no stored tokens', async () => {
    read.mockResolvedValue(null);
    await expect(restoreSession()).resolves.toBe(false);
    expect(refresh).not.toHaveBeenCalled();
    expect(clearMemory).not.toHaveBeenCalled();
  });
  it('hydrates memory before refreshing the saved token pair', async () => {
    read.mockResolvedValue({ accessToken: 'old-a', refreshToken: 'old-r' });
    refresh.mockResolvedValue({ accessToken: 'new-a', refreshToken: 'new-r' } as never);
    await expect(restoreSession()).resolves.toBe(true);
    expect(tokenStore).toEqual({ accessToken: 'old-a', refreshToken: 'old-r' });
    expect(refresh).toHaveBeenCalledWith('old-r');
  });
  it('clears memory and persisted tokens when refresh fails', async () => {
    read.mockResolvedValue({ accessToken: 'expired-a', refreshToken: 'expired-r' });
    refresh.mockRejectedValue(new Error('expired'));
    await expect(restoreSession()).resolves.toBe(false);
    expect(clearMemory).toHaveBeenCalledTimes(1);
    expect(clearDisk).toHaveBeenCalledTimes(1);
  });
  it('deduplicates concurrent restore calls and permits a later retry', async () => {
    read.mockResolvedValue({ accessToken: 'a', refreshToken: 'r' });
    let finish!: () => void;
    refresh.mockImplementation(() => new Promise((resolve) => { finish = () => resolve({} as never); }));
    const first = restoreSession();
    const second = restoreSession();
    expect(second).toBe(first);
    await Promise.resolve();
    finish();
    await expect(first).resolves.toBe(true);
    refresh.mockResolvedValue({} as never);
    await expect(restoreSession()).resolves.toBe(true);
    expect(read).toHaveBeenCalledTimes(2);
  });
  it('clears both in-memory and persisted session data', async () => {
    await clearSession();
    expect(clearMemory).toHaveBeenCalledTimes(1);
    expect(clearDisk).toHaveBeenCalledTimes(1);
  });
});
