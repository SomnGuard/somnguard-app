import React from 'react';
import { Pressable, Text } from 'react-native';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { loadAppPreferences } from '@/shared/preferences/storage';
import { i18n } from '@/shared/i18n';
import { Colors, getSeverityBg, getSeverityColor, useAppTheme, ThemeProvider, type AlertSeverityType } from './theme';

jest.mock('@/shared/i18n', () => ({
  i18n: { changeLanguage: jest.fn() },
  i18nReady: Promise.resolve(undefined),
}));
jest.mock('@/shared/preferences/storage', () => ({ loadAppPreferences: jest.fn() }));

const severityColorCases: [AlertSeverityType, string, string][] = [
  ['INFO', '#00C8C8', 'rgba(0,200,200,0.12)'],
  ['WARNING', '#F9A825', 'rgba(249,168,37,0.12)'],
  ['HIGH', '#F57C00', 'rgba(245,124,0,0.12)'],
  ['CRITICAL', '#D32F2F', 'rgba(211,47,47,0.12)'],
];

function ThemeState() {
  const { colorScheme, preferencesLoaded, theme, setColorScheme } = useAppTheme();
  return (
    <>
      <Text testID="theme-state">{`${colorScheme}|${preferencesLoaded}|${theme.colors.background}`}</Text>
      <Pressable testID="set-dark" onPress={() => setColorScheme('dark')}>
        <Text>dark</Text>
      </Pressable>
    </>
  );
}

describe('theme provider and severity colors', () => {
  const loadPreferences = jest.mocked(loadAppPreferences);
  const changeLanguage = jest.mocked(i18n.changeLanguage);

  beforeEach(() => {
    jest.clearAllMocks();
    loadPreferences.mockResolvedValue({ theme: 'dark', language: 'es' });
    changeLanguage.mockImplementation(async () => undefined as never);
  });

  it('restores saved light theme and language, then exposes the setter', async () => {
    loadPreferences.mockResolvedValueOnce({ theme: 'light', language: 'en' });
    const view = render(<ThemeProvider><ThemeState /></ThemeProvider>);

    expect(view.getByTestId('theme-state').props.children).toContain('dark|false');
    await waitFor(() => expect(view.getByTestId('theme-state').props.children).toContain(`light|true|${Colors.light.background}`));
    expect(changeLanguage).toHaveBeenCalledWith('en');

    fireEvent.press(view.getByTestId('set-dark'));
    expect(view.getByTestId('theme-state').props.children).toContain(`dark|true|${Colors.dark.background}`);
  });

  it('keeps the default theme when preferences are absent', async () => {
    loadPreferences.mockResolvedValueOnce(null as never);
    const view = render(<ThemeProvider><ThemeState /></ThemeProvider>);

    await waitFor(() => expect(view.getByTestId('theme-state').props.children).toContain(`dark|true|${Colors.dark.background}`));
    expect(changeLanguage).not.toHaveBeenCalled();
  });

  it('survives a preferences restore failure and marks initialization complete', async () => {
    loadPreferences.mockRejectedValueOnce(new Error('storage unavailable'));
    const view = render(<ThemeProvider><ThemeState /></ThemeProvider>);

    await waitFor(() => expect(view.getByTestId('theme-state').props.children).toContain(`dark|true|${Colors.dark.background}`));
    expect(changeLanguage).not.toHaveBeenCalled();
  });

  it('does not update state after the provider unmounts during restore', async () => {
    let finishRestore!: (value: { theme: 'light'; language: 'es' }) => void;
    loadPreferences.mockImplementationOnce(() => new Promise((resolve) => { finishRestore = resolve; }));
    const view = render(<ThemeProvider><ThemeState /></ThemeProvider>);
    view.unmount();

    await act(async () => {
      finishRestore({ theme: 'light', language: 'es' });
      await Promise.resolve();
    });
    expect(changeLanguage).not.toHaveBeenCalled();
  });

  it.each(severityColorCases)('maps %s severity to its colors', (severity, color, bg) => {
    expect(getSeverityColor(severity)).toBe(color);
    expect(getSeverityBg(severity)).toBe(bg);
  });

  it('uses an explicitly supplied severity alpha', () => {
    expect(getSeverityBg('HIGH', 0.25)).toBe('rgba(245,124,0,0.25)');
  });
});
