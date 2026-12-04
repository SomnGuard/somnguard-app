import { act, render } from '@testing-library/react-native';
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { Animated } from 'react-native';
import SomnGuardLogo from './SomnGuardLogo';

describe('SomnGuardLogo', () => {
  afterEach(() => { jest.useRealTimers(); jest.restoreAllMocks(); });
  it.each([
    ['vigilar', 0.1], ['parpadear', 0.45], ['sospechar', 0.7], ['alerta', 0.85], ['centrar', 0.95],
  ])('renders the eye and runs the %s animation safely through cleanup', async (_behavior, randomValue) => {
    jest.useFakeTimers();
    jest.spyOn(Math, 'random').mockReturnValue(randomValue);
    jest.spyOn(Animated, 'timing').mockImplementation((() => ({
      start: (callback?: (result: { finished: boolean }) => void) => callback?.({ finished: true }),
      stop: () => undefined, reset: () => undefined,
    })) as never);
    const view = render(<SomnGuardLogo size={120} />);
    expect(view.getByText('SOMNGUARD')).toBeTruthy();
    view.unmount();
    await act(async () => { await jest.runAllTimersAsync(); });
    const hidden = render(<SomnGuardLogo size={64} hideName />);
    expect(hidden.queryByText('SOMNGUARD')).toBeNull();
    hidden.unmount();
    await act(async () => { await jest.runAllTimersAsync(); });
  });
});
