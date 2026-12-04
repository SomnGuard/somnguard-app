import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { ApiError } from '@/shared/api/client';
import { usersApi } from '@/shared/api/usersApi';
import { devicesApi, type DeviceResponse } from '@/shared/api/devicesApi';
import { saveAppPreferences } from '@/shared/preferences/storage';
import { profileService } from '@/features/profile/services/profile.service';

jest.mock('@/shared/i18n', () => ({ i18n: { t: (key: string) => key } }));
jest.mock('@/shared/api/client', () => ({
  ApiError: class ApiError extends Error {
    status: number;
    constructor(...details: [number, string]) { super(details[1]); this.status = details[0]; }
  },
}));
jest.mock('@/shared/api/usersApi', () => ({ usersApi: { getMe: jest.fn(), updateMe: jest.fn(), deleteMe: jest.fn() } }));
jest.mock('@/shared/api/devicesApi', () => ({ devicesApi: { listMyDevices: jest.fn(), claimDevice: jest.fn(), unassignDevice: jest.fn() } }));
jest.mock('@/shared/preferences/storage', () => ({ saveAppPreferences: jest.fn() }));

const userApi = jest.mocked(usersApi);
const deviceApi = jest.mocked(devicesApi);
const user = (overrides: Record<string, unknown> = {}) => ({ id: 'u1', firstName: 'Ana', lastName: 'Ruiz', email: 'ana@example.com', phone: '+57 3001234567', ...overrides });
const device = (overrides: Record<string, unknown> = {}) => ({ id: 'd1', serialNumber: 'SG-1', statusCategory: 'active', status: 'ASSIGNED', claimCode: 'A1B2', assignedAt: '2026-12-01T00:00:00Z', createdAt: '2026-11-01T00:00:00Z', ...overrides }) as DeviceResponse;

