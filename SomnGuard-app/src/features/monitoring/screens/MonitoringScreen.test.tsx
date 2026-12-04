import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { useIsFocused, useRouter } from 'expo-router';
import { useMonitoring } from '@/features/monitoring/hooks/useMonitoring';
import { useLiveCamera } from '@/features/monitoring/hooks/useLiveCamera';
import { profileService } from '@/features/profile/services/profile.service';
import { eventsApi } from '@/shared/api/eventsApi';
import { getDetectionPaused, setDetectionPaused } from '@/features/monitoring/services/streaming.service';
import { getLiveKitInitializationError, isLiveKitReady } from '@/features/monitoring/services/livekitRuntime';
import MonitoringScreen from './MonitoringScreen';

const mockTranslate = (key: string) => key;

jest.mock('expo-router', () => ({ useIsFocused: jest.fn(), useRouter: jest.fn() }));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: mockTranslate }) }));
jest.mock('@/shared/i18n', () => ({ i18n: { changeLanguage: jest.fn() }, i18nReady: Promise.resolve(undefined) }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('@/features/monitoring/hooks/useMonitoring', () => ({ useMonitoring: jest.fn() }));
jest.mock('@/features/monitoring/hooks/useLiveCamera', () => ({ useLiveCamera: jest.fn() }));
jest.mock('@/features/profile/services/profile.service', () => ({ profileService: { fetchDevices: jest.fn() } }));
jest.mock('@/shared/api/eventsApi', () => ({ eventsApi: { listTodayEvents: jest.fn() } }));
jest.mock('@/features/monitoring/services/streaming.service', () => ({
  getDetectionPaused: jest.fn(),
  setDetectionPaused: jest.fn(),
}));
jest.mock('@/features/monitoring/services/livekitRuntime', () => ({
  getLiveKitInitializationError: jest.fn(),
  isLiveKitReady: jest.fn(),
}));
jest.mock('@/shared/theme', () => ({
  useAppTheme: () => ({
    theme: {
      colors: { background: '#09111f', surface: '#0c1b2e', accent: '#00c8c8', text: '#d8eef6', textMuted: '#5a8095', textLink: '#00c8c8', error: '#ff5555', border: '#405060' },
      spacing: { xs: 4, sm: 8, md: 14, lg: 20, xl: 28 },
      radius: { button: 13, card: 16 },
      fontSize: { xs: 11, sm: 13, md: 16 },
    },
  }),
}));
jest.mock('@/shared/components/Screen', () => {
  const ReactActual = jest.requireActual<typeof import('react')>('react');
  const Native = jest.requireActual<typeof import('react-native')>('react-native');
  return { Screen: ({ children }: { children: React.ReactNode }) => ReactActual.createElement(Native.View, null, children) };
});
jest.mock('@/shared/components/AppButton', () => {
  const ReactActual = jest.requireActual<typeof import('react')>('react');
  const Native = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    AppButton: ({ title, onPress, disabled }: { title: string; onPress: () => void; disabled?: boolean }) =>
      ReactActual.createElement(Native.Pressable, { testID: 'camera-toggle', accessibilityRole: 'button', disabled, onPress },
        ReactActual.createElement(Native.Text, null, title)),
  };
});
jest.mock('@/shared/components/AppAlertModal', () => {
  const ReactActual = jest.requireActual<typeof import('react')>('react');
  const Native = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    AppAlertModal: ({ visible, buttons }: { visible: boolean; buttons: { text: string; onPress: () => void }[] }) =>
      visible ? ReactActual.createElement(Native.View, { testID: 'no-device-modal' }, ...buttons.map((button, index) =>
        ReactActual.createElement(Native.Pressable, { key: button.text, testID: `alert-button-${index}`, onPress: button.onPress },
          ReactActual.createElement(Native.Text, null, button.text)))) : null,
  };
});
jest.mock('@/features/monitoring/components/LiveKitVideoView', () => {
  const ReactActual = jest.requireActual<typeof import('react')>('react');
  const Native = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    LiveKitVideoView: ({ onConnected, onDisconnected, onError, onTrack }: {
      onConnected: () => void; onDisconnected: () => void; onError: (message: string) => void; onTrack: (available: boolean) => void;
    }) => ReactActual.createElement(Native.View, { testID: 'livekit-view' },
      ReactActual.createElement(Native.Pressable, { testID: 'livekit-connected', onPress: onConnected }),
      ReactActual.createElement(Native.Pressable, { testID: 'livekit-disconnected', onPress: onDisconnected }),
      ReactActual.createElement(Native.Pressable, { testID: 'livekit-track-on', onPress: () => onTrack(true) }),
      ReactActual.createElement(Native.Pressable, { testID: 'livekit-track-off', onPress: () => onTrack(false) }),
      ReactActual.createElement(Native.Pressable, { testID: 'livekit-error', onPress: () => onError('player failure') })),
  };
});
jest.mock('@/features/monitoring/components/RelayVideoView', () => {
  const ReactActual = jest.requireActual<typeof import('react')>('react');
  const Native = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    RelayVideoView: ({ onFrame, onDeviceStatus }: { onFrame: () => void; onDeviceStatus: (status: string) => void }) =>
      ReactActual.createElement(Native.View, { testID: 'relay-view' },
        ReactActual.createElement(Native.Pressable, { testID: 'relay-frame', onPress: onFrame }),
        ReactActual.createElement(Native.Pressable, { testID: 'relay-active', onPress: () => onDeviceStatus('ACTIVE') })),
  };
});

