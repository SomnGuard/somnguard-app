import { act, renderHook } from '@testing-library/react-native';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { profileService } from '@/features/profile/services/profile.service';
import { useNotificationSettingsForm } from './useNotificationSettingsForm';

jest.mock('@/features/profile/services/profile.service', () => ({ profileService: { saveNotificationSettings: jest.fn() } }));
const save = jest.mocked(profileService.saveNotificationSettings);

describe('useNotificationSettingsForm', () => {
  beforeEach(() => { save.mockReset(); });
  it('starts enabled, updates the setting, saves it, and calls success', async () => {
    save.mockResolvedValue({ push: false });
    const onSuccess = jest.fn();
    const { result } = renderHook(() => useNotificationSettingsForm(onSuccess));
    expect(result.current.form).toEqual({ push: true });
    act(() => result.current.updateField('push', false));
    await act(async () => { await result.current.submit(); });
    expect(save).toHaveBeenCalledWith({ push: false });
    expect(onSuccess).toHaveBeenCalledTimes(1);
    expect(result.current.isSubmitting).toBe(false);
  });
  it('clears submitting state even when persistence rejects', async () => {
    save.mockRejectedValue(new Error('storage unavailable'));
    const { result } = renderHook(() => useNotificationSettingsForm(jest.fn()));
    await expect(act(async () => { await result.current.submit(); })).rejects.toThrow('storage unavailable');
    expect(result.current.isSubmitting).toBe(false);
  });
});