describe('profileService', () => {
  beforeEach(async () => {
    Object.values(userApi).forEach((method) => method.mockReset());
    Object.values(deviceApi).forEach((method) => method.mockReset());
    jest.mocked(saveAppPreferences).mockReset();
    userApi.deleteMe.mockResolvedValue(undefined);
    deviceApi.listMyDevices.mockResolvedValue([]);
    await profileService.deleteAccount();
  });

  it('starts empty, maps API profile fields, and keeps the cache synchronized', async () => {
    expect(profileService.getProfile()).toEqual({ firstName: '', lastName: '', email: '', phone: '' });
    userApi.getMe.mockResolvedValue(user() as never);
    await expect(profileService.getProfileFromApi()).resolves.toEqual({ firstName: 'Ana', lastName: 'Ruiz', email: 'ana@example.com', phone: '573001234567' });
    expect(profileService.getEmail()).toBe('ana@example.com');
    expect(profileService.getProfile()).toMatchObject({ firstName: 'Ana', lastName: 'Ruiz' });
  });

  it('maps missing user fields to empty form values', async () => {
    userApi.getMe.mockResolvedValue(user({ firstName: undefined, lastName: undefined, email: undefined, phone: undefined }) as never);
    await expect(profileService.getProfileFromApi()).resolves.toEqual({ firstName: '', lastName: '', email: '', phone: '' });
  });

  it('sends only provided account fields and updates the cached profile', async () => {
    userApi.updateMe.mockResolvedValue(user({ phone: '3001234567' }) as never);
    await expect(profileService.updateAccount({ firstName: ' Ana ', lastName: ' Ruiz ', email: ' ANA@EXAMPLE.COM ', phone: ' 3001234567 ' })).resolves.toEqual({ firstName: 'Ana', lastName: 'Ruiz', email: 'ana@example.com', phone: '3001234567' });
    expect(userApi.updateMe).toHaveBeenCalledWith({ firstName: 'Ana', lastName: 'Ruiz', phone: '3001234567', email: 'ana@example.com' });
    await profileService.updateAccount({ firstName: '', lastName: '', email: '', phone: '' });
    expect(userApi.updateMe).toHaveBeenLastCalledWith({});
  });

  it.each([[0, 'common.connectionError'], [400, 'Rejected']])('maps account update API error %s', async (status, message) => {
    userApi.updateMe.mockRejectedValue(new ApiError(status, message));
    await expect(profileService.updateAccount({ firstName: 'Ana', lastName: '', email: '', phone: '' })).rejects.toThrow(status === 0 ? message : 'Rejected');
  });

  it('validates and normalizes email changes before updating the cache', async () => {
    await expect(profileService.changeEmail('  ')).rejects.toThrow('auth.errors.invalidEmail');
    await expect(profileService.changeEmail('bad')).rejects.toThrow('auth.errors.invalidEmail');
    userApi.updateMe.mockResolvedValue(user({ email: 'new@example.com' }) as never);
    await expect(profileService.changeEmail(' NEW@EXAMPLE.COM ')).resolves.toMatchObject({ email: 'new@example.com' });
    expect(userApi.updateMe).toHaveBeenCalledWith({ email: 'new@example.com' });
    expect(profileService.getEmail()).toBe('new@example.com');
  });

  it('deletes the account and clears both profile and device caches', async () => {
    userApi.getMe.mockResolvedValue(user() as never); deviceApi.listMyDevices.mockResolvedValue([device()]);
    await profileService.fetchProfile(); await profileService.fetchDevices();
    expect(profileService.hasLinkedDevice()).toBe(true);
    await profileService.deleteAccount();
    expect(profileService.getProfile()).toEqual({ firstName: '', lastName: '', email: '', phone: '' });
    expect(profileService.hasLinkedDevice()).toBe(false);
  });

  it('saves preferences, returns notification settings, and exposes the privacy message', async () => {
    const prefs = { theme: 'dark', language: 'es' } as never;
    await expect(profileService.savePreferences(prefs)).resolves.toBe(prefs);
    expect(saveAppPreferences).toHaveBeenCalledWith(prefs);
    const notifications = { emailEnabled: true } as never;
    await expect(profileService.saveNotificationSettings(notifications)).resolves.toBe(notifications);
    await expect(profileService.downloadData()).resolves.toBe('privacy.downloadAlertMessage');
  });

  it('maps linked-device states and optional fields', async () => {
    deviceApi.listMyDevices.mockResolvedValue([device()]);
    await profileService.fetchDevices();
    expect(profileService.hasLinkedDevice()).toBe(true);
    expect(profileService.getDevice()).toEqual({ id: 'd1', name: 'SG-1', status: 'connected', code: 'A1B2', linkedAt: '2026-12-01T00:00:00Z' });
    deviceApi.listMyDevices.mockResolvedValue([device({ serialNumber: '', statusCategory: 'inactive', status: 'AVAILABLE', claimCode: undefined, assignedAt: undefined })]);
    await profileService.fetchDevices();
    expect(profileService.getDevice()).toMatchObject({ name: 'd1', status: 'disconnected', code: '', linkedAt: '2026-11-01T00:00:00Z' });
    deviceApi.listMyDevices.mockResolvedValue([device({ statusCategory: 'inactive', status: 'ASSIGNED' })]);
    await profileService.fetchDevices();
    expect(profileService.getDevice()?.status).toBe('connected');
  });

  it('validates a claim code and links then refreshes devices', async () => {
    await expect(profileService.linkDevice('   ')).rejects.toThrow('account.errors.invalidDeviceCode');
    deviceApi.claimDevice.mockResolvedValue(device());
    deviceApi.listMyDevices.mockResolvedValue([device()]);
    await expect(profileService.linkDevice(' A1B2 ')).resolves.toMatchObject({ id: 'd1', status: 'connected' });
    expect(deviceApi.claimDevice).toHaveBeenCalledWith('A1B2');
  });

  it.each([[0, 'common.connectionError'], [404, 'account.errors.deviceClaimNotFound'], [409, 'account.errors.deviceClaimConflict'], [400, 'account.errors.deviceClaimInvalid']])('maps device-claim API error %s', async (status, expected) => {
    deviceApi.claimDevice.mockRejectedValue(new ApiError(status, 'claim failed'));
    await expect(profileService.linkDevice('ABCD')).rejects.toThrow(expected);
  });

  it('unlinks an existing device and refreshes, and safely handles no device', async () => {
    await expect(profileService.unlinkDevice()).resolves.toBeUndefined();
    deviceApi.listMyDevices.mockResolvedValueOnce([device()]).mockResolvedValueOnce([]);
    await profileService.fetchDevices();
    await expect(profileService.unlinkDevice()).resolves.toBeUndefined();
    expect(deviceApi.unassignDevice).toHaveBeenCalledWith('d1');
    expect(profileService.hasLinkedDevice()).toBe(false);
  });
});
