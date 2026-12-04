import { act, renderHook } from '@testing-library/react-native';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { profileService } from '@/features/profile/services/profile.service';
import { usePreferencesForm } from './usePreferencesForm';

jest.mock('@/features/profile/services/profile.service', () => ({ profileService: { savePreferences: jest.fn() } }));
const save = jest.mocked(profileService.savePreferences);

describe('usePreferencesForm', () => {
  beforeEach(() => { save.mockReset(); });
  it('uses defaults, updates preferences, saves and calls success', async () => {
    save.mockResolvedValue({ theme: 'light', language: 'en' });
    const onSuccess = jest.fn();
    const { result } = renderHook(() => usePreferencesForm(onSuccess));
    expect(result.current.form).toEqual({ theme: 'dark', language: 'es' });
    act(() => { result.current.updateField('theme', 'light'); result.current.updateField('language', 'en'); });
    await act(async () => { await result.current.submit(); });
    expect(save).toHaveBeenCalledWith({ theme: 'light', language: 'en' });
    expect(onSuccess).toHaveBeenCalledTimes(1);
    expect(result.current.isSubmitting).toBe(false);
  });
  it('accepts initial settings and clears submitting after a rejected save', async () => {
    save.mockRejectedValue(new Error('save failed'));
    const { result } = renderHook(() => usePreferencesForm(jest.fn(), 'en', 'light'));
    expect(result.current.form).toEqual({ theme: 'light', language: 'en' });
    await expect(act(async () => { await result.current.submit(); })).rejects.toThrow('save failed');
    expect(result.current.isSubmitting).toBe(false);
  });
});
