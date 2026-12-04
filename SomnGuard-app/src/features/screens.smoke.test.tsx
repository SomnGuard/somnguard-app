import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { describe, expect, it, jest } from '@jest/globals';
import { MonitoringProvider } from '@/features/monitoring/hooks/useMonitoring';
import { authService } from '@/features/auth/services/auth.service';
import { authApi } from '@/shared/api/authApi';
import { ApiError } from '@/shared/api/client';
import { profileService } from '@/features/profile/services/profile.service';
import { eventsApi, type EventDetailDto, type EventsPage } from '@/shared/api/eventsApi';
import ForgotPasswordScreen from './auth/screens/ForgotPasswordScreen';
import LoginScreen from './auth/screens/LoginScreen';
import RegisterScreen from './auth/screens/RegisterScreen';
import ResetPasswordScreen from './auth/screens/ResetPasswordScreen';
import VerifyEmailScreen from './auth/screens/VerifyEmailScreen';
import VerifyResetCodeScreen from './auth/screens/VerifyResetCodeScreen';
import DashboardScreen from './dashboard/screens/DashboardScreen';
import HistoryScreen from './history/screens/HistoryScreen';
import AccountScreen from './profile/screens/AccountScreen';
import DeviceScreen from './profile/screens/DeviceScreen';
import NotificationsScreen from './profile/screens/NotificationsScreen';
import PreferencesScreen from './profile/screens/PreferencesScreen';
import PrivacyScreen from './profile/screens/PrivacyScreen';
import ProfileScreen from './profile/screens/ProfileScreen';
import SecurityScreen from './profile/screens/SecurityScreen';
import SupportScreen from './profile/screens/SupportScreen';
import VerifyNewEmailScreen from './profile/screens/VerifyNewEmailScreen';
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true };
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => ({ email: 'ana@example.com', token: '123456' }),
  useIsFocused: () => true,
  Stack: { Screen: () => null }, Tabs: { Screen: () => null },
}));
jest.mock('react-i18next', () => ({
  initReactI18next: { type: '3rdParty', init: () => undefined },
  useTranslation: () => ({ t: (key: string) => key, i18n: { changeLanguage: async () => undefined } }),
}));
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('expo-checkbox', () => ({ Checkbox: () => null }));
jest.mock('@/shared/components/SomnGuardLogo', () => ({ __esModule: true, default: () => null }));
jest.mock('expo-image', () => ({ Image: () => null }));
jest.mock('@react-native-community/datetimepicker', () => {
  const mockReact = jest.requireActual<typeof import('react')>('react');
  const mockReactNative = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    __esModule: true,
    default: ({ onChange }: { onChange: (event: { type: string }, date?: Date) => void }) =>
      mockReact.createElement(
        mockReactNative.Pressable,
        { testID: 'history-date-picker', onPress: () => onChange({ type: 'set' }, new Date(Date.now() - 86_400_000)) },
        mockReact.createElement(mockReactNative.Text, null, 'choose date'),
      ),
  };
});
jest.mock('@/features/monitoring/hooks/useLiveCamera', () => ({ useLiveCamera: () => ({ session: null, error: null, isStarting: false, isStopping: false, start: jest.fn(), stop: jest.fn(), clearError: jest.fn() }) }));
jest.mock('@/features/monitoring/components/LiveKitVideoView', () => ({ LiveKitVideoView: () => null }));
jest.mock('@/features/monitoring/components/RelayVideoView', () => ({ RelayVideoView: () => null }));
jest.mock('@/features/monitoring/services/livekitRuntime', () => ({ getLiveKitInitializationError: () => null, isLiveKitReady: () => false }));
jest.mock('@/features/monitoring/services/streaming.service', () => ({ getDetectionPaused: jest.fn(async () => false), setDetectionPaused: jest.fn(async () => false) }));
jest.mock('@/features/auth/services/auth.service', () => ({ authService: {
  login: jest.fn(), register: jest.fn(), forgotPassword: jest.fn(), resetPassword: jest.fn(), verifyEmail: jest.fn(), resendVerificationCode: jest.fn(),
  requestPasswordReset: jest.fn(), verifyResetCode: jest.fn(),
} }));
jest.mock('@/shared/api/authApi', () => ({ authApi: {
  verifyEmail: jest.fn(), resendVerification: jest.fn(), requestEmailChange: jest.fn(), verifyEmailChange: jest.fn(), verifyPassword: jest.fn(),
} }));
jest.mock('@/shared/api/client', () => ({
  API_BASE_URL: 'http://api.test', apiFetch: jest.fn(), clearTokens: jest.fn(), tokenStore: { accessToken: null, refreshToken: null },
  ApiError: class MockApiError extends Error { status: number; constructor(status: number, message: string) { super(message); this.status = status; } },
}));
jest.mock('@/features/profile/services/profile.service', () => ({ profileService: {
  getProfile: jest.fn(() => ({ firstName: 'Ana', lastName: 'Ruiz', email: 'ana@example.com', phone: '3001234567' })),
  getEmail: jest.fn(() => 'ana@example.com'),
  getDevice: jest.fn(() => null), getDevices: jest.fn(() => []), getSecurityStatus: jest.fn(() => null),
  fetchProfile: jest.fn(async () => ({ id: 'u1', firstName: 'Ana', lastName: 'Ruiz', email: 'ana@example.com', phone: '3001234567' })),
  fetchDevices: jest.fn(async () => []), fetchSecurityStatus: jest.fn(async () => null),
  getNotificationSettings: jest.fn(() => ({ push: true })), fetchNotificationSettings: jest.fn(async () => ({ push: true })),
  getPreferences: jest.fn(() => ({ theme: 'dark', language: 'es' })), fetchPreferences: jest.fn(async () => ({ theme: 'dark', language: 'es' })),
  updateAccount: jest.fn(), linkDevice: jest.fn(), unlinkDevice: jest.fn(), saveNotificationSettings: jest.fn(), savePreferences: jest.fn(), deleteAccount: jest.fn(),
  changeEmail: jest.fn(), hasLinkedDevice: jest.fn(() => false),
} }));
jest.mock('@/shared/api/eventsApi', () => ({ eventsApi: {
  listEvents: jest.fn(async () => []), listEventsPage: jest.fn(async () => ({ data: [], pagination: { page: 1, pageSize: 10, totalItems: 0, totalPages: 0 } })),
  listTodayEvents: jest.fn(async () => []), listRecentEvents: jest.fn(async () => []), getEventTypeCatalog: jest.fn(async () => []), fetchEvidenceDataUrl: jest.fn(),
} }));

