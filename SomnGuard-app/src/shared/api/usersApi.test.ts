import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { apiFetch } from '@/shared/api/client';
import { usersApi } from '@/shared/api/usersApi';

jest.mock('@/shared/api/client', () => ({ apiFetch: jest.fn() }));

const fetchApi = jest.mocked(apiFetch);

describe('usersApi', () => {
  beforeEach(() => {
    fetchApi.mockReset();
  });

  it('normalizes backend user fields returned in snake_case', async () => {
    fetchApi.mockResolvedValue({
      id: 'user-1',
      email: 'user@example.com',
      first_name: 'Ana',
      last_name: 'Pérez',
      phone: null,
      status: 'ACTIVE',
      status_category: 'enabled',
    } as never);

    await expect(usersApi.getMe()).resolves.toEqual({
      id: 'user-1',
      email: 'user@example.com',
      firstName: 'Ana',
      lastName: 'Pérez',
      phone: null,
      status: 'ACTIVE',
      statusCategory: 'enabled',
    });
    expect(fetchApi).toHaveBeenCalledWith('/api/v1/users/me', { method: 'GET' });
  });

  it('sends profile updates as JSON and normalizes the response', async () => {
    fetchApi.mockResolvedValue({
      id: 'user-1',
      email: 'user@example.com',
      firstName: 'Ana',
      lastName: 'Pérez',
      status: 'ACTIVE',
    } as never);

    await usersApi.updateMe({ firstName: 'Ana', phone: '3001234567' });

    expect(fetchApi).toHaveBeenCalledWith('/api/v1/users/me', {
      method: 'PATCH',
      body: JSON.stringify({ firstName: 'Ana', phone: '3001234567' }),
    });
  });

  it('sends a delete request without a body', async () => {
    fetchApi.mockResolvedValue(undefined as never);

    await usersApi.deleteMe();

    expect(fetchApi).toHaveBeenCalledWith('/api/v1/users/me', { method: 'DELETE' });
  });
});