const mockSetIsMonitoring = jest.fn<(value: boolean) => void>();
const mockStart = jest.fn<(deviceId: string) => Promise<boolean>>();
const mockStop = jest.fn<() => Promise<void>>();
const mockClearError = jest.fn<() => void>();
const mockRouterPush = jest.fn<(href: string) => void>();
const device = { id: 'device-1', status: 'ACTIVE' } as never;
const streamSession = { sessionId: 'session-1', deviceId: 'device-1', wsUrl: 'ws://relay.test', livekitUrl: 'wss://live.test', livekitToken: 'token' } as never;

async function renderScreen() {
  const view = render(<MonitoringScreen />);
  await act(async () => {
    for (let turn = 0; turn < 6; turn += 1) await Promise.resolve();
  });
  return view;
}

describe('MonitoringScreen workflows', () => {
  const mockUseFocused = jest.mocked(useIsFocused);
  const mockUseRouter = jest.mocked(useRouter);
  const mockUseMonitoring = jest.mocked(useMonitoring);
  const mockUseLiveCamera = jest.mocked(useLiveCamera);
  const mockFetchDevices = jest.mocked(profileService.fetchDevices);
  const mockListTodayEvents = jest.mocked(eventsApi.listTodayEvents);
  const mockGetDetectionPaused = jest.mocked(getDetectionPaused);
  const mockSetDetectionPaused = jest.mocked(setDetectionPaused);
  const mockIsLiveKitReady = jest.mocked(isLiveKitReady);
  const mockLiveKitError = jest.mocked(getLiveKitInitializationError);

  beforeEach(() => {
    jest.clearAllMocks();
    mockUseFocused.mockReturnValue(true);
    mockUseRouter.mockReturnValue({ push: mockRouterPush, replace: jest.fn(), back: jest.fn(), canGoBack: () => true } as never);
    mockUseMonitoring.mockReturnValue({ isMonitoring: false, setIsMonitoring: mockSetIsMonitoring } as never);
    mockUseLiveCamera.mockReturnValue({ session: null, error: null, isStarting: false, isStopping: false, start: mockStart, stop: mockStop, clearError: mockClearError } as never);
    mockFetchDevices.mockResolvedValue([] as never);
    mockListTodayEvents.mockResolvedValue([] as never);
    mockGetDetectionPaused.mockResolvedValue(false);
    mockSetDetectionPaused.mockImplementation(async (_deviceId, paused) => paused);
    mockIsLiveKitReady.mockReturnValue(false);
    mockLiveKitError.mockReturnValue(null);
    mockStart.mockResolvedValue(true);
    mockStop.mockResolvedValue(undefined);
  });

  it('shows the empty state, disables detection without a device, and links a device from the prompt', async () => {
    const view = await renderScreen();
    await waitFor(() => expect(view.getByText('dashboard.noDeviceMessage')).toBeTruthy());
    expect(view.getByTestId('detection-toggle').props.accessibilityState.disabled).toBe(true);

    fireEvent.press(view.getByTestId('camera-toggle'));
    await waitFor(() => expect(view.getByTestId('no-device-modal')).toBeTruthy());
    fireEvent.press(view.getByTestId('alert-button-1'));
    expect(mockRouterPush).toHaveBeenCalledWith('/(tabs)/profile/cuenta');
    expect(view.queryByTestId('no-device-modal')).toBeNull();
  });

  it('starts a camera for the first linked device and reports a failed start', async () => {
    mockFetchDevices.mockResolvedValue([device] as never);
    mockStart.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    const view = await renderScreen();

    fireEvent.press(view.getByTestId('camera-toggle'));
    await waitFor(() => expect(mockStart).toHaveBeenCalledWith('device-1'));
    expect(mockSetIsMonitoring).toHaveBeenLastCalledWith(true);

    mockSetIsMonitoring.mockClear();
    mockStart.mockResolvedValueOnce(false);
    fireEvent.press(view.getByTestId('camera-toggle'));
    await waitFor(() => expect(mockStart).toHaveBeenCalledTimes(2));
    expect(mockSetIsMonitoring).not.toHaveBeenCalled();
    expect(view.getByText('monitoring.active')).toBeTruthy();
  });

  it('stops an existing camera session and displays stream errors', async () => {
    mockUseLiveCamera.mockReturnValue({ session: streamSession, error: 'stream warning', isStarting: false, isStopping: false, start: mockStart, stop: mockStop, clearError: mockClearError } as never);
    mockFetchDevices.mockResolvedValue([device] as never);
    const view = await renderScreen();

    expect(view.getByText('stream warning')).toBeTruthy();
    fireEvent.press(view.getByTestId('camera-toggle'));
    await waitFor(() => expect(mockStop).toHaveBeenCalled());
    expect(mockSetIsMonitoring).toHaveBeenLastCalledWith(false);

  });

  it('handles non-Error camera startup failures with the translated fallback', async () => {
    mockFetchDevices.mockResolvedValueOnce([] as never);
    mockFetchDevices.mockRejectedValueOnce('offline');
    const view = await renderScreen();
    fireEvent.press(view.getByTestId('camera-toggle'));
    await waitFor(() => expect(view.getByText('common.connectionError')).toBeTruthy());
  });

  it('toggles detection, shows the paused hint, and rolls back on a failed request', async () => {
    mockFetchDevices.mockResolvedValue([device] as never);
    mockSetDetectionPaused.mockResolvedValueOnce(true).mockRejectedValueOnce(new Error('device unavailable'));
    const view = await renderScreen();

    fireEvent.press(view.getByTestId('detection-toggle'));
    await waitFor(() => expect(view.getByText('monitoring.detectionPausedHint')).toBeTruthy());
    expect(mockSetDetectionPaused).toHaveBeenCalledWith('device-1', true);

    fireEvent.press(view.getByTestId('detection-toggle'));
    await waitFor(() => expect(view.getByText('device unavailable')).toBeTruthy());
    expect(view.getByText('monitoring.detectionPausedHint')).toBeTruthy();
  });

  it('loads daily events, formats optional event fields, and retries a failed refresh', async () => {
    mockFetchDevices.mockResolvedValue([device] as never);
    mockListTodayEvents
      .mockRejectedValueOnce(new Error('events unavailable'))
      .mockResolvedValueOnce([
        { id: 'event-1', eventType: { name: 'Parpadeo' }, severity: { code: 'WARNING', name: 'Aviso' }, occurredAt: '2026-12-04T08:00:00Z', hasEvidence: true },
        { id: 'event-2', eventType: { code: 'EV-SOM-02' }, severity: { code: 'INFO' }, occurredAt: '2026-12-04T08:01:00Z', hasEvidence: false },
        { id: 'event-3', eventType: null, severity: null, occurredAt: '2026-12-04T08:02:00Z', hasEvidence: false },
      ] as never);
    const view = await renderScreen();

    await waitFor(() => expect(view.getByText('events unavailable')).toBeTruthy());
    fireEvent.press(view.getByText('common.retry'));
    await waitFor(() => expect(view.getByText('Parpadeo')).toBeTruthy());
    expect(view.getByText('EV-SOM-02')).toBeTruthy();
    expect(view.getByText('—')).toBeTruthy();
    expect(mockListTodayEvents).toHaveBeenCalledWith('device-1', 20);
    fireEvent.press(view.getByTestId('daily-refresh'));
  });

  it('uses the empty-events fallback when the device lookup throws a non-Error value', async () => {
    mockFetchDevices.mockRejectedValueOnce('offline');
    const view = await renderScreen();
    await waitFor(() => expect(view.getByText('monitoring.emptyDaily')).toBeTruthy());
  });

  it('renders LiveKit, updates connected and track states, then falls back to relay on player error', async () => {
    mockIsLiveKitReady.mockReturnValue(true);
    mockUseLiveCamera.mockReturnValue({ session: streamSession, error: null, isStarting: false, isStopping: false, start: mockStart, stop: mockStop, clearError: mockClearError } as never);
    const view = await renderScreen();

    expect(view.getByTestId('livekit-view')).toBeTruthy();
    fireEvent.press(view.getByTestId('livekit-connected'));
    expect(view.getByText('monitoring.waitingForVideo')).toBeTruthy();
    fireEvent.press(view.getByTestId('livekit-track-on'));
    expect(view.getByText('monitoring.live')).toBeTruthy();
    fireEvent.press(view.getByTestId('livekit-track-off'));
    fireEvent.press(view.getByTestId('livekit-error'));

    expect(view.getByTestId('relay-view')).toBeTruthy();
    expect(view.getByText('player failure')).toBeTruthy();
  });

  it('uses relay without LiveKit credentials and updates device activity from the relay', async () => {
    const noCredentials = { sessionId: 'session-2', deviceId: 'device-1', wsUrl: 'ws://relay.test' } as never;
    mockUseLiveCamera.mockReturnValue({ session: noCredentials, error: null, isStarting: false, isStopping: false, start: mockStart, stop: mockStop, clearError: mockClearError } as never);
    const view = await renderScreen();

    expect(view.getByTestId('relay-view')).toBeTruthy();
    fireEvent.press(view.getByTestId('relay-active'));
    expect(view.getByText('monitoring.active')).toBeTruthy();
    fireEvent.press(view.getByTestId('relay-frame'));
    expect(view.getByText('monitoring.live')).toBeTruthy();
  });

  it('shows a LiveKit initialization message and falls back to relay when native support is unavailable', async () => {
    mockLiveKitError.mockReturnValue('native module unavailable');
    mockUseLiveCamera.mockReturnValue({ session: streamSession, error: null, isStarting: false, isStopping: false, start: mockStart, stop: mockStop, clearError: mockClearError } as never);
    const view = await renderScreen();

    expect(view.getByTestId('relay-view')).toBeTruthy();
    expect(view.getByText('native module unavailable')).toBeTruthy();
  });

  it('shows the connecting and stopping states while the camera is busy', async () => {
    mockUseLiveCamera.mockReturnValue({ session: null, error: null, isStarting: true, isStopping: false, start: mockStart, stop: mockStop, clearError: mockClearError } as never);
    const view = await renderScreen();
    expect(view.getAllByText('monitoring.connecting')).toHaveLength(2);
    expect(view.getByTestId('camera-toggle').props.accessibilityState.disabled).toBe(true);

    mockUseLiveCamera.mockReturnValue({ session: null, error: null, isStarting: false, isStopping: true, start: mockStart, stop: mockStop, clearError: mockClearError } as never);
    const stopping = await renderScreen();
    expect(stopping.getAllByText('monitoring.stopping')).toHaveLength(2);
  });

  it('stops a session after the screen loses focus', async () => {
    jest.useFakeTimers();
    try {
      mockUseFocused.mockReturnValue(false);
      mockUseLiveCamera.mockReturnValue({ session: streamSession, error: null, isStarting: false, isStopping: false, start: mockStart, stop: mockStop, clearError: mockClearError } as never);
      render(<MonitoringScreen />);
      await act(async () => { jest.advanceTimersByTime(0); await Promise.resolve(); await Promise.resolve(); });
      expect(mockStop).toHaveBeenCalled();
      expect(mockSetIsMonitoring).toHaveBeenCalledWith(false);
    } finally {
      jest.useRealTimers();
    }
  });

  it('moves to the relay after the video timeout', async () => {
    jest.useFakeTimers();
    try {
      const noCredentials = { sessionId: 'session-3', deviceId: 'device-1', wsUrl: 'ws://relay.test' } as never;
      mockUseLiveCamera.mockReturnValue({ session: noCredentials, error: null, isStarting: false, isStopping: false, start: mockStart, stop: mockStop, clearError: mockClearError } as never);
      const view = render(<MonitoringScreen />);
      await act(async () => { jest.advanceTimersByTime(15_000); await Promise.resolve(); await Promise.resolve(); });

      expect(view.getByTestId('relay-view')).toBeTruthy();
      expect(view.getByText('monitoring.videoTimeout')).toBeTruthy();
    } finally {
      jest.useRealTimers();
    }
  });
});
