import { act, renderHook, waitFor } from '@testing-library/react-native';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { profileService } from '@/features/profile/services/profile.service';
import { useAccountForm } from '@/features/profile/hooks/useAccountForm';

jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('@/features/profile/services/profile.service', () => ({
  profileService: {
    getProfile: jest.fn(), getDevice: jest.fn(), getDevices: jest.fn(), fetchProfile: jest.fn(), fetchDevices: jest.fn(),
    updateAccount: jest.fn(), linkDevice: jest.fn(), unlinkDevice: jest.fn(),
  },
}));

const service = jest.mocked(profileService);
const fallback = { firstName: 'Fallback', lastName: 'User', email: 'fallback@example.com', phone: '3001234567' };

describe('useAccountForm', () => {
  beforeEach(() => {
    Object.values(service).forEach((method) => method.mockReset());
    service.getProfile.mockReturnValue(fallback);
    service.getDevice.mockReturnValue(null);
    service.getDevices.mockReturnValue([]);
    service.fetchProfile.mockResolvedValue({ id: 'u1', firstName: 'Ana', lastName: 'Ruiz', email: 'ana@example.com', phone: '+57 3001234567' } as never);
    service.fetchDevices.mockResolvedValue([]);
  });

  it('loads profile and devices and normalizes the phone', async () => {
    const { result } = renderHook(() => useAccountForm(jest.fn()));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.form).toEqual({ firstName: 'Ana', lastName: 'Ruiz', email: 'ana@example.com', phone: '573001234567' });
    expect(result.current.isLoadingDevices).toBe(false);
    expect(result.current.devices).toEqual([]);
  });

  it('keeps fallback values on initial fetch errors and exposes device errors', async () => {
    service.fetchProfile.mockRejectedValue(new Error('offline'));
    service.fetchDevices.mockRejectedValue('offline');
    const { result } = renderHook(() => useAccountForm(jest.fn()));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    await waitFor(() => expect(result.current.isLoadingDevices).toBe(false));
    expect(result.current.form).toEqual(fallback);
    expect(result.current.devicesError).toBe('account.errors.deviceLoadFailed');
  });

  it('validates required fields and rejects an invalid phone', async () => {
    const { result } = renderHook(() => useAccountForm(jest.fn()));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    act(() => {
      result.current.updateField('firstName', ''); result.current.updateField('lastName', ''); result.current.updateField('phone', '123');
    });
    await act(async () => { await result.current.submit(); });
    expect(result.current.errors).toEqual({ firstName: 'auth.errors.firstNameRequired', lastName: 'auth.errors.lastNameRequired', phone: 'auth.errors.invalidPhone' });
    expect(service.updateAccount).not.toHaveBeenCalled();
  });

  it('updates account, normalizes phone input, and invokes success handler', async () => {
    const onSuccess = jest.fn();
    service.updateAccount.mockResolvedValue({ firstName: 'Ana', lastName: 'Ruiz', email: 'ana@example.com', phone: '3001234567' });
    const { result } = renderHook(() => useAccountForm(onSuccess));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    act(() => result.current.updateField('phone', '(300) 123-4567'));
    expect(result.current.form.phone).toBe('3001234567');
    await act(async () => { await result.current.submit(); });
    expect(service.updateAccount).toHaveBeenCalledWith(result.current.form);
    expect(onSuccess).toHaveBeenCalledTimes(1);
    expect(result.current.isSubmitting).toBe(false);
  });

  it('shows account update errors for Error and non-Error responses', async () => {
    const { result } = renderHook(() => useAccountForm(jest.fn()));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    act(() => result.current.updateField('phone', '3001234567'));
    service.updateAccount.mockRejectedValueOnce(new Error('save failed'));
    await act(async () => { await result.current.submit(); });
    expect(result.current.errors.phone).toBe('save failed');
    service.updateAccount.mockRejectedValueOnce({});
    await act(async () => { await result.current.submit(); });
    expect(result.current.errors.phone).toBe('account.errors.updateFailed');
  });

  it('normalizes the device code and completes or dismisses a link', async () => {
    service.linkDevice.mockResolvedValue({ id: 'd1', name: 'SomnGuard', status: 'connected', code: 'ABCD', linkedAt: '2026-12-04' });
    service.getDevices.mockReturnValue([{ id: 'd1' } as never]);
    const { result } = renderHook(() => useAccountForm(jest.fn()));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    act(() => result.current.updateDeviceCode('ab12'.repeat(20)));
    expect(result.current.deviceCode).toBe('AB12'.repeat(16));
    act(() => result.current.updateDeviceCode(' ab12 '));
    await act(async () => { await result.current.linkDevice(); });
    expect(service.linkDevice).toHaveBeenCalledWith('AB12');
    expect(result.current.deviceLinked).toBe(true);
    expect(result.current.deviceCode).toBe('');
    act(() => result.current.dismissDeviceLinked());
    expect(result.current.deviceLinked).toBe(false);
  });

  it('validates blank device code and maps link errors', async () => {
    const { result } = renderHook(() => useAccountForm(jest.fn()));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    await act(async () => { await result.current.linkDevice(); });
    expect(result.current.deviceError).toBe('account.errors.invalidDeviceCode');
    service.linkDevice.mockRejectedValueOnce(new Error('claim rejected'));
    act(() => result.current.updateDeviceCode('ABCD'));
    await act(async () => { await result.current.linkDevice(); });
    expect(result.current.deviceError).toBe('claim rejected');
    service.linkDevice.mockRejectedValueOnce('unknown');
    await act(async () => { await result.current.linkDevice(); });
    expect(result.current.deviceError).toBe('account.errors.deviceLinkFailed');
    expect(result.current.isLinking).toBe(false);
  });

  it('unlinks a device, refreshes the cache, and displays unlink errors', async () => {
    service.getDevices.mockReturnValueOnce([{ id: 'd1' } as never]).mockReturnValueOnce([]);
    const { result } = renderHook(() => useAccountForm(jest.fn()));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    await act(async () => { await result.current.unlinkDevice(); });
    expect(service.unlinkDevice).toHaveBeenCalledTimes(1);
    expect(result.current.isUnlinking).toBe(false);
    service.unlinkDevice.mockRejectedValueOnce(new Error('unlink failed'));
    await act(async () => { await result.current.unlinkDevice(); });
    expect(result.current.deviceError).toBe('unlink failed');
  });
});
