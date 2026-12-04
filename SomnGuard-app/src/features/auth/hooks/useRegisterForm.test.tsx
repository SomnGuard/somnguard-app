import { act, renderHook } from '@testing-library/react-native';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { authService } from '@/features/auth/services/auth.service';
import { useRegisterForm } from '@/features/auth/hooks/useRegisterForm';

jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('@/features/auth/services/auth.service', () => ({ authService: { register: jest.fn() } }));

describe('useRegisterForm', () => {
  const register = jest.mocked(authService.register);

  beforeEach(() => { register.mockReset(); });

  it('validates all required fields without calling the service', async () => {
    const { result } = renderHook(() => useRegisterForm(jest.fn()));
    await act(async () => { await result.current.submit(); });
    expect(result.current.errors).toEqual({
      firstName: 'auth.errors.firstNameRequired', lastName: 'auth.errors.lastNameRequired',
      email: 'auth.errors.emailRequired', password: 'auth.errors.passwordRequired',
      confirmPassword: 'auth.errors.confirmPasswordRequired', phone: 'auth.errors.phoneRequired',
    });
    expect(register).not.toHaveBeenCalled();
  });

  it('normalizes phone and name input and clears the corrected field error', async () => {
    const { result } = renderHook(() => useRegisterForm(jest.fn()));
    await act(async () => { await result.current.submit(); });
    act(() => {
      result.current.updateField('firstName', ' Ana María 123 '.repeat(3));
      result.current.updateField('phone', '+57 (300) 123-4567');
    });
    expect(result.current.form.firstName).toHaveLength(25);
    expect(result.current.form.firstName).toMatch(/^[A-Za-zÀ-ÿ ]+$/);
    expect(result.current.form.phone).toBe('5730012345');
    expect(result.current.errors.firstName).toBeUndefined();
    expect(result.current.errors.phone).toBeUndefined();
  });

  it('submits a valid registration and restores idle state', async () => {
    const onSuccess = jest.fn();
    register.mockResolvedValue({ id: 'user-1', name: 'Ana Ruiz', email: 'ana@example.com' });
    const { result } = renderHook(() => useRegisterForm(onSuccess));
    act(() => {
      result.current.updateField('firstName', 'Ana'); result.current.updateField('lastName', 'Ruiz');
      result.current.updateField('email', 'ana@example.com'); result.current.updateField('password', 'StrongPass123!');
      result.current.updateField('confirmPassword', 'StrongPass123!'); result.current.updateField('phone', '3001234567');
    });
    await act(async () => { await result.current.submit(); });
    expect(register).toHaveBeenCalledWith({ firstName: 'Ana', lastName: 'Ruiz', email: 'ana@example.com', password: 'StrongPass123!', confirmPassword: 'StrongPass123!', phone: '3001234567' });
    expect(onSuccess).toHaveBeenCalledTimes(1);
    expect(result.current.isSubmitting).toBe(false);
    expect(result.current.errors).toEqual({});
  });

  it.each([
    ['Email already registered', 'email'], ['Phone already registered', 'phone'],
    ['Password rejected', 'password'], ['Unexpected failure', 'general'],
  ])('places API error “%s” on the %s field', async (message, field) => {
    register.mockRejectedValue(new Error(message));
    const { result } = renderHook(() => useRegisterForm(jest.fn()));
    act(() => {
      result.current.updateField('firstName', 'Ana'); result.current.updateField('lastName', 'Ruiz');
      result.current.updateField('email', 'ana@example.com'); result.current.updateField('password', 'StrongPass123!');
      result.current.updateField('confirmPassword', 'StrongPass123!'); result.current.updateField('phone', '3001234567');
    });
    await act(async () => { await result.current.submit(); });
    expect(result.current.errors[field as 'email']).toBe(message);
    expect(result.current.isSubmitting).toBe(false);
  });

  it('rejects malformed email, mismatched passwords, and invalid phone', async () => {
    const { result } = renderHook(() => useRegisterForm(jest.fn()));
    act(() => {
      result.current.updateField('firstName', 'Ana'); result.current.updateField('lastName', 'Ruiz');
      result.current.updateField('email', 'bad-email'); result.current.updateField('password', 'StrongPass123!');
      result.current.updateField('confirmPassword', 'OtherPass123!'); result.current.updateField('phone', '123');
    });
    await act(async () => { await result.current.submit(); });
    expect(result.current.errors.email).toBe('auth.errors.invalidEmailLong');
    expect(result.current.errors.confirmPassword).toBe('auth.errors.passwordsMismatch');
    expect(result.current.errors.phone).toBe('auth.errors.invalidPhone');
    expect(register).not.toHaveBeenCalled();
  });
});
