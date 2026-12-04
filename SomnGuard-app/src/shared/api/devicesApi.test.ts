import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { apiFetch } from '@/shared/api/client';
import { devicesApi } from '@/shared/api/devicesApi';

jest.mock('@/shared/api/client', () => ({ apiFetch: jest.fn() }));

const fetchApi = jest.mocked(apiFetch);

describe('devicesApi', () => {
  beforeEach(() => {
    fetchApi.mockReset();
  });

  it('normalizes snake_case device fields from a paged response', async () => {
    fetchApi.mockResolvedValue({
      data: [{
        id: 'device-1',
        serial_number: 'SG-001',
        firmware_version: '1.2.3',
        status: 'ACTIVE',
        status_category: 'online',
        last_heartbeat_at: '2026-12-04T12:00:00Z',
        last_seen_ip: '192.0.2.10',
        assigned_user_id: 'user-1',
        assigned_at: '2026-12-04T11:00:00Z',
        claim_code: 'ABCD',
        created_at: '2026-12-01T10:00:00Z',
        updated_at: '2026-12-04T12:00:00Z',
        applied_config_version: 7,
        pending_config_update: false,
        last_config_pull_at: '2026-12-04T11:30:00Z',
      }],
    } as never);

    await expect(devicesApi.listMyDevices()).resolves.toEqual([{
      id: 'device-1',
      serialNumber: 'SG-001',
      firmwareVersion: '1.2.3',
      status: 'ACTIVE',
      statusCategory: 'online',
      lastHeartbeatAt: '2026-12-04T12:00:00Z',
      lastSeenIp: '192.0.2.10',
      assignedUserId: 'user-1',
      assignedAt: '2026-12-04T11:00:00Z',
      claimCode: 'ABCD',
      createdAt: '2026-12-01T10:00:00Z',
      updatedAt: '2026-12-04T12:00:00Z',
      appliedConfigVersion: 7,
      pendingConfigUpdate: false,
      lastConfigPullAt: '2026-12-04T11:30:00Z',
    }]);
    expect(fetchApi).toHaveBeenCalledWith('/api/v1/devices?page=1&page_size=20', { method: 'GET' });
  });

  it('trims claim codes and normalizes the returned device', async () => {
    fetchApi.mockResolvedValue({
      id: 'device-2',
      serialNumber: 'SG-002',
      firmwareVersion: '2.0',
      status: 'REGISTERED',
    } as never);

    await devicesApi.claimDevice('  claim-2  ');

    expect(fetchApi).toHaveBeenCalledWith('/api/v1/devices/claim', {
      method: 'POST',
      body: JSON.stringify({ claimCode: 'claim-2' }),
    });
  });

  it('posts an unassign request and returns the normalized device', async () => {
    fetchApi.mockResolvedValue({ id: 'device-3', serial_number: 'SG-003', status_category: 'registered' } as never);

    const result = await devicesApi.unassignDevice('device-3');

    expect(fetchApi).toHaveBeenCalledWith('/api/v1/devices/device-3/unassign', { method: 'POST' });
    expect(result.serialNumber).toBe('SG-003');
    expect(result.statusCategory).toBe('registered');
  });
});