const scenarios: [string, React.ComponentType][] = [
  ['forgot password', ForgotPasswordScreen], ['login', LoginScreen], ['registration', RegisterScreen],
  ['password reset', ResetPasswordScreen], ['email verification', VerifyEmailScreen], ['reset-code verification', VerifyResetCodeScreen],
  ['dashboard', DashboardScreen], ['account', AccountScreen], ['device', DeviceScreen], ['notifications', NotificationsScreen],
  ['history', HistoryScreen],
  ['preferences', PreferencesScreen], ['privacy', PrivacyScreen], ['profile', ProfileScreen],
  ['support', SupportScreen], ['new-email verification', VerifyNewEmailScreen],
];

const historyDevice = { id: 'device-12345678', serialNumber: '' };
function historyEvent(id: string, overrides: Partial<EventDetailDto> = {}): EventDetailDto {
  return {
    id,
    deviceId: historyDevice.id,
    eventType: { id: null, code: 'EV-SOM-01', name: 'Somnolencia' },
    severity: { id: 'severity-1', code: 'WARNING', name: 'Advertencia', priority: 2 },
    occurredAt: new Date(Date.now() - 30_000).toISOString(),
    soundPatternId: null,
    metadata: null,
    isOfflineSync: false,
    hasEvidence: false,
    createdAt: new Date().toISOString(),
    ...overrides,
  };
}
function eventPage(data: EventDetailDto[], totalItems = data.length, page = 1, pageSize = 10): EventsPage {
  return { data, pagination: { page, pageSize, totalItems, totalPages: totalItems ? Math.ceil(totalItems / pageSize) : 0 } };
}

