import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { loadAppPreferences, saveAppPreferences } from './storage';

jest.mock('expo-secure-store', () => ({ getItemAsync: jest.fn(), isAvailableAsync: jest.fn(), setItemAsync: jest.fn() }));
const getItem = jest.mocked(SecureStore.getItemAsync);
const isAvailable = jest.mocked(SecureStore.isAvailableAsync);
const setItem = jest.mocked(SecureStore.setItemAsync);
const oldLocalStorage = globalThis.localStorage;
const originalOSDescriptor = Object.getOwnPropertyDescriptor(Platform, 'OS');

function setPlatformOS(value: string) {
  Object.defineProperty(Platform, 'OS', { configurable: true, value });
}

describe('app preferences storage', () => {
  beforeEach(() => {
    getItem.mockReset(); isAvailable.mockReset(); setItem.mockReset();
  });
  afterEach(() => {
    if (originalOSDescriptor) Object.defineProperty(Platform, 'OS', originalOSDescriptor);
    else delete (Platform as unknown as { OS?: string }).OS;
    if (oldLocalStorage) Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: oldLocalStorage });
    else delete (globalThis as { localStorage?: Storage }).localStorage;
  });
  it('loads secure preferences and normalizes unknown languages', async () => {
    setPlatformOS('ios');
    getItem.mockResolvedValue(JSON.stringify({ theme: 'light', language: 'unknown' }));
    await expect(loadAppPreferences()).resolves.toEqual({ theme: 'light', language: 'es' });
    expect(getItem).toHaveBeenCalledWith('somnguard.preferences');
  });
  it('returns null for missing, malformed or unsupported values and storage failures', async () => {
    setPlatformOS('android');
    getItem.mockResolvedValueOnce(null).mockResolvedValueOnce('{bad').mockResolvedValueOnce(JSON.stringify({ theme: 'blue', language: 'en' }));
    await expect(loadAppPreferences()).resolves.toBeNull();
    await expect(loadAppPreferences()).resolves.toBeNull();
    await expect(loadAppPreferences()).resolves.toBeNull();
    getItem.mockRejectedValueOnce(new Error('secure-store failure'));
    await expect(loadAppPreferences()).resolves.toBeNull();
    expect(getItem).toHaveBeenCalledTimes(4);
  });
  it('saves to SecureStore only when it is available', async () => {
    setPlatformOS('ios');
    isAvailable.mockResolvedValue(true);
    await saveAppPreferences({ theme: 'dark', language: 'en' });
    expect(setItem).toHaveBeenCalledWith('somnguard.preferences', JSON.stringify({ theme: 'dark', language: 'en' }));
    isAvailable.mockResolvedValue(false);
    await expect(saveAppPreferences({ theme: 'light', language: 'es' })).rejects.toThrow('almacenamiento seguro');
  });
  it('uses localStorage on web and reports when the browser storage is unavailable', async () => {
    setPlatformOS('web');
    const set = jest.fn();
    const get = jest.fn().mockReturnValue(JSON.stringify({ theme: 'dark', language: 'en' }));
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: get, setItem: set } });
    await expect(loadAppPreferences()).resolves.toEqual({ theme: 'dark', language: 'en' });
    await saveAppPreferences({ theme: 'light', language: 'es' });
    expect(set).toHaveBeenCalledWith('somnguard.preferences', JSON.stringify({ theme: 'light', language: 'es' }));
    delete (globalThis as { localStorage?: Storage }).localStorage;
    await expect(loadAppPreferences()).resolves.toBeNull();
    await expect(saveAppPreferences({ theme: 'dark', language: 'es' })).rejects.toThrow('almacenamiento local');
  });
});