describe.each(scenarios)('%s screen', (_name, ScreenComponent) => {
  it('renders its initial state without requiring a real account or backend', async () => {
    const view = render(<MonitoringProvider><ScreenComponent /></MonitoringProvider>);
    await waitFor(() => expect(view.toJSON()).toBeTruthy());
  });
});

describe('screen workflows', () => {
  it('validates a password-reset request and submits normalized email', async () => {
    const requestReset = jest.mocked(authService.requestPasswordReset);
    requestReset.mockResolvedValue(undefined);
    const view = render(<ForgotPasswordScreen />);
    fireEvent.press(view.getByText('common.change'));
    expect(view.getByText('auth.errors.emailInputRequired')).toBeTruthy();
    fireEvent.changeText(view.getByPlaceholderText('auth.forgot.emailPlaceholder'), 'not-an-email');
    fireEvent.press(view.getByText('common.change'));
    expect(view.getByText('auth.errors.invalidEmail')).toBeTruthy();
    fireEvent.changeText(view.getByPlaceholderText('auth.forgot.emailPlaceholder'), ' Ana@Gmail.com ');
    fireEvent.press(view.getByText('common.change'));
    await waitFor(() => expect(requestReset).toHaveBeenCalledWith('ana@gmail.com'));
  });

  it('validates reset-password inputs, reports a server error, and completes a valid reset', async () => {
    const reset = jest.mocked(authService.resetPassword);
    reset.mockRejectedValueOnce(new Error('backend unavailable')).mockResolvedValueOnce(undefined);
    const view = render(<ResetPasswordScreen />);
    fireEvent.press(view.getByText('common.change'));
    expect(view.getByText('auth.errors.newPasswordRequired')).toBeTruthy();
    expect(view.getByText('auth.errors.confirmNewPassword')).toBeTruthy();
    const fields = view.getAllByPlaceholderText('auth.reset.passwordPlaceholder');
    fireEvent.changeText(fields[0], 'weak');
    fireEvent.changeText(fields[1], 'different');
    fireEvent.press(view.getByText('common.change'));
    expect(view.getByText('auth.errors.passwordWeak')).toBeTruthy();
    expect(view.getByText('auth.errors.passwordsMismatch')).toBeTruthy();
    fireEvent.changeText(fields[0], 'StrongPass1!');
    fireEvent.changeText(fields[1], 'StrongPass1!');
    fireEvent.press(view.getByText('common.change'));
    await waitFor(() => expect(view.getByText('backend unavailable')).toBeTruthy());
    fireEvent.press(view.getByText('common.change'));
    await waitFor(() => expect(view.getByText('auth.errors.passwordUpdated')).toBeTruthy());
    expect(reset).toHaveBeenNthCalledWith(2, '123456', 'StrongPass1!', 'ana@example.com');
    fireEvent.press(view.getByText('common.confirm'));
  });

  it('accepts six email-verification digits and shows the success action', async () => {
    const verify = jest.mocked(authApi.verifyEmail);
    const view = render(<VerifyEmailScreen />);
    fireEvent.press(view.getByText('auth.verifyEmail.submit'));
    expect(view.getByText('auth.errors.tokenRequired')).toBeTruthy();
    fireEvent.changeText(view.getByLabelText('Dígito 1 del código de verificación'), '12x');
    fireEvent.press(view.getByText('auth.verifyEmail.submit'));
    expect(view.getByText('Token inválido')).toBeTruthy();
    verify.mockRejectedValueOnce(new ApiError(400, 'invalid token'));
    fireEvent.changeText(view.getByLabelText('Dígito 1 del código de verificación'), '123456');
    fireEvent.press(view.getByText('auth.verifyEmail.submit'));
    await waitFor(() => expect(view.getByText('Token inválido')).toBeTruthy());
    verify.mockResolvedValue({} as never);
    fireEvent.press(view.getByText('auth.verifyEmail.submit'));
    await waitFor(() => expect(verify).toHaveBeenCalledWith('123456'));
    expect(view.getByText('auth.verifyEmail.successTitle')).toBeTruthy();
    fireEvent.press(view.getByText('common.confirm'));
  });

  it('validates and submits a reset code against the supplied email', async () => {
    const verify = jest.mocked(authService.verifyResetCode);
    verify.mockResolvedValue(undefined);
    const view = render(<VerifyResetCodeScreen />);
    fireEvent.press(view.getByText('auth.verifyEmail.submit'));
    expect(view.getByText('auth.errors.invalidResetCode')).toBeTruthy();
    fireEvent.changeText(view.getByLabelText('Dígito 1 del código'), '123456');
    fireEvent.press(view.getByText('auth.verifyEmail.submit'));
    await waitFor(() => expect(verify).toHaveBeenCalledWith('123456', 'ana@example.com'));
  });

  it('validates email-change requirements and confirms a successful change', async () => {
    const view = render(<SecurityScreen />);
    await waitFor(() => expect(view.getByDisplayValue('ana@example.com')).toBeTruthy());
    fireEvent.press(view.getByText('security.changeEmailButton'));
    expect(view.getByText('auth.errors.emailRequired')).toBeTruthy();
    fireEvent.changeText(view.getByPlaceholderText('account.emailPlaceholder'), 'new@example.com');
    fireEvent.press(view.getByText('security.changeEmailButton'));
    expect(view.getByText('auth.errors.invalidEmailDomain')).toBeTruthy();
    fireEvent.changeText(view.getByPlaceholderText('account.emailPlaceholder'), 'new.user@gmail.com');
    fireEvent.press(view.getByText('security.changeEmailButton'));
    expect(view.getAllByText('security.errors.currentPasswordRequired')).toHaveLength(2);
    const passwords = view.getAllByPlaceholderText('******');
    fireEvent.changeText(passwords[0], 'Current!123'); fireEvent.changeText(passwords[1], 'Mismatch!123');
    fireEvent.press(view.getByText('security.changeEmailButton'));
    expect(view.getAllByText('auth.errors.passwordsMismatch')).toHaveLength(2);
    fireEvent.changeText(passwords[1], 'Current!123');
    jest.mocked(authApi.verifyPassword).mockRejectedValueOnce(new ApiError(401, 'bad password'));
    fireEvent.press(view.getByText('security.changeEmailButton'));
    await waitFor(() => expect(view.getAllByText('security.errors.invalidCurrentPassword')).toHaveLength(2));
    jest.mocked(authApi.verifyPassword).mockResolvedValue({} as never);
    jest.mocked(profileService.changeEmail).mockResolvedValue({} as never);
    fireEvent.press(view.getByText('security.changeEmailButton'));
    await waitFor(() => expect(view.getByText('security.changeEmailConfirmTitle')).toBeTruthy());
    fireEvent.press(view.getByText('common.confirm'));
    await waitFor(() => expect(profileService.changeEmail).toHaveBeenCalledWith('new.user@gmail.com'));
    expect(view.getByText('security.changeEmailSuccessTitle')).toBeTruthy();
  });

  it('submits account deletion only after confirmation', async () => {
    jest.mocked(profileService.fetchProfile).mockResolvedValueOnce({ id: 'u1', firstName: 'Ana', lastName: 'Ruiz', email: 'ana@example.com', phone: '3001234567' } as never);
    jest.mocked(profileService.deleteAccount).mockResolvedValueOnce(undefined as never);
    const view = render(<SecurityScreen />);
    await waitFor(() => expect(view.getByDisplayValue('ana@example.com')).toBeTruthy());
    fireEvent.press(view.getAllByText('privacy.deleteTitle')[1]);
    expect(view.getByText('security.deleteAccountConfirm')).toBeTruthy();
    fireEvent.press(view.getByText('common.delete'));
    await waitFor(() => expect(profileService.deleteAccount).toHaveBeenCalledTimes(1));
    expect(view.queryByText('security.deleteAccountConfirm')).toBeNull();
  });

  it('validates and submits the new-email verification code', async () => {
    const verify = jest.mocked(authApi.verifyEmail);
    const view = render(<VerifyNewEmailScreen />);
    fireEvent.press(view.getByText('security.verifyNewEmail.submit'));
    expect(view.getByText('auth.errors.tokenRequired')).toBeTruthy();
    fireEvent.changeText(view.getByPlaceholderText('auth.verifyEmail.tokenPlaceholder'), '1234567');
    verify.mockRejectedValueOnce(new Error('backend unavailable'));
    fireEvent.press(view.getByText('security.verifyNewEmail.submit'));
    await waitFor(() => expect(view.getByText('Token inválido')).toBeTruthy());
    fireEvent.changeText(view.getByPlaceholderText('auth.verifyEmail.tokenPlaceholder'), '123456');
    verify.mockResolvedValueOnce({} as never);
    fireEvent.press(view.getByText('security.verifyNewEmail.submit'));
    await waitFor(() => expect(view.getByText('security.verifyNewEmail.successTitle')).toBeTruthy());
    expect(verify).toHaveBeenLastCalledWith('123456');
    fireEvent.press(view.getByText('common.confirm'));
    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith('/(auth)/login'));
  });

  it('lets a dashboard with no linked device offer the account page', async () => {
    jest.mocked(profileService.fetchDevices).mockResolvedValueOnce([]);
    const view = render(<MonitoringProvider><DashboardScreen /></MonitoringProvider>);
    fireEvent.press(view.getByText('dashboard.start'));
    await waitFor(() => expect(view.getByText('dashboard.noDeviceTitle')).toBeTruthy());
    fireEvent.press(view.getByText('dashboard.linkDevice'));
  });

  it('loads event history, opens an event without evidence, and returns to the list', async () => {
    const row = historyEvent('event-no-evidence');
    jest.mocked(profileService.fetchDevices).mockResolvedValueOnce([historyDevice] as never);
    jest.mocked(eventsApi.getEventTypeCatalog).mockResolvedValueOnce([] as never);
    jest.mocked(eventsApi.listEventsPage).mockResolvedValueOnce(eventPage([row]) as never);
    const view = render(<HistoryScreen />);

    await waitFor(() => expect(view.getByText('EV-SOM-01')).toBeTruthy());
    expect(view.getByText('history.list.today')).toBeTruthy();
    fireEvent.press(view.getByText('history.card.details'));
    await waitFor(() => expect(view.getByText('history.evidence.notFound')).toBeTruthy());
    expect(view.getByText('device-1')).toBeTruthy();
    expect(view.getByText('Somnolencia')).toBeTruthy();
    fireEvent.press(view.getByLabelText('common.back'));
    expect(view.getByText('history.title')).toBeTruthy();
  });

  it('filters by catalog category, paginates, and displays returned evidence', async () => {
    const catalog = [{ id: 'eye-type', code: 'EV-SOM-02', name: 'Cierre prolongado de ojos' }];
    const rows = Array.from({ length: 11 }, (_, index) => historyEvent(`eye-${index + 1}`, {
      eventType: catalog[0],
      occurredAt: new Date(Date.now() - (index + 1) * 60_000).toISOString(),
      hasEvidence: index === 10,
    }));
    jest.mocked(profileService.fetchDevices).mockResolvedValue([historyDevice] as never);
    jest.mocked(eventsApi.getEventTypeCatalog).mockResolvedValue(catalog as never);
    jest.mocked(eventsApi.listEventsPage).mockImplementation(async (query) => {
      const pageSize = query.pageSize ?? 10;
      return eventPage(rows.slice(0, pageSize), rows.length, query.page ?? 1, pageSize);
    });
    jest.mocked(eventsApi.fetchEvidenceDataUrl).mockResolvedValue('data:image/jpeg;base64,dGVzdA==');
    const view = render(<HistoryScreen />);

    await waitFor(() => expect(view.getAllByText('EV-SOM-02').length).toBeGreaterThan(0));
    fireEvent.press(view.getByText('history.filters.types.eyeClosure'));
    await waitFor(() => expect(view.getByText(/history\.list\.pageOf/)).toBeTruthy());
    expect(jest.mocked(eventsApi.listEventsPage)).toHaveBeenLastCalledWith(expect.objectContaining({ eventTypeId: 'eye-type' }));
    fireEvent.press(view.getByLabelText('history.list.next'));
    await waitFor(() => expect(jest.mocked(eventsApi.listEventsPage)).toHaveBeenLastCalledWith(expect.objectContaining({ pageSize: 20, eventTypeId: 'eye-type' })));
    fireEvent.press(view.getByText('history.card.viewEvent'));
    await waitFor(() => expect(jest.mocked(eventsApi.fetchEvidenceDataUrl)).toHaveBeenCalledWith('eye-11'));
    expect(view.getByText('history.detail.device')).toBeTruthy();
  });

  it('falls back to client filtering if the event catalog is unavailable and clears the filter', async () => {
    const sleeping = historyEvent('sleeping-event');
    const distracted = historyEvent('distracted-event', { eventType: { id: null, code: 'EV-DIS-01', name: 'Mirada desviada' } });
    jest.mocked(profileService.fetchDevices).mockResolvedValue([historyDevice] as never);
    jest.mocked(eventsApi.getEventTypeCatalog).mockResolvedValueOnce([] as never).mockRejectedValueOnce(new Error('catalog offline')).mockResolvedValue([] as never);
    jest.mocked(eventsApi.listEventsPage).mockResolvedValueOnce(eventPage([]) as never).mockResolvedValueOnce(eventPage([sleeping, distracted]) as never).mockResolvedValueOnce(eventPage([sleeping, distracted]) as never);
    const view = render(<HistoryScreen />);

    await waitFor(() => expect(view.getByText('history.empty.title')).toBeTruthy());
    fireEvent.press(view.getByText('history.filters.types.sleepiness'));
    await waitFor(() => expect(view.getByText('EV-SOM-01')).toBeTruthy());
    expect(view.queryByText('EV-DIS-01')).toBeNull();
    fireEvent.press(view.getByText('history.filters.clear'));
    await waitFor(() => expect(view.getByText('EV-DIS-01')).toBeTruthy());
  });

  it('maps a history load error and retries successfully', async () => {
    const logSpy = jest.spyOn(console, 'log').mockImplementation(() => undefined);
    jest.mocked(profileService.fetchDevices).mockResolvedValue([historyDevice] as never);
    jest.mocked(eventsApi.getEventTypeCatalog).mockResolvedValue([] as never);
    jest.mocked(eventsApi.listEventsPage).mockRejectedValueOnce(new ApiError(401, 'expired')).mockResolvedValueOnce(eventPage([historyEvent('recovered-event')]) as never);
    const view = render(<HistoryScreen />);

    await waitFor(() => expect(view.getByText('history.evidence.unauthorized')).toBeTruthy());
    fireEvent.press(view.getByText('common.retry'));
    await waitFor(() => expect(view.getByText('EV-SOM-01')).toBeTruthy());
    logSpy.mockRestore();
  });

  it('applies the date filter from the picker and clears it', async () => {
    jest.mocked(profileService.fetchDevices).mockResolvedValue([historyDevice] as never);
    jest.mocked(eventsApi.getEventTypeCatalog).mockResolvedValue([] as never);
    jest.mocked(eventsApi.listEventsPage).mockResolvedValue(eventPage([]) as never);
    const view = render(<HistoryScreen />);

    await waitFor(() => expect(view.getByText('history.empty.title')).toBeTruthy());
    fireEvent.press(view.getAllByText('YYYY-MM-DD')[0]);
    fireEvent.press(view.getByTestId('history-date-picker'));
    const yesterday = new Date(Date.now() - 86_400_000);
    const expectedKey = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, '0')}-${String(yesterday.getDate()).padStart(2, '0')}`;
    await waitFor(() => expect(view.getByText(expectedKey)).toBeTruthy(), { timeout: 2000 });
    await waitFor(() => expect(jest.mocked(eventsApi.listEventsPage)).toHaveBeenLastCalledWith(expect.objectContaining({ from: expect.any(String) })), { timeout: 2500 });
    fireEvent.press(view.getByText('history.filters.clear'));
    await waitFor(() => expect(view.getAllByText('YYYY-MM-DD')).toHaveLength(2));
  });
});
